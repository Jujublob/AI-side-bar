# PontIA

Pont entre les outils de code en terminal (Claude Code, Codex, OpenCode, Vibe Code) et les modèles de l'extension navigateur « AI Sidebar ».

Le pont fonctionne : il expose une API locale aux formats Anthropic, OpenAI et Responses, avec flux et appels d'outils, et il se connecte aux serveurs de l'extension.

## Fichiers

- `aisidebar.mjs` — pont direct en Node.js : API locale sur `127.0.0.1:8789` aux formats Anthropic et OpenAI.
- `worker.js` — le même pont sur Cloudflare Workers (jetons `BRIDGE_TOKENS`, limite de débit, KV).
- `ai`, `ai-web`, `aiclaude.sh`, `aicodex.sh`, `aiopencode.sh`, `aivibe.sh`, `install-*.sh` — lanceurs et installations (Termux, Debian, proot, WebVM).
- `test-responses.mjs` — test hors ligne de `/v1/responses`.
- `AGENTS.md` — consignes pour les agents.

## Archives

Les copies des extensions ont été retirées du dépôt. La branche `archives` ne garde que des liens vers les fiches d'origine (AI Sidebar et Claude in Chrome). Il n'y a plus de logiciel tiers dans `main`.

## Branches

- `main` — code actif.
- `claude-ai-sidebar` — extension « Claude » fusionnée (Claude + AI Sidebar).
- `claude-code-discord-bridge` — pont WebSocket et secours Discord.
- `vibe/*` — travaux en cours.
- `archives` — liens vers les extensions d'origine.

## Points d'attention

- Si `BRIDGE_TOKENS` est vide, le Worker est ouvert à tous. Définis au moins un jeton avant de le déployer.
- Le pont se fait passer pour l'extension et utilise ses serveurs. Son usage n'est pas autorisé explicitement par l'éditeur de l'extension. Vérifie tes droits avant de le partager.
