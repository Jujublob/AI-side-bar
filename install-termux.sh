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

echo "== 3/4 — node + Claude Code + wrapper aiclaude dans le proot"
proot-distro login debian -- bash -c 'set -e
apt update
apt install -y curl nodejs npm
npm install -g @anthropic-ai/claude-code
install -m 755 /data/data/com.termux/files/home/projets/InfinityAI/aiclaude.sh /usr/local/bin/aiclaude
aiclaude --version'

echo "== 4/4 — raccourcis ai et ai-web (installés dans le PATH Termux)"
install -m 755 ai "$PREFIX/bin/ai"
install -m 755 ai-web "$PREFIX/bin/ai-web"

echo
echo "Terminé. Tape :  ai"
