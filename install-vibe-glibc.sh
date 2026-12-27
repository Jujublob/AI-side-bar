#!/data/data/com.termux/files/usr/bin/bash
# Installation Vibe CLI (Mistral) SANS proot — plan B Termux Google Play.
# Proot y est cassé (issue termux/proot#338 : « execve: Permission denied »
# sous ptrace, même sur des binaires natifs) ; à la place on utilise le
# Python glibc du repo officiel termux-glibc (gpkg) via glibc-runner :
# les wheels manylinux aarch64 de mistral-vibe et de ses dépendances
# s'installent sans aucune compilation.
# À lancer depuis l'intérieur du repo cloné :  sh install-vibe-glibc.sh
# Idempotent.  VIBE_VENV non utilisé ici (installation dans $PREFIX/glibc).
set -e
if [ -z "${BASH_VERSION:-}" ]; then
  echo "* relancé sous bash (sh = dash sur Termux : tableaux non supportés)"
  exec bash "$0" "$@"
fi
cd "$(dirname "$0")"
REPO="$(pwd)"
PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
PYGLIBC="$PREFIX/glibc/bin/python3"

echo "== 1/4 — glibc-runner (repo termux-glibc, déjà configuré dans tes sources)"
pkg install -y glibc-repo glibc-runner patchelf

echo "== 2/4 — python glibc (gpkg)"
if [ ! -x "$PYGLIBC" ]; then
  pkg install -y python3-glibc 2>/dev/null || pkg install -y python-glibc || {
    echo "(!) python glibc introuvable sous les noms python3-glibc / python-glibc."
    echo "    Montre-moi la sortie de :  apt-cache search glibc | grep -i python"
    exit 1
  }
fi
[ -x "$PYGLIBC" ] || { echo "(!) $PYGLIBC absent après installation."; exit 1; }
GLIBC_PYVER="$("$PREFIX/bin/grun" "$PYGLIBC" -c 'import sys;print("%d.%d"%sys.version_info[:2])')"
echo "* python glibc $GLIBC_PYVER : OK"

echo "== 3/4 — mistral-vibe (wheels manylinux aarch64 officiels)"
"$PREFIX/bin/grun" "$PYGLIBC" -m pip install --upgrade pip
"$PREFIX/bin/grun" "$PYGLIBC" -m pip install mistral-vibe
[ -x "$PREFIX/glibc/bin/vibe" ] || { echo "(!) $PREFIX/glibc/bin/vibe absent après pip."; exit 1; }

echo "== 4/4 — wrapper vibe dans \$PREFIX/bin"
cat > "$PREFIX/bin/vibe" <<WRAPPER
#!/data/data/com.termux/files/usr/bin/bash
# vibe — Vibe CLI (Mistral) via python glibc + glibc-runner (sans proot).
REPO="$REPO"
if ! curl -s http://127.0.0.1:8789/health > /dev/null; then
  echo "* démarrage du pont..."
  nohup node "\$REPO/aisidebar.mjs" > "\$HOME/.aisidebar.log" 2>&1 &
  sleep 3
fi
exec "$PREFIX/bin/grun" "$PREFIX/glibc/bin/vibe" "\$@"
WRAPPER
chmod +x "$PREFIX/bin/vibe"

"$PREFIX/bin/vibe" --version

echo
echo "Terminé. Utilisation :  ai mistral   (ou : aivibe, vibe)."
echo "Proot conservé pour le jour où le bug termux/proot#338 sera corrigé ;"
echo "pour l'instant ce chemin glibc le remplace."
