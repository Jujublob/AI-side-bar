const AUTH_BASE = "https://auth.aisidebar.pro";
const CHAT_BASE = "https://chat.aisidebar.pro";
const API_PATH = "/api/v1";
const SESSION_KEY = "@aichatpro/session";
const WS_BASE = "wss://billing.aisidebar.pro";
const PREFERRED_MODEL = "anthropic/claude-sonnet-5.5";
const HISTORY_LIMIT = 24;
const QUEUE_LIMIT = 20;
const STALE_MS = 10 * 60 * 1000;
const RATE_MAX = 30;
const RATE_WINDOW = 10 * 60 * 1000;

const DISCORD_API = "https://discord.com/api/v9";
const CHANNEL_ID = "1581774502713495712";
const GUILD_ID = "1581067732093370521";
const POLL_MS = 4000;
const POSTED_KEEP = 50;
const CHUNK_SIZE = 1800;

let session = null;
let billingWs = null;
let billingModels = [];
let billingReconnectTimer = null;
let modelsWaiters = [];
let history = [];
const callTimes = [];

let config = { token: "", enabled: true };
let lastMessageId = null;
const ourPostedIds = new Set();
const queue = [];
let processing = false;
let loopRunning = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOG = (...a) => console.log("[Claude Relay SW]", ...a);

const pendingCC = new Map();

function parseCCMarker(text) {
  const m = /^\[CC:([QA]):([a-zA-Z0-9]+):(\d+)\/(\d+)\] ?/.exec(String(text || ""));
  if (!m) return null;
  return {
    kind: m[1],
    req: m[2],
    i: Number(m[3]),
    n: Number(m[4]),
    rest: String(text).slice(m[0].length),
  };
}

function contentToText(content) {
  if (!Array.isArray(content)) return String(content ?? "").trim();
  return content
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function systemToText(system) {
  if (typeof system === "string") return system.trim();
  if (Array.isArray(system))
    return system
      .map((b) => (b?.type === "text" && typeof b.text === "string" ? b.text : ""))
      .join("\n")
      .trim();
  return "";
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

async function persistHistory() {
  try {
    await chrome.storage.session.set({ relayHistory: history.slice(-HISTORY_LIMIT) });
  } catch {
    /* session storage unavailable */
  }
}

chrome.storage.session
  .get(["relayHistory", "relayLastMessageId", "relayPostedIds"])
  .then((v) => {
    if (Array.isArray(v?.relayHistory)) history = v.relayHistory;
    if (v?.relayLastMessageId) lastMessageId = v.relayLastMessageId;
    if (Array.isArray(v?.relayPostedIds)) {
      for (const id of v.relayPostedIds) ourPostedIds.add(id);
    }
  })
  .catch(() => {});

async function persistRelayState() {
  try {
    await chrome.storage.session.set({
      relayLastMessageId: lastMessageId,
      relayPostedIds: [...ourPostedIds].slice(-POSTED_KEEP),
    });
  } catch {
    /* session storage unavailable */
  }
}

async function chatOnce(body) {
  const res = await fetch(`${CHAT_BASE}${API_PATH}/chat`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const err = new Error(`HTTP ${res.status} — ${detail.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let ev = null;
      try {
        ev = JSON.parse(payload);
      } catch {
        continue;
      }
      if (ev.type === "text-delta") out += ev.delta ?? ev.textDelta ?? "";
      else if (ev.type === "error")
        throw new Error(ev.errorText || "erreur API chat");
    }
  }
  return out.trim();
}

async function chatWithRetry(body) {
  try {
    return await chatOnce(body);
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      session = null;
      await ensureSession();
      return chatOnce(body);
    }
    if (err.status === 503) {
      if (billingWs) {
        try {
          billingWs.close();
        } catch {
          /* ignore */
        }
      }
      await sleep(2500);
      if (!billingModels.length) await waitForModels(6000);
      return chatOnce(body);
    }
    throw err;
  }
}

async function aiReply(text, author) {
  await ensureSession();
  connectBilling();
  if (!billingModels.length) await waitForModels(6000);
  history.push({
    role: "user",
    text: `Message Discord de ${author} sur le salon « termux » :\n${text}\n\n(Tu es Claude, assistant sur ce salon. Réponds de façon concise en français.)`,
  });
  if (history.length > HISTORY_LIMIT) history = history.slice(-HISTORY_LIMIT);
  await persistHistory();
  const model = billingModels.includes(PREFERRED_MODEL)
    ? PREFERRED_MODEL
    : (billingModels.find((id) => id.startsWith("anthropic/claude")) ??
      PREFERRED_MODEL);
  const body = {
    messages: history.map((m, i) => ({
      id: `relay-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
      role: m.role,
      parts: [{ type: "text", text: m.text }],
    })),
    model,
  };
  const effort = effortFor(model);
  if (effort) body.reasoning_effort = effort;
  const reply = await chatWithRetry(body);
  history.push({ role: "assistant", text: reply });
  if (history.length > HISTORY_LIMIT) history = history.slice(-HISTORY_LIMIT);
  await persistHistory();
  return reply;
}

async function aiReplyConversation(payload) {
  await ensureSession();
  connectBilling();
  if (!billingModels.length) await waitForModels(6000);
  const model = billingModels.includes(PREFERRED_MODEL)
    ? PREFERRED_MODEL
    : (billingModels.find((id) => id.startsWith("anthropic/claude")) ??
      PREFERRED_MODEL);
  const conv = [];
  for (const m of Array.isArray(payload?.messages) ? payload.messages : []) {
    const t = contentToText(m?.content);
    if (t) conv.push({ role: m.role === "assistant" ? "assistant" : "user", text: t });
  }
  if (!conv.length) throw new Error("requête Claude Code sans contenu texte");
  const sys = systemToText(payload?.system);
  if (sys) {
    if (conv[0].role === "user") conv[0].text = `${sys}\n\n---\n\n${conv[0].text}`;
    else conv.unshift({ role: "user", text: sys });
  }
  const body = {
    messages: conv.map((m, i) => ({
      id: `cc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
      role: m.role,
      parts: [{ type: "text", text: m.text }],
    })),
    model,
  };
  const effort = effortFor(model);
  if (effort) body.reasoning_effort = effort;
  return chatWithRetry(body);
}

function handleBridgeChunk(msg, text) {
  const p = parseCCMarker(text);
  if (!p || p.kind !== "Q") return;
  const now = Date.now();
  for (const [k, v] of pendingCC) {
    if (now - v.ts > STALE_MS) pendingCC.delete(k);
  }
  let entry = pendingCC.get(p.req);
  if (!entry) {
    entry = {
      parts: new Map(),
      n: p.n,
      anchorId: msg.message_reference?.message_id ?? msg.id,
      ts: now,
    };
    pendingCC.set(p.req, entry);
  }
  if (!entry.parts.has(p.i)) entry.parts.set(p.i, p.rest);
  if (entry.parts.size < entry.n) return;
  pendingCC.delete(p.req);
  let payloadText = "";
  for (let i = 1; i <= entry.n; i++) payloadText += entry.parts.get(i) ?? "";
  processClaudeCodeRequest(p.req, entry.anchorId, payloadText);
}

async function processClaudeCodeRequest(req, anchorId, payloadText) {
  await setStatus("running");
  try {
    const payload = JSON.parse(payloadText);
    const reply = await aiReplyConversation(payload);
    LOG(
      `requête Claude Code ${req} traitée, réponse ${reply.length} caractères`
    );
    await postReply(reply, { kind: "A", req, anchorId });
    await setStatus("running");
  } catch (err) {
    LOG("échec requête Claude Code:", err?.message ?? err);
    await setStatus("error", err?.message ?? String(err));
    try {
      await postReply(`ERREUR: ${err?.message ?? String(err)}`, {
        kind: "A",
        req,
        anchorId,
      });
    } catch {
      /* ignore */
    }
  }
}

async function setStatus(state, detail = "") {
  try {
    await chrome.storage.local.set({
      relayStatus: { state, detail: String(detail).slice(0, 300), ts: Date.now() },
    });
  } catch {
    /* ignore */
  }
}

function discordHeaders() {
  return {
    Authorization: `Bot ${config.token}`,
    "Content-Type": "application/json",
  };
}

async function postMessage(body, attempts = 0) {
  const res = await fetch(`${DISCORD_API}/channels/${CHANNEL_ID}/messages`, {
    method: "POST",
    headers: discordHeaders(),
    body: JSON.stringify(body),
  });
  if (res.status === 429) {
    if (attempts >= 3) throw new Error("rate limit Discord persistant (429)");
    const data = await res.json().catch(() => ({}));
    await sleep(Math.ceil((data.retry_after ?? 1) * 1000));
    return postMessage(body, attempts + 1);
  }
  if (!res.ok) throw new Error(`post Discord HTTP ${res.status}`);
  const msg = await res.json().catch(() => null);
  if (msg?.id) {
    ourPostedIds.add(msg.id);
    if (ourPostedIds.size > POSTED_KEEP) {
      const it = ourPostedIds.values().next();
      ourPostedIds.delete(it.value);
    }
    await persistRelayState();
  }
  return true;
}

async function postReply(content, cc = null) {
  const text = String(content ?? "").trim() || "(réponse vide)";
  const parts = [];
  for (let i = 0; i < text.length; i += CHUNK_SIZE) {
    parts.push(text.slice(i, i + CHUNK_SIZE));
  }
  if (!parts.length) parts.push("");
  for (let i = 0; i < parts.length; i++) {
    const body = { content: parts[i] };
    if (cc) {
      body.content = `[CC:${cc.kind}:${cc.req}:${i + 1}/${parts.length}] ${parts[i]}`;
      body.message_reference = { message_id: cc.anchorId };
    }
    await postMessage(body);
    await sleep(400);
  }
  return true;
}

function rateLimitWaitMs() {
  const now = Date.now();
  while (callTimes.length && now - callTimes[0] > RATE_WINDOW) callTimes.shift();
  if (callTimes.length >= RATE_MAX) {
    return RATE_WINDOW - (now - callTimes[0]) + 500;
  }
  callTimes.push(now);
  return 0;
}

async function processQueue() {
  if (processing) return;
  processing = true;
  while (queue.length) {
    const waitMs = rateLimitWaitMs();
    if (waitMs > 0) {
      await sleep(waitMs);
      continue;
    }
    const item = queue.shift();
    if (Date.now() - item.ts > STALE_MS) continue;
    try {
      LOG("envoi à l'IA du message de", item.author, JSON.stringify(item.text.slice(0, 60)));
      const reply = await aiReply(item.text, item.author);
      LOG("réponse IA :", JSON.stringify(reply.slice(0, 80)));
      await postReply(reply);
      LOG("réponse postée dans le salon");
      await setStatus("running");
    } catch (err) {
      LOG("échec:", err?.message ?? err);
      await setStatus("error", err?.message ?? String(err));
    }
    await sleep(1200);
  }
  processing = false;
}

let accessDiag = null;

async function diagnose403() {
  if (accessDiag && Date.now() - accessDiag.ts < 3600000) return accessDiag.text;
  let text = "";
  try {
    const me = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bot ${config.token}` },
    });
    if (me.status === 401) {
      text = "Token invalide (401) — re-colle le token du bot dans les options.";
    } else if (me.ok) {
      const u = await me.json();
      text = `Token = bot « ${u.username} » (${u.id}).`;
      const gs = await fetch(`${DISCORD_API}/users/@me/guilds`, {
        headers: { Authorization: `Bot ${config.token}` },
      });
      if (gs.ok) {
        const guilds = await gs.json().catch(() => []);
        const present = Array.isArray(guilds) && guilds.some((g) => g.id === GUILD_ID);
        text += present
          ? " Bot présent sur le serveur → permissions du salon insuffisantes : ré-invite-le via le bouton « Inviter le bot »."
          : " Bot ABSENT du serveur « IA terminal » → ce n'est pas le bon bot (Blobot ?) : colle son token, ou invite-le via le bouton.";
      }
    }
  } catch {
    /* diagnostic indisponible */
  }
  accessDiag = { ts: Date.now(), text };
  return text;
}

async function tick() {
  const after = lastMessageId ? `&after=${lastMessageId}` : "";
  const res = await fetch(
    `${DISCORD_API}/channels/${CHANNEL_ID}/messages?limit=100${after}`,
    { headers: { Authorization: `Bot ${config.token}` } }
  );
  if (res.status === 401) throw new Error("Token du bot invalide (401)");
  if (res.status === 403) {
    const diag = await diagnose403();
    throw new Error(
      `Accès refusé au salon (403). ${diag || "Ré-invite le bot via le bouton « Inviter le bot » des options."}`
    );
  }
  if (res.status === 429) {
    const data = await res.json().catch(() => ({}));
    await sleep(Math.ceil((data.retry_after ?? 1) * 1000));
    return;
  }
  if (!res.ok) throw new Error(`Discord HTTP ${res.status}`);
  const msgs = await res.json();
  if (!Array.isArray(msgs) || !msgs.length) return;
  const newest = msgs[0].id;
  if (!lastMessageId) {
    lastMessageId = newest;
    await persistRelayState();
    LOG("démarrage — historique ignoré, dernier message:", newest);
    return;
  }
  const fresh = msgs
    .filter((m) => {
      try {
        return BigInt(m.id) > BigInt(lastMessageId);
      } catch {
        return false;
      }
    })
    .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  lastMessageId = newest;
  await persistRelayState();
  let woke = false;
  for (const m of fresh) {
    if (ourPostedIds.has(m.id)) continue;
    const text = (m.content || "").trim();
    if (!text) continue;
    if (m.author?.bot) {
      handleBridgeChunk(m, text);
      continue;
    }
    if (queue.length < QUEUE_LIMIT) {
      queue.push({
        text: text.slice(0, 4000),
        author: m.author?.username ?? "inconnu",
        ts: Date.now(),
      });
      woke = true;
    }
  }
  if (woke) {
    await setStatus("running");
    processQueue();
  }
}

async function loop() {
  while (loopRunning) {
    try {
      await tick();
    } catch (err) {
      LOG("erreur de polling:", err?.message ?? err);
      await setStatus("error", err?.message ?? String(err));
      await sleep(6000);
      continue;
    }
    if (!config.enabled || !config.token) {
      loopRunning = false;
      await setStatus(config.enabled ? "no_token" : "off");
      return;
    }
    await sleep(POLL_MS);
  }
}

function ensureLoop() {
  if (loopRunning) return;
  if (!config.enabled || !config.token) {
    setStatus(config.enabled ? "no_token" : "off");
    return;
  }
  loopRunning = true;
  LOG("boucle de surveillance démarrée — salon", CHANNEL_ID);
  setStatus("running");
  loop();
}

function applyConfig(v) {
  config.token = (v?.discordBotToken || "").trim();
  config.enabled = v?.claudeRelayEnabled !== false;
  accessDiag = null;
  ensureLoop();
}

async function loadConfig() {
  let s = {};
  let l = {};
  try {
    l = await chrome.storage.local.get(["discordBotToken", "claudeRelayEnabled"]);
  } catch {
    /* local indisponible */
  }
  try {
    s = await chrome.storage.sync.get(["discordBotToken", "claudeRelayEnabled"]);
  } catch {
    /* sync indisponible */
  }
  let token = String(l.discordBotToken ?? "").trim();
  if (!token && s.discordBotToken) {
    token = String(s.discordBotToken).trim();
    try {
      await chrome.storage.local.set({ discordBotToken: token });
      await chrome.storage.sync.remove("discordBotToken");
    } catch {
      /* ignore */
    }
  }
  return {
    discordBotToken: token,
    claudeRelayEnabled: l.claudeRelayEnabled ?? s.claudeRelayEnabled ?? true,
  };
}

loadConfig().then(applyConfig).catch(() => {});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" && area !== "sync") return;
  if (changes.discordBotToken || changes.claudeRelayEnabled) {
    loadConfig().then(applyConfig).catch(() => {});
  }
});

chrome.runtime.onStartup.addListener(() => {
  loadConfig().then(applyConfig).catch(() => {});
});

const KEEPALIVE_ALARM = "relay-keepalive";

chrome.runtime.onInstalled.addListener(() => {
  try {
    chrome.alarms.create(KEEPALIVE_ALARM, { delayInMinutes: 0.5, periodInMinutes: 0.5 });
  } catch {
    /* ignore */
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    loadConfig().then(applyConfig).catch(() => {});
  }
});

export { aiReplyConversation };
