#!/usr/bin/env node
// Bridge Claude Code <-> extension "Claude" (claude-ai-sidebar).
//
// Claude Code (termux) parle un protocole HTTP type API Anthropic. Ce programme
// expose cette API en local, et transmet chaque requête complète (system +
// messages) à l'extension navigateur par DEUX chemins possibles :
//
//   1. PONT DIRECT (recommandé) : serveur WebSocket sur 0.0.0.0:WS_PORT.
//      L'extension s'y connecte (URL + secret configurés dans ses options),
//      reçoit les requêtes en push et renvoie les réponses instantanément.
//      Pas de Discord, pas de token bot, pas de découpage de messages.
//
//   2. SALON DISCORD (secours) : comme avant, requêtes marquées [CC:Q:...]
//      dans #termux, réponses marquées [CC:A:...] en reply. Utilisé seulement
//      quand aucune extension n'est connectée au pont direct.
//
// Variables d'environnement :
//   DISCORD_BOT_TOKEN    (optionnel) token du bot Discord (secours uniquement)
//   DISCORD_CHANNEL_ID   (defaut 1581774502713495712) salon #termux
//   PORT                 (defaut 8787) port de l'API locale (127.0.0.1)
//   WS_PORT              (defaut 8788) port du pont WebSocket (0.0.0.0)
//   BRIDGE_SECRET        (defaut : généré et affiché) mot de passe du pont direct
//   POLL_MS              (defaut 2000) intervalle de polling Discord (secours)
//   BRIDGE_TIMEOUT_MS    (defaut 180000) abandon si pas de réponse

import http from "node:http";
import crypto from "node:crypto";
import os from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

const BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID || "1581774502713495712";
const PORT = Number(process.env.PORT || 8787);
const WS_PORT = Number(process.env.WS_PORT || 8788);
const BRIDGE_SECRET = (process.env.BRIDGE_SECRET || "").trim();
const POLL_MS = Number(process.env.POLL_MS || 2000);
const TIMEOUT_MS = Number(process.env.BRIDGE_TIMEOUT_MS || 180000);
const API = "https://discord.com/api/v9";
const CHUNK_SIZE = 1800;
const WS_SECRET = BRIDGE_SECRET || crypto.randomBytes(12).toString("base64url");
const MAX_FRAME = 64 * 1024 * 1024;

let botUserId = null;
let chain = Promise.resolve();
let wsClient = null;
const pendingWs = new Map();

async function discord(path, opts = {}, retries = 3) {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: {
      Authorization: `Bot ${BOT_TOKEN}`,
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  if (res.status === 429 && retries > 0) {
    const data = await res.json().catch(() => ({}));
    const wait = Math.ceil((data.retry_after ?? 1) * 1000);
    console.log(`[bridge] rate limit Discord, attente ${wait} ms`);
    await sleep(wait);
    return discord(path, opts, retries - 1);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Discord HTTP ${res.status} sur ${path}${detail ? ` — ${detail.slice(0, 200)}` : ""}`
    );
  }
  return res.json();
}

async function ensureBotId() {
  if (botUserId) return botUserId;
  const me = await discord("/users/@me");
  botUserId = me.id;
  console.log(`[bridge] bot connecté : ${me.username} (${me.id})`);
  return botUserId;
}

async function checkChannelAccess() {
  try {
    const msgs = await discord(`/channels/${CHANNEL_ID}/messages?limit=1`);
    console.log(
      `[bridge] ✅ lecture du salon OK (${Array.isArray(msgs) ? msgs.length : 0} message récent visible) — le bridge peut lire et écrire.`
    );
  } catch (err) {
    const detail = String(err?.message || err);
    if (detail.includes("403")) {
      console.error(
        `[bridge] ❌ le bot ne peut PAS LIRE le salon (403) : les réponses de l'extension ne seront jamais récupérées.` +
          `\n[bridge]    Le bot poste pourtant bien (les requêtes partent) — il manque donc une permission en lecture` +
          `\n[bridge]    (Voir le salon + Lire l'historique) pour CE bot sur CE salon, ou le salon a une restriction.` +
          `\n[bridge]    Ré-invite le bot avec : https://discord.com/oauth2/authorize?client_id=<APPLICATION_ID>&scope=bot&permissions=68608`
      );
    } else if (detail.includes("401")) {
      console.error("[bridge] ❌ token invalide (401) sur la lecture du salon.");
    } else {
      console.error(`[bridge] ⚠️ test de lecture du salon échoué : ${detail}`);
    }
  }
}

function textOf(content) {
  if (!Array.isArray(content)) return String(content ?? "").trim();
  return content
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function systemText(system) {
  if (typeof system === "string") return system;
  if (Array.isArray(system))
    return system
      .map((b) => (b?.type === "text" && typeof b.text === "string" ? b.text : ""))
      .join("\n");
  return "";
}

function reqId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function parseMarker(content) {
  const m = /^\[CC:([QA]):([a-zA-Z0-9]+):(\d+)\/(\d+)\] ?/.exec(String(content || ""));
  if (!m) return null;
  return {
    kind: m[1],
    req: m[2],
    i: Number(m[3]),
    n: Number(m[4]),
    rest: String(content).slice(m[0].length),
  };
}

async function postChunked(kind, req, payload, anchorId) {
  const parts = [];
  for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
    parts.push(payload.slice(i, i + CHUNK_SIZE));
  }
  if (!parts.length) parts.push("");
  const ids = [];
  for (let i = 0; i < parts.length; i++) {
    const body = { content: `[CC:${kind}:${req}:${i + 1}/${parts.length}] ${parts[i]}` };
    if (anchorId) body.message_reference = { message_id: anchorId };
    const posted = await discord(`/channels/${CHANNEL_ID}/messages`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    ids.push(posted.id);
    await sleep(400);
  }
  return ids;
}

async function askDiscord(requestBody) {
  if (!BOT_TOKEN) {
    throw new Error(
      "aucune extension connectée au pont direct, et pas de DISCORD_BOT_TOKEN — " +
        "configure le pont direct dans les options de l'extension (URL + secret), " +
        "ou définis DISCORD_BOT_TOKEN pour le secours Discord"
    );
  }
  await ensureBotId();
  const req = reqId();
  const payload = JSON.stringify({
    system: systemText(requestBody.system),
    messages: Array.isArray(requestBody.messages) ? requestBody.messages : [],
  });
  const ids = await postChunked("Q", req, payload, null);
  const anchor = ids[0];
  console.log(
    `[bridge] requête ${req} postée (${ids.length} message(s), ${payload.length} caractères) — attente de la réponse…`
  );
  const parts = new Map();
  let total = null;
  let afterId = ids[ids.length - 1];
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_MS);
    const msgs = await discord(
      `/channels/${CHANNEL_ID}/messages?limit=100&after=${afterId}`
    ).catch((err) => {
      console.log(`[bridge] polling réponses : ${err?.message || err}`);
      return null;
    });
    if (!Array.isArray(msgs)) continue;
    for (const m of msgs) {
      if (BigInt(m.id) > BigInt(afterId)) afterId = m.id;
      if (m.author?.id !== botUserId) continue;
      if (m.message_reference?.message_id !== anchor) continue;
      const p = parseMarker(m.content);
      if (!p || p.kind !== "A" || p.req !== req) continue;
      parts.set(p.i, p.rest);
      total = p.n;
    }
    if (total !== null && parts.size >= total) {
      let text = "";
      for (let i = 1; i <= total; i++) text += parts.get(i) ?? "";
      const reply = text.trim() || "(réponse vide)";
      console.log(`[bridge] réponse reçue, ${reply.length} caractères`);
      return reply;
    }
  }
  throw new Error(
    `Aucune réponse du relais en ${Math.round(TIMEOUT_MS / 1000)} s — ` +
      "vérifie que l'extension navigateur tourne (statut « relais actif » dans ses options), " +
      "que le bot est sur le serveur, et que le navigateur est ouvert."
  );
}

// ---------- Pont direct : WebSocket (RFC 6455, sans dépendance) ----------

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function wsAccept(key) {
  return crypto.createHash("sha1").update(key + WS_MAGIC).digest("base64");
}

function wsEncode(opcode, payload = Buffer.alloc(0)) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, payload]);
}

class WsConn {
  constructor(socket) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.frags = [];
    this.authed = false;
    this.alive = true;
  }

  send(obj) {
    if (!this.socket.writable) return;
    try {
      this.socket.write(wsEncode(1, Buffer.from(JSON.stringify(obj), "utf8")));
    } catch {
      /* connexion morte */
    }
  }

  close(code = 1000) {
    try {
      const body = Buffer.alloc(2);
      body.writeUInt16BE(code);
      this.socket.write(wsEncode(8, body));
      this.socket.end();
    } catch {
      /* ignore */
    }
    this.alive = false;
  }

  feed(chunk, onMessage) {
    this.buf = Buffer.concat([this.buf, chunk]);
    for (;;) {
      if (!this.alive) return;
      const frame = this.readFrame();
      if (!frame) return;
      const { opcode, fin, payload } = frame;
      if (opcode === 8) {
        this.close();
        return;
      }
      if (opcode === 9) {
        try {
          this.socket.write(wsEncode(10, payload));
        } catch {
          /* ignore */
        }
        continue;
      }
      if (opcode === 10) continue;
      if (opcode === 1 || opcode === 2 || opcode === 0) {
        let data = payload;
        if (!fin) {
          this.frags.push(payload);
          continue;
        }
        if (this.frags.length) {
          this.frags.push(payload);
          data = Buffer.concat(this.frags);
          this.frags = [];
        }
        let msg = null;
        try {
          msg = JSON.parse(data.toString("utf8"));
        } catch {
          continue;
        }
        onMessage(msg);
      }
    }
  }

  readFrame() {
    const buf = this.buf;
    if (buf.length < 2) return null;
    const b0 = buf[0];
    const b1 = buf[1];
    const opcode = b0 & 0x0f;
    const fin = (b0 & 0x80) !== 0;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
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
    if (len > MAX_FRAME) {
      this.close(1009);
      return null;
    }
    const maskLen = masked ? 4 : 0;
    if (buf.length < off + maskLen + len) return null;
    const payload = Buffer.from(buf.subarray(off + maskLen, off + maskLen + len));
    if (masked) {
      const mask = buf.subarray(off, off + 4);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    }
    this.buf = buf.subarray(off + maskLen + len);
    return { opcode, fin, payload };
  }
}

function handleWsMessage(conn, msg) {
  if (msg?.type === "hello") {
    if (String(msg.secret || "") !== WS_SECRET) {
      conn.send({ type: "error", message: "secret invalide" });
      conn.close(1008);
      return;
    }
    conn.authed = true;
    if (wsClient && wsClient !== conn) {
      try {
        wsClient.close(1000);
      } catch {
        /* ignore */
      }
    }
    wsClient = conn;
    conn.send({ type: "welcome" });
    console.log("[bridge] extension connectée au pont direct ✅");
    return;
  }
  if (!conn.authed) {
    conn.close(1008);
    return;
  }
  if (msg?.type === "reply" || msg?.type === "error") {
    const p = pendingWs.get(msg.id);
    if (!p) return;
    clearTimeout(p.timer);
    pendingWs.delete(msg.id);
    if (msg.type === "reply") p.resolve(String(msg.text ?? ""));
    else p.reject(new Error(String(msg.message || "erreur extension")));
  }
}

function wsClientReady() {
  return !!(wsClient && wsClient.authed && wsClient.alive);
}

function askViaWs(body) {
  const conn = wsClient;
  if (!wsClientReady()) {
    return Promise.reject(new Error("aucune extension connectée au pont direct"));
  }
  const id = reqId();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingWs.delete(id);
      reject(
        new Error(
          `pas de réponse de l'extension (pont direct) en ${Math.round(TIMEOUT_MS / 1000)} s — Chrome est-il ouvert ?`
        )
      );
    }, TIMEOUT_MS);
    pendingWs.set(id, { resolve, reject, timer });
    conn.send({
      type: "request",
      id,
      system: body.system ?? "",
      messages: Array.isArray(body.messages) ? body.messages : [],
    });
  });
}

const wsServer = http.createServer(() => {});
wsServer.on("upgrade", (req, socket) => {
  const url = (req.url || "").split("?")[0];
  const key = req.headers["sec-websocket-key"];
  if (url !== "/ws" || !key) {
    socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${wsAccept(key)}\r\n\r\n`
  );
  socket.setNoDelay(true);
  const conn = new WsConn(socket);
  socket.on("data", (chunk) => {
    try {
      conn.feed(chunk, (m) => handleWsMessage(conn, m));
    } catch (err) {
      console.error("[bridge] ws :", err?.message || err);
    }
  });
  socket.on("close", () => {
    conn.alive = false;
    if (wsClient === conn) {
      wsClient = null;
      console.log("[bridge] extension déconnectée du pont direct");
    }
  });
  socket.on("error", () => {
    conn.alive = false;
    try {
      socket.destroy();
    } catch {
      /* ignore */
    }
  });
});

function messageId() {
  return `msg_bridge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function jsonMessage(res, text, model) {
  const body = {
    id: messageId(),
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 0, output_tokens: Math.ceil(text.length / 4) },
  };
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function sseMessage(res, text, model) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  let closed = false;
  res.on("close", () => {
    closed = true;
  });
  const send = (event, data) => {
    if (closed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  send("message_start", {
    type: "message_start",
    message: {
      id: messageId(),
      type: "message",
      role: "assistant",
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0 },
    },
  });
  send("content_block_start", {
    type: "content_block_start",
    index: 0,
    content_block: { type: "text", text: "" },
  });
  const CHUNK = 200;
  for (let i = 0; i < text.length; i += CHUNK) {
    send("content_block_delta", {
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text: text.slice(i, i + CHUNK) },
    });
  }
  send("content_block_stop", { type: "content_block_stop", index: 0 });
  send("message_delta", {
    type: "message_delta",
    delta: { stop_reason: "end_turn", stop_sequence: null },
    usage: { output_tokens: Math.ceil(text.length / 4) },
  });
  send("message_stop", { type: "message_stop" });
  if (!closed) res.end();
}

function sendError(res, err, stream) {
  const payload = JSON.stringify({
    type: "error",
    error: { type: "api_error", message: String(err?.message || err) },
  });
  if (stream && res.headersSent) {
    res.write(`event: error\ndata: ${payload}\n\n`);
    res.end();
  } else {
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(payload);
  }
}

function approxTokens(body) {
  let chars = systemText(body?.system).length;
  for (const m of Array.isArray(body?.messages) ? body.messages : []) {
    chars += textOf(m?.content).length;
  }
  return Math.ceil(chars / 4);
}

const server = http.createServer((req, res) => {
  const path = (req.url || "").split("?")[0];

  if (req.method === "POST" && path === "/v1/messages") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let body = {};
      try {
        body = JSON.parse(raw || "{}");
      } catch {
        sendError(res, new Error("JSON invalide"), false);
        return;
      }
      const model = body.model || "claude-bridge";
      const stream = !!body.stream;
      if (!Array.isArray(body.messages) || !body.messages.length) {
        sendError(res, new Error("requête sans messages"), stream);
        return;
      }
      chain = chain.then(async () => {
        try {
          const viaWs = wsClientReady();
          console.log(`[bridge] requête reçue — chemin : ${viaWs ? "pont direct" : "Discord"}`);
          const text = viaWs ? await askViaWs(body) : await askDiscord(body);
          if (stream) sseMessage(res, text, model);
          else jsonMessage(res, text, model);
        } catch (err) {
          console.error("[bridge] échec :", err?.message || err);
          sendError(res, err, stream);
        }
      });
    });
    return;
  }

  if (req.method === "POST" && path === "/v1/messages/count_tokens") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let body = {};
      try {
        body = JSON.parse(raw || "{}");
      } catch {}
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ input_tokens: approxTokens(body) }));
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: { type: "not_found_error" } }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[bridge] API locale (Claude Code) : http://127.0.0.1:${PORT}`);
});

wsServer.listen(WS_PORT, "0.0.0.0", () => {
  const urls = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list || []) {
      if (n.family === "IPv4" && !n.internal) urls.push(`ws://${n.address}:${WS_PORT}/ws`);
    }
  }
  if (urls.length) {
    console.log("[bridge] pont direct — colle cette URL dans l'extension :");
    for (const u of urls) console.log(`[bridge]   ${u}`);
  } else {
    console.log(
      `[bridge] pont direct : ws://<ip-du-conteneur>:${WS_PORT}/ws (aucune IP détectée — lance \`ip addr\` dans termux)`
    );
  }
  console.log(
    BRIDGE_SECRET
      ? "[bridge] secret du pont : défini via BRIDGE_SECRET ✅"
      : `[bridge] secret du pont (généré, à coller dans l'extension) : ${WS_SECRET}\n[bridge]   (définis BRIDGE_SECRET pour garder le même à chaque démarrage)`
  );
  if (BOT_TOKEN) {
    ensureBotId()
      .then(checkChannelAccess)
      .catch((err) => {
        console.error(`[bridge] Discord (secours) indisponible : ${err?.message || err}`);
      });
  } else {
    console.log("[bridge] Discord (secours) désactivé — pas de DISCORD_BOT_TOKEN");
  }
});
