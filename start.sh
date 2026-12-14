#!/bin/sh
# Démarre le bridge Claude Code <-> extension.
# Usage :
#   ./start.sh                                (pont direct uniquement, secret généré)
#   BRIDGE_SECRET=xxx ./start.sh              (secret fixe)
#   DISCORD_BOT_TOKEN=xxx ./start.sh          (secours Discord en plus)
if ! command -v node >/dev/null 2>&1; then
  echo "node est introuvable — installe Node.js 18 ou plus (termux : pkg install nodejs)" >&2
  exit 1
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "Node.js 18+ requis (fetch global) — version trouvée : $(node -v)" >&2
  exit 1
fi
exec node "$(dirname "$0")/bridge.mjs"
