#!/usr/bin/env node
// cc-model-picker — remplit le sélecteur /model de Claude Code avec les modèles
// du pont AI Sidebar (réglage modelPicker, Claude Code v2.1.242+).
// Reçoit la liste JSON du pont via l'env MODELS_JSON (fournie par aiclaude.sh
// avec curl), fusionne dans ~/.claude/settings.json en préservant le reste.
// Ne modifie rien si la liste est vide ou illisible. Silencieux.

const fs = require("fs");
const path = require("path");

try {
  const ids = (JSON.parse(process.env.MODELS_JSON || "{}").data || [])
    .map((m) => m.id)
    .filter((id) => typeof id === "string" && id);
  if (!ids.length) process.exit(0);

  const p = path.join(process.env.HOME || "/root", ".claude", "settings.json");
  fs.mkdirSync(path.dirname(p), { recursive: true });
  let s = {};
  try {
    s = JSON.parse(fs.readFileSync(p, "utf8"));
    if (!s || typeof s !== "object" || Array.isArray(s)) s = {};
  } catch {
    /* pas de settings existant */
  }

  s.modelPicker = {
    replaceBuiltInOptions: true,
    options: ids.map((id) => ({
      model: id,
      label: id,
      description: "AI Sidebar",
    })),
  };
  fs.writeFileSync(p, JSON.stringify(s, null, 2) + "\n");
} catch {
  process.exit(0);
}
