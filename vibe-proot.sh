#!/data/data/com.termux/files/usr/bin/bash
# vibe-proot — Vibe CLI (Mistral) installé dans le Debian proot, lancé depuis
# Termux. Symlinké vers $PREFIX/bin/vibe par install-vibe-proot.sh.
# Tout-en-un : démarre le pont AISidebar s'il est éteint, puis entre dans le
# proot par appel direct de proot (via proot-login.sh — proot-distro login
# est contourné, voir proot-login.sh). HOME invité = home Termux → config
# ~/.vibe/config.toml partagée ; le pont 127.0.0.1:8789 est joignable tel quel.
REPO="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"

if [ -z "${BASH_VERSION:-}" ]; then
  exec bash "$0" "$@"
fi

if ! curl -s http://127.0.0.1:8789/health > /dev/null; then
  echo "* démarrage du pont..."
  nohup node "$REPO/aisidebar.mjs" >> "$HOME/.aisidebar.log" 2>&1 &
  sleep 3
fi

. "$REPO/proot-login.sh"
proot_discover_rootfs || {
  echo "(!) rootfs Debian introuvable — relance : sh install-vibe-proot.sh" >&2
  exit 1
}

VENV_DIR="${VIBE_VENV:-/opt/vibe-venv}"
PROOT_LOGIN_EXEC=1 proot_login "$VENV_DIR/bin/vibe" "$@"
