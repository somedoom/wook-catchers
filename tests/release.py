"""Run the shared browser checks against this checkout on a dedicated port."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import sys
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


class StudioServer(ThreadingHTTPServer):
    # Chrome opens several connections while importing the module graph.
    # macOS may reset a queued request with the default backlog of five.
    request_queue_size = 64


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_koi(page):
    page.evaluate("""async()=>{
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {koiColours}=await import('./koi-coats.js');
      const sim=makeMaterialPhysics();
      function emit(seed,tint=0){
        sim.emit(19,120,120,.62,seed,{dx:0,dy:0,scale:1,tint});
        sim.release();
        return sim.bodies.at(-1);
      }
      const sample=()=>Array.from({length:32},(_,i)=>emit(i+57).coat.name);
      const school=sample();
      if(new Set(school.slice(0,16)).size!==16||new Set(school.slice(16)).size!==16||
          school[15]===school[16])throw Error('Repeated natural coat');
      sim.clear();
      if(String(school)!==String(sample()))throw Error('Unstable coat sequence');
      const palette={colours:[0x227766,0x552277,0x33dd99],elapsed:0};
      palette.ramp=palette.colours.flatMap(c=>Array(256).fill(c));
      const fish=emit(144,{offset:0,palette}),marks=fish.marks;
      if(marks.length<4||String(koiColours(fish))!=='#227766,#552277,#33dd99')
        throw Error('Custom coat colours');
      palette.elapsed=1;
      sim.advance(.1);
      if(fish.marks!==marks||String(koiColours(fish))!=='#552277,#33dd99,#227766')
        throw Error('Colour cycling changed koi markings');
    }""")


def check_mirrors(page):
    q = page.locator
    screen, grid = q("#screen"), q("#mirrorGrid")
    q("#reset").click()
    assert grid.is_hidden()
    q(".bank").nth(1).click()
    mirror = page.get_by_role("button", name="Mirror tiles", exact=True)
    mirror.click()
    assert grid.input_value() == "2" and grid.is_visible()
    assert grid.locator("option").count() == 6
    grid.select_option("3")
    assert screen.evaluate("c=>!c.getContext('2d').getImageData(0,0,240,240).data.some((v,i)=>i%4!==3&&v)")
    # An off-centre mark must land on opposite sides of adjacent cells.
    page.evaluate("""async()=>{
      const {createMaterialEffects}=await import('./material-effects.js');
      const warp=createMaterialEffects(),c=document.createElement('canvas');
      c.width=c.height=240;
      const ctx=c.getContext('2d');ctx.fillRect(70,70,20,20);
      for(let n=1;n<=6;n++){
        const layer=warp(c,7,0,10,{grid:n,x:120,y:120,dx:0,dy:0});
        const pixels=layer.getContext('2d').getImageData(0,0,240,240).data;
        const at=k=>Math.floor((240*k+(k%2?160:80))/n);
        for(let x=0;x<n;x++)for(let y=0;y<n;y++){
          const u=at(x),v=at(y);
          if(Math.hypot(u-120,v-120)<117&&!pixels[4*(240*v+u)+3])
            throw Error('Missing reflection '+[n,x,y]);
        }
      }
    }""")
    q("#play").click()
    screen.click()
    page.wait_for_timeout(190)
    grid.select_option("5")
    assert "CAPTURING" in q("#live").inner_text()
    page.wait_for_timeout(760)
    q("#modes button").first.click()
    assert grid.is_hidden()
    mirror.click()
    assert grid.input_value() == "5"
    grid.select_option("2")
    page.wait_for_timeout(210)
    q("#stop").click()
    page.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
    assert grid.is_hidden()
    with page.expect_download() as download:
        q("#export").click()
    data = Path(download.value.path()).read_bytes()
    assert data[:5] == b"WOOK\x09" and data[7] == 7
    offset, changes = 28, []
    for _ in range(int.from_bytes(data[24:28], "little")):
        count = int.from_bytes(data[offset+4:offset+8], "little")
        offset += 8
        changes += [data[i+1] for i in range(offset, offset+4*count, 4) if data[i] == 21]
        offset += count*4
    assert changes == [3, 5, 5, 2] and offset+6 == len(data), changes
    q("#stop").click()
    q("#reset").click()
    print("PASS mirror geometry, preselection, mid-take changes and export", flush=True)


def check_clear_loop(page):
    q = page.locator
    screen, clear = q("#screen"), q("#clearLoop")
    clear.click()
    assert clear.is_disabled()
    q(".bank").first.click()
    q("#modes button").first.click()
    q("#folds").select_option("8")
    for stop_first in (False, True):
        q("#play").click()
        assert clear.is_disabled()
        screen.click()
        page.wait_for_timeout(180)
        q("#stop").click()
        page.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
        assert clear.is_enabled()
        if stop_first:
            q("#stop").click()
            assert q("#export").is_enabled()
        clear.click()
        assert "LIVE SIMULATOR" in q("#live").inner_text()
        assert q("#timer").inner_text() == "00:00.0"
        assert q("#clipRail").locator("img").count() == 0
        assert q("#playhead").is_hidden()
        assert all(q(selector).is_disabled() for selector in ("#clearLoop", "#replay", "#export"))
        assert q("#modes button").first.get_attribute("aria-pressed") == "true"
        assert q("#folds").input_value() == "8"
        page.wait_for_function("""document.querySelector('#screen').getContext('2d')
            .getImageData(0,0,240,240).data.some((v,i)=>i%4!==3 && v>0)""")
        screen.click()
    q("#reset").click()
    print("PASS clear playing and stopped takes, preserve live paint and continue painting", flush=True)


def check_audio_collapse(page):
    q = page.locator
    audio, toggle = q("#audioTrack"), q("#audioToggle")
    q("#audioSetA").click()
    page.wait_for_timeout(450)
    q("#audioSetB").click()
    marks = q("#audioLoopStatus").inner_text()
    assert q("#audioLoopToggle").get_attribute("aria-pressed") == "true"
    for width in (1440, 390, 320):
        page.set_viewport_size({"width": width, "height": 900})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        toggle.click()
        assert toggle.get_attribute("aria-expanded") == "false"
        assert q("#audioPlay").is_hidden() and q("#audioModes").is_hidden()
        assert q("#audioBack").is_visible() and q("#screen").is_visible()
        before = audio.evaluate("track=>track.currentTime")
        page.wait_for_function("(t)=>document.querySelector('#audioTrack').currentTime!==t",
                               arg=before)
        assert "AUDIO PREVIEW" in q("#live").inner_text()
        toggle.press("Enter")
        assert toggle.get_attribute("aria-expanded") == "true"
        assert q("#audioPlay").is_visible()
        assert q("#audioModes [aria-pressed=true]").count() == 1
    assert q("#audioLoopStatus").inner_text() == marks
    assert q("#audioLoopToggle").get_attribute("aria-pressed") == "true"
    print("PASS audio collapse on desktop and phones, including keyboard and ongoing playback", flush=True)

def check_chumbii(page):
    page.evaluate("""async () => {
        const {createBellWake,createFrond,strokePhase,marginLength,spinStroke,rollDecay,filamentWake,filamentCount,centralFilamentCount,filamentLength} = await import('./chumbii-wake.js');
        const {bellProfile} = await import('./chumbii-tissue.js');
        const rim = t => bellProfile(t,1+marginLength).radius;
        const shoulder = t => bellProfile(t,1).radius;
        // The lip curls inside, then stays there through early refill.
        // A uniformly scaled dome cannot pass these checks.
        if (!(rim(0)>shoulder(0)+.12 && rim(.33)<shoulder(.33)-.12 &&
              shoulder(.58)>shoulder(.33)+.09 && rim(.58)<shoulder(.58)-.08 &&
              rim(.9)>shoulder(.9)+.12))
            throw Error('The lip must tuck under the shoulder and roll out late in refill');
        if (Math.abs(rim(0)-rim(1))>1e-6 || rim(.33)>rim(0)*.76 ||
            Math.abs(strokePhase(1)-strokePhase(0)-2*Math.PI)>1e-6)
            throw Error('Bell must squeeze early, then refill continuously across the stroke boundary');
        for(let i=0;i<filamentCount;i++) {
            const length=filamentLength(i);
            const middle=filamentWake(length*.4,.4,i), tip=filamentWake(length,1,i);
            if (middle.gather<.45 || tip.gather!==0 || tip.carry>.05)
                throw Error('Fishing ends must be free of the central pull and trail through turns');
        }
        const outer=Array.from({length:filamentCount},(_,i)=>filamentLength(i));
        const inner=Array.from({length:centralFilamentCount},(_,i)=>filamentLength(i+filamentCount));
        if (!(Math.max(...outer)<Math.min(...inner) &&
            Math.max(...inner.filter((_,i)=>i%2))<Math.min(...inner.filter((_,i)=>!(i%2)))))
            throw Error('Thread lengths must increase from rim to outer fold to central seam');
        for (const sign of [-1,1]) {
            let speed=0, angle=0;
            const decay=Math.exp(-1/(60*rollDecay));
            for(let frame=1;frame<=264;frame++){
                const spin=spinStroke(frame/60,sign);
                speed+=spin.torque/60;
                angle+=speed*rollDecay*(1-decay);
                speed*=decay;
            }
            if (sign*speed<.1 || Math.abs(angle+speed*rollDecay-sign*2*Math.PI)>.001)
                throw Error('Spin must coast into a single complete turn in either direction');
        }
        const wake = createBellWake();
        const peaks = [0,0], times = [0,0];
        for(let frame=0; frame<420; frame++) {
            const radius = 1-.25*Math.min(1,frame/20);
            wake.advance(radius,1/60);
            for (const [j,depth] of [0,1.5].entries()) {
                const speed=wake.at(depth);
                if(speed>peaks[j]) {peaks[j]=speed; times[j]=frame;}
            }
        }
        if (!(peaks[0]>peaks[1] && peaks[1]>.1 && times[1]>times[0] && wake.at(1.5)<.01))
            throw Error('Bell contraction must travel, weaken downstream and settle');
        const arms = Array.from({length:4},(_,i)=>createFrond(i));
        const resting = Array.from({length:4},(_,i)=>createFrond(i));
        for (let i=0;i<150;i++)
            for (let j=0;j<4;j++) {
                arms[j].advance({at:()=>1.5},1/60);
                resting[j].advance({at:()=>0},1/60);
            }
        if (arms.some((arm,j)=>arm.stretch>resting[j].stretch-.19) ||
            Math.max(...arms.map(a=>a.bend))-Math.min(...arms.map(a=>a.bend))<.75)
            throw Error('The jet must shorten each frond while their ends bend independently');
        // Once the jet stops, a fold near the mouth opens before its free lip.
        const release=arms.map(()=>({mouth:null,tip:null}));
        for (let frame=0;frame<120;frame++) arms.forEach((arm,j)=>{
            arm.advance({at:()=>0},1/60);
            if (arm.fold<.5) release[j].mouth ??= frame;
            if (arm.tipFold<.5) release[j].tip ??= frame;
        });
        const lips=release.map(r=>r.tip);
        if (release.some(r=>r.mouth===null || r.tip===null || r.tip<=r.mouth)
            || Math.max(...lips)-Math.min(...lips)<12)
            throw Error('Free lips must release later and at different times across the four fronds');
        const {trail} = await import('./moon-jelly.js');
        const seam = {x:5, y:9};
        const nodes = Array.from({length:24}, (_,i)=>({x:5, y:9+i, px:5, py:9+i}));
        const strand = {nodes,seam,step:1,rimAzimuth:0};
        const animal = {arms:[strand], x:0, y:0, r:1, angle:0, roll:0, span:1, pitch:0, lip:0};
        seam.x += 4;
        trail(animal,1/60,0,null,null,[]);
        if (nodes[0].x!==seam.x || nodes[0].y!==seam.y ||
            Math.abs(nodes.at(-1).x-5)>.1 || !nodes.every(n=>Number.isFinite(n.x+n.y)))
            throw Error('A middle filament must follow its moving seam while the tip trails behind');
        const {pigments, rotatePigment, rainbowBurst} = await import('./chumbii-palette.js');
        const colors = new Set();
        for (let t=0; t<6; t+=1/60) {
            const burst=rainbowBurst(t);
            if (burst && burst.power>.5) colors.add(burst.color);
        }
        if (colors.size!==7 || rainbowBurst(6)!==null)
            throw Error('The rainbow must finish after seven distinct bursts');
        const luminance = ([r,g,b]) => .2126*r + .7152*g + .0722*b;
        let previous;
        for (let angle = 0; angle <= 360; angle++) {
            const pigment = {};
            for (const [key, original] of Object.entries(pigments)) {
                const rgb = rotatePigment(original, angle, key);
                if (!rgb.every(v => Number.isFinite(v) && v >= 0 && v <= 1))
                    throw Error('Invalid ' + key + ' at ' + angle);
                if (angle % 360 === 0 && rgb.some((v,i) => v !== original[i]))
                    throw Error('Original ' + key + ' lost at endpoint');
                pigment[key] = rgb;
            }
            const {crown, rim, fold, underside} = pigment;
            if (luminance(crown)-luminance(rim) < .10 ||
                luminance(rim)-luminance(fold) < .10 ||
                luminance(crown)-luminance(underside) < .27)
                throw Error('Flattened tissue palette at ' + angle);
            if (previous && underside.every((v,i) => v === previous[i]))
                throw Error('Stationary underside at ' + angle);
            previous = underside;
        }
    }""")
    for width in (1280, 390):
        page.set_viewport_size({"width": width, "height": 850})
        page.locator("#visitChumbii").click()
        glass = page.locator("#petGlass")
        box = glass.bounding_box()
        assert 0 <= box["x"] < box["x"] + box["width"] <= width
        def snapshot():
            return page.locator("#petLens").screenshot()
        slider = page.get_by_role("slider", name="Palette")
        slider.focus()
        slider.press("Home")
        water = glass.evaluate("c => getComputedStyle(c).backgroundColor")
        slider.fill("180")
        assert glass.evaluate("c => getComputedStyle(c).backgroundColor") == water
        slider.press("Home")
        slider.press("ArrowRight")
        assert slider.input_value() == "1"
        slider.press("End")
        assert slider.get_attribute("aria-valuetext") == "Original Aurelia palette"
        slider.press("Home")
        before = snapshot()
        x, y = box["x"] + box["width"] * .5, box["y"] + box["height"] * .5
        page.mouse.click(x, y)
        page.mouse.down()
        page.wait_for_timeout(420)
        page.mouse.move(x + box["width"] * .47, y, steps=10)
        page.mouse.up()
        page.wait_for_timeout(180)
        assert snapshot() != before
        assert abs(box["width"]-box["height"]) < 1
        assert glass.evaluate("""c => c.width===c.height && c.width===Math.max(240,
            Math.min(1536,Math.round(c.getBoundingClientRect().width*Math.max(1.75,devicePixelRatio))))""")
        if page.locator("#petVolume").is_visible():
            page.wait_for_function("petVolume.width===petGlass.width && petVolume.height===petGlass.height")
        assert glass.evaluate("""c=>{
          const r=c.getBoundingClientRect(), hit=(x,y)=>document.elementFromPoint(r.x+r.width*x,r.y+r.height*y)===c;
          return hit(.5,.5) && !hit(.05,.05);
        }""")
        if page.locator("#petVolume").is_hidden():
            assert glass.evaluate("c => c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i) => i%4===3 && v>32)")
        page.get_by_role("button", name="Call Chumbii").click()
        page.get_by_role("button", name="Return to Studio").click()
        assert not glass.is_visible()
    print("PASS Chumbii tank, gesture sequence, animation and return at two widths", flush=True)


def check_dragon(page):
    page.evaluate("""async () => {
        const {Flight} = await import('./dragon/flight.js');
        const f = new Flight();
        f.call(3.96, 0, true);
        for(let i=0; i<1250; i++) {
            if(i>=270 && i<330) f.move(2.9*Math.cos(i*.09), 2.9*Math.sin(i*.09));
            if(i===330) {
                if(f.orbit<2) throw Error('No spiral');
                f.release();
            }
            f.step(1/60);
            const {x,y,z} = f.head;
            if(!(Math.hypot(x,y)*18/(18-z)<4.28)) throw Error('Head left the sky');
            if(!f.samples.every(s => Number.isFinite(s.p.length()) && Math.abs(s.q.length()-1)<1e-5))
                throw Error('Invalid pose');
        }
        if(f.orbit || f.held || f.lure) throw Error('Flight did not resume');
    }""")
    for width in (1180, 390):
        page.set_viewport_size({"width": width, "height": 850})
        page.locator("#visitDragon").click()
        frame = page.frame_locator("#dragonDialog iframe")
        glass = frame.locator("canvas[data-ready=true]")
        glass.wait_for(timeout=15000)
        box = glass.bounding_box()
        assert 0 <= box["x"] < box["x"] + box["width"] <= width
        assert abs(box["width"]-box["height"]) < 1
        before = glass.screenshot()
        x, y = box["x"] + box["width"]/2, box["y"] + box["height"]/2
        page.mouse.click(x, y)
        page.mouse.down()
        page.wait_for_timeout(550)
        page.mouse.move(x + box["width"]*.38, y, steps=9)
        page.mouse.up()
        assert glass.screenshot() != before
        frame.locator("#call").click()
        slider = frame.locator("#hue")
        if width == 390:
            assert slider.input_value() == "173"
        slider.fill("173" if width == 1180 else "0")
        frame.locator("#help").click()
        frame.locator("#guide button").click()
        frame.locator("#home").click()
        page.locator("#dragonDialog").wait_for(state="hidden")
        assert page.locator("#dragonDialog iframe").get_attribute("src") is None
    print("PASS Ember flight, gestures, colour memory and return at two widths", flush=True)


def smoke(url):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", args=["--disk-cache-size=1048576"])
        page = browser.new_page(viewport={"width": 1440, "height": 980})
        page.set_default_timeout(8000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.goto(url)
        q = page.locator
        q(".material").first.wait_for()
        assert q("#touchMode").count() == 0
        assert q("#materialCount").inner_text() == "10"
        shelf = q(".material").all_inner_texts()
        q("#matNext").click()
        shelf += q(".material").all_inner_texts()
        assert shelf == ["Soap bubbles","Koi","Anemones","Glitter","Ink drop",
                         "Lava","Moss gel","Plasma","Sea foam","Moon jellies"], shelf
        q("#matPrev").click()
        q("#materialColour").select_option("custom")
        q(".save-palette input").fill("Release test")
        q(".save-palette button").click()
        page.reload()
        q("#materialColour").select_option("custom")
        q(".saved-palettes summary").click()
        q('[title="Load Release test"]').click()
        assert "Loaded" in q(".palette-status").inner_text()
        q("#materialColour").select_option("natural")
        screen = q("#screen")
        check_koi(page)
        assert q("#modeCount").inner_text() == "15"
        assert q(".material[aria-pressed=true]").inner_text() == "Soap bubbles"
        banks = [["Kaleidoscope", "Prism bloom", "Crystal cave", "Solar flare"],
                 ["Vortex", "Lava lamp", "Mirror tiles", "Pixel melt"],
                 ["Particle iris", "Glass eye", "Feline gaze", "Compound eye", "Stardust eye", "Oracle eye"]]
        for index, names in enumerate(banks):
            q(".bank").nth(index).click()
            assert q("#modes button").all_inner_texts() == names
            for mode in names:
                page.get_by_role("button", name=mode, exact=True).click()
                assert screen.evaluate("""c=>!c.getContext('2d').getImageData(0,0,240,240)
                    .data.some((v,i)=>i%4!==3 && v>0)"""), mode
        q("#reset").click()
        assert screen.evaluate("""c=>!c.getContext('2d').getImageData(0,0,240,240)
            .data.some((v,i)=>i%4!==3 && v>0)""")
        q("#play").click()
        screen.click()
        page.wait_for_timeout(100)
        assert not errors, errors
        # Tap a visible film before the bubbles drift away.
        xy = screen.evaluate("""c=>{
          const box=c.getBoundingClientRect();
          const pixels=c.getContext('2d').getImageData(0,0,240,240).data;
          let peak=0,index=0;
          for(let i=0;i<pixels.length;i+=4){
            const energy=pixels[i]+pixels[i+1]+pixels[i+2];
            if(energy>peak){peak=energy;index=i/4}
          }
          if(!peak)throw Error('Missing bubble');
          return [box.left+(index%240+.5)*box.width/240,box.top+(Math.floor(index/240)+.5)*box.height/240];
        }""")
        page.mouse.click(*xy)
        page.wait_for_timeout(160)
        q("#stop").click()
        with page.expect_download() as download:
            q("#export").click()
        data = Path(download.value.path()).read_bytes()
        assert data[:5] == b"WOOK\x07" and 19 in data[36::4], data[:12]
        q("#stop").click()
        q("#reset").click()
        q("#play").click()
        for name in ["Koi", "Anemones"]:
            page.get_by_role("button", name=name, exact=True).click()
            screen.click()
            page.wait_for_timeout(240)
            assert screen.evaluate("""c=>c.getContext('2d').getImageData(0,0,240,240)
                .data.some((v,i)=>i%4!==3 && v>50)"""), name
            q("#reset").click()
        q("#stop").click()
        with page.expect_download() as download:
            q("#export").click()
        data = Path(download.value.path()).read_bytes()
        assert data[:5] == b"WOOK\x0a"
        assert all(bytes([4, i, 0, 0]) in data[36:] for i in [19, 20])
        q("#stop").click()
        q("#matNext").click()
        q(".material").last.click()
        q("#play").click()
        screen.click()
        q("#jellyBpm").fill("128")
        q("#jellyBpm").press("Tab")
        page.wait_for_timeout(250)
        q("#stop").click()
        with page.expect_download() as download:
            q("#export").click()
        data = Path(download.value.path()).read_bytes()
        assert data[:5] == b"WOOK\x08" and data[8] == 18
        assert bytes([20,128]) in data[36:]
        q("#stop").click()
        presets = q("#palettePresets button")
        assert presets.count() == 6
        page.get_by_role("button", name="Use Lagoon for new strokes").click()
        assert q("#materialColour").input_value() == "custom"
        assert q("#palettePresets [aria-pressed=true]").inner_text() == "Lagoon"
        colours = q("#paletteSwatches input")
        assert [c.input_value() for c in colours.all()] == ["#005772", "#35c7ad", "#a2eed1"]
        colours.first.fill("#112233")
        assert q("#palettePresets [aria-pressed=true]").count() == 0
        q("#materialColour").select_option("natural")
        check_chumbii(page)
        check_dragon(page)
        check_mirrors(page)
        check_clear_loop(page)
        assert q("#audioModes button").count() == 6
        for button in q("#audioModes button").all():
            button.click()
        q("#audioPlay").click()
        page.wait_for_function("document.querySelector('#audioTrack').currentTime > 0")
        check_audio_collapse(page)
        q("#audioBack").click()
        page.set_viewport_size({"width":390,"height":850})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.goto(url+"touchback.html")
        assert q("#playbackModes article").count() == 15
        assert q("#playbackModes dd").count() == 45
        assert q("#materialGestures dt").all_inner_texts() == shelf
        assert not errors, errors
        browser.close()
        print("PASS shelf, saved palettes, black starts, bubble pop export, audio, mobile and guide", flush=True)


if __name__ == "__main__":
    handler = partial(QuietHandler, directory=str(root/"dist"))
    with StudioServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        smoke(url)
        subprocess.run([sys.executable, "-B", str(root/"tests/playback_materials.py")],
                       env={**os.environ, "STUDIO_URL":url}, check=True)
        server.shutdown()
