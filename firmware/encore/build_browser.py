"""Reproduce the three Studio prebuilds with ziglang==0.13.0. No serial I/O."""
from pathlib import Path
import argparse
import subprocess
import sys

HERE = Path(__file__).resolve().parent
SCENES = ['nightshift', 'papersun', 'quicksilver']


def build(key, check=False):
    path = HERE.parents[1]/'dist'/f'{key}.wasm'
    compiler = [sys.executable, '-m', 'ziglang']
    if subprocess.check_output([*compiler, 'version'], text=True).strip() != '0.13.0':
        raise SystemExit("Use ziglang==0.13.0 for a reproducible browser build")
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)/path.name
        subprocess.run([*compiler, 'c++', '-target', 'wasm32-freestanding', '-mbulk-memory',
                        '-O3', '-std=c++11', '-Wall', '-Wextra', '-Werror',
                        '-ffp-contract=off', '-fno-exceptions', '-fno-rtti', '-fno-math-errno',
                        '-nostdlib', '-Wl,--no-entry', '-Wl,--strip-all',
                        '-Wl,--export=advance', '-Wl,--export=render', '-Wl,--export=__wasm_call_ctors',
                        *(['-Wl,--export=guide'] if key=='nightshift' else []),
                        f'-DENCORE_SCENE={SCENES.index(key)+1}', 'Browser.cpp', '-o', out],
                       cwd=HERE, check=True)
        if check:
            if path.read_bytes() != out.read_bytes():
                raise SystemExit(f'Rebuild {path.name}')
        else:
            path.write_bytes(out.read_bytes())
    print(path.name, path.stat().st_size)


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('scene', nargs='?', choices=SCENES)
    args.add_argument('--check', action='store_true')
    options = args.parse_args()
    for key in [options.scene] if options.scene else SCENES:
        build(key, options.check)
