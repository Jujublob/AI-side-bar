#!/usr/bin/env node
// aisidebar.mjs — utilise les IA de l'extension AI Sidebar directement depuis le terminal.
// Aucune extension, aucun Discord : ce script EST l'extension (mêmes serveurs, même identité).
//
//   Termux/CLI ──► aisidebar.mjs (127.0.0.1:PORT) ──► auth/chat/billing.aisidebar.pro
//
// API locale servie :
//   POST /v1/messages              (compatible Anthropic  — Claude Code)
//   POST /v1/messages/count_tokens (compatible Anthropic)
//   POST /v1/chat/completions      (compatible OpenAI     — Mistral CLI et autres)
//   GET  /v1/models                (liste des modèles réels, format OpenAI)
//   GET  /health
// Flags : --models (liste), --print-config (génère ~/.vibe/config.toml complet)
//
// Outils : l'API de l'extension ignore "tools" ; le pont traduit — directive
// ```tool:NOM injectée au système, blocs du modèle reconverti en tool_calls /
// tool_use, résultats renvoyés en [Résultat de l'outil ...]. Rien n'est exécuté
// ici : le CLI garde ses permissions et son filesystem.
//
// Env : PORT (8789), MODEL, EXTENSION_ID, AUTH_BASE, CHAT_BASE, WS_BASE,
//       SESSION_FILE, TIMEOUT_MS, QUIET=1

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import tls from "node:tls";
import net from "node:net";

const PORT = Number(process.env.PORT || 8789);
const AUTH_BASE = process.env.AUTH_BASE || "https://auth.aisidebar.pro";
const CHAT_BASE = process.env.CHAT_BASE || "https://chat.aisidebar.pro";
const WS_BASE = process.env.WS_BASE || "wss://billing.aisidebar.pro";
const API_PATH = "/api/v1";
const DEFAULT_MODEL = process.env.MODEL || "anthropic/claude-sonnet-5.5";
const EXTENSION_ID =
  process.env.EXTENSION_ID || "caeogdckpklcgibfiemagcabnhnacehg";
const UA =
  process.env.USER_AGENT ||
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 300000);
const QUIET = process.env.QUIET === "1";
const SESSION_FILE =
  process.env.SESSION_FILE ||
  path.join(os.homedir(), ".config", "aisidebar-bridge", "session.json");
const BIND = process.env.BIND || "127.0.0.1";
const BRIDGE_TOKENS = (process.env.BRIDGE_TOKENS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const LOG = (...a) =>
  process.env.QUIET !== "1" &&
  console.error(`[aisidebar ${new Date().toISOString().slice(11, 19)}]`, ...a);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- identité extension ----------

function extHeaders(extra = {}) {
  return {
    "Content-Type": "application/json",
    Origin: `chrome-extension://${EXTENSION_ID}`,
    "x-extension-id": EXTENSION_ID,
    "User-Agent": UA,
    ...extra,
  };
}

// ---------- session (persistée sur disque, mieux que storage.sync) ----------

let session = null;
let sessionLock = null;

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

function loadSession() {
  try {
    return JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
  } catch {
    return null;
  }
}

function saveSession(s) {
  try {
    fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
    fs.writeFileSync(SESSION_FILE, JSON.stringify(s, null, 2), { mode: 0o600 });
  } catch (e) {
    LOG("session non persistée:", e.message);
  }
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: extHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function anonSession() {
  const s = await postJson(`${AUTH_BASE}${API_PATH}/auth/anon`, {});
  if (!isValidSession(s)) throw new Error("session anonyme invalide");
  saveSession(s);
  session = s;
  LOG("session anonyme créée", s.user_id);
  return s;
}

async function refreshSession(s) {
  const n = await postJson(`${AUTH_BASE}${API_PATH}/auth/refresh`, {
    refresh_token: s.refresh_token,
  });
  if (!isValidSession(n)) throw new Error("refresh invalide");
  saveSession(n);
  session = n;
  LOG("session rafraîchie", n.user_id);
  return n;
}

async function ensureSession(force = false) {
  if (!force && session && !isExpired(session)) return session;
  if (sessionLock) return sessionLock;
  sessionLock = (async () => {
    try {
      let s = session ?? loadSession();
      if (force && isValidSession(s) && s.refresh_token) {
        try {
          return await refreshSession(s);
        } catch (e) {
          LOG("refresh forcé échoué:", e.message);
        }
      }
      if (isValidSession(s) && !isExpired(s)) {
        session = s;
        return s;
      }
      if (isValidSession(s) && s.refresh_token) {
        try {
          return await refreshSession(s);
        } catch (e) {
          LOG("refresh échoué:", e.message);
        }
      }
      return await anonSession();
    } finally {
      sessionLock = null;
    }
  })();
  return sessionLock;
}

function authHeaders() {
  return extHeaders({
    Authorization: `Bearer ${session.access_token}`,
    "x-app-user-id": session.user_id,
  });
}

// ---------- billing WS (rend l'utilisateur « en ligne » + liste des modèles) ----------
// Le WebSocket natif de Node n'envoie pas d'en-tête Origin → le serveur refuse
// la poignée de main. On ouvre donc la connexion à la main (socket TLS brute),
// avec exactement les mêmes en-têtes que le service worker de l'extension.

let billingWs = null;
let billingTimer = null;
let billingFailures = 0;
let billingModels = [];
const modelEfforts = new Map();
let modelsWaiters = [];

function maskFrame(opcode, payload = Buffer.alloc(0)) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = 0x80 | len;
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode;
  const mask = crypto.randomBytes(4);
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
  return Buffer.concat([header, mask, masked]);
}

function readServerFrame(buf) {
  if (buf.length < 2) return null;
  const opcode = buf[0] & 0x0f;
  const fin = (buf[0] & 0x80) !== 0;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let off = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    off = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    len = Number(buf.readBigUInt64BE(2));
    off = 10;
  }
  const maskLen = masked ? 4 : 0;
  if (buf.length < off + maskLen + len) return null;
  let payload = Buffer.from(buf.subarray(off + maskLen, off + maskLen + len));
  if (masked) {
    const mask = buf.subarray(off, off + 4);
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
  }
  return { opcode, fin, payload, rest: buf.subarray(off + maskLen + len) };
}

function openBillingSocket(session, handlers) {
  const url = new URL(
    `${WS_BASE}${API_PATH}/ws?token=${encodeURIComponent(session.access_token)}`
  );
  const socket =
    url.protocol === "wss:"
      ? tls.connect({
          host: url.hostname,
          port: Number(url.port) || 443,
          servername: url.hostname,
        })
      : net.connect({ host: url.hostname, port: Number(url.port) || 80 });
  const key = crypto.randomBytes(16).toString("base64");
  const conn = {
    alive: false,
    send(obj) {
      if (!conn.alive) return;
      try {
        socket.write(maskFrame(1, Buffer.from(JSON.stringify(obj), "utf8")));
      } catch {
        /* connexion morte */
      }
    },
    close() {
      conn.alive = false;
      try {
        socket.write(maskFrame(8, Buffer.alloc(2)));
      } catch {
        /* ignore */
      }
      try {
        socket.end();
      } catch {
        /* ignore */
      }
    },
  };
  let buf = Buffer.alloc(0);
  let opened = false;
  let frags = [];
  socket.on("connect", () => {
    socket.write(
      `GET ${url.pathname}${url.search} HTTP/1.1\r\n` +
        `Host: ${url.host}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\n` +
        `Sec-WebSocket-Version: 13\r\n` +
        `Origin: chrome-extension://${EXTENSION_ID}\r\n` +
        `User-Agent: ${UA}\r\n\r\n`
    );
  });
  socket.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (!opened) {
      const idx = buf.indexOf("\r\n\r\n");
      if (idx < 0) return;
      const statusLine = buf.subarray(0, idx).toString().split("\r\n")[0];
      buf = buf.subarray(idx + 4);
      if (!/^HTTP\/1\.1 101/i.test(statusLine)) {
        handlers.onHandshakeError(statusLine);
        socket.destroy();
        return;
      }
      opened = true;
      conn.alive = true;
      handlers.onOpen();
    }
    for (;;) {
      const f = readServerFrame(buf);
      if (!f) break;
      buf = f.rest;
      if (f.opcode === 8) {
        const code = f.payload.length >= 2 ? f.payload.readUInt16BE(0) : 0;
        conn.alive = false;
        try {
          socket.destroy();
        } catch {
          /* ignore */
        }
        handlers.onClose(code);
        return;
      }
      if (f.opcode === 9) {
        try {
          socket.write(maskFrame(10, f.payload));
        } catch {
          /* ignore */
        }
        continue;
      }
      if (f.opcode === 10) continue;
      if (f.opcode === 1 || f.opcode === 2 || f.opcode === 0) {
        if (!f.fin) {
          frags.push(f.payload);
          continue;
        }
        let data = f.payload;
        if (frags.length) {
          frags.push(f.payload);
          data = Buffer.concat(frags);
          frags = [];
        }
        try {
          handlers.onMessage(JSON.parse(data.toString("utf8")));
        } catch {
          /* message malformé */
        }
      }
    }
  });
  socket.on("close", () => {
    if (conn.alive) {
      conn.alive = false;
      handlers.onClose(0);
    }
  });
  socket.on("error", (err) => {
    try {
      socket.destroy();
    } catch {
      /* ignore */
    }
    if (!conn.alive && !opened) handlers.onError(err);
  });
  return conn;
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
  if (billingModels.length) LOG(`${billingModels.length} modèles reçus`);
  const waiters = modelsWaiters;
  modelsWaiters = [];
  for (const w of waiters) w();
}

function connectBilling() {
  if (billingWs) return;
  ensureSession()
    .then((s) => {
      if (billingWs) return;
      const conn = openBillingSocket(s, {
        onOpen() {
          billingFailures = 0;
          LOG("billing WS connecté (en ligne)");
        },
        onMessage(data) {
          if (data.type === "models_update") handleModelsUpdate(data);
        },
        onHandshakeError(statusLine) {
          billingFailures++;
          if (billingFailures <= 2 || billingFailures % 10 === 0)
            LOG(`billing WS refusé : ${statusLine} — nouvelle tentative dans 3 s`);
        },
        onError(err) {
          billingFailures++;
          if (billingFailures <= 2 || billingFailures % 10 === 0)
            LOG(`billing WS erreur : ${err.message} — nouvelle tentative dans 3 s`);
        },
        onClose(code) {
          if (billingWs === conn) {
            billingWs = null;
            if (code) LOG(`billing WS fermé par le serveur (code ${code})`);
            scheduleBillingReconnect();
          }
        },
      });
      billingWs = conn;
    })
    .catch(() => scheduleBillingReconnect());
}

function scheduleBillingReconnect() {
  if (billingTimer) return;
  billingTimer = setTimeout(() => {
    billingTimer = null;
    connectBilling();
  }, 3000);
}

function closeBilling() {
  if (billingWs) {
    const conn = billingWs;
    billingWs = null;
    try {
      conn.close();
    } catch {
      /* ignore */
    }
  }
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

function effortFor(modelId) {
  const info = modelEfforts.get(modelId);
  if (!info) return null;
  const free = info.free ?? [];
  if (free.includes("high")) return "high";
  if (free.length) return free[free.length - 1];
  if (info.mandatory) return (info.supported ?? []).includes("low") ? "low" : null;
  return null;
}

function pickModel(requested) {
  const want = requested || DEFAULT_MODEL;
  if (billingModels.includes(want)) return want;
  return (
    billingModels.find((id) => id.startsWith("anthropic/claude")) ??
    want ??
    DEFAULT_MODEL
  );
}

// niveau demandé par le CLI (vibe /thinking, ou Claude Code thinking) → effort valide
function normalizeEffort(requested, modelId) {
  if (!requested) return null;
  let e = String(requested).toLowerCase();
  if (e === "max") e = "high";
  if (e === "off") return null;
  const info = modelEfforts.get(modelId);
  if (!info) return e;
  const allowed = new Set([...(info.free ?? []), ...(info.supported ?? [])]);
  if (!allowed.size || allowed.has(e)) return e;
  return effortFor(modelId);
}

// ---------- appel chat (SSE) ----------

async function chatOnce(body, onDelta) {
  await ensureSession();
  const res = await fetch(`${CHAT_BASE}${API_PATH}/chat`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const err = new Error(`HTTP ${res.status} — ${detail.slice(0, 300)}`);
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
      if (ev.type === "text-delta") {
        const d = ev.delta ?? ev.textDelta ?? "";
        out += d;
        if (d && onDelta) onDelta(d);
      } else if (ev.type === "error") {
        throw new Error(ev.errorText || "erreur API chat");
      }
    }
  }
  return out.trim();
}

async function chat(body, onDelta, retried = false) {
  try {
    return await chatOnce(body, onDelta);
  } catch (err) {
    if (!retried && (err.status === 401 || err.status === 403)) {
      session = null;
      await ensureSession(true);
      return chatOnce(body, onDelta);
    }
    if (!retried && err.status === 503) {
      closeBilling();
      await sleep(2500);
      connectBilling();
      await waitForModels(6000);
      return chatOnce(body, onDelta);
    }
    throw err;
  }
}

// ---------- conversions des formats CLI ----------

function blockText(content) {
  if (content == null) return "";
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content))
    return content
      .filter((b) => b?.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("\n")
      .trim();
  if (typeof content === "object" && typeof content.text === "string")
    return content.text.trim();
  return "";
}

function systemText(system) {
  if (typeof system === "string") return system.trim();
  if (Array.isArray(system))
    return system
      .map((b) => (b?.type === "text" && typeof b.text === "string" ? b.text : ""))
      .join("\n")
      .trim();
  return "";
}

// {system?, messages:[{role, content, tool_calls?, tool_call_id?, name?}]} -> [{role, text}]
function toConversation(system, messages) {
  const conv = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    if (m?.role === "tool") {
      const body = blockText(m?.content) || "(résultat vide)";
      const head = `[Résultat de l'outil ${m?.name || m?.tool_call_id || "inconnu"}]`;
      const prev = conv[conv.length - 1];
      if (prev?.role === "user" && prev.text.startsWith("[Résultat de l'outil"))
        prev.text += `\n\n${head}\n${body}`;
      else conv.push({ role: "user", text: `${head}\n${body}` });
      continue;
    }
    if (m?.role === "assistant" && Array.isArray(m?.tool_calls) && m.tool_calls.length) {
      const blocks = m.tool_calls.map((tc) => {
        const n = tc?.function?.name ?? tc?.name ?? "inconnu";
        const a =
          typeof tc?.function?.arguments === "string"
            ? tc.function.arguments
            : JSON.stringify(tc?.function?.arguments ?? {});
        return `\`\`\`tool:${n}\n${a}\n\`\`\``;
      });
      const t = blockText(m?.content);
      conv.push({ role: "assistant", text: [t, ...blocks].filter(Boolean).join("\n\n") });
      continue;
    }
    const role = m?.role === "assistant" ? "assistant" : "user";
    const t = blockText(m?.content);
    if (t) conv.push({ role, text: t });
  }
  const sys = systemText(system);
  if (sys) {
    if (conv[0]?.role === "user") conv[0].text = `${sys}\n\n---\n\n${conv[0].text}`;
    else conv.unshift({ role: "user", text: sys });
  }
  return conv;
}

// ---------- pont outils (blocs ```tool:NOM ↔ tool_calls) ----------

function toolsDirective(tools) {
  const lines = [];
  for (const t of Array.isArray(tools) ? tools : []) {
    const name = t?.function?.name ?? t?.name ?? "";
    if (!name) continue;
    const desc = t?.function?.description ?? t?.description ?? "";
    const schema = t?.function?.parameters ?? t?.input_schema ?? null;
    lines.push(
      `- ${name}${desc ? ` — ${desc}` : ""}` +
        (schema ? `\n  Paramètres (JSON Schema) : ${JSON.stringify(schema)}` : "")
    );
  }
  if (!lines.length) return "";
  return [
    "# Appel d'outils",
    "Tu disposes d'outils exécutés par le client (CLI). Pour appeler un outil, TERMINE ta réponse par un bloc de code exactement dans ce format :",
    "```tool:NOM",
    '{"parametre":"valeur"}',
    "```",
    "Règles :",
    "- Le bloc contient uniquement le JSON des arguments (JSON strict, valide).",
    "- Un ou plusieurs blocs d'appel par réponse ; du texte explicatif peut précéder le bloc.",
    "- Après l'appel, le client enverra un message commençant par « [Résultat de l'outil » ; poursuis ensuite ta réponse.",
    "- Ces outils restent disponibles pendant TOUTE la conversation. N'affiche JAMAIS que tu as perdu l'accès à un outil, au terminal ou au système : si une action est possible via un outil listé, utilise un bloc ```tool:.",
    "- N'invente JAMAIS un résultat d'outil. Si aucun outil n'est nécessaire, réponds normalement sans bloc.",
    "Outils disponibles :",
    ...lines,
  ].join("\n");
}

// retire les blocs ```tool:NAME complets, retourne { text, calls:[{name, arguments}] }
function stripToolBlocks(text) {
  const calls = [];
  const out = String(text ?? "").replace(
    /```([^\n`]*)\n([\s\S]*?)```/g,
    (m0, lang, inner) => {
      const name = String(lang).trim();
      if (!name.startsWith("tool:")) return m0;
      calls.push({ name: name.slice(5).trim() || "inconnu", arguments: inner.trim() });
      return "";
    }
  );
  return { text: out, calls };
}

// filtre de flux : laisse passer le texte, retient les blocs ```tool: en cours
class ToolStream {
  constructor() {
    this.acc = "";
    this.pos = 0;
    this.emitted = "";
    this.calls = [];
  }
  push(d) {
    this.acc += d ?? "";
  }
  flush() {
    const positions = [];
    let i = this.acc.indexOf("```");
    while (i !== -1) {
      positions.push(i);
      i = this.acc.indexOf("```", i + 3);
    }
    const cand =
      positions.length % 2 === 1 ? positions[positions.length - 1] : this.acc.length;
    if (cand <= this.pos) return "";
    const { text, calls } = stripToolBlocks(this.acc.slice(this.pos, cand));
    this.calls.push(...calls);
    this.pos = cand;
    this.emitted += text;
    return text;
  }
  end() {
    this.flush();
    const { text } = stripToolBlocks(this.acc);
    return { text: text.slice(this.emitted.length), calls: this.calls };
  }
}

function anchorToolReminder(conv) {
  if (!conv.length) return;
  const last = conv[conv.length - 1];
  last.text = `${last.text}\n\n[Rappel : tes outils listés au système restent disponibles pendant toute la conversation. Pour en appeler un, termine ta réponse par un bloc \`\`\`tool:NOM contenant le JSON des arguments. N'affirme jamais qu'un outil, le terminal ou le système t'est inaccessible — utilise le bloc.]`;
}

function toApiBody(conv, requestedModel, requestedEffort) {
  const model = pickModel(requestedModel);
  const body = {
    messages: conv.map((m, i) => ({
      id: `cc-${Date.now()}-${i}-${crypto.randomBytes(3).toString("hex")}`,
      role: m.role,
      parts: [{ type: "text", text: m.text }],
    })),
    model,
  };
  const effort =
    normalizeEffort(requestedEffort ?? process.env.REASONING_EFFORT, model) ??
    effortFor(model);
  if (effort) body.reasoning_effort = effort;
  return body;
}

// ---------- réponses locales ----------

const roughTokens = (s) => Math.ceil((s || "").length / 4);

function safeJsonParse(s) {
  try {
    const v = JSON.parse(s);
    return v && typeof v === "object" ? v : { value: v };
  } catch {
    return { _raw: String(s ?? "") };
  }
}

function anthropicMessage(id, model, text, tin, tout) {
  return {
    id,
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: tin, output_tokens: tout },
  };
}

function openaiCompletion(id, model, text, tin, tout) {
  return {
    id,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: text },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: tin,
      completion_tokens: tout,
      total_tokens: tin + tout,
    },
  };
}

function sse(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function sseRaw(res, data) {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function localError(res, status, kind, message) {
  const body =
    kind === "openai"
      ? { error: { message, type: "api_error", code: status } }
      : { type: "error", error: { type: "api_error", message } };
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

// ---------- utilitaires CLI (--models, --print-config) ----------

async function realModels(timeoutMs = 10000) {
  try {
    await ensureSession();
    connectBilling();
    return await waitForModels(timeoutMs);
  } catch {
    return [];
  }
}

async function runFlag() {
  const argv = process.argv.slice(2);
  if (!argv.includes("--models") && !argv.includes("--print-config")) return;
  process.env.QUIET = "1";
  if (argv.includes("--models")) {
    const list = await realModels();
    console.log(list.length ? list.join("\n") : "(aucun modèle reçu — le pont est-il en ligne ?)");
    process.exit(0);
  }
  if (argv.includes("--print-config")) {
    const list = await realModels();
    const models = list.length ? list : [pickModel(null)];
    const active = pickModel(models.includes(DEFAULT_MODEL) ? DEFAULT_MODEL : models[0]);
    const lines = [
      `active_model = "${active}"`,
      "",
      "[[providers]]",
      'name = "aisidebar"',
      `api_base = "http://127.0.0.1:${PORT}/v1"`,
      'api_key_env_var = "AISIDEBAR_KEY"',
      'api_style = "reasoning"',
      "",
    ];
    for (const id of models)
      lines.push("[[models]]", `name = "${id}"`, 'provider = "aisidebar"', `alias = "${id}"`, "");
    console.log(lines.join("\n"));
    process.exit(0);
  }
}

await runFlag();

// ---------- serveur local ----------

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const p = url.pathname.replace(/\/+$/, "") || "/";
  if (BRIDGE_TOKENS.length && !p.startsWith("/health")) {
    const key =
      req.headers["x-api-key"] ||
      String(req.headers.authorization || "").replace(/^Bearer\s+/i, "") ||
      "";
    if (!BRIDGE_TOKENS.includes(String(key))) {
      const kind = p.startsWith("/v1/chat") ? "openai" : "anthropic";
      localError(res, 401, kind, "jeton invalide ou manquant");
      return;
    }
  }
  try {
    if (p === "/health") {
      const model = pickModel(null);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          billing: !!billingWs,
          models: billingModels.length,
          model,
          effort:
            normalizeEffort(process.env.REASONING_EFFORT, model) ??
            effortFor(model),
          session: session ? session.user_id : null,
        })
      );
      return;
    }

    if (p === "/v1/models") {
      const data = (billingModels.length ? billingModels : [pickModel(null)]).map(
        (mid) => ({ id: mid, object: "model", owned_by: "aisidebar" })
      );
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ object: "list", data }));
      return;
    }

    if (p === "/v1/messages/count_tokens") {
      const b = JSON.parse((await readBody(req)) || "{}");
      let total = roughTokens(systemText(b.system));
      for (const m of b.messages ?? [])
        total += roughTokens(blockText(m.content));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ input_tokens: total }));
      return;
    }

    if (p === "/v1/messages") {
      const b = JSON.parse((await readBody(req)) || "{}");
      const hasTools = Array.isArray(b.tools) && b.tools.length > 0;
      // noms d'outils résolus depuis les tool_use précédents (id -> nom)
      const toolNames = new Map();
      for (const m of b.messages ?? [])
        for (const blk of Array.isArray(m?.content) ? m.content : [])
          if (blk?.type === "tool_use" && blk.id) toolNames.set(blk.id, blk.name ?? "inconnu");
      // blocs Anthropic (tool_use / tool_result) -> texte protocole
      const msgs = (b.messages ?? []).map((m) => {
        if (!Array.isArray(m?.content)) return m;
        const parts = [];
        for (const blk of m.content) {
          if (blk?.type === "text") parts.push(blk.text ?? "");
          else if (blk?.type === "tool_use")
            parts.push(
              `\n\`\`\`tool:${blk.name ?? "inconnu"}\n${JSON.stringify(
                blk.input ?? {}
              )}\n\`\`\`\n`
            );
          else if (blk?.type === "tool_result") {
            const rt =
              blockText(blk.content) ||
              (blk.content != null ? JSON.stringify(blk.content) : "(résultat vide)");
            const label = toolNames.get(blk.tool_use_id) ?? "inconnu";
            parts.push(
              `\n[Résultat de l'outil ${label} (appel ${blk.tool_use_id ?? "?"})]\n${rt}\n`
            );
          }
        }
        return { ...m, content: parts.join("\n") };
      });
      let sys = systemText(b.system);
      if (hasTools) sys = `${sys ? sys + "\n\n" : ""}${toolsDirective(b.tools)}`;
      const conv = toConversation(sys || undefined, msgs);
      if (!conv.length) return localError(res, 400, "anthropic", "aucun contenu texte");
      if (hasTools) anchorToolReminder(conv);
      const ccEffort = b.thinking?.type === "enabled" ? "high" : null;
      const body = toApiBody(conv, b.model, ccEffort);
      const id = `msg_${crypto.randomBytes(8).toString("hex")}`;
      const model = body.model;
      const tin = conv.reduce((n, m) => n + roughTokens(m.text), 0);
      const anthropicToolUse = (calls) =>
        calls.map((c) => ({
          type: "tool_use",
          id: `toolu_${crypto.randomBytes(10).toString("hex")}`,
          name: c.name,
          input: safeJsonParse(c.arguments),
        }));
      if (b.stream) {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        sse(res, "message_start", {
          type: "message_start",
          message: anthropicMessage(id, model, "", tin, 0),
        });
        sse(res, "content_block_start", {
          type: "content_block_start",
          index: 0,
          content_block: { type: "text", text: "" },
        });
        let tout = 0;
        let calls = [];
        if (hasTools) {
          const filt = new ToolStream();
          await chat(body, (d) => {
            tout += roughTokens(d);
            filt.push(d);
            const out = filt.flush();
            if (out)
              sse(res, "content_block_delta", {
                type: "content_block_delta",
                index: 0,
                delta: { type: "text_delta", text: out },
              });
          });
          const end = filt.end();
          calls = end.calls;
          if (end.text)
            sse(res, "content_block_delta", {
              type: "content_block_delta",
              index: 0,
              delta: { type: "text_delta", text: end.text },
            });
        } else {
          await chat(body, (d) => {
            tout += roughTokens(d);
            sse(res, "content_block_delta", {
              type: "content_block_delta",
              index: 0,
              delta: { type: "text_delta", text: d },
            });
          });
        }
        sse(res, "content_block_stop", { type: "content_block_stop", index: 0 });
        const uses = calls.length ? anthropicToolUse(calls) : [];
        uses.forEach((tu, i) => {
          const idx = i + 1;
          sse(res, "content_block_start", {
            type: "content_block_start",
            index: idx,
            content_block: { type: "tool_use", id: tu.id, name: tu.name, input: {} },
          });
          sse(res, "content_block_delta", {
            type: "content_block_delta",
            index: idx,
            delta: { type: "input_json_delta", partial_json: JSON.stringify(tu.input) },
          });
          sse(res, "content_block_stop", { type: "content_block_stop", index: idx });
        });
        sse(res, "message_delta", {
          type: "message_delta",
          delta: {
            stop_reason: uses.length ? "tool_use" : "end_turn",
            stop_sequence: null,
          },
          usage: { output_tokens: tout || roughTokens(JSON.stringify(uses)) },
        });
        sse(res, "message_stop", { type: "message_stop" });
        res.end();
        LOG(
          `anthropic ${model} — stream` +
            (uses.length ? ` (${uses.length} appel(s) d'outil)` : "")
        );
      } else {
        const raw = await chat(body, null);
        const { text, calls } = stripToolBlocks(raw);
        if (hasTools && calls.length) {
          const uses = anthropicToolUse(calls);
          const content = [
            ...(text.trim() ? [{ type: "text", text: text.trim() }] : []),
            ...uses,
          ];
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              id,
              type: "message",
              role: "assistant",
              model,
              content,
              stop_reason: "tool_use",
              stop_sequence: null,
              usage: { input_tokens: tin, output_tokens: roughTokens(raw) },
            })
          );
          LOG(`anthropic ${model} — ${calls.length} appel(s) d'outil`);
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify(
            anthropicMessage(id, model, raw, tin, roughTokens(raw))
          )
        );
        LOG(`anthropic ${model} — ${raw.length} car`);
      }
      return;
    }

    if (p === "/v1/chat/completions") {
      const b = JSON.parse((await readBody(req)) || "{}");
      const msgs = (b.messages ?? []).map((m) => ({
        role: m?.role,
        content: m?.content,
        tool_calls: m?.tool_calls,
        tool_call_id: m?.tool_call_id,
        name: m?.name,
      }));
      const hasTools = Array.isArray(b.tools) && b.tools.length > 0;
      let system = msgs
        .filter((m) => m.role === "system")
        .map((m) => blockText(m.content))
        .join("\n")
        .trim();
      if (hasTools) system = `${system ? system + "\n\n" : ""}${toolsDirective(b.tools)}`;
      const conv = toConversation(
        system || undefined,
        msgs.filter((m) => m.role !== "system")
      );
      if (!conv.length) return localError(res, 400, "openai", "aucun contenu texte");
      if (hasTools) anchorToolReminder(conv);
      const body = toApiBody(conv, b.model, b.reasoning_effort);
      const id = `chatcmpl-${crypto.randomBytes(8).toString("hex")}`;
      const model = body.model;
      const tin = conv.reduce((n, m) => n + roughTokens(m.text), 0);
      const toolCallChunks = (calls) =>
        calls.map((c, i) => ({
          index: i,
          id: `call_${crypto.randomBytes(8).toString("hex")}`,
          type: "function",
          function: { name: c.name, arguments: c.arguments },
        }));
      const finish = hasTools && "tool_calls";
      if (b.stream) {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        const chunk = (delta, fr = null) =>
          sseRaw(res, {
            id,
            object: "chat.completion.chunk",
            created: Math.floor(Date.now() / 1000),
            model,
            choices: [{ index: 0, delta, finish_reason: fr }],
          });
        chunk({ role: "assistant" });
        let tout = 0;
        let calls = [];
        if (hasTools) {
          const filt = new ToolStream();
          await chat(body, (d) => {
            tout += roughTokens(d);
            filt.push(d);
            const out = filt.flush();
            if (out) chunk({ content: out });
          });
          const end = filt.end();
          calls = end.calls;
          if (end.text) chunk({ content: end.text });
          if (calls.length) for (const tc of toolCallChunks(calls)) chunk({ tool_calls: [tc] });
        } else {
          await chat(body, (d) => {
            tout += roughTokens(d);
            chunk({ content: d });
          });
        }
        chunk({}, finish || "stop");
        sseRaw(res, {
          id,
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [],
          usage: { prompt_tokens: tin, completion_tokens: tout, total_tokens: tin + tout },
        });
        res.write("data: [DONE]\n\n");
        res.end();
        LOG(
          `openai ${model} — réponse streamée` +
            (calls.length ? ` (${calls.length} appel(s) d'outil)` : "")
        );
      } else {
        const raw = await chat(body, null);
        const { text, calls } = stripToolBlocks(raw);
        const tout = roughTokens(text);
        if (hasTools && calls.length) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              id,
              object: "chat.completion",
              created: Math.floor(Date.now() / 1000),
              model,
              choices: [
                {
                  index: 0,
                  message: {
                    role: "assistant",
                    content: text.trim() || null,
                    tool_calls: toolCallChunks(calls),
                  },
                  finish_reason: "tool_calls",
                },
              ],
              usage: {
                prompt_tokens: tin,
                completion_tokens: tout,
                total_tokens: tin + tout,
              },
            })
          );
          LOG(`openai ${model} — ${calls.length} appel(s) d'outil`);
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify(openaiCompletion(id, model, raw, tin, roughTokens(raw)))
        );
        LOG(`openai ${model} — ${raw.length} car`);
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  } catch (err) {
    const msg = err?.message ?? String(err);
    LOG("erreur:", msg, `(pendant ${p})`);
    if (!res.headersSent) {
      localError(
        res,
        500,
        p.startsWith("/v1/messages") ? "anthropic" : "openai",
        msg
      );
      return;
    }
    try {
      if (p.startsWith("/v1/messages")) {
        sse(res, "error", {
          type: "error",
          error: { type: "api_error", message: msg },
        });
      } else if (p.startsWith("/v1/chat/completions")) {
        sseRaw(res, { error: { message: msg, type: "api_error", code: 500 } });
        res.write("data: [DONE]\n\n");
      }
      res.end();
    } catch {
      /* ignore */
    }
  }
});

server.listen(PORT, BIND, () => {
  LOG(`écoute sur http://127.0.0.1:${PORT}`);
  LOG(`identité extension simulée : ${EXTENSION_ID}`);
  LOG(`modèle par défaut : ${DEFAULT_MODEL}`);
  LOG(`session : ${SESSION_FILE}`);
  ensureSession()
    .then(() => {
      connectBilling();
      waitForModels(8000).then((m) => {
        if (m.length) LOG(`prêt — modèle actif : ${pickModel(null)}`);
        else LOG("prêt (liste des modèles pas encore reçue)");
      });
    })
    .catch((e) => LOG("session initiale en échec:", e.message));
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    closeBilling();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  });
}
