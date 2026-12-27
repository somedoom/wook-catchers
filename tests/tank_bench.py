"""Profile actual Studio frames. Uses a loopback-only test page and untouched shaders.

Usage: python -B tests/tank_bench.py dist /tmp/tank-results
A new browser context per run. The measured time is the interval between actual
successful draw submissions, distinct from the CPU-only simulation measurement.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import sys

from playwright.sync_api import sync_playwright


class PreviewServer(ThreadingHTTPServer):
    request_queue_size = 128


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


# Measure fixed work as well as the naturally paced tank. This lives only in
# the response to the test browser and runs after the module has initialized.
PROBE = """
const submitted = [];
window.tankSample = async (count) => {
  submitted.length = 0;
  const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
  for(let t=0; submitted.length<count && t<450; t++) await pause(32);
  if(submitted.length<count)throw Error('Not enough tank frames: '+submitted.length);
  const intervals=submitted.slice(1,count).map((t,i)=>t-submitted[i]);
  const sorted=intervals.slice().sort((a,b)=>a-b);
  const visible=!volume.hidden;
  return {renderer:visible?'WebGPU':'Canvas', n:intervals.length,
    pixels:glass.width, fps:1000*intervals.length/intervals.reduce((s,v)=>s+v,0),
    medianMs:sorted[sorted.length>>1], p95Ms:sorted[Math.floor(.95*sorted.length)]};
};
// Run this last. Advancing time without drawing changes the pose.
window.stepCost = () => {
  const cost=[];
  for(let pass=0;pass<11;pass++){
    const start=performance.now();
    for(let i=0;i<80;i++)step();
    cost.push((performance.now()-start)/80);
  }
  if(!Number.isFinite(pet.x+pet.y+pet.angle+pet.age))throw Error('non-finite pose');
  return cost.sort((a,b)=>a-b)[5];
};
"""


def sample(page, url, gpu, size, folder, count):
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.on('console',lambda msg: print(msg.text[:650],flush=True)
            if msg.type == 'error' or '2D tank.' in msg.text else None)
    page.add_init_script("""let seed=982451653;
        Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)""")
    if not gpu:
        page.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")

    def monitor(route):
        script = route.fetch().text()
        gpu_end = 'volume.hidden = false;'
        fallback_end = 'ctx.drawImage(layer,0,0,240,240);'
        for marker in (gpu_end, fallback_end):
            assert script.count(marker)==1,marker
            script=script.replace(marker,marker+' submitted.push(performance.now());')
        route.fulfill(content_type='text/javascript',body=script+'\n'+PROBE)

    page.route('**/chumbii.js*',monitor)
    page.goto(url)
    page.locator('#visitChumbii').click()
    page.locator('#petGlass').wait_for()
    if gpu:
        page.locator('#petVolume').wait_for(timeout=40000)
    page.wait_for_timeout(1250)
    box=page.locator('#petGlass').bounding_box()
    client=page.context.new_cdp_session(page)
    def touch(kind,x=.5,y=.5):
        points=[] if kind=='touchEnd' else [{'x':box['x']+x*box['width'],'y':box['y']+y*box['height']}]
        client.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':points})
    touch('touchStart',.69,.39)
    page.wait_for_timeout(320)
    name=('gpu' if gpu else 'canvas')+'-'+str(size)
    page.locator('#petLens').screenshot(path=folder/(name+'-hold.png'))
    touch('touchMove',.42,.42)
    result=page.evaluate('n=>tankSample(n)',count)
    touch('touchEnd')
    page.wait_for_timeout(200)
    page.locator('#petLens').screenshot(path=folder/(name+'-coast.png'))
    result['simulationMs']=page.evaluate('stepCost()')
    assert not errors,errors
    assert result['renderer']==('WebGPU' if gpu else 'Canvas')
    print(name,result,flush=True)
    return result


def run(dist,folder,count):
    folder.mkdir(exist_ok=True,parents=True)
    saved={}
    with PreviewServer(('127.0.0.1',0),partial(Quiet,directory=str(dist))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(channel='chrome')
        for size in [1280,390]:
            for gpu in (True,False):
                ctx=browser.new_context(has_touch=True,viewport={'width':size,'height':850})
                page=ctx.new_page()
                name=('gpu' if gpu else 'canvas')+'-'+str(size)
                saved[name]=sample(page,f'http://127.0.0.1:{server.server_port}/',gpu,size,folder,count)
                (folder/'results.json').write_text(json.dumps(saved,indent=2)+'\n')
                ctx.close()
        browser.close()
        server.shutdown()


if __name__=='__main__':
    run(Path(sys.argv[1]).resolve(),Path(sys.argv[2]),int(sys.argv[3]) if len(sys.argv)>3 else 150)
