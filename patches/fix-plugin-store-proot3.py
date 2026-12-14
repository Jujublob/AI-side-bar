#!/usr/bin/env python3
"""Patch proot v3 pour mistralai_vibe_local_harness : corrige
« plugin_package_corrupt / The session's pinned plugin environment could
not be rebuilt » après le patch v2.

Cause : la correction v2 reclassifiait l'entrée mal annoncée comme
symlink par d_type, mais la chaîne elif is_dir()/is_file() repose
ENCORE sur d_type, qui ment sous proot/Android : l'entrée finissait
« unsupported », le digest reconstruit ne correspondait plus au
manifeste -> PluginPackageCorrupt.

Correctif v3 : classification de CHAQUE entrée depuis os.lstat
(st_mode), sans aucun recours à d_type ; si lstat annonce un symlink
mais que os.readlink échoue (EINVAL), on sonde avec un os.stat suiveur
pour choisir fichier/dossier. Le message PluginPackageCorrupt est
enrichi (entrées scannées vs manifeste) pour diagnostiquer tout
échec résiduel.

À appliquer APRÈS fix-plugin-store-proot.py (v1) ET
fix-plugin-store-proot2.py (v2). Idempotent.
"""

import os
import pathlib
import py_compile
import shutil
import sys

TARGETS = [
    "/usr/local/lib/python3.13/dist-packages/mistralai_vibe_local_harness/vibe/plugins/_store.py",
    "/usr/local/lib/python3.12/dist-packages/mistralai_vibe_local_harness/vibe/plugins/_store.py",
]

OLD_SCAN = '''                child_is_symlink = child.is_symlink()  # PATCH-PROOT-SCAN
                if child_is_symlink:
                    try:
                        child_is_symlink = stat.S_ISLNK(
                            os.lstat(child.path).st_mode
                        )
                    except OSError:
                        child_is_symlink = False
                    if child_is_symlink:
                        try:
                            target = os.readlink(child.path)
                        except OSError:
                            child_is_symlink = False
                if child_is_symlink:
                    st = child.stat(follow_symlinks=False)
                    stat_entries.append((
                        path,
                        "symlink",
                        st.st_dev,
                        st.st_ino,
                        st.st_mtime_ns,
                        st.st_ctime_ns,
                        target,
                    ))
                    raw_items.append((path, "symlink", child_path, target))
                elif child.is_dir(follow_symlinks=False):
                    pending.append((child_path, path))
                    continue
                elif child.is_file(follow_symlinks=False):
                    st = child.stat(follow_symlinks=False)
                    total_bytes += st.st_size
                    stat_entries.append((
                        path,
                        "file",
                        st.st_dev,
                        st.st_ino,
                        st.st_mtime_ns,
                        st.st_ctime_ns,
                        st.st_size,
                    ))
                    raw_items.append((path, "file", child_path, ""))
                else:
                    st = child.stat(follow_symlinks=False)
                    stat_entries.append((
                        path,
                        "unsupported",
                        st.st_dev,
                        st.st_ino,
                        st.st_mtime_ns,
                        st.st_ctime_ns,
                        0,
                    ))
                    raw_items.append((path, "unsupported", child_path, ""))
'''

NEW_SCAN = '''                child_lstat = os.lstat(child.path)  # PATCH-PROOT-SCAN2
                if stat.S_ISLNK(child_lstat.st_mode):
                    try:
                        target = os.readlink(child.path)
                    except OSError:
                        target = None
                else:
                    target = None
                if target is not None:
                    stat_entries.append((
                        path,
                        "symlink",
                        child_lstat.st_dev,
                        child_lstat.st_ino,
                        child_lstat.st_mtime_ns,
                        child_lstat.st_ctime_ns,
                        target,
                    ))
                    raw_items.append((path, "symlink", child_path, target))
                else:
                    if stat.S_ISLNK(child_lstat.st_mode):
                        try:
                            child_fstat = os.stat(child.path)
                        except OSError:
                            child_fstat = None
                        if child_fstat is not None and (
                            stat.S_ISREG(child_fstat.st_mode)
                            or stat.S_ISDIR(child_fstat.st_mode)
                        ):
                            child_lstat = child_fstat
                    if stat.S_ISDIR(child_lstat.st_mode):
                        pending.append((child_path, path))
                        continue
                    if stat.S_ISREG(child_lstat.st_mode):
                        total_bytes += child_lstat.st_size
                        stat_entries.append((
                            path,
                            "file",
                            child_lstat.st_dev,
                            child_lstat.st_ino,
                            child_lstat.st_mtime_ns,
                            child_lstat.st_ctime_ns,
                            child_lstat.st_size,
                        ))
                        raw_items.append((path, "file", child_path, ""))
                    else:
                        stat_entries.append((
                            path,
                            "unsupported",
                            child_lstat.st_dev,
                            child_lstat.st_ino,
                            child_lstat.st_mtime_ns,
                            child_lstat.st_ctime_ns,
                            0,
                        ))
                        raw_items.append((path, "unsupported", child_path, ""))
'''

OLD_RAISE = '''                raise PluginPackageCorrupt(
                    content_digest, f"the rebuilt tree digests to {rebuilt}"
                )
'''

NEW_RAISE = '''                scanned_kinds = [  # PATCH-PROOT-SCAN2
                    (entry.path, entry.kind, entry.payload[:12])
                    for entry in _scan_tree(staging)
                ]
                manifest_kinds = [
                    (entry.path, entry.kind, entry.sha256[:12])
                    for entry in manifest.entries
                ]
                raise PluginPackageCorrupt(
                    content_digest,
                    f"the rebuilt tree digests to {rebuilt}; "
                    f"scanned={scanned_kinds}; manifest={manifest_kinds}",
                )
'''


def main() -> int:
    candidates = list(TARGETS)
    override = os.environ.get("STORE_PATH")
    if override:
        candidates.insert(0, override)
    target = next((pathlib.Path(t) for t in candidates if pathlib.Path(t).is_file()), None)
    if target is None:
        print("KO: _store.py introuvable")
        return 1
    src = target.read_text()
    if "PATCH-PROOT-SCAN2" in src:
        print("OK: deja patche (v3)")
        return 0
    if "PATCH-PROOT-SCAN" not in src:
        print("KO: le patch v2 (fix-plugin-store-proot2.py) doit être appliqué d'abord")
        return 1
    for name, old in [("_scan_tree_metadata", OLD_SCAN), ("raise corrupt", OLD_RAISE)]:
        if old not in src:
            print(f"KO: bloc {name} introuvable (version de vibe non supportée)")
            return 1
    backup = target.with_name(target.name + ".bak-pre-proot3")
    if not backup.is_file():
        shutil.copy2(target, backup)
    src = src.replace(OLD_SCAN, NEW_SCAN, 1).replace(OLD_RAISE, NEW_RAISE, 1)
    target.write_text(src)
    try:
        py_compile.compile(str(target), doraise=True)
    except Exception as exc:
        shutil.copy2(backup, target)
        print(f"KO: le fichier patché ne compile pas: {exc}")
        return 1
    print(f"OK: patché v3 ({target}) — sauvegarde: {backup}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
