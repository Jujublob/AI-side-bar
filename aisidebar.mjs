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
//   GET  /health
//
// Env : PORT (8789), MODEL, EXTENSION_ID, AUTH_BASE, CHAT_BASE, WS_BASE,
//       SESSION_FILE, TIMEOUT_MS, QUIET=1

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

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

const LOG = (...a) =>
  !QUIET &&
  console.log(`[aisidebar ${new Date().toISOString().slice(11, 19)}]`, ...a);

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

let billingWs = null;
let billingTimer = null;
let billingModels = [];
const modelEfforts = new Map();
let modelsWaiters = [];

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
      let ws;
      try {
        ws = new WebSocket(`${WS_BASE}${API_PATH}/ws?token=${s.access_token}`);
      } catch {
        scheduleBillingReconnect();
        return;
      }
      billingWs = ws;
      ws.onopen = () => LOG("billing WS connecté (en ligne)");
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === "models_update") handleModelsUpdate(data);
        } catch {
          /* ignore */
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
  if (billingTimer) return;
  billingTimer = setTimeout(() => {
    billingTimer = null;
    connectBilling();
  }, 3000);
}

function closeBilling() {
  if (billingWs) {
    const ws = billingWs;
    billingWs = null;
    try {
      ws.close();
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

// {system?, messages:[{role, content}]} -> conversation [{role, text}]
function toConversation(system, messages) {
  const conv = [];
  for (const m of Array.isArray(messages) ? messages : []) {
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

// ---------- serveur local ----------

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const p = url.pathname.replace(/\/+$/, "") || "/";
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
      const conv = toConversation(b.system, b.messages);
      if (!conv.length) return localError(res, 400, "anthropic", "aucun contenu texte");
      const ccEffort = b.thinking?.type === "enabled" ? "high" : null;
      const body = toApiBody(conv, b.model, ccEffort);
      const id = `msg_${crypto.randomBytes(8).toString("hex")}`;
      const model = body.model;
      const tin = conv.reduce((n, m) => n + roughTokens(m.text), 0);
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
        const text = await chat(body, (d) => {
          tout += roughTokens(d);
          sse(res, "content_block_delta", {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: d },
          });
        });
        sse(res, "content_block_stop", { type: "content_block_stop", index: 0 });
        sse(res, "message_delta", {
          type: "message_delta",
          delta: { stop_reason: "end_turn", stop_sequence: null },
          usage: { output_tokens: tout || roughTokens(text) },
        });
        sse(res, "message_stop", { type: "message_stop" });
        res.end();
        LOG(`anthropic ${model} — ${text.length} car (stream)`);
      } else {
        const text = await chat(body, null);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify(
            anthropicMessage(id, model, text, tin, roughTokens(text))
          )
        );
        LOG(`anthropic ${model} — ${text.length} car`);
      }
      return;
    }

    if (p === "/v1/chat/completions") {
      const b = JSON.parse((await readBody(req)) || "{}");
      const msgs = (b.messages ?? []).map((m) => ({
        role: m?.role,
        content: m?.content,
      }));
      const system = msgs
        .filter((m) => m.role === "system")
        .map((m) => blockText(m.content))
        .join("\n")
        .trim();
      const conv = toConversation(
        system || undefined,
        msgs.filter((m) => m.role !== "system")
      );
      if (!conv.length) return localError(res, 400, "openai", "aucun contenu texte");
      const body = toApiBody(conv, b.model, b.reasoning_effort);
      const id = `chatcmpl-${crypto.randomBytes(8).toString("hex")}`;
      const model = body.model;
      const tin = conv.reduce((n, m) => n + roughTokens(m.text), 0);
      if (b.stream) {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        sseRaw(res, {
          id,
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }],
        });
        let tout = 0;
        await chat(body, (d) => {
          tout += roughTokens(d);
          sseRaw(res, {
            id,
            object: "chat.completion.chunk",
            created: Math.floor(Date.now() / 1000),
            model,
            choices: [
              { index: 0, delta: { content: d }, finish_reason: null },
            ],
          });
        });
        sseRaw(res, {
          id,
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
        });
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
        LOG(`openai ${model} — réponse streamée`);
      } else {
        const text = await chat(body, null);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify(openaiCompletion(id, model, text, tin, roughTokens(text)))
        );
        LOG(`openai ${model} — ${text.length} car`);
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  } catch (err) {
    LOG("erreur:", err?.message ?? err);
    if (!res.headersSent)
      localError(res, 500, "openai", err?.message ?? String(err));
    else
      try {
        res.end();
      } catch {
        /* ignore */
      }
  }
});

server.listen(PORT, "127.0.0.1", () => {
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
