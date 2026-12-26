"""Compile Navi for Studio with python -m pip install ziglang==0.13.0."""
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
compiler = [sys.executable, "-m", "ziglang"]
if subprocess.check_output([*compiler, "version"], text=True).strip() != "0.13.0":
    raise SystemExit("Use ziglang==0.13.0 to reproduce the standalone Navi renderer.")
subprocess.run([
    *compiler, "c++", "-target", "wasm32-freestanding", "-O3", "-std=c++11",
    "-Wall", "-Wextra", "-Werror", "-fno-exceptions", "-fno-rtti", "-fno-math-errno",
    "-ffp-contract=off", "-nostdlib", "-Wl,--no-entry", "-Wl,--strip-all",
    "-Wl,--export=render", "-Wl,--export=renderHD", "-Wl,--export=listen",
    "-Wl,--export=touch", "-Wl,--export=select_scene",
    "Browser.cpp", "-o", "../../dist/lights.wasm"
], cwd=HERE, check=True)
(HERE.parents[1] / "dist" / "lights.wasm").chmod(0o644)
