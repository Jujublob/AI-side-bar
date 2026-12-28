#!/data/data/com.termux/files/usr/bin/bash
# proot-login — appel DIRECT du binaire proot (sans proot-distro login).
# Le proot-distro v5 (Python) échoue sur certaines installs Termux avec
# « cannot execute proot: Permission denied » alors que le binaire proot
# lui-même fonctionne ; cette bibliothèque réplique la recette éprouvée du
# proot-distro v4 (bash) : mêmes binds, link2symlink, fake /proc, env -i.
# Sourcing :  . "$(dirname "$0")/proot-login.sh"   →  proot_login <cmd...>

PROOT_LOGIN_KERNEL="6.2.1-PRoot-Distro"
PROOT_APK_LOADER="${PROOT_APK_LOADER:-/data/data/com.termux/files/applib/libproot-loader.so}"

proot_fix_playstore_loader() {
  # Build Play Store (targetSdk >= 29) : Android 10+ interdit l'execve des
  # fichiers étiquetés app_data_file ; or proot remplace l'exécutable invité
  # par son loader $PREFIX/libexec/proot/loader, qui vit dans l'app data →
  # « execve: Permission denied » sur TOUT lancement (alors que proot
  # --version marche, lui). L'APK Play embarque une copie exécutable du
  # loader (apk_data_file) : on symlink vers elle (idempotent, revert via
  # loader.orig-appdata). Ne fait rien sur les builds F-Droid/GitHub.
  local pfx="${PREFIX:-/data/data/com.termux/files/usr}"
  local dir="$pfx/libexec/proot"
  local loader="$dir/loader"
  local backup="$dir/loader.orig-appdata"
  [ -e "$PROOT_APK_LOADER" ] || return 0
  [ -d "$dir" ] || return 0
  if [ -L "$loader" ] && [ "$(readlink "$loader")" = "$PROOT_APK_LOADER" ]; then
    return 0
  fi
  if [ -f "$loader" ] && [ ! -e "$backup" ]; then
    mv "$loader" "$backup" 2>/dev/null || return 0
  fi
  ln -sfn "$PROOT_APK_LOADER" "$loader" 2>/dev/null || return 0
}

proot_discover_rootfs() {
  # Retrouve le rootfs installé par proot-distro (v4 : installed-rootfs/<nom>,
  # v5 : disposition inconnue) en cherchant son dpkg — quel que soit l'layout.
  local base cand
  for base in "$PREFIX/var/lib/proot-distro" "$HOME/.proot-distro"; do
    [ -d "$base" ] || continue
    cand="$(find "$base" -type f -path '*/usr/bin/dpkg' 2>/dev/null | head -n 1)"
    if [ -n "$cand" ]; then
      ROOTFS="${cand%/usr/bin/dpkg}"
      return 0
    fi
  done
  return 1
}

proot_login() {
  # proot_login <commande invité...> — HOME invité = /root = home Termux
  # (bind $HOME:/root) : la config ~/.vibe de Termux est partagée, et le
  # réseau étant celui du téléphone, le pont 127.0.0.1:8789 est joignable.
  local guest=("$@") f
  proot_fix_playstore_loader
  local opts=()
  opts+=(--link2symlink --kill-on-exit --kernel-release="$PROOT_LOGIN_KERNEL")
  opts+=(--rootfs="$ROOTFS" --root-id --cwd=/root)
  opts+=(--bind=/dev --bind=/dev/urandom:/dev/random)
  opts+=(--bind=/proc)
  opts+=(--bind=/proc/self/fd:/dev/fd)
  opts+=(--bind=/proc/self/fd/0:/dev/stdin)
  opts+=(--bind=/proc/self/fd/1:/dev/stdout)
  opts+=(--bind=/proc/self/fd/2:/dev/stderr)
  opts+=(--bind=/sys)
  for f in loadavg stat uptime version vmstat sysctl_entry_cap_last_cap; do
    [ -e "$ROOTFS/proc/.$f" ] && opts+=("--bind=$ROOTFS/proc/.$f:/proc/$f")
  done
  opts+=(--bind="$ROOTFS/tmp:/dev/shm")
  opts+=(--bind="$PREFIX")
  opts+=(--bind="$HOME:/root")
  opts+=(--bind="$PREFIX/tmp:/tmp")
  export PROOT_L2S_DIR="$ROOTFS/.l2s"
  mkdir -p "$PROOT_L2S_DIR"
  local genv=(
    HOME=/root
    LANG=C.UTF-8
    PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
    TERM="${TERM:-xterm-256color}"
    TMPDIR=/tmp
    AISIDEBAR_KEY="${AISIDEBAR_KEY-}"
    REASONING_EFFORT="${REASONING_EFFORT-}"
    VENV_DIR="${VENV_DIR-}"
  )
  # LD_PRELOAD retiré seulement ici (proot-distro officiel fait pareil, v4
  # ligne 345) : termux-exec interfère avec les execs invités de proot.
  # PROOT_NO_SECCOMP=1 : l'accélérateur seccomp de proot casse les execve
  # invités sur des kernels Android récents (« execve: Permission denied ») ;
  # on le désactive par défaut (coût : un peu de perf, gain : ça marche).
  # PROOT_LOGIN_EXEC=1 : remplace le processus appelant (usage wrapper) ;
  # sinon la fonction rend la main (usage script d'installation).
  if [ "${PROOT_LOGIN_EXEC:-0}" = "1" ]; then
    exec env -u LD_PRELOAD PROOT_NO_SECCOMP=1 proot "${opts[@]}" /usr/bin/env -i \
      "${genv[@]}" "${guest[@]}"
  fi
  env -u LD_PRELOAD PROOT_NO_SECCOMP=1 proot "${opts[@]}" /usr/bin/env -i \
    "${genv[@]}" "${guest[@]}"
}
