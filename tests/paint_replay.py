"""Compare the first three 60 Hz steps of every classic Anemone with native WOOK."""
import argparse
import base64
import subprocess
import tempfile
from functools import partial
from pathlib import Path
from statistics import mean
from threading import Thread

from playwright.sync_api import sync_playwright

from release import QuietHandler, StudioServer


ROOT = Path(__file__).resolve().parents[1]
STRIDE = 240 * 240 * 4
FIXTURE = r"""async () => {
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const {setupMaterialColour}=await import('./material-colour.js');
  const wheel=setupMaterialColour(),pigment=makePigment();
  document.querySelector('#materialColour').value='rainbow';
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const background=new ImageData(240,240);
  function encode(bytes){
    let text='';
    for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(text);
  }
  window.crowns=({seed,rainbow})=>{
    wheel.reset();
    const scene=makeMaterialPhysics(),forms=[];
    for(let i=0;i<8;i++){
      // Plant and press again, as in the tap followed by a drag on the desk.
      const x=42.764+51*(i%4),y=87.533+66*Math.floor(i/4);
      const hand={scale:1,dx:0,dy:0,tint:rainbow?wheel.begin(0):0};
      scene.release();
      const crown=scene.emit(20,x,y,185/255,seed+i,hand);
      forms.push(crown.formIndex);
      scene.release();
      scene.emit(20,x,y,185/255,seed+i,hand);
    }
    const initial={mode:20,material:20,materialSize:100,seed:seed+7,fold:10,phase:.65,flowTime:0};
    const take=makeLoopRecording(initial,{timed:true});
    take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
      ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
      iris:{sites:[],surface:null}
    });
    const frames=[];
    for(let i=0;i<3;i++){
      take.clock(1/60);wheel.advance(1/60);
      take.physics(scene.advance(1/60),true);
      take.draw(1,false);take.capture(i===0);
      ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
      ctx.drawImage(pigment.shade(background,.65+(i+1)/60,scene,10,20),0,0);
      frames.push(encode(ctx.getImageData(0,0,240,240).data));
    }
    return {forms,frames,file:encode(encodeCheckpointLoop(take,0))};
  };
}"""


def compare(page, executable, rounds):
    # Each opening crown fits in its own 48-pixel cell. Compare per form
    # so a wide disc cannot hide a difference in the next tiny plume.
    cells = []
    for i in range(8):
        x, y = 43+51*(i % 4), 88+66*(i//4)
        cells.append([4*(j*240+k)+c for j in range(y-24, y+24)
                      for k in range(x-24, x+24) for c in range(3)])
    failed = []
    for palette in ('Natural', 'Rainbow'):
        scores = [[], [], []]
        for trial in range(rounds):
            seed = 224+437*trial
            sample = page.evaluate('args => crowns(args)', {'seed': seed, 'rainbow': palette == 'Rainbow'})
            assert sorted(sample['forms']) == list(range(8))
            raw = base64.b64decode(sample['file'])
            assert raw[:5] == b'WOOK\x1a'
            rendered = subprocess.check_output([str(executable), 'material-screens'], input=raw)
            assert len(rendered) == STRIDE * 3 and len(sample['frames']) == 3
            for tick, encoded in enumerate(sample['frames']):
                ref = base64.b64decode(encoded)
                native = rendered[tick*STRIDE:(tick+1)*STRIDE]
                for form, cell in zip(sample['forms'], cells):
                    painted = [j for j in cell if ref[j] or native[j]]
                    assert painted, (palette, seed, tick, form)
                    error = sum(abs(ref[j]-native[j]) for j in painted) / len(painted)
                    scores[tick].append(error)
                    if error > 8:
                        failed.append((palette, seed, tick, form, round(error, 3)))
        values = ', '.join(f'{mean(s):.2f}/{max(s):.2f}' for s in scores)
        print(f'{palette}, {rounds*8} crowns, mean/peak errors by step {values}')
    assert not failed, (len(failed), failed[:6])


def run(args):
    with tempfile.TemporaryDirectory() as directory:
        executable = Path(directory) / 'native'
        subprocess.run(['clang++', '-std=c++11', '-Wall', '-Wextra', '-Werror',
                        '-ffp-contract=off', '-O2', str(ROOT / 'tests/procedural/native.cpp'),
                        '-o', str(executable)], check=True)
        handler = partial(QuietHandler, directory=args.source)
        with StudioServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
            Thread(target=server.serve_forever, daemon=True).start()
            browser = pw.chromium.launch(channel='chrome')
            try:
                page = browser.new_page()
                page.goto(f'http://127.0.0.1:{server.server_port}/?light=0')
                page.evaluate(FIXTURE)
                compare(page, executable, args.rounds)
            finally:
                browser.close()
                server.shutdown()


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source', type=Path, default=ROOT / 'dist')
    cli.add_argument('--rounds', type=int, default=8)
    run(cli.parse_args())
