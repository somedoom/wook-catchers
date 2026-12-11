"""Test the current checkout. Requires Chrome, Playwright, Pillow, numpy, python-fcl and Node."""
import argparse
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
import math
from pathlib import Path
import shutil
import subprocess
import tempfile
from threading import Thread

import fcl
import playwright
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright


def instrument_surface(path, material):
    # Evaluate the same position math in a compute pass with the mesh's own
    # attributes. This includes pleat offsets, thickness and the final guards.
    src = path.read_text()
    marker = material + '.positionNode = Fn(() => {'
    start = src.index(marker) + len(marker)
    end = src.index('return position;', start)
    body = src[start:end].split('//if (glow)')[0].split('vNormal.assign(')[0]
    body = body.replace("attribute(", "read(").replace('uv()', "read('uv')")
    method = f"""{material}.auditPositions = (read) => Fn(() => {{{body}
        return position;
    }})();"""
    path.write_text(src[:start-len(marker)] + method + '\n' + src[start-len(marker):])


def build(repo, temp, node):
    gpu = temp / 'chumbii-gpu'
    shutil.copytree(repo/'chumbii-gpu', gpu, ignore=shutil.ignore_patterns('node_modules'))
    (gpu/'node_modules').symlink_to(repo/'chumbii-gpu/node_modules', target_is_directory=True)
    shutil.copytree(repo/'dist',temp/'dist')
    for source, mat in [('medusaBellGeometry','material'),('medusaTentacles','MedusaTentacles.material'),
                        ('medusaOralArms','MedusaOralArms.material')]:
        instrument_surface(gpu/'src'/f'{source}.js',mat)
    pet = gpu/'pet.js'
    src = pet.read_text().replace('    await post.renderAsync();','')
    probe = Path(__file__).with_name('probe.js').read_text()
    pet.write_text("import {instancedArray,instanceIndex} from 'three/tsl';\n"+src.replace('  return draw;',probe+'\n  return draw;'))
    subprocess.run([node,'node_modules/vite/bin/vite.js','build'],cwd=gpu,check=True,stdout=subprocess.DEVNULL)
    (temp/'dist/orbit.html').write_text("""<link rel="icon" href="data:,"><style>*{margin:0}body{background:#101a24}</style><canvas></canvas>
<script type=module>
import {createTank} from './vendor/chumbii-gpu.js';
let angle=0,roll=0,age=0;
let draw=await createTank(document.querySelector('canvas'),()=>({x:120,y:120,angle,roll,age,depth:.55,
    paletteAngle:0,glow:0,previewPixels:440}));
window.advance=async(n)=>{for(let i=0;i<n;i++){age+=1/60;angle=1.05*Math.sin(age*1.7);
    roll+=.034*Math.sin(age*.71);await draw(1/60)}return audit.pose()};
</script>""")


def array(data, dtype):
    return np.frombuffer(base64.b64decode(data), dtype=dtype)


def surface(vertices, triangles):
    model=fcl.BVHModel()
    model.beginModel(len(vertices),len(triangles))
    model.addSubModel(vertices,triangles)
    model.endModel()
    return fcl.CollisionObject(model)


def examine(page, faces):
    raw=page.evaluate('audit.surfaces()')
    verts=[array(data,'<f4').reshape(-1,4)[:,:3].astype(float) for data in raw]
    if not all(np.isfinite(v).all() for v in verts):
        raise ValueError('Non-finite rendered vertex')
    objects=[surface(v,f) for v,f in zip(verts,faces)]
    collisions=[]
    for bell in (0,1):
        for tissue in (2,3):
            result=fcl.CollisionResult()
            fcl.collide(objects[bell],objects[tissue],fcl.CollisionRequest(num_max_contacts=50,enable_contact=True),result)
            if result.is_collision:
                collisions.append({'wall':['outside','inside'][bell],'tissue':['frond','filament'][tissue-2],
                                   'faces':[(c.b1,c.b2) for c in result.contacts[:6]]})
    return collisions


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def run(args):
    args.out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
        temp=Path(directory)
        build(args.repo.resolve(),temp,args.node)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=temp/'dist'))
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':440,'height':440})
        page.on('pageerror',lambda e:print(e,flush=True))
        page.on('console',lambda m:print(m.text[:1400],flush=True) if m.type=='error' else None)
        page.add_init_script(f'let seed={args.seed}; Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)')
        page.goto(f'http://127.0.0.1:{server.server_port}/orbit.html')
        page.wait_for_function('typeof advance==="function"',timeout=90000)
        faces=[array(f,'<u4').reshape(-1,3) for f in page.evaluate('audit.faces()')]
        results=[]; captured=set()
        for i in range(args.samples):
            pose=page.evaluate('advance(5)')
            collisions=examine(page,faces)
            results.append(dict(pose, collisions=collisions))
            phase=(pose['phase']-.8)%(2*math.pi)
            for label,at in [('open',0),('closing',math.pi/2),('squeeze',math.pi),('refill',math.pi*1.5)]:
                if label in captured or abs(math.atan2(math.sin(phase-at),math.cos(phase-at)))>.11:continue
                captured.add(label)
                headings=list(range(0,360,30))
                sheet=Image.new('RGB',(len(headings)*144,5*164),'#121c28')
                ink=ImageDraw.Draw(sheet)
                for row,pitch in enumerate((90,45,0,-45,-90)):
                    for col,yaw in enumerate(headings if abs(pitch)<90 else [0]):
                        encoded=page.evaluate('([yaw,pitch])=>audit.view(yaw,pitch)',[yaw,pitch])
                        im=Image.open(BytesIO(base64.b64decode(encoded))).convert('RGB')
                        if max(im.convert('L').getextrema())<20:
                            raise RuntimeError(f'Empty render at {label}, elevation {pitch}, azimuth {yaw}')
                        im.save(args.out/f'{label}_{pitch}_{yaw}.jpg',quality=93)
                        sheet.paste(im.resize((144,144),Image.Resampling.LANCZOS),(col*144,row*164))
                        ink.text((col*144+3,row*164+144),f'{pitch:+} / {yaw:03}',fill='white')
                sheet.save(args.out/f'{label}.jpg',quality=94)
        (args.out/'results.json').write_text(json.dumps(results,indent=2))
        bad=[r for r in results if r['collisions']]
        print('Pose samples:',len(results),'intersecting poses:',len(bad),'captured:',sorted(captured),flush=True)
        if bad: print('First intersection:',bad[0],flush=True)
        browser.close();server.shutdown()
        if bad or len(captured)!=4: raise SystemExit(1)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('repo',type=Path);parser.add_argument('out',type=Path)
    parser.add_argument('--seed',type=int,default=982451653)
    parser.add_argument('--node',default=str(Path(playwright.__file__).parent/'driver/node'));parser.add_argument('--samples',type=int,default=100)
    run(parser.parse_args())
