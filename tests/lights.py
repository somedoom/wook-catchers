"""Compare Navi in native C++ and WebAssembly at both output sizes."""
from pathlib import Path
import subprocess
import tempfile


def check_lights(browser, url):
    # Cross the millis() rollover during a drag. Continue through a tap,
    # a stationary hold, a second drag and a release into free flight.
    samples = [
        [2, (0xffffff00 + 33*i) & 0xffffffff, int(3 <= i < 21 or i == 26 or 35 <= i < 80),
         34 + 4*min(i,24) + 3*max(0,i-65), 90 + 3*max(0,i-65),
         100 if i%11==0 else 0, 500 if i>12 else 0, i*33%500]
        for i in range(99)
    ]
    # Capture complete rolls on each side. Drop tempo mid-flight.
    for side in (55, 185):
        start = len(samples)
        samples.extend([2, (0xffffff00 + 33*(start+i)) & 0xffffffff,
                        int(i in (1, 2, 8, 9)), side, 115, 85 if i%15==0 else 0,
                        500 if i<40 else 0, (i*33)%500]
                       for i in range(90))
    with tempfile.TemporaryDirectory() as tmp:
        executable = Path(tmp)/"lights"
        subprocess.run(["c++", "-std=c++11", "-O2", "-ffp-contract=off",
                        str(Path(__file__).with_name("lights.cpp")), "-o", str(executable)], check=True)
        lines = "".join(" ".join(map(str, row)) + "\n" for row in samples)
        native = subprocess.check_output([str(executable)], input=lines, text=True)
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        page.set_default_timeout(6000)
        page.goto(url)
        link = page.get_by_role("link", name="Navi", exact=True)
        assert link.get_attribute("href") == "lights.html"
        assert link.locator("img").get_attribute("src") == "assets/paint-desk/navi.svg"
        # Observe the actual preview. Its ImageData should share the module's
        # memory and be reused even after pausing, resuming and resizing.
        page.add_init_script("""{
          const check=window.naviProbe={frames:0,shared:true};
          const instantiate=WebAssembly.instantiate;
          WebAssembly.instantiate=async(...args)=>{
            const result=await instantiate(...args);
            check.memory??=result.instance.exports.memory.buffer;
            return result;
          };
          const proto=CanvasRenderingContext2D.prototype, put=proto.putImageData;
          proto.putImageData=function(image,...args){
            check.image??=image;
            check.shared&&=image===check.image && image.data.buffer===check.memory
                           && image.width===720 && image.height===720;
            check.frames++;
            return put.call(this,image,...args);
          };
        }""")
        page.goto(url + "lights.html")
        page.wait_for_function("naviProbe.frames>=2")
        page.get_by_role("heading", name="Navi").wait_for()
        assert page.title() == "Navi · Wook Studio"
        assert page.locator(".tools a").count() == 0
        values = page.evaluate("""async samples=>{
          const bytes=await (await fetch('lights.wasm')).arrayBuffer();
          const {instance:{exports:f}}=await WebAssembly.instantiate(bytes);
          // Run each path alone so both clocks must advance on their own.
          function renderFrames(render,Type,size){
            f.select_scene(2);
            return samples.map(([,t,down,x,y,pulse,period,age],i)=>{
              f.touch(down,x,y);
              f.listen(pulse/100,period,age);
              const ptr=render(t), pixels=new Type(f.memory.buffer,ptr,size*size);
              if(i===0 && size===720){
                if(pixels.some(p=>(p>>>24)!==255))throw Error("Missing alpha");
                let detail=0;
                for(let y=0;y<720;y+=3)for(let x=0;x<720;x+=3)
                  if(pixels[y*720+x]!==pixels[y*720+x+1])detail++;
                if(detail<1000)throw Error("Expected independently sampled pixels");
              }
              let sum=2166136261;
              for(let j=0;j<pixels.length;j++)sum=Math.imul(sum^pixels[j],16777619);
              return sum>>>0;
            });
          }
          return [renderFrames(f.render,Uint16Array,240),
                  renderFrames(f.renderHD,Uint32Array,720)];
        }""", samples)
        expected = [tuple(map(int, row.split())) for row in native.splitlines()]
        assert list(zip(*values)) == expected, "Navi frame mismatch between C++ and WebAssembly"
        for sequence in values:
            assert len(set(sequence)) == len(samples), "Repeated or missing Navi frame"
        screen = page.locator("canvas")
        for width, height in ((390, 844), (320, 640), (1180, 800)):
            page.set_viewport_size(dict(width=width, height=height))
            if width == 1180:
                page.goto(url + "lights.html#navi")
                page.reload()
            page.wait_for_function("naviProbe.frames>=2 && !document.querySelector('#mic').disabled")
            assert page.evaluate("naviProbe.shared")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight")
            assert screen.evaluate("c=>c.width===720&&c.height===720")
            assert page.locator("#mic").is_visible()
            box = screen.bounding_box()
            x, y = box["x"] + box["width"]*60.5/240, box["y"] + box["height"]*120.5/240
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x + box["width"]*.5, y, steps=4)
            page.wait_for_function("""()=>{
              const c=document.querySelector('canvas');
              const [r,g,b]=c.getContext('2d').getImageData(3*180+1,3*120+1,1,1).data;
              return r===255 && g===255 && b>=230;
            }""")
            page.mouse.up()
            page.get_by_role("button", name="Pause").click()
            assert page.get_by_role("button", name="Play").is_visible()
            screen.press("Space")
            page.get_by_role("button", name="Pause").wait_for()
        check_navi_motion(page)
        check_mic(page)
        assert page.evaluate("naviProbe.shared")
        assert not errors, errors
    finally:
        page.close()
    print("PASS Navi launcher, 279 C++/WASM frames at 240 and 720, shared ImageData, touch, resume, layouts and mock mic shutdown", flush=True)


def check_mic(page):
    # Fake the stream before the only clicks that can ask for an input.
    # No system microphone, audio output, user consent or network is needed.
    page.evaluate("""()=>{
      const state=window.fakeMic={reads:0,requests:0,stops:0,closes:0};
      const track={stop(){state.stops++},addEventListener(){}};
      const stream={getTracks:()=>[track]};
      Object.defineProperty(navigator,'mediaDevices',{value:{
        async getUserMedia({audio}){
          if(!audio)throw Error('Expected mic only');
          state.requests++;
          if(state.deny)throw Error('Permission denied');
          if(state.delay)return new Promise(done=>state.grant=()=>done(stream));
          return stream;
        }
      }});
      window.AudioContext=class {
        sampleRate=48000;
        createAnalyser(){return {getFloatTimeDomainData(data){
          data.fill(0);
          if(state.reads++===1 || state.hit)data.fill(.12,0,256);
        }}}
        createMediaStreamSource(){return {connect(){}}}
        async resume(){}
        async close(){state.closes++}
      };
    }""")
    mic=page.locator("#mic")
    mic.click()
    page.wait_for_function("fakeMic.reads>2")
    assert mic.get_attribute("aria-pressed")=="true"
    page.get_by_role("button",name="Pause").click()
    assert mic.get_attribute("aria-pressed")=="false"
    assert page.evaluate("fakeMic.stops===1 && fakeMic.closes===1")
    mic.click()
    page.get_by_role("button",name="Pause").wait_for()
    assert mic.get_attribute("aria-pressed")=="true"
    mic.click()
    assert page.evaluate("fakeMic.stops===2 && fakeMic.closes===2")
    page.evaluate("fakeMic.deny=true")
    mic.click()
    page.wait_for_function("document.querySelector('#hint').textContent.includes('unavailable')")
    assert mic.get_attribute("aria-pressed")=="false"
    page.evaluate("fakeMic.deny=false;fakeMic.delay=true")
    mic.click()
    page.wait_for_function("!!fakeMic.grant")
    page.get_by_role("button",name="Cancel").click()
    page.evaluate("fakeMic.grant();fakeMic.grant=null")
    page.wait_for_function("fakeMic.stops===3 && fakeMic.closes===4")
    assert mic.get_attribute("aria-pressed")=="false"
    mic.click()
    page.wait_for_function("!!fakeMic.grant")
    page.evaluate("window.dispatchEvent(new Event('pagehide'));fakeMic.grant()")
    page.wait_for_function("fakeMic.stops===4 && fakeMic.closes===5")
    assert mic.get_attribute("aria-pressed")=="false"

    # Numerical analyser readings, with no audio input, storage or output.
    # The first onset should light up the sprite immediately. Repeating
    # onsets should set the period, then clear the estimate in silence.
    cases=page.evaluate("""async()=>{
      const {microphone}=await import('./lights-mic.js');
      const results=[];
      fakeMic.delay=false;
      for(const bpm of [90,120,170]){
        const button=document.createElement('button');
        const rows=[];
        const input=microphone(button,{},(...args)=>rows.push(args),()=>{},'');
        await button.onclick();
        for(let i=0;i<300;++i){
          const now=i*1000/30, index=Math.floor(now*bpm/60000);
          fakeMic.hit=index<9 && now-index*60000/bpm<33.32;
          input.sample(now);
        }
        const period=rows[Math.ceil(7.1*1800/bpm)][1];
        results.push([bpm,rows[0][0],period,rows.at(-1)[1]]);
        input.stop();
      }
      return results;
    }""")
    for bpm,attack,period,expired in cases:
        assert attack>.9 and abs(period-60000/bpm)<15 and expired==0, cases


def check_navi_motion(page):
    # Track the glowing core independently of the wing pose. A stationary
    # hold should be circled. Dragging and releasing should move the core.
    result = page.evaluate("""async()=>{
      const bytes=await (await fetch('lights.wasm')).arrayBuffer();
      const {instance:{exports:f}}=await WebAssembly.instantiate(bytes);
      f.select_scene(2);
      let time=0;
      function centre(){
        const ptr=f.render(time), pixels=new Uint16Array(f.memory.buffer,ptr,57600);
        let x=0,y=0,n=0;
        for(let i=0;i<57600;i++)if(pixels[i]===65535){
          x+=i%240;y+=Math.floor(i/240);n++;
        }
        time+=33;
        return [x/n,y/n];
      }
      const quiet=centre();
      f.touch(1,120,120);
      const orbit=Array.from({length:165},centre).slice(31);
      f.touch(1,185,120);
      const drag=Array.from({length:21},centre).at(-1);
      f.touch(0,185,120);
      const rest=Array.from({length:73},centre).at(-1);
      const first=pulse=>{
        f.select_scene(2);f.listen(pulse,0,0);
        const ptr=f.render(0);
        return new Uint16Array(f.memory.buffer,ptr,57600).slice();
      };
      const a=first(0),b=first(1);
      return {quiet,orbit,drag,rest,changed:a.filter((p,i)=>p!==b[i]).length};
    }""")
    assert result["changed"]>1000, "First pulse should be visible without a tempo lock"
    for axis in zip(*result["orbit"]):
        assert min(axis)<102 and max(axis)>138
    assert result["drag"][0]>145
    assert result["rest"][0]<result["drag"][0]-20
