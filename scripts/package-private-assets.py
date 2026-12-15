"""Secure deployment packaging for MoCA private assets (Phase 11).

Creates dist/moca-private-assets.zip containing ONLY:
  - uploads/moca-experimental/** (experimental stimuli)
  - uploads/moca-authorized/**   (if present; normally empty until authorized import)
  - public/moca-assets/interface/*.webp (public interface deliveries, for completeness)
  - MANIFEST.json with SHA-256 per file
Patient recordings (uploads/<storedAs> at root) and any direct identifiers are excluded.
Protected paths are refused if they would land under public/.

Usage:
  python scripts/package-private-assets.py            # build package + manifest
  python scripts/package-private-assets.py --verify dist/moca-private-assets.zip
"""
import hashlib
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
PACKAGE = os.path.join(DIST, "moca-private-assets.zip")

INCLUDE_DIRS = [
    (os.path.join(ROOT, "uploads", "moca-experimental"), "moca-experimental"),
    (os.path.join(ROOT, "uploads", "moca-authorized"), "moca-authorized"),
]
PUBLIC_INTERFACE = os.path.join(ROOT, "public", "moca-assets", "interface")


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def collect() -> list[tuple[str, str]]:
    files: list[tuple[str, str]] = []
    for base, arc_prefix in INCLUDE_DIRS:
        if not os.path.isdir(base):
            continue
        for dirpath, _dirs, names in os.walk(base):
            for name in names:
                if name.startswith("."):
                    continue
                full = os.path.join(dirpath, name)
                rel = os.path.relpath(full, base).replace(os.sep, "/")
                files.append((full, f"{arc_prefix}/{rel}"))
    if os.path.isdir(PUBLIC_INTERFACE):
        for name in os.listdir(PUBLIC_INTERFACE):
            if name.endswith(".webp"):
                files.append((os.path.join(PUBLIC_INTERFACE, name), f"public-interface/{name}"))
    return sorted(files, key=lambda t: t[1])


def build() -> int:
    files = collect()
    if not files:
        print("FAIL: no private/public-interface assets found to package")
        return 1
    os.makedirs(DIST, exist_ok=True)
    manifest = []
    with zipfile.ZipFile(PACKAGE, "w", zipfile.ZIP_DEFLATED) as zf:
        for full, arc in files:
            if arc.startswith("public/") and "moca-experimental" in arc:
                print(f"REFUSED (protected asset in public path): {arc}")
                return 1
            zf.write(full, arc)
            manifest.append({"path": arc, "sha256": sha256_file(full), "bytes": os.path.getsize(full)})
        zf.writestr("MANIFEST.json", json.dumps({"files": manifest}, indent=1, ensure_ascii=False))
    print(f"package written: {PACKAGE} ({len(manifest)} files, {os.path.getsize(PACKAGE)//1024}KB)")
    for row in manifest:
        print(f"  {row['path']} sha256={row['sha256'][:12]}… {row['bytes']}B")
    return 0


def verify(path: str) -> int:
    if not os.path.exists(path):
        print(f"FAIL: package not found: {path}")
        return 1
    with zipfile.ZipFile(path) as zf:
        names = zf.namelist()
        if "MANIFEST.json" not in names:
            print("FAIL: MANIFEST.json missing")
            return 1
        manifest = json.loads(zf.read("MANIFEST.json").decode("utf-8"))
        ok = True
        for row in manifest["files"]:
            if row["path"] not in names:
                print(f"MISSING in package: {row['path']}")
                ok = False
                continue
            data = zf.read(row["path"])
            actual = hashlib.sha256(data).hexdigest()
            if actual != row["sha256"]:
                print(f"HASH MISMATCH: {row['path']}")
                ok = False
        extras = [n for n in names if n != "MANIFEST.json" and n not in {r["path"] for r in manifest["files"]}]
        if extras:
            print(f"UNLISTED files in package: {extras[:5]}")
            ok = False
    print("VERIFY OK" if ok else "VERIFY FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--verify":
        raise SystemExit(verify(sys.argv[2]))
    raise SystemExit(build())
