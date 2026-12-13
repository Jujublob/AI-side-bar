const AUTH_BASE = "https://auth.aisidebar.pro";
const CHAT_BASE = "https://chat.aisidebar.pro";
const API_PATH = "/api/v1";
const SESSION_KEY = "@aichatpro/session";
const WS_BASE = "wss://billing.aisidebar.pro";
const DEFAULT_MODEL = "anthropic/claude-sonnet-5.5";
const MAX_STEPS = 25;
const MAX_API_MESSAGES = 21;
const MAX_ELEMENTS = 150;
const SNAPSHOT_TEXT_LIMIT = 2000;
const READ_TEXT_LIMIT = 6000;
const NAV_TIMEOUT_MS = 12000;

const AGENT_SYSTEM_PROMPT = `You are Claude, a browser-automation agent. You control the user's active browser tab by emitting ONE JSON action per turn.

Each turn you receive an OBSERVATION containing the page URL, title, a list of interactive elements as [ref, tag, role, name, extra, state], an excerpt of the visible text, and possibly the result of your previous action.

Respond with EXACTLY ONE JSON object and nothing else (no markdown, no commentary). Allowed actions:
{"action":"click","ref":<number>}
{"action":"type","ref":<number>,"text":"<text>","submit":true|false}
{"action":"select","ref":<number>,"text":"<option text>"}
{"action":"scroll","direction":"down"|"up","amount":<pixels>}
{"action":"navigate","url":"https://..."}
{"action":"back"}
{"action":"newTab","url":"https://..."}
{"action":"read"}
{"action":"screenshot"}
{"action":"wait","ms":1500}
{"action":"done","summary":"<short summary of what was accomplished>"}
{"action":"fail","reason":"<why the task cannot be completed>"}

Rules:
- Use refs EXACTLY as given in the latest OBSERVATION; refs change between pages.
- After navigate/newTab you will receive the new page state.
- Each OBSERVATION usually includes a screenshot of the visible tab area attached as an image. Use it to understand layout, find visual targets, and verify the effect of your actions. If no screenshot is attached and you need one, use the "screenshot" action.
- Prefer "read" when you need more page content before deciding.
- Prefer "submit":true when a form should be sent after typing.
- Never invent elements that are not in the observation. If the page does not allow the task, use "fail".
- Stop with "done" as soon as the user's goal is reached.`;

const $ = (id) => document.getElementById(id);
const logEl = $("ag-log");
const statusEl = $("ag-status");
const inputEl = $("ag-input");
const runBtn = $("ag-run");
const stopBtn = $("ag-stop");
const newBtn = $("ag-new");
const chatBtn = $("ag-chat-btn");
const modelEl = $("ag-model");
const shotEl = $("ag-shot");

let session = null;
let running = false;
let stopRequested = false;
let abortController = null;
let apiMessages = [];
let targetTabId = null;
let resultLine = "";
let pendingImage = null;

function setStatus(text, cls = "") {
  statusEl.textContent = text;
  statusEl.className = `ag-status ${cls}`;
}

function addLog(kind, label, text) {
  const div = document.createElement("div");
  div.className = `ag-msg ${kind}`;
  const lab = document.createElement("span");
  lab.className = "ag-label";
  lab.textContent = label;
  div.appendChild(lab);
  div.appendChild(document.createTextNode(text));
  logEl.appendChild(div);
  logEl.scrollTop = logEl.scrollHeight;
  return div;
}

function isValidSession(s) {
  return (
    s &&
    typeof s === "object" &&
    typeof s.access_token === "string" &&
    typeof s.refresh_token === "string" &&
    typeof s.user_id === "string" &&
    typeof s.expires_at === "number"
  );
}

function isExpired(s) {
  return s.expires_at <= Math.floor(Date.now() / 1000);
}

async function loadSession() {
  const stored = await chrome.storage.sync.get(SESSION_KEY);
  return stored[SESSION_KEY] ?? null;
}

async function saveSession(s) {
  await chrome.storage.sync.set({ [SESSION_KEY]: s });
}

async function fetchJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

async function ensureSession() {
  let s = await loadSession();
  if (isValidSession(s) && !isExpired(s)) {
    session = s;
    return s;
  }
  if (isValidSession(s) && s.refresh_token) {
    try {
      s = await fetchJson(`${AUTH_BASE}${API_PATH}/auth/refresh`, {
        refresh_token: s.refresh_token,
      });
      if (isValidSession(s)) {
        await saveSession(s);
        session = s;
        return s;
      }
    } catch {
      /* fall through to anonymous session */
    }
  }
  s = await fetchJson(`${AUTH_BASE}${API_PATH}/auth/anon`, {});
  if (!isValidSession(s)) throw new Error("Session anonyme invalide");
  await saveSession(s);
  session = s;
  return s;
}

function authHeaders() {
  return {
    Authorization: `Bearer ${session.access_token}`,
    "x-app-user-id": session.user_id,
    "x-extension-id": chrome.runtime.id,
    "Content-Type": "application/json",
  };
}

function toApiMessages() {
  const trimmed = apiMessages.slice(-(MAX_API_MESSAGES - 1));
  const out = [
    {
      id: `msg-sys-${Date.now()}`,
      role: "system",
      parts: [{ type: "text", text: AGENT_SYSTEM_PROMPT }],
    },
  ];
  let i = 0;
  for (const m of trimmed) {
    i += 1;
    out.push({
      id: `msg-${i}-${Date.now()}`,
      role: m.role,
      parts: m.parts,
    });
  }
  return out;
}

function textPart(text) {
  return { type: "text", text };
}

function filePart(dataUrl, filename) {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) return null;
  return {
    type: "file",
    mediaType: match[1],
    url: dataUrl,
    filename,
  };
}

const modelEfforts = new Map();
let billingWs = null;
let billingModels = [];
let billingReconnectTimer = null;
let modelsWaiters = [];

function effortFor(modelId) {
  const info = modelEfforts.get(modelId);
  if (!info) return null;
  const free = info.free ?? [];
  if (free.includes("high")) return "high";
  if (free.length) return free[free.length - 1];
  if (info.mandatory)
    return (info.supported ?? []).includes("low") ? "low" : null;
  return null;
}

function handleModelsUpdate(data) {
  const providers = data.llm_models_external?.providers ?? [];
  for (const p of providers) {
    for (const m of p.models ?? []) {
      modelEfforts.set(m.id, {
        free: m.reasoning_policy?.free_efforts ?? null,
        supported: m.reasoning?.supported_efforts ?? null,
        mandatory: !!m.reasoning?.mandatory,
      });
    }
  }
  billingModels = providers.flatMap((p) => (p.models ?? []).map((m) => m.id));
  fillModelSelect();
  const waiters = modelsWaiters;
  modelsWaiters = [];
  for (const w of waiters) w();
}

function connectBilling() {
  if (billingWs) return;
  ensureSession()
    .then((s) => {
      if (billingWs) return;
      let ws;
      try {
        ws = new WebSocket(`${WS_BASE}/api/v1/ws?token=${s.access_token}`);
      } catch {
        scheduleBillingReconnect();
        return;
      }
      billingWs = ws;
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === "models_update") handleModelsUpdate(data);
        } catch {
          /* ignore malformed events */
        }
      };
      ws.onclose = () => {
        if (billingWs === ws) billingWs = null;
        scheduleBillingReconnect();
      };
      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      };
    })
    .catch(() => scheduleBillingReconnect());
}

function scheduleBillingReconnect() {
  if (billingReconnectTimer) return;
  billingReconnectTimer = setTimeout(() => {
    billingReconnectTimer = null;
    connectBilling();
  }, 3000);
}

function waitForModels(timeoutMs = 8000) {
  if (billingModels.length) return Promise.resolve(billingModels);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      modelsWaiters = modelsWaiters.filter((w) => w !== wrapped);
      resolve([]);
    }, timeoutMs);
    const wrapped = () => {
      clearTimeout(timer);
      resolve(billingModels);
    };
    modelsWaiters.push(wrapped);
  });
}

function fillModelSelect() {
  if (!billingModels.length) return;
  const current = modelEl.value;
  modelEl.textContent = "";
  for (const id of billingModels) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = id;
    modelEl.appendChild(opt);
  }
  const preferred =
    (current && billingModels.includes(current) && current) ||
    billingModels.find((id) => id.startsWith("anthropic/claude") && id.includes("sonnet")) ||
    billingModels.find((id) => id.startsWith("anthropic/claude")) ||
    billingModels[0];
  modelEl.value = preferred;
}

async function initModels() {
  connectBilling();
  await waitForModels();
  if (!billingModels.length) {
    setStatus("Modèles indisponibles — nouvelle tentative en cours…");
  }
}

async function captureScreenshot() {
  try {
    const res = await chrome.runtime.sendMessage({
      type: "page-capture:request",
      mode: "screenshot",
    });
    if (res && res.ok && typeof res.imageBase64 === "string" && res.imageBase64) {
      return `data:${res.imageMimeType || "image/png"};base64,${res.imageBase64}`;
    }
  } catch {
    /* capture unavailable */
  }
  return null;
}

async function chatOnce(signal) {
  const model = modelEl.value || DEFAULT_MODEL;
  const body = {
    messages: toApiMessages(),
    model,
  };
  const effort = effortFor(model);
  if (effort) body.reasoning_effort = effort;
  const res = await fetch(`${CHAT_BASE}${API_PATH}/chat`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    const err = new Error(`HTTP ${res.status} — ${detail}`);
    err.status = res.status;
    throw err;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let reasoning = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const data = chunk
        .split("\n")
        .filter((l) => l.startsWith("data: "))
        .map((l) => l.slice(6))
        .join("\n");
      if (!data) continue;
      let ev;
      try {
        ev = JSON.parse(data);
      } catch {
        continue;
      }
      if (ev.type === "text-delta") text += ev.delta ?? ev.textDelta ?? "";
      else if (ev.type === "reasoning-delta")
        reasoning += ev.delta ?? ev.textDelta ?? "";
      else if (ev.type === "error")
        throw new Error(ev.errorText || "Erreur du flux de chat");
      else if (ev.type === "abort") throw new Error("Flux interrompu");
    }
  }
  return { text, reasoning };
}

function extractJson(text) {
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i += 1) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

async function getTargetTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

async function waitForTabComplete(tabId) {
  await new Promise((resolve) => {
    const timer = setTimeout(done, NAV_TIMEOUT_MS);
    function done() {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }
    function listener(id, info) {
      if (id === tabId && info.status === "complete") done();
    }
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then((tab) => {
      if (tab?.status === "complete") done();
    });
  });
  await new Promise((r) => setTimeout(r, 800));
}

function claudeCollect(maxEls, textLimit) {
  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") return false;
    if (parseFloat(s.opacity) === 0) return false;
    return true;
  }
  function nameOf(el) {
    const direct =
      el.getAttribute("aria-label") ||
      el.getAttribute("alt") ||
      el.getAttribute("title") ||
      el.getAttribute("placeholder") ||
      "";
    if (direct) return direct.trim().replace(/\s+/g, " ").slice(0, 80);
    if (el.tagName === "SELECT") {
      const sel = el.selectedOptions?.[0]?.text;
      if (sel) return sel.trim().slice(0, 80);
    }
    if (el.tagName === "INPUT" && (el.type === "checkbox" || el.type === "radio"))
      return "(case à cocher)";
    const own = (el.innerText || el.textContent || "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 80);
    if (own) return own;
    if (el.tagName === "INPUT" && el.type !== "hidden")
      return String(el.value ?? "").trim().slice(0, 80) || "(champ vide)";
    return "";
  }
  const selector =
    "a[href],button,input,textarea,select,summary,[role],[onclick],[tabindex],[contenteditable]";
  const out = [];
  let ref = 1;
  for (const el of document.querySelectorAll(selector)) {
    if (out.length >= maxEls) break;
    if (el.closest("[aria-hidden='true']")) continue;
    if (!visible(el)) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === "input" && (el.type === "hidden" || el.type === "submit")) {
      if (el.type === "hidden") continue;
    }
    const role =
      el.getAttribute("role") ||
      (tag === "a"
        ? "link"
        : tag === "button"
          ? "button"
          : tag === "select"
            ? "select"
            : tag === "textarea"
              ? "textbox"
              : tag === "input"
                ? el.type || "text"
                : tag === "summary"
                  ? "summary"
                  : "");
    const name = nameOf(el);
    let extra = "";
    if (tag === "a" && el.getAttribute("href")) {
      try {
        const u = new URL(el.getAttribute("href"), location.href);
        if (u.protocol.startsWith("http"))
          extra = u.origin + u.pathname + (u.search || "");
      } catch {
        /* ignore malformed href */
      }
    }
    if (tag === "input" && (el.type === "checkbox" || el.type === "radio"))
      extra += el.checked ? " [coché]" : " [non coché]";
    if (tag === "select")
      extra +=
        " [options: " +
        Array.from(el.options ?? [])
          .slice(0, 8)
          .map((o) => o.text)
          .join(" | ") +
        "]";
    if (tag === "input" || tag === "textarea") {
      const v = String(el.value ?? "").trim();
      if (v) extra += ` [valeur: ${v.slice(0, 40)}]`;
    }
    const disabled =
      el.disabled === true || el.getAttribute("aria-disabled") === "true";
    if (!name && !extra) continue;
    out.push([ref, tag, role, name || "(sans nom)", extra, disabled ? "disabled" : ""]);
    ref += 1;
  }
  const text = (document.body?.innerText || "")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, textLimit);
  return { url: location.href, title: document.title, elements: out, text };
}

function claudeAct(cmd) {
  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return (
      s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity) !== 0
    );
  }
  const selector =
    "a[href],button,input,textarea,select,summary,[role],[onclick],[tabindex],[contenteditable]";
  const list = [];
  for (const el of document.querySelectorAll(selector)) {
    if (el.closest("[aria-hidden='true']")) continue;
    if (!visible(el)) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === "input" && el.type === "hidden") continue;
    list.push(el);
    if (list.length >= 10000) break;
  }
  if (cmd.action === "scroll") {
    const amount = Math.max(100, Math.min(3000, cmd.amount ?? 700));
    window.scrollBy({
      top: cmd.direction === "up" ? -amount : amount,
      behavior: "instant",
    });
    return { ok: true, info: `défilement ${cmd.direction ?? "down"} de ${amount}px` };
  }
  if (cmd.action === "read") {
    return {
      ok: true,
      info: (document.body?.innerText || "")
        .replace(/\n{3,}/g, "\n\n")
        .slice(0, 6000),
    };
  }
  const el = list[cmd.ref - 1];
  if (!el) return { ok: false, info: `ref ${cmd.ref} introuvable sur la page` };
  const tag = el.tagName.toLowerCase();
  try {
    el.scrollIntoView({ block: "center" });
  } catch {
    /* scrollIntoView can be unavailable in unusual frames */
  }
  if (cmd.action === "click") {
    const r = el.getBoundingClientRect();
    const opts = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2,
    };
    try {
      el.dispatchEvent(new PointerEvent("pointerdown", opts));
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      el.dispatchEvent(new PointerEvent("pointerup", opts));
      el.dispatchEvent(new MouseEvent("mouseup", opts));
    } catch {
      /* PointerEvent may be unavailable in odd frames */
    }
    el.click();
    return { ok: true, info: `cliqué: ${(el.innerText || tag).slice(0, 60)}` };
  }
  if (cmd.action === "type") {
    el.focus();
    const text = String(cmd.text ?? "");
    if (el.isContentEditable) {
      el.textContent = text;
      el.dispatchEvent(new InputEvent("input", { bubbles: true }));
    } else {
      const proto =
        tag === "textarea" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) setter.call(el, text);
      else el.value = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (cmd.submit) {
      el.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          bubbles: true,
        })
      );
      el.dispatchEvent(
        new KeyboardEvent("keyup", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          bubbles: true,
        })
      );
      const form = el.closest("form");
      if (form) {
        try {
          form.requestSubmit();
        } catch {
          const submitBtn = form.querySelector("[type='submit']");
          if (submitBtn) submitBtn.click();
        }
      }
    }
    return { ok: true, info: `saisi ${text.length} caractère(s) dans ${tag}` };
  }
  if (cmd.action === "select") {
    if (tag !== "select") return { ok: false, info: "l'élément n'est pas un select" };
    const wanted = String(cmd.text ?? "").toLowerCase();
    let matched = false;
    for (const opt of el.options) {
      if (opt.text.toLowerCase().includes(wanted)) {
        el.value = opt.value;
        matched = true;
        break;
      }
    }
    if (!matched) return { ok: false, info: `option « ${cmd.text} » introuvable` };
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return { ok: true, info: `sélectionné: ${el.selectedOptions[0]?.text ?? ""}` };
  }
  return { ok: false, info: `action inconnue: ${cmd.action}` };
}

async function runInTab(tabId, fn, args) {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    world: "ISOLATED",
    func: fn,
    args,
  });
  return result?.result ?? null;
}

async function snapshotPage(tabId) {
  return runInTab(tabId, claudeCollect, [MAX_ELEMENTS, SNAPSHOT_TEXT_LIMIT]);
}

async function actInPage(tabId, cmd) {
  return runInTab(tabId, claudeAct, [cmd]);
}

function formatObservation(state, extra) {
  const lines = [];
  if (extra) lines.push(extra, "");
  lines.push(`URL: ${state.url}`);
  lines.push(`Titre: ${state.title}`, "");
  lines.push("Éléments interactifs:");
  for (const [ref, tag, role, name, extra2, disabled] of state.elements) {
    const bits = [`[${ref}] <${tag}> role=${role} "${name}"`];
    if (extra2) bits.push(extra2);
    if (disabled) bits.push("DÉSACTIVÉ");
    lines.push(bits.join(" "));
  }
  if (state.elements.length === 0) lines.push("(aucun élément détecté)");
  lines.push("", "Texte visible (extrait):", state.text || "(vide)");
  return lines.join("\n");
}

async function doAction(cmd) {
  if (cmd.action === "screenshot") {
    const url = await captureScreenshot();
    return url
      ? {
          ok: true,
          info: "capture d'écran effectuée, jointe à la prochaine observation",
          screenshot: url,
        }
      : { ok: false, info: "capture d'écran impossible" };
  }
  if (cmd.action === "wait") {
    await new Promise((r) => setTimeout(r, Math.min(10000, cmd.ms ?? 1500)));
    return { ok: true, info: "attente terminée" };
  }
  if (cmd.action === "navigate") {
    await chrome.tabs.update(targetTabId, { url: cmd.url });
    await waitForTabComplete(targetTabId);
    return { ok: true, info: `navigation vers ${cmd.url}` };
  }
  if (cmd.action === "back") {
    await chrome.tabs.goBack(targetTabId);
    await waitForTabComplete(targetTabId);
    return { ok: true, info: "retour page précédente" };
  }
  if (cmd.action === "newTab") {
    const tab = await chrome.tabs.create({ url: cmd.url, active: true });
    targetTabId = tab.id;
    await waitForTabComplete(targetTabId);
    return { ok: true, info: `nouvel onglet ${cmd.url} (contexte déplacé)` };
  }
  return actInPage(targetTabId, cmd);
}

async function chatWithRetry(signal) {
  try {
    return await chatOnce(signal);
  } catch (err) {
    if (err.name === "AbortError") throw err;
    if (err.status === 401 || err.status === 403) {
      session = null;
      await ensureSession();
      return chatOnce(signal);
    }
    if (err.status === 503) {
      if (billingWs) {
        try {
          billingWs.close();
        } catch {
          /* ignore */
        }
      }
      await new Promise((r) => setTimeout(r, 2500));
      if (!billingModels.length) await waitForModels(8000);
      return chatOnce(signal);
    }
    throw err;
  }
}

function checkStop() {
  if (stopRequested) throw new Error("STOP");
}

async function runAgent(goal) {
  apiMessages = [{ role: "user", parts: [textPart(goal)] }];
  resultLine = "";
  pendingImage = null;
  running = true;
  stopRequested = false;
  abortController = new AbortController();
  runBtn.disabled = true;
  stopBtn.disabled = false;
  addLog("goal", "Objectif", goal);
  try {
    setStatus("Vérification de la session…", "busy");
    await ensureSession();
    if (!modelEl.value) {
      await initModels();
      if (!modelEl.value)
        throw new Error(
          "Liste des modèles indisponible (serveur injoignable). Réessaie dans quelques secondes."
        );
    }
    targetTabId = await getTargetTab();
    if (targetTabId == null) throw new Error("Aucun onglet actif trouvé.");

    for (let step = 1; step <= MAX_STEPS; step += 1) {
      checkStop();
      setStatus(`Étape ${step}/${MAX_STEPS} — lecture de la page…`, "busy");
      let state = await snapshotPage(targetTabId);
      if (!state) {
        await waitForTabComplete(targetTabId);
        state = await snapshotPage(targetTabId);
      }
      if (!state)
        throw new Error(
          "Impossible de lire cet onglet (pages chrome://, Chrome Web Store et autres pages internes non scriptables). Ouvre un site web normal et relance."
        );

      const isStep = apiMessages.length > 1;
      const obsParts = [
        textPart(
          `OBSERVATION${isStep ? " (après ton action)" : ""}:\n${formatObservation(state, resultLine)}`
        ),
      ];
      const shot = shotEl.checked || pendingImage
        ? await captureScreenshot()
        : null;
      const shotUrl = shotEl.checked ? shot : pendingImage;
      if (shotUrl) {
        const imgPart = filePart(shotUrl, "screenshot.png");
        if (imgPart) {
          obsParts.push(imgPart);
          addLog("obs", "Screenshot", "Capture jointe à cette observation.");
        }
      }
      pendingImage = null;
      apiMessages.push({ role: "user", parts: obsParts });

      checkStop();
      setStatus(`Étape ${step}/${MAX_STEPS} — réflexion…`, "busy");
      const { text } = await chatWithRetry(abortController.signal);
      const action = extractJson(text);
      apiMessages.push({ role: "assistant", parts: [textPart(text)] });
      if (!action || typeof action.action !== "string") {
        addLog("error", "Réponse non valide", text.slice(0, 500));
        throw new Error("Le modèle n'a pas renvoyé d'action JSON.");
      }

      addLog(
        "step",
        `Étape ${step}`,
        JSON.stringify(action, null, 2)
      );
      if (action.action === "done") {
        addLog("final", "Terminé", action.summary || "Objectif atteint.");
        setStatus("Terminé ✓");
        return;
      }
      if (action.action === "fail") {
        addLog("error", "Échec", action.reason || "Tâche impossible.");
        setStatus("Échec", "error");
        return;
      }

      checkStop();
      setStatus(`Étape ${step}/${MAX_STEPS} — action: ${action.action}…`, "busy");
      let result;
      try {
        result = await doAction(action);
      } catch (err) {
        result = { ok: false, info: `erreur d'exécution: ${err.message}` };
      }
      const obs = result?.ok
        ? `RÉSULTAT: OK — ${result.info ?? ""}`
        : `RÉSULTAT: ERREUR — ${result?.info ?? "échec de l'action"}`;
      addLog("obs", "Résultat", obs.slice(0, 1500));
      resultLine = obs.slice(0, 6000);
      if (result?.ok && result.screenshot) pendingImage = result.screenshot;
    }
    addLog("error", "Limite", `${MAX_STEPS} étapes atteintes sans conclusion.`);
    setStatus("Limite d'étapes", "error");
  } catch (err) {
    if (err.message === "STOP" || err.name === "AbortError") {
      setStatus("Arrêté");
    } else {
      addLog("error", "Erreur", err.message);
      setStatus(err.message, "error");
    }
  } finally {
    running = false;
    runBtn.disabled = false;
    stopBtn.disabled = true;
    abortController = null;
  }
}

runBtn.addEventListener("click", () => {
  const goal = inputEl.value.trim();
  if (!goal || running) return;
  inputEl.value = "";
  runAgent(goal);
});

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    runBtn.click();
  }
});

stopBtn.addEventListener("click", () => {
  stopRequested = true;
  abortController?.abort();
});

newBtn.addEventListener("click", () => {
  if (running) return;
  apiMessages = [];
  resultLine = "";
  pendingImage = null;
  logEl.textContent = "";
  setStatus("Prêt");
});

chatBtn.addEventListener("click", () => {
  location.href = chrome.runtime.getURL("src/apps/sidepanel/index.html");
});

addLog(
  "obs",
  "Comment ça marche",
  "Décris une tâche ci-dessous puis « Lancer l'agent » : il agira directement dans l'onglet actif (clics, saisie, navigation), étape par étape, avec un screenshot de la page à chaque étape. L'onglet doit rester visible."
);

ensureSession()
  .then(async (s) => {
    connectBilling();
    await initModels();
    setStatus(
      s.auth === "authorized"
        ? `Prêt — connecté${modelEl.value ? ` (${modelEl.value})` : ""}`
        : `Prêt — session anonyme${modelEl.value ? ` (${modelEl.value})` : ""}`
    );
  })
  .catch((err) => {
    setStatus(`Session indisponible: ${err.message}`, "error");
    addLog(
      "error",
      "Session",
      "Ouvre le panneau de chat une première fois pour initialiser ta session AI Sidebar, puis réessaie."
    );
  });
