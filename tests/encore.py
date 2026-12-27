"""Check the public demos against the same native scene, without device access."""
from pathlib import Path
import os
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SCENES = ('nightshift', 'papersun', 'quicksilver')

TRACE = """import fs from 'node:fs';
const [scene, target, direction]=process.argv.slice(1);
const side=Number(direction);
const {exampleTouch}=await import('data:text/javascript,'+
  encodeURIComponent(fs.readFileSync('dist/encore-gestures.js','utf8')));
const math=Object.create(Math);
math.fmod=(x,y)=>x%y;
const mod=await WebAssembly.instantiate(fs.readFileSync('dist/'+scene+'.wasm'),{math});
const engine=mod.instance.exports;
engine.__wasm_call_ctors();
let x=120,y=120,idx=0,trace=[];
for(let frame=1;frame<=900;frame++){
  const t=frame/60, point=exampleTouch(scene,t,engine,side);
  if(point)[x,y]=point;
  const input=[Math.floor(t*1000),1/60,x,y,+!!point,.4*Math.sin(t),.24*Math.cos(2*t),
               Math.max(0,1-(frame%43)/9)].map(Math.fround);
  engine.advance(...input);
  // For a circuit, concentrate all 21 samples around the return, jaw
  // release, arc to the cockpit and arrival of the second boost.
  const sample=side ? frame>=660&&frame%12===0 :
      frame%50===0||frame===1||frame===665||frame===760;
  const scale=sample?(idx++%3+1):0;
  trace.push([...input,scale].join(' '));
  if(scale){
    const address=engine.render(scale), size=(240*scale)**2*(scale===1?2:4);
    const copy=Buffer.from(new Uint8Array(engine.memory.buffer,address,size));
    process.stdout.write(copy);
  }
}
fs.writeFileSync(target,trace.join('\\n')+'\\n');
"""


def build(tmp, soft_sqrt=False, lcd=False):
    target = tmp / ('reference-lcd' if lcd else 'reference-soft' if soft_sqrt else 'reference')
    subprocess.run([os.environ.get('CXX', 'clang++'), '-std=c++11', '-O2', '-ffp-contract=off',
                    '-fno-math-errno', '-fsanitize=undefined,float-cast-overflow,bounds',
                    '-fno-sanitize-recover=all', *(['-DENCORE_SOFT_SQRT'] if soft_sqrt else []),
                    *(['-DENCORE_LCD_COLUMNS'] if lcd else []),
                    'tests/encore.cpp', '-o', target], check=True, cwd=ROOT)
    return target


def compare(name, trace, web, native, soft=False):
    offset = frames = different = pixels = 0
    worst = 0
    for line in trace.splitlines():
        scale = int(line.split()[-1])
        if not scale:
            continue
        frames += 1
        stride = 2 if scale == 1 else 4
        n = (240*scale)**2
        pixels += n
        end = offset + n*stride
        a, b = web[offset:end], native[offset:end]
        if a != b:
            # Permit a small number of boundary pixels from platform libm.
            # No frame, including a release or a turn, can hide in the mean.
            kind = 'H' if scale == 1 else 'I'
            left, right = memoryview(a).cast(kind), memoryview(b).cast(kind)
            diff = sum(p != q for p, q in zip(left, right, strict=True))
            worst = max(worst, diff/n)
            different += diff
            if diff/n > (.001 if soft else .0005):
                raise AssertionError((name, line, diff, n))
        offset = end
    assert len(web) == len(native) == offset and frames == 21 and pixels == 5644800
    print(f'{name} {frames} frames at 240/480/720, {different}/{pixels} pixels differ, '
          f'worst frame {worst:.5%}')


def main():
    with tempfile.TemporaryDirectory() as directory:
        tmp = Path(directory)
        binary = build(tmp)
        for name, side in [*((key, 0) for key in SCENES), ('nightshift', 1), ('nightshift', -1)]:
            label = name if not side else f'{name} circuit {side:+d}'
            trace = tmp / f'{label}.txt'
            web = subprocess.check_output(['node', '--input-type=module', '-e', TRACE,
                                           name, trace, str(side)], cwd=ROOT)
            records = trace.read_bytes()
            ref = subprocess.check_output([binary, name], input=records)
            compare(label, records, web, ref)
            if name == 'quicksilver':
                soft = subprocess.check_output([build(tmp, True), name], input=records)
                compare(name+' (soft sqrt)', records, ref, soft, True)
                # Compare the 128-column worker path against a full-width
                # scanline using the very same small-core distance function.
                tiled = subprocess.check_output([build(tmp, True, True), name], input=records)
                assert tiled == soft, 'Quicksilver changed at the LCD column split'
                print('PASS Quicksilver split scanlines and full-row reference')


if __name__ == '__main__':
    main()
