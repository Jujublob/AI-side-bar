#!/usr/bin/env node
// Bridge Claude Code <-> Discord <-> extension "Claude" (claude-ai-sidebar).
//
// Claude Code (termux) parle un protocole HTTP type API Anthropic. Ce programme
// expose cette API en local, transmet la requête COMPLETE (system + tous les
// messages) dans le salon #termux sous forme de messages marqués [CC:Q:...],
// attend la réponse de l'extension navigateur (messages marqués [CC:A:...],
// postés en reply du premier message de la requête), et la renvoie à Claude Code.
//
// Variables d'environnement :
//   DISCORD_BOT_TOKEN    (requis) token du bot Discord
//   DISCORD_CHANNEL_ID   (defaut 1581774502713495712) salon #termux
//   PORT                 (defaut 8787) port du serveur local
//   POLL_MS              (defaut 2000) intervalle de polling des réponses
//   BRIDGE_TIMEOUT_MS    (defaut 180000) abandon si pas de réponse

import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

const BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID || "1581774502713495712";
const PORT = Number(process.env.PORT || 8787);
const POLL_MS = Number(process.env.POLL_MS || 2000);
const TIMEOUT_MS = Number(process.env.BRIDGE_TIMEOUT_MS || 180000);
const API = "https://discord.com/api/v9";
const CHUNK_SIZE = 1800;

if (!BOT_TOKEN) {
  console.error("[bridge] variable DISCORD_BOT_TOKEN manquante");
  process.exit(1);
}

let botUserId = null;
let chain = Promise.resolve();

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
          const text = await askDiscord(body);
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

server.listen(PORT, "127.0.0.1", async () => {
  console.log(`[bridge] écoute sur http://127.0.0.1:${PORT} (salon ${CHANNEL_ID})`);
  try {
    await ensureBotId();
    await checkChannelAccess();
  } catch (err) {
    console.error(`[bridge] impossible de vérifier le token : ${err?.message || err}`);
  }
});
