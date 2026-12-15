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


def check_glitter(page):
    page.evaluate("""async()=>{
      const {makeMaterialBodies}=await import('./material-bodies.js');
      const {makePigment}=await import('./pigment.js');
      const sim=makeMaterialBodies(), layer=makePigment(), bg=new ImageData(240,240);
      sim.emit(4,120,120,1,()=>.5,{dx:0,dy:0,scale:2});
      const b=sim.bodies[0];
      b.x=b.y=Math.PI/.04; // Centre the light sweep on the test flake.
      sim.bodies.length=1;
      const cuts=new Set();
      sim.paint([],[],[],(...args)=>cuts.add(args[10]),[]);
      if(!cuts.has('hex')||!cuts.has('strip'))throw Error('Missing foil cut');
      function sample(angle){
        b.angle=angle;
        layer.shade(bg,0,sim,6);
        const i=4*(Math.round(b.y)*240+Math.round(b.x));
        return layer.rgba.slice(i,i+3);
      }
      const bright=sample(-b.phase),dim=sample(Math.PI-b.phase);
      if(Math.max(...bright)<200||Math.max(...dim)>170)throw Error('Missing angular glint');
      const reverse=sample(-Math.PI/2-b.phase);
      if(Math.max(reverse[1],reverse[2])<190||reverse[0]>60)
        throw Error('Missing blue-green reverse flash');
      b.phase=2*Math.PI*(3+1/3)/7;
      const red=sample(-b.phase);
      if(red[0]<220||red[1]>65||red[2]>70)throw Error('Missing scarlet hex flash');
      b.phase=.1;
      const orange=sample(.65-b.phase);
      if(orange[0]<220||orange[1]<95||orange[1]>200||orange[2]>45)
        throw Error('Missing orange strip flash');
      b.tint=0x1ff0000;
      const [r,g,blue]=sample(-b.phase);
      if(r<200||g>60||blue>60)throw Error('Glitter ignored tint');
    }""")
    print("PASS glitter cuts, angular reflection and custom tint", flush=True)


def check_kaleidoscope(page):
    page.evaluate("""async()=>{
      const {createMaterialEffects}=await import('./material-effects.js');
      const {createPlaybackTouch}=await import('./playback-touch.js');
      const {foldCounts}=await import('./touch-controls.js');
      const warp=createMaterialEffects();
      function surface(){
        const c=document.createElement('canvas');c.width=c.height=240;
        return c.getContext('2d',{willReadFrequently:true});
      }
      const brush=surface(),frame=surface(),replay=surface();
      const render=(count,properties=false)=>warp(brush.canvas,0,1.5,count,
        {x:151,y:104,dx:0,dy:0},properties);
      const pixels=c=>c.getContext('2d').getImageData(0,0,240,240).data;
      if(pixels(render(4)).some(Boolean))throw Error('Kaleidoscope empty frame');
      // An asymmetric school exposes any unfurled foreground or partial mirror.
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {makePigment}=await import('./pigment.js');
      const sim=makeMaterialPhysics(),paint=makePigment();
      sim.emit(19,186,103,.6,12,{dx:-1,dy:0,scale:1.2});
      sim.release();sim.advance(.1);
      brush.drawImage(paint.shade(new ImageData(240,240),1,sim,4),0,0);
      const raw=pixels(brush.canvas);
      function verify(data,count,playback=false){
        let visible=0,contrast=0;
        for(let y=0;y<240;y++)for(let x=0;x<240;x++){
          const i=(y*240+x)*4,mirror=(y*240+239-x)*4,flip=((239-y)*240+x)*4;
          if(data[i]>95)visible++;
          if(data[i]>data[i+2]+35)contrast++;
          for(let c=0;c<4;c++){
            const tolerance=playback?2:0;
            if(Math.abs(data[i+c]-data[mirror+c])>tolerance||Math.abs(data[i+c]-data[flip+c])>tolerance)
              throw Error('Unmirrored pixel at '+[x,y,count,playback]);
          }
        }
        if(visible<200||contrast<20)throw Error('Missing koi or coat colour '+[visible,contrast]);
      }
      for(const count of foldCounts){
        const pattern=pixels(render(count)),map=pixels(render(count,true));
        verify(pattern,count);
        if(pattern.some((v,i)=>i%4===3&&v!==map[i]))throw Error('Touch mask drift');
        const i=pattern.findIndex((v,i)=>i%4===3&&v>240)>>2;
        const pick=x=>warp.pick({x,y:Math.floor(i/240)},(sx,sy)=>sy*240+sx);
        const at=pick(i%240);
        if(!at||pick(239-i%240)!==at||!raw[4*at+3])throw Error('Mirrors target different fish');
      }
      frame.fillStyle='black';frame.fillRect(0,0,240,240);
      frame.drawImage(render(4),0,0);
      const touch=createPlaybackTouch(replay);
      touch.reset('kaleidoscope');touch.draw(frame,100,16,6,true,null,null,null,{fold:4});
      verify(pixels(replay.canvas),6,true);
    }""")
    print("PASS folded koi colour and symmetry, shared tap targets and refolded playback", flush=True)


def check_plasma_and_moss(page):
    page.evaluate("""async()=>{
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {makePigment}=await import('./pigment.js');
      const sim=makeMaterialPhysics(),layer=makePigment(),bg=new ImageData(240,240);
      const drop=(mat,x,y,seed=21)=>sim.emit(mat,x,y,.6,seed,{dx:0,dy:0,scale:1});
      const render=()=>layer.shade(bg,0,sim,10).getContext('2d').getImageData(0,0,240,240).data;
      const advance=n=>{for(let i=0;i<n;i++)sim.advance(.1);};
      drop(13,120,120);advance(5);
      const first=render();
      if(!layer.ids.some((id,i)=>id===13&&layer.rgba[4*i+3]>60&&Math.abs(i%240-120)>24))
        throw Error('Single tap has no plasma streamers');
      advance(3);
      const rendered=render();
      if(first.every((v,i)=>v===rendered[i]))throw Error('Static plasma');
      drop(13,120,120);
      if(sim.bodies.length!==1||sim.bodies[0].power!==1)throw Error('Hold did not recharge');
      drop(13,165,120,22);
      if(sim.bodies[1].previous!==sim.bodies[0])throw Error('Stroke lost its link');
      for(let i=0;i<40;i++)drop(13,45+i%6*30,34+Math.floor(i/6)*28,200+i);
      advance(2);
      if(sim.bodies.length>18||sim.bodies.some(b=>b.previous&&!b.previous.alive))
        throw Error('Retired pole retained');
      sim.clear();
      if(render().some(Boolean))throw Error('Residual discharge');
      drop(10,120,130);sim.release();advance(15);
      const stems=sim.bodies.slice();
      const height=()=>stems.reduce((sum,b)=>sum+b.ay-b.y,0);
      const open=height();
      for(let j=0;j<6;j++){drop(10,120,130);advance(1);}
      if(sim.bodies.length!==stems.length||height()>.8*open)throw Error('Moss did not compress');
      sim.release();advance(16);
      if(height()<open*.82)throw Error('Moss did not recover');
      drop(13,stems[0].x+8,stems[0].y);
      advance(1);render();
      if(!stems.some(b=>b.charge>0)||!sim.bodies.at(-1).arc)throw Error('No moss discharge');
      for(const mat of [10,13]){
        if(!layer.ids.some((id,i)=>id===mat&&layer.rgba[4*i+3]>100))throw Error('Missing touch mask');
      }
    }""")
    print("PASS plasma reach, motion, recharge, links, moss compression, recovery and mixed touch", flush=True)


def check_anemones_and_lava(page):
    page.evaluate("""async()=>{
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {makePigment}=await import('./pigment.js');
      const {makeModeFlow}=await import('./mode-flow.js');
      const sim=makeMaterialPhysics();
      const motion={dx:0,dy:0,scale:1};
      function plant(i){
        const b=sim.emit(20,48+48*(i%4),85+70*Math.floor(i/4),.6,43+i,motion);
        sim.release();
        return b;
      }
      const sample=()=>Array.from({length:8},(_,i)=>plant(i).form.name);
      const names=sample();
      if(new Set(names).size!==8)throw Error('Repeated anemone');
      sim.clear();
      if(String(names)!==String(sample()))throw Error('Anemone seed changed');
      const first=sim.bodies[0];
      plant(0);
      sim.advance(.12);
      if(!first.recoil||sim.bodies.length!==8)throw Error('Anemone tap stacked a clone');
      sim.stir(first.x+10,first.y,1,10,1);
      sim.advance(.12);
      if(!first.arms.some(a=>Math.abs(a.tip)>.04))throw Error('Stiff tentacles');
      for(let i=0;i<30;i++)sim.advance(.1);
      if(first.arms.some(a=>a.drawIn>.04))throw Error('Anemone stayed closed');
      sim.clear();
      const layer=makePigment(),bg=new ImageData(240,240);
      for(let x=80;x<=160;x+=8)sim.emit(6,x,120,.7,x,motion);
      layer.shade(bg,0,sim,10);
      for(let x=80;x<=160;x++){
        const i=120*240+x;
        if(layer.ids[i]!==6||layer.rgba[4*i+3]<190)throw Error('Gap in lava trail');
      }
      const heat=()=>sim.bodies.reduce((sum,b)=>sum+b.warmth,0)/sim.bodies.length;
      const initial=heat();
      for(let i=0;i<25;i++)sim.advance(.1);
      if(heat()>initial-.17)throw Error('Lava failed to cool');
      const flow=makeModeFlow();
      const centre=flow.set(6,0,10,{held:false}).sample(120,120).y;
      const side=flow.sample(190,120).y;
      if(centre>=0||side<=0)throw Error('Convection reversed');
      for(let i=0;i<40;i++)sim.advance(.1,flow.set(6,i*.1,10,{held:false}));
      if(sim.bodies.some(b=>!Number.isFinite(b.x+b.y+b.warmth)||Math.hypot(b.x-120,b.y-120)>120))
        throw Error('Escaped lava');
    }""")
    print("PASS eight anemone forms, touch recovery, lava continuity, cooling and circulation", flush=True)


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


def check_desk(page):
    q = page.locator
    for width in (1440, 390, 320):
        page.set_viewport_size({"width": width, "height": 850})
        q("#reset").click()
        q("#scenery").click()
        assert q("#stage").evaluate("s=>s.classList.contains('quiet')")
        q("#scenery").click()
        q("#play").click()
        q("#mixIt").click()
        page.wait_for_timeout(410)
        assert q("#screen").evaluate("""c=>c.getContext('2d').getImageData(0,0,240,240)
            .data.some((v,i)=>i%4!==3 && v>32)""")
        first = q("#currentTool").inner_text()
        q("#mixIt").click()
        assert first != q("#currentTool").inner_text()
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        q("#expand").click()
        assert q("#mixer").is_hidden()
        q("#stageStop").click()
        q("#stageStop[aria-label*=playback]").wait_for()
        with page.expect_download() as output:
            q("#snapshot").click()
        data = Path(output.value.path()).read_bytes()
        assert data[:8] == b"\x89PNG\r\n\x1a\n"
        assert data[16:24] == (240).to_bytes(4, "big") * 2
        q("#stageStop").click()
        page.keyboard.press("Escape")
        assert q("#stageStop").is_hidden()
        q("#clearLoop").click()
    page.set_viewport_size({"width": 1440, "height": 980})
    page.reload()
    print("PASS surprise strokes, expanded capture and PNG at three widths", flush=True)


def check_transitions(page):
    q = page.locator
    screen = q("#screen")
    q("#play").click()
    q(".mode").first.click()
    page.wait_for_timeout(400)
    q("#stop").click()
    assert q("#export").is_disabled()
    screen.click()
    q("#play").click()
    screen.click()
    page.wait_for_timeout(300)
    q("#stop").click()
    q("#touchHint").wait_for()
    assert "Export skips earlier paint" in q("#mixHint").inner_text()
    q(".material").nth(1).click()
    assert q("#touchHint").is_hidden() and q("#replay").is_enabled()
    assert "Koi" in q("#currentTool").inner_text()
    q("#reset").click()
    q("#clearLoop").click()
    q(".material").first.click()
    print("PASS empty takes, export notice and return to paint", flush=True)


def use_silent_track(page):
    # Exercise the same local file picker used by Studio.
    import io
    import wave
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as track:
        track.setparams((1, 2, 8000, 0, "NONE", "none"))
        track.writeframes(bytes(16 * 16000))
    assert page.locator("#audioTrack").get_attribute("src") is None
    with page.expect_file_chooser() as chooser:
        page.locator("#audioPlay").click()
    chooser.value.set_files({"name":"Silence.wav","mimeType":"audio/wav","buffer":buffer.getvalue()})
    assert page.locator("#audioTrackName").inner_text() == "Silence.wav"
    assert page.locator("#audioTrack").get_attribute("src").startswith("blob:")
    print("Audio transport uses a silent test track", flush=True)


def check_audio_gestures(page):
    q = page.locator
    q(".bank").first.click()
    q(".mode").first.click()
    screen = q("#screen")
    for button in q("#audioModes button").all():
        button.click()
        assert q("#foldLabel").is_hidden() and q("#paintPalette").is_hidden()
        assert q("#currentTool").inner_text() == button.inner_text()
        assert q("#actionCue").inner_text()
        screen.scroll_into_view_if_needed()
        box = screen.bounding_box()
        x, y = box["x"]+box["width"]/2, box["y"]+box["height"]/2
        r = box["width"]*.3
        before = screen.evaluate("c=>c.toDataURL()")
        page.mouse.move(x+r, y)
        page.mouse.down()
        page.mouse.move(x, y+r, steps=6)
        page.mouse.up()
        page.wait_for_timeout(130)
        assert before != screen.evaluate("c=>c.toDataURL()"), button.inner_text()
    q(".material").first.click()
    assert q("#audioBack").is_hidden() and q("#foldLabel").is_visible()
    q("#reset").click()
    print("PASS touch in all six paused visualizers and return to paint", flush=True)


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

def check_eye_materials(page):
    page.evaluate("""async () => {
      const {makeIrisView,irisGeometry,irisInput}=await import('./iris.js');
      const {makeEyeMotion}=await import('./eye-motion.js');
      const {makeModeFlow}=await import('./mode-flow.js');
      const canvas=()=>{
        const c=document.createElement('canvas');c.width=c.height=240;
        return c.getContext('2d',{willReadFrequently:true});
      };
      const paint=canvas(),view=canvas(),project=makeIrisView();
      const eye=makeEyeMotion(()=>{},()=>.5),pose=eye.pose;
      const render=(mode,colour)=>{
        paint.clearRect(0,0,240,240);view.clearRect(0,0,240,240);
        if(colour){paint.fillStyle=colour;paint.fillRect(140,102,26,36);}
        project(view,paint.canvas,mode,irisGeometry(mode,pose,0,false),false,{eye:pose,scatter:1});
        const pixels=view.getImageData(0,0,240,240).data;
        let red=0,blue=0,area=0;
        for(let j=0;j<pixels.length;j+=4){
          red+=pixels[j];blue+=pixels[j+2];area+=pixels[j+3]>0;
        }
        if(!pose.blink&&pixels[(120*240+120)*4+3])throw Error('Paint leaked into pupil');
        return {red,blue,area};
      };
      for(const mode of [5,15,16]){
        if(render(mode,null).area)throw Error('Empty eye must stay black');
        const red=render(mode,'#ff1010'),blue=render(mode,'#1020ff');
        if(red.red<red.blue*2||blue.blue<blue.red*2||red.area<9000)
          throw Error('Sparse paint lost its hue or coverage in eye '+mode);
        pose.blink=.98;
        if(render(mode,'#ff1010').area>red.area*.3)throw Error('Blink left iris exposed');
        pose.blink=0;
      }
      const glass=irisGeometry(15,pose,0,false);
      const resting=irisInput(175,120,glass,15,true);
      const slit=irisGeometry(16,pose,0,false);
      eye.direct({x:195,y:120},16);
      for(let i=0;i<25;i++)eye.step(.03,true,false,()=>{},16);
      const wide=irisGeometry(16,pose,0,true);
      if(wide.hole<slit.hole*2||wide.x<145)throw Error('Slit must widen and track');
      pose.x=120;
      if(irisInput(175,120,irisGeometry(15,pose,0,true),15,true).x>=resting.x)
        throw Error('Lens focus and picking must agree');
      eye.enter();eye.wince({x:120,y:120},5);
      const flow=makeModeFlow(),speed=scatter=>flow.set(5,0,10,{eye:pose,scatter}).sample(160,120).x;
      if(speed(2)-speed(0)<100)throw Error('Iris scatter has no effect');
    }""")
    print("PASS material-driven eyes, blinks, slit tracking, focus and scatter", flush=True)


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


def check_bloom(page):
    q = page.locator
    screen = q("#screen")
    q("#reset").click()
    q(".bank").first.click()
    page.get_by_role("button", name="Prism bloom", exact=True).click()
    q("#play").click()
    page.get_by_role("button", name="Lava", exact=True).click()
    screen.click()

    def bands():
        return screen.evaluate("""canvas=>{
          const data=canvas.getContext('2d').getImageData(0,0,240,240).data;
          let inside=0, outside=0;
          for(let i=0;i<data.length;i+=4){
            if(data[i]+data[i+1]+data[i+2]<32)continue;
            const r=Math.hypot((i/4)%240-120, Math.floor(i/960)-120);
            if(r<72)inside++;
            if(r>92)outside++;
          }
          return [inside,outside];
        }""")

    page.wait_for_timeout(180)
    assert bands()[1]>20, "Prism Bloom did not open"
    page.wait_for_timeout(2100)
    inside, outside = bands()
    assert inside>20 and outside==0, (inside, outside)
    page.get_by_role("button", name="Glitter", exact=True).click()
    screen.click()
    page.wait_for_timeout(160)
    inside, outside = bands()
    assert inside>20 and outside>10, (inside, outside)
    q("#stop").click()
    q("#touchHint").wait_for()
    assert q("#touchHint").inner_text()=="Prism bloom"
    q("#replay").click()
    page.wait_for_timeout(180)
    frozen = screen.evaluate("c=>c.toDataURL()")
    page.wait_for_timeout(550)
    assert screen.evaluate("c=>c.toDataURL()")==frozen
    q("#reset").click()
    assert bands()==[0,0]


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
        check_glitter(page)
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
        check_desk(page)
        check_transitions(page)
        check_bloom(page)
        page.reload()
        check_eye_materials(page)
        check_koi(page)
        check_kaleidoscope(page)
        check_plasma_and_moss(page)
        check_anemones_and_lava(page)
        assert q("#modeCount").inner_text() == "12"
        assert q(".material[aria-pressed=true]").inner_text() == "Soap bubbles"
        banks = [["Kaleidoscope", "Prism bloom", "Crystal cave", "Solar flare"],
                 ["Vortex", "Lava lamp", "Mirror tiles", "Pixel melt"],
                 ["Particle iris", "Glass eye", "Feline gaze"]]
        for index, names in enumerate(banks):
            q(".bank").nth(index).click()
            assert q("#modes button").all_inner_texts() == names
            for mode in names:
                page.get_by_role("button", name=mode, exact=True).click()
                assert mode in q("#currentTool").inner_text() and q("#actionCue").inner_text()
                q(".mode[aria-pressed=true] img").evaluate("img=>img.decode()")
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
        from pendant import check_pendant
        check_pendant(browser, url)
        from loop_usb import check_loop_usb
        check_loop_usb(browser, url)
        check_mirrors(page)
        check_clear_loop(page)
        check_audio_gestures(page)
        assert q("#audioModes button").count() == 6
        for button in q("#audioModes button").all():
            button.click()
        use_silent_track(page)
        page.wait_for_function("document.querySelector('#audioTrack').currentTime > 0")
        check_audio_collapse(page)
        q("#audioBack").click()
        page.set_viewport_size({"width":390,"height":850})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.goto(url+"touchback.html")
        assert q("#playbackModes article").count() == 12
        assert q("#playbackModes dd").count() == 36
        q("#findMode").fill("Glass eye")
        assert q("#playbackModes article:visible").count() == 1
        q("#findMode").fill("")
        assert q("#playbackModes article:visible").count() == 12
        assert q("#materialGestures dt").all_inner_texts() == shelf
        assert not errors, errors
        # Isolate simulated analyser levels from the Studio audio graph.
        probe = browser.new_page()
        probe.goto(url+"touchback.html")
        print(probe.evaluate("""async()=>{
 const {createAudioVisuals}=await import('./audio-visuals.js');
 const {createAudioFeatures}=await import('./audio-features.js');
 let energy=false;
 window.AudioContext=class {
  state='running';sampleRate=48000;
  createMediaElementSource(){return {connect(){}}}
  createAnalyser(){return {frequencyBinCount:1024,connect(){},getFloatFrequencyData(out){out.fill(-Infinity);if(energy)out.fill(-20,2,10)},getFloatTimeDomainData(out){out.fill(energy?.45:0)}}}
  resume(){}
 };
 const input=createAudioFeatures({play(){},readyState:4});
 await input.play();
 const can=document.createElement('canvas');can.width=can.height=240;
 const ctx=can.getContext('2d'), visual=createAudioVisuals(ctx,false);
 const frame=()=>can.toDataURL();
 const draw=(t)=>{let a=input.read(t,.1);visual.draw('history',a,.1,true);return a};
 let a=draw(100);
 if(a.history.values.some(Boolean)||a.hit)throw Error('poster leaked');
 energy=true;
 if(!draw(200).hit||draw(300).hit)throw Error('attack detection');
 for(let i=4;i<30;i++)draw(i*100);
 input.reset(false);energy=false;visual.reset();
 a=draw(3000);const actual=frame();
 const clean=createAudioVisuals(ctx,false);clean.draw('history',a,.1,true);
 if(frame()!==actual)throw Error('stale rings');
 return 'PASS silent start, single transient, sustained input and history cleared after source change';
 }"""), flush=True)
        browser.close()
        print("PASS shelf, saved palettes, black starts, bubble pop export, audio, mobile and guide", flush=True)


if __name__ == "__main__":
    from check_chumbii_lock import check_chumbii_lock
    check_chumbii_lock()
    handler = partial(QuietHandler, directory=str(root/"dist"))
    with StudioServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        smoke(url)
        subprocess.run([sys.executable, "-B", str(root/"tests/playback_materials.py")],
                       env={**os.environ, "STUDIO_URL":url}, check=True)
        server.shutdown()
