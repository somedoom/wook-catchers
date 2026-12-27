"""Visit the real tank, including a failed WebGPU submission on supported hosts."""
from math import cos, sin, pi
from pathlib import Path
from functools import partial
from threading import Thread
import sys

from playwright.sync_api import sync_playwright
from tank_bench import PreviewServer, Quiet

# Expose a read-only pose summary in this page only. The only mutation is a
# deliberate render failure, after checking the accelerated path actually ran.
OBSERVER = """
let draws = 0;
window.tankState = () => ({
    age:pet.age, held:!!contact, roll:twirl?.sign || 0, burst:!!pet.burst,
    parked:!!parked, volume:!volume.hidden, draws, depth,
    finite:[pet.angle,pet.x,pet.y,pet.r,pet.roll,pet.vx,pet.vy].every(Number.isFinite) &&
      pet.arms.every(arm=>arm.nodes.every(p=>[p.x,p.y,p.px,p.py].every(Number.isFinite)))
});
window.rejectOneFrame = () => {
    if (volume.hidden || !parked) throw Error('No 3D frame has been drawn');
    drawVolume = async () => { throw Error('test submission failure'); };
};
window.bellTarget = () => {
  for(let r=0;r<44;r+=4){
    for(let angle=0;angle<2*Math.PI;angle+=.45){
      const p={x:pet.x+r*Math.cos(angle),y:pet.y+r*Math.sin(angle)};
      if(Math.hypot(p.x-120,p.y-120)<100 && hitsBell(p)) return [p.x,p.y];
    }
  }
  return null;
};
"""


def check_tank_controls(browser, url, gpu=False, width=390):
    with browser.new_context(viewport={'width':width,'height':850}, has_touch=True) as context:
        page=context.new_page()
        errors, messages=[], []
        page.on('pageerror', lambda e:errors.append(str(e)))
        page.on('console',lambda msg: messages.append(msg.text) if msg.type=='warning' else None)
        if not gpu:
            page.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")
        page.add_init_script("""let seed=18817;
          Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)""")

        def observe(route):
            body=route.fetch().text()
            marker='ctx.drawImage(layer,0,0,240,240);'
            assert body.count(marker)==1
            # Declare draws before the automatic #chumbii visit can paint.
            route.fulfill(content_type='text/javascript',
                          body=OBSERVER+body.replace(marker,marker+' draws++;'))
        page.route('**/chumbii.js*',observe)
        page.goto(url)
        page.locator('#visitChumbii').click()
        page.locator('#petGlass').wait_for()
        if gpu:
            page.wait_for_function('tankState().parked && tankState().volume',timeout=40000)
        else:
            page.wait_for_function('tankState().draws>5')
        state=lambda:page.evaluate('tankState()')
        initial=state()
        assert initial['finite'] and initial['volume']==gpu, initial
        box=page.locator('#petGlass').bounding_box()

        def point(x,y):
            return (box['x']+box['width']*x/240,box['y']+box['height']*y/240)
        # A real double touch on the animated bell, not just the canvas centre.
        page.wait_for_function('bellTarget()!==null')
        xy=point(*page.evaluate('bellTarget()'))
        page.touchscreen.tap(*xy)
        page.touchscreen.tap(*xy)
        page.wait_for_function('tankState().burst',timeout=2500)
        for sign in [1,-1]:
            page.mouse.move(*point(61,89))
            page.mouse.down()
            page.wait_for_function('tankState().held')
            page.wait_for_timeout(220)
            page.mouse.move(*point(160,120),steps=7)
            assert state()['roll']==0
            for k in range(1,25):
                a=sign*k*pi/12
                page.mouse.move(*point(124+36*cos(a),120+36*sin(a)))
            rolled=state()
            assert rolled['roll']==sign and rolled['finite'], rolled
            page.mouse.up()
            page.wait_for_function('!tankState().held && !tankState().roll',timeout=6500)
            if gpu and sign==1:
                before=state()
                assert before['parked'] and before['draws']==initial['draws'],before
                page.evaluate('rejectOneFrame()')
                page.wait_for_function('n=>!tankState().volume && !tankState().parked && tankState().draws>=n+4',
                                       arg=before['draws'])
                assert any('test submission failure' in m for m in messages),messages
            # Exercise a real Canvas read after recovery. Transparent or flat
            # fallback frames must fail even if the drawing call counter rose.
            assert page.locator('#petGlass').evaluate("""g=>{
              const data=g.getContext('2d').getImageData(0,0,g.width,g.height).data;
              let lit=0,bright=0;
              for(let i=0;i<data.length;i+=4){
                if(data[i+3] && data[i+2]>12)lit++;
                if(data[i]+data[i+1]+data[i+2]>340)bright++;
              }
              return lit>data.length*.07 && bright>40;
            }""")
        final=state()
        assert final['finite'] and not final['held'] and final['age']>initial['age']+1,final
        page.locator('#petCall').click()
        page.locator('#petTank [aria-label="Return to Studio"]').click()
        page.locator('#petTank').wait_for(state='hidden')
        page.locator('#visitChumbii').click()
        page.wait_for_function('t=>tankState().age>t+.08',arg=final['age'])
        assert state()['finite'] and not errors,errors
        print('PASS tank double touch, drag, both roll exits, re-entry,',
              'WebGPU recovery' if gpu else 'Canvas',width,flush=True)


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    with PreviewServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'dist'))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(channel='chrome')
        for width in [390,1280]:
            check_tank_controls(browser,f'http://127.0.0.1:{server.server_port}/','--gpu' in sys.argv,width)
        browser.close()
        server.shutdown()
