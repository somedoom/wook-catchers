"""Exercise each lens in the real show and the standalone live players."""
from pathlib import Path
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
from input_interruptions import check_interrupted_drag
from tank_bench import PreviewServer, Quiet

# Work in the child document. Inspect the real backing store without treating
# the colour of the showcase rim or the thumbnail as part of a scene.
ACTIVE="""key=>{
 const frame=document.querySelector('#lens iframe.ready:not([inert])');
 if (!frame || location.hash!=='#'+key || document.querySelector('#lens').ariaBusy!=='false')return false;
 const d=frame.contentDocument;
 if(!d)return false;
 const c=key==='chumbii'?d.querySelector('#petGlass'):
     [...d.querySelectorAll('canvas')].find(c=>c.getBoundingClientRect().width>160);
 if(!c || c.width<240 || c.height<240)return false;
 const box=c.getBoundingClientRect(),w=frame.contentWindow;
 if(Math.abs(box.width-box.height)>1||box.width<Math.min(w.innerWidth,w.innerHeight)-3)return false;
 const ctx=c.getContext('2d');
 if(!ctx)return false;
 const px=ctx.getImageData(0,0,c.width,c.height).data;
 let n=0;
 for(let i=0;i<px.length;i+=64)if(px[i]+px[i+1]+px[i+2]>115 && px[i+3]>64)n++;
 return n>12;
}"""


def check_opening(browser, url):
    """An iframe can fire load with the right canvas size but no game yet."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    problems = []
    page.on('pageerror', lambda e: problems.append(str(e)))
    page.set_default_timeout(12000)
    page.add_init_script("""if(self===top){
      const real=window.setTimeout.bind(window);
      window.setTimeout=(fn,ms,...args)=>real(fn,ms===8000?2200:ms,...args);
    }""")
    page.goto(url+'show.html#nightshift')
    page.wait_for_function(ACTIVE, arg='nightshift')
    old = page.locator('#lens iframe.ready').element_handle()
    # Delay a successful paint, then simulate an interrupted load by never
    # marking the next canvas ready. No network is needed for these responses.
    placeholder = '<body><canvas width="240" height="240" style="width:100%"></canvas></body>'
    page.route('**/encore.html?*', lambda r: r.fulfill(status=200,content_type='text/html',body=placeholder))
    page.locator('#next').click()
    frame = page.locator('#lens iframe').last.element_handle().content_frame()
    frame.wait_for_selector('canvas')
    frame.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
    assert page.locator('#lens').get_attribute('aria-busy')=='true'
    assert old.evaluate("f=>f.isConnected&&f.inert&&f.classList.contains('ready')")
    frame.evaluate("document.body.dataset.ready='papersun'")
    page.wait_for_function("document.getElementById('lens').ariaBusy==='false'")
    page.wait_for_function("f=>!f.isConnected", arg=old)
    committed = page.locator('#lens iframe.ready').element_handle()
    page.locator('#next').click()
    page.wait_for_function("location.hash==='#papersun'&&document.getElementById('lens').ariaBusy==='false'")
    assert committed.evaluate("f=>f.isConnected&&!f.inert&&f.classList.contains('ready')")
    assert page.locator('#lens iframe').count()==1
    # Remove the mock and load the real scene from the menu again.
    page.unroute('**/encore.html?*')
    page.locator('#next').click()
    page.wait_for_function(ACTIVE, arg='quicksilver')
    # In the automatic tour the first piece can also fail, with no old lens.
    page.route('**/encore.html?*scene=nightshift', lambda r:
               r.fulfill(status=200,content_type='text/html',body=placeholder))
    page.goto(url+'show.html?tour=1#nightshift')
    page.wait_for_function(ACTIVE, arg='papersun')
    assert page.locator('#tour').get_attribute('aria-pressed')=='true'
    page.close()
    assert not problems,problems
    print('PASS slow start, interrupted scene, last good lens, retry and automatic skip',flush=True)


def check_booth(browser,url,real_time=False):
    page=browser.new_page(viewport={'width':1120,'height':768})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    if not real_time:
        # Shorten only the booth's 45 second timeout. Let each scene run
        # against real animation time, and leave the normal tour unchanged.
        page.add_init_script("""if(self===top){
          const real=window.setTimeout.bind(window);
          window.setTimeout=(fn,ms,...a)=>real(fn,ms===45000?850:ms,...a);
        }""")
    page.goto(url+'show.html?booth=1#nightshift')
    q=page.locator
    q('#lens[aria-busy=false] iframe.ready').wait_for()
    q('#tour[aria-pressed=true]').wait_for()
    box=q('#lens').bounding_box()
    page.mouse.move(box['x']+box['width']*.76,box['y']+box['height']*.49)
    page.mouse.down()
    q('#tour[aria-pressed=false]').wait_for()
    assert q('#tour').inner_text().strip()=='Resume tour'
    page.wait_for_timeout(46000 if real_time else 1200)
    assert page.url.endswith('#nightshift')
    page.mouse.up()
    page.wait_for_function("location.hash==='#papersun'",timeout=53000 if real_time else 5500)
    q('#lens[aria-busy=false] iframe.ready:not([inert])').wait_for()
    q('#tour[aria-pressed=true]').click()
    assert q('#tour').inner_text().strip()=='Play tour'
    page.mouse.click(box['x']+box['width']*.46,box['y']+box['height']*.44)
    page.wait_for_timeout(1200)
    assert page.url.endswith('#papersun') and q('#tour').get_attribute('aria-pressed')=='false'
    q('#tour').click()
    q('#tour[aria-pressed=true]').wait_for()
    if not real_time:
        # Force a queued down on the retiring lens before its replacement loads.
        # Its release may never reach the host. The quiet timeout must still run.
        page.evaluate("""()=>{
          const old=document.querySelector('#lens iframe.ready:not([inert])');
          document.querySelector('#restart').click();
          old.contentWindow.dispatchEvent(new PointerEvent('pointerdown',{pointerId:87}));
        }""")
        page.wait_for_function("location.hash==='#quicksilver'",timeout=5500)
        q('#tour[aria-pressed=true]').wait_for()
    assert not errors,errors
    page.close()
    print('PASS unattended tour, hold, release, automatic return and manual pause',flush=True)


def check_show(browser,url,total=29,folder=None,automatic=False):
    page=browser.new_page(viewport={'width':1440,'height':900},has_touch=True)
    page.set_default_timeout(12000)
    errors=[]
    # The 3D renderer has its own on-GPU test. Force Canvas here so CI can
    # read the same lens on machines with and without WebGPU.
    page.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined})")
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.goto(url+'show.html?tour=1#nightshift')
    q=page.locator
    pieces=page.evaluate("async()=> (await import('./collection.js')).collection")
    keys=[piece['key'] for piece in pieces]
    assert len(set(keys))==len(keys)==total and keys[:3]==['nightshift','papersun','quicksilver']
    assert len([x for x in pieces if 'material' in x])==22
    def live(k):
        page.wait_for_function(ACTIVE,arg=k)
        assert q('#tiles [aria-pressed=true]').get_attribute('data-key')==k
        page.wait_for_function("[...document.querySelectorAll('#tiles img')].every(i=>i.naturalWidth>=240)")
        assert not errors,errors
    def shot(name):
        if folder:
            page.wait_for_timeout(420)
            page.screenshot(path=folder/(name+'.png'),full_page=True)
    def touch():
        b=q('#lens').bounding_box()
        page.touchscreen.tap(b['x']+b['width']*.5,b['y']+b['height']*.5)
        q('#tour[aria-pressed=false]').wait_for()
    live(keys[0])
    assert q('#tour').get_attribute('aria-pressed')=='true'
    shot('opening')
    if automatic:
        page.wait_for_function("location.hash==='#papersun'",timeout=22000)
        live('papersun')
    touch()
    for index,piece in enumerate(pieces):
        k=piece['key']
        page.evaluate("k=>location.hash=k",k)
        live(k)
        assert q('#position').inner_text()==f'{index+1:02} / {total:02}'
        assert q('#title').inner_text()==piece['title']
        hint=q('#gesture').inner_text()
        assert hint==piece['hint'] and 'Tap tempo' not in hint and 'below the display' not in hint,(k,hint)
        assert q('#open').get_attribute('href')==piece['link']
        q('#tour').click()
        touch()
        if folder and k in {'glitter','snow','papersun','opal','pleat','crystal','feline'}:
            shot(k)
    q('#next').click()
    live(keys[0])
    q('#prev').click()
    live(keys[-1])
    before=q('#lens iframe.ready:not([inert])').element_handle()
    q('#restart').click()
    live(keys[-1])
    before.wait_for_element_state('hidden')
    for w,h in [(1280,750),(390,844),(320,655),(844,390)]:
        page.set_viewport_size({'width':w,'height':h})
        q('#shelves button').first.click()
        q('#tiles [data-key=nightshift]').click()
        live('nightshift')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        shot('show-'+str(w))
        q('#shelves button').nth(1).click()
        q('#tiles [data-key=glitter]').click()
        live('glitter')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        shot('desk-'+str(w))
    frame=q('#lens iframe.ready:not([inert])').element_handle().content_frame()
    check_interrupted_drag(page,frame,frame.locator('#screen'))
    q('#focus').click()
    q('body.focused').wait_for()
    live('glitter')
    q('#focus').click()
    page.wait_for_function("!document.body.classList.contains('focused')")
    assert not errors,errors
    page.close()
    print('PASS',len(keys),'lit and touchable lenses, takeover, restart, wrap, focus, four layouts',flush=True)


def check_fast_input(browser,url):
    # Send real browser input with no display tick between press and lift.
    # Log the calls into the actual module, then forward them unchanged.
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""{
      let callbacks=new Map(),n=0,t=1000;
      const log=[];
      window.requestAnimationFrame=f=>{callbacks.set(++n,f);return n};
      window.cancelAnimationFrame=id=>callbacks.delete(id);
      window.paintOnce=()=>{
        const pending=callbacks;callbacks=new Map();
        t+=20;for(const f of pending.values())f(t);
        return log.splice(0);
      };
      const instantiate=WebAssembly.instantiate;
      WebAssembly.instantiate=async(...args)=>{
        const result=await instantiate(...args);
        const api=result.instance.exports;
        return {module:result.module,instance:{exports:{...api,advance(...input){
          log.push(input.slice(0,5));
          api.advance(...input);
        }}}};
      };
    }""")
    def tick(*points):
        calls=page.evaluate('paintOnce()')
        assert len(calls)==len(points),(key,calls,points)
        assert abs(sum(r[1] for r in calls)-.02)<1e-5,(key,calls)
        for (_,_,x,y,down),(px,py,held) in zip(calls,points):
            assert abs(x-px)<1.5 and abs(y-py)<1.5 and down==held,(key,calls,points)
    for key in ['nightshift','papersun','quicksilver']:
        page.goto(url+'encore.html?size=240&scene='+key)
        page.wait_for_function("document.body.dataset.ready",polling=20)
        face=page.locator('#face')
        box=face.bounding_box()
        def at(x,y):
            return box['x']+x*box['width']/240,box['y']+y*box['height']/240
        page.evaluate('paintOnce()')
        before=face.evaluate('c=>c.toDataURL()')
        page.mouse.move(*at(58,94))
        page.mouse.down()
        page.mouse.move(*at(190,145))
        page.mouse.up()
        tick((58,94,1),(190,145,1))
        # A second tap precedes the first release tick. Do not merge them.
        page.touchscreen.tap(*at(110,76))
        tick((190,145,0),(110,76,1))
        tick((110,76,0))
        page.mouse.move(*at(95,70))
        page.mouse.down()
        tick((95,70,1))
        page.mouse.move(*at(212,125))
        page.mouse.up()
        tick((212,125,1))
        tick((212,125,0))
        assert face.evaluate('c=>c.toDataURL()')!=before
        # Losing focus cancels unsampled presses, even if the up event is lost.
        page.mouse.down()
        page.evaluate("dispatchEvent(new Event('blur'))")
        page.mouse.up()
        tick((212,125,0))
        assert not errors,errors
    # Read a full flight through the real browser controls. Visible guidance
    # follows contact, stays off stage, and never changes the canvas pixels.
    for stage in [0,1]:
        page.goto(url+f'encore.html?size=240&scene=nightshift&demo=1&stage={stage}')
        page.wait_for_function("document.body.dataset.ready",polling=20)
        lesson=page.evaluate("""stage=>{
          const face=document.querySelector('#face'), box=face.getBoundingClientRect();
          const finger=document.querySelector('#finger'), layer=document.querySelector('#lesson');
          const points=[], frames=[];
          let touches=0,last=false,worst=0;
          for(let i=0;i<763;i++){
            const sample=paintOnce().at(-1), down=!!sample[4];
            if(layer.hidden!==(!down||!!stage))throw Error('Unexpected example marker at '+i);
            if(down&&!last)touches++;
            if(down&&!stage){
              const b=finger.getBoundingClientRect();
              worst=Math.max(worst,Math.abs(b.x-box.x-box.width*sample[2]/240),
                                  Math.abs(b.y-box.y-box.height*sample[3]/240));
            }
            last=down;
            if(i%100===0)frames.push(face.toDataURL());
            if(i===750)points.push(document.querySelector('#demo').ariaPressed);
          }
          return {touches,worst,points,frames};
        }""",stage)
        assert lesson['touches']>=10 and lesson['worst']<.15 and lesson['points']==['false']
        if stage:
            assert lesson['frames']==solo, 'Guidance changed the stage image'
        else:
            solo=lesson['frames']
        assert not errors,errors
    print('PASS five-gate demo, touch alignment, automatic release and clean stage',flush=True)
    # An optional lesson chooses four real turns without teleporting.
    for route,sign in [('right',1),('left',-1)]:
        page.goto(url+'encore.html?size=240&scene=nightshift&circuit='+route)
        page.wait_for_function("document.body.dataset.ready",polling=20)
        turns=page.evaluate("""()=>{
          const hard=[],demo=document.querySelector('#demo'),key=document.querySelector('#circuit');
          let was=0;
          for(let i=0;i<910;i++){
            const sample=paintOnce().at(-1);
            const side=sample[4]&&Math.abs(sample[2]-120)===84?Math.sign(sample[2]-120):0;
            if(side&&!was)hard.push(side);
            was=side;
            if(i===815&&demo.ariaPressed!=='true')throw Error('Flight ended early');
          }
          if(demo.ariaPressed!=='false'||key.textContent!=='Fly with the dragon')
            throw Error('Flight did not release');
          return hard;
        }""")
        assert turns[:4]==[sign]*4,(route,turns)
        assert not errors,errors
    print('PASS dragon circuits by ordinary touch, left, right and automatic release',flush=True)
    page.close()
    print('PASS three players, between-frame swipe, touch re-grip, final motion, blur and elapsed time',flush=True)


def check_plays(browser,url):
    check_fast_input(browser,url)
    errors=[]
    for w,h in [(390,844),(1366,850)]:
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=True)
        page.set_default_timeout(8500)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
        for key in ['nightshift','papersun','quicksilver']:
            page.goto(url+'encore.html?size=240&scene='+key)
            q=page.locator
            q(f'body[data-ready={key}]').wait_for()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert q('nav [aria-current]').get_attribute('href').endswith('scene='+key)
            canvas=q('#face')
            assert canvas.get_attribute('width')=='240'
            assert q('#circuit').is_visible()==(key=='nightshift')
            if key=='nightshift':
                q('#circuit').tap()
                assert q('#circuit').inner_text()=='Fly a left circuit'
                assert q('#demo').get_attribute('aria-pressed')=='true'
                q('#circuit').click()
                assert q('#circuit').inner_text()=='Fly a right circuit'
                page.keyboard.press('ArrowRight')
                assert q('#demo').get_attribute('aria-pressed')=='false'
                assert q('#circuit').inner_text()=='Fly with the dragon'
                assert q('#lesson').is_hidden()
            q('#demo').click()
            q('#demo[aria-pressed=true]').wait_for()
            page.wait_for_timeout(630)
            box=canvas.bounding_box()
            x,y=box['x']+.5*box['width'],box['y']+.5*box['height']
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+.33*box['width'],y-.17*box['height'],steps=6)
            page.mouse.up()
            q('#demo[aria-pressed=false]').wait_for()
            assert q('#lesson').is_hidden()
            q('#pause').click()
            def pixels():
                return canvas.evaluate("c=>c.toDataURL()")
            still=pixels()
            page.wait_for_timeout(100)
            assert still==pixels() and q('#pause').inner_text()=='Play'
            page.keyboard.down('ArrowLeft')
            page.wait_for_timeout(125)
            page.keyboard.up('ArrowLeft')
            assert q('#pause').inner_text()=='Pause' and still!=pixels()
            q('#lcd').click()
            assert canvas.get_attribute('width') in ('480','720')
            q('#lcd').click()
            assert canvas.get_attribute('width')=='240'
            assert not errors,errors
        page.close()
    print('PASS three standalone players at phone and desktop widths, example takeover, pause and resolution',flush=True)


if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    with PreviewServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'dist'))) as server, sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=p.chromium.launch(channel='chrome')
        url=f'http://127.0.0.1:{server.server_port}/'
        check_show(browser,url)
        check_plays(browser,url)
        check_booth(browser,url)
        check_opening(browser,url)
        browser.close()
        server.shutdown()
