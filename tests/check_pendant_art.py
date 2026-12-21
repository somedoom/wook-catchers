"""Keep the approved native Chumbii projection identical in all enabled kits."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
RENDERER = "5dd3a571a6324742fb563995e693546ca902588ed04c22c67b0194a2289258aa"
BOARDS = ("1.28", "1.32", "1.43-B-SH8601", "1.43-B-CO5300", "1.43C", "1.75", "1.75C")


def check_pendant_art():
    for board in BOARDS:
        for index in range(8):
            path = ROOT / "dist/firmware-kits" / f"{board}-{index}.zip"
            with ZipFile(path) as z:
                def read(name):
                    key, = [v for v in z.namelist() if v.endswith("/" + name)]
                    return z.read(key)
                flags = read("Chumbii/Packs.h").decode().splitlines()
                for name, enabled in [("CHUMBII", index < 4), ("ORBIT", index & 1),
                                      ("OUROBOROS", index & 2)]:
                    if f"#define INCLUDE_{name} {int(bool(enabled))}" not in flags:
                        raise SystemExit(f"Unexpected {name} setting in {path.name}")
                if index < 4 and sha256(read("Chumbii/Ocean.h")).hexdigest() != RENDERER:
                    raise SystemExit(f"Locked pendant renderer changed in {path.name}")
                app = read("release/Chumbii-S3.bin")
                if sha256(app).hexdigest() != read("release/SHA256SUMS").decode().split()[0]:
                    raise SystemExit(f"Firmware checksum failed in {path.name}")
    print("PASS 28 locked pendant renderers, 56 configurations and checksums", flush=True)


if __name__ == "__main__":
    check_pendant_art()
