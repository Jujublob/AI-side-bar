#!/data/data/com.termux/files/usr/bin/bash
# vibe-proot — Vibe CLI (Mistral) installé dans le Debian proot, lancé depuis
# Termux. Symlinké vers $PREFIX/bin/vibe par install-vibe-proot.sh.
# --termux-home : le $HOME du proot est celui de Termux → la config
# ~/.vibe/config.toml créée par aivibe.sh est partagée, et le réseau proot
# étant celui du téléphone, le pont AISidebar (127.0.0.1:8789) est joignable
# tel quel depuis vibe.
VENV_DIR="${VIBE_VENV:-/opt/vibe-venv}"
exec proot-distro login debian --termux-home --shared-tmp -- "$VENV_DIR/bin/vibe" "$@"
