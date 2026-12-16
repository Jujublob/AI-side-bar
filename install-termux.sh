#!/data/data/com.termux/files/usr/bin/sh
# Installation complète depuis zéro : pont + Debian proot + Claude Code + raccourci ai.
# À lancer depuis l'intérieur du repo cloné :  sh install-termux.sh
set -e
cd "$(dirname "$0")"

echo "== 1/4 — paquets Termux (node, git, proot-distro)"
pkg update -y
pkg install -y nodejs git proot-distro curl

echo "== 2/4 — Debian proot"
proot-distro install debian || echo "(debian déjà installé)"

echo "== 3/4 — node + Claude Code + Codex + wrappers dans le proot"
proot-distro login debian -- bash -c 'set -e
apt update
apt install -y curl nodejs npm
npm install -g @anthropic-ai/claude-code
npm install -g @openai/codex || echo "(codex pas installe — relance plus tard : npm install -g @openai/codex)"
R=/data/data/com.termux/files/home/projets/InfinityAI
install -m 755 $R/aiclaude.sh /usr/local/bin/aiclaude
install -m 755 $R/aivibe.sh /usr/local/bin/aivibe
install -m 755 $R/aicodex.sh /usr/local/bin/aicodex
install -m 755 $R/cc-model-picker.js /usr/local/bin/cc-model-picker.js
aiclaude --version'

echo "== 4/4 — raccourcis ai, ia et ai-web (installés dans le PATH Termux)"
install -m 755 ai "$PREFIX/bin/ai"
install -m 755 ai "$PREFIX/bin/ia"
install -m 755 ai-web "$PREFIX/bin/ai-web"

echo
echo "Terminé. Tape :  ai   (ou : ai mistral, ai codex — alias : ia ...)"
