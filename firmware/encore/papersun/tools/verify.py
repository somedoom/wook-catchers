"""Exercise Paper Sun through the pendant header and the compiled WebAssembly.

Use clang++, Node and Python 3.12. Pillow is only needed with --capture.
Run after rebuilding dist/papersun.wasm. No USB or simulator session is used.
"""
import argparse
import ctypes as c
import json
import math
from pathlib import Path
import statistics
import subprocess
import tempfile
import time

here = Path(__file__).resolve().parents[2]
frames = (0, 28, 59, 112, 135, 160, 200, 239, 288, 334, 361, 392, 451, 486, 539, 648)
driver = r"""
#include "PaperSun.h"
#include <cassert>
using namespace Encore;
static PaperSun sun;
extern "C" {
void reset() {sun = PaperSun();}
void advance(uint32_t ms,float dt,float x,float y,int down,float u,float v,float beat) {
  sun.step({ms,dt,x,y,down!=0,u,v,beat});
}
void render(void *out,int scale,int first,int end) {
  if(scale==1)sun.paint<1>(static_cast<uint16_t *>(out),first,end);
  if(scale==2)sun.paint<2>(static_cast<uint32_t *>(out),first,end);
  if(scale==3)sun.paint<3>(static_cast<uint32_t *>(out),first,end);
}
int check() {
  PaperSun s;
  auto tick=[&](float x,float y,bool down,float u,float v,float b,float dt=.05f) {
    s.step({0,dt,x,y,down,u,v,b});
  };
  tick(146,76,true,0,0,0);
  tick(146,76,false,0,0,0);
  assert(s.night && s.nextFlower && s.cursor);
  for(int i=0;i<30;i++)tick(0,0,false,0,0,0);
  assert(s.phase==1);
  for(int i=0;i<22;i++)tick(146,76,true,0,0,0);
  tick(146,76,false,0,0,0);
  assert(s.night);
  tick(146,76,true,0,0,0);
  for(int i=0;i<8;i++)tick(148+2*i,76,true,0,0,0,.016f);
  tick(162,76,false,0,0,0);
  assert(s.night);
  tick(146,76,true,0,0,0);
  tick(146,76,false,0,0,0);
  assert(!s.night);
  for(int i=0;i<35;i++)tick(0,0,false,1,-1,0);
  assert(s.drift>.95f && s.lift<-.95f && !s.phase);
  for(int i=0;i<18;i++)tick(62,191,true,1,-1,0);
  assert(s.drift<-.4f && s.lift>.5f && s.nextRing);
  auto flowers=s.nextFlower;
  tick(188,191,true,0,0,0);
  assert(s.nextFlower>flowers+1);
  for(int i=0;i<30;i++)tick(188,191,false,0,0,0);
  assert(fabsf(s.drift)<.01f && fabsf(s.lift)<.01f);
  auto petals=s.cursor;
  tick(0,0,false,0,0,1);
  assert(s.beat>.65f && s.cursor>=petals+4);
  for(int i=0;i<12000;i++){
    s.step({0xfffff000u+uint32_t(i)*99,.099f,120,120,false,0,0,0});
    assert(s.time>=0 && s.time<100*PaperSun::tau);
    assert(s.flight>=0 && s.flight<1);
  }
  return int(sizeof(PaperSun));
}
}
"""
browser = r"""
const fs=require('node:fs'), input=JSON.parse(fs.readFileSync(0));
const scene=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[1])),
                                      {math:{...Object.fromEntries(Object.getOwnPropertyNames(Math)
                                        .map(k=>[k,Math[k]])),fmod:(x,y)=>x%y}}).exports;
scene.__wasm_call_ctors();
for(const [i,row] of input.trace.entries()){
    scene.advance(...row);
    if(input.frames.includes(i))for(const s of [1,2,3]){
        const address=scene.render(s),n=240*s;
        process.stdout.write(Buffer.from(new Uint8Array(scene.memory.buffer,address,n*n*(s===1?2:4))));
    }
}
"""


def gestures():
    # One pass through a day, a tap, a moonlit water stroke, and a second dawn.
    x, y = 120, 120
    for frame in range(720):
        t = frame / 60
        down = False
        if 111 <= frame < 219:
            k = (frame - 111) / 108
            x, y = 53 + 138 * k, 161 - 93 * math.sin(math.pi * k)
            down = True
        elif 253 <= frame < 261 or 596 <= frame < 602:
            x, y, down = 146, 76, True
        elif 405 <= frame < 514:
            k = (frame - 405) / 109
            x, y = 102 + 63 * math.sin(k * 2 * math.pi), 187 - 52 * k
            down = True
        pulse = max(0, 1 - abs(frame % 145 - 101) / 8)
        u, v = .46 * math.sin(t * 2), .32 * math.sin(t * 1.7)
        yield (frame * 1000 // 60, 1 / 60 if frame else 0, x, y, int(down), u, v, pulse)


def compile_driver(tmp):
    source = tmp / 'proof.cpp'
    source.write_text(driver)
    path = tmp / 'proof.so'
    subprocess.run(['clang++', '-std=c++11', '-Wall', '-Wextra', '-Werror', '-O3',
                    '-ffp-contract=off', '-fno-math-errno', '-fPIC', '-shared',
                    '-I', here, source, '-o', path], check=True)
    a = c.CDLL(str(path))
    a.advance.argtypes = [c.c_uint32, c.c_float, c.c_float, c.c_float, c.c_int,
                          c.c_float, c.c_float, c.c_float]
    a.advance.restype = a.render.restype = a.reset.restype = None
    a.render.argtypes = [c.c_void_p, c.c_int, c.c_int, c.c_int]
    return a


def proof(a, scale):
    n, b = scale * 240, 2 if scale == 1 else 4
    size, guard = n * n * b, n * b
    buf = c.create_string_buffer(size + 2 * guard)
    raw = c.addressof(buf)
    for i in range(3):
        c.memset(raw, 0xaa if i else 0x55, size + 2 * guard)
        sentinel = c.string_at(raw, guard)
        bands = [(0, n)] if not i else [(n - 2, n), (0, 1), (1, 93 * scale),
                                         (158 * scale, n - 2), (93 * scale, 158 * scale)]
        if i == 2:
            bands = [(row, row + 1) for row in range(n)]
        for lo, hi in bands:
            head, tail = raw + lo * guard, raw + (hi + 1) * guard
            before, after = c.string_at(head, guard), c.string_at(tail, guard)
            a.render(raw + guard, scale, lo, hi)
            assert before == c.string_at(head, guard) and after == c.string_at(tail, guard)
        assert sentinel == c.string_at(raw, guard) == c.string_at(raw + size + guard, guard)
        data = c.string_at(raw + guard, size)
        if not i:
            ref = data
        else:
            assert data == ref, f'{n}px strip mismatch'
    return ref


def capture(path, pixels, scale, frame):
    from PIL import Image, ImageDraw
    n = 240 * scale
    if scale == 1:
        rgb = bytearray()
        for v in memoryview(pixels).cast('H'):
            rgb.extend((((v >> 11) * 255 + 15) // 31, (((v >> 5) & 63) * 255 + 31) // 63,
                        ((v & 31) * 255 + 15) // 31))
        img = Image.frombytes('RGB', (n, n), bytes(rgb))
    else:
        img = Image.frombytes('RGBA', (n, n), pixels).convert('RGB')
    matte = Image.new('L', (n, n))
    ImageDraw.Draw(matte).ellipse([0, 0, n - 1, n - 1], fill=255)
    out = Image.new('RGB', (n, n), '#100f1d')
    out.paste(img, mask=matte)
    out.save(path / f'paper-sun-{n}-{frame:03}.png')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wasm', type=Path, default=here.parents[1] / 'dist' / 'papersun.wasm')
    parser.add_argument('--capture', type=Path, help='Optional directory for 16 PNGs per size')
    args = parser.parse_args()
    trace = list(gestures())
    if args.capture:
        args.capture.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='paper-sun-') as root:
        a = compile_driver(Path(root))
        state = a.check()
        print(f'Press, hold, stroke, release, tilt, sound, night, and wrap passed. State {state} B')
        browser_pixels = subprocess.run(['node', '-e', browser, args.wasm], check=True,
                                        input=json.dumps(dict(trace=trace, frames=frames)).encode(),
                                        stdout=subprocess.PIPE).stdout
        pos = 0
        for frame, gesture in enumerate(trace):
            a.advance(*gesture)
            if frame in frames:
                for scale in (1, 2, 3):
                    pixels = proof(a, scale)
                    other = browser_pixels[pos:pos + len(pixels)]
                    assert pixels == other, f'WebAssembly mismatch at frame {frame}, scale {scale}'
                    pos += len(pixels)
                    if args.capture:
                        capture(args.capture, pixels, scale, frame)
        assert pos == len(browser_pixels)
        print(f'{len(frames)*3} identical C++ and Wasm frames at 240, 480 and 720 px, '
              'including single-row and reordered strip checks')
        for scale in (1, 2, 3):
            buf = c.create_string_buffer((240 * scale) ** 2 * 4)
            a.reset()
            ns = []
            for g in trace:
                start = time.perf_counter_ns()
                a.advance(*g)
                a.render(buf, scale, 0, 240 * scale)
                ns.append(time.perf_counter_ns() - start)
            print(f'{scale*240}px local host median step and paint {statistics.median(ns)/1000:.1f} µs')


if __name__ == '__main__':
    main()
