"""Build the freestanding scene on a host and replay a 22-second controlled route."""
import argparse
import csv
from pathlib import Path
import subprocess
import tempfile
from PIL import Image

HERE = Path(__file__).resolve().parent
FRAMES = 660
POSES = [4, 36, 50, 68, 76, 92, 136, 174, 203, 259, 316, 342, 435, 498, 534, 628]


def build(folder, name, scale):
    exe = folder / (name + str(scale))
    flags = ['-Wall', '-Wextra', '-Werror', '-std=c++11', '-ffp-contract=off']
    if scale == 1:
        flags += ['-DARDUINO_ARCH_ESP32']
    if name == 'verify':
        flags += ['-O2', '-fsanitize=undefined,bounds', '-fno-sanitize-recover=all']
    else:
        flags += ['-O3']
    subprocess.run(['clang++', *flags, HERE / (name+'.cpp'), '-o', exe], check=True)
    return exe


def record(exe, scale, output, encoder):
    n = scale * 240
    title = 'NightShift-' + str(n)
    filename = output / (title + '.mp4')
    sheet = Image.new('RGB', (4*n, 4*n))
    command = [encoder, '-loglevel', 'error', '-y', '-f', 'rawvideo', '-s', f'{n}x{n}',
               '-pix_fmt', 'rgba', '-framerate', '30', '-i', '-', '-c:v', 'libx264',
               '-crf', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', filename]
    trace = output / (title+'-inputs.csv')
    with trace.open('wb') as route, subprocess.Popen(command, stdin=subprocess.PIPE) as video:
        with subprocess.Popen([exe, str(scale), str(FRAMES)], stdout=subprocess.PIPE, stderr=route) as source:
            for frame in range(FRAMES):
                data = source.stdout.read(4*n*n)
                assert len(data) == 4*n*n
                video.stdin.write(data)
                if frame in POSES:
                    slot = POSES.index(frame)
                    still = Image.frombytes('RGBA', (n,n), data).convert('RGB')
                    sheet.paste(still, (slot%4*n, slot//4*n))
                    if frame in (4,50,76):
                        still.save(output / f'{title}-{frame:03d}.png')
            assert source.wait() == 0
        video.stdin.close()
        assert video.wait() == 0
    sheet.save(output / (title+'-sheet.png'))
    with trace.open() as stream:
        rows = list(csv.DictReader(stream))
    assert {r['heading'] for r in rows} == {'0','1','2','3'}
    assert {r['choice'] for r in rows} == {'-1','0','1'}
    assert any(int(r['gates']) > 0 for r in rows)
    print(filename)
    return trace


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', type=Path)
    parser.add_argument('--soak', action='store_true', help='Run all six-turn routes and a virtual day of autopilot')
    parser.add_argument('--ffmpeg', default='ffmpeg')
    opts = parser.parse_args()
    with tempfile.TemporaryDirectory() as scratch:
        directory = Path(scratch)
        relief = directory / 'Relief.h'
        subprocess.run([build(directory, 'relief', 1), relief], check=True)
        if relief.read_bytes() != (HERE.parent / 'Relief.h').read_bytes():
            raise RuntimeError('Station artwork differs from tools/relief.cpp')
        print('PASS clock, foundry and phoenix reliefs match their source')
        results = []
        for scale in (1, 3):
            exe = build(directory, 'verify', scale)
            results.append(subprocess.check_output([exe]+(['--soak'] if opts.soak else []), text=True))
            print(results[-1])
        if opts.capture is None:
            return
        output = opts.capture.resolve()
        output.mkdir(parents=True, exist_ok=True)
        (output/'verification.txt').write_text('\n'.join(results))
        binaries = {scale:build(directory, 'fly', scale) for scale in (1,3)}
        with (output/'native-timing.csv').open('w') as report:
            report.write('pixels,samples,median_cpu_us,p95_cpu_us,scene_bytes,witness\n')
            for scale, exe in binaries.items():
                data = subprocess.check_output([exe,str(scale),str(FRAMES),'timing'], text=True)
                print(data)
                report.write(data)
        traces = [record(exe,scale,output,opts.ffmpeg) for scale,exe in binaries.items()]
        assert traces[0].read_bytes()==traces[1].read_bytes(), 'divergent controls or motion'
        # The inputs and scene telemetry match. Keep just one text trace.
        (output/'route.csv').write_bytes(traces[0].read_bytes())
        for file in traces:
            file.unlink()


if __name__ == '__main__':
    main()
