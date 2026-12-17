#!/usr/bin/env node
// test-responses.mjs — teste /v1/responses du pont sans réseau : faux amont SSE.
// Usage : node test-responses.mjs   (exit 0 si tout passe)

import http from "node:http";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const MOCK_PORT = 18898;
const BRIDGE_PORT = 18899;
let mode = "text"; // "text" | "tool"
let lastUpstreamBody = null;

const mock = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    lastUpstreamBody = Buffer.concat(chunks).toString("utf8");
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    if (mode === "tool") {
      send({ type: "text-delta", delta: "Je vérifie la météo.\n\n```tool:get_weather\n" });
      send({ type: "text-delta", delta: '{"ville":"Paris"}\n```\n' });
    } else {
      send({ type: "text-delta", delta: "Bonjour" });
      send({ type: "text-delta", delta: " le monde" });
    }
    res.end();
  });
});

const post = (port, p, body) =>
  fetch(`http://127.0.0.1:${port}${p}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const readSse = async (res) => {
  const events = [];
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const blk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = blk.match(/^event: (.+)$/m)?.[1];
      const data = blk.match(/^data: (.+)$/m)?.[1];
      events.push({ ev, data: data ? JSON.parse(data) : null });
    }
  }
  return events;
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let ok = 0, fail = 0;
  const check = (name, cond) => {
    if (cond) { ok++; console.log(`  ✓ ${name}`); }
    else { fail++; console.log(`  ✗ ${name}`); }
  };

  await new Promise((r) => mock.listen(MOCK_PORT, "127.0.0.1", r));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aisb-test-"));
  fs.writeFileSync(
    path.join(tmp, "session.json"),
    JSON.stringify({
      access_token: "test", refresh_token: "test",
      user_id: "test", expires_at: Math.floor(Date.now() / 1000) + 3600,
    })
  );
  const bridge = spawn("node", ["aisidebar.mjs"], {
    env: {
      ...process.env, QUIET: "1", PORT: String(BRIDGE_PORT),
      CHAT_BASE: `http://127.0.0.1:${MOCK_PORT}`,
      WS_BASE: "ws://127.0.0.1:1",
      SESSION_FILE: path.join(tmp, "session.json"),
    },
    stdio: "ignore",
  });

  // attend /health
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://127.0.0.1:${BRIDGE_PORT}/health`); break; }
    catch { await wait(100); }
  }

  // 1. non-stream, texte simple
  console.log("1. POST /v1/responses (non-stream, texte)");
  let r = await (await post(BRIDGE_PORT, "/v1/responses", {
    model: "openai/gpt-6.2-sol",
    instructions: "Tu es concis.",
    input: "Dis bonjour.",
  })).json();
  check("object=response", r.object === "response");
  check("status=completed", r.status === "completed");
  const msg = r.output?.find((o) => o.type === "message");
  check("output=message assistant", msg?.role === "assistant");
  check("output_text='Bonjour le monde'",
    msg?.content?.[0]?.type === "output_text" && msg.content[0].text === "Bonjour le monde");
  check("usage.input_tokens>0", (r.usage?.input_tokens ?? 0) > 0);
  check("usage.output_tokens>0", (r.usage?.output_tokens ?? 0) > 0);

  // 2. stream, texte
  console.log("2. POST /v1/responses (stream, texte)");
  const evs = await readSse(await post(BRIDGE_PORT, "/v1/responses", {
    model: "openai/gpt-6.2-sol",
    input: [{ type: "message", role: "user", content: [{ type: "input_text", text: "Dis bonjour." }] }],
    stream: true,
  }));
  const types = evs.map((e) => e.ev);
  check("response.created", types[0] === "response.created");
  check("response.in_progress", types.includes("response.in_progress"));
  check("output_item.added(message)", evs.some((e) => e.ev === "response.output_item.added" && e.data.item.type === "message"));
  const deltas = evs.filter((e) => e.ev === "response.output_text.delta");
  check("output_text.delta ×2", deltas.length === 2);
  check("deltas concaténés='Bonjour le monde'",
    deltas.map((e) => e.data.delta).join("") === "Bonjour le monde");
  check("output_text.done", evs.some((e) => e.ev === "response.output_text.done" && e.data.text === "Bonjour le monde"));
  check("output_item.done(message)", evs.some((e) => e.ev === "response.output_item.done" && e.data.item.type === "message"));
  const completed = evs.find((e) => e.ev === "response.completed");
  check("response.completed+usage", completed?.data?.response?.usage?.total_tokens > 0);
  check("completed.output contient le message",
    completed?.data?.response?.output?.[0]?.content?.[0]?.text === "Bonjour le monde");
  check("sequence_number croissant",
    evs.every((e, i) => i === 0 || e.data.sequence_number > evs[i - 1].data.sequence_number));

  // 3. outils -> function_call
  console.log("3. POST /v1/responses (stream, outils)");
  mode = "tool";
  const evs2 = await readSse(await post(BRIDGE_PORT, "/v1/responses", {
    model: "openai/gpt-6.2-sol",
    input: "Quelle météo ?",
    stream: true,
    tools: [{
      type: "function", name: "get_weather",
      description: "Météo d'une ville",
      parameters: { type: "object", properties: { ville: { type: "string" } }, required: ["ville"] },
    }],
  }));
  const fcAdded = evs2.find((e) => e.ev === "response.output_item.added" && e.data.item.type === "function_call");
  check("output_item.added(function_call)", !!fcAdded);
  check("function_call.name=get_weather", fcAdded?.data?.item?.name === "get_weather");
  check("function_call_arguments.done",
    evs2.some((e) => e.ev === "response.function_call_arguments.done" && e.data.arguments === '{"ville":"Paris"}'));
  const fcDone = evs2.filter((e) => e.ev === "response.output_item.done" && e.data.item.type === "function_call");
  check("function_call.arguments complets dans output_item.done",
    fcDone.at(-1)?.data?.item?.arguments === '{"ville":"Paris"}');
  check("pas de bloc ```tool: dans output_text.delta",
    !evs2.some((e) => e.ev === "response.output_text.delta" && e.data.delta.includes("```tool:")));

  // 4. aller-retour function_call_output -> texte protocole côté amont
  console.log("4. ALLER-RETOUR function_call_output");
  await post(BRIDGE_PORT, "/v1/responses", {
    model: "openai/gpt-6.2-sol",
    input: [
      { type: "message", role: "user", content: [{ type: "input_text", text: "Quelle météo ?" }] },
      { type: "function_call", call_id: "call_abc", name: "get_weather", arguments: '{"ville":"Paris"}' },
      { type: "function_call_output", call_id: "call_abc", output: '{"temp":"18C"}' },
    ],
    tools: [{ type: "function", name: "get_weather", description: "", parameters: { type: "object", properties: {} } }],
  });
  const up = lastUpstreamBody;
  let convText = "";
  try {
    const ub = JSON.parse(up);
    convText = JSON.stringify(ub, null, 0).replace(/\\n/g, "\n");
  } catch { convText = up; }
  check("amont reçoit [Résultat de l'outil get_weather]", convText.includes("[Résultat de l'outil get_weather]"));
  check("amont reçoit l'appel get_weather", convText.includes("get_weather"));
  check("amont reçoit le résultat", convText.includes("18C"));

  // 5. entrée string + /model inconnu transmis tel quel
  console.log("5. Divers");
  await post(BRIDGE_PORT, "/v1/responses", { model: "moonshotai/kimi-k3.1-pro", input: "ping" });
  check("modèle transmis tel quel", lastUpstreamBody.includes("moonshotai/kimi-k3.1-pro"));
  r = await post(BRIDGE_PORT, "/v1/responses", { input: "" });
  check("input vide -> 400", r.status === 400);

  bridge.kill();
  mock.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${ok} OK, ${fail} ÉCHEC(S)`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
