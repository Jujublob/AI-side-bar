#!/usr/bin/env python3
"""Patch proot pour mistralai_vibe_local_harness : rend le checkout des
plugins tolérant aux errno exotiques (EINVAL...) de proot/Android sur
chmod/fsync, et retente en copie pure si un lien dur échoue.

Idempotent : ne réapplique jamais deux fois.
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

OLD_LINK = '''def _link_or_copy(source: Path, target: Path, mode: int) -> None:
    try:
        os.link(source, target)
        return
    except OSError:
        # No hard links here, or two volumes. The rebuild is verified either
        # way, so the fallback costs disk and nothing else.
        _copy_file(source, target)
        os.chmod(target, mode)
'''

NEW_LINK = '''def _link_or_copy(source: Path, target: Path, mode: int) -> None:  # PATCH-PROOT
    try:
        os.link(source, target)
        return
    except OSError:
        pass
    try:
        target.unlink()
    except OSError:
        pass
    _copy_file(source, target)
    try:
        os.chmod(target, mode)
    except OSError:
        pass
'''

OLD_FSYNC_FILE = '''def _fsync_file(path: Path) -> None:
    with path.open("r+b") as file:
        os.fsync(file.fileno())
'''

NEW_FSYNC_FILE = '''def _fsync_file(path: Path) -> None:  # PATCH-PROOT
    try:
        with path.open("r+b") as file:
            os.fsync(file.fileno())
    except OSError:
        pass
'''

OLD_FSYNC_DIR = '''def _fsync_directory(path: Path) -> None:
    if os.name == "nt":
        # Windows directory handles do not support the POSIX fsync protocol.
        return
    descriptor = os.open(path, os.O_RDONLY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)
'''

NEW_FSYNC_DIR = '''def _fsync_directory(path: Path) -> None:  # PATCH-PROOT
    if os.name == "nt":
        # Windows directory handles do not support the POSIX fsync protocol.
        return
    try:
        descriptor = os.open(path, os.O_RDONLY)
    except OSError:
        return
    try:
        os.fsync(descriptor)
    except OSError:
        pass
    finally:
        os.close(descriptor)
'''

PAIRS = [
    ("_link_or_copy", OLD_LINK, NEW_LINK),
    ("_fsync_file", OLD_FSYNC_FILE, NEW_FSYNC_FILE),
    ("_fsync_directory", OLD_FSYNC_DIR, NEW_FSYNC_DIR),
]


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
    if "PATCH-PROOT" in src:
        print("OK: deja patche")
        return 0
    backup = target.with_name(target.name + ".bak-pre-proot")
    shutil.copy2(target, backup)
    for name, old, new in PAIRS:
        if old not in src:
            print(f"KO: bloc {name} introuvable (version de vibe non supportée)")
            return 1
    for _name, old, new in PAIRS:
        src = src.replace(old, new, 1)
    target.write_text(src)
    try:
        py_compile.compile(str(target), doraise=True)
    except Exception as exc:
        shutil.copy2(backup, target)
        print(f"KO: le fichier patché ne compile pas: {exc}")
        return 1
    print(f"OK: patché ({target}) — sauvegarde: {backup}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
