#!/usr/bin/env node
// Bridge Claude Code <-> Discord <-> extension "Claude" (claude-ai-sidebar).
//
// Claude Code (termux) parle un protocole HTTP type API Anthropic. Ce programme
// expose cette API en local, transmet chaque requête comme un message Discord
// dans le salon #termux (via le bot), attend la réponse postée dans le salon par
// l'extension navigateur (qui interroge les IA d'AI Sidebar), et la renvoie à
// Claude Code.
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
const MAX_CONTENT = 1900;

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
  if (!res.ok) throw new Error(`Discord HTTP ${res.status} sur ${path}`);
  return res.json();
}

async function ensureBotId() {
  if (botUserId) return botUserId;
  const me = await discord("/users/@me");
  botUserId = me.id;
  console.log(`[bridge] bot connecté : ${me.username} (${me.id})`);
  return botUserId;
}

function textOf(content) {
  if (!Array.isArray(content)) return String(content ?? "").trim();
  return content
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function extractPrompt(body) {
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === "user") {
      const t = textOf(messages[i].content);
      if (t) return t;
    }
  }
  return textOf(body?.system ?? "");
}

async function askDiscord(prompt) {
  await ensureBotId();
  const posted = await discord(`/channels/${CHANNEL_ID}/messages`, {
    method: "POST",
    body: JSON.stringify({ content: prompt.slice(0, MAX_CONTENT) || "(requête vide)" }),
  });
  const ownId = posted.id;
  console.log(`[bridge] requête postée (${ownId}), ${prompt.length} caractères — attente de la réponse…`);
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_MS);
    const msgs = await discord(`/channels/${CHANNEL_ID}/messages?limit=10`).catch(() => null);
    if (!Array.isArray(msgs)) continue;
    const candidates = msgs
      .filter((m) => m.author?.id === botUserId && m.id !== ownId)
      .filter((m) => {
        try {
          return BigInt(m.id) > BigInt(ownId);
        } catch {
          return false;
        }
      })
      .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
    if (candidates.length) {
      const reply = (candidates[0].content || "").trim() || "(réponse vide)";
      console.log(`[bridge] réponse reçue (${candidates[0].id}), ${reply.length} caractères`);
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
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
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
  res.end();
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
      const prompt = extractPrompt(body);
      if (!prompt) {
        sendError(res, new Error("requête sans texte utilisateur"), stream);
        return;
      }
      chain = chain.then(async () => {
        try {
          const text = await askDiscord(prompt);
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
      res.end(JSON.stringify({ input_tokens: Math.ceil(extractPrompt(body).length / 4) }));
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
  } catch (err) {
    console.error(`[bridge] impossible de vérifier le token : ${err?.message || err}`);
  }
});
