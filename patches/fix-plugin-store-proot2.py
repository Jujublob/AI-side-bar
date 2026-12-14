#!/usr/bin/env python3
"""Patch proot v2 pour mistralai_vibe_local_harness : corrige l'erreur
« [Errno 22] Invalid argument: '.../plugin.json' » levée par
_scan_tree_metadata (os.readlink) au démarrage d'une session.

Cause : sous proot/Android, os.scandir peut annoncer un fichier normal
comme lien symbolique (d_type erroné). Le code croit alors avoir un
symlink et appelle os.readlink, qui échoue avec EINVAL sur un fichier
normal. Correctif : revérifier avec os.lstat + stat.S_ISLNK, et tolérer
l'échec de readlink en reclassifiant l'entrée en fichier.

À appliquer APRÈS fix-plugin-store-proot.py (v1). Idempotent.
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

OLD_SCAN = '''                if child.is_symlink():
                    st = child.stat(follow_symlinks=False)
                    target = os.readlink(child.path)
'''

NEW_SCAN = '''                child_is_symlink = child.is_symlink()  # PATCH-PROOT-SCAN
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
'''

OLD_IMPORT = "import shutil\nimport threading\n"
NEW_IMPORT = "import shutil\nimport stat\nimport threading\n"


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
    if "PATCH-PROOT-SCAN" in src:
        print("OK: deja patche (v2)")
        return 0
    if "PATCH-PROOT" not in src:
        print("KO: le patch v1 (fix-plugin-store-proot.py) doit être appliqué d'abord")
        return 1
    if OLD_SCAN not in src:
        print("KO: bloc _scan_tree_metadata introuvable (version de vibe non supportée)")
        return 1
    backup = target.with_name(target.name + ".bak-pre-proot2")
    if not backup.is_file():
        shutil.copy2(target, backup)
    if OLD_IMPORT in src:
        src = src.replace(OLD_IMPORT, NEW_IMPORT, 1)
    src = src.replace(OLD_SCAN, NEW_SCAN, 1)
    target.write_text(src)
    try:
        py_compile.compile(str(target), doraise=True)
    except Exception as exc:
        shutil.copy2(backup, target)
        print(f"KO: le fichier patché ne compile pas: {exc}")
        return 1
    print(f"OK: patché v2 ({target}) — sauvegarde: {backup}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
