"""Replay the Showcase paint gestures. Optional raw frames, no FPS inference."""
from pathlib import Path
from functools import partial
from threading import Thread
import argparse
import base64
import json

from playwright.sync_api import sync_playwright
from tank_bench import PreviewServer, Quiet

ROOT = Path(__file__).resolve().parents[1]

CLOCK = """let next=0,ms=0;
const queue=new Map();
performance.now=()=>ms;
window.requestAnimationFrame=fn=>{queue.set(++next,fn);return next};
window.cancelAnimationFrame=id=>queue.delete(id);
window.step=(n=1)=>{
 for(let i=0;i<n;i++){
  ms+=1000/60;
  const call=[...queue.values()];queue.clear();
  for(const fn of call) fn(ms);
 }
};"""

DRIVE = """({count,film,check})=>{
 const canvas=document.getElementById('screen'),ctx=canvas.getContext('2d');
 const result=[];
 for(let i=0;i<count;i++){
  step(2);
  if(!film&&!check)continue;
  if(film||check.includes(i)){
   const data=ctx.getImageData(0,0,240,240).data;
   let light=0,hash=0;
   for(let j=0;j<data.length;j+=4){
    const v=data[j]+data[j+1]+data[j+2];
    if(v>60)light++;
    hash=31*hash+v|0;
   }
   result.push({light,hash,image:film?canvas.toDataURL().split(',')[1]:null});
  }
 }
 return result;
}"""


def exercise(browser,url,folder,keys):
    page=browser.new_page(viewport={'width':480,'height':480},reduced_motion='no-preference')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url+'show.html')
    scenes=page.evaluate("async()=> (await import('./collection.js')).collection.filter(p=>p.material!==undefined)")
    assert len(scenes)==22 and len(set(p['key'] for p in scenes))==22
    if folder:
        folder.mkdir(parents=True,exist_ok=True)
        (folder/'items.json').write_text(json.dumps(scenes,indent=2))
    page.add_init_script(CLOCK)
    for scene in scenes:
        key=scene['key']
        if keys and key not in keys:
            continue
        assert 'demo=1' in scene['src'] and 'demo=' not in scene['link']
        page.goto(url+scene['src'],wait_until='networkidle')
        rows=[]
        output=(folder/(key+'.pngs')).open('wb') if folder else None
        try:
            for block in range(15):
                sample=page.evaluate(DRIVE,dict(count=30,film=bool(folder),check=[10,29]))
                if folder:
                    for row in sample:
                        data=base64.b64decode(row.pop('image'))
                        output.write(data)
                        if (30*block+len(rows)%30) in (15,86,181,263,375,420):
                            (folder/f'{key}-{len(rows):03}.png').write_bytes(data)
                        rows.append(row)
                else:
                    rows.extend(sample)
            assert len(set(v['hash'] for v in rows))>=4, key
            assert max(v['light'] for v in rows)>250, key
            assert min(v['light'] for v in rows)>30, (key,'black frame',rows)
            assert not errors,errors
            print(key,len(rows),'frames sampled, lit pixels',min(v['light'] for v in rows),
                  max(v['light'] for v in rows),flush=True)
        finally:
            if output:
                output.close()
    page.close()


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--capture',type=Path)
    cli.add_argument('keys',nargs='*')
    args=cli.parse_args()
    with PreviewServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'dist'))) as server, sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=p.chromium.launch(channel='chrome')
        exercise(browser,f'http://127.0.0.1:{server.server_port}/',args.capture,args.keys)
        browser.close()
        server.shutdown()
