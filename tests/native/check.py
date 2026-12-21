"""Run with Python, Node and a C++17 compiler. No USB, display or ESP SDK needed."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import math
import os
import shlex
import subprocess

HERE = Path(__file__).resolve().parent
KIT = HERE.parents[1] / 'dist/firmware-kits/1.28-3.zip'


def run():
    with TemporaryDirectory() as tmp:
        work = Path(tmp)
        with ZipFile(KIT) as z:
            for name in ('Ocean.h', 'Protocol.h'):
                key, = [n for n in z.namelist() if n.endswith('/Chumbii/' + name)]
                (work / name).write_bytes(z.read(key))
        subprocess.run(['node', HERE / 'spin.cjs'], cwd=work, check=True)
        for target in ("motion", "cycle", "repeated_turns", "folds", "colours", "contact", "touch", "pose", "wake", "burst_replay", "filaments"):
            subprocess.run([*shlex.split(os.getenv("CXX", "c++")), "-std=c++17", "-O2",
                            "-I", work, HERE / (target + ".cpp"), "-o", work / target], check=True)
        subprocess.run([work / "folds"], input=(work / "folds.ref").read_bytes(), check=True)
        colours = subprocess.check_output(["node", HERE / "colours.mjs"])
        subprocess.run([work / "colours"], input=colours, check=True)
        subprocess.run([work / "contact"], check=True)
        subprocess.run([work / "touch"], check=True)
        subprocess.run([work / "cycle"], check=True)
        subprocess.run([work / "repeated_turns"], check=True)
        # The browser GPU applies native pitch and world-Z steering after the
        # touch-driven heading. Match the same seeded simplex fields and poses.
        for name in ('cw', 'ccw', 'drag', 'swerve'):
            frames = subprocess.check_output([work / 'pose'], input=(work / (name + '.input')).read_bytes())
            poses = [list(map(float, row.split())) for row in frames.decode().splitlines()]
            pairs = (HERE / 'studio_pose.tsv').read_text().splitlines()
            for line in pairs:
                if not line.startswith(name + '\t'):
                    continue
                _, frame, tilt, pitch = line.split()
                pose = poses[int(frame)]
                delta = math.remainder(pose[2] - float(tilt), 2*math.pi)
                assert abs(delta) < math.radians(.85), (name, frame, delta)
                delta = math.asin(pose[3]) - float(pitch)
                assert abs(delta) < math.radians(.4), (name, frame, delta)
        print('PASS seeded Studio GPU bell pose samples')
        centres = (HERE / 'studio_touch_centres.tsv').read_text().splitlines()
        for name in ('swerve','wakepulse'):
            stored = HERE / (name + '.input')
            inputs = (stored if stored.exists() else work / stored.name).read_bytes()
            replay = subprocess.check_output([work / 'pose'], input=inputs)
            frames = [list(map(float, line.split())) for line in replay.decode().splitlines()]
            errors = []
            for line in centres:
                case, frame, x, y = line.split()
                if case == name:
                    errors.append(math.dist(frames[int(frame)][5:7], (float(x), float(y))))
            assert len(errors)==140 and max(errors)<.002, (name, max(errors))
            print(f'PASS {name} • matched browser gesture and idle routes, max body error {max(errors):.6f} px')
        wake_reference = (HERE / 'studio_wake.tsv').read_text().splitlines()
        for name, mean_limit, tip_limit in (
                ('wakequiet', 14.5, 27), ('wakefigure', 15, 28), ('wakepulse', 23, 46)):
            inputs = (HERE / (name + '.input')).read_bytes()
            wake = subprocess.check_output([work / 'wake'], input=inputs)
            frames = [list(map(float, row.split())) for row in wake.decode().splitlines()]
            errors, tips = [], []
            for line in wake_reference:
                if not line.startswith(name + '\t'):
                    continue
                _, frame, *expected = line.split()
                got = frames[int(frame)]
                distances = [math.dist(got[j:j+2], list(map(float, expected[j:j+2])))
                             for j in range(0, 24, 2)]
                errors.extend(distances)
                tips.append(distances[-1])
            assert len(frames) == 420 and len(tips) == 84, name
            mean, tip = sum(errors)/len(errors), sum(tips)/len(tips)
            assert mean < mean_limit and tip < tip_limit, (name, mean, tip)
            print(f'PASS {name} • mean arm error {mean:.2f} px • tip {tip:.2f} px')
        collars = (HERE / 'studio_collars.tsv').read_text().splitlines()
        for name in ('cw', 'ccw', 'drag', 'swerve', 'wakequiet', 'wakefigure',
                     'wakepulse', 'heldflutter'):
            stored = HERE / (name + '.input')
            input_bytes = (stored if stored.exists() else work / stored.name).read_bytes()
            output = subprocess.check_output([work / 'wake'], input=input_bytes)
            frames = [list(map(float, row.split())) for row in output.decode().splitlines()]
            collar_error, reach_error = [], []
            for line in collars:
                if not line.startswith(name + '\t'):
                    continue
                _, frame, arm, x, y, reach = line.split()
                index = 24 + 3*int(arm)
                px, py, shape = frames[int(frame)][index:index+3]
                collar_error.append(math.dist((px, py), (float(x), float(y))))
                reach_error.append(abs(shape-float(reach)))
            assert len(collar_error)==192, name
            collar_mean = sum(collar_error)/len(collar_error)
            reach_mean = sum(reach_error)/len(reach_error)
            assert collar_mean < 5.6 and reach_mean < .17, (name, collar_mean, reach_mean)
            print(f'PASS {name} • collar position {collar_mean:.2f} px • projected reach {reach_mean:.3f}')
        ribbons = (HERE / 'studio_ribbons.tsv').read_text().splitlines()
        for name in ('cw', 'ccw', 'swerve', 'drag', 'wakequiet', 'wakefigure',
                     'wakepulse', 'heldflutter', 'arc-release', 'deep-release'):
            stored = HERE / (name + '.input')
            inputs = (stored if stored.exists() else work / stored.name).read_bytes()
            frames = subprocess.check_output([work / 'wake'], input=inputs).decode().splitlines()
            positions = [list(map(float, frame.split())) for frame in frames]
            errors, settling = [], []
            for sample in ribbons:
                replay, frame, arm, row, after_release, x, y = sample.split()
                if replay != name:
                    continue
                i = 36 + 2*(int(arm)*13+int(row))
                error = math.dist(positions[int(frame)][i:i+2], [float(x), float(y)])
                errors.append(error)
                if after_release == '1' and row == '12':
                    settling.append(error)
            assert len(errors) > 400 and len(settling) > 40, name
            mean, tip = sum(errors)/len(errors), sum(settling)/len(settling)
            assert mean < 5.3 and tip < 6.5, (name, mean, tip)
            print(f'PASS {name} • ruffle span {mean:.2f} px • recovery tips {tip:.2f} px')
        burst_inputs = (HERE / 'pigmentburst.input').read_bytes()
        replay = subprocess.check_output([work / 'burst_replay'], input=burst_inputs)
        burst_frames = [list(map(float, row.split())) for row in replay.decode().splitlines()]
        count = 0
        for row in (HERE / 'studio_burst.tsv').read_text().splitlines():
            if row.startswith('#'):
                continue
            frame, time, power, travel, rgb = row.split()
            actual = burst_frames[int(frame)]
            assert abs(actual[0]-float(time)) < .00001
            assert abs(actual[1]-float(power)) < .00001
            if float(power) > .000001:
                assert abs(actual[2]-float(travel)) < .00001
                colour = int(rgb)
                expected = ((colour >> 8) & 0xf800) | ((colour >> 5) & 0x7e0) | ((colour >> 3) & 31)
                assert int(actual[3]) == expected
                count += 1
        assert count > 35
        print(f'PASS Studio double-tap burst clock and palette ({count} active samples)')
        filaments = (HERE / 'studio_filaments.tsv').read_text().splitlines()
        for name, inner_limit, outer_limit in (
                ('wakequiet', 16, 14), ('wakefigure', 23, 16),
                ('wakepulse', 35, 17), ('heldflutter', 17, 17)):
            replay = subprocess.check_output(
                [work / 'filaments'], input=(HERE / (name + '.input')).read_bytes())
            positions = [list(map(float, row.split())) for row in replay.decode().splitlines()]
            for group, key, offset, limit in (
                    ('inner', name, 36, inner_limit), ('outer', 'outer_'+name, 0, outer_limit)):
                errors = []
                for line in filaments:
                    if not line.startswith(key + '\t'):
                        continue
                    _, frame, strand, knot, x, y = line.split()
                    i = 1 + ((offset + int(strand))*9 + int(knot))*2
                    got = positions[int(frame)][i:i+2]
                    errors.append(math.dist(got, (float(x), float(y))))
                assert len(positions)==420 and len(errors)>900, key
                error = sum(errors)/len(errors)
                assert error<limit, (key, error)
                print(f'PASS {name} • visible {group} filament error {error:.2f} px')
        margins = (HERE / 'studio_margin.tsv').read_text().splitlines()
        for name in ('cw','ccw','drag','swerve','wakequiet','wakefigure','wakepulse',
                     'heldflutter','arc-release','deep-release'):
            stored = HERE / (name + '.input')
            inputs = (stored if stored.exists() else work / stored.name).read_bytes()
            replay = subprocess.check_output([work / 'filaments'], input=inputs)
            frames = [list(map(float, line.split())) for line in replay.decode().splitlines()]
            errors = []
            for line in margins:
                case, frame, strand, knot, x, y = line.split()
                if case == name:
                    start=1+2*(9*int(strand)+int(knot))
                    errors.append(math.dist(frames[int(frame)][start:start+2], (float(x),float(y))))
            assert len(errors)>500, name
            mean=sum(errors)/len(errors)
            assert mean<10, (name,mean)
            print(f'PASS {name} • visible rim filament error {mean:.2f} px')
        coast = (HERE / 'studio_coast.tsv').read_text().splitlines()
        for name, position_limit, velocity_limit, tip_limit in (
                ('cw', 10, .40, None), ('ccw', 5, .32, None), ('swerve', 10, .27, None),
                ('wakepulse', 35.5, .99, None), ('heldflutter', 7.2, .30, None),
                ('drag', 9.5, .30, None), ('arc-release', 13, .47, None),
                ('deep-release', 15, .52, None), ('shallow-sweep', 6, .35, 4),
                ('underturn', 7, .41, 6)):
            stored = HERE / (name + '.input')
            input_bytes = (stored if stored.exists() else work / stored.name).read_bytes()
            replay = subprocess.check_output([work / 'filaments'], input=input_bytes)
            positions = [list(map(float, row.split())) for row in replay.decode().splitlines()]
            path_error, velocity_error, tip_error = [], [], []
            for line in coast:
                if not line.startswith(name + '\t'):
                    continue
                _, frame, strand, knot, x, y, dx, dy = line.split()
                current = int(frame)
                i = 1 + ((36+int(strand))*9+int(knot))*2
                a = positions[current][i:i+2]
                b = positions[current-1][i:i+2]
                error=math.dist(a, (float(x), float(y)))
                path_error.append(error)
                if knot == '8':
                    tip_error.append(error)
                velocity_error.append(math.dist((a[0]-b[0], a[1]-b[1]), (float(dx), float(dy))))
            assert len(path_error) >= 240, name
            mean_path = sum(path_error)/len(path_error)
            mean_speed = sum(velocity_error)/len(velocity_error)
            assert mean_path < position_limit and mean_speed < velocity_limit, (name, mean_path, mean_speed)
            print(f'PASS {name} • recovery {mean_path:.2f} px • velocity {mean_speed:.3f} px/frame')
            if tip_limit is not None:
                assert len(tip_error)>30, name
                tip=sum(tip_error)/len(tip_error)
                assert tip<tip_limit, (name,tip)
                print(f'PASS {name} • visible inner tips after release {tip:.2f} px')
        for name in ('cw', 'ccw', 'miss', 'tap', 'hold', 'drag', 'swerve'):
            data = (work / (name + '.input')).read_bytes()
            cmd = [work / 'motion']
            if name == 'swerve':
                cmd.extend([str(0x7148), 'swerve'])
            result = subprocess.run(cmd, input=data, cwd=work,
                                    stderr=subprocess.PIPE, check=True)
            js = (work / (name + '.ref')).read_text().splitlines()
            cpp = result.stderr.decode().splitlines()
            assert len(js) == len(cpp) == 420
            error = roll = 0
            for i, (a, b) in enumerate(zip(js, cpp)):
                ref, got = [list(map(float, row.split())) for row in (a, b)]
                assert len(ref) == len(got) == 12
                error = max(error, math.dist(ref[:2], got[:2]))
                roll = max(roll, abs(ref[5] - got[5]))
                for k, limit in enumerate((.01,.01,.01,.01,.001,.001,.001,.001,.001,.001,.001,.001)):
                    assert abs(ref[k]-got[k]) < limit, (name, i, k, ref[k], got[k])
            direction = {'cw': 1, 'ccw': -1}.get(name, 0)
            assert abs(got[5] + 1.55*got[6] - direction*math.tau) < .001
            print(f'PASS {name} • max centre error {error:.6f} px • roll {roll:.7f} rad')


if __name__ == '__main__':
    run()
