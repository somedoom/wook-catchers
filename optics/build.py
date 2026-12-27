"""Build the Studio brush raster with ziglang==0.13.0, no system SDK needed."""
import argparse
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
TARGET = HERE.parent / 'dist' / 'light-raster.wasm'


def build(check=False):
    zig = [sys.executable, '-m', 'ziglang']
    if subprocess.check_output([*zig, 'version'], text=True).strip() != '0.13.0':
        raise SystemExit('Use ziglang==0.13.0 to reproduce the brush raster.')
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / TARGET.name
        subprocess.run([*zig, 'c++', '-target', 'wasm32-freestanding', '-mbulk-memory',
                        '-O3', '-msimd128', '-mnontrapping-fptoint', '-ffast-math',
                        '-std=c++11', '-Wall', '-Wextra', '-Werror',
                        '-ffp-contract=off', '-fno-exceptions', '-fno-rtti', '-fno-math-errno',
                        '-nostdlib', '-Wl,--no-entry', '-Wl,--strip-all',
                        'Brush.cpp', '-o', out], cwd=HERE, check=True)
        if check:
            if out.read_bytes() != TARGET.read_bytes():
                raise SystemExit('Rebuild dist/light-raster.wasm')
        else:
            TARGET.write_bytes(out.read_bytes())
        print(TARGET.name, TARGET.stat().st_size, "bytes")


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    build(cli.parse_args().check)
