"""Prism foil colours, lighting, named pieces and colour-preserving loop files."""
import base64
import struct
import tempfile
import zlib
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


OPTICS = r"""async () => {
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const {makeLiquidOptics}=await import('./liquid-optics.js');
  const {makeIllumination}=await import('./illumination.js');
  const {createMaterialEffects}=await import('./material-effects.js');
  const {captureFilms}=await import('./loop-bubbles.js');
  const {pieceMaterial}=await import('./named-pieces.js');
  const {makePixelMelt,makeGrainReturn,drawGrains}=await import('./pixel-melt.js');
  const {makePendantJPEG}=await import('./pendant-jpeg.js');
  const {captureFrame}=await import('./loops.js');
  const {compileMotion,packet,parsePendant,loopHeader}=await import('./loop-motion.js');
  const {downloadPendant}=await import('./loop-usb.js');
  const sim=makeMaterialPhysics(),pigment=makePigment(),optics=makeLiquidOptics();
  const base=new ImageData(240,240),project=createMaterialEffects(),light=makeIllumination();
  const hand={illumination:true,x:120,y:120,focusX:120,focusY:120,grid:2,engagement:0,pulse:0};
  const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const read=()=>ctx.getImageData(0,0,240,240).data;
  function assert(ok,message){if(!ok)throw Error(message);}
  // Closing two sealed Prism bloom takes should follow the same inward
  // velocity as a recording. The thin, split endpoint must keep its colour.
  {
    const {transport}=await import('./loop-transport.js');
    const {makePrismBloom}=await import('./prism-bloom.js');
    function petals(count){
      const pixels=new Uint8ClampedArray(240*240*4);
      for(let j=0;j<count;j++)pixels.set([101,178,247],4*((119+j)*240+205));
      return {pixels,x:120,y:120,mode:4,pose:{rings:[{phase:0,inner:0,outer:114}]}};
    }
    const one=petals(1),many=petals(23),dest=new Uint8ClampedArray(one.pixels.length);
    for(const [from,to] of [[one,many],[many,one]]){
      const paint=transport(from,to,false,1.25);
      for(const t of [0,1]){
        dest.fill(0);paint(t,dest);
        const expected=t?to:from;
        assert(dest.every((v,i)=>v===expected.pixels[i]),'Bloom changed light at a split endpoint');
      }
    }
    const bloom=makePrismBloom();
    bloom.advance(0,true);bloom.stop();
    bloom.advance(1/60,true);
    const inward=85.5*(1-bloom.current.scale);
    for(const seconds of [1,2]){
      const paint=transport(one,one,false,seconds);
      for(const sign of [-1,1]){
        const dt=1/(60*seconds);
        dest.fill(0);paint(sign<0?dt:1-dt,dest);
        let light=0,dx=0,dy=0;
        for(let k=0;k<dest.length;k+=4){
          const energy=dest[k+2]**2;
          light+=energy;
          dx+=energy*(k/4%240-205);dy+=energy*(Math.floor(k/960)-119);
        }
        assert(Math.abs(dx/light-sign*inward)<.025&&Math.abs(dy/light)<.01,'Bloom velocity or twist at join');
        assert(Math.abs(light-247**2)<650,'Bloom lost a highlight');
      }
    }
  }
  function paint(mode=20){
    const layer=pigment.shade(base,1,sim,10,mode,true,hand);
    const raw=optics(layer,sim,base,.35,pigment,hand);
    ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
    ctx.drawImage(mode===20?raw:project(raw,mode,1,10,hand),0,0);
    light(ctx,mode,1,hand);
    return raw;
  }
  for(const mode of [20,0,4,6,7,13,14]){
    paint(mode);
    assert(!read().some((v,i)=>i%4!==3&&v),'Light on an empty canvas '+mode);
  }
  for(const id of [2,17,18,19,20]){
    sim.clear();
    sim.emit(id,120,120,.8,271,{dx:1,dy:0,scale:1});
    for(let i=0;i<28;i++)sim.advance(1/60);
    paint();
    const mask=captureFilms(pigment,20,project);
    assert(mask?.length>0&&mask.length%8===0,'Missing touch spans '+id);
    const owner=mask[0]|mask[1]<<8;
    assert(id===2?owner<32768:pieceMaterial(owner)===id,'Material identity '+id);
  }

  sim.clear();
  for(let i=0;i<34;i++){
    const a=2*Math.PI*i/34;
    sim.emit(4,120+68*Math.cos(a),120+52*Math.sin(2*a),.7,131*i+255,
      {dx:1,dy:0,scale:.92});
  }
  function colours(data){
    let lit=0,white=0,cool=0,warm=0;
    for(let k=0;k<data.length;k+=4){
      const r=data[k],g=data[k+1],b=data[k+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);
      if(hi<100)continue;
      if(lo>180)white++;
      if(hi-lo<hi*.36)continue;
      lit++;
      if(r===hi&&b<r*.49)warm++;
      if(b===hi&&r<hi*.65||g===hi&&b>g*.64&&r<g*.62)cool++;
    }
    return {lit,white,cool,warm};
  }
  paint();const original=read(),natural=colours(original);
  // A lit loop returns along the shortest angular arc. The pose just
  // beyond its last sample may differ from the start by full turns.
  const angles=sim.bodies.map(b=>b.angle);
  for(const turns of [-2,1,3]){
    sim.bodies.forEach((b,i)=>{b.angle=angles[i]+turns*2*Math.PI;});
    paint();
    assert(read().every((x,i)=>x===original[i]),'Foil cut moved after '+turns+' full turns');
  }
  sim.bodies.forEach((b,i)=>{b.angle=angles[i];});
  assert(natural.lit>1200&&natural.cool>natural.lit*.42,'Missing teal and blue');
  assert(natural.warm>natural.lit*.07&&natural.white<natural.lit*.02,'Lost fire or clipped foil');
  hand.pulse=1;hand.held=true;hand.x=172;hand.y=132;
  paint();
  assert(read().some((x,i)=>Math.abs(x-original[i])>10),'Touch did not light a cut');
  hand.pulse=0;hand.held=false;
  for(let i=0;i<18;i++)sim.advance(1/60);
  const layer=paint(),moved=read();
  assert(moved.some((x,i)=>Math.abs(x-original[i])>64),'Static foil');
  for(const grid of [1,2,3,4,5,6]){
    hand.grid=grid;
    const tile=project(layer,7,1,10,hand),address=project.sourcePixel;
    const before=address.slice();
    project(tile,7,1,10,hand,true);
    assert(address.every((p,i)=>p===before[i]),'Response changed the hit map');
    const side=240/grid;
    if(grid>1)for(let i=0;i<side;i++){
      const a=120*240+i,b=120*240+2*side-1-i;
      assert(address[a]===address[b],'Mirror address drift '+grid);
    }
  }
  const melt=makePixelMelt(),gravity={x:0,y:1};
  melt.deposit(120,120,120,0);
  melt.draw(ctx,layer,0,pigment.ids,gravity,null,hand);
  const start=melt.pose,source=read();
  assert(!melt.needsLayer&&start.points.length>100,'Grain bed did not sample');
  assert(!start.bank.art,'Unused classic atlas on lit grain bed');
  ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
  drawGrains(ctx,{...start,illumination:false});
  assert(start.bank.art&&colours(read()).lit>100,'Classic toggle lost grains');
  drawGrains(ctx,start);
  assert(read().every((x,i)=>x===source[i]),'Lit toggle changed the frozen colours');
  for(let i=1;i<=45;i++)melt.draw(ctx,null,i*40,null,gravity,null,hand);
  const loose=melt.pose,back=makeGrainReturn(loose,start,1);
  for(let i=1;i<12;i++){
    const pose=back(i/12);
    assert(pose.illumination&&pose.points.every(Number.isFinite),'Lit return lost its pose');
    drawGrains(ctx,pose);
  }
  melt.reform(true,1800);melt.draw(ctx,null,3010,null,gravity,null,hand);
  assert(read().every((x,i)=>x===source[i]),'Lit grains did not reform to the source');

  const encode=makePendantJPEG();
  const movement=compileMotion({mode:20,fold:10},new Uint8Array(4800));
  const initial=await captureFrame(canvas,true);
  assert(initial.type==='image/png','Illuminated take lost its source colours');
  for(const limit of [24*1024,8100]){
    const image=encode(original,limit);
    assert(image&&image.length<=limit,'JPEG budget');
    const frame=packet(image,movement);
    const parsed=parsePendant(new Uint8Array([...loopHeader(1),...frame]));
    const bitmap=await createImageBitmap(new Blob(parsed.images,{type:'image/jpeg'}));
    ctx.drawImage(bitmap,0,0);bitmap.close();
    const decodedData=read();
    for(let k=0;k<decodedData.length;k+=4){
      decodedData[k]&=248;decodedData[k+1]&=252;decodedData[k+2]&=248;
    }
    const decoded=colours(decodedData);
    assert(decoded.lit>natural.lit*(limit>10000?.77:.53),'Foil vanished on export');
    assert(Math.abs(decoded.cool/decoded.lit-natural.cool/natural.lit)<.15,'Colour drift');
  }
  const black=encode(new Uint8ClampedArray(original.length),1800);
  assert(black,'Tightly budgeted black frame');
  const empty=await createImageBitmap(new Blob([black],{type:'image/jpeg'}));
  ctx.drawImage(empty,0,0);empty.close();
  assert(!read().some((v,i)=>i%4!==3&&v),'Black lifted after quantization');
  // Legal per-frame payloads can still exhaust the bank in a long take.
  const bad={a:initial,motion:movement,films:new Uint8Array(7600)};
  for(const length of [720,721]){
    let message='';
    try{await downloadPendant({timeline:Array(length).fill(bad),colour:null},{},()=>true);}
    catch(error){message=error.message;}
    assert(length===721?message.includes('60 seconds'):message.includes('fit'),'Unclear export failure '+message);
  }

  for(const b of sim.bodies)b.tint=0x1ff0000;
  paint();
  const red=colours(read());
  assert(red.lit>100&&red.warm>red.lit*.98,'Natural colours overrode custom red');
  const palette={elapsed:0,ramp:Uint32Array.of(0x1ff0000,0x100ff00,0x10000ff)};
  for(const b of sim.bodies)b.tint={palette,offset:0};
  paint();const from=colours(read());
  palette.elapsed=2/256;
  paint();const to=colours(read());
  assert(from.warm>from.lit*.98&&to.cool>to.lit*.98&&to.lit>100,'Frozen palette');
  // Two visible frames share each fluid step. Neither new ink nor light
  // and palette changes should need to wait for that step.
  sim.clear();hand.x=68;hand.y=120;
  const drop=(x,tint)=>sim.emit(5,x,120,.83,261,{dx:0,dy:0,scale:1.24,tint});
  function ink(){
    pigment.shade(base,1,sim,10,20,true,hand);
    return pigment.rgba.slice();
  }
  const same=(a,b)=>a.every((x,i)=>x===b[i]);
  drop(68);
  const first=ink();
  sim.advance(1/60);
  assert(same(first,ink()),'Ink density changed between solver steps');
  hand.held=true;
  assert(!same(first,ink()),'Ink light ignored a hold between solver steps');
  hand.held=false;
  assert(same(first,ink()),'Illumination altered suspended dye');
  drop(175);
  const both=ink();
  assert(!same(first,both),'A new Ink stroke waited for the next solver step');
  sim.advance(1/60);
  const moving=ink();
  assert(!same(both,moving),'Frozen Ink motion');
  // The bell is composited later, so the general pigment layer must
  // still match the isolated one before either can stir the other.
  sim.emit(18,115,112,.7,331,{dx:0,dy:0,scale:1});
  assert(same(moving,ink()),'Ink changed when joining a mixed stroke');
  sim.clear();
  assert(!ink().some(Boolean),'Ink lingered after clear');
  const dye={elapsed:0,colours:[0xff0000,0x0000ff],
             ramp:Uint32Array.from({length:512},(_,i)=>i<256?0x1ff0000:0x10000ff)};
  drop(120,{palette:dye,offset:0});
  const redDye=ink();
  dye.elapsed=1;
  assert(!same(redDye,ink()),'Ink palette waited for a fluid step');
  return natural;
}"""


# Check JS and the optional SIMD path against the same generated poses.
RASTER = r"""async () => {
  const {rasterReady}=await import('./light-raster.js');
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const {makeLiquidOptics}=await import('./liquid-optics.js');
  const {makeIrisView,irisGeometry}=await import('./iris.js');
  const hand={illumination:true,x:130,y:100,pulse:.32,engagement:.7,
              eye:{x:103.49,y:133.21,pressure:.64,scatter:.12,blink:.17},scatter:.55};
  const base=new ImageData(240,240),frames=[];
  const sim=makeMaterialPhysics(),pigment=makePigment(),optics=makeLiquidOptics();
  const lens=makeIrisView(),canvas=document.createElement('canvas');
  canvas.width=canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const accelerated=await rasterReady;
  function save(){
    const pixels=ctx.getImageData(0,0,240,240).data;
    let raw='';
    for(let k=0;k<pixels.length;k+=4096)raw+=String.fromCharCode(...pixels.subarray(k,k+4096));
    frames.push(btoa(raw));
  }
  for(const id of [18,20,10]){
    sim.clear();
    for(let i=0;i<8;i++){
      const a=i*Math.PI*.25;
      sim.emit(id,120+90*Math.cos(a),120+90*Math.sin(a),.7,271+i*335,
               {dx:1,dy:0,scale:1,tint:i===1?0x1f08a54:0});
      sim.release();
    }
    for(let i=0;i<38;i++)sim.advance(1/60);
    const layer=pigment.shade(base,1,sim,10,20,false,hand);
    const raw=optics(layer,sim,base,.49,null,hand);
    ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);ctx.drawImage(raw,0,0);save();
    for(const mode of [5,15,16]){
      ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
      lens(ctx,raw,mode,irisGeometry(mode,hand.eye,.32,true),false,hand);
      save();
    }
  }
  return {accelerated,frames};
}"""


# The direct school draws onto black, with four display pixels per SIMD
# operation. Match those colours against the recorded, straight-alpha layer.
SCHOOL = r"""async () => {
  const {rasterReady}=await import('./light-raster.js');
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const {makeLiquidOptics}=await import('./liquid-optics.js');
  const {paintFreeSchool}=await import('./moon-light.js');
  const sim=makeMaterialPhysics(),pigment=makePigment(),optics=makeLiquidOptics();
  const base=new ImageData(240,240);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const read=()=>ctx.getImageData(0,0,240,240).data;
  const hand={illumination:true,x:185,y:102,pulse:.46,engagement:.57};
  const quick=()=>paintFreeSchool(ctx,sim,hand,.35);
  if(quick())throw Error('Empty school should use the regular path');
  const enabled=await rasterReady;
  const errors=[];
  for(const scale of [.25,1.15,2]){
    sim.clear();
    for(let i=0;i<8;i++){
      const a=i*Math.PI*.25;
      sim.emit(18,120+101*Math.cos(a),120+101*Math.sin(a),.7,271+i*335,
               {dx:1,dy:0,scale,tint:i===1?0x1f08a54:0});
      sim.release();
    }
    hand.illumination=false;
    if(quick())throw Error('Direct light leaked into classic');
    hand.illumination=true;
    if(!enabled)return quick()?'Missing fallback':null;
    for(const beat of [0,.27,.49,.76]){
      for(let i=0;i<17;i++)sim.advance(1/60);
      if(!paintFreeSchool(ctx,sim,hand,beat))throw Error('School brush unavailable');
      const actual=read();
      const layer=pigment.shade(base,1,sim,10,20,true,hand);
      const raw=optics(layer,sim,base,beat,pigment,hand);
      ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
      ctx.drawImage(raw,0,0);
      const reference=read();
      let peak=0,total=0,lit=0;
      for(let i=0;i<actual.length;i++)if(i%4!==3){
        const error=Math.abs(actual[i]-reference[i]);
        peak=Math.max(peak,error);total+=error;
        if(actual[i]||reference[i])lit++;
      }
      if(lit<100)throw Error('Missing Moon jellies');
      errors.push([scale,beat,total/lit,peak]);
    }
  }
  for(const field of ['honey','bubbles','bursts','bodies']){
    sim[field].push({mat:4});
    if(quick())throw Error('Direct school covered '+field);
    sim[field].pop();
  }
  return errors;
}"""


def compare_raster(browser, url, page):
    full = page.evaluate(RASTER)
    assert full['accelerated'], 'Could not load the bundled brush raster in Chrome'
    plain = browser.new_page()
    plain.route("**/light-raster.wasm", lambda route: route.fulfill(status=204))
    plain.goto(url)
    fallback = plain.evaluate(RASTER)
    assert not fallback['accelerated']
    assert plain.evaluate(SCHOOL) is None
    plain.close()
    school = page.evaluate(SCHOOL)
    assert len(school) == 12
    # The opaque path combines contributions in floating point before
    # rounding to the display. The recorded layer rounds after each mark.
    for scale, beat, average, peak in school:
        assert average < .5 and peak <= 6, (scale, beat, average, peak)
    print('PASS isolated Moon jellies against the recorded layer at three scales', flush=True)
    assert len(full['frames']) == len(fallback['frames']) == 12
    for n, (a, b) in enumerate(zip(full['frames'], fallback['frames'])):
        native, browser_ref = base64.b64decode(a), base64.b64decode(b)
        assert len(native) == len(browser_ref) == 240*240*4
        errors = [abs(x-y) for x, y in zip(native, browser_ref) if x != y]
        # SIMD stores its four colour channels in single precision. The
        # same anti-aliased pixel may cross a colour rounding threshold.
        assert max(errors, default=0) <= 2 and sum(errors) < 200, (n, len(errors), sum(errors))
    print("PASS illuminated brush and eye fallback against SIMD", flush=True)



def verify_packets(data):
    assert data.startswith(b"LOOP1 ") and data[9] == 10
    count, pos = int(data[6:9]), 10
    assert 1 < count <= 720
    for _ in range(count):
        size, crc = struct.unpack_from("<II", data, pos)
        frame = data[pos+8:pos+8+size]
        assert size <= 32768 and zlib.crc32(frame) == crc
        assert frame.endswith(b"WT02") and frame[-18] == 20
        length = int.from_bytes(frame[-6:-4], "little")
        assert length in (3, 4800)
        jpeg = frame[:-18-length]
        assert len(jpeg) <= 24*1024
        assert jpeg[:2] == b"\xff\xd8" and jpeg[-2:] == b"\xff\xd9"
        start = jpeg.index(b"\xff\xc0")
        assert jpeg[start+5:start+10] == b"\x00\xf0\x00\xf0\x03"
        assert all(jpeg[start+i] == 17 for i in (11, 14, 17))
        pos += 8+size
    assert pos == len(data) <= 6*1024*1024+10


def check_prism(browser, url):
    errors = []
    page = browser.new_page(viewport={"width": 1440, "height": 960}, accept_downloads=True)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    q = page.locator
    q("#reset").click()
    assert q("#light").get_attribute("aria-pressed") == "true"
    page.keyboard.press("l")
    assert q("#light").get_attribute("aria-pressed") == "false"
    q("#light").click()
    assert q("#light").get_attribute("aria-pressed") == "true"
    compare_raster(browser, url, page)
    page.evaluate(OPTICS)
    page.get_by_role("button", name="Glitter", exact=True).click()
    q("#play").click()
    assert q("#light").is_disabled()
    q("#screen").scroll_into_view_if_needed()
    stage = q("#screen").bounding_box()
    x, y = stage["x"]+stage["width"]/2, stage["y"]+stage["height"]/2
    span = stage["width"]*.27
    for index, palette in enumerate(("natural", "rainbow", "custom")):
        q("#materialColour").select_option(palette)
        if palette == "custom":
            q("#paletteSwatches input").evaluate_all("""nodes=>nodes.forEach(input=>{
              input.value='#ff0000';input.dispatchEvent(new Event('input',{bubbles:true}));
            })""")
        level = y+(index-1)*span*.63
        page.mouse.move(x-span, level)
        page.mouse.down()
        page.mouse.move(x+span, level, steps=10)
        page.mouse.up()
    page.wait_for_timeout(310)
    q("#stop").click()
    page.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
    assert q("#light").get_attribute("aria-pressed") == "true"
    page.mouse.click(x, y)
    q("#export").click()
    assert q("#downloadProceduralLoop").is_hidden()
    with tempfile.TemporaryDirectory() as tmp:
        with page.expect_download() as download:
            q("#downloadPendant").click()
        path = Path(tmp) / "prism.pendant.bin"
        download.value.save_as(path)
        verify_packets(path.read_bytes())
    q("#stop").click()
    q("#reset").click()
    assert not errors, errors
    page.close()
    print("PASS lit optics, Prism foil, named coverage, grain return and 4:4:4 packets", flush=True)


if __name__ == "__main__":
    from release import QuietHandler, StudioServer

    root = Path(__file__).resolve().parents[1]
    handler = partial(QuietHandler, directory=str(root / "dist"))
    with StudioServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome")
        check_prism(browser, f"http://127.0.0.1:{server.server_port}/")
        browser.close()
        server.shutdown()
