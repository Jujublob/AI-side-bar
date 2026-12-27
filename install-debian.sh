#!/usr/bin/env bash
# Installation du Vibe CLI (Mistral) sur Debian 13+ (Xfce, GNOME, serveur…).
# Wheel manylinux officielle : zéro compilation, zéro Rust.
# À lancer depuis l'intérieur du repo cloné :  sh install-debian.sh [--bridge]
#   --bridge : installe aussi nodejs + le raccourci aivibe (pont AISidebar,
#              modèles gratuits), comme sur Termux.
#   AI_UPGRADE=0 (défaut) : apt-get update une seule fois, pas de full-upgrade.
set -e
cd "$(dirname "$0")"
REPO="$(pwd)"
SUDO=""
[ "$(id -u)" = 0 ] || SUDO=sudo
warn() { echo "(!) $*"; }

echo "== 1/4 — Python >= 3.12 (Debian 13 trixie = 3.13 : OK d'office)"
PYVER="$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null || true)"
if [ -z "$PYVER" ]; then
  $SUDO apt-get update
  $SUDO apt-get install -y python3
  PYVER="$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])')"
fi
case "$PYVER" in
  3.1[2-9]|3.[2-9][0-9]|4.*) echo "* Python $PYVER : OK" ;;
  *)
    warn "Python $PYVER : trop ancien (mistral-vibe = wheels cp312-abi3, Python >= 3.12)."
    warn "Debian 12 bookworm (3.11) n'est pas couvert : mets à jour vers Debian 13."
    exit 1 ;;
esac

echo "== 2/4 — paquets système"
$SUDO apt-get update
$SUDO apt-get install -y python3-venv python3-pip curl

echo "== 3/4 — venv utilisateur + mistral-vibe (wheel x86_64)"
VENV="${VIBE_VENV:-$HOME/.local/opt/vibe-venv}"
mkdir -p "$(dirname "$VENV")"
[ -x "$VENV/bin/vibe" ] || python3 -m venv "$VENV"
"$VENV/bin/pip" install --upgrade pip
"$VENV/bin/pip" install --upgrade mistral-vibe

echo "== 4/4 — lien ~/.local/bin/vibe"
mkdir -p "$HOME/.local/bin"
ln -sfn "$VENV/bin/vibe" "$HOME/.local/bin/vibe"
case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) warn "~/.local/bin n'est pas dans le PATH — déconnexion/reconnexion (ou : . ~/.profile)" ;;
esac
"$HOME/.local/bin/vibe" --version

if [ "${1:-}" = "--bridge" ]; then
  echo "== bonus — pont AISidebar (modèles gratuits) + aivibe"
  $SUDO apt-get install -y nodejs
  ln -sfn "$REPO/aivibe.sh" "$HOME/.local/bin/aivibe"
  echo "* démarre le pont avant aivibe :  nohup node $REPO/aisidebar.mjs > \"$HOME/.aisidebar.log\" 2>&1 &"
fi

echo
echo "Terminé. Utilisation :  vibe   (connexion Mistral au premier lancement)."
echo "Avec le pont :  node $REPO/aisidebar.mjs &  puis  aivibe"
