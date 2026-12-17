#!/data/data/com.termux/files/usr/bin/bash
# Installation complète 100 % NATIF Termux (sans proot, sans Debian) :
# pont + Claude Code + Vibe + Codex + raccourcis ai/ia/ai-web.
# À lancer depuis l'intérieur du repo cloné :  sh install-termux.sh
# Relancer le script = mettre à jour.
set -e
cd "$(dirname "$0")"

PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
GLIBC_LD="$PREFIX/glibc/lib/ld-linux-aarch64.so.1"
AI_HOME="$HOME/.local/share/ai-termux"
CLAUDE_LEGACY_VERSION="2.1.112"
REPO="$(pwd)"

[ -d "$PREFIX" ] || { echo "Ce script doit tourner dans Termux."; exit 1; }
[ "$(uname -m)" = "aarch64" ] || { echo "CPU non supporté : $(uname -m) (il faut aarch64)."; exit 1; }

pkg_install() { DEBIAN_FRONTEND=noninteractive pkg install -y -o Dpkg::Options::=--force-confnew "$@"; }

echo "== 1/7 — paquets Termux de base"
pkg update -y || true
pkg_install nodejs git curl ripgrep jq tar gzip openssl-tool tmux ttyd

echo "== 2/7 — glibc-runner (pour le binaire natif de Claude Code)"
if [ ! -x "$GLIBC_LD" ]; then
  pkg_install glibc-repo || true
  pkg update -y || true
  pkg_install glibc-runner patchelf
fi
pkg_install patchelf || true

echo "== 3/7 — Codex CLI (paquet Termux officiel, compilé pour Android)"
if pkg_install codex; then
  codex --version || true
else
  echo "(!) pas de paquet codex : fais 'termux-change-repo' pour un miroir à jour puis relance."
fi

echo "== 4/7 — Vibe Code (Mistral) via uv"
if ! command -v uv >/dev/null 2>&1; then
  pkg_install uv 2>/dev/null || true
fi
if ! command -v uv >/dev/null 2>&1; then
  echo "* uv absent des dépôts : version communautaire patchée Android (uv-termux-fix)"
  pkg_install wget
  curl -fL -o "$PREFIX/tmp/uv-termux.deb" \
    "https://github.com/S0methingSomething/uv-termux-fix/releases/download/0.13.6/uv_0.13.6_aarch64.deb" \
    && pkg_install "$PREFIX/tmp/uv-termux.deb"
fi
if ! pkg_install python; then echo "(!) python requis pour vibe"; fi
export UV_TOOL_BIN_DIR="$PREFIX/bin"
uv tool install --force --python "$PREFIX/bin/python3" mistral-vibe || \
  echo "(!) vibe pas installé — relance le script, ou : uv tool install --python $PREFIX/bin/python3 mistral-vibe"

echo "== 5/7 — Claude Code natif (binaire officiel glibc + glibc-runner)"
setup_glibc() {
  mkdir -p "$PREFIX/glibc/etc"
  [ -s "$PREFIX/glibc/etc/resolv.conf" ] || printf 'nameserver 1.1.1.1\nnameserver 8.8.8.8\n' > "$PREFIX/glibc/etc/resolv.conf"
  [ -s "$PREFIX/glibc/etc/nsswitch.conf" ] || cat > "$PREFIX/glibc/etc/nsswitch.conf" <<'EOF'
passwd: files
group: files
shadow: files
hosts: files dns
networks: files
protocols: files
services: files
EOF
  [ -s "$PREFIX/glibc/etc/hosts" ] || printf '127.0.0.1 localhost\n::1 localhost ip6-localhost\n' > "$PREFIX/glibc/etc/hosts"
}
write_helpers() {
  mkdir -p "$AI_HOME"
  cat > "$AI_HOME/setdns.js" <<'EOF'
try { require("dns").setServers(["1.1.1.1", "8.8.8.8", "8.8.4.4"]); } catch (_) {}
EOF
  cat > "$AI_HOME/bash_env.sh" <<'EOF'
if [ -n "${AI_LD_PRELOAD:-}" ] && [ -z "${LD_PRELOAD:-}" ]; then
  export LD_PRELOAD="$AI_LD_PRELOAD"
fi
if [ -n "${AI_ORIG_BASH_ENV:-}" ] && [ -f "$AI_ORIG_BASH_ENV" ]; then
  . "$AI_ORIG_BASH_ENV"
fi
EOF
}
write_claude_wrapper() { # $1 = patched|ldso|legacy, $2 = binaire
  mode="$1"; target="$2"
  rm -f "$PREFIX/bin/claude"
  {
    echo "#!$PREFIX/bin/bash"
    echo "# Généré par install-termux.sh (mode: $mode). Relance le script pour mettre à jour."
    echo 'export DISABLE_AUTOUPDATER=1'
    echo 'export DISABLE_INSTALLATION_CHECKS=1'
    echo "export TMPDIR=\"\${TMPDIR:-$PREFIX/tmp}\""
    echo 'export CLAUDE_CODE_TMPDIR="$TMPDIR"'
    echo 'case "${SHELL:-}" in ""|/system/bin/sh|/bin/sh) export SHELL="'"$PREFIX"'/bin/bash" ;; esac'
    if [ "$mode" != legacy ]; then
      echo 'if [ -n "${LD_PRELOAD:-}" ]; then export AI_LD_PRELOAD="$LD_PRELOAD"; fi'
      echo 'unset LD_PRELOAD'
      echo 'if [ -n "${BASH_ENV:-}" ] && [ "$BASH_ENV" != "'"$AI_HOME"'/bash_env.sh" ]; then export AI_ORIG_BASH_ENV="$BASH_ENV"; fi'
      echo "export BASH_ENV=\"$AI_HOME/bash_env.sh\""
      echo "export BUN_OPTIONS=\"\${BUN_OPTIONS:+\$BUN_OPTIONS }--preload=$AI_HOME/setdns.js\""
      echo "export PATH=\"\$PATH:$PREFIX/glibc/bin\""
    fi
    if [ "$mode" = ldso ]; then
      echo "exec \"$GLIBC_LD\" \"$target\" \"\$@\""
    else
      echo "exec \"$target\" \"\$@\""
    fi
  } > "$PREFIX/bin/claude"
  chmod 755 "$PREFIX/bin/claude"
}
setup_glibc
write_helpers
ver="$(curl -fsSL "https://registry.npmjs.org/-/package/@anthropic-ai%2fclaude-code/dist-tags" | jq -r '.stable // .latest')"
[ -n "$ver" ] && [ "$ver" != null ] || { echo "(!) version Claude introuvable"; ver=""; }
dest=""
if [ -n "$ver" ]; then
  dest="$AI_HOME/claude/$ver"
  if [ ! -x "$dest/claude" ] || [ ! -f "$dest/.verified" ]; then
    echo "* téléchargement Claude Code natif $ver (~175 Mo, faut le wifi)"
    meta="$(curl -fsSL "https://registry.npmjs.org/@anthropic-ai%2fclaude-code-linux-arm64/$ver")"
    tarball="$(printf '%s' "$meta" | jq -r '.dist.tarball')"
    integrity="$(printf '%s' "$meta" | jq -r '.dist.integrity')"
    work="$(mktemp -d "${TMPDIR:-$PREFIX/tmp}/claude.XXXXXX")"
    curl -fL --retry 3 -o "$work/pkg.tgz" "$tarball"
    want="${integrity#sha512-}"
    have="$(openssl dgst -sha512 -binary "$work/pkg.tgz" | openssl base64 -A)"
    [ "$want" = "$have" ] || { rm -rf "$work"; echo "(!) somme de contrôle incorrecte"; exit 1; }
    tar -xzf "$work/pkg.tgz" -C "$work" package/claude
    mkdir -p "$dest"
    mv "$work/package/claude" "$dest/claude.orig"
    chmod 755 "$dest/claude.orig"
    rm -rf "$work"
    cp "$dest/claude.orig" "$dest/claude"
    patchelf --set-interpreter "$GLIBC_LD" "$dest/claude"
  fi
fi
ok_claude=""
if [ -n "$dest" ] && [ -x "$dest/claude" ]; then
  write_claude_wrapper patched "$dest/claude"
  if out="$(timeout 120 "$PREFIX/bin/claude" --version 2>&1)"; then
    echo "  claude --version -> $out"; ok_claude=patched
    touch "$dest/.verified"
  else
    echo "* binaire patché HS, essai via ld.so direct"
    write_claude_wrapper ldso "$dest/claude.orig"
    if out="$(timeout 120 "$PREFIX/bin/claude" --version 2>&1)"; then
      echo "  claude --version -> $out"; ok_claude=ldso
      touch "$dest/.verified"
    fi
  fi
fi
if [ -z "$ok_claude" ]; then
  echo "* natif impossible sur cet appareil : repli sur la dernière version pure JS ($CLAUDE_LEGACY_VERSION)"
  DISABLE_AUTOUPDATER=1 npm install -g --force "@anthropic-ai/claude-code@$CLAUDE_LEGACY_VERSION"
  cli="$PREFIX/lib/node_modules/@anthropic-ai/claude-code/cli.js"
  [ -f "$cli" ] || { echo "(!) cli.js introuvable"; exit 1; }
  write_claude_wrapper legacy "$cli"
  "$PREFIX/bin/claude" --version || { echo "(!) même le repli échoue — envoie-moi la sortie."; exit 1; }
fi
mkdir -p "$HOME/.claude"
[ -s "$HOME/.claude/settings.json" ] || echo '{}' > "$HOME/.claude/settings.json"
tmp="$(mktemp)"
jq '.env = ((.env // {}) + {"DISABLE_AUTOUPDATER":"1"})' "$HOME/.claude/settings.json" > "$tmp" 2>/dev/null \
  && mv "$tmp" "$HOME/.claude/settings.json" || rm -f "$tmp"

echo "== 6/7 — wrappers (aiclaude / aivibe / aicodex) dans $PREFIX/bin"
install -m 755 "$REPO/aiclaude.sh" "$PREFIX/bin/aiclaude"
install -m 755 "$REPO/aivibe.sh" "$PREFIX/bin/aivibe"
install -m 755 "$REPO/aicodex.sh" "$PREFIX/bin/aicodex"
install -m 755 "$REPO/cc-model-picker.js" "$PREFIX/bin/cc-model-picker.js"

echo "== 7/7 — raccourcis ai, ia et ai-web dans $PREFIX/bin"
install -m 755 "$REPO/ai" "$PREFIX/bin/ai"
install -m 755 "$REPO/ai" "$PREFIX/bin/ia"
install -m 755 "$REPO/ai-web" "$PREFIX/bin/ai-web"

echo
echo "Terminé — tout tourne en NATIF, plus besoin de proot."
echo "Tu peux même supprimer Debian proot si tu veux :  proot-distro remove debian"
echo "Ensuite :  ai   (ou : ai mistral, ai codex — alias : ia ...)"
