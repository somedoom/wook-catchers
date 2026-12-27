"""Exercise both games on this checkout. Optional Chrome draw/cadence comparison."""
import argparse
import base64
import csv
from functools import partial
from math import cos, sin, tau
from pathlib import Path
import statistics
import subprocess
from threading import Thread

from playwright.sync_api import sync_playwright

from input_interruptions import interrupt
from release import QuietHandler, StudioServer, check_preset_pages

ROOT = Path(__file__).resolve().parents[1]
BASE = '7192a4d5ea7cf4401cd92afa0835f511ada86cda'
FREEZE = """
window.requestAnimationFrame=fn=>{window.advanceFrame=fn;return 1}
window.crypto.getRandomValues=xs=>{xs.fill(17641);return xs}
window.frame=0
window.run=(n=1)=>{while(n-->0)advanceFrame(1000+1000*(frame++)/60)}
"""
NO_WEBGL = """
const original=HTMLCanvasElement.prototype.getContext
HTMLCanvasElement.prototype.getContext=function(name,...args){
 return name.startsWith('webgl')?null:original.call(this,name,...args)
}
"""


# Model a browser which rejects the accelerated context but can still run
# software WebGL. Keep the full simulation and colour shader for the test.
SOFTWARE = """
const original=HTMLCanvasElement.prototype.getContext
HTMLCanvasElement.prototype.getContext=function(name,...args){
 if(name==='webgl'&&args[0]?.failIfMajorPerformanceCaveat)return null
 return original.call(this,name,...args)
}
"""


def pointing(page, centre=False):
    box = page.locator('canvas').bounding_box()
    width = box['width']
    offset = width / 2 if centre else 0

    def aim(x, y):
        return (box['x'] + offset + x*width/240, box['y'] + offset + y*width/240)
    return aim


def serpent(page, url):
    page.goto(url+'ouroboros.html')
    page.evaluate('run(7)')
    aim = pointing(page, True)
    x, y = page.evaluate('[chain[0].x,chain[0].y]')
    for signal in ('blur','hidden'):
        page.mouse.move(*aim(x+1, y))
        page.mouse.down()
        assert page.evaluate("state==='pull'&&finger!==null&&!grip.auto")
        interrupt(page, signal)
        assert page.evaluate("state==='idle'&&finger===null&&!grip"), signal
        page.mouse.up()
    page.mouse.move(*aim(x+1, y))
    page.mouse.down()
    page.evaluate('run()')
    assert page.evaluate("state==='pull'&&!grip.auto")
    page.mouse.move(*aim(x*.62, y*.62), steps=7)
    assert page.evaluate("state==='pull'&&grip.auto&&!!grip.steer")
    page.mouse.up()
    page.evaluate("()=>{for(let i=0;i<120&&state==='pull';i++)run();run(6)}")
    assert page.evaluate("state==='play'&&points>0&&topScore>=points")
    page.mouse.move(*aim(-36, 18))
    page.mouse.down()
    page.mouse.move(*aim(-42, 36), steps=3)
    page.evaluate("run(2)")
    assert page.evaluate("target&&target.x< -41&&target.y>35")
    page.evaluate("cv.dispatchEvent(new PointerEvent('pointercancel',{pointerId:finger}))")
    assert page.evaluate("!target&&finger===null")
    page.mouse.up()
    page.keyboard.press("ArrowRight")
    assert page.evaluate("target.angle===0")
    page.evaluate("()=>{finish();run(201)}")
    assert page.evaluate("state==='idle'&&topScore>=1&&chain.length===140")
    print('PASS head pickup, inward pull, steering, cancellation, key turn, return and score')


GESTURES = """()=>{
 let compact=0,invalid=0,valid=0
 for(let n=0;n<24;n++)for(let kind=0;kind<6;kind++){
  const h={},r=6+n%4
  for(let j=0;j<=23;j++){
   const a=n*Math.PI/12+(n%2?-1:1)*j*2*Math.PI/23
   let x=120+1.08*r*C(a)+.51*S(3*a+n)
   let y=120+.91*r*S(a)+.62*C(4*a+n)
   if(kind===1){x=120+14*C(a);y=120+11*S(a)}
   if(kind===2)y=120+7*S(2*a)
   if(kind===3)y=120+.27*r*S(a)
   if(kind===4&&j>13)break
   if(kind===5){x=120+j;y=120+j*.19}
   if(!j){h.startX=x;h.startY=y}
   else trace(h,x,y)
  }
  if(h.loop)trace(h,...h.loop.at(-1),true)
  if(h.cast){
   if(kind===0)compact++
   else if(kind===1)valid++
   else invalid++
  }
 }
 return [compact,valid,invalid]
}"""


def orbit(page, url):
    page.goto(url+'orbit.html')
    page.evaluate('run(4)')
    aim = pointing(page)
    count = page.evaluate(GESTURES)
    assert count[0] >= 22 and count[1:] == [24, 0], count
    x, y = page.evaluate("""()=>{
      for(let x=41;x<188;x+=7)for(let y=45;y<195;y+=7)
       if(H(x-120,y-120)<97&&!nearest(x,y,28)&&!selectPlanet(x+7,y)&&
          !bodies.some(p=>p.star&&H(x-p.x,y-p.y)<30))return [x,y]
    }""")

    for signal in ('blur','hidden'):
        page.mouse.move(*aim(x+7, y))
        page.mouse.down()
        assert page.evaluate("contacts.size===1&&!!press")
        interrupt(page, signal)
        assert page.evaluate("contacts.size===0&&!hand&&!press&&!pending&&!hole"), signal
        page.mouse.up()

    def circle(x, y, r):
        page.mouse.move(*aim(x+r, y))
        page.mouse.down()
        for i in range(1, 18):
            a = i*tau/17
            page.mouse.move(*aim(x+r*cos(a), y+r*sin(a)))
        page.evaluate('run()')
        assert page.evaluate('hand?.cast&&!hole')
    circle(x, y, 7)
    assert 'black hole' in page.locator('#physics').inner_text()
    page.mouse.move(*aim(x, y))
    page.mouse.up()
    assert page.evaluate('!hand&&!hole')
    circle(x, y, 7)
    page.mouse.up()
    assert page.evaluate('!!hole&&!hole.gate')
    page.evaluate('hole=null')
    x, y = page.evaluate("""()=>{
       let g=islands.find(g=>!selectPlanet(g.x+7,g.y)&&H(g.x,g.y)>35)
       return [g.x,g.y]
    }""")
    circle(x, y, 7)
    assert 'passage' in page.locator('#physics').inner_text()
    page.mouse.up()
    assert page.evaluate('!!hole?.gate')
    page.evaluate("()=>{hole=null;fly(islands[0]);transit.start=1000+frame*1000/60;run(242)}")
    assert page.evaluate("!home&&!transit&&planets.length>0")
    print('PASS compact rings, normal ellipses and invalid gestures', count,
          'plus open sky, cancel, linked capture and live arrival')


def stage(page, url):
    page.goto(url+'orbit.html')
    for game in ('orbit', 'ouroboros'):
        page.set_content(f"""<script>window.received=0;
         onmessage=e=>{{if(e.origin===location.origin&&e.data.type==='wook-input')received++}}
         </script><iframe style="position:fixed;inset:0;border:none;width:100%;height:100%"
         src="{game}.html?stage=1"></iframe>""")
        child = page.frames[-1]
        child.locator('canvas').wait_for()
        child.evaluate('run(2)')
        assert not child.locator('footer').is_visible()
        for w, h in ((390, 844), (850, 480)):
            page.set_viewport_size(dict(width=w, height=h))
            box = child.locator('canvas').bounding_box()
            assert abs(box['width']-min(w, h)) < 1 and abs(box['height']-min(w, h)) < 1, box
        page.mouse.click(w/2, h/2)
        page.wait_for_function('received===1', polling=10, timeout=1000)
    print('PASS stage dimensions, hidden controls and parent notification')


def verified(browser, url):
    errors = []
    studio = browser.new_page(viewport=dict(width=1440, height=980))
    studio.goto(url)
    studio.locator(".material").first.wait_for()
    check_preset_pages(studio)
    studio.close()
    print('PASS Studio launch, standalone controls and fit')
    for width in [390, 1180]:
        page = browser.new_page(viewport=dict(width=width, height=844))
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script(FREEZE)
        serpent(page, url)
        orbit(page, url)
        if width == 1180:
            stage(page, url)
        page.close()
    page = browser.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(FREEZE+SOFTWARE)
    orbit(page,url)
    assert page.evaluate("""()=>{
      const gl=cosmos.getContext('webgl')
      if(!gl||!skyPaint||cv.width!==720||cv.height!==720)return false
      const viewport=gl.getParameter(gl.VIEWPORT)
      return gl.drawingBufferWidth===240&&gl.drawingBufferHeight===240&&
             viewport[2]===240&&viewport[3]===240&&
             c.getImageData(0,0,720,720).data.some((v,i)=>i%4!==3&&v>160)
    }""")
    page.close()
    print('PASS software sky, 720 px output and live flight')
    page = browser.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(FREEZE+NO_WEBGL)
    page.goto(url+'orbit.html')
    page.evaluate("()=>{run(20);fly(islands[0]);transit.start=1000+frame*1000/60;run(242)}")
    assert page.evaluate('!skyPaint&&!home&&!transit&&!!planets.length')
    assert not errors, errors
    print('PASS Canvas-only flight and landing')


def baseline(page, game):
    file = game + '.html'
    data = subprocess.check_output(['git', '-C', ROOT, 'show', BASE+':dist/'+file])
    page.route('**/'+file, lambda route: route.fulfill(content_type='text/html', body=data))


def median(rows):
    return round(statistics.median(rows), 3)


MEASURE = """n=>{
 const draw=[],sync=[],q=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 q.canvas.width=q.canvas.height=720
 let sum=0
 for(let j=0;j<n;j++){
  const a=performance.now();run()
  const end=performance.now()
  q.drawImage(cv,0,0)
  sum+=q.getImageData(0,0,720,720).data[4*(360*720+340)+1]
  sync.push(performance.now()-a);draw.push(end-a)
 }
 return {draw,sync,sum}
}"""


def workload(page, game):
    data, frames = {}, []
    def capture(name, n=60):
        data[name] = page.evaluate(MEASURE, n)
        frames.append(page.evaluate("cv.toDataURL()"))
    page.evaluate('run(50)')
    capture('home')
    if game == 'orbit':
        page.evaluate("""()=>{
         const obj=planets[5]
         selectBody(obj);hand={obj,vx:0,vy:0,path:21,dir:1}
         obj.heat=1;obj.vx=obj.vy=0;run(18)
        }""")
        capture('grip', 32)
        page.evaluate("()=>{hand=null;let g=islands[2];openHole(g.x,g.y,20,1,g);hole.start=t-.8;run()}")
        capture('passage', 12)
        page.evaluate("()=>{fly(islands[0]);transit.start=1000+frame*1000/60-600;run(2)}")
        capture('travel', 40)
    else:
        page.evaluate('play()')
        capture('pull', 36)
        capture('swim')
        page.evaluate('()=>{for(let i=0;i<90;i++){target=food;run()}}')
        capture('play')
    return data, frames


SHEET = """async frames=>{
 const scale=420,out=document.createElement('canvas'),q=out.getContext('2d')
 out.width=4*scale;out.height=2*scale;q.fillStyle='#08091b';q.fillRect(0,0,out.width,out.height)
 for(let i=0;i<frames.length;i++){
  const source=new Image();source.src=frames[i];await source.decode()
  const x=(i%4)*scale,y=i<4?0:scale
  q.save();q.beginPath();q.arc(x+scale/2,y+scale/2,scale/2-3,0,2*Math.PI);q.clip()
  q.imageSmoothingQuality='high';q.drawImage(source,x,y,scale,scale);q.restore()
 }
 return out.toDataURL().split(',')[1]
}"""


def cadence(browser, url, game, old):
    page = browser.new_page(viewport=dict(width=1180, height=800))
    if old:
        baseline(page, game)
    page.goto(url+game+'.html')
    measured = page.evaluate("""()=>new Promise(resolve=>{
      const samples=[]
      function sample(stamp){
       samples.push(stamp)
       if(samples.length<141)requestAnimationFrame(sample)
       else resolve(120000/(samples[140]-samples[20]))
      }
      requestAnimationFrame(sample)
    })""")
    page.close()
    return round(measured, 1)


def compare(browser, url, folder):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder/'studio-draw.csv').open('w', newline='') as out:
        writer = csv.writer(out)
        writer.writerow(['game','phase','frames_each','old_js_mean_ms','new_js_mean_ms','js_ratio',
                         'old_sync_median_ms','new_sync_median_ms','sync_ratio','old_idle_hz','new_idle_hz'])
        for game in ('orbit', 'ouroboros'):
            shots, values = {}, {}
            hz = [cadence(browser, url, game, old) for old in [True,False]]
            for old in [True, False, False, True, True, False]:
                page = browser.new_page(viewport=dict(width=1180, height=800))
                page.add_init_script(FREEZE)
                if old:
                    baseline(page, game)
                page.goto(url+game+'.html')
                data, shots[old] = workload(page, game)
                for phase, row in data.items():
                    assert row['sum']>0
                    for metric in ('draw','sync'):
                        values.setdefault((old,phase,metric),[]).extend(row[metric])
                if old:
                    page.close()
                else:
                    sheet = page.evaluate(SHEET, shots[True]+shots[False])
                    (folder/f'studio-{game}.png').write_bytes(base64.b64decode(sheet))
                    page.close()
            for phase in data:
                get = lambda key, fn: [fn(values[old,phase,key]) for old in (True,False)]
                draw = get('draw', lambda v: round(statistics.mean(v),4))
                sync = get('sync', median)
                row = [game,phase,len(values[True,phase,'sync']),*draw,round(draw[0]/draw[1],2),
                       *sync,round(sync[0]/sync[1],2),*(hz if phase=='home' else ['',''])]
                writer.writerow(row)
                print(*row, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', type=Path)
    args = parser.parse_args()
    with StudioServer(('127.0.0.1',0), partial(QuietHandler,directory=ROOT/'dist')) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            chrome = pw.chromium.launch(channel='chrome')
            url = f'http://127.0.0.1:{server.server_port}/'
            print('Chrome', chrome.version)
            verified(chrome,url)
            if args.capture:
                compare(chrome,url,args.capture)
            chrome.close()
        server.shutdown()
