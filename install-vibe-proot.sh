#!/data/data/com.termux/files/usr/bin/bash
# Installation Vibe CLI (Mistral) SEUL, dans le Debian proot (proot-distro
# installe l'image, mais les logins passent par proot-login.sh — appel direct
# de proot, car « proot-distro login » échoue sur certaines installs Termux
# avec « cannot execute proot: Permission denied »).
# Wheel manylinux aarch64 officielle : zéro compilation, zéro Rust.
# À lancer depuis l'intérieur du repo cloné :  sh install-vibe-proot.sh
# Relancer le script = rien à refaire (idempotent, économe en data).
#   AI_VIBE_UPGRADE=1    : met à jour mistral-vibe
#   AI_VIBE_REINSTALL=1  : supprime et recrée le venv
#   VIBE_VENV=/chemin    : autre emplacement du venv (défaut /opt/vibe-venv)
set -e
if [ -z "${BASH_VERSION:-}" ]; then
  echo "* relancé sous bash (sh = dash sur Termux : tableaux non supportés)"
  exec bash "$0" "$@"
fi
cd "$(dirname "$0")"
REPO="$(pwd)"
PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
VENV_DIR="${VIBE_VENV:-/opt/vibe-venv}"
export VENV_DIR

[ -d "$PREFIX" ] || { echo "Ce script doit tourner dans Termux."; exit 1; }
[ "$(uname -m)" = "aarch64" ] || { echo "CPU non supporté : $(uname -m) (il faut aarch64)."; exit 1; }

. "$REPO/proot-login.sh"

warn() { echo "(!) $*"; }

echo "== 1/5 — proot-distro (paquet Termux)"
if ! command -v proot-distro >/dev/null 2>&1; then
  pkg install -y -o Dpkg::Options::=--force-confnew proot-distro
else
  echo "* déjà installé"
fi

echo "== 1bis/5 — correctif proot pour le build Play Store (targetSdk >= 29)"
if [ -e "$PROOT_APK_LOADER" ] && [ -d "$PREFIX/libexec/proot" ]; then
  if [ -L "$PREFIX/libexec/proot/loader" ] && \
     [ "$(readlink "$PREFIX/libexec/proot/loader")" = "$PROOT_APK_LOADER" ]; then
    echo "* loader proot déjà pointé vers la copie APK : OK"
  else
    proot_fix_playstore_loader
    echo "* loader proot -> copie APK (l'app data est interdite d'execve sur ce build ;"
    echo "  « pkg upgrade proot » annule ce fix, mais proot_login le réapplique tout seul)"
  fi
else
  echo "* non applicable (build F-Droid/GitHub ou proot absent) — ignoré"
fi

echo "== 2/5 — Debian dans proot"
out="$(proot-distro install debian 2>&1)" && echo "$out" || {
  case "$out" in
    *"already exists"*) echo "* Debian déjà installé — rien à télécharger" ;;
    *) printf '%s\n' "$out"; exit 1 ;;
  esac
}

proot_discover_rootfs || {
  warn "rootfs Debian introuvable sous \$PREFIX/var/lib/proot-distro ni ~/.proot-distro."
  warn "Sortie de 'proot-distro list' utile pour le diagnostic — montre-la à ton agent."
  exit 1
}
echo "* rootfs : $ROOTFS"

echo "== 2bis/5 — intégrité du rootfs (binaires invités + chargeur ELF)"
LOADER=""
for p in lib/ld-linux-aarch64.so.1 usr/lib/aarch64-linux-gnu/ld-linux-aarch64.so.1; do
  if [ -e "$ROOTFS/$p" ]; then LOADER="$ROOTFS/$p"; break; fi
done
if [ ! -e "$ROOTFS/usr/bin/env" ] || [ -z "$LOADER" ]; then
  [ ! -e "$ROOTFS/usr/bin/env" ] && warn "$ROOTFS/usr/bin/env est ABSENT."
  [ -z "$LOADER" ] && warn "chargeur ELF (ld-linux-aarch64.so.1) ABSENT du rootfs."
  warn "Rootfs incomplet (extraction interrompue ?). Répare sans retélécharger si"
  warn "l'image est en cache, sinon ~130 Mo :"
  warn "  proot-distro reset debian   (ou : remove puis install)"
  exit 1
fi
if [ ! -x "$ROOTFS/usr/bin/env" ] || [ ! -x "$LOADER" ]; then
  warn "bits d'exécution perdus — réparation (chmod u+x récursif sur bin/ et lib/)..."
  for d in usr/bin usr/sbin bin sbin usr/lib lib; do
    [ -d "$ROOTFS/$d" ] && chmod -R u+x "$ROOTFS/$d" 2>/dev/null
  done
fi
if [ -x "$ROOTFS/usr/bin/env" ] && [ -x "$LOADER" ]; then
  echo "* env + chargeur ELF exécutables : OK"
else
  warn "chmod sans effet — montre-moi la sortie de :"
  warn "  ls -la \"$ROOTFS/usr/bin/env\" \"$LOADER\""
  warn "  \"$ROOTFS/usr/bin/env\" --version"
  exit 1
fi

echo "== 3/5 — Python >= 3.12 dans Debian (wheels mistral-vibe = cp312-abi3)"
if ! proot_login /bin/bash -ec 'apt-get update && apt-get install -y python3 python3-venv python3-pip'; then
  warn "l'exécution dans le proot échoue (erreur proot ci-dessus). Montre-moi la sortie de :"
  warn "  ls -la \"$ROOTFS/usr/bin/env\" \"$LOADER\""
  warn "  \"$ROOTFS/usr/bin/env\" --version"
  warn "  proot --version ; echo LD_PRELOAD=\$LD_PRELOAD"
  exit 1
fi
PYVER="$(proot_login python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])')"
case "$PYVER" in
  3.1[2-9]|3.[2-9][0-9]|4.*) echo "* Python $PYVER : OK" ;;
  *)
    warn "Python $PYVER dans le proot : trop ancien pour les wheels mistral-vibe"
    warn "(cp312-abi3 = Python >= 3.12 ; Debian 12 bookworm = 3.11, sans wheel)."
    warn "Le Debian de proot-distro doit être trixie (13). Remède :"
    warn "  proot-distro remove debian && proot-distro install debian"
    warn "puis relance ce script."
    exit 1 ;;
esac

echo "== 4/5 — mistral-vibe dans $VENV_DIR (wheel manylinux aarch64)"
if [ "${AI_VIBE_REINSTALL:-0}" = "1" ]; then
  proot_login /bin/bash -ec 'rm -rf "$VENV_DIR"'
fi
if proot_login test -x "$VENV_DIR/bin/vibe"; then
  if [ "${AI_VIBE_UPGRADE:-0}" = "1" ]; then
    echo "* mise à jour de mistral-vibe"
    proot_login /bin/bash -ec '"$VENV_DIR/bin/pip" install --upgrade mistral-vibe'
  else
    echo "* déjà installé — pour mettre à jour : AI_VIBE_UPGRADE=1 sh install-vibe-proot.sh"
  fi
  proot_login "$VENV_DIR/bin/vibe" --version
else
  proot_login /bin/bash -ec '
    python3 -m venv "$VENV_DIR" &&
    "$VENV_DIR/bin/pip" install --upgrade pip &&
    "$VENV_DIR/bin/pip" install mistral-vibe'
fi

echo "== 5/5 — wrapper vibe dans $PREFIX/bin"
if [ -e "$PREFIX/bin/vibe" ] && [ ! -L "$PREFIX/bin/vibe" ]; then
  mv "$PREFIX/bin/vibe" "$PREFIX/bin/vibe.native"
  warn "un vibe natif existait : sauvegardé en $PREFIX/bin/vibe.native"
  warn "(revert : mv \"$PREFIX/bin/vibe.native\" \"$PREFIX/bin/vibe\")"
fi
ln -sfn "$REPO/vibe-proot.sh" "$PREFIX/bin/vibe"
bash "$PREFIX/bin/vibe" --version

echo
echo "Terminé. Utilisation :  ai mistral   (ou : aivibe, vibe)."
echo "Le dispatcher ai, le pont et le reste de ton install natif sont inchangés ;"
echo "config commune : ~/.vibe/config.toml (partagée avec le proot)."
