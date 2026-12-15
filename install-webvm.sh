#!/bin/sh
# Installation dans WebVM (Debian x86 dans le navigateur) : pas de Termux, pas de proot.
# Prérequis : réseau activé (Tailscale) et repo cloné dans ~/projets/InfinityAI.
set -e
cd "$(dirname "$0")"

echo "== 1/3 — paquets de base"
apt update
apt install -y ca-certificates curl git

echo "== 2/3 — node 20 (le node des dépôts Debian est trop vieux pour Claude Code)"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

echo "== 3/3 — Claude Code, wrapper aiclaude et lanceur ai"
npm install -g @anthropic-ai/claude-code
install -m 755 aiclaude.sh /usr/local/bin/aiclaude
cat > /usr/local/bin/ai <<'EOF'
#!/bin/sh
set -e
if ! curl -s http://127.0.0.1:8789/health > /dev/null; then
  echo "* démarrage du pont..."
  cd "$HOME/projets/InfinityAI" || { echo "repo introuvable : clone-le dans ~/projets/InfinityAI"; exit 1; }
  nohup node aisidebar.mjs > "$HOME/.aisidebar.log" 2>&1 &
  sleep 3
fi
exec aiclaude "$@"
EOF
chmod +x /usr/local/bin/ai

echo
echo "Terminé. Tape :  ai"
