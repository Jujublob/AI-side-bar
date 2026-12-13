(() => {
  "use strict";
  if (window.__claudePageAgent) return;
  window.__claudePageAgent = true;

  const CHAT_URL_PART = "/api/v1/chat";
  const MAX_STEPS = 25;
  const SNAPSHOT_MAX_ELEMENTS = 120;
  const SNAPSHOT_TEXT_LIMIT = 1500;

  const AGENT_PROTOCOL = `[PROTOCOLE AGENT — instructions système]
Tu es Claude, un agent qui contrôle directement le navigateur de l'utilisateur (onglet actif). Tu peux cliquer, saisir, naviguer.

Format de réponse OBLIGATOIRE à chaque tour :
1. Une courte phrase en français disant ce que tu fais (ou ta réponse normale).
2. Puis, sur la DERNIÈRE ligne, EXACTEMENT UN objet JSON, rien après :
{"action":"click","ref":N}
{"action":"type","ref":N,"text":"texte","submit":true|false}
{"action":"select","ref":N,"text":"libellé de l'option"}
{"action":"scroll","direction":"down"|"up","amount":700}
{"action":"navigate","url":"https://..."}
{"action":"back"}
{"action":"newTab","url":"https://..."}
{"action":"read"}
{"action":"wait","ms":1500}
{"action":"done","summary":"résumé court"}
{"action":"fail","reason":"pourquoi impossible"}

Règles :
- Les [ref] viennent de la dernière « ÉTAT DE LA PAGE ACTIVE » ci-joint ; ils changent à chaque page.
- Utilise le screenshot joint pour comprendre la mise en page et vérifier tes actions.
- "submit":true pour valider un formulaire après saisie.
- Si aucune action navigateur n'est nécessaire, termine par {"action":"done","summary":"..."}.
- Dès que l'objectif de l'utilisateur est atteint, termine par "done".`;

  const state = { enabled: true, steps: 0, synthetic: false, working: false };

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
      if (tag === "input" && el.type === "hidden") continue;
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
        } catch {}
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
    } catch {}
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
      } catch {}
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
        const enter = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true };
        el.dispatchEvent(new KeyboardEvent("keydown", enter));
        el.dispatchEvent(new KeyboardEvent("keyup", enter));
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

  async function activeTab() {
    const win = await chrome.windows.getCurrent();
    const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
    return tab ?? null;
  }

  async function runInTab(tabId, fn, args) {
    try {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId },
        world: "ISOLATED",
        func: fn,
        args,
      });
      return result?.result ?? null;
    } catch {
      return null;
    }
  }

  async function waitTabComplete(tabId) {
    try {
      await new Promise((resolve) => {
        const done = () => {
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        };
        const listener = (id, info) => {
          if (id === tabId && info.status === "complete") done();
        };
        chrome.tabs.onUpdated.addListener(listener);
        chrome.tabs.get(tabId).then((tab) => {
          if (tab?.status === "complete") done();
        });
        setTimeout(done, 12000);
      });
      await new Promise((r) => setTimeout(r, 800));
    } catch {}
  }

  async function screenshotDataUrl() {
    try {
      const res = await chrome.runtime.sendMessage({
        type: "page-capture:request",
        mode: "screenshot",
      });
      if (res?.ok && typeof res.imageBase64 === "string" && res.imageBase64) {
        return `data:${res.imageMimeType || "image/png"};base64,${res.imageBase64}`;
      }
    } catch {}
    return null;
  }

  function formatSnapshot(snap) {
    const lines = [
      `URL: ${snap.url}`,
      `Titre: ${snap.title}`,
      `Éléments interactifs ([ref] · type · nom · infos · état) :`,
      ...snap.elements.map(
        (e) => `  [${e[0]}] ${e[2] || e[1]} — ${e[3]}${e[4] ? ` — ${e[4]}` : ""}${e[5] ? ` — ${e[5]}` : ""}`
      ),
      `Texte visible (extrait) :`,
      snap.text,
    ];
    return lines.join("\n");
  }

  function extractAssistantText(sseText) {
    let out = "";
    for (const line of sseText.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const ev = JSON.parse(payload);
        if (ev.type === "text-delta") out += ev.delta ?? ev.textDelta ?? "";
      } catch {}
    }
    return out;
  }

  function extractAction(text) {
    const keyIndex = text.lastIndexOf('"action"');
    if (keyIndex < 0) return null;
    const start = text.lastIndexOf("{", keyIndex);
    if (start < 0) return null;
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
            const obj = JSON.parse(text.slice(start, i + 1));
            return typeof obj?.action === "string" ? obj : null;
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }

  function findComposer() {
    const candidates = [
      ...document.querySelectorAll("textarea, input[type='text'], [contenteditable='true']"),
    ];
    const usable = candidates.filter((el) => {
      if (el.id === "rename-chat-input" || el.id === "support-content") return false;
      const r = el.getBoundingClientRect();
      return r.width > 40 && r.height > 10 && el.offsetParent !== null;
    });
    if (!usable.length) return null;
    usable.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
    return usable[0];
  }

  function autoSend(text) {
    const el = findComposer();
    if (!el) return false;
    try {
      el.focus();
      if (el.isContentEditable) {
        document.execCommand("selectAll", false, null);
        document.execCommand("insertText", false, text);
      } else {
        const proto =
          el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
        if (setter) setter.call(el, text);
        else el.value = text;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const enter = {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      };
      el.dispatchEvent(new KeyboardEvent("keydown", enter));
      el.dispatchEvent(new KeyboardEvent("keyup", enter));
      const form = el.closest("form");
      if (form) {
        try {
          form.requestSubmit();
        } catch {}
      }
      return true;
    } catch {
      return false;
    }
  }

  async function executeAndContinue(cmd) {
    if (state.working) return;
    state.working = true;
    try {
      let result = null;
      if (cmd.action === "wait") {
        await new Promise((r) => setTimeout(r, Math.min(10000, cmd.ms ?? 1500)));
        result = { ok: true, info: "attente terminée" };
      } else if (cmd.action === "navigate" || cmd.action === "newTab" || cmd.action === "back") {
        const tab = await activeTab();
        if (tab?.id == null) {
          result = { ok: false, info: "aucun onglet actif" };
        } else if (cmd.action === "navigate") {
          await chrome.tabs.update(tab.id, { url: cmd.url });
          await waitTabComplete(tab.id);
          result = { ok: true, info: `navigation vers ${cmd.url}` };
        } else if (cmd.action === "newTab") {
          const t = await chrome.tabs.create({ url: cmd.url, active: true });
          await waitTabComplete(t.id);
          result = { ok: true, info: `nouvel onglet ${cmd.url}` };
        } else {
          await chrome.tabs.goBack(tab.id);
          await waitTabComplete(tab.id);
          result = { ok: true, info: "retour page précédente" };
        }
      } else {
        const tab = await activeTab();
        result =
          tab?.id != null
            ? await runInTab(tab.id, claudeAct, [cmd])
            : { ok: false, info: "aucun onglet actif" };
      }
      state.steps += 1;
      const observation = `[OBSERVATION AGENT] Résultat de ton action ${cmd.action} : ${JSON.stringify(result ?? { ok: false, info: "échec" })}\nContinue avec la prochaine action (ou "done" si l'objectif est atteint).`;
      state.synthetic = true;
      const sent = autoSend(observation);
      if (!sent) {
        state.synthetic = false;
        state.steps = 0;
      }
    } finally {
      state.working = false;
    }
  }

  function handleReply(sseText) {
    try {
      const text = extractAssistantText(sseText);
      const cmd = extractAction(text);
      if (!cmd) {
        state.steps = 0;
        return;
      }
      if (cmd.action === "done" || cmd.action === "fail") {
        state.steps = 0;
        return;
      }
      if (state.steps >= MAX_STEPS) {
        state.steps = 0;
        return;
      }
      executeAndContinue(cmd);
    } catch {}
  }

  function textPart(t) {
    return { type: "text", text: t };
  }

  function filePart(dataUrl) {
    return {
      type: "file",
      mediaType: "image/png",
      url: dataUrl,
      filename: "screenshot.png",
    };
  }

  const nativeFetch = window.fetch.bind(window);
  window.__claudeNativeFetch = nativeFetch;

  window.fetch = async function (input, init) {
    let requestInit = init ?? {};
    let isAgentChat = false;
    try {
      const url =
        typeof input === "string" ? input : (input?.url ?? String(input ?? ""));
      const method = String(requestInit.method ?? input?.method ?? "GET").toUpperCase();
      if (
        state.enabled &&
        !state.working &&
        url.includes(CHAT_URL_PART) &&
        method === "POST" &&
        typeof requestInit.body === "string"
      ) {
        const body = JSON.parse(requestInit.body);
        if (Array.isArray(body.messages) && body.messages.length) {
          const wasSynthetic = state.synthetic;
          state.synthetic = false;
          if (!wasSynthetic) state.steps = 0;
          if (state.steps < MAX_STEPS) {
            const lastUser = [...body.messages]
              .reverse()
              .find((m) => m?.role === "user" && Array.isArray(m.parts));
            if (lastUser) {
              const parts = [textPart(AGENT_PROTOCOL)];
              const tab = await activeTab();
              if (tab?.id != null) {
                const snap = await runInTab(tab.id, claudeCollect, [
                  SNAPSHOT_MAX_ELEMENTS,
                  SNAPSHOT_TEXT_LIMIT,
                ]);
                if (snap) {
                  parts.push(textPart(`ÉTAT DE LA PAGE ACTIVE:\n${formatSnapshot(snap)}`));
                  const shot = await screenshotDataUrl();
                  if (shot) parts.push(filePart(shot));
                }
              }
              lastUser.parts = [...parts, ...lastUser.parts];
              requestInit = { ...requestInit, body: JSON.stringify(body) };
              isAgentChat = true;
            }
          }
        }
      }
    } catch {
      isAgentChat = false;
    }
    const response = await nativeFetch(input, requestInit);
    if (isAgentChat && response.ok && response.body) {
      try {
        response.clone().text().then(handleReply).catch(() => {});
      } catch {}
    }
    return response;
  };

  function mountPill() {
    if (document.getElementById("claude-agent-pill")) return;
    const pill = document.createElement("button");
    pill.id = "claude-agent-pill";
    pill.style.cssText = [
      "position:fixed",
      "bottom:10px",
      "right:10px",
      "z-index:2147483647",
      "padding:4px 10px",
      "border-radius:999px",
      "border:1px solid rgba(255,255,255,.2)",
      "background:#1f1e1d",
      "color:#f5f4f3",
      "font:600 11px/1.4 system-ui,sans-serif",
      "cursor:pointer",
      "opacity:.8",
      "box-shadow:0 2px 8px rgba(0,0,0,.35)",
    ].join(";");
    const render = () => {
      pill.textContent = state.enabled ? "🕷 Agent : ON" : "🕷 Agent : OFF";
      pill.style.borderColor = state.enabled
        ? "rgba(217,119,87,.8)"
        : "rgba(255,255,255,.2)";
      pill.title = state.enabled
        ? "L'IA contrôle le navigateur (cliquer pour désactiver)"
        : "L'IA ne contrôle pas le navigateur (cliquer pour activer)";
    };
    pill.addEventListener("click", () => {
      state.enabled = !state.enabled;
      if (!state.enabled) {
        state.steps = 0;
        state.synthetic = false;
      }
      chrome.storage.local.set({ claudePageAgentEnabled: state.enabled });
      render();
    });
    chrome.storage.local
      .get("claudePageAgentEnabled")
      .then((v) => {
        if (typeof v?.claudePageAgentEnabled === "boolean") {
          state.enabled = v.claudePageAgentEnabled;
        }
        render();
      })
      .catch(render);
    document.body.appendChild(pill);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountPill, { once: true });
  } else {
    mountPill();
  }
})();
