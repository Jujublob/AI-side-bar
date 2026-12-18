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
warn() { echo "(!) $*"; }

echo "== 1/7 — dépôts Termux à jour"
pkg update -y || true
if ! pkg show codex > /dev/null 2>&1 || ! pkg show glibc-repo > /dev/null 2>&1; then
  warn "miroir incomplet (codex/glibc-repo absents — ex. termux.net) : bascule vers l'officiel"
  echo "* packages.termux.dev (l'ancien est sauvegardé)"
  mkdir -p "$PREFIX/etc/apt" "$PREFIX/etc/apt/sources.list.d"
  [ -f "$PREFIX/etc/apt/sources.list" ] && \
    cp "$PREFIX/etc/apt/sources.list" "$PREFIX/etc/apt/sources.list.ai-backup"
  echo "deb https://packages.termux.dev/apt/termux-main stable main" \
    > "$PREFIX/etc/apt/sources.list"
  for f in "$PREFIX"/etc/apt/sources.list.d/*.sources; do
    [ -f "$f" ] || continue
    grep -q "termux.net\|désactivé par install-termux" "$f" && mv "$f" "$f.ai-backup"
  done
  for f in "$PREFIX"/etc/apt/sources.list.d/*.list; do
    [ -f "$f" ] || continue
    grep -q "termux.net" "$f" && sed -i.ai-backup '/termux\.net/ s/^/# désactivé par install-termux : /' "$f"
  done
  pkg update -y || true
fi
apt_get_log="$PREFIX/tmp/apt-update.log"
apt-get update -y > "$apt_get_log" 2>&1 || true
if grep -qE "NO_PUBKEY|not signed|signature verification failed" "$apt_get_log"; then
  echo "* clé GPG du dépôt inconnue : installation du trousseau officiel (amorce la pompe)"
  kdeb="$(curl -fsSL "https://packages.termux.dev/apt/termux-main/pool/main/t/termux-keyring/" \
    | grep -o 'termux-keyring_[^"]*_all\.deb' | sort -V | tail -1)"
  if [ -n "$kdeb" ] && curl -fsSL -o "$PREFIX/tmp/keyring.deb" \
      "https://packages.termux.dev/apt/termux-main/pool/main/t/termux-keyring/$kdeb"; then
    dpkg -i "$PREFIX/tmp/keyring.deb"
    apt-get update -y || true
    grep -qE "NO_PUBKEY|not signed" "$apt_get_log" && warn "vérifie la sortie ci-dessus"
  else
    warn "trousseau pas récupérable — relance le script, ou lance : termux-change-repo"
  fi
fi
pkg show codex > /dev/null 2>&1 && pkg show glibc-repo > /dev/null 2>&1 \
  || warn "le dépôt officiel reste inaccessible : codex et Claude natif seront sautés"

echo "== 2/7 — mise à jour complète + paquets de base"
pkg upgrade -y -o Dpkg::Options::=--force-confnew || \
  warn "mise à jour complète ratée — si node râle sur une lib (.so), relance le script"
pkg_install nodejs git curl ripgrep jq tar gzip openssl-tool tmux ttyd python uv || \
  warn "des paquets de base ont échoué — le script continue."

echo "== 3/7 — Codex CLI (paquet Termux officiel, compilé pour Android)"
if pkg_install codex; then
  codex --version || warn "codex installé mais ne démarre pas"
else
  warn "pas de paquet codex sur ce miroir — installe-le plus tard : pkg install codex"
fi

echo "== 4/7 — Vibe Code (Mistral) : wheels précompilées (pas de compilation)"
UVPATCH="$AI_HOME/uv-fixed/data/data/com.termux/files/usr/bin/uv"
if [ ! -x "$UVPATCH" ]; then
  echo "* uv précompilé patché Android (uv-termux-fix) : accepte les wheels précompilées"
  if curl -fsSL -o "$PREFIX/tmp/uvfix.deb" \
      "https://github.com/S0methingSomething/uv-termux-fix/releases/download/0.13.6/uv_0.13.6_aarch64.deb"; then
    mkdir -p "$AI_HOME/uv-fixed"
    dpkg -x "$PREFIX/tmp/uvfix.deb" "$AI_HOME/uv-fixed"
  else
    warn "téléchargement du uv patché raté — repli sur la compilation"
  fi
fi
export UV_TOOL_BIN_DIR="$PREFIX/bin"
VENV="$AI_HOME/vibe-venv"
if [ -x "$UVPATCH" ]; then
  # mistralai-vibe-harness a une wheel précompilée (manylinux aarch64) mais le
  # uv patché bute sur maturin (binaire e_type 2) et ignore ce qui est déjà
  # installé dans le venv : on lui passe la wheel via --find-links, il
  # l'installe telle quelle (pas de build), et on la dézippe aussi dans le
  # venv pour les uv qui respectent l'existant.
  hwhl="$(curl -fsSL https://pypi.org/pypi/mistralai-vibe-harness/json | jq -r '[.urls[] | select(.filename | endswith("manylinux_2_28_aarch64.whl"))][0].url // empty')"
  if [ -n "$hwhl" ]; then
    echo "* wheel précompilée de mistralai-vibe-harness (le seul paquet qui bloquait)"
    rm -rf "$VENV"
    wdir="$AI_HOME/wheels"; mkdir -p "$wdir"
    hwfile="$wdir/$(basename "$hwhl")"
    if "$UVPATCH" venv "$VENV" --python "$PREFIX/bin/python3" \
       && curl -fsSL -o "$hwfile" "$hwhl" \
       && sp="$("$VENV/bin/python" -c 'import sysconfig; print(sysconfig.get_paths()["purelib"])')" \
       && "$PREFIX/bin/python3" -m zipfile -e "$hwfile" "$sp" \
       && { VIRTUAL_ENV="$VENV" PATH="$VENV/bin:$PATH" "$UVPATCH" pip install --find-links "$wdir" mistral-vibe \
            || VIRTUAL_ENV="$VENV" PATH="$VENV/bin:$PATH" "$UVPATCH" pip install mistral-vibe; }; then
      ln -sf "$VENV/bin/vibe" "$PREFIX/bin/vibe"
      "$VENV/bin/vibe" --version 2>/dev/null || true
    else
      warn "installation précompilée ratée — repli sur la compilation (10-20 min)"
    fi
  else
    warn "pas de wheel précompilée pour vibe-harness — repli sur la compilation"
  fi
else
  warn "uv patché absent — repli sur la compilation"
fi
if ! command -v vibe > /dev/null 2>&1 && [ ! -x "$VENV/bin/vibe" ]; then
  echo "* installation de rust pour compiler les dépendances de vibe (pydantic-core)"
  pkg_install rust binutils || warn "rust pas installable — le build de vibe va probablement échouer"
  echo "* build de vibe (10-20 min de compilation la première fois, c'est normal)"
  echo "* parallélisme limité : Android tue les processes gourmands (signal 9)"
  export UV_CONCURRENT_BUILDS=2
  export UV_CONCURRENT_DOWNLOADS=4
  export CARGO_BUILD_JOBS=2
  export MAKEFLAGS="-j2"
  if command -v uv > /dev/null 2>&1; then
    uv tool install --force --python "$PREFIX/bin/python3" mistral-vibe || \
      warn "vibe pas installé — relance le script, ou : uv tool install --python $PREFIX/bin/python3 mistral-vibe"
  else
    warn "uv absent : vibe sera sauté (relance le script après : pkg install uv)"
  fi
fi
vibe --version 2>/dev/null || true

echo "== 5/7 — Claude Code (binaire natif glibc, repli npm)"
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
write_claude_wrapper() { # $1 = patched|ldso, $2 = binaire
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
    echo 'if [ -n "${LD_PRELOAD:-}" ]; then export AI_LD_PRELOAD="$LD_PRELOAD"; fi'
    echo 'unset LD_PRELOAD'
    echo 'if [ -n "${BASH_ENV:-}" ] && [ "$BASH_ENV" != "'"$AI_HOME"'/bash_env.sh" ]; then export AI_ORIG_BASH_ENV="$BASH_ENV"; fi'
    echo "export BASH_ENV=\"$AI_HOME/bash_env.sh\""
    echo "export BUN_OPTIONS=\"\${BUN_OPTIONS:+\$BUN_OPTIONS }--preload=$AI_HOME/setdns.js\""
    echo "export PATH=\"\$PATH:$PREFIX/glibc/bin\""
    if [ "$mode" = ldso ]; then
      echo "exec \"$GLIBC_LD\" \"$target\" \"\$@\""
    else
      echo "exec \"$target\" \"\$@\""
    fi
  } > "$PREFIX/bin/claude"
  chmod 755 "$PREFIX/bin/claude"
}
claude_ok=""
if pkg_install glibc-repo && pkg update -y && pkg_install glibc-runner patchelf && [ -x "$GLIBC_LD" ]; then
  setup_glibc
  write_helpers
  ver="$(curl -fsSL "https://registry.npmjs.org/-/package/@anthropic-ai%2fclaude-code/dist-tags" | jq -r '.stable // .latest' 2>/dev/null || true)"
  if [ -n "$ver" ] && [ "$ver" != "null" ]; then
    dest="$AI_HOME/claude/$ver"
    if [ ! -x "$dest/claude" ] || [ ! -f "$dest/.verified" ]; then
      echo "* téléchargement Claude Code natif $ver (~175 Mo, faut le wifi)"
      if meta="$(curl -fsSL "https://registry.npmjs.org/@anthropic-ai%2fclaude-code-linux-arm64/$ver")"; then
        tarball="$(printf '%s' "$meta" | jq -r '.dist.tarball')"
        integrity="$(printf '%s' "$meta" | jq -r '.dist.integrity')"
        work="$(mktemp -d "${TMPDIR:-$PREFIX/tmp}/claude.XXXXXX")"
        if curl -fL --retry 3 -o "$work/pkg.tgz" "$tarball" \
           && [ "${integrity#sha512-}" = "$(openssl dgst -sha512 -binary "$work/pkg.tgz" | openssl base64 -A)" ] \
           && tar -xzf "$work/pkg.tgz" -C "$work" package/claude; then
          mkdir -p "$dest"
          mv "$work/package/claude" "$dest/claude.orig"
          chmod 755 "$dest/claude.orig"
          cp "$dest/claude.orig" "$dest/claude"
          patchelf --set-interpreter "$GLIBC_LD" "$dest/claude"
          rm -rf "$work"
        else
          rm -rf "$work"
          warn "téléchargement ou vérification ratés"
          dest=""
        fi
      else
        warn "binaire linux-arm64 pas publié pour $ver"
        dest=""
      fi
    fi
    if [ -n "$dest" ] && [ -x "$dest/claude" ]; then
      write_claude_wrapper patched "$dest/claude"
      if out="$(timeout 120 "$PREFIX/bin/claude" --version 2>&1)"; then
        echo "  claude --version -> $out"; claude_ok=patched
        touch "$dest/.verified"
      else
        echo "* binaire patché HS, essai via ld.so direct"
        write_claude_wrapper ldso "$dest/claude.orig"
        if out="$(timeout 120 "$PREFIX/bin/claude" --version 2>&1)"; then
          echo "  claude --version -> $out"; claude_ok=ldso
          touch "$dest/.verified"
        fi
      fi
    fi
  else
    warn "version Claude introuvable sur npm"
  fi
else
  warn "glibc-runner indisponible sur ce miroir : repli sur le claude npm"
fi
if [ -z "$claude_ok" ]; then
  echo "* installation de Claude Code via npm (ça marche sur ton appareil)"
  rm -f "$PREFIX/bin/claude"
  npm config set allow-scripts=@anthropic-ai/claude-code --location=user 2>/dev/null || true
  if DISABLE_AUTOUPDATER=1 npm install -g --allow-scripts=@anthropic-ai/claude-code @anthropic-ai/claude-code \
     && out="$(timeout 120 claude --version 2>&1)"; then
    echo "  claude --version -> $out"; claude_ok=npm
  elif DISABLE_AUTOUPDATER=1 npm install -g --force "@anthropic-ai/claude-code@$CLAUDE_LEGACY_VERSION" \
     && out="$(timeout 120 claude --version 2>&1)"; then
    echo "  claude --version -> $out (ancienne version pure JS)"; claude_ok=legacy
  else
    warn "Claude Code pas installé — envoie-moi la sortie de : npm install -g @anthropic-ai/claude-code"
  fi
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
echo "Ensuite :  ai   (ou : ai mistral, ai codex — alias : ia ...)"
