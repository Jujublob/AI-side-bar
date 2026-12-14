// Pont direct : WebSocket vers le bridge (bridge.mjs, termux).
//
// L'extension se connecte au bridge (URL + secret dans les options), reçoit
// les requêtes {type:"request", id, system, messages} en push, les envoie à
// l'IA d'AI Sidebar et renvoie {type:"reply"|"error", id, ...}.
// Plus de Discord, plus de découpage, réponses instantanées.

import { aiReplyConversation } from "../discord/relay-sw.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOG = (...a) => console.log("[Claude Bridge WS]", ...a);

let config = { url: "", secret: "" };
let ws = null;
let authed = false;
let backoff = 2000;
let reconnectTimer = null;
let connecting = false;

async function loadConfig() {
  try {
    const v = await chrome.storage.local.get(["bridgeUrl", "bridgeSecret"]);
    return {
      url: String(v.bridgeUrl || "").trim(),
      secret: String(v.bridgeSecret || "").trim(),
    };
  } catch {
    return { url: "", secret: "" };
  }
}

async function setStatus(state, detail = "") {
  try {
    await chrome.storage.local.set({
      bridgeStatus: { state, detail: String(detail).slice(0, 300), ts: Date.now() },
    });
  } catch {
    /* ignore */
  }
}

function send(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      /* ignore */
    }
  }
}

function scheduleReconnect() {
  if (reconnectTimer || !config.url || !config.secret) return;
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    await applyConfig(await loadConfig());
  }, backoff);
  backoff = Math.min(backoff * 2, 60000);
}

function connect() {
  if (ws || connecting) return;
  if (!config.url || !config.secret) {
    setStatus(config.url ? "no_secret" : "no_url");
    return;
  }
  connecting = true;
  setStatus("connecting");
  let sock;
  try {
    sock = new WebSocket(config.url);
  } catch (err) {
    connecting = false;
    ws = null;
    setStatus("error", String(err?.message || err));
    scheduleReconnect();
    return;
  }
  ws = sock;
  sock.onopen = () => {
    send({ type: "hello", secret: config.secret });
  };
  sock.onmessage = (ev) => {
    let msg = null;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    try {
      handle(msg);
    } catch (err) {
      LOG("erreur de traitement :", err?.message ?? err);
    }
  };
  sock.onclose = () => {
    const wasCurrent = ws === sock;
    if (wasCurrent) {
      ws = null;
      authed = false;
      connecting = false;
      setStatus("disconnected");
      scheduleReconnect();
    }
  };
  sock.onerror = () => {
    try {
      sock.close();
    } catch {
      /* ignore */
    }
  };
}

function handle(msg) {
  if (msg.type === "welcome") {
    authed = true;
    connecting = false;
    backoff = 2000;
    setStatus("connected");
    LOG("connecté au bridge, en attente des requêtes");
    return;
  }
  if (msg.type === "error") {
    setStatus("error", String(msg.message || "erreur du bridge"));
    return;
  }
  if (!authed) return;
  if (msg.type === "request") {
    const { id, system, messages } = msg;
    LOG(`requête ${id} reçue (${JSON.stringify(messages ?? []).length} caractères)`);
    aiReplyConversation({ system, messages })
      .then((text) => {
        LOG(`requête ${id} : réponse ${text.length} caractères`);
        send({ type: "reply", id, text });
      })
      .catch((err) => {
        LOG(`requête ${id} échouée :`, err?.message ?? err);
        send({ type: "error", id, message: String(err?.message || err) });
        setStatus("error", String(err?.message || err).slice(0, 300));
      });
  }
}

async function applyConfig(v) {
  const next = {
    url: String(v?.bridgeUrl || "").trim(),
    secret: String(v?.bridgeSecret || "").trim(),
  };
  const changed = next.url !== config.url || next.secret !== config.secret;
  const hadSocket = !!ws;
  config = next;
  if (changed && hadSocket) {
    const old = ws;
    ws = null;
    authed = false;
    try {
      old.close();
    } catch {
      /* ignore */
    }
  }
  if (!ws && config.url && config.secret) connect();
  else if (!config.url || !config.secret) setStatus(config.url ? "no_secret" : "no_url");
}

async function boot() {
  await applyConfig(await loadConfig());
}

boot().catch(() => {});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.bridgeUrl || changes.bridgeSecret) {
    loadConfig().then(applyConfig).catch(() => {});
  }
});

chrome.runtime.onStartup.addListener(() => {
  boot().catch(() => {});
});

const WS_KEEPALIVE = "bridge-ws-keepalive";

chrome.runtime.onInstalled.addListener(() => {
  try {
    chrome.alarms.create(WS_KEEPALIVE, { delayInMinutes: 0.5, periodInMinutes: 0.5 });
  } catch {
    /* ignore */
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === WS_KEEPALIVE) {
    if (!ws || ws.readyState === WebSocket.CLOSED) {
      loadConfig().then(applyConfig).catch(() => {});
    }
  }
});
