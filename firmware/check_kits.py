"""Check the exact downloadable kits without connecting to a pendant."""

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

from flash_guard import APP_OFFSET, PARTITION_OFFSET, load_release, validate_image
from kits.build import BOARDS, VARIANTS, check_sources

ROOT = Path(__file__).resolve().parents[1]
PROFILES = {profile: board['flash'] for profile, board in BOARDS.items()}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def check_corruption(image, flash_mb):
    cases = [
        (0, 'ESP32-S3'), (3, 'flash size'),
        (PARTITION_OFFSET + 144, 'partition table'),
        (0x9000, 'settings region'),
        (APP_OFFSET + 12, 'ESP32-S3'),
        (len(image) - 1, 'SHA-256'),
    ]
    for offset, expected in cases:
        changed = bytearray(image)
        changed[offset] ^= 1
        try:
            validate_image(changed, flash_mb)
        except ValueError as error:
            check(expected in str(error), f'Expected {expected}, got {error}')
        else:
            raise ValueError(f'Accepted image corrupted at {offset:#x}')
    for data in (image[:APP_OFFSET], image[:-16], image + b'\x00'):
        try:
            validate_image(data, flash_mb)
        except ValueError:
            continue
        raise ValueError('Accepted incomplete or extended image')


def unpack(path, title, dest):
    with ZipFile(path) as archive:
        members = set()
        for info in archive.infolist():
            parts = PurePosixPath(info.filename).parts
            check(len(parts) >= 2 and parts[0] == title and '..' not in parts and
                  '\\' not in info.filename and not info.is_dir(), 'Unexpected ZIP member')
            relative = Path(*parts[1:])
            check(relative not in members, f'Duplicate ZIP member {relative}')
            members.add(relative)
            output = dest / relative
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(archive.read(info))
            output.chmod((info.external_attr >> 16) & 0o777)
        for script in ('Install firmware.command', 'Restore Backup.command', 'build.sh'):
            check((dest / script).stat().st_mode & 0o100, f'{script} lacks execute permission')
        # Each launcher must call a file that ships beside it.
        for script in (*dest.glob('*.command'), *dest.glob('*.cmd')):
            text = script.read_text()
            for name in re.findall(r'(?:%~dp0|"\./)([^"%]+\.(?:cmd|command))"', text):
                check((dest / name).is_file(), f'{script.name} calls {name}, which is not in the kit')


def check_kit(profile, index, entry, jpeg_src, rebuild):
    variant = VARIANTS[index]
    title = f'Wook - {profile} - {variant}'
    url = f'firmware-kits/{profile}-{index}.zip'
    check(entry['url'] == url and entry['file'] == title + '.zip' and entry['name'] == variant,
          'Chooser links to the wrong package')
    path = ROOT / 'dist' / url
    check(entry['size'] == f'{path.stat().st_size / 1024:.0f} KB', 'Incorrect download size')
    flash_mb = PROFILES[profile]
    with tempfile.TemporaryDirectory(prefix='wook-kit-') as temp:
        dest = Path(temp)
        unpack(path, title, dest)
        check((dest / 'flash_guard.py').read_bytes() == Path(__file__).with_name('flash_guard.py').read_bytes(),
              'Kit ships a different flash guard')
        firmware = dest / 'release/Chumbii-S3.bin'
        image = load_release(firmware, flash_mb)
        if index == 0:
            check_corruption(image, flash_mb)
        if jpeg_src:
            subprocess.run([sys.executable, '-B', 'tests/installer_check.py'], cwd=dest, check=True)
            for test in ('navigation', 'parts'):
                binary = dest / test
                subprocess.run(['clang++', '-std=c++14', '-O1', '-fsanitize=undefined,bounds',
                                '-fno-sanitize-recover=all', f'tests/{test}.cpp', '-o', binary],
                               cwd=dest, check=True)
                subprocess.run([binary], cwd=dest, check=True)
            if index == 3:
                subprocess.run(['bash', 'tests/run.sh', jpeg_src, 'tests/studio.packet'],
                               cwd=dest, check=True, env={**os.environ, 'TMPDIR': str(dest)})
        if rebuild:
            subprocess.run(['bash', 'build.sh'], cwd=dest, check=True)
            load_release(firmware, flash_mb)
    print(f'PASS {profile} / {variant}', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', choices=PROFILES)
    parser.add_argument('--jpeg-src', type=lambda path: Path(path).resolve(),
                        help='run host tests using the installed TJpg_Decoder src directory')
    parser.add_argument('--rebuild', action='store_true', help='compile every selected sketch offline')
    args = parser.parse_args()

    chooser = (ROOT / 'dist/firmware.html').read_text()
    kits = json.loads(re.search(r'^const kits=(.*?);$', chooser, re.M | re.S)[1])
    check(set(kits) == set(PROFILES), 'Incorrect chooser board profiles')
    expected_archives = {f'{profile}-{i}.zip' for profile in PROFILES for i in range(len(VARIANTS))}
    actual_archives = {path.name for path in (ROOT / 'dist/firmware-kits').glob('*.zip')}
    check(actual_archives == expected_archives, 'Missing or unexpected firmware kits')
    try:
        check_sources()
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
    print('PASS kits match firmware/kits/source', flush=True)
    for profile in ([args.profile] if args.profile else PROFILES):
        check(len(kits[profile]) == len(VARIANTS), f'{profile} has incomplete variant coverage')
        for index, entry in enumerate(kits[profile]):
            try:
                check_kit(profile, index, entry, args.jpeg_src, args.rebuild)
            except (OSError, ValueError, subprocess.CalledProcessError) as error:
                raise SystemExit(f'{profile} variant {index}: {error}') from error


if __name__ == '__main__':
    main()
