#!/data/data/com.termux/files/usr/bin/bash
# vibe-proot — Vibe CLI (Mistral) installé dans le Debian proot, lancé depuis
# Termux. Symlinké vers $PREFIX/bin/vibe par install-vibe-proot.sh.
# Tout-en-un : démarre le pont AISidebar s'il est éteint, puis entre dans le
# proot. --termux-home : le $HOME du proot est celui de Termux → la config
# ~/.vibe/config.toml créée par aivibe.sh est partagée ; le réseau proot étant
# celui du téléphone, le pont (127.0.0.1:8789) est joignable tel quel.
REPO="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"

if ! curl -s http://127.0.0.1:8789/health > /dev/null; then
  echo "* démarrage du pont..."
  nohup node "$REPO/aisidebar.mjs" > "$HOME/.aisidebar.log" 2>&1 &
  sleep 3
fi

VENV_DIR="${VIBE_VENV:-/opt/vibe-venv}"
# LD_PRELOAD (termux-exec, glibc-runner) perturbe les execve des binaires
# INVITES du proot (execve Permission denied) : on ne le retire que pour la
# chaîne proot, jamais globalement (règle install-termux.sh/PR #49).
LD_PRELOAD= exec proot-distro login debian --termux-home --shared-tmp -- \
  "$VENV_DIR/bin/vibe" "$@"
