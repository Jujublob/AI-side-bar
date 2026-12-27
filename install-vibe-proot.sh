#!/data/data/com.termux/files/usr/bin/bash
# Installation Vibe CLI (Mistral) SEUL, via Debian proot (proot-distro).
# Complément de install-termux.sh (qui reste 100 % natif et n'est pas touché) :
# ce script ne fournit QUE vibe, dans un Debian proot — wheel manylinux aarch64
# officielle, zéro compilation, zéro Rust.
# À lancer depuis l'intérieur du repo cloné :  sh install-vibe-proot.sh
# Relancer le script = rien à refaire (idempotent, économe en data).
#   AI_VIBE_UPGRADE=1    : met à jour mistral-vibe
#   AI_VIBE_REINSTALL=1  : supprime et recrée le venv
#   VIBE_VENV=/chemin    : autre emplacement du venv (défaut /opt/vibe-venv)
set -e
cd "$(dirname "$0")"
REPO="$(pwd)"
PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
VENV_DIR="${VIBE_VENV:-/opt/vibe-venv}"
export VENV_DIR

[ -d "$PREFIX" ] || { echo "Ce script doit tourner dans Termux."; exit 1; }
[ "$(uname -m)" = "aarch64" ] || { echo "CPU non supporté : $(uname -m) (il faut aarch64)."; exit 1; }

warn() { echo "(!) $*"; }

echo "== 1/5 — proot-distro (paquet Termux)"
if ! command -v proot-distro >/dev/null 2>&1; then
  pkg install -y -o Dpkg::Options::=--force-confnew proot-distro
else
  echo "* déjà installé"
fi

echo "== 2/5 — Debian dans proot"
out="$(proot-distro install debian 2>&1)" && echo "$out" || {
  case "$out" in
    *"already exists"*) echo "* Debian déjà installé — rien à télécharger" ;;
    *) printf '%s\n' "$out"; exit 1 ;;
  esac
}

echo "== 3/5 — Python >= 3.12 dans Debian (wheels mistral-vibe = cp312-abi3)"
if ! env -u LD_PRELOAD proot-distro login debian -- /bin/true 2>&1; then
  warn "proot ne peut pas exécuter de binaires invités sur cette build Termux."
  warn "Sur les builds targetSdk >= 29 (W^X), tout exec d'un binaire de l'app"
  warn "passe par le hook termux-exec (LD_PRELOAD), qui casse les execs invités"
  warn "de proot — et sans ce hook, proot lui-même ne s'exécute pas. Bref :"
  warn "proot est impossible ici, ce n'est pas un bug du script."
  warn "Options : 1) Termux F-Droid/GitHub (targetSdk 28) → proot marche ;"
  warn "          2) vibe natif (wheels Termux) → demande-le à ton agent."
  exit 1
fi
proot-distro login debian -- bash -ec \
  'apt-get update && apt-get install -y python3 python3-venv python3-pip'
PYVER="$(env -u LD_PRELOAD proot-distro login debian -- python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])')"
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
  env -u LD_PRELOAD proot-distro login debian -- bash -ec 'rm -rf "$VENV_DIR"'
fi
if env -u LD_PRELOAD proot-distro login debian -- test -x "$VENV_DIR/bin/vibe"; then
  if [ "${AI_VIBE_UPGRADE:-0}" = "1" ]; then
    echo "* mise à jour de mistral-vibe"
    env -u LD_PRELOAD proot-distro login debian -- bash -ec \
      '"$VENV_DIR/bin/pip" install --upgrade mistral-vibe'
  else
    echo "* déjà installé — pour mettre à jour : AI_VIBE_UPGRADE=1 sh install-vibe-proot.sh"
  fi
else
  env -u LD_PRELOAD proot-distro login debian -- bash -ec '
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
echo "config commune : ~/.vibe/config.toml (partagée avec le proot via --termux-home)."
