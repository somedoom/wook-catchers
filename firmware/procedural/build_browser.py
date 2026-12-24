"""Build the firmware simulator with the WASI SDK 25.0 C++ compiler."""
import argparse
import hashlib
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
EXPORTS = ("input", "capacity", "pixels", "source", "open", "frames", "mirror", "fluid", "tilt", "reset_touch", "touch", "render")


def source_digest():
    digest = hashlib.sha256()
    files = sorted([*HERE.glob("*.h"), HERE / "BrowserSimulator.cpp", Path(__file__).resolve()])
    for file in files:
        digest.update(file.name.encode() + b"\0")
        digest.update(file.read_bytes().replace(b"\r\n", b"\n"))
        digest.update(b"\0")
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("compiler", type=Path, help="Path to WASI SDK bin/clang++")
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "firmware-sim.wasm")
    args = parser.parse_args()
    sdk_version = args.compiler.resolve().parent.parent / "VERSION"
    if not sdk_version.is_file() or sdk_version.read_text().partition("\n")[0] != "25.0":
        parser.error("Use the WASI SDK 25.0 compiler to reproduce the checked-in module.")
    subprocess.run([
        str(args.compiler), "-mexec-model=reactor", "-std=c++11", "-O2",
        "-Wall", "-Wextra", "-Werror", "-ffp-contract=off", "-fno-exceptions", "-fno-rtti",
        "-Wl,--strip-all", "-Wl,-z,stack-size=262144",
        '-DWOOK_SOURCE_DIGEST="' + source_digest() + '"',
        *(f"-Wl,--export=wook_{name}" for name in EXPORTS),
        str(HERE / "BrowserSimulator.cpp"), "-o", str(args.output)
    ], check=True)
    args.output.chmod(0o644)


if __name__ == "__main__":
    main()
