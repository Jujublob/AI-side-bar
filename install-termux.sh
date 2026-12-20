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

echo "== 2/7 — paquets de base (déjà installés = rien à télécharger)"
# Pas de mise à jour globale par défaut : ça peut télécharger 100+ Mo pour rien.
# Mise à jour complète à la demande : AI_UPGRADE=1 sh install-termux.sh
if [ "${AI_UPGRADE:-0}" = "1" ]; then
  pkg upgrade -y -o Dpkg::Options::=--force-confnew || \
    warn "mise à jour complète ratée — si node râle sur une lib (.so), relance le script"
fi
pkg_install nodejs git curl ripgrep jq tar gzip openssl-tool tmux ttyd python uv || \
  warn "des paquets de base ont échoué — le script continue."

echo "== 3/7 — Codex CLI (paquet Termux officiel, compilé pour Android)"
if pkg_install codex; then
  codex --version || warn "codex installé mais ne démarre pas"
else
  warn "pas de paquet codex sur ce miroir — installe-le plus tard : pkg install codex"
fi

echo "== 4/7 — OpenCode (agent open source, build Termux natif bionic)"
if ! command -v opencode1 >/dev/null 2>&1; then
  echo "* installation v1 (fiable sur Termux) — .deb direct depuis les releases GitHub"
  tag="$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/Hope2333/opencode-termux/releases/latest | sed 's|.*/tag/||')"
  url="$(curl -fsSL "https://github.com/Hope2333/opencode-termux/releases/expanded_assets/$tag" | grep -oE 'href="[^"]*opencode1_[0-9][^"]*_aarch64\.deb"' | head -n 1 | sed 's/href="//;s/"$//')"
  [ -n "$url" ] && url="https://github.com$url"
  if [ -n "$url" ] && curl -fsSL -o "$PREFIX/tmp/opencode1.deb" "$url"; then
    apt install -y -o Dpkg::Options::=--force-confnew "$PREFIX/tmp/opencode1.deb" \
      || dpkg -i --force-confnew "$PREFIX/tmp/opencode1.deb" \
      || warn "installation du .deb opencode1 ratée"
    rm -f "$PREFIX/tmp/opencode1.deb"
    pkg_install ripgrep || true
  else
    warn "téléchargement d'OpenCode v1 raté — vois https://github.com/Hope2333/opencode-termux/releases"
  fi
fi
opencode1 --version || opencode --version || warn "opencode installé mais ne démarre pas"

echo "== 4bis — Vibe Code (Mistral) : désactivé (AI_ENABLE_VIBE=1 pour réactiver)"
if [ "${AI_ENABLE_VIBE:-0}" = "1" ]; then
  echo "* réactivation demandée — wheels Termux précompilées (zéro compilation)"
# Le Python de Termux est bionic : les wheels PyPI (liées glibc) ne s'y
# chargent pas. Le dossier wheels/ du repo (rempli par la CI GitHub
# Actions, image Termux aarch64 officielle) contient des wheels compilées
# POUR Termux : installées depuis là, rien ne compile, aucun binaire
# glibc n'est nécessaire — marche sur tout Termux (targetSdk 28 ou +).
VENV="$AI_HOME/vibe-venv"
export UV_LINK_MODE=copy
MV_WHEEL="$(ls "$REPO"/wheels/mistral_vibe-*.whl 2>/dev/null | head -n 1)"
if [ -n "$MV_WHEEL" ]; then
  MV_VER="$(basename "$MV_WHEEL" | sed 's/^mistral_vibe-\([^-]*\)-.*/\1/')"
  echo "* wheels trouvées (mistral-vibe $MV_VER) — installation locale, zéro compilation"
  rm -rf "$VENV"
  if uv venv "$VENV" \
     && uv pip install --python "$VENV/bin/python" --no-build \
          --find-links "$REPO/wheels" "mistral-vibe==$MV_VER"; then
    { echo "#!$PREFIX/bin/bash"
      echo "# généré par install-termux.sh — vibe (wheels Termux précompilées)"
      echo "exec \"$VENV/bin/vibe\" \"\$@\""
    } > "$PREFIX/bin/vibe"
    chmod 755 "$PREFIX/bin/vibe"
    "$VENV/bin/vibe" --version || warn "vibe installé mais ne démarre pas"
  else
    warn "installation depuis wheels/ ratée — git pull puis relance le script"
  fi
else
  # Repli : Python Linux glibc précompilé (python-build-standalone) via
  # glibc-runner — ne fonctionne pas sur les Termux targetSdk >= 29.
  GLIBC_OK=0
  if pkg_install glibc-repo && pkg update -y && pkg_install glibc-runner patchelf && [ -x "$GLIBC_LD" ]; then
    GLIBC_OK=1
  fi
  if [ "$GLIBC_OK" != 1 ]; then
    warn "ni wheels/ ni glibc-runner — vibe sera sauté (relance le script)"
  else
  PYDIR="$AI_HOME/py-glibc"
  PYBIN="$PYDIR/python/bin/python3"
  mkdir -p "$PREFIX/glibc/etc"
  [ -s "$PREFIX/glibc/etc/resolv.conf" ] || printf 'nameserver 1.1.1.1\nnameserver 8.8.8.8\n' > "$PREFIX/glibc/etc/resolv.conf"
  rm -rf "$AI_HOME/uv-fixed" "$AI_HOME/wheels"
  # NB : ne PAS faire `unset LD_PRELOAD` ici. Le hook termux-exec reste
  # chargé dans ce shell même après unset, et les processus enfants lancés
  # sans le hook perdent la réécriture d'exec d'Android (exec direct
  # bloqué sur les Termux targetSdk >= 29 → « Permission denied » en cascade).
  # Pour les binaires non natifs (ELF glibc), termux-exec retire lui-même
  # les variables LD_* de l'environnement enfant : rien à faire manuellement.
  if [ ! -x "$PYBIN" ]; then
    echo "* téléchargement Python 3.14 glibc précompilé (~60 Mo, une fois)"
    tag="$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/astral-sh/python-build-standalone/releases/latest | sed 's|.*/tag/||')"
    asset="$(curl -fsSL "https://github.com/astral-sh/python-build-standalone/releases/expanded_assets/$tag" | grep -oE 'href="[^"]*cpython-3\.14\.[0-9]+[^"]*aarch64-unknown-linux-gnu-install_only\.tar\.gz"' | head -1 | sed 's/href="//;s/"$//')"
    if [ -n "$asset" ] && curl -fsSL -o "$PREFIX/tmp/pyglibc.tar.gz" "https://github.com$asset"; then
      rm -rf "$PYDIR"; mkdir -p "$PYDIR"
      tar xzf "$PREFIX/tmp/pyglibc.tar.gz" -C "$PYDIR"
    fi
  fi
  if [ ! -x "$PYBIN" ]; then
    warn "Python glibc pas téléchargé — vibe sera sauté (relance le script)"
  else
    # le binaire glibc passe par le loader glibc de Termux + ses libs
    patchelf --set-interpreter "$GLIBC_LD" "$PYBIN" || warn "patchelf interpreter raté"
    patchelf --set-rpath "$PREFIX/glibc/lib:$PYDIR/python/lib" "$PYBIN" || warn "patchelf rpath raté"
    echo "* test du Python glibc (l'erreur éventuelle s'affiche, elle est utile) :"
    pyrc=0
    pyout="$("$PYBIN" -c 'import sys; print("Python glibc OK :", sys.version.split()[0])' 2>&1)" || pyrc=1
    if [ "${pyrc:-0}" != 0 ]; then
      printf '%s\n' "$pyout"
      case "$pyout" in
        *"TLS segment is underaligned"*)
          warn "ton Termux cible Android SDK >= 29 : Android force l'exécution de tout"
          warn "binaire de l'app via le linker bionic (/system/bin/linker64), qui refuse"
          warn "les binaires glibc. AUCUN binaire glibc (Python comme Claude natif) ne"
          warn "peut tourner dans ce build de Termux, précompilé ou pas."
          warn "SOLUTION (2 min, données conservées) : installe la version officielle"
          warn "Termux F-Droid ou GitHub (targetSdk 28) :"
          warn "  https://f-droid.org/fr/packages/com.termux/  (ou le APK github termux-app)"
          warn "puis relance :  cd ~/projets/InfinityAI && sh install-termux.sh" ;;
        *) warn "le Python glibc ne démarre pas — relance le script avec cette erreur" ;;
      esac
    else
      printf '%s\n' "$pyout"
      rm -rf "$VENV"
      if uv venv "$VENV" --python "$PYBIN" \
         && uv pip install --python "$VENV/bin/python" mistral-vibe; then
        { echo "#!$PREFIX/bin/bash"
          echo "# généré par install-termux.sh — vibe (Python glibc précompilé, zéro compilation)"
          echo "exec \"$VENV/bin/vibe\" \"\$@\""
        } > "$PREFIX/bin/vibe"
        chmod 755 "$PREFIX/bin/vibe"
        "$VENV/bin/vibe" --version || warn "vibe installé mais ne démarre pas"
      else
        warn "installation des wheels ratée — relance le script"
      fi
    fi
  fi
  fi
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
if command -v claude >/dev/null 2>&1 && out="$(timeout 120 claude --version 2>&1)"; then
  claude_ok=deja
  echo "  claude déjà fonctionnel : $out — rien à télécharger"
elif pkg_install glibc-repo && pkg update -y && pkg_install glibc-runner patchelf && [ -x "$GLIBC_LD" ]; then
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

echo "== 6/7 — wrappers (aiclaude / aiopencode / aivibe / aicodex) dans $PREFIX/bin"
# liens symboliques vers le repo : un simple `git pull` met les wrappers à jour
ln -sfn "$REPO/aiclaude.sh" "$PREFIX/bin/aiclaude"
ln -sfn "$REPO/aiopencode.sh" "$PREFIX/bin/aiopencode"
ln -sfn "$REPO/aivibe.sh" "$PREFIX/bin/aivibe"
ln -sfn "$REPO/aicodex.sh" "$PREFIX/bin/aicodex"
ln -sfn "$REPO/cc-model-picker.js" "$PREFIX/bin/cc-model-picker.js"

echo "== 7/7 — raccourcis ai, ia et ai-web dans $PREFIX/bin"
ln -sfn "$REPO/ai" "$PREFIX/bin/ai"
ln -sfn "$REPO/ai" "$PREFIX/bin/ia"
ln -sfn "$REPO/ai-web" "$PREFIX/bin/ai-web"

echo
echo "Terminé — tout tourne en NATIF, plus besoin de proot."
echo "Ensuite :  ai   (ou : ai opencode, ai codex — alias : ia ...) — vibe : AI_ENABLE_VIBE=1"
