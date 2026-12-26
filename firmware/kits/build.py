"""Build the 56 downloadable firmware kits from one source tree.

    build.py                      check that dist/ matches the source (default)
    build.py render 1.28-3 DIR    write one kit as an editable, buildable folder
    build.py package              update dist/ after changing the source
    build.py package --compile    also recompile the kits whose sketch changed

Nothing here connects to a pendant. See README.md for the template syntax.
"""

import argparse
import hashlib
import io
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from flash_guard import APP_OFFSET, load_release

SOURCE = HERE / 'source'
PREVIOUS = HERE / 'previous.json'
GUARD = HERE.parent / 'flash_guard.py'
DIST = HERE.parents[1] / 'dist'
IMAGE, CHECKSUM = 'release/Chumbii-S3.bin', 'release/SHA256SUMS'
KITS_JSON = re.compile(r'^const kits=(.*?);$', re.M | re.S)

# Order matches the download page. `pins` fills Panel.h; the two CST820 boards
# choose theirs with MODEL_143C.
BOARDS = {
    '1.28': dict(model='LCD-1.28', flash=16, chip='GC9A01A', touch='cst816'),
    '1.32': dict(model='AMOLED-1.32', flash=8, chip='CO5300', touch='cst820'),
    '1.43C': dict(model='AMOLED-1.43C', flash=8, chip='CO5300', touch='cst820'),
    '1.43-B-SH8601': dict(model='AMOLED-1.43-B', flash=16, chip='SH8601', touch='ft3168',
                          docs='AMOLED-1.43', pins='cs=9, clk=10, d0=11, reset=21, gap=0'),
    '1.43-B-CO5300': dict(model='AMOLED-1.43-B', flash=16, chip='CO5300', touch='ft3168',
                          docs='AMOLED-1.43', pins='cs=9, clk=10, d0=11, reset=21, gap=6'),
    '1.75': dict(model='AMOLED-1.75', flash=16, chip='CO5300', touch='cst9217',
                 pins='cs=12, clk=38, d0=4, reset=39, touchReset=40, irq=11, gap=6'),
    '1.75C': dict(model='AMOLED-1.75C', flash=32, chip='CO5300', touch='cst9217',
                  pins='cs=12, clk=38, d0=4, reset=1, touchReset=2, irq=11, gap=6'),
}
# The position in this list is the number in the ZIP name.
VARIANTS = [
    'Chumbii', 'Chumbii + Orbit Explorer', 'Chumbii + Ouroboros',
    'Chumbii + Orbit Explorer + Ouroboros', 'Loops only', 'Orbit Explorer',
    'Ouroboros', 'Orbit Explorer + Ouroboros',
]
KITS = [f'{profile}-{i}' for profile in BOARDS for i in range(len(VARIANTS))]
FLAGS = {'lcd', 'amoled', 'sh8601', 'cst816', 'cst820', 'ft3168', 'cst9217',
         'chumbii', 'orbit', 'ouroboros'}
TOUCH_ADDRESS = {'cst816': '0x15', 'cst820': '0x15', 'ft3168': '0x38', 'cst9217': '0x5a'}


def split_kit(kit):
    profile, _, index = kit.rpartition('-')
    return profile, int(index)


def title(kit):
    profile, index = split_kit(kit)
    return f'Wook - {profile} - {VARIANTS[index]}'


def settings(kit):
    """Return the flags and @@name@@ values for one kit."""
    profile, index = split_kit(kit)
    board, name = BOARDS[profile], VARIANTS[index]
    small, lcd = board['flash'] == 8, board['chip'] == 'GC9A01A'
    flags = {'lcd' if lcd else 'amoled', board['touch']}
    if board['chip'] == 'SH8601':
        flags.add('sh8601')
    flags |= {flag for flag, preset in (('chumbii', 'Chumbii'), ('orbit', 'Orbit Explorer'),
                                        ('ouroboros', 'Ouroboros')) if preset in name}
    bank = 0x2F0000 if small else 0x600000
    label = 'ESP32-S3-Touch-' + board['model']
    values = dict(
        profile=profile, variant=name, flash=board['flash'], chip=board['chip'],
        label=label + (f' ({board["chip"]})' if board['model'].endswith('-B') else ''),
        docs='ESP32-S3-Touch-' + board.get('docs', board['model']),
        pins=board.get('pins', ''), model_143c=int(profile == '1.43C'),
        touch_address=TOUCH_ADDRESS[board['touch']], pixels=240 if lcd else 466,
        cdc='default' if lcd else 'cdc', word='' if lcd else f' {profile}',
        display_library='Adafruit GC9A01A 1.2.0, ' if lcd else '',
        bank=f'0x{bank:x}', bank1=f'0x{0x210000 + bank:x}',
        bank_c='0x2f0000' if small else '6*1024*1024', bank_mib='2.9375' if small else '6',
        **{flag: int(flag in flags) for flag in ('chumbii', 'orbit', 'ouroboros')},
    )
    return flags, values


def fill(text, flags, values, name):
    """Resolve @@if/@@elif/@@else/@@end lines and @@name@@ values."""
    output, stack = [], []  # Each level holds [parent active, branch taken, active].

    def test(flag):
        if flag not in FLAGS:
            raise ValueError(f'{name}: unknown condition {flag!r}')
        return flag in flags

    for line in text.splitlines(keepends=True):
        match = re.fullmatch(r'@@(if|elif|else|end)(?: (\S+))?\n?', line)
        if not match:
            if not stack or stack[-1][2]:
                output.append(line)
            continue
        word, flag = match.groups()
        if (word in ('if', 'elif')) != bool(flag) or (word != 'if' and not stack):
            raise ValueError(f'{name}: misplaced {line.strip()}')
        if word == 'if':
            parent, wanted = not stack or stack[-1][2], test(flag)
            stack.append([parent, wanted, parent and wanted])
        elif word == 'end':
            stack.pop()
        else:
            level, wanted = stack[-1], word == 'else' or test(flag)
            level[2] = level[0] and not level[1] and wanted
            level[1] = level[1] or wanted
    if stack:
        raise ValueError(f'{name}: missing @@end')

    def value(match):
        if match[1] not in values:
            raise ValueError(f'{name}: unknown value {match[0]}')
        return str(values[match[1]])

    result = re.sub(r'@@(\w+)@@', value, ''.join(output))
    if '@@' in result:
        raise ValueError(f'{name}: unresolved @@ marker')
    return result


def render(kit, known):
    """Return {path: (bytes, mode)} for everything except the compiled image."""
    flags, values = settings(kit)
    values['known'] = known
    files = {}
    for path in sorted(SOURCE.rglob('*')):
        name = path.relative_to(SOURCE).as_posix()
        if not path.is_file() or path.name.startswith('.') or '__pycache__' in name:
            continue
        if name == 'Chumbii/Extras.no-games.h' or (
                name == 'Chumbii/Panel.h' and 'lcd' in flags) or (
                name == 'Chumbii/Ouroboros.h' and 'ouroboros' not in flags):
            continue
        if name == 'Chumbii/Extras.h' and not flags & {'orbit', 'ouroboros'}:
            path = path.with_name('Extras.no-games.h')
        data = path.read_bytes()
        if b'@@' in data:
            data = fill(data.decode(), flags, values, name).encode()
        files[name] = data, 0o755 if path.stat().st_mode & 0o100 else 0o644
    files['flash_guard.py'] = GUARD.read_bytes(), 0o644
    return files


def read_kit(kit):
    with ZipFile(DIST / f'firmware-kits/{kit}.zip') as archive:
        prefix = title(kit) + '/'
        return {info.filename.removeprefix(prefix): (archive.read(info), info.external_attr >> 16 & 0o777)
                for info in archive.infolist()}


def pack(kit, files):
    """Write a repeatable ZIP: fixed order, dates and permissions."""
    output = io.BytesIO()
    with ZipFile(output, 'w') as archive:
        for name, (data, mode) in sorted(files.items()):
            info = ZipInfo(f'{title(kit)}/{name}', (2026, 1, 1, 0, 0, 0))
            info.create_system, info.compress_type = 3, ZIP_DEFLATED
            info.external_attr = (0o100000 | mode) << 16
            archive.writestr(info, data, compresslevel=7)
    return output.getvalue()


def write_files(files, folder):
    for name, (data, mode) in files.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        path.chmod(mode)


def sketch(files):
    """Everything that decides the compiled image."""
    return {name: data for name, (data, _) in files.items()
            if name.startswith('Chumbii/') or name == 'build.sh'}


def compile_kit(kit, files):
    with tempfile.TemporaryDirectory(prefix='wook-build-') as temp:
        folder = Path(temp)
        write_files(files, folder)
        subprocess.run(['bash', 'build.sh'], cwd=folder, check=True)
        load_release(folder / IMAGE, BOARDS[split_kit(kit)[0]]['flash'])
        return {name: ((folder / name).read_bytes(), 0o644) for name in (IMAGE, CHECKSUM)}


def app_entry(release):
    app = release[IMAGE][0][APP_OFFSET:]
    return APP_OFFSET + len(app), hashlib.sha256(app).hexdigest()


def recognized(profile, releases, previous):
    """App images the installer may update without clearing settings and loops."""
    return previous[profile] + [app_entry(releases[f'{profile}-{i}']) for i in range(len(VARIANTS))]


def chooser(sizes):
    """Return the download page with its kit list regenerated."""
    kits = {}
    for profile, board in BOARDS.items():
        lcd, small = board['chip'] == 'GC9A01A', board['flash'] == 8
        note = ' · '.join(('Waveshare', board['chip'], '240 × 240' if lcd else '466 × 466',
                           ('2.94' if small else '6') + ' MiB per loop bank'))
        kits[profile] = [
            {'name': name, 'file': title(f'{profile}-{i}') + '.zip', 'note': note,
             'size': f'{sizes[f"{profile}-{i}"] / 1024:.0f} KB', 'url': f'firmware-kits/{profile}-{i}.zip'}
            for i, name in enumerate(VARIANTS)]
    page = (DIST / 'firmware.html').read_text(encoding='utf-8')
    text = 'const kits=' + json.dumps(kits, indent=2, ensure_ascii=False) + ';'
    if len(KITS_JSON.findall(page)) != 1:
        raise ValueError('dist/firmware.html needs exactly one kit list')
    return page, KITS_JSON.sub(lambda _: text, page)


def load():
    current = {kit: read_kit(kit) for kit in KITS}
    releases = {kit: {name: files[name] for name in (IMAGE, CHECKSUM)} for kit, files in current.items()}
    return current, releases, json.loads(PREVIOUS.read_text())


def differences(current, releases, previous):
    """Return the freshly rendered kits and how each differs from dist/."""
    fresh, changed = {}, {}
    for kit in KITS:
        fresh[kit] = render(kit, recognized(split_kit(kit)[0], releases, previous)) | releases[kit]
        names = sorted(name for name in fresh[kit].keys() | current[kit].keys()
                       if fresh[kit].get(name) != current[kit].get(name))
        if names:
            changed[kit] = names
    return fresh, changed


def check_sources():
    """Raise ValueError unless every published kit matches the source tree."""
    current, releases, previous = load()
    _, changed = differences(current, releases, previous)
    if changed:
        raise ValueError('Kits differ from firmware/kits/source. Run firmware/kits/build.py package.\n' +
                         '\n'.join(f'  {kit}: {", ".join(names)}' for kit, names in changed.items()))
    page, expected = chooser({kit: (DIST / f'firmware-kits/{kit}.zip').stat().st_size for kit in KITS})
    if page != expected:
        raise ValueError('The kit list in dist/firmware.html differs from the kits.')


def package(compile_changed):
    current, releases, previous = load()
    fresh, _ = differences(current, releases, previous)
    stale = [kit for kit in KITS if sketch(fresh[kit]) != sketch(current[kit])]
    if stale and not compile_changed:
        raise ValueError(f'The sketch changed for {len(stale)} kits. Their images need --compile: '
                         + ', '.join(stale))
    for kit in stale:
        print(f'Compiling {kit}', flush=True)
        profile, old = split_kit(kit)[0], list(app_entry(releases[kit]))
        releases[kit] = compile_kit(kit, fresh[kit])
        if list(app_entry(releases[kit])) != old and old not in previous[profile]:
            previous[profile].append(old)
    fresh, changed = differences(current, releases, previous)
    archives = {kit: pack(kit, fresh[kit]) for kit in changed}
    # Everything above can fail safely. Write only once all kits are ready.
    for kit, data in archives.items():
        (DIST / f'firmware-kits/{kit}.zip').write_bytes(data)
    if stale:
        PREVIOUS.write_text('{\n' + ',\n'.join(
            f' "{profile}": [\n' + ',\n'.join('  ' + json.dumps(entry) for entry in entries) + '\n ]'
            for profile, entries in previous.items()) + '\n}\n')
    page, expected = chooser({kit: (DIST / f'firmware-kits/{kit}.zip').stat().st_size for kit in KITS})
    if page != expected:
        (DIST / 'firmware.html').write_text(expected, encoding='utf-8')
    print(f'Updated {len(changed)} of {len(KITS)} kits' + (f': {", ".join(changed)}' if changed else '.'))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command')
    commands.add_parser('check')
    one = commands.add_parser('render')
    one.add_argument('kit', choices=KITS, metavar='KIT')
    one.add_argument('folder', type=Path)
    commands.add_parser('package').add_argument('--compile', action='store_true')
    args = parser.parse_args()
    try:
        if args.command == 'render':
            if args.folder.exists() and any(args.folder.iterdir()):
                raise ValueError(f'{args.folder} is not empty')
            _, releases, previous = load()
            known = recognized(split_kit(args.kit)[0], releases, previous)
            write_files(render(args.kit, known) | releases[args.kit], args.folder)
            print(f'Wrote {title(args.kit)} to {args.folder}. Its image is the published one until you run build.sh.')
        elif args.command == 'package':
            package(args.compile)
        else:
            check_sources()
            print(f'PASS {len(KITS)} kits match firmware/kits/source')
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error)) from error


if __name__ == '__main__':
    main()
