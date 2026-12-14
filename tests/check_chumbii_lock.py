"""Protect the approved Chumbii snapshot, including the prebuilt WebGPU renderer."""
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
LOCK = Path(__file__).with_name("chumbii-lock.json")


def fingerprints(root):
    # Studio can change independently around the tank.
    html = (root / "dist/index.html").read_text()
    css = (root / "dist/studio.css").read_text()
    parts = {
        "dist/index.html#petTank": re.findall(r'<dialog id="petTank".*?</dialog>', html, re.S),
        "dist/index.html#chumbii": re.findall(r'<script[^>]*src="chumbii.js"[^>]*></script>', html),
        "dist/studio.css#petTank": re.findall(r'[^{}]*(?:#pet[A-Z]|\.tank-|\.pet-colour)[^{}]*\{[^{}]*\}', css),
    }
    hashes = {key: sha256("\n".join(s.strip() for s in values).encode()).hexdigest()
              for key, values in parts.items()}
    files = [*(root / "dist").glob("chumbii*.js"), root / "dist/vendor/chumbii-gpu.js",
             root / "dist/current.js", root / "dist/moon-jelly.js",
             *(root / "chumbii-gpu").glob("*.js"), *(root / "chumbii-gpu").glob("package*.json"),
             *(root / "chumbii-gpu/src").rglob("*.js")]
    for path in files:
        if path.is_file():
            hashes[path.relative_to(root).as_posix()] = sha256(path.read_bytes()).hexdigest()
    return hashes


def check_chumbii_lock():
    expected = json.loads(LOCK.read_text())["sha256"]
    actual = fingerprints(ROOT)
    changed = sorted(key for key in expected.keys() | actual.keys() if expected.get(key) != actual.get(key))
    if changed:
        raise SystemExit("Chumbii is locked. Restore the approved files before releasing. "
                         "Changing the lock requires explicit user approval.\n" + "\n".join(changed))
    print("PASS Chumbii lock", flush=True)


if __name__ == "__main__":
    check_chumbii_lock()
