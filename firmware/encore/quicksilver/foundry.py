"""A small virtual photo studio for a bead of molten chrome.

The only texture is a lighting integral over the visible hemisphere. No screen
coordinates, frames, subject, gesture or particular fluid shape is baked in.
"""
from math import exp, sqrt, atan2, sin, cos
from pathlib import Path
import argparse

SIZE = 224


def clip(x):
    return min(1, max(0, x))


def smooth(a, b, x):
    t = clip((x-a)/(b-a))
    return t*t*(3-2*t)


def sample(a, b):
    r2 = a*a+b*b
    if r2 >= 1:
        inv = .9999/sqrt(r2)
        a, b = a*inv, b*inv
        r2 = .99980001
    zenith = sqrt(1-r2)
    x, y, z = 2*a*zenith, -2*b*zenith, 2*zenith*zenith-1
    # Slightly canted horizon with a broad skylight and a narrow hot hearth.
    h = y+.17*x-.23*z
    angle = atan2(x, z)
    sky = smooth(.07, .52, h)
    floor = smooth(-.03, -.80, h)
    rgb = [5 + 56*sky + 119*floor, 6 + 94*sky + 138*floor, 14 + 144*sky + 155*floor]

    def lamp(u, colour):
        for k in range(3):
            rgb[k] += colour[k]*u

    lamp(exp(-24*(h-.34)**2)*(.2+.8*smooth(-.1, .9, x)), (48, 129, 192))
    lamp(exp(-13*(h+.19)**2)*smooth(.27, -.62, x), (170, 41, 4))
    lamp(exp(-19*(h+.58)**2)*smooth(.5, -.9, x), (99, 58, 18))
    lamp(exp(-8*(h+.95)**2)*smooth(-.30, .42, x), (86, 86, 107))
    lamp(exp(-45*(h-.014)**2)*.13, (126, 60, 180))

    def strip(d, width, fall=.03):
        return smooth(width+fall, width-fall, abs(d))

    # White sweep with twin strips on the left and the blue kick on the right.
    u = angle + 1.12 - .44*y
    v = h-.48+.1*x
    lamp(strip(u, .59, .11)*strip(v, .41, .07), (155, 168, 171))
    lamp(strip(u+.08, .32)*strip(v, .37), (121, 105, 75))
    lamp(strip(u-.71, .042, .022)*strip(v, .53), (220, 245, 252))
    lamp(strip(u+.73, .05)*strip(v+.22, .35), (190, 219, 251))
    lamp(strip(h-.89+.04*x, .028, .01)*strip(angle, 1.92), (159, 120, 78))
    bar = angle-1.25-.23*y
    lamp(strip(bar, .10)*strip(h-.35, .43), (238, 251, 254))
    lamp(strip(bar-.21, .039, .01)*strip(h-.29, .35), (73, 198, 247))
    lamp(strip(angle-2.07+.42*y, .27, .17)*strip(h+.09, .32, .14), (3, 42, 195))
    lamp(strip(angle-2.04+.42*y, .055)*strip(h+.12, .37), (55, 222, 255))
    # Aim a slender orange strip at the seam on the black flag.
    lamp(strip(h+.026, .018, .012)*smooth(.35, -.52, x), (251, 141, 36))
    lamp(strip(h+.114, .023, .015)*smooth(.6, -.74, x), (241, 62, 21))
    lamp(strip(h-.012, .029)*smooth(-.03, .71, x), (9, 91, 188))
    lamp(strip(h+.55, .046, .021)*smooth(.22, .86, x), (85, 49, 56))
    # A black card breaking up the reflection and a hot edge at glancing angles.
    flag = strip(angle+.35-.8*y, .20, .07)*strip(h+.77, .25, .1)
    fringe = (1-zenith)**3.2
    heat = smooth(.55, -.53, y+.3*x)
    lamp(fringe, (79+144*heat, 144-85*heat, 239-210*heat))
    return [min(255, n*(1-.65*flag)) for n in rgb]


def texel(i, j):
    a, b = ((n+.5)*2/SIZE-1 for n in (i, j))
    samples = [sample(a+u/SIZE, b+v/SIZE) for u in (-.49,.49) for v in (-.49,.49)]
    r, g, b = [round(sum(channel)*.25) for channel in zip(*samples)]
    return (r << 16) | (g << 8) | b


def generate():
    lines = ['#pragma once', '// Generated with quicksilver/foundry.py',
             'namespace Encore { namespace Foundry {',
             f'static constexpr int side={SIZE};',
             'static const uint32_t mirror[side*side]={']
    for y in range(SIZE):
        for start in range(0, SIZE, 16):
            lines.append(','.join(f'0x{texel(x,y):06x}' for x in range(start, start+16))+',')
    return '\n'.join(lines + ['};', '}}', ''])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    path = Path(__file__).resolve().with_name('Mirror.h')
    art = generate()
    if parser.parse_args().check:
        if path.read_text() != art:
            raise SystemExit('Outdated mirror. Run foundry.py')
    else:
        path.write_text(art)
