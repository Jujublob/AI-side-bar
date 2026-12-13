#!/bin/sh
# Démarre le bridge Claude Code <-> Discord.
# Usage : DISCORD_BOT_TOKEN=xxx ./start.sh
: "${DISCORD_BOT_TOKEN:?Variable DISCORD_BOT_TOKEN manquante — mets le token du bot}"
exec node "$(dirname "$0")/bridge.mjs"
