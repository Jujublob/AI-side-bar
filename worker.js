// worker.js — pont aisidebar pour Cloudflare Workers (plan gratuit).
// Même logique que aisidebar.mjs (Termux) mais adaptée au runtime Workers :
//   - fetch() natif au lieu de node:http
//   - KV pour la session anonyme et la liste des modèles (au lieu de session.json)
//   - socket TCP (cloudflare:sockets) pour le WebSocket billing, poignée de main
//     faite à la main avec l'Origin de l'extension — même technique que la version Node
//   - gate BRIDGE_TOKENS (401) + limite de débit par jeton (429), /health et / ouvert
// Endpoints : POST /v1/messages, POST /v1/messages/count_tokens,
//             POST /v1/chat/completions, GET /v1/models, GET /health
// Secrets : BRIDGE_TOKENS ("jeton1,jeton2"), BRIDGE_TOKENS_ADMIN (optionnel, sans limite).
// Vars : AUTH_BASE, CHAT_BASE, WS_BASE, DEFAULT_MODEL, EXTENSION_ID, RATE_PER_SEC, TIMEOUT_MS.

let tcpConnect = null;
try {
  tcpConnect = (await import("cloudflare:sockets")).connect;
} catch {
  /* runtime non-Workers (tests Node) : la liste des modèles passera par le cache ou le fallback */
}

const API_PATH = "/api/v1";
const FALLBACK_MODELS = [
  "openai/gpt-6.2-sol",
  "openai/gpt-6.1-terra",
  "openai/gpt-6-luna",
  "anthropic/claude-opus-5.5",
  "anthropic/claude-sonnet-5.5",
  "anthropic/claude-haiku-5.5",
  "google/gemini-4-argon",
  "google/gemini-4-carbon",
  "google/gemini-3.8-flash",
  "google/gemini-3.5-flash-lite",
  "x-ai/grok-4.7",
  "x-ai/grok-4.6",
  "x-ai/grok-4.5",
  "moonshotai/kimi-k3.1-pro",
  "moonshotai/kimi-k3",
  "deepseek/deepseek-v4-pro-0813",
  "deepseek/deepseek-v4.1-flash-1017",
];
const SESSION_KV_KEY = "aisidebar-session-v1";
const MODELS_KV_KEY = "aisidebar-models-v1";
const MODELS_CACHE_TTL_MS = 12 * 3600 * 1000;

const LOG = (...a) => console.log("[aisidebar]", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const enc = new TextEncoder();
const dec = new TextDecoder();

function randomHex(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function timeoutSignal(ms) {
  try {
    return AbortSignal.timeout(ms);
  } catch {
    const c = new AbortController();
    setTimeout(() => c.abort("timeout"), ms);
    return c.signal;
  }
}

// ---------- identité extension ----------

function extHeaders(env, extra = {}) {
  return {
    "Content-Type": "application/json",
    Origin: `chrome-extension://${env.EXTENSION_ID}`,
    "x-extension-id": env.EXTENSION_ID,
    "User-Agent":
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    ...extra,
  };
}

// ---------- session anonyme (persistée dans KV) ----------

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

async function kvGetSession(env) {
  try {
    return await env.KV.get(SESSION_KV_KEY, "json");
  } catch {
    return null;
  }
}

async function kvSaveSession(env, s) {
  try {
    await env.KV.put(SESSION_KV_KEY, JSON.stringify(s));
  } catch (e) {
    LOG("session non persistée:", e?.message ?? e);
  }
}

async function postJson(env, url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: extHeaders(env),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function anonSession(env) {
  const s = await postJson(env, `${env.AUTH_BASE}${API_PATH}/auth/anon`, {});
  if (!isValidSession(s)) throw new Error("session anonyme invalide");
  await kvSaveSession(env, s);
  session = s;
  LOG("session anonyme créée", s.user_id);
  return s;
}

async function refreshSession(env, s) {
  const n = await postJson(env, `${env.AUTH_BASE}${API_PATH}/auth/refresh`, {
    refresh_token: s.refresh_token,
  });
  if (!isValidSession(n)) throw new Error("refresh invalide");
  await kvSaveSession(env, n);
  session = n;
  LOG("session rafraîchie", n.user_id);
  return n;
}

async function ensureSession(env, force = false) {
  if (!force && session && !isExpired(session)) return session;
  if (sessionLock) return sessionLock;
  sessionLock = (async () => {
    try {
      let s = session ?? (await kvGetSession(env));
      if (force && isValidSession(s) && s.refresh_token) {
        try {
          return await refreshSession(env, s);
        } catch (e) {
          LOG("refresh forcé échoué:", e?.message ?? e);
        }
      }
      if (isValidSession(s) && !isExpired(s)) {
        session = s;
        return s;
      }
      if (isValidSession(s) && s.refresh_token) {
        try {
          return await refreshSession(env, s);
        } catch (e) {
          LOG("refresh échoué:", e?.message ?? e);
        }
      }
      return await anonSession(env);
    } finally {
      sessionLock = null;
    }
  })();
  return sessionLock;
}

function authHeaders(env) {
  return extHeaders(env, {
    Authorization: `Bearer ${session.access_token}`,
    "x-app-user-id": session.user_id,
  });
}

// ---------- WebSocket billing via socket TCP (liste des modèles) ----------

function concatBytes(...arrays) {
  const total = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

function findCRLFCRLF(buf) {
  for (let i = 0; i + 3 < buf.length; i++)
    if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10)
      return i;
  return -1;
}

function maskFrame(opcode, payload = new Uint8Array(0)) {
  const len = payload.length;
  let header;
  const dv = (h) => new DataView(h.buffer);
  if (len < 126) {
    header = new Uint8Array(2);
    header[1] = 0x80 | len;
  } else if (len <= 0xffff) {
    header = new Uint8Array(4);
    header[1] = 0x80 | 126;
    dv(header).setUint16(2, len);
  } else {
    header = new Uint8Array(10);
    header[1] = 0x80 | 127;
    dv(header).setBigUint64(2, BigInt(len));
  }
  header[0] = 0x80 | opcode;
  const mask = new Uint8Array(4);
  crypto.getRandomValues(mask);
  const masked = payload.slice();
  for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
  return concatBytes(header, mask, masked);
}

function parseFrame(buf) {
  if (buf.length < 2) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const opcode = buf[0] & 0x0f;
  const fin = (buf[0] & 0x80) !== 0;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let off = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = dv.getUint16(2);
    off = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    len = Number(dv.getBigUint64(2));
    off = 10;
  }
  const maskLen = masked ? 4 : 0;
  if (buf.length < off + maskLen + len) return null;
  let payload = buf.slice(off + maskLen, off + maskLen + len);
  if (masked) {
    const mask = buf.subarray(off, off + 4);
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
  }
  return { opcode, fin, payload, rest: buf.slice(off + maskLen + len) };
}

function extractModels(data) {
  const providers = data.llm_models_external?.providers ?? [];
  const efforts = {};
  for (const p of providers)
    for (const m of p.models ?? [])
      efforts[m.id] = {
        free: m.reasoning_policy?.free_efforts ?? null,
        supported: m.reasoning?.supported_efforts ?? null,
        mandatory: !!m.reasoning?.mandatory,
      };
  const models = providers.flatMap((p) => (p.models ?? []).map((m) => m.id));
  return { models, efforts };
}

// Ouvre le WS billing juste le temps de recevoir un models_update, puis referme.
// (Workers ne garde pas de processus vivant entre les requêtes : pas de WS permanent.)
async function fetchModelsViaWs(env, token, timeoutMs = 8000) {
  if (!tcpConnect) return null;
  const base = String(env.WS_BASE || "wss://billing.aisidebar.pro");
  const url = new URL(`${base}${API_PATH}/ws?token=${encodeURIComponent(token)}`);
  const secure = url.protocol === "wss:";
  const host = url.hostname;
  const port = Number(url.port) || (secure ? 443 : 80);
  const socket = tcpConnect(`${host}:${port}`, {
    secureTransport: secure ? "starttls" : "off",
    allowHalfOpen: false,
  });
  const key = randomHex(16);
  const handshake =
    `GET ${url.pathname}${url.search} HTTP/1.1\r\n` +
    `Host: ${url.host}\r\n` +
    `Upgrade: websocket\r\n` +
    `Connection: Upgrade\r\n` +
    `Sec-WebSocket-Key: ${key}\r\n` +
    `Sec-WebSocket-Version: 13\r\n` +
    `Origin: chrome-extension://${env.EXTENSION_ID}\r\n` +
    `User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36\r\n\r\n`;
  let reader = null;
  let writer = null;
  let result = null;
  let failure = null;
  const timer = setTimeout(() => {
    failure = new Error("timeout models WS");
    try {
      reader?.cancel();
    } catch {
      /* ignore */
    }
  }, timeoutMs);
  try {
    let sock = socket;
    await sock.opened;
    if (secure) sock = await sock.startTls({ expectedServerName: host });
    writer = sock.writable.getWriter();
    reader = sock.readable.getReader();
    await writer.write(enc.encode(handshake));
    let buf = new Uint8Array(0);
    let opened = false;
    let frags = [];
    outer: for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        if (!result) failure = new Error("WS billing fermé avant models_update");
        break;
      }
      buf = concatBytes(buf, value);
      if (!opened) {
        const idx = findCRLFCRLF(buf);
        if (idx < 0) continue;
        const statusLine = dec.decode(buf.subarray(0, idx)).split("\r\n")[0];
        buf = buf.slice(idx + 4);
        if (!/^HTTP\/1\.1 101/i.test(statusLine)) {
          failure = new Error(`WS billing refusé : ${statusLine}`);
          break;
        }
        opened = true;
      }
      for (;;) {
        const f = parseFrame(buf);
        if (!f) break;
        buf = f.rest;
        if (f.opcode === 8) {
          if (!result) failure = new Error("WS billing fermé (close frame)");
          break outer;
        }
        if (f.opcode === 9) {
          await writer.write(maskFrame(10, f.payload));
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
            data = concatBytes(...frags);
            frags = [];
          }
          let msg = null;
          try {
            msg = JSON.parse(dec.decode(data));
          } catch {
            continue;
          }
          if (msg?.type === "models_update") {
            result = extractModels(msg);
            break outer;
          }
        }
      }
    }
  } catch (e) {
    failure = failure ?? e;
  } finally {
    clearTimeout(timer);
    try {
      reader?.cancel();
    } catch {
      /* ignore */
    }
    try {
      writer?.close();
    } catch {
      /* ignore */
    }
    try {
      socket.close();
    } catch {
      /* ignore */
    }
  }
  if (failure && !result) throw failure;
  return result;
}

// ---------- cache modèles (mémoire -> KV -> WS -> fallback) ----------

let memModels = { at: 0, models: [], efforts: {} };

async function getModels(env, force = false) {
  if (!force && memModels.models.length) return memModels;
  if (!force) {
    try {
      const j = await env.KV.get(MODELS_KV_KEY, "json");
      if (j?.models?.length && Date.now() - j.at < MODELS_CACHE_TTL_MS) {
        memModels = j;
        return memModels;
      }
    } catch {
      /* ignore */
    }
  }
  try {
    const s = await ensureSession(env);
    const data = await fetchModelsViaWs(env, s.access_token, 8000);
    if (data?.models?.length) {
      memModels = { at: Date.now(), models: data.models, efforts: data.efforts ?? {} };
      try {
        await env.KV.put(MODELS_KV_KEY, JSON.stringify(memModels));
      } catch {
        /* ignore */
      }
      LOG(`${memModels.models.length} modèles reçus`);
      return memModels;
    }
  } catch (e) {
    LOG("liste des modèles via WS échouée:", e?.message ?? e);
  }
  memModels = { at: Date.now(), models: FALLBACK_MODELS, efforts: {} };
  return memModels;
}

function effortFor(models, modelId) {
  const info = models.efforts?.[modelId];
  if (!info) return null;
  const free = info.free ?? [];
  if (free.includes("high")) return "high";
  if (free.length) return free[free.length - 1];
  if (info.mandatory) return (info.supported ?? []).includes("low") ? "low" : null;
  return null;
}

function pickModel(env, models, requested) {
  const want = requested || env.DEFAULT_MODEL || "anthropic/claude-sonnet-5.5";
  if (models.models.includes(want)) return want;
  return (
    models.models.find((id) => id.startsWith("anthropic/claude")) ?? want
  );
}

function normalizeEffort(models, requested, modelId) {
  if (!requested) return null;
  let e = String(requested).toLowerCase();
  if (e === "max") e = "high";
  if (e === "off") return null;
  const info = models.efforts?.[modelId];
  if (!info) return e;
  const allowed = new Set([...(info.free ?? []), ...(info.supported ?? [])]);
  if (!allowed.size || allowed.has(e)) return e;
  return effortFor(models, modelId);
}

// ---------- WS billing « présence » pendant le chat ----------
// Le serveur chat refuse (503 user_offline) si l'utilisateur n'est pas « en ligne »,
// c'est-à-dire sans WS billing ouvert. Workers ne garde pas de processus vivant
// entre les requêtes : on ouvre un WS dédié pour la durée de chaque appel chat,
// exactement comme l'extension le fait pendant un échange, puis on le referme.

class BillingConn {
  constructor(env, token) {
    this.env = env;
    this.token = token;
    this.alive = false;
    this.closed = false;
  }
  async open() {
    const base = String(this.env.WS_BASE || "wss://billing.aisidebar.pro");
    const url = new URL(`${base}${API_PATH}/ws?token=${encodeURIComponent(this.token)}`);
    const secure = url.protocol === "wss:";
    const host = url.hostname;
    const port = Number(url.port) || (secure ? 443 : 80);
    let sock = tcpConnect(`${host}:${port}`, {
      secureTransport: secure ? "starttls" : "off",
      allowHalfOpen: false,
    });
    await sock.opened;
    if (secure) sock = await sock.startTls({ expectedServerName: host });
    this.sock = sock;
    this.writer = sock.writable.getWriter();
    this.reader = sock.readable.getReader();
    const key = randomHex(16);
    await this.writer.write(
      enc.encode(
        `GET ${url.pathname}${url.search} HTTP/1.1\r\n` +
          `Host: ${url.host}\r\n` +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\n` +
          `Sec-WebSocket-Version: 13\r\n` +
          `Origin: chrome-extension://${this.env.EXTENSION_ID}\r\n` +
          `User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36\r\n\r\n`
      )
    );
    let buf = new Uint8Array(0);
    for (;;) {
      const { done, value } = await this.reader.read();
      if (done) throw new Error("WS billing fermé pendant la poignée de main");
      buf = concatBytes(buf, value);
      const idx = findCRLFCRLF(buf);
      if (idx < 0) continue;
      const statusLine = dec.decode(buf.subarray(0, idx)).split("\r\n")[0];
      if (!/^HTTP\/1\.1 101/i.test(statusLine))
        throw new Error(`WS billing refusé : ${statusLine}`);
      buf = buf.slice(idx + 4);
      break;
    }
    this.alive = true;
    this.frags = [];
    this.readLoop = this.readForever(buf);
  }
  async readForever(buf) {
    try {
      for (;;) {
        const { done, value } = await this.reader.read();
        if (done) break;
        buf = concatBytes(buf, value);
        for (;;) {
          const f = parseFrame(buf);
          if (!f) break;
          buf = f.rest;
          if (f.opcode === 8) {
            this.alive = false;
            return;
          }
          if (f.opcode === 9) {
            try {
              await this.writer.write(maskFrame(10, f.payload));
            } catch {
              this.alive = false;
              return;
            }
            continue;
          }
          if (f.opcode === 10) continue;
          /* trames de données ignorées : présence seule */
        }
      }
    } catch {
      /* socket morte */
    }
    this.alive = false;
  }
  async close() {
    if (this.closed) return;
    this.closed = true;
    this.alive = false;
    try {
      this.reader?.cancel();
    } catch {
      /* ignore */
    }
    try {
      await this.writer?.close();
    } catch {
      /* ignore */
    }
    try {
      this.sock?.close();
    } catch {
      /* ignore */
    }
  }
}

async function acquireBilling(env) {
  const s = await ensureSession(env);
  const conn = new BillingConn(env, s.access_token);
  await conn.open();
  return conn;
}

// ---------- appel chat (SSE) ----------

async function chatOnce(env, body, onDelta) {
  await ensureSession(env);
  let conn = null;
  if (tcpConnect) {
    try {
      conn = await acquireBilling(env);
      await sleep(300);
    } catch (e) {
      LOG("WS billing indisponible:", e?.message ?? e);
    }
  }
  try {
    const res = await fetch(`${env.CHAT_BASE}${API_PATH}/chat`, {
      method: "POST",
      headers: authHeaders(env),
      body: JSON.stringify(body),
      signal: timeoutSignal(Number(env.TIMEOUT_MS || 300000)),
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
  } finally {
    if (conn) await conn.close();
  }
}

async function chat(env, body, onDelta, retried = false) {
  try {
    return await chatOnce(env, body, onDelta);
  } catch (err) {
    if (!retried && (err.status === 401 || err.status === 403)) {
      session = null;
      await ensureSession(env, true);
      return chatOnce(env, body, onDelta);
    }
    if (!retried && err.status === 503) {
      await sleep(2500);
      return chatOnce(env, body, onDelta);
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

function toApiBody(env, models, conv, requestedModel, requestedEffort) {
  const model = pickModel(env, models, requestedModel);
  const body = {
    messages: conv.map((m, i) => ({
      id: `cc-${Date.now()}-${i}-${randomHex(3)}`,
      role: m.role,
      parts: [{ type: "text", text: m.text }],
    })),
    model,
  };
  const effort =
    normalizeEffort(models, requestedEffort ?? env.REASONING_EFFORT, model) ??
    effortFor(models, model);
  if (effort) body.reasoning_effort = effort;
  return body;
}

// ---------- réponses ----------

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

function json(res, status, kind, body, type = "api_error") {
  const payload =
    kind === "openai"
      ? { error: { message: body, type, code: status } }
      : { type: "error", error: { type, message: body } };
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function okJson(obj) {
  return new Response(JSON.stringify(obj), {
    headers: { "Content-Type": "application/json" },
  });
}

function sseStream() {
  let controller = null;
  const stream = new ReadableStream({
    start(c) {
      controller = c;
    },
    cancel() {
      controller = null;
    },
  });
  return {
    response: new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*",
      },
    }),
    sse(event, data) {
      try {
        controller?.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      } catch {
        /* flux fermé */
      }
    },
    sseRaw(data) {
      try {
        controller?.enqueue(enc.encode(`data: ${JSON.stringify(data)}\n\n`));
      } catch {
        /* flux fermé */
      }
    },
    raw(text) {
      try {
        controller?.enqueue(enc.encode(text));
      } catch {
        /* flux fermé */
      }
    },
    close() {
      try {
        controller?.close();
      } catch {
        /* déjà fermé */
      }
      controller = null;
    },
  };
}

// ---------- gate jetons + limite de débit ----------

function tokenFromRequest(request) {
  const h = request.headers.get("authorization") || "";
  const bearer = h.replace(/^Bearer\s+/i, "").trim();
  return bearer || (request.headers.get("x-api-key") || "").trim();
}

async function checkAuth(env, request) {
  const tokens = String(env.BRIDGE_TOKENS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const admins = String(env.BRIDGE_TOKENS_ADMIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!tokens.length && !admins.length) return "open";
  const tok = tokenFromRequest(request);
  if (tok && (tokens.includes(tok) || admins.includes(tok))) return tok;
  return null;
}

async function sha256Hex(s) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function checkRate(env, tok) {
  const rps = Number(env.RATE_PER_SEC ?? 1);
  if (!rps) return true;
  const admins = String(env.BRIDGE_TOKENS_ADMIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (admins.includes(tok)) return true;
  if (!env.RATE_LIMITER) return true;
  try {
    const id = env.RATE_LIMITER.idFromName(await sha256Hex(tok));
    const stub = env.RATE_LIMITER.get(id);
    const res = await stub.fetch(`https://rl/check?limit=${rps}`);
    const v = await res.json();
    return !!v.ok;
  } catch (e) {
    LOG("rate limiter indisponible:", e?.message ?? e);
    return true;
  }
}

// ---------- handlers ----------

async function handleHealth(env, ctx) {
  const models = await getModels(env);
  const model = pickModel(env, models, null);
  return okJson({
    ok: true,
    runtime: "workers",
    models: models.models.length,
    model,
    effort: normalizeEffort(models, env.REASONING_EFFORT, model) ?? effortFor(models, model),
    session: session ? session.user_id : null,
  });
}

async function handleModels(env, request, ctx) {
  const tok = await checkAuth(env, request);
  if (!tok) return json(null, 401, "openai", "jeton requis", "authentication_error");
  const models = await getModels(env);
  const data = models.models.map((mid) => ({
    id: mid,
    object: "model",
    owned_by: "aisidebar",
  }));
  return okJson({ object: "list", data });
}

async function handleCountTokens(request) {
  const b = await request.json().catch(() => ({}));
  let total = roughTokens(systemText(b.system));
  for (const m of b.messages ?? []) total += roughTokens(blockText(m.content));
  return okJson({ input_tokens: total });
}

async function handleMessages(env, request, kind = "anthropic") {
  const b = await request.json().catch(() => ({}));
  const hasTools = Array.isArray(b.tools) && b.tools.length > 0;
  const toolNames = new Map();
  for (const m of b.messages ?? [])
    for (const blk of Array.isArray(m?.content) ? m.content : [])
      if (blk?.type === "tool_use" && blk.id) toolNames.set(blk.id, blk.name ?? "inconnu");
  const msgs = (b.messages ?? []).map((m) => {
    if (!Array.isArray(m?.content)) return m;
    const parts = [];
    for (const blk of m.content) {
      if (blk?.type === "text") parts.push(blk.text ?? "");
      else if (blk?.type === "tool_use")
        parts.push(
          `\n\`\`\`tool:${blk.name ?? "inconnu"}\n${JSON.stringify(blk.input ?? {})}\n\`\`\`\n`
        );
      else if (blk?.type === "tool_result") {
        const rt =
          blockText(blk.content) ||
          (blk.content != null ? JSON.stringify(blk.content) : "(résultat vide)");
        const label = toolNames.get(blk.tool_use_id) ?? "inconnu";
        parts.push(`\n[Résultat de l'outil ${label} (appel ${blk.tool_use_id ?? "?"})]\n${rt}\n`);
      }
    }
    return { ...m, content: parts.join("\n") };
  });
  let sys = systemText(b.system);
  if (hasTools) sys = `${sys ? sys + "\n\n" : ""}${toolsDirective(b.tools)}`;
  const conv = toConversation(sys || undefined, msgs);
  if (!conv.length) return json(null, 400, kind, "aucun contenu texte");
  if (hasTools) anchorToolReminder(conv);
  const models = await getModels(env);
  const ccEffort = b.thinking?.type === "enabled" ? "high" : null;
  const body = toApiBody(env, models, conv, b.model, ccEffort);
  const id = `msg_${randomHex(8)}`;
  const model = body.model;
  const tin = conv.reduce((n, m) => n + roughTokens(m.text), 0);
  const anthropicToolUse = (calls) =>
    calls.map((c) => ({
      type: "tool_use",
      id: `toolu_${randomHex(10)}`,
      name: c.name,
      input: safeJsonParse(c.arguments),
    }));
  if (b.stream) {
    const out = sseStream();
    (async () => {
      try {
        out.sse("message_start", {
          type: "message_start",
          message: anthropicMessage(id, model, "", tin, 0),
        });
        out.sse("content_block_start", {
          type: "content_block_start",
          index: 0,
          content_block: { type: "text", text: "" },
        });
        let tout = 0;
        let calls = [];
        if (hasTools) {
          const filt = new ToolStream();
          await chat(env, body, (d) => {
            tout += roughTokens(d);
            filt.push(d);
            const o = filt.flush();
            if (o)
              out.sse("content_block_delta", {
                type: "content_block_delta",
                index: 0,
                delta: { type: "text_delta", text: o },
              });
          });
          const end = filt.end();
          calls = end.calls;
          if (end.text)
            out.sse("content_block_delta", {
              type: "content_block_delta",
              index: 0,
              delta: { type: "text_delta", text: end.text },
            });
        } else {
          await chat(env, body, (d) => {
            tout += roughTokens(d);
            out.sse("content_block_delta", {
              type: "content_block_delta",
              index: 0,
              delta: { type: "text_delta", text: d },
            });
          });
        }
        out.sse("content_block_stop", { type: "content_block_stop", index: 0 });
        const uses = calls.length ? anthropicToolUse(calls) : [];
        uses.forEach((tu, i) => {
          const idx = i + 1;
          out.sse("content_block_start", {
            type: "content_block_start",
            index: idx,
            content_block: { type: "tool_use", id: tu.id, name: tu.name, input: {} },
          });
          out.sse("content_block_delta", {
            type: "content_block_delta",
            index: idx,
            delta: { type: "input_json_delta", partial_json: JSON.stringify(tu.input) },
          });
          out.sse("content_block_stop", { type: "content_block_stop", index: idx });
        });
        out.sse("message_delta", {
          type: "message_delta",
          delta: { stop_reason: uses.length ? "tool_use" : "end_turn", stop_sequence: null },
          usage: { output_tokens: tout || roughTokens(JSON.stringify(uses)) },
        });
        out.sse("message_stop", { type: "message_stop" });
        out.close();
        LOG(`anthropic ${model} — stream` + (uses.length ? ` (${uses.length} outil)` : ""));
      } catch (err) {
        const msg = err?.message ?? String(err);
        out.sse("error", { type: "error", error: { type: "api_error", message: msg } });
        out.close();
      }
    })();
    return out.response;
  }
  const raw = await chat(env, body, null);
  const { text, calls } = stripToolBlocks(raw);
  if (hasTools && calls.length) {
    const uses = anthropicToolUse(calls);
    return okJson({
      id,
      type: "message",
      role: "assistant",
      model,
      content: [
        ...(text.trim() ? [{ type: "text", text: text.trim() }] : []),
        ...uses,
      ],
      stop_reason: "tool_use",
      stop_sequence: null,
      usage: { input_tokens: tin, output_tokens: roughTokens(raw) },
    });
  }
  return okJson(anthropicMessage(id, model, raw, tin, roughTokens(raw)));
}

async function handleChatCompletions(env, request) {
  const b = await request.json().catch(() => ({}));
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
  const conv = toConversation(system || undefined, msgs.filter((m) => m.role !== "system"));
  if (!conv.length) return json(null, 400, "openai", "aucun contenu texte");
  if (hasTools) anchorToolReminder(conv);
  const models = await getModels(env);
  const body = toApiBody(env, models, conv, b.model, b.reasoning_effort);
  const id = `chatcmpl-${randomHex(8)}`;
  const model = body.model;
  const tin = conv.reduce((n, m) => n + roughTokens(m.text), 0);
  const toolCallChunks = (calls) =>
    calls.map((c, i) => ({
      index: i,
      id: `call_${randomHex(8)}`,
      type: "function",
      function: { name: c.name, arguments: c.arguments },
    }));
  const finish = hasTools && "tool_calls";
  if (b.stream) {
    const out = sseStream();
    (async () => {
      try {
        const chunk = (delta, fr = null) =>
          out.sseRaw({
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
          await chat(env, body, (d) => {
            tout += roughTokens(d);
            filt.push(d);
            const o = filt.flush();
            if (o) chunk({ content: o });
          });
          const end = filt.end();
          calls = end.calls;
          if (end.text) chunk({ content: end.text });
          if (calls.length) for (const tc of toolCallChunks(calls)) chunk({ tool_calls: [tc] });
        } else {
          await chat(env, body, (d) => {
            tout += roughTokens(d);
            chunk({ content: d });
          });
        }
        chunk({}, finish || "stop");
        out.sseRaw({
          id,
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [],
          usage: { prompt_tokens: tin, completion_tokens: tout, total_tokens: tin + tout },
        });
        out.raw("data: [DONE]\n\n");
        out.close();
        LOG(`openai ${model} — stream` + (calls.length ? ` (${calls.length} outil)` : ""));
      } catch (err) {
        const msg = err?.message ?? String(err);
        out.sseRaw({ error: { message: msg, type: "api_error", code: 500 } });
        out.raw("data: [DONE]\n\n");
        out.close();
      }
    })();
    return out.response;
  }
  const raw = await chat(env, body, null);
  const { text, calls } = stripToolBlocks(raw);
  const tout = roughTokens(text);
  if (hasTools && calls.length) {
    return okJson({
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
      usage: { prompt_tokens: tin, completion_tokens: tout, total_tokens: tin + tout },
    });
  }
  return okJson(openaiCompletion(id, model, raw, tin, roughTokens(raw)));
}

// ---------- Durable Object : compteur de débit exact par jeton ----------
// KV est éventuellement cohérent (cache de lecture ~60 s) : impossible d'y
// compter à la seconde. Un DO SQLite donne un comptage exact et atomique.

export class RateLimiter {
  constructor(state, env) {
    this.state = state;
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/check") return new Response("not found", { status: 404 });
    const limit = Number(url.searchParams.get("limit") || 1);
    const key = url.searchParams.get("key") || "default";
    const win = Math.floor(Date.now() / 1000);
    const k = `${key}:${win}`;
    const cur = (await this.state.storage.get(k)) || 0;
    await this.state.storage.put(k, cur + 1);
    if (Math.random() < 0.05) {
      const old = await this.state.storage.list({ prefix: `${key}:`, end: `${key}:${win - 5}` });
      await this.state.storage.delete([...old.keys()]);
    }
    return new Response(JSON.stringify({ ok: cur < limit }), {
      headers: { "Content-Type": "application/json" },
    });
  }
}

// ---------- entrée ----------

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (p === "/" && request.method === "GET")
        return okJson({ ok: true, bridge: "aisidebar", runtime: "workers" });
      if (p === "/health" && request.method === "GET") return handleHealth(env, ctx);

      const tok = await checkAuth(env, request);
      if (!tok)
        return json(null, 401, p.startsWith("/v1/messages") ? "anthropic" : "openai",
          "jeton invalide ou manquant (header Authorization: Bearer <jeton> ou x-api-key)",
          "authentication_error");
      if (!(await checkRate(env, tok)))
        return json(null, 429, p.startsWith("/v1/messages") ? "anthropic" : "openai",
          "limite de requêtes atteinte (1/seconde) — réessaie dans un instant",
          "rate_limit_error");

      if (p === "/v1/models" && request.method === "GET") return handleModels(env, request, ctx);
      if (p === "/v1/messages/count_tokens" && request.method === "POST")
        return handleCountTokens(request);
      if (p === "/v1/messages" && request.method === "POST")
        return await handleMessages(env, request, "anthropic");
      if (p === "/v1/chat/completions" && request.method === "POST")
        return await handleChatCompletions(env, request);

      return json(null, 404, "openai", "not found");
    } catch (err) {
      const msg = err?.message ?? String(err);
      LOG("erreur:", msg, `(pendant ${p})`);
      const kind = p.startsWith("/v1/messages") ? "anthropic" : "openai";
      return json(null, 500, kind, msg);
    }
  },
};
