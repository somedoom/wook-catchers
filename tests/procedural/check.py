"""Compare native WOOK input and optics to the current Studio in Chrome."""

import base64
from functools import partial
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
from threading import Thread
import traceback
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests"))
from input_interruptions import check_interrupted_drag
from release import QuietHandler, StudioServer
sys.path.insert(0, str(ROOT / "firmware" / "procedural"))
from build_browser import source_digest

FIXTURES = """async () => {
  const {makeLoopRecording,encodeLoop}=await import('./loops.js');
  const encode=bytes=>btoa(Array.from(bytes, b=>String.fromCharCode(b)).join(''));
  const extensions=[
    null, ['colour',81,103,91], ['size',137], ['gaze',126,114,24],
    ['tint',41,191,242], ['palette',2,125], ['pop',129,140,9], ['tempo',113,64],
    ['grid',5], ['material',20]
  ];
  const seen=extensions.map((extension,i)=>{
    const material=i===7?18:4;
    const take=makeLoopRecording({mode:7,material,fold:10,materialSize:100,
                                  seed:124,phase:.65,flowTime:1.25});
    if(extension)take.add(...extension);
    if(i===5){take.add('swatch',90,173,220);take.add('swatch',222,141,46);take.add('phase',0,32,1);}
    take.brush({x:79,y:108},.5,null,false);
    take.capture(true);
    take.capture(false);
    take.brush({x:92,y:115},.8,{x:79,y:108},true);
    take.capture(false);
    take.add('mode',20);take.capture(true);take.capture(false);take.capture(false);
    return encode(encodeLoop(take,2));
  });
  return seen;
}"""

OPTICS = """async ({grid,folds=10,artTime=1.2,mode=7}) => {
  const {createMaterialEffects}=await import('./material-effects.js');
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const source=makeMaterialPhysics(),pigment=makePigment();
  const scene=document.createElement('canvas');scene.width=scene.height=240;
  const ctx=scene.getContext('2d');
  const light=ctx.createLinearGradient(0,0,195,240);
  for(const [at,colour] of [[0,'#302644'],[.27,'#a5cad6'],[.34,'#46394e'],[.55,'#211d30'],[.81,'#c19071'],[1,'#47445e']])
    light.addColorStop(at,colour);
  ctx.fillStyle=light;ctx.fillRect(0,0,240,240);
  for(let i=0;i<10;i++){
    source.emit(i%2?4:2,67+12*i,97+15*Math.sin(i),.7,110+i,{dx:0,dy:0,scale:1,held:false});
  }
  for(let i=0;i<11;i++)source.advance(1/60);
  const layer=pigment.shade(ctx.getImageData(0,0,240,240),1.2,source,10);
  const effect=createMaterialEffects();
  const prototype=CanvasRenderingContext2D.prototype;
  const get=prototype.getImageData, put=prototype.putImageData;
  let before,after;
  prototype.getImageData=function(...args){before=get.apply(this,args);return before;};
  prototype.putImageData=function(image,...args){after=image;return put.call(this,image,...args);};
  try{effect(layer,mode,artTime,folds,{x:120,y:120,dx:0,dy:0,grid});}
  finally{prototype.getImageData=get;prototype.putImageData=put;}
  const encode=data=>{
    let binary='';
    for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(binary);
  };
  return [encode(before.data),encode(after.data)];
}"""


BRUSH_FIXTURE = """
globalThis.studioBrushFixture = () => {
  const initial={mode:0,material:4,materialSize:100,fold:10,
                 seed:0xfffffffc,phase:Math.fround(.65),flowTime:0};
  mode=initial.mode;mat=initial.material;seed=initial.seed;
  phase=initial.phase;flowTime=0;materialSize=100;brushDistance=0;
  physics.clear();
  const take=makeLoopRecording(initial),deposits=[];
  let tick=0;
  const original=physics.emit;
  physics.emit=(mat,x,y,pressure,seed,{dx,dy,scale,held})=>{
    deposits.push([tick,seed,mat,x,y,pressure,scale,dx,dy,Number(held)]);
  };
  function stamp(x,y,pressure){
    const p={x,y};point=p;
    place(p,pressure/255);
    take.brush(p,pressure/255,null,false,materialSize);
  }
  function line(x,y,pressure){
    const p={x,y},from=point;
    penPressure=pressure/255;
    traceTip(p,true);
    take.brush(p,penPressure,from,Math.hypot(x-120,y-120)>97,materialSize);
  }
  try{
    stamp(20,120,128);line(21,138,170);take.capture(true);
    tick++;line(26,151,211);take.capture(false);
    tick++;
    $('matSize').value=150;$('matSize').oninput();
    line(36,159,210);take.capture(false);
    tick++;
    chooseMaterial(19);take.add('material',19);
    stamp(96,117,155);line(199,116,205);take.capture(true);
  }finally{physics.emit=original;}
  return {bytes:Array.from(encodeLoop(take,0)),deposits,phase};
};
globalThis.studioOverlappingSoapFixture = () => {
  mode=20;mat=2;materialSize=25;seed=15;hasPaint=false;paintHistory=null;effectHistory=null;
  physics.clear();
  // Two real 1.8 px films overlap near the rim. Rounding the newer film's
  // center to the nearest pixel puts it closer to the older film.
  place({x:235.12-.01454142583020257,y:120+.9898931997618803},.1);
  place({x:234.55+.9708145843022891,y:120+.19395629122558944},.1);
  $('play').onclick();
  record(performance.now());
  const p={x:234.55,y:120};
  const hit=bubbleAt(p);
  if(hit?.b!==physics.bubbles[1])throw Error('Expected the most recent overlapping film');
  popFilm(hit,p);
  record(performance.now()+100);
  state='live';
  const bytes=encodeCheckpointLoop(recording,0);
  const {x,y,r}=physics.bursts[0];
  return {bytes:Array.from(bytes),burst:[x,y,r]};
};
"""


def native_output(executable, data, args=()):
    return subprocess.run([str(executable), *args], input=data, capture_output=True)


def compare_events(executable, blob):
    result = native_output(executable, blob)
    assert result.returncode == 0, (result.returncode, result.stderr)
    header, sequences = result.stdout.decode().split("\n", 1)
    first, second, tail = sequences.split("end\n")
    assert first == second and not tail

    clip_count, = struct.unpack_from("<I", blob, 24)
    expected = []
    offset = 28
    previous = 0
    for clip_index in range(clip_count):
        ticks, count = struct.unpack_from("<II", blob, offset)
        offset += 8
        when = 0
        for _ in range(count):
            op, a, b, c = blob[offset:offset+4]
            offset += 4
            if op == 0:
                when += a + (b << 8) + (c << 16)
            else:
                expected.append(f"{previous+when} {op} {a} {b} {c}")
        expected.append(f"clip {previous} {clip_index} {ticks}")
        previous += ticks
    assert header == f"{blob[4]} {blob[7]} {blob[8]} {previous}"
    actual = first.splitlines()
    for is_clip in (False, True):
        assert [line for line in actual if line.startswith("clip ") == is_clip] == [
            line for line in expected if line.startswith("clip ") == is_clip]
    return previous


def check_bad_files(executable, take):
    def change(offset, data):
        return take[:offset] + data + take[offset+len(data):]
    bad = [
        take[:0], take[:28], take[:-1], take+b"\0", change(0, b"LOOP"),
        change(4, b"\xff"), change(5, b"\0"), change(16, struct.pack("<f", float("nan"))),
        change(24, b"\xff"*4), change(28, b"\xff"*4), change(32, b"\xff"*4),
        change(36, b"\xff"), change(36, b"\0\xff\xff\xff"),
    ]
    for data in bad:
        result = native_output(executable, data)
        assert 1 <= result.returncode <= 6 and result.stdout == b""


def check_mirror(page, executable):
    for grid in range(1, 7):
        pigment, reference = map(base64.b64decode, page.evaluate(OPTICS, {"grid": grid}))
        result = native_output(executable, pigment, [str(grid)])
        assert result.returncode == 0, result.stderr
        pixels = result.stdout
        assert len(pixels) == len(reference) and any(pixels)
        for i in range(0, len(pixels), 4):
            assert pixels[i+3] == reference[i+3], (grid, i//4, "coverage")
            if pixels[i+3]:
                assert pixels[i:i+3] == reference[i:i+3], (grid, i//4, "colour")
    black = bytes(240*240*4)
    assert native_output(executable, black, ["6"]).stdout == black
    print("PASS native Mirror Tiles, six grids, blank frame and Studio colour/coverage pixel for pixel")


def check_kaleidoscope(page, executable):
    for folds in (4,6,8,10,12,16):
        at = 1.2 + folds*.17
        paint, reference = map(base64.b64decode, page.evaluate(
            OPTICS, {"mode": 0, "folds": folds, "artTime": at}))
        result = native_output(executable, paint, ["kaleidoscope", str(folds), str(at)])
        assert result.returncode == 0 and len(result.stdout) == len(reference)
        assert result.stdout == reference, (folds, max(abs(a-b) for a,b in zip(result.stdout,reference)))
    print("PASS six Kaleidoscope fold counts match Studio pixel for pixel")


def check_brush(page, executable):
    # Add a reference fixture only in the test browser. The selected functions
    # and state are the real Studio call path, including sizing and rim motion.
    def expose_fixture(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + BRUSH_FIXTURE)

    page.route("**/studio.js?*", expose_fixture)
    page.reload()
    page.wait_for_function("typeof studioBrushFixture === 'function'")
    result = page.evaluate("studioBrushFixture()")
    native = native_output(executable, bytes(result["bytes"]), ["brush"])
    assert native.returncode == 0, native.stderr
    lines = native.stdout.decode().splitlines()
    assert abs(float(lines[-1]) - result["phase"]) < 1e-10
    assert len(lines) - 1 == len(result["deposits"])
    for row, expected in zip(lines[:-1], result["deposits"]):
        actual = list(map(float, row.split()))
        del actual[-2]  # The palette offset is internal for natural paint.
        assert all(abs(left-right) < 1e-8 for left,right in zip(actual, expected)), (actual, expected)
    print("PASS native brush spacing, seed wrap, material changes, pressure, rim motion and resizing against Studio")

    overlap = page.evaluate("studioOverlappingSoapFixture()")
    data = bytes(overlap["bytes"])
    ticks, count = struct.unpack_from("<II", data, 28)
    assert ticks == 2
    offset = next(i for i in range(36, 36+4*count, 4) if data[i] == 19)
    assert data[offset:offset+4] == bytes((19,1,2,0))
    replay = native_output(executable, data, ["material-state"])
    assert replay.returncode == 0, replay.stderr
    burst = next(row for row in replay.stdout.decode().splitlines() if row.startswith("b "))
    actual = list(map(float, burst.split()[1:4]))
    assert all(abs(a-b)<1e-10 for a,b in zip(actual,overlap["burst"])), (actual,overlap["burst"])
    for payload in (bytes((2,2,0)),bytes((1,57,0))):
        invalid = data[:offset+1]+payload+data[offset+4:]
        assert native_output(executable, invalid).returncode != 0
    legacy = data[:offset+1]+bytes((235,120,2))+data[offset+4:]
    assert compare_events(executable, legacy) == 2
    print("PASS procedural replay pops the film selected by Studio on an overlapping rim tap")


def check_motion(executable, file, telemetry):
    state = native_output(executable, file, ["material-state"])
    assert state.returncode == 0, state.stderr
    rows = state.stdout.decode().splitlines()
    assert len(rows) == len(telemetry)
    for got, expected in zip(rows, telemetry):
        actual = got.split()
        if isinstance(expected[0], str):
            assert actual[0] == expected[0]
            actual, expected = actual[1:], expected[1:]
        assert len(actual) == len(expected)
        assert all(abs(float(a)-b) < 2e-10 for a,b in zip(actual, expected)), (got, expected)


def check_soap(page, executable, live_download):
    assert live_download[8] == 2
    assert native_output(executable, live_download, ["material-state"]).returncode == 0
    fixture = page.evaluate(Path(__file__).with_name("material-fixture.js").read_text())
    file = base64.b64decode(fixture["file"])
    check_motion(executable, file, fixture["telemetry"])

    worst = 0
    for sample in fixture["snapshots"]:
        expected = base64.b64decode(sample["raw"])
        result = native_output(executable, file, ["material-film", str(sample["tick"])])
        assert result.returncode == 0 and len(result.stdout) == len(expected)
        largest = max(abs(actual-reference) for actual,reference in zip(result.stdout, expected))
        assert largest <= 1, (sample["tick"], largest)
        worst = max(worst, largest)

    print(f"PASS native soap solver, 96 ticks of Studio positions, pop and recoil; raw film maximum error {worst}/255")
    visible = [(y*240+x)*4 for y in range(240) for x in range(240)
               if (2*x+1-240)**2+(2*y+1-240)**2 < 240**2]
    reports = []
    for sample in fixture["snapshots"]:
        expected = base64.b64decode(sample["screen"])
        result = native_output(executable, file, ["material-screen", str(sample["tick"])])
        assert result.returncode == 0 and len(result.stdout) == len(expected)
        painted = [i for i in visible if any(result.stdout[i:i+3]) or any(expected[i:i+3])]
        errors = [abs(result.stdout[i+c]-expected[i+c]) for i in painted for c in range(3)]
        mean = sum(errors) / max(1, len(errors))
        reports.append((sample["tick"], len(painted), round(mean, 2), max(errors, default=0)))
        has_burst = sample["hasBurst"]
        assert mean <= (1.0 if has_burst else .03), reports[-1]
        assert max(errors, default=0) <= (40 if has_burst else 1), reports[-1]
    print(f"PASS native display (tick, painted pixels, mean and worst RGB error): {reports}")
    return fixture

def check_palettes(page, executable):
    stops = ['ff415f','ff9d32','ffe354','57df80','27cee9','6178ff','b65cff',
             'ff58ba','000000','ffffff','ff0000','0000ff','00ff00','888888']
    pairs = [(a,b,k/256) for a in stops for b in stops for k in (1,18,64,127,128,196,212,255)]
    expected = page.evaluate("""pairs=>{
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      return pairs.map(([a,b,k])=>{
        ctx.fillStyle='color-mix(in oklch shorter hue,#'+a+' '+(1-k)*100+'%,#'+b+')';
        ctx.fillRect(0,0,1,1);
        const [r,g,b8]=ctx.getImageData(0,0,1,1).data;
        return r<<16|g<<8|b8;
      });
    }""",pairs)
    inputs = "".join(f"{int(a,16)} {int(b,16)} {t}\n" for a,b,t in pairs).encode()
    result = native_output(executable, inputs, ["palette"])
    native = list(map(int, result.stdout.split()))
    assert result.returncode == 0 and len(native) == len(expected)
    assert all(abs((a>>s&255)-(b>>s&255))<=1 for a,b in zip(native,expected) for s in (0,8,16))

    fixture = page.evaluate(Path(__file__).with_name("material-fixture.js").read_text(), {"extended":True})
    file = base64.b64decode(fixture["file"])
    tints = native_output(executable,file,["material-tints"])
    assert tints.returncode == 0
    native = [list(map(int,row.split())) for row in tints.stdout.splitlines()]
    assert len(native) == len(fixture["tints"])
    for a,b in zip(native,fixture["tints"]):
        assert a[0] == b[0] and a.index(-1) == b.index(-1) and len(a) == len(b)
        for x,y in zip(a[1:],b[1:]):
            assert (x>>24) == (y>>24)
            assert all(abs((x>>s&255)-(y>>s&255))<=1 for s in (0,8,16)), (a[0],x,y)
    for sample in fixture["snapshots"]:
        expected = base64.b64decode(sample["screen"])
        native = native_output(executable,file,["material-screen",str(sample["tick"])]).stdout
        assert len(native) == len(expected)
        error = [abs(native[i+c]-expected[i+c]) for i in range(0,len(native),4)
                 if (any(native[i:i+3]) or any(expected[i:i+3]))
                 and (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2 < 240**2
                 for c in range(3)]
        assert max(error,default=0) <= 40 and sum(error)/max(1,len(error)) <= 1.0, (
            sample["tick"],max(error,default=0),sum(error)/max(1,len(error)))
    print("PASS animated OKLCH palette replacement, original film and burst colours, and WOOK Kaleidoscope replay")
    return fixture


def check_glitter(page, executable):
    code=Path(__file__).with_name("material-fixture.js").read_text()
    for mixed in (False,True):
        fixture=page.evaluate(code,{"glitter": True,"mixed":mixed,"extended":mixed})
        data=base64.b64decode(fixture["file"])
        check_motion(executable,data,fixture["telemetry"])
        max_film, max_screen = 0, 0
        visible = [i for i in range(0,240*240*4,4)
                   if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2 < 240**2]
        for sample in fixture["snapshots"]:
            tick=str(sample["tick"])
            raw=base64.b64decode(sample["raw"])
            result=native_output(executable,data,["material-film",tick])
            assert result.returncode==0 and len(result.stdout)==len(raw)
            error=max(abs(a-b) for a,b in zip(raw,result.stdout))
            assert error<=2, (mixed,tick,error)
            max_film=max(max_film,error)
            screen=base64.b64decode(sample["screen"])
            result=native_output(executable,data,["material-screen",tick])
            assert result.returncode==0 and len(result.stdout)==len(screen)
            errors=[abs(result.stdout[i+c]-screen[i+c]) for i in visible for c in range(3)
                    if any(result.stdout[i:i+3]) or any(screen[i:i+3])]
            largest=max(errors,default=0)
            assert largest <= (40 if sample["hasBurst"] else 2), (mixed,tick,largest)
            max_screen=max(max_screen,largest)
        if mixed:
            check_mixed_response(page,executable,data,fixture)
            check_mixed_take(page,executable,fixture)
        label="mixed Soap Bubbles and Glitter" if mixed else "Glitter"
        print(f"PASS {label} native motion and display, maximum raw/screen RGB errors {max_film}/{max_screen}")


def check_checkpoint(page, executable):
    fixture = page.evaluate(Path(__file__).with_name("material-fixture.js").read_text(),
                            {"checkpoint": True, "mixed": True, "glitter": True, "extended": True})
    data = base64.b64decode(fixture["file"])
    assert data[4] == 11 and data[-4:] == b"SNP1"
    assert compare_events(executable, data) == 10
    check_motion(executable, data, fixture["telemetry"])
    assert fixture["telemetry"][0][3] and fixture["telemetry"][0][4]
    for sample in fixture["snapshots"]:
        raw = base64.b64decode(sample["raw"])
        pigment = native_output(executable, data, ["material-film", str(sample["tick"])])
        assert pigment.returncode == 0 and len(pigment.stdout) == len(raw)
        assert max(abs(a-b) for a,b in zip(pigment.stdout, raw)) <= 2
        reference = base64.b64decode(sample["screen"])
        frame = native_output(executable, data, ["material-screen", str(sample["tick"])])
        assert frame.returncode == 0 and len(frame.stdout) == len(reference)
        errors = [abs(frame.stdout[i+c]-reference[i+c]) for i in range(0, len(reference), 4)
                  if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2 < 240**2
                  for c in range(3)]
        assert max(errors) <= 20 and sum(errors)/len(errors) <= .25, (
            sample["tick"], max(errors), sum(errors)/len(errors))

    payload_size = struct.unpack_from("<I", data, len(data)-8)[0]
    payload = len(data)-8-payload_size
    assert data[payload+52] == 1  # The fixture includes the shared wake.
    malformed = [
        data[:-1], data[:-4]+b"BAD!",
        data[:-8]+struct.pack("<I", 0xffffffff)+data[-4:],
        data[:payload+14]+struct.pack("<d", float("nan"))+data[payload+22:],
        data[:payload+47]+bytes([255])+data[payload+48:],
        data[:payload+50]+struct.pack("<H", 441)+data[payload+52:],
        data[:-12]+struct.pack("<f", float("inf"))+data[-8:],
        data[:-8]+b"\x00"+struct.pack("<I", payload_size+1)+data[-4:],
    ]
    for sample in malformed:
        assert native_output(executable, sample, ["material-state"]).returncode == 11

    rewind = native_output(executable, data, ["material-mix", "0", "5", "0"])
    stride = 240*240*4
    assert rewind.returncode == 0 and len(rewind.stdout) == 3*stride
    assert rewind.stdout[:stride] == rewind.stdout[-stride:]
    print("PASS procedural checkpoint with existing film, burst, foil, animated tint and shared wake, including malformed input and backward seek")


def check_timing(page, executable):
    fixture = page.evaluate(Path(__file__).with_name("material-fixture.js").read_text(),
                            {"checkpoint": True, "mixed": True, "glitter": True, "extended": True,
                             "timed": True})
    data = base64.b64decode(fixture["file"])
    assert data[4] == 12 and compare_events(executable, data) == 10
    check_motion(executable, data, fixture["telemetry"])
    legacy = native_output(executable, base64.b64decode(fixture["legacyCheckpoint"]), ["material-state"])
    assert legacy.returncode == 0
    actual = native_output(executable, data, ["material-state"])
    assert legacy.stdout != actual.stdout
    worst = 0
    for sample in fixture["snapshots"]:
        raw = base64.b64decode(sample["raw"])
        pigment = native_output(executable, data, ["material-film", str(sample["tick"])])
        assert pigment.returncode == 0 and len(pigment.stdout) == len(raw)
        worst = max(worst, max(abs(a-b) for a,b in zip(pigment.stdout, raw)))
    assert worst <= 2, worst

    _, cue_count = struct.unpack_from("<II", data, 28)
    commands = range(36, 36+cue_count*4, 4)
    clock = next(i for i in commands if data[i] == 22)
    physics = next(i for i in commands if data[i] == 23)
    detail = next(i for i in commands if data[i] == 24)
    fine = next(i for i in commands if data[i] == 25)
    for offset, argument in ((clock,b"\xff\xff\xff"), (physics,b"\x00\x00\x00"),
                             (physics,b"\x0b\x00\x00"), (physics,b"\x01\x02\x00")):
        invalid = data[:offset+1]+argument+data[offset+4:]
        assert native_output(executable, invalid).returncode != 0
    for offset in (clock,physics):
        unpaired = data[:offset]+bytes([15,0,0,0])+data[offset+4:]
        assert native_output(executable, unpaired).returncode != 0
    detached_detail = data[:detail+4]+bytes([15,0,0,0])+data[detail+8:]
    assert native_output(executable, detached_detail).returncode != 0
    orphan_fine = data[:fine-4]+bytes([15,0,0,0])+data[fine:]
    assert native_output(executable, orphan_fine).returncode != 0
    version_eleven = data[:4]+bytes([11])+data[5:]
    assert native_output(executable, version_eleven).returncode != 0
    print(f"PASS recorded Studio substep counts, ordered gestures, flow freeze and palette clock over "
          f"ten captured frames; maximum raw RGB error {worst}/255")


def check_projections(page, executable):
    code = Path(__file__).with_name("material-fixture.js").read_text()
    touch_code = Path(__file__).with_name("touch-fixture.js").read_text()
    visible = [i+c for i in range(0,240*240*4,4)
               if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2 < 240**2
               for c in range(3)]
    for mode,label in ((3,"vortex"),(6,"lava"),(13,"crystal"),(14,"solar")):
        capture = page.evaluate(code, {"effect":mode,"checkpoint":True,"timed":True,
                                       "mixed":True,"extended":True,"glitter":True})
        data = base64.b64decode(capture["file"])
        assert data[4] == (15 if mode==3 else 12) and data[7] == mode and compare_events(executable,data) == 10
        check_motion(executable,data,capture["telemetry"])
        worst, mean = 0, 0
        for sample in capture["snapshots"]:
            tick = str(sample["tick"])
            screen = base64.b64decode(sample["screen"])
            frame = native_output(executable,data,["material-screen",tick])
            assert frame.returncode == 0 and len(frame.stdout) == len(screen)
            errors = [abs(screen[i]-frame.stdout[i]) for i in visible]
            worst = max(worst,max(errors))
            mean = max(mean,sum(errors)/len(errors))
            assert max(errors) <= (65 if sample["hasBurst"] else 3), (mode,tick,max(errors))
            profile = base64.b64decode(sample["profile"])
            response = native_output(executable,data,["material-profile",tick])
            assert response.returncode == 0 and len(profile) == len(response.stdout)
            profile_error = sum(abs(a-b) for a,b in zip(profile,response.stdout))/len(profile)
            assert profile_error <= .035, (mode,tick,profile_error)
        assert mean <= .07, (mode,mean)

        first = capture["snapshots"][0]
        phase = first["pose"]["phase"] if first["pose"] else 0
        events = [["s",30,109,119],["e",99],["p",130,31],["f",300,35],["s",412,145,103],
                  ["f",630,38],["p",835,40],["m",850,126,135],["p",870,20],["e",881],
                  ["p",981,38],["p",1251,40]]
        ref = page.evaluate(touch_code,{"mode":label,"grid":8,"phase":phase,
                            "frames":[first["screen"]]*2,"events":events,"profile":first["profile"]})
        pixels = base64.b64decode(first["screen"])
        commands = "".join(" ".join(map(str,event))+"\n" for event in events).encode()
        response = native_output(executable,pixels*2+base64.b64decode(first["profile"])+commands,
                                 ["touch-mixed",str(mode),"8",str(phase)])
        stride = len(pixels)
        assert response.returncode == 0 and len(response.stdout) == stride*len(ref)
        assert any(response.stdout[i:i+stride] != pixels for i in range(0,len(response.stdout),stride))
        for i, image in enumerate(ref):
            target = base64.b64decode(image)
            assert all(abs(target[p]-response.stdout[i*stride+p]) <= 1 for p in visible), (mode,i)

        if mode==3:
            _, count = struct.unpack_from("<II",data,28)
            hold = next(i for i in range(36,36+count*4,4) if data[i]==36)
            bad_hold = data[:hold+1]+b"\x01"+data[hold+2:]
            assert native_output(executable,bad_hold).returncode != 0
            size, = struct.unpack_from("<I",data,len(data)-8)
            movement = len(data)-8-1
            assert size>41 and data[movement] in (0,1)
            bad_checkpoint = data[:movement]+b"\x02"+data[movement+1:]
            assert native_output(executable,bad_checkpoint,["material-state"]).returncode != 0

        if mode in (6,13):
            op=26 if mode==6 else 30
            _, cue_count = struct.unpack_from("<II",data,28)
            off = next(i for i in range(36,36+cue_count*4,4) if data[i]==op)
            orphan = data[:off]+bytes([15,0,0,0])+data[off+4:]
            out_of_range = data[:off+1]+b"\xff\xff\xff"+data[off+4:]
            for malformed in (orphan,out_of_range):
                assert native_output(executable,malformed).returncode != 0
            if mode==13:
                area = next(i for i in range(36,36+cue_count*4,4) if data[i]==34)
                impossible = data[:area+1]+(240*240*255).to_bytes(3,"little")+data[area+4:]
                assert native_output(executable,impossible).returncode != 0
        print(f"PASS {label} motion, projection, response and touchback, maximum/mean display RGB errors "
              f"{worst}/{mean:.3f}")


def check_lava(page, executable):
    code = Path(__file__).with_name("material-fixture.js").read_text()
    visible = [i+c for i in range(0,240*240*4,4)
               if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2 < 240**2
               for c in range(3)]
    empty = base64.b64decode(page.evaluate("""async ()=>{
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {makeLoopRecording}=await import('./loops.js');
      const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
      const {naturalColour}=await import('./colour.js');
      const initial={mode:20,material:6,phase:.65,flowTime:0,seed:10,fold:10,size:100,grid:2,
                     colour:naturalColour(),brushDistance:0};
      const record=makeLoopRecording(initial,{timed:true});
      record.checkpoint=captureCheckpoint(makeMaterialPhysics().checkpoint(),initial);
      record.capture(true);
      record.clock(.04);record.brush({x:112,y:120},.7,null,false);
      record.physics(2,true);record.capture(false);
      return btoa(String.fromCharCode(...encodeCheckpointLoop(record,0)));
    }"""))
    assert empty[4]==13 and empty[-4:]==b"SNP1" and compare_events(executable,empty)==2
    before = native_output(executable,empty,["material-screen","0"])
    after = native_output(executable,empty,["material-screen","1"])
    assert before.returncode==after.returncode==0
    assert not any(before.stdout[i] for i in range(len(before.stdout)) if i%4!=3)
    assert any(after.stdout[i] for i in range(len(after.stdout)) if i%4!=3)

    for mode,mixed in ((6,False),(20,False),(3,False),(6,True),(20,True),(3,True)):
        take = page.evaluate(code, {"effect":mode,"checkpoint":True,"timed":True,"lava":True,
                                    "mixed":mixed,"extended":True})
        data = base64.b64decode(take["file"])
        assert data[4]==(15 if mode==3 else 13) and data[-4:]==b"SNP2" and compare_events(executable,data)==10
        assert any(row[0]=="l" for row in take["telemetry"])
        if mixed:
            assert any(row[0]=="g" for row in take["telemetry"])
            # This fixture skips manual pops and paints a film into fresh lava.
            assert take["snapshots"][0]["hasBurst"]
        check_motion(executable,data,take["telemetry"])
        largest = mean = 0
        for frame in take["snapshots"]:
            expected = base64.b64decode(frame["screen"])
            actual = native_output(executable,data,["material-screen",str(frame["tick"])])
            assert actual.returncode==0 and len(actual.stdout)==len(expected)
            errors = [abs(expected[i]-actual.stdout[i]) for i in visible]
            largest = max(largest,max(errors))
            mean = max(mean,sum(errors)/len(errors))
            if mode==3:
                assert max(errors)<=(50 if frame["hasBurst"] else 3), (mode,mixed,frame["tick"],max(errors))
            if frame["profile"]:
                ref = base64.b64decode(frame["profile"])
                response = native_output(executable,data,["material-profile",str(frame["tick"])])
                assert response.returncode==0 and len(response.stdout)==len(ref)
                assert sum(abs(a-b) for a,b in zip(ref,response.stdout))/len(ref)<=.04
        assert largest <= (50 if mode==3 and mixed else 42 if mixed else 3)
        assert mean <= (.30 if mixed else .04), (mode,mixed,largest,mean)
        print(f"PASS Lava motion and display in mode {mode}, mixed={mixed}, "
              f"maximum/mean RGB errors {largest}/{mean:.3f}")

        if mode==6 and not mixed:
            length = struct.unpack_from("<I",data,len(data)-8)[0]
            off = len(data)-8-length
            tracks = struct.unpack_from("<H",data,off+46)[0]
            particle = off+55
            for _ in range(tracks):
                particle+=2+3*data[particle]
            assert data[off+50:off+52]==bytes(2) and data[particle]==6
            for malformed in (
                data[:particle]+bytes([18])+data[particle+1:],
                data[:particle+49]+struct.pack("<d",1.1)+data[particle+57:],
                data[:off+46]+struct.pack("<H",303)+data[off+48:],
                data[:4]+bytes([12])+data[5:],
            ):
                assert native_output(executable,malformed,["material-state"]).returncode==11

        if mode in (3,6) and not mixed:
            label="vortex" if mode==3 else "lava"
            events = [["s",30,104,108],["e",95],["p",135,40],["s",280,109,110],
                      ["f",610,40],["p",810,38],["m",845,139,124],["p",870,25],
                      ["e",885],["p",995,38],["p",1200,40]]
            sampled = page.evaluate("""async ({file,events})=>{
              const response=await fetch('firmware-sim.wasm');
              const api=(await WebAssembly.instantiate(await response.arrayBuffer())).instance.exports;
              api._initialize();
              const input=Uint8Array.from(atob(file),c=>c.charCodeAt(0));
              new Uint8Array(api.memory.buffer,api.wook_input(),input.length).set(input);
              if(api.wook_open(input.length)||!api.wook_frames())throw Error('Open failed');
              function render(now,dt){
                if(!api.wook_render(0,now,dt))throw Error('Render failed');
                const rgba=new Uint8Array(api.memory.buffer,api.wook_pixels(),240*240*4);
                let binary='';
                for(let i=0;i<rgba.length;i+=8192)binary+=String.fromCharCode(...rgba.subarray(i,i+8192));
                return btoa(binary);
              }
              const base=render(0,0), frames=[];
              for(const [op,now,a,b] of events){
                if(op==='f'||op==='p'){
                  const frame=render(now,a);
                  if(op==='p')frames.push(frame);
                }else api.wook_touch({s:0,m:1,e:2,c:3}[op],a??120,b??120,now);
              }
              return {base,frames};
            }""", {"file":take["file"],"events":events})
            expected = page.evaluate(Path(__file__).with_name("touch-fixture.js").read_text(),
                                     {"mode":label,"grid":1,"frames":[sampled["base"]]*2,
                                      "events":events,"profile":[.63,.57,.21]})
            assert len(sampled["frames"])==len(expected)
            assert any(frame!=sampled["base"] for frame in sampled["frames"])
            for wasm,studio in zip(sampled["frames"],expected):
                raw,ref=base64.b64decode(wasm),base64.b64decode(studio)
                assert max(abs(raw[i]-ref[i]) for i in visible)<=2
            print(f"PASS Lava tap, hold, drag and release in the browser firmware simulator in {label}")


# The portable command renderer implements classic light. Exercise that
# setting explicitly. The default frame path is checked by tests/prism.py.
def record_capture_pixels(page):
    page.evaluate("""() => {
      const original=HTMLCanvasElement.prototype.toBlob;
      window.checkpointFrames=[];
      HTMLCanvasElement.prototype.toBlob=function(...args){
        if(this.id==='screen'&&args[1]==='image/webp'){
          const rgba=this.getContext('2d').getImageData(0,0,240,240).data;
          let binary='';
          for(let i=0;i<rgba.length;i+=8192)binary+=String.fromCharCode(...rgba.subarray(i,i+8192));
          window.checkpointFrames.push(btoa(binary));
        }
        return original.apply(this,args);
      };
    }""")


def check_checkpoint_download(browser, url, executable, mode=20, name="Free play", lava=False):
    reports = []
    for width in (390, 1220):
        page = browser.new_page(viewport={"width":width,"height":850})
        page.goto(url+'?light=0')
        screen = page.locator("#screen")
        if mode!=20:
            bank = "Motion" if mode in (3,6) else "Studio"
            page.locator("#modeBanks").get_by_role("button",name=bank,exact=True).click()
            page.get_by_role("button",name=name,exact=True).click()
        box = screen.bounding_box()
        if lava:
            page.get_by_role("button",name="Lava",exact=True).click()
            for fraction in (.39,.53,.69):
                screen.click(position={"x":box["width"]*fraction,"y":box["height"]*.56})
        else:
            # Both populations are painted before recording is armed.
            screen.click(position={"x":box["width"]*.46,"y":box["height"]*.51})
            page.get_by_role("button", name="Glitter", exact=True).click()
            if mode==13:
                screen.focus()
                for _ in range(4):
                    screen.press("ArrowRight")
            else:
                screen.click(position={"x":box["width"]*.69,"y":box["height"]*.49})
        record_capture_pixels(page)
        page.locator("#play").click()
        screen.scroll_into_view_if_needed()
        box = screen.bounding_box()
        start = (.5,.5) if mode==3 else (.26,.32)
        x, y = box["x"]+box["width"]*start[0], box["y"]+box["height"]*start[1]
        page.mouse.move(x,y)
        page.mouse.down()
        for i in range(1,9):
            page.mouse.move(x+i*box["width"]*(.039 if mode==3 else .059),y+i*box["height"]*.041)
        page.wait_for_timeout(135)
        page.mouse.up()
        page.wait_for_timeout(180)
        page.locator("#stop").click()
        page.locator("#export").click()
        button = page.locator("#downloadProceduralLoop")
        box = button.bounding_box()
        assert box and box["x"] >= 0 and box["x"]+box["width"] <= width
        with page.expect_download() as download:
            button.click()
        data = download.value.path().read_bytes()
        assert download.value.suggested_filename == "wook_procedural.bin"
        assert data[4] == (15 if mode==3 else 13 if lava else 12) and data[7] == mode
        state = native_output(executable, data, ["material-state"])
        assert state.returncode == 0
        first_frame = state.stdout.decode().splitlines()
        if lava:
            assert first_frame[1].startswith("l "), (width,first_frame[:8])
        else:
            assert int(first_frame[0].split()[3]) > 0 and any(row.startswith("g ") for row in first_frame), (
                width,first_frame[:8])
        captured = page.evaluate("window.checkpointFrames")
        assert compare_events(executable,data) == len(captured) and len(captured) >= 4
        max_error = 0
        for tick, image in enumerate(captured):
            expected = base64.b64decode(image)
            frame = native_output(executable, data, ["material-screen", str(tick)])
            assert frame.returncode == 0 and len(frame.stdout) == len(expected)
            errors = [abs(frame.stdout[i+c]-expected[i+c]) for i in range(0, len(expected), 4)
                      if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2 < 240**2
                      for c in range(3)]
            error = max(errors)
            if tick==0 and mode==20:
                assert error <= 2, (width,error)
            assert sum(value>20 for value in errors)/len(errors) <= .002, (mode,width,tick,error)
            assert sum(errors)/len(errors) <= .15, (mode,width,tick,error,sum(errors)/len(errors))
            max_error = max(max_error,error)
        reports.append((width,len(captured),max_error))
        page.locator("#export").click()
        with page.expect_download() as download:
            page.locator("#downloadLoop").click()
        assert download.value.path().read_bytes()[4] <= 10
        page.close()
    print(f"PASS Studio {name} downloads, viewport widths, frame counts and maximum RGB error {reports}")


def check_mixed_response(page, executable, file, fixture):
    checked = {}
    for sample in fixture["snapshots"]:
        if not sample["profile"]:
            continue
        tick = sample["tick"]
        expected = base64.b64decode(sample["profile"])
        result = native_output(executable,file,["material-profile",str(tick)])
        assert result.returncode == 0 and len(result.stdout) == len(expected) == 4800
        errors = [abs(a-b) for a,b in zip(result.stdout,expected)]
        assert max(errors) <= (6 if sample["hasBurst"] else 2), (tick,max(errors),sum(errors)/len(errors))
        checked[tick] = (sample, result.stdout)
    assert 4 in checked and 8 in checked
    sample, native_map = checked[8]
    frame = base64.b64decode(sample["screen"])
    events = [["p",0,0],["s",20,114,123],["f",90,35],["f",390,40],["p",520,40],
              ["m",530,141,116],["f",551,30],["p",611,40],["e",617],["p",674,33],["p",894,40]]
    reference = page.evaluate(Path(__file__).with_name("touch-fixture.js").read_text(),
                              {"mode":"kaleidoscope","grid":8,"frames":[sample["screen"]]*2,
                               "events":events,"profile":sample["profile"]})
    trace = "\n".join(" ".join(map(str,e)) for e in events).encode()
    result = native_output(executable,frame*2+native_map+trace,["touch-mixed","2","8"])
    assert result.returncode == 0 and len(result.stdout) == len(reference)*len(frame)
    visible = [i for i in range(0,len(frame),4)
               if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2 < 240**2]
    max_error = 0
    for j,raster in enumerate(reference):
        actual = result.stdout[j*len(frame):(j+1)*len(frame)]
        browser = base64.b64decode(raster)
        errors = [abs(actual[i+c]-browser[i+c]) for i in visible for c in range(3)]
        max_error = max(max_error,max(errors))
        assert max(errors) <= 12 and sum(errors)/len(errors) <= .15, (j,max(errors),sum(errors)/len(errors))
    assert any(result.stdout[j*len(frame):(j+1)*len(frame)] != frame for j in range(1,len(reference)))
    print(f"PASS mixed-material response and live hold/drag/release, maximum display error {max_error}/255")


def check_mixer(page, executable, frames):
    code = Path(__file__).with_name("mixer-fixture.js").read_text()
    fixtures = [
        ([1], []),
        ([27], []),
        ([1, 6, 4, 27, 40], []),
        ([25, 23, 51], [((i % 37)*.051) % 1 if i % 6 else -1 for i in range(99)]),
    ]
    for i,(lengths, phases) in enumerate(fixtures):
        result = page.evaluate(code, {"lengths": lengths, "phases": phases,
                                     "a": frames[0] if i == 0 else None,
                                     "b": frames[1] if i == 0 else None})
        inputs = [len(lengths), *lengths, *phases]
        actual = native_output(executable, " ".join(map(str, inputs)).encode(), ["timeline"])
        assert actual.returncode == 0
        entries = [line.split() for line in actual.stdout.decode().splitlines()]
        assert len(entries) == len(result["timeline"])
        for (first,second,mix),(expect_a,expect_b,expect_mix) in zip(entries,result["timeline"]):
            assert (int(first),int(second)) == (expect_a,expect_b)
            assert abs(float(mix)-expect_mix) < 1e-12
        if "blends" not in result:
            continue
        panels = b"".join(map(base64.b64decode, frames))
        for blend in result["blends"]:
            style, amount = blend["style"], blend["amount"]
            native = native_output(executable, panels, ["mix",str(style),str(amount)])
            reference = base64.b64decode(blend["rgba"])
            assert native.returncode == 0 and len(native.stdout) == len(reference)
            errors = [abs(a-b) for a,b in zip(native.stdout,reference)]
            mean, worst = sum(errors) / len(errors), max(errors)
            assert mean <= .4 and worst <= (12 if style==2 else 2), (style,amount,mean,worst)
    print("PASS native clip overlap and wrap including glow phases, and all three Studio blends")


def check_mixed_take(page, executable, fixture):
    code = Path(__file__).with_name("mixer-fixture.js").read_text()
    scenes = {item["tick"]:item["screen"] for item in fixture["snapshots"]}
    timeline = page.evaluate(code, {"lengths": [8,55,33], "phases": []})["timeline"]
    seam_ticks = [(6,8), (57,63), (94,0), (6,8)]
    frame_indices = []
    for a,b in seam_ticks:
        frame_indices.append(next(i for i,entry in enumerate(timeline) if entry[:2] == [a,b]))
    result = native_output(executable, base64.b64decode(fixture["file"]),
                           ["material-mix", *map(str,frame_indices)])
    stride = 240*240*4
    assert result.returncode == 0 and len(result.stdout) == len(frame_indices)*stride
    assert result.stdout[:stride] == result.stdout[-stride:]
    for j, at in enumerate(frame_indices):
        a,b,t = timeline[at]
        expected = page.evaluate(code, {"lengths":[1],"phases":[],"a":scenes[a],"b":scenes[b],
                                         "levels":[t],"styles":[0]})["blends"][0]["rgba"]
        reference = base64.b64decode(expected)
        actual = result.stdout[j*stride:(j+1)*stride]
        errors = [abs(actual[i+c]-reference[i+c])
                  for i in range(0,stride,4) if any(actual[i:i+3]) or any(reference[i:i+3])
                  for c in range(3)
                  if (2*((i//4)%240)+1-240)**2 + (2*((i//4)//240)+1-240)**2 < 240**2]
        assert errors and sum(errors)/len(errors) <= 1.0 and max(errors) <= 40
    print("PASS native WOOK-to-display takes across both authored seams, wrap and rewind")


def check_touchback(page, executable, frames):
    code = Path(__file__).with_name("touch-fixture.js").read_text()
    events = [
        ["p",0,0], ["s",10,102,120], ["f",32,32], ["e",56], ["p",128,30],
        ["s",410,104,121], ["f",450,40], ["f",600,40], ["f",740,40], ["p",799,40],
        ["m",801,88,123], ["p",805,6], ["m",807,151,118], ["p",816,11], ["p",836,20], ["m",840,164,133], ["e",841], ["p",876,27],
        ["f",921,31], ["p",959,38], ["s",1040,17,125], ["m",1047,156,217],
        ["c",1050], ["p",1074,32], *[["f",i,40] for i in range(1120,4560,40)], ["p",4600,40],
    ]
    stride = 240*240*4
    for i,(mode,grid,frame) in enumerate(zip(("free","tiles","kaleidoscope"),(1,5,8),frames)):
        samples = [frame,frame]
        browser = page.evaluate(code, {"mode":mode,"grid":grid,"frames":samples,"events":events})
        original = base64.b64decode(frame)
        trace = "\n".join(" ".join(map(str,event)) for event in events).encode()
        native = native_output(executable, original*2+trace, ["touch",str(i),str(grid)])
        assert native.returncode == 0 and len(native.stdout) == len(browser)*stride
        assert native.stdout[:stride] == original and native.stdout[-stride:] == original, mode
        different = 0
        for j, data in enumerate(browser):
            ref, actual = base64.b64decode(data), native.stdout[j*stride:(j+1)*stride]
            errors = [abs(actual[p+c]-ref[p+c]) for p in range(0,stride,4)
                      if (2*((p//4)%240)+1-240)**2+(2*((p//4)//240)+1-240)**2 < 240**2
                      for c in range(3)]
            assert max(errors) <= 1, (mode,j,max(errors))
            different += actual != original
        if mode in ("tiles","kaleidoscope"):
            assert native.stdout[2*stride:3*stride]==original, mode
        assert different >= 4

    seam = [
        ["p",0,0], ["s",10,100,116], ["f",320,36], ["p",520,36],
        ["i",1], ["v",525,1,5], ["p",555,35], ["m",581,124,135], ["p",630,36],
        ["v",669,2,8], ["p",678,35], ["f",718,40], ["e",725], ["p",758,40],
        ["i",0], ["v",776,0,1], ["p",799,40], ["p",870,40], ["c",880],
    ]
    pictures = frames[:2]
    browser = page.evaluate(code, {"mode":"free","grid":1,"frames":pictures,"events":seam})
    # A held finger crosses into tiles. The very first pane must already
    # match a clean tile touch, with no remaining free-play deformation.
    direct = page.evaluate(code, {"mode":"tiles","grid":5,"frames":pictures,
                                  "events":[["i",1],["s",10,100,116],["p",555,35]]})
    assert browser[2]==direct[0]
    trace = "\n".join(" ".join(map(str,event)) for event in seam).encode()
    native = native_output(executable, b"".join(map(base64.b64decode,pictures))+trace, ["touch","0","1"])
    assert native.returncode == 0 and len(native.stdout) == len(browser)*stride
    for j,data in enumerate(browser):
        ref, actual = base64.b64decode(data), native.stdout[j*stride:(j+1)*stride]
        errors = [abs(actual[p+c]-ref[p+c]) for p in range(0,stride,4)
                  if (2*((p//4)%240)+1-240)**2+(2*((p//4)//240)+1-240)**2 < 240**2
                  for c in range(3)]
        assert max(errors)<=2, (j,max(errors))
    print("PASS native Soap Bubbles tap, hold, drag, deferred release and cancel across all three modes and gesture handoff")


def canvas_rgba(page):
    return base64.b64decode(page.locator("#display").evaluate("""canvas=>{
      const data=canvas.getContext('2d').getImageData(0,0,240,240).data;
      let binary='';
      for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
      return btoa(binary);
    }"""))


def software_canvas(browser):
    """Say whether Chrome draws 2D canvases on the CPU.

    The CPU path rounds opacity and resamples moved or scaled images
    differently from the GPU path that the close limits were set on. Seven
    checks accept the wider measured differences there, so run them on a
    machine with a GPU before a release.
    """
    info=browser.new_browser_cdp_session().send("SystemInfo.getInfo")
    return not info["gpu"]["featureStatus"]["2d_canvas"].startswith("enabled")


def check_display_fade(page, executable, software):
    # Exercise the actual range of saved display progress, including half
    # opacity and the final near-transparent frames.
    progress=[0,197,3342,8192,16187,19333,32768,42401,51642,59440,65338,65535]
    fixture=Path(__file__).with_name("fade-raster-fixture.js").read_text()
    result=page.evaluate(fixture,progress)
    inputs=base64.b64decode(result["frozen"])+base64.b64decode(result["base"])
    actual=native_output(executable,inputs,["display-fade",*map(str,progress)])
    assert actual.returncode==0
    frames=[base64.b64decode(frame) for frame in result["frames"]]
    stride=len(frames[0])
    assert len(actual.stdout)==stride*len(frames)
    # Classic authoring uses the native cue grid. Keep testing the browser's
    # own drawImage tolerances separately for lit transitions.
    authored=b"".join(base64.b64decode(frame) for frame in result["authored"])
    assert authored==actual.stdout,"Authored display fade differs from LiveFadeRaster"
    frozen,base=inputs[:stride],inputs[stride:]
    for k,expected in enumerate(frames):
        output=actual.stdout[k*stride:(k+1)*stride]
        errors=[abs(a-b) for a,b in zip(output,expected)]
        peak=max(errors)
        value=progress[k%len(progress)]
        if value in (0,65535):
            assert peak==0,(k,peak)
        elif k<len(progress):
            # Canvas backends can round an intermediate channel one level
            # differently. Verify the native unscaled blend independently
            # against integer source-over with the recorded opacity.
            opacity=((65535-value)*255+32767)//65535
            exact=bytes((a*opacity+b*(255-opacity)+127)//255 for a,b in zip(frozen,base))
            assert output==exact,k
            assert peak<=(2 if software else 1),(k,peak)
        else:
            assert peak<=(18 if software else 1) and sum(errors)/len(errors)<(2.8 if software else .02),(k,peak,sum(errors)/len(errors))
    print("PASS exact classic fades and Canvas sampling through reduced-motion and expanded display fades.")


def check_fade_checkpoint(page, executable):
    data = base64.b64decode(page.evaluate("""async ()=>{
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {makeLoopRecording}=await import('./loops.js');
      const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
      const {naturalColour}=await import('./colour.js');
      const initial={mode:20,material:4,phase:.65,flowTime:0,seed:10,fold:10,size:100,grid:2,
                     colour:naturalColour(),brushDistance:0};
      const record=makeLoopRecording(initial,{timed:true}), physics=makeMaterialPhysics();
      physics.emit(4,90,109,.5,15,{dx:0,dy:0,scale:1,held:true,tint:0});
      record.checkpoint=captureCheckpoint(physics.checkpoint(),initial);
      record.draw(1,true);record.capture(true);
      record.freezeDraw();
      record.add('mode',7);record.draw(0,true);record.capture(false);
      record.draw(1,true);record.capture(false);
      return btoa(String.fromCharCode(...encodeCheckpointLoop(record,0)));
    }"""))
    assert data[4]==14 and data[11]==1 and compare_events(executable,data)==3
    frames=[native_output(executable,data,["material-screen",str(i)]) for i in range(3)]
    assert all(frame.returncode==0 for frame in frames)
    assert frames[0].stdout==frames[1].stdout!=frames[2].stdout
    # A first-frame checkpoint cannot refer to an earlier displayed surface.
    invalid=data[:36]+bytes([35,100,100,3])+data[40:]
    assert native_output(executable,invalid).returncode!=0
    print("PASS live fade from a first-frame checkpoint when arming state was unavailable")


def capture_authored_fades(browser,url,width,reduced):
    context=browser.new_context(viewport={"width":width,"height":850},
                                reduced_motion="reduce" if reduced else "no-preference")
    page=context.new_page()
    page.goto(url+'?light=0')
    page.get_by_role("button",name="Glitter",exact=True).click()
    screen=page.locator("#screen")
    box=screen.bounding_box()
    for x,y in ((.36,.37),(.51,.44),(.67,.60),(.56,.7),(.38,.55)):
        screen.click(position={"x":box["width"]*x,"y":box["height"]*y})
    record_capture_pixels(page)
    page.evaluate("""()=>{
      document.getElementById('play').click();
      Array.from(document.querySelectorAll('#modes button'))
        .find(button=>button.textContent.includes('Kaleidoscope')).click();
    }""")
    page.wait_for_timeout(150)
    page.locator("#modeBanks").get_by_role("button",name="Motion",exact=True).click()
    page.get_by_role("button",name="Mirror tiles",exact=True).click()
    page.wait_for_timeout(120)
    page.locator("#mirrorGrid").select_option("5")
    page.wait_for_timeout(100)
    if reduced:
        page.get_by_role("button",name="Vortex",exact=True).click()
        page.wait_for_timeout(165)
    page.locator("#freeMode").click()
    page.wait_for_timeout(740)
    page.locator("#stop").click()
    page.locator("#export").click()
    with page.expect_download() as download:
        page.locator("#downloadProceduralLoop").click()
    data=download.value.path().read_bytes()
    refs=page.evaluate("window.checkpointFrames")
    return page,data,refs


def check_authored_fades(browser,url,executable,software):
    visible=[i+c for i in range(0,240*240*4,4)
             if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
             for c in range(3)]
    for width,reduced in ((1220,False),(390,True)):
        studio,data,refs=capture_authored_fades(browser,url,width,reduced)
        assert data[4]==(15 if reduced else 14) and data[11]==0
        assert compare_events(executable,data)==len(refs) and len(refs)>=10
        trace=native_output(executable,data).stdout.decode().split("end\n")[0]
        display=[list(map(int,row.split())) for row in trace.splitlines()[1:]
                 if len(row.split())==5 and row.split()[1]=="35"]
        assert display[0][0]==0 and display[0][-1]&1
        assert any(flags&1 and a+b*256<65535 for _,_,a,b,flags in display)
        assert all(bool(flags&4)!=reduced for _,_,_,_,flags in display)
        peak=mean=0
        for tick,item in enumerate(refs):
            ref=base64.b64decode(item)
            frame=native_output(executable,data,["material-screen",str(tick)])
            assert frame.returncode==0 and len(frame.stdout)==len(ref)
            errors=[abs(frame.stdout[i]-ref[i]) for i in visible]
            peak=max(peak,max(errors));mean=max(mean,sum(errors)/len(errors))
        assert peak<=(42 if software else 6) and mean<=(2.2 if software else .28), (width,peak,mean)

        # Render the exported file across the actual seam and then seek backwards.
        page=browser.new_page(viewport={"width":width,"height":850})
        page.goto(url+"firmware-sim.html")
        page.locator("#loopFile").set_input_files(
            {"name":"fades.bin","mimeType":"application/octet-stream","buffer":data})
        page.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
        slider=page.locator("#position")
        count=int(slider.get_attribute("max"))+1
        frames=[0,count//2,count-1,0]
        native=native_output(executable,data,["material-mix",*map(str,frames)])
        stride=240*240*4
        assert native.returncode==0 and len(native.stdout)==len(frames)*stride
        for i,frame in enumerate(frames):
            slider.evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));}",frame)
            page.wait_for_function("n=>document.querySelector('#display').dataset.frame===String(n)",arg=frame)
            wasm=canvas_rgba(page)
            assert max(abs(a-b) for a,b in zip(wasm,native.stdout[i*stride:(i+1)*stride]))<=2
        page.close()
        print(f"PASS Studio mode and mirror-grid fades at {width}px, WOOK {data[4]}, {len(refs)} captured frames; "
              f"maximum/mean RGB errors {peak}/{mean:.3f}")
        if reduced:
            check_preset_pack(browser,studio,url,executable,data)
        studio.close()



def check_feline_pop(page,executable):
    sample=page.evaluate("""async ()=>{
      const {makeIrisParticles}=await import('./iris-particles.js');
      const {makeLoopRecording}=await import('./loops.js');
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {naturalColour}=await import('./colour.js');
      const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
      const initial={mode:16,material:2,materialSize:100,size:100,fold:10,grid:2,
                     colour:naturalColour(),phase:.65,flowTime:0,brushDistance:0,seed:11};
      const eye={x:120,y:120,blink:0,pressure:0};
      const iris=makeIrisParticles(),physics=makeMaterialPhysics();
      iris.add(2,120,120,11,{scale:1},true);
      const bed=iris.live();
      const take=makeLoopRecording(initial,{timed:true});
      take.irisCheckpoint=captureCheckpoint(physics.checkpoint(),{...initial,eye,iris:iris.checkpoint()});
      take.draw(1,true);take.capture(true);
      const film=bed.bubbles[7];
      take.irisPop(Math.round(film.x),Math.round(film.y),Math.round(film.r),film.site.index);
      bed.pop(film);
      take.draw(1,true);take.capture(false);
      return {bytes:Array.from(encodeCheckpointLoop(take,0)),
              burst:[bed.bursts[0].x,bed.bursts[0].y,bed.bursts[0].r],remaining:bed.bubbles.length};
    }""")
    raw=bytes(sample["bytes"])
    assert raw[4]==18 and compare_events(executable,raw)==2
    state=native_output(executable,raw,["material-visible-state"])
    assert state.returncode==0
    lines=state.stdout.decode().splitlines()
    tick=next(i for i,row in enumerate(lines) if row.startswith("1 16 "))
    assert lines[tick].split()[-2:]==[str(sample["remaining"]),"1"]
    burst=next(row for row in lines[tick+1:] if row.startswith("b "))
    assert all(abs(float(a)-b)<1e-10 for a,b in zip(burst.split()[1:4],sample["burst"]))
    print("PASS Feline Iris pop targets the recorded site and preserves the burst")


def simulator_touch_samples(page,data,events):
    files={"file":base64.b64encode(data).decode(),"events":events}
    return page.evaluate("""async ({file,events})=>{
      const bytes=Uint8Array.from(atob(file),c=>c.charCodeAt(0));
      const {instance}=await WebAssembly.instantiate(await (await fetch('./firmware-sim.wasm')).arrayBuffer(),{});
      const api=instance.exports;api._initialize();
      new Uint8Array(api.memory.buffer,api.wook_input(),bytes.length).set(bytes);
      if(api.wook_open(bytes.length)!==0)throw Error('Open failed');
      const outputs=[];
      let frame=0;
      for(const [op,now,x,y] of events){
       if(op==='i')frame=now;
       else if(op==='p'||op==='f'){
        if(!api.wook_render(frame,now,x))throw Error('Render failed');
        if(op==='p'){
         let binary='';
         const buffer=new Uint8Array(api.memory.buffer,api.wook_pixels(),240*240*4);
         for(let i=0;i<buffer.length;i+=8192)binary+=String.fromCharCode(...buffer.subarray(i,i+8192));
         outputs.push(btoa(binary));
        }
       }else api.wook_touch(op==='s'?0:op==='m'?1:2,x??120,y??120,now);
      }
      return outputs;
    }""",files)


def check_eye_touch_response(page,software):
    fixture = """async ({mode,mixed})=>{
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {makeLoopRecording}=await import('./loops.js');
      const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
      const {makePigment}=await import('./pigment.js');
      const {makeResponseRecorder}=await import('./material-touch.js');
      const {makeIrisView,irisGeometry,samplesIrisClip}=await import('./iris.js');
      const sampledIris=samplesIrisClip();
      const initial={mode,material:4,materialSize:100,fold:10,seed:12,phase:.65,flowTime:0,sampledIris};
      const physics=makeMaterialPhysics();
      physics.emit(4,100,135,.7,11,{dx:0,dy:0,scale:1});
      if(mixed)physics.emit(6,155,94,.7,12,{dx:0,dy:0,scale:1});
      const eye={x:120,y:120,blink:0,pressure:0};
      const take=makeLoopRecording(initial,{timed:true});
      take.armedCheckpoint=take.irisCheckpoint=captureCheckpoint(physics.checkpoint(),{
        ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
        eye,iris:sampledIris||mode===16?{sites:[],surface:null}:undefined
      });
      take.draw(1,false);take.capture(true);
      const pigment=makePigment();
      pigment.shade(new ImageData(240,240),initial.phase,physics,10,mode);
      const iris=makeIrisView(),geometry=irisGeometry(mode,eye,initial.phase,false);
      const response=makeResponseRecorder()(pigment,(target,layer)=>iris(target,layer,mode,geometry,true));
      return {file:Array.from(encodeCheckpointLoop(take,0)),profile:Array.isArray(response)
              ?response:btoa(String.fromCharCode(...response))};
    }"""
    events=[["p",0,0],["s",25,62,91],["p",130,40],["p",510,40],
            ["m",625,98,111],["p",668,38],["m",672,161,103],["p",702,30],
            ["e",740],["p",810,40],["p",995,40],["p",1370,40]]
    code=Path(__file__).with_name("touch-fixture.js").read_text()
    for mode,name in ((15,"glass"),(16,"feline")):
        for mixed in (False,True):
            sample=page.evaluate(fixture,{"mode":mode,"mixed":mixed})
            profile=sample["profile"]
            assert isinstance(profile,str) if mixed else profile==[1.34,.13,.82]
            actual=simulator_touch_samples(page,bytes(sample["file"]),events)
            expected=page.evaluate(code,{"mode":name,"grid":1,"frames":[actual[0]]*2,
                                         "events":events,"profile":profile})
            assert len(actual)==len(expected) and any(frame!=actual[0] for frame in actual[1:])
            peak=max(abs(a-b) for actual_frame,studio_frame in zip(actual,expected)
                     for a,b in zip(base64.b64decode(actual_frame),base64.b64decode(studio_frame)))
            limits={"glass":70,"feline":32} if software else {"glass":20,"feline":8}
            assert peak<=(limits[name] if mixed else 2),(name,mixed,peak)
    print("PASS single-material and mixed-material touch response through both Studio solid-lid eyes.")


def check_eye_touch_handoff(page):
    fixture = """async ()=>{
      const {makeMaterialPhysics}=await import('./material-physics.js');
      const {makeLoopRecording}=await import('./loops.js');
      const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
      const initial={mode:15,material:4,materialSize:100,fold:10,seed:11,phase:.65,flowTime:0};
      const physics=makeMaterialPhysics();
      physics.emit(4,104,132,.7,11,{dx:0,dy:0,scale:1});
      const take=makeLoopRecording(initial,{timed:true});
      take.armedCheckpoint=captureCheckpoint(physics.checkpoint(),{
        ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
        eye:{x:120,y:120,blink:0,pressure:0}
      });
      for(let tick=0;tick<12;tick++){
        if(tick===6){
          take.add('reset');take.add('mode',20);take.add('material',6);
          take.brush({x:124,y:124},.75,null,false);
        }
        take.draw(1,false);take.capture(tick%6===0);
      }
      return Array.from(encodeCheckpointLoop(take,0));
    }"""
    data=bytes(page.evaluate(fixture))
    frames=simulator_touch_samples(page,data,[["i",2],["p",0,0],["i",3],["p",100,40]])
    start=[["p",0,0],["s",25,113,96],["p",125,40],["m",190,146,111],["p",226,36]]
    finish=[["p",330,40],["p",360,30],["m",380,155,127],["p",406,26],
            ["p",550,40],["e",600],["p",688,40]]
    actual=simulator_touch_samples(page,data,[["i",2],*start,["i",3],*finish])
    expected=page.evaluate(Path(__file__).with_name("touch-fixture.js").read_text(),{
        "mode":"glass","grid":1,"frames":frames,"events":[*start,["i",1],["v",330,0,1],*finish],
        "profiles":{"glass":[1.34,.13,.82],"free":[.63,.57,.21]}
    })
    assert len(actual)==len(expected)
    peak=max(abs(a-b) for left,right in zip(actual,expected)
             for a,b in zip(base64.b64decode(left),base64.b64decode(right)))
    assert peak<=2,peak
    print("PASS a held touch follows Glass Eye into Free Play during the clip overlap.")


def check_iris_touch(page,executable,data,visible):
    geometry=native_output(executable,data,["material-iris-touch-frame"])
    assert geometry.returncode==0
    text,profile=geometry.stdout.split(b"end\n",1)
    center,*grains=text.decode().splitlines()
    x,y,radius=map(float,center.split())
    assert len(grains)>100 and len(profile)==4800
    shapes=[float(value) for row in grains for value in row.split()]
    events=[["p",0,0],["s",32,x-22,y-8],["e",104],["p",140,36],["p",174,34],
            ["f",420,40],["s",542,x+19,y],["p",855,40],["f",921,40],["p",992,40],
            ["m",1010,x+34,y+20],["p",1043,33],["e",1068],["p",1160,40],
            ["p",1204,40],["p",1360,40]]
    actual=simulator_touch_samples(page,data,events)
    code=Path(__file__).with_name("touch-fixture.js").read_text()
    expected=page.evaluate(code,{"mode":"iris","grid":1,"frames":[actual[0]]*2,"events":events,
        "profile":[1.34,.13,.82],"particleFrame":{"eye":{"x":x,"y":y,"r":radius},"shapes":shapes}})
    assert len(actual)==len(expected) and any(frame!=actual[0] for frame in actual[1:])
    peak=0
    for i,(sample,reference) in enumerate(zip(actual,expected)):
        render,ref=base64.b64decode(sample),base64.b64decode(reference)
        errors=[abs(render[j]-ref[j]) for j in visible]
        peak=max(peak,max(errors))
        assert max(errors)<=2,(i,max(errors),sum(errors)/len(errors))
    print(f"PASS Particle Iris scatter, hold, drag and release against Studio touchback, maximum RGB error {peak}")


def check_iris_raster(page,executable):
    cases=[
        (120,120,0,0,0,1.35),(157,92,.77,.65,.37,3.7),(97,141,.99,.22,.14,8.1),
        (102,136,.17,.32,.27,7.42),(151,125,.45,.7,.42,4.31),(117,105,.07,.47,.1,5.3),
    ]
    fixture=Path(__file__).with_name("iris-raster-fixture.js").read_text()
    fields=("x","y","blink","pressure","scatter")
    for mode in (5,15,16):
        bright_lid_errors=0
        sampled_inner_errors=[]
        core_grain_errors=0
        for i,case in enumerate(cases):
            test=page.evaluate(fixture,dict(pose=dict(zip(fields,case)),time=case[-1],mode=mode))
            eye,expected=test["eye"],base64.b64decode(test["output"])
            options=["iris-pigment",str(mode),*map(str,case),str(int(test["sampled"]))]
            result=native_output(executable,base64.b64decode(test["input"]),options)
            actual=result.stdout
            assert result.returncode==0 and len(actual)==len(expected)
            lid_error,inside_error=[],[]
            for offset in range(0,len(expected),4):
                x,y=offset//4%240+.5,offset//4//240+.5
                if (x-120)**2+(y-120)**2>=120**2:
                    continue
                outside=(x-eye["x"])**2+(y-eye["y"])**2>(eye["r"]+2)**2
                section=lid_error if outside else inside_error
                errors=[abs(actual[offset+ch]-expected[offset+ch]) for ch in range(3)
                        if actual[offset+ch] or expected[offset+ch]]
                section.extend(errors)
                if mode==5 and test["sampled"] and not outside:
                    # Keep the grain regression check clear of the dotted lids.
                    inner_height=eye["height"]*(1-((x-120)/eye["width"])**2)-8
                    if abs(y-120)<inner_height:
                        core_grain_errors+=sum(error>20 for error in errors)
            bright_lid_errors+=sum(error>20 for error in lid_error)
            if mode==5:
                lid_max,lid_mean=(85,6.3) if test["sampled"] else (48,4.6)
                assert max(lid_error)<=lid_max and sum(lid_error)/len(lid_error)<lid_mean,(i,max(lid_error))
            # Near-closed lids occupy very little area. Keep their mean
            # separate so a sparse blink cannot hide a wider draw regression.
            if test["sampled"]:
                sampled_inner_errors.append(sum(error>20 for error in inside_error))
            limit=4.0 if i==2 else 2.25
            assert sum(inside_error)/len(inside_error)<limit,(mode,i,test["sampled"],max(inside_error))
        if len(sampled_inner_errors)==len(cases):
            # Thin arcs and grains occupy too few pixels to move the frame
            # mean far when the blend and sample coverage are out of order.
            limit={5:1320,15:650,16:250}[mode]
            assert sum(sampled_inner_errors)<limit, (mode,sampled_inner_errors)
            if mode==5:
                assert core_grain_errors<20,core_grain_errors
        if mode!=5:
            # Count only the visible stroke outside the lens. The full-frame
            # mean otherwise hides errors where the two lids meet at a blink.
            lid_limit = (90 if test["sampled"] else 400) if mode==15 else 25
            assert bright_lid_errors < lid_limit, (mode,bright_lid_errors)
    print("PASS fixed-source eye projection, corneal highlights and eyelids through six poses.")
    # Colour at the source boundary changes sector lighting inside the iris.
    neutral=(120,120,0,0,0,.65)
    rim=page.evaluate(fixture,dict(pose=dict(zip(fields,neutral)),time=neutral[-1],mode=15,rimPaint=True))
    options=["iris-pigment","15",*map(str,neutral),str(int(rim["sampled"]))]
    result=native_output(executable,base64.b64decode(rim["input"]),options)
    expected=base64.b64decode(rim["output"])
    assert result.returncode==0 and len(result.stdout)==len(expected)
    core=[offset+c for offset in range(0,len(expected),4)
          if (offset//4%240+.5-120)**2+(offset//4//240+.5-120)**2<70**2 for c in range(3)]
    mean=sum(abs(result.stdout[i]-expected[i]) for i in core)/len(core)
    assert mean<1.6,(rim["sampled"],mean)
    print(f"PASS rotated Glass Eye source edge, mean iris color error {mean:.3f}.")


def seed_studio(page,seed,studio=None):
    # Seed only the Studio brush. Leave browser crypto and pendant IDs alone.
    if studio is None:
        studio=(ROOT/"dist/studio.js").read_text()
    initial="seed=crypto.getRandomValues(new Uint32Array(1))[0]"
    assert studio.count(initial)==1
    body=studio.replace(initial,f"seed=window.authorSeed={seed}")
    page.route("**/studio.js*",lambda route:route.fulfill(content_type="text/javascript",body=body))


def check_painted_eye(browser,url,executable,mode,name,software):
    feline=mode==16
    particles=mode==5
    visible=[i+c for i in range(0,240*240*4,4)
             if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
             for c in range(3)]
    for width in (390,1220):
        context=browser.new_context(viewport={"width":width,"height":850},
                                    reduced_motion="reduce" if width==390 else "no-preference")
        page=context.new_page()
        page.add_init_script("Math.random=()=>.58")
        seed_studio(page,91377 if width==390 else 9238489)
        page.goto(url+'?light=0')
        page.locator("#modeBanks").get_by_role("button",name="Eyes",exact=True).click()
        eye=page.get_by_role("button",name=name,exact=True)
        warm=mode==15 or width==390
        if warm:
            eye.click()
        page.get_by_role("button",name="Glitter",exact=True).click()
        screen=page.locator("#screen")
        box=screen.bounding_box()
        for x,y in ((.34,.38),(.52,.58),(.62,.41)):
            screen.click(position={"x":box["width"]*x,"y":box["height"]*y})
        if width==1220:
            page.get_by_role("button",name="Lava",exact=True).click()
            screen.click(position={"x":box["width"]*.49,"y":box["height"]*.29})
            page.get_by_role("button",name="Glitter",exact=True).click()
        page.wait_for_timeout(230)
        record_capture_pixels(page)
        page.locator("#play").click()
        if not warm:
            eye.click()
        screen.scroll_into_view_if_needed()
        box=screen.bounding_box()
        def move(x,y):
            page.mouse.move(box["x"]+box["width"]*x,box["y"]+box["height"]*y)
        move(.51,.46)
        page.mouse.down()
        for i in range(10):
            move(.51+i*.019,.46+i*.014)
            page.wait_for_timeout(22)
        page.wait_for_timeout(400)
        page.mouse.up()
        page.wait_for_timeout(260)
        if particles:
            page.locator("#irisScatter").evaluate("(input)=>{input.value=185;input.dispatchEvent(new Event('input'));}")
        screen.click(position={"x":box["width"]*.31,"y":box["height"]*.40})
        page.wait_for_timeout(240)
        if width==1220:
            page.locator("#freeMode").click()
            page.wait_for_timeout(550)
        page.locator("#stop").click()
        page.locator("#export").click()
        with page.expect_download() as download:
            page.locator("#downloadProceduralLoop").click()
        data=download.value.path().read_bytes()
        refs=page.evaluate("window.checkpointFrames")
        sampled=page.evaluate("async()=> (await import('./iris.js')).samplesIrisClip()")
        version=28 if sampled else 19 if particles else 18 if feline else 17
        assert data[4]==version and data[7]==(mode if warm else 20) and data[11]==0
        if sampled:
            assert data[36]==57
            args=["material-screen",str(len(refs)//2)]
            analytic=native_output(executable,data[:4]+bytes([27])+data[5:],args)
            accelerated=native_output(executable,data,args)
            assert analytic.returncode==accelerated.returncode==0 and analytic.stdout!=accelerated.stdout
            for jelly_version,reference in ((29,analytic),(30,accelerated)):
                compatible=native_output(executable,data[:4]+bytes([jelly_version])+data[5:],args)
                assert compatible.returncode==0 and compatible.stdout==reference.stdout
        assert compare_events(executable,data)==len(refs) and len(refs)>=12
        peak=mean=0
        for tick,raw in enumerate(refs):
            expected=base64.b64decode(raw)
            frame=native_output(executable,data,["material-screen",str(tick)])
            assert frame.returncode==0 and len(frame.stdout)==len(expected)
            errors=[abs(frame.stdout[i]-expected[i]) for i in visible]
            peak=max(peak,max(errors))
            mean=max(mean,sum(errors)/len(errors))
            assert sum(error>30 for error in errors)/len(errors)<=.019,(width,tick,max(errors),mean)
        assert mean<=(2.4 if software else 1.65),(width,peak,mean)

        if width==390:
            _,count=struct.unpack_from("<II",data,28)
            gaze=next(i for i in range(36,36+count*4,4) if data[i]==40)
            if feline or particles:
                assert data[-4:]==b"SNP2"
                suffix=32 if sampled else 0  # Empty reef stroke records and glow phase in this take.
                site=len(data)-8-suffix-17
                assert data[site]<51
                invalid=data[:site]+b"\xff"+data[site+1:]
                assert native_output(executable,invalid,["material-state"]).returncode!=0
                state=native_output(executable,data,["material-visible-state"])
                assert state.returncode==0 and sum(row.startswith(b"g ") for row in state.stdout.splitlines())>=250
            for malformed in (data[:gaze+1]+b"\xff\xff\xff"+data[gaze+4:],
                              data[:gaze+4]+bytes([15,0,0,0])+data[gaze+8:]):
                assert native_output(executable,malformed).returncode!=0
        if particles and width==390:
            check_iris_touch(page,executable,data,visible)
        if not particles and width==390:
            tick=len(refs)//2
            image=base64.b64decode(refs[tick])
            properties=native_output(executable,data,["material-profile",str(tick)])
            assert properties.returncode==0 and len(properties.stdout)==4800 and any(properties.stdout[::3])
            events=[["s",30,108,139],["p",80,50],["e",97],["p",160,40],
                    ["s",460,107,143],["f",790,36],["p",1150,40],["m",1170,159,91],
                    ["p",1205,35],["e",1232],["p",1340,40],["p",1580,40]]
            code=Path(__file__).with_name("touch-fixture.js").read_text()
            profile=base64.b64encode(properties.stdout).decode()
            ref=page.evaluate(code,{"mode":"feline" if feline else "glass","grid":1,"profile":profile,
                                    "frames":[refs[tick]]*2,"events":events})
            commands="".join(" ".join(map(str,event))+"\n" for event in events).encode()
            native=native_output(executable,image*2+properties.stdout+commands,["touch-mixed",str(mode),"1"])
            assert native.returncode==0 and len(native.stdout)==len(image)*len(ref)
            assert any(native.stdout[i:i+len(image)]!=image for i in range(0,len(native.stdout),len(image)))
            for i,frame in enumerate(ref):
                expected=base64.b64decode(frame)
                assert max(abs(native.stdout[i*len(image)+j]-expected[j]) for j in visible)<=1,(width,i)

        viewer=context.new_page()
        viewer.goto(url+"firmware-sim.html")
        viewer.locator("#loopFile").set_input_files(
            {"name":"painted-eye.bin","mimeType":"application/octet-stream","buffer":data})
        viewer.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
        slider=viewer.locator("#position")
        count=int(slider.get_attribute("max"))+1
        positions=[0,count//2,count-1,0]
        native=native_output(executable,data,["material-mix",*map(str,positions)])
        stride=240*240*4
        assert native.returncode==0 and len(native.stdout)==stride*len(positions)
        for i,pos in enumerate(positions):
            slider.evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));}",pos)
            viewer.wait_for_function("n=>document.querySelector('#display').dataset.frame===String(n)",arg=pos)
            assert max(abs(a-b) for a,b in zip(canvas_rgba(viewer),native.stdout[i*stride:(i+1)*stride]))<=2
        context.close()
        print(f"PASS Studio {name} at {width}px, {len(refs)} captured frames, "
              f"maximum/mean RGB errors {peak}/{mean:.3f}")


def check_bloom_touch(page,executable,data,visible):
    geometry=native_output(executable,data,["material-bloom-touch-frame"])
    assert geometry.returncode==0
    layout,profile=geometry.stdout.split(b"end\n",1)
    rings=[dict(zip(("inner","outer","phase"),map(float,line.split())))
           for line in layout.decode().splitlines()]
    assert len(rings)>=2 and len(profile)==4800 and any(profile[::3])
    events=[["p",0,0],["s",40,94,86],["e",105],["p",145,40],["p",183,38],
            ["s",460,121,51],["f",790,38],["p",1050,40],["m",1070,157,80],
            ["p",1110,40],["e",1120],["p",1226,40],["p",1410,40]]
    actual=simulator_touch_samples(page,data,events)
    code=Path(__file__).with_name("touch-fixture.js").read_text()
    expected=page.evaluate(code,{"mode":"bloom","grid":1,"frames":[actual[0]]*2,"events":events,
        "profile":base64.b64encode(profile).decode(),"rings":rings})
    assert len(actual)==len(expected) and any(frame!=actual[0] for frame in actual[1:])
    peak=0
    for i,(sample,reference) in enumerate(zip(actual,expected)):
        render,ref=base64.b64decode(sample),base64.b64decode(reference)
        errors=[abs(render[j]-ref[j]) for j in visible]
        peak=max(peak,max(errors))
        assert max(errors)<=2,(i,max(errors),sum(errors)/len(errors))
    print(f"PASS Prism Bloom layered tap, hold, drag and release against Studio touchback, maximum RGB error {peak}")


def open_authoring_page(page, url, seed):
    """Play real controls on a reproducible clock for pixel-by-pixel comparisons.

    Only this Studio tab uses the scripted clock. The browser still dispatches
    pointer input, draws, encodes and downloads the file. The firmware viewer,
    live Studio handoff and smoke download keep their normal browser clocks.
    """
    seed_studio(page,seed)
    page.add_init_script("""(()=>{
      // Studio's brush mixes pointer timestamps and presentation timestamps.
      let time=0, frame=0, serial=0;
      performance.now=()=>time;
      Object.defineProperty(PointerEvent.prototype,'timeStamp',{get:()=>time});
      const pending=new Map();
      window.requestAnimationFrame=fn=>{pending.set(++serial,fn);return serial;};
      window.cancelAnimationFrame=id=>pending.delete(id);
      window.advanceAuthoring=ms=>{
        const end=time+ms;
        while((frame+1)*1000/60<=end){
          time=++frame*1000/60;
          for(const [id,fn] of [...pending])if(pending.delete(id))fn(time);
        }
        time=end;
      };
      addEventListener('pointerdown',()=>advanceAuthoring(35),true);
    })()""")
    page.goto(url+'?light=0')
    assert page.evaluate("window.authorSeed")==seed
    def advance(ms):
        page.evaluate("ms=>advanceAuthoring(ms)",ms)
    advance(100)
    return advance


def check_material_download(browser,url,executable,name,software):
    version,traits={
        "Ink drop":(21,[1.16,-.16,.64]),
        "Sea foam":(22,[.91,.77,.28]),
        "Moss gel":(23,[.71,.08,.23]),
        "Plasma":(24,[1.28,.22,.52]),
        "Koi":(25,[1.23,.07,.76]),
        "Anemones":(26,[.53,.16,.47]),
        "Moon jellies":(29,[.78,.62,.45]),
    }[name]
    second_page = name in ("Sea foam","Moss gel","Plasma","Moon jellies")
    fine_geometry = name in ("Moss gel","Plasma","Koi","Anemones","Moon jellies")
    stride=240*240*4
    visible=[i+c for i in range(0,stride,4)
             if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
             for c in range(3)]
    for width,warm in ((390,True),(1220,False)):
        context=browser.new_context(viewport={"width":width,"height":850},reduced_motion="reduce" if warm else "no-preference")
        page=context.new_page()
        advance=open_authoring_page(page,url,91377 if warm else 9238489)
        screen=page.locator("#screen")
        if second_page:
            page.locator("#matNext").click()
        page.get_by_role("button",name=name,exact=True).click()

        def stroke(x,y):
            screen.scroll_into_view_if_needed()
            box=screen.bounding_box()
            if second_page or name in ("Koi","Anemones"):
                screen.click(position={"x":x*box["width"],"y":y*box["height"]})
                box=screen.bounding_box()
            page.mouse.move(box["x"]+x*box["width"],box["y"]+y*box["height"])
            page.mouse.down()
            for i in range(1,8):
                advance(16)
                page.mouse.move(box["x"]+(x+i*.025)*box["width"],box["y"]+(y+i*.027)*box["height"])
                advance(20)
            page.mouse.up()

        if warm:
            stroke(.35,.35)
            advance(440)
        else:
            page.locator("#materialColour").select_option("rainbow")
        record_capture_pixels(page)
        page.locator("#play").click()
        if not warm:
            page.locator("#modeBanks").get_by_role("button",name="Motion",exact=True).click()
            page.get_by_role("button",name="Vortex",exact=True).click()
        stroke(.47,.35)
        if name=="Moon jellies":
            tempo=page.locator("#jellyBpm")
            tempo.fill("153")
            tempo.dispatch_event("change")
            assert page.locator("#jellyRate").input_value()=="153"
        advance(260)
        if not warm:
            page.locator("#freeMode").click()
            advance(420)
        if second_page:
            page.locator("#matPrev").click()
        partner="Lava" if name in ("Sea foam","Moss gel") else "Koi" if name=="Anemones" else "Glitter"
        page.get_by_role("button",name=partner,exact=True).click()
        stroke(.37,.46)
        advance(320)
        page.locator("#stop").click()
        page.locator("#export").click()
        with page.expect_download() as download:
            page.locator("#downloadProceduralLoop").click()
        raw=download.value.path().read_bytes()
        refs=page.evaluate("window.checkpointFrames")
        prelude=warm and name=="Ink drop"
        limit=16384 if name in ("Anemones","Moon jellies") else 8192
        assert raw[4]==version and raw[11]==2*prelude and len(raw)<limit,(name,width,raw[4],raw[11],len(raw))
        assert compare_events(executable,raw)==len(refs)+prelude and len(refs)>=9
        unsupported=26 if name=="Moon jellies" else version-1
        assert native_output(executable,raw[:4]+bytes([unsupported])+raw[5:],["material-mix","0"]).returncode!=0
        if warm:
            assert native_output(executable,raw[:11]+bytes([1])+raw[12:]).returncode!=0

        result=native_output(executable,raw,["material-screens"])
        assert result.returncode==0 and len(result.stdout)==stride*len(refs)
        peak=mean=0
        for i,item in enumerate(refs):
            ref=base64.b64decode(item)
            rendered=result.stdout[i*stride:(i+1)*stride]
            if warm and i==0:
                assert any(ref[j]>20 for j in visible) and any(rendered[j]>20 for j in visible)
            errors=[abs(ref[j]-rendered[j]) for j in visible]
            peak=max(peak,max(errors))
            mean=max(mean,sum(errors)/len(errors))
            assert sum(error>25 for error in errors)/len(errors)<(.006 if fine_geometry else .002),(width,i,max(errors),mean)
            if fine_geometry:
                painted=sum(bool(ref[j] or rendered[j]) for j in visible)
                assert sum(errors)<=8*max(1,painted),(width,i,max(errors),painted)
        assert mean<=(.85 if fine_geometry else .5 if software else .18),(width,peak,mean)
        if warm:
            profile=native_output(executable,raw,["material-profile","0"])
            assert profile.returncode==0 and len(profile.stdout)==4800 and round(traits[0]*150) in profile.stdout[::3]
            events=[["p",0,0],["s",40,102,103],["e",105],["p",145,40],["p",183,38],
                    ["s",460,108,112],["f",790,38],["p",1050,40],["m",1070,146,126],
                    ["p",1110,40],["e",1120],["p",1226,40],["p",1410,40]]
            actual=simulator_touch_samples(page,raw,events)
            code=Path(__file__).with_name("touch-fixture.js").read_text()
            expected=page.evaluate(code,{"mode":"free","grid":1,"frames":[actual[0]]*2,"events":events,
                "profile":traits})
            assert len(actual)==len(expected) and any(frame!=actual[0] for frame in actual[1:])
            for index,(render,reference) in enumerate(zip(actual,expected)):
                a,b=base64.b64decode(render),base64.b64decode(reference)
                errors=[abs(a[j]-b[j]) for j in visible]
                assert max(errors)<=2,(index,max(errors),sum(errors)/len(errors))

        viewer=context.new_page()
        viewer.goto(url+"firmware-sim.html")
        viewer.locator("#loopFile").set_input_files(
            {"name":name.lower().replace(" ","-")+".bin","mimeType":"application/octet-stream","buffer":raw})
        viewer.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
        slider=viewer.locator("#position")
        count=int(slider.get_attribute("max"))+1
        positions=[0,count//2,count-1,0]
        expected=native_output(executable,raw,["material-mix",*map(str,positions)])
        assert expected.returncode==0 and len(expected.stdout)==stride*len(positions)
        for i,pos in enumerate(positions):
            slider.evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));}",pos)
            viewer.wait_for_function("n=>document.querySelector('#display').dataset.frame===String(n)",arg=pos)
            assert max(abs(a-b) for a,b in zip(canvas_rgba(viewer),expected.stdout[i*stride:(i+1)*stride]))<=2
        context.close()
        print(f"PASS Studio {name} at {width}px, existing paint={warm}, {len(refs)} captured frames, "
              f"{len(raw)} bytes, maximum/mean RGB errors {peak}/{mean:.3f}")


def check_prism_bloom(browser,url,executable,software):
    visible=[i+c for i in range(0,240*240*4,4)
             if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
             for c in range(3)]
    for width in (390,1220):
        warm=width==390
        context=browser.new_context(viewport={"width":width,"height":850},
                                    reduced_motion="reduce" if warm else "no-preference")
        page=context.new_page()
        page.goto(url+'?light=0')
        page.get_by_role("button",name="Glitter",exact=True).click()
        page.locator("#modeBanks").get_by_role("button",name="Studio",exact=True).click()
        bloom=page.get_by_role("button",name="Prism bloom",exact=True)
        screen=page.locator("#screen")
        def dab(x,y):
            box=screen.bounding_box()
            screen.click(position={"x":box["width"]*x,"y":box["height"]*y})
        def stroke(x,y):
            screen.scroll_into_view_if_needed()
            box=screen.bounding_box()
            page.mouse.move(box["x"]+box["width"]*x,box["y"]+box["height"]*y)
            page.mouse.down()
            for i in range(1,8):
                page.mouse.move(box["x"]+box["width"]*(x+i*.035),box["y"]+box["height"]*(y+i*.029))
                page.wait_for_timeout(23)
            page.mouse.up()
        if warm:
            bloom.click()
            page.locator("#play").click()
            stroke(.29,.33)
            page.wait_for_timeout(1740)
            stroke(.37,.40)
            page.wait_for_timeout(360)
            page.locator("#stop").click()
        else:
            dab(.42,.32)
            dab(.55,.48)
            page.get_by_role("button",name="Lava",exact=True).click()
            dab(.52,.32)
            page.get_by_role("button",name="Glitter",exact=True).click()

        record_capture_pixels(page)
        page.locator("#play").click()
        if not warm:
            bloom.click()
        stroke(.33,.41)
        page.wait_for_timeout(1780)
        stroke(.32,.34)
        page.wait_for_timeout(520)
        page.locator("#stop").click()
        page.locator("#export").click()
        with page.expect_download() as download:
            page.locator("#downloadProceduralLoop").click()
        raw=download.value.path().read_bytes()
        refs=page.evaluate("window.checkpointFrames")
        assert raw[4]==20 and raw[11]==(2 if warm else 0)
        assert compare_events(executable,raw)==len(refs)+int(warm) and len(refs)>=25
        if warm:
            _,cues=struct.unpack_from("<II",raw,28)
            open_ring=next(i for i in range(36,36+cues*4,4) if raw[i]==49)
            for malformed in (raw[:open_ring+1]+b"\xff\xff\xff"+raw[open_ring+4:],
                              raw[:11]+bytes([1])+raw[12:]):
                assert native_output(executable,malformed).returncode!=0

        render=native_output(executable,raw,["material-screens"])
        stride=240*240*4
        assert render.returncode==0 and len(render.stdout)==stride*len(refs)
        peak=mean=0
        for i,item in enumerate(refs):
            ref=base64.b64decode(item)
            frame=render.stdout[i*stride:(i+1)*stride]
            errors=[abs(ref[j]-frame[j]) for j in visible]
            peak=max(peak,max(errors))
            mean=max(mean,sum(errors)/len(errors))
            assert sum(error>25 for error in errors)/len(errors)<=.003,(width,i,max(errors),mean)
        assert mean<=(.9 if software else .18),(width,peak,mean)
        if warm:
            check_bloom_touch(page,executable,raw,visible)
        viewer=context.new_page()
        viewer.goto(url+"firmware-sim.html")
        viewer.locator("#loopFile").set_input_files(
            {"name":"prism-bloom.bin","mimeType":"application/octet-stream","buffer":raw})
        viewer.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
        slider=viewer.locator("#position")
        count=int(slider.get_attribute("max"))+1
        positions=[0,count//2,count-1,0]
        expected=native_output(executable,raw,["material-mix",*map(str,positions)])
        assert expected.returncode==0 and len(expected.stdout)==stride*len(positions)
        for i,pos in enumerate(positions):
            slider.evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));}",pos)
            viewer.wait_for_function("n=>document.querySelector('#display').dataset.frame===String(n)",arg=pos)
            a,b=canvas_rgba(viewer),expected.stdout[i*stride:(i+1)*stride]
            assert max(abs(x-y) for x,y in zip(a,b))<=2
        context.close()
        print(f"PASS Studio Prism Bloom at {width}px, previous rings={warm}, {len(refs)} captured frames, "
              f"maximum/mean RGB errors {peak}/{mean:.3f}")


def check_melt_raster(page,executable,software):
    side = 240
    source = bytearray(side*side*4)
    for y in range(68,116):
        for x in range(102,138):
            offset = (y*side+x)*4
            source[offset:offset+4] = bytes(((x*13+y*3)%256,(y*17+x*2)%256,
                                            (x*7+y*19)%256,(x*11+y*31)%256))
    times = [0,47025,51963,67212,79820,98476,126044,166695,223815,287990]
    # The first four-pixel fall for column 29, row 20 occurs between
    # 1021.03 and 1021.04 ms. The fractional origin puts a live draw on
    # the wrong side of the boundary if draw and birth use different clocks.
    times[6:6]=[102103,102104]
    browser_times=[time/100+100.01 for time in times]
    browser_times[6]=1121.0439
    studio = page.evaluate("""async ({source,times,legacy})=>{
      const {makePixelMelt}=await import(legacy);
      const {makeLoopRecording}=await import('./loops.js');
      const surface=()=>Object.assign(document.createElement('canvas'),{width:240,height:240});
      const texture=surface(),ctx=surface().getContext('2d',{willReadFrequently:true});
      texture.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(atob(source),c=>c.charCodeAt(0)),240,240),0,0);
      const born=100.006;
      const take=makeLoopRecording({meltOrigin:born},{timed:true,traceOnly:true});
      const melt=makePixelMelt();
      melt.deposit(120,120,120,born);
      const frames=times.map(time=>{
        ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
        take.meltTime('meltDraw',time);
        melt.draw(ctx,texture,time,take.meltSample);
        const view=ctx.getImageData(0,0,240,240).data;
        let binary='';
        for(let i=0;i<view.length;i+=8192)binary+=String.fromCharCode(...view.subarray(i,i+8192));
        return btoa(binary);
      });
      const draws=[],bounds=[],births=[],cues=take.pending();
      for(let i=0;i<cues.length;i+=4){
        const [op,a,b,c]=cues.slice(i,i+4),tick=a|b<<8|c<<16;
        if(op===37)draws.push(tick);
        if(op===38)bounds.push([tick&63,tick>>6&63,tick>>12&63,tick>>18]);
        if(op===39)births.push(tick);
      }
      return {frames,draws,bounds,births};
    }""", {"source":base64.b64encode(source).decode(),"times":browser_times,"legacy":legacy_melt_module()})
    assert studio["draws"]==times and studio["births"]==[0], studio["draws"]
    assert studio["bounds"]==[[25,17,35,29]],studio["bounds"]
    native = native_output(executable,source,["melt-pigment",*map(str,times)])
    assert native.returncode == 0
    expected = b"".join(map(base64.b64decode,studio["frames"]))
    assert len(native.stdout) == len(expected)
    errors = [abs(a-b) for a,b in zip(native.stdout,expected) if a!=b]
    peak = max(errors,default=0)
    assert peak <= (3 if software else 1) and len(errors) <= (19000 if software else 350), (peak,len(errors))
    print(f"PASS Pixel Melt texture, falling tiles, trails and stacks, {len(errors)} channel differences of at most {peak}")


def legacy_melt_module():
    source=Path(__file__).with_name("legacy-melt-fixture.js").read_bytes()
    return "data:text/javascript;base64,"+base64.b64encode(source).decode()


def check_melt_tile_capture(page):
    result=page.evaluate("""async legacy=>{
      const {makePixelMelt}=await import(legacy);
      const surface=()=>Object.assign(document.createElement('canvas'),{width:240,height:240}).getContext('2d');
      const paint=surface(),display=surface(),melt=makePixelMelt(),ranges=[];
      const record=(...rect)=>ranges.push(rect);
      paint.fillStyle='red';paint.fillRect(0,0,12,8);
      melt.deposit(6,4,7,0);melt.draw(display,paint.canvas,0,record);
      paint.clearRect(0,0,240,240);
      paint.fillStyle='blue';paint.fillRect(0,0,8,8);paint.fillRect(8,0,4,4);
      melt.deposit(6,4,7,40);
      melt.deposit(10,2,1,70);
      display.clearRect(0,0,240,240);melt.draw(display,paint.canvas,70,record);
      return {ranges,retained:Array.from(display.getImageData(9,6,1,1).data)};
    }""", legacy_melt_module())
    assert result["retained"]==[255,0,0,255],result
    assert sorted(result["ranges"])==sorted([[0,0,3,2,0],[0,0,2,2,40],[2,0,3,1,70]]),result
    print("PASS Pixel Melt captures precisely the painted rectangles and keeps the latest birth per tile.")


def check_pixel_melt_export(browser, url):
    for width, before_capture in ((390, True), (1220, False)):
        with browser.new_context(viewport={"width": width, "height": 850}) as context:
            page = context.new_page()
            page.goto(url+'?light=0')
            page.locator("#modeBanks").get_by_role("button", name="Motion", exact=True).click()
            melt = page.get_by_role("button", name="Pixel melt", exact=True)
            if before_capture:
                melt.click()
            page.locator("#play").click()
            if not before_capture:
                melt.click()
            page.locator("#screen").click()
            page.locator("#stop").click()
            page.locator("#export").click()
            assert page.locator("#downloadProceduralLoop").is_hidden()
            assert page.locator("#previewProceduralLoop").is_hidden()
            assert "omits tilt" in page.locator("#exportNote").inner_text()
            with page.expect_download() as animation:
                page.locator("#downloadAnimation").click()
            assert b"acTL" in animation.value.path().read_bytes()
            page.locator("#cacheLoop").click()
            page.locator("#exportSaved").wait_for()
            assert page.evaluate("""async () => {
                const {getFiles, getFrames} = await import('./loop-files.js');
                const [record] = await getFiles();
                return record.procedural === null && (await getFrames(record.id)).timeline.length > 0;
            }""")
    print("PASS Pixel Melt exports visual frames and does not offer a legacy procedural approximation")


def check_preset_pack(browser,studio,url,executable,procedural):
    studio.locator("#export").click()
    with studio.expect_download() as downloaded:
        studio.locator("#downloadLoop").click()
    legacy=downloaded.value.path().read_bytes()
    studio.locator("#export").click()
    studio.locator("#cacheLoop").click()
    studio.locator("#exportSaved").wait_for()

    studio.evaluate("""async ()=>{
      const {getFiles,getFrames,saveLoop}=await import('./loop-files.js');
      const [saved]=await getFiles();
      const frames=await getFrames(saved.id);
      await saveLoop(saved.bytes,frames,saved.procedural);
      // Match the version-one IndexedDB record, before companion exports.
      await new Promise((resolve,reject)=>{
        const opened=indexedDB.open('wook-loop-files',1);
        opened.onerror=()=>reject(opened.error);
        opened.onsuccess=()=>{
          const db=opened.result, tx=db.transaction(['files','frames'],'readwrite');
          const old=tx.objectStore('files').add({bytes:saved.bytes,time:saved.time,count:saved.count});
          old.onsuccess=()=>tx.objectStore('frames').add(frames,old.result);
          tx.onabort=()=>{db.close();reject(tx.error);};
          tx.oncomplete=()=>{db.close();resolve();};
        };
      });
    }""")

    chooser=studio.context.new_page()
    chooser.goto(url+"firmware.html#savedLoops")
    rows=chooser.locator("#loopList article")
    rows.nth(2).wait_for()
    assert rows.first.get_by_role("link",name="Preview in firmware simulator · Loop 3").count()==0
    with chooser.expect_popup() as preview:
        chooser.get_by_role("link",name="Preview in firmware simulator · Loop 1").click()
    viewer=preview.value
    viewer.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
    expected=native_output(executable,procedural,["material-mix","0"])
    assert expected.returncode==0
    assert max(abs(a-b) for a,b in zip(canvas_rgba(viewer),expected.stdout))<=2
    viewer.close()

    rows.nth(1).get_by_role("checkbox").uncheck()
    chooser.locator("#device").select_option("1.28")
    with chooser.expect_download() as packed:
        chooser.locator("#save").click()
    archive=packed.value.path()
    original=ROOT/"dist"/"firmware-kits"/"1.28-1.zip"
    with tempfile.TemporaryDirectory() as folder, ZipFile(archive) as bundle, ZipFile(original) as base:
        assert bundle.testzip() is None
        new_files=set(bundle.namelist())-set(base.namelist())
        assert new_files=={"Loops/wook_loop_1.bin","Loops/wook_loop_3.bin","Simulator/wook_loop_1.bin",
                           "Simulator/Open firmware simulator.html","Simulator/README.txt"}
        for name in base.namelist():
            assert bundle.read(name)==base.read(name)
            assert bundle.getinfo(name).external_attr==base.getinfo(name).external_attr
        for name in ("Loops/wook_loop_1.bin","Loops/wook_loop_3.bin"):
            assert bundle.read(name)==legacy
        assert bundle.read("Simulator/wook_loop_1.bin")==procedural
        paths={}
        for name in new_files:
            if name.startswith("Simulator/"):
                dst=Path(folder)/Path(name).name
                dst.write_bytes(bundle.read(name))
                paths[name]=dst

        offline=browser.new_page(offline=True,viewport={"width":390,"height":810})
        network=[]
        offline.on("request",lambda request: network.append(request.url)
                   if request.url.startswith(("http:","https:")) else None)
        offline.goto(paths["Simulator/Open firmware simulator.html"].as_uri())
        with offline.expect_file_chooser() as picked:
            offline.locator("label[for=loopFile]").click()
        picked.value.set_files(str(paths["Simulator/wook_loop_1.bin"]))
        offline.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
        assert max(abs(a-b) for a,b in zip(canvas_rgba(offline),expected.stdout))<=2
        offline.locator("#play").click()
        offline.wait_for_function("Number(document.querySelector('#display').dataset.frame)>0")
        offline.locator("#play").click()
        offline.locator("#position").press("Home")
        offline.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
        assert max(abs(a-b) for a,b in zip(canvas_rgba(offline),expected.stdout))<=2
        assert not network, network
        offline.close()
    rows.nth(2).get_by_role("checkbox").uncheck()
    with chooser.expect_download() as legacy_only:
        chooser.locator("#save").click()
    with ZipFile(legacy_only.value.path()) as bundle, ZipFile(original) as base:
        assert set(bundle.namelist())-set(base.namelist())=={"Loops/wook_loop_3.bin"}
        assert bundle.read("Loops/wook_loop_3.bin")==legacy
    chooser.close()
    print("PASS selected preset pack, legacy and procedural files, original kit and offline simulator")



def check_browser_simulator(browser, url, executable, seam_file, unsupported):
    for width in (390,1220):
        page=browser.new_page(viewport={"width":width,"height":850})
        page.goto(url+"firmware-sim.html")
        actual_digest=page.evaluate("""async ()=>{
          const response=await fetch('./firmware-sim.wasm');
          const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(), {});
          const api=instance.exports;
          api._initialize();
          return new TextDecoder().decode(new Uint8Array(api.memory.buffer,api.wook_source(),64));
        }""")
        assert actual_digest == source_digest(), "Rebuild firmware-sim.wasm from the current renderer sources"
        build=page.locator("#loopFile")
        status=page.locator("#status")
        display=page.locator("#display")
        slider=page.locator("#position")
        play=page.locator("#play")
        for raw,message in ((b"WOOK","invalid"),(unsupported,"does not support")):
            build.set_input_files({"name":"test.bin","mimeType":"application/octet-stream","buffer":raw})
            page.wait_for_function("s=>document.querySelector('#status').textContent.includes(s)",arg=message)
            assert play.is_disabled()
        build.set_input_files({"name":"seam.bin","mimeType":"application/octet-stream","buffer":seam_file})
        page.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
        assert "seam.bin" in status.inner_text() and play.is_enabled()
        count=int(slider.get_attribute("max"))+1
        targets=[0,count//2,count-1,0]
        stride=240*240*4
        expected=native_output(executable,seam_file,["material-mix",*map(str,targets)])
        assert expected.returncode==0 and len(expected.stdout)==stride*len(targets)
        for i,frame in enumerate(targets):
            slider.evaluate("(input,n)=>{input.value=n;input.dispatchEvent(new Event('input',{bubbles:true}));}",frame)
            page.wait_for_function("n=>document.querySelector('#display').dataset.frame===String(n)",arg=frame)
            rgba=canvas_rgba(page)
            core=expected.stdout[i*stride:(i+1)*stride]
            errors=[abs(a-b) for a,b in zip(rgba,core)]
            assert max(errors)<=2 and sum(errors)/len(errors)<.005, (width,frame,max(errors))
        box=display.bounding_box()
        assert box and box["x"]>=0 and box["x"]+box["width"]<=width
        page.mouse.move(box["x"]+box["width"]*.45,box["y"]+box["height"]*.53)
        baseline=canvas_rgba(page)
        page.mouse.down()
        page.wait_for_timeout(250)
        page.mouse.move(box["x"]+box["width"]*.57,box["y"]+box["height"]*.60,steps=5)
        page.wait_for_function("""before=>{
          const canvas=document.querySelector('#display');
          const pixels=canvas.getContext('2d').getImageData(0,0,240,240).data;
          const reference=atob(before);
          return pixels.some((value,i)=>Math.abs(value-reference.charCodeAt(i))>4);
        }""",arg=base64.b64encode(baseline).decode())
        page.mouse.up()
        # A missed up on a non-mirror take must not keep drawing on a paused frame.
        check_interrupted_drag(page,page,display)
        slider.press("End")
        page.wait_for_function("n=>document.querySelector('#display').dataset.frame===String(n)",arg=count-1)
        play.click()
        page.wait_for_function("Number(document.querySelector('#display').dataset.frame)<3")
        assert play.inner_text()=="Pause"
        play.click()
        assert play.inner_text()=="Play"
        page.close()


def check_simulator_handoff(browser,url,executable):
    page=browser.new_page(viewport={"width":1220,"height":850})
    page.goto(url+'?light=0')
    page.locator("#play").click()
    page.locator("#screen").click()
    page.wait_for_timeout(350)
    page.locator("#stop").click()
    page.locator("#export").click()
    with page.expect_popup() as popup:
        page.locator("#previewProceduralLoop").click()
    viewer=popup.value
    viewer.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
    assert viewer.url.endswith("firmware-sim.html")
    assert "wook_procedural.bin · WOOK 12" in viewer.locator("#status").inner_text()
    with page.expect_download() as download:
        page.locator("#downloadProceduralLoop").click()
    file=download.value.path().read_bytes()
    reference=native_output(executable,file,["material-mix","0"])
    assert reference.returncode==0
    assert max(abs(a-b) for a,b in zip(canvas_rgba(viewer),reference.stdout))<=2
    viewer.close()
    page.close()
    print("PASS Studio-to-simulator handoff and byte-file open, scrub, wrap and touchback in Chrome")


def check_jelly_motion(page,executable):
    fixture=Path(__file__).with_name("jelly-fixture.js").read_text()
    for dense,count,every in ((False,120,1),(True,720,10)):
        test=page.evaluate(fixture,dict(dense=dense,count=count,every=every))
        raw=base64.b64decode(test["file"])
        assert raw[4]==29 and raw[-4:]==b"SNP2"
        for version in (27,28,30):
            compatible=raw[:4]+bytes([version])+raw[5:]
            assert native_output(executable,compatible,["material-mix","0"]).returncode==0
        assert raw[36]==57 and raw[37]<2
        assert native_output(executable,raw[:37]+bytes([3])+raw[38:]).returncode!=0
        seams=native_output(executable,raw,["material-seams"])
        assert seams.returncode==0
        actual=[list(map(float,line.split())) for line in seams.stdout.decode().splitlines()]
        expected=test["timeline"]
        assert len(actual)==len(expected)
        for a,b in zip(actual,expected):
            assert a[:2]==b[:2] and abs(a[2]-b[2])<1e-12
        assert native_output(executable,raw[:4]+bytes([26])+raw[5:],["material-state"]).returncode!=0
        size,=struct.unpack_from("<I",raw,len(raw)-8)
        arm_count=len(raw)-8-size+55+1+15*8
        assert raw[arm_count]==9
        assert native_output(executable,raw[:arm_count]+bytes([255])+raw[arm_count+1:],["material-state"]).returncode!=0
        result=native_output(executable,raw,["material-state"])
        assert result.returncode==0
        native=[]
        for line in result.stdout.decode().splitlines():
            kind,*values=line.split()
            if kind.isdigit():
                native.append([])
            elif kind=="u":
                native[-1].append(dict(fields=list(map(float,values)),nodes=[]))
            elif kind=="n":
                native[-1][-1]["nodes"].append(list(map(float,values)))
        assert len(native)==count
        counts=[len(sample) for sample in native]
        assert counts[:3]==[2,2,3] and max(counts)==(24 if dense else 4),counts
        worst=0
        for expected in test["states"]:
            frame=expected["frame"]
            actual=native[frame]
            assert len(actual)==len(expected["jellies"]),(dense,frame,len(actual),len(expected["jellies"]))
            for j,(a,b) in enumerate(zip(actual,expected["jellies"])):
                assert abs(a["fields"][-1]-expected["glow"])<1e-7
                assert max(abs(x-y) for x,y in zip(a["fields"],b["fields"]))<.0005,(frame,j,a["fields"],b["fields"])
                assert len(a["nodes"])==len(b["nodes"])
                worst=max(worst,max(abs(x-y) for n,m in zip(a["nodes"],b["nodes"]) for x,y in zip(n,m)))
        assert worst<1e-6,(dense,worst)
        print(f"PASS Moon Jelly motion through {count} frames (dense={dense}), "
              f"{len(test['states'])} sampled poses, maximum arm error {worst:.2g} pixels.")


def check_glass_wake(page, executable):
    fixture = Path(__file__).with_name("glass-wake-fixture.js").read_text()
    # Captured failures in wake order, repeated stirs and a freshly armed hatch.
    for seed, variable, fresh in ((91378, False, False), (23541, True, False), (22511, True, True)):
        ref = page.evaluate(fixture, dict(seed=seed, variable=variable, fresh=fresh))
        raw = base64.b64decode(ref["file"])
        result = native_output(executable, raw, ["material-state"])
        assert result.returncode == 0 and raw[4] == 29 and raw[7] == 15
        frames, arms = [], []
        for line in result.stdout.decode().splitlines():
            op, *values = line.split()
            if op.isdigit():
                frames.append([])
            elif op == "n" and len(frames)-1 in (11, 21):
                arms.append(list(map(float, values)))
            elif op == "g":
                x, y, _, vx, vy, *_ = map(float, values)
                frames[-1].append([x, y, vx, vy])
        assert len(frames) == len(ref["frames"]) == 25
        assert len(frames[-1]) >= 30
        assert len(arms) == len(ref["arms"]) >= 2*15*9*13
        drift = max(abs(a-b) for arm, target in zip(arms, ref["arms"]) for a, b in zip(arm, target))
        assert drift < .125, (seed, drift)
        worst = 0
        for i, (actual, expected) in enumerate(zip(frames, ref["frames"])):
            assert len(actual) == len(expected), (seed, i)
            for particle, target in zip(actual, expected):
                worst = max(worst, max(abs(a-b) for a, b in zip(particle, target)))
        assert worst < .03, (seed, worst)
        print(f"PASS Glass eye jelly wakes, seed {seed}, arm and Glitter errors {drift:.3g} / {worst:.3g}.")


def check_glass_jelly_motion(browser,url,executable):
    # Read live material state at the same screen capture used by the export.
    # The production solver, recorder and file download all run normally.
    studio=(ROOT/"dist/studio.js").read_text()
    capture=" grade(ctx,canvasGrade);"
    assert studio.count(capture)==1
    studio=studio.replace(capture,capture+"""
 if(window.glassJellyFrames&&mode===15){
  const bodies=physics.bodies;
  window.glassJellyFrame={
   arms:bodies.filter(b=>b.mat===18).flatMap(b=>b.arms.flatMap(arm=>arm.nodes.map(n=>[n.x,n.y,n.px,n.py]))),
   glitter:bodies.filter(b=>b.mat===4).map(b=>[b.x,b.y,b.vx,b.vy])
  };
 }
""")
    for width in (390,1220):
        page=browser.new_page(viewport={"width":width,"height":850})
        page.add_init_script("""(()=>{
          let seed=40992;
          Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
        })()""")
        seed_studio(page,91377,studio)
        page.goto(url+'?light=0')
        assert page.evaluate("window.authorSeed")==91377
        page.locator("#matNext").click()
        page.get_by_role("button",name="Moon jellies",exact=True).click()
        screen=page.locator("#screen")
        screen.scroll_into_view_if_needed()
        box=screen.bounding_box()
        for row in range(3):
            for col in range(5):
                screen.click(position={"x":box["width"]*(.23+col*.135),"y":box["height"]*(.29+row*.19)})
        page.locator("#modeBanks").get_by_role("button",name="Eyes",exact=True).click()
        page.get_by_role("button",name="Glass eye",exact=True).click()
        page.evaluate("""()=>{
          window.glassJellyFrames=[];
          const original=HTMLCanvasElement.prototype.toBlob;
          HTMLCanvasElement.prototype.toBlob=function(...args){
            if(this.id==='screen'&&args[1]==='image/webp')window.glassJellyFrames.push(window.glassJellyFrame);
            return original.apply(this,args);
          };
        }""")
        page.locator("#play").click()
        for material in ("Moon jellies","Glitter"):
            if material=="Glitter":
                page.locator("#matPrev").click()
                page.get_by_role("button",name="Glitter",exact=True).click()
            screen.scroll_into_view_if_needed()
            box=screen.bounding_box()
            screen.click(position={"x":box["width"]*.34,"y":box["height"]*.38})
            for step in range(12):
                page.mouse.move(box["x"]+box["width"]*(.34+step*.022),
                                box["y"]+box["height"]*(.46+step*.018))
                if step==0:
                    page.mouse.down()
                page.wait_for_timeout(20)
            page.mouse.up()
            page.wait_for_timeout(520)
        page.locator("#stop").click()
        page.locator("#export").click()
        with page.expect_download() as download:
            page.locator("#downloadProceduralLoop").click()
        data=download.value.path().read_bytes()
        # A single JSON string avoids Playwright's per-number serialization for every node.
        refs=json.loads(page.evaluate("JSON.stringify(window.glassJellyFrames)"))
        result=native_output(executable,data,["material-state"])
        assert result.returncode==0 and data[4] in (29,30) and data[7]==15
        actual=[]
        for row in result.stdout.decode().splitlines():
            kind,*values=row.split()
            if kind.isdigit():
                actual.append({"arms":[],"glitter":[]})
            elif kind=="n":
                actual[-1]["arms"].append(list(map(float,values)))
            elif kind=="g":
                x,y,_,vx,vy,*_=map(float,values)
                actual[-1]["glitter"].append([x,y,vx,vy])
        assert len(actual)==len(refs)>=12
        assert any(len(frame["arms"])>=15*9*13 for frame in refs)
        assert sum(bool(frame["glitter"]) for frame in refs)>=5
        errors={"arms":0,"glitter":0}
        for i,(a,b) in enumerate(zip(actual,refs)):
            for group in errors:
                assert len(a[group])==len(b[group]),(width,i,group,len(a[group]),len(b[group]))
                for row,ref in zip(a[group],b[group]):
                    errors[group]=max(errors[group],max(abs(x-y) for x,y in zip(row,ref)))
        # The arm lattice can separate at a rounding boundary under different
        # browser frame schedules. Keep the permissible drift below one pixel.
        assert errors["arms"]<.125 and errors["glitter"]<.03,(width,errors)
        print(f"PASS Glass Eye mixed motion at {width}px, {len(refs)} frames. "
              f"Maximum tentacle and Glitter state errors {errors['arms']:.2g}/{errors['glitter']:.2g}.")
        page.close()


def check_glass_brush_sizes(page,executable):
    fixture=Path(__file__).with_name("glass-brush-fixture.js").read_text()
    expected=page.evaluate(fixture)
    result=native_output(executable,base64.b64decode(expected["file"]),["material-state"])
    assert result.returncode==0
    ids={"m":10,"p":13,"s":17,"u":18}
    actual=[]
    for line in result.stdout.decode().splitlines():
        kind,*fields=line.split()
        if kind in ids:
            actual.append((ids[kind],float(fields[2])))
    assert len(actual)==len(expected["expected"])
    for (material,radius),(reference,reference_radius) in zip(actual,expected["expected"]):
        assert material==reference and abs(radius-reference_radius)<1e-8,(material,radius,reference_radius)
    print("PASS Glass Eye brush magnification for Moss Gel, Plasma, Sea Foam and Moon Jelly.")


def check_screen_gradient(page,executable):
    expected=page.evaluate("""()=>{
      const canvas=document.createElement('canvas');canvas.width=240;canvas.height=8;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const gradient=ctx.createLinearGradient(0,0,120,0);
      gradient.addColorStop(0,'#47b1f3');gradient.addColorStop(1,'transparent');
      ctx.globalCompositeOperation='screen';ctx.globalAlpha=.4352;
      ctx.fillStyle=gradient;ctx.fillRect(0,0,120,8);
      ctx.globalCompositeOperation='destination-over';ctx.globalAlpha=1;
      ctx.fillStyle='#000';ctx.fillRect(0,0,240,8);
      return btoa(String.fromCharCode(...ctx.getImageData(0,0,240,8).data));
    }""")
    result=native_output(executable,b"",["screen-gradient"])
    assert result.returncode==0
    expected=base64.b64decode(expected)
    assert result.stdout==expected,sum(a!=b for a,b in zip(result.stdout,expected))
    print("PASS screen gradient transparency and dither match Canvas byte for byte.")


def check_reef_raster(page,executable):
    fixture=Path(__file__).with_name("reef-raster-fixture.js").read_text()
    visible=[i+c for i in range(0,240*240*4,4)
             if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
             for c in range(3)]
    for material,limit in ((19,2600),(20,6200)):
        test=page.evaluate(fixture,material)
        raw=base64.b64decode(test["file"])
        frames=list(map(base64.b64decode,test["frames"]))
        stride=240*240*4
        native=native_output(executable,raw,["material-screens"])
        assert native.returncode==0 and len(native.stdout)==stride*len(frames)
        errors=sum(abs(frame[i]-native.stdout[tick*stride+i])>20
                   for tick,frame in enumerate(frames) for i in visible)
        assert errors<limit,(material,errors)
    print("PASS fine Koi markings and Anemone tentacles through six procedural frames.")


def check_anemone_motion(page,executable):
    fixture=Path(__file__).with_name("anemone-fixture.js").read_text()
    for dense in (False,True):
        test=page.evaluate(fixture,dense)
        raw=base64.b64decode(test["file"])
        assert raw[4]==26 and raw[-4:]==b"SNP2"
        assert sorted(test["planted"])==list(range(8))
        assert raw[-10:-8]==b"\x00\x00"
        assert native_output(executable,raw[:-10]+b"\xfe\xff"+raw[-8:],["material-state"]).returncode!=0
        assert native_output(executable,raw[:4]+bytes([25])+raw[5:],["material-state"]).returncode!=0
        size,=struct.unpack_from("<I",raw,len(raw)-8)
        form=len(raw)-8-size+55+1+15*8+4
        assert raw[form]==test["planted"][0]
        assert native_output(executable,raw[:form+2]+bytes([255])+raw[form+3:],["material-state"]).returncode!=0
        assert native_output(executable,raw[:form+4]+struct.pack("<f",float("nan"))+raw[form+8:],
                             ["material-state"]).returncode!=0
        output=native_output(executable,raw,["material-state"])
        assert output.returncode==0
        native=[]
        for line in output.stdout.decode().splitlines():
            kind,*values=line.split()
            if kind.isdigit():
                native.append([])
            elif kind=="a":
                native[-1].append(dict(fields=list(map(float,values)),joints=[]))
            elif kind=="j":
                native[-1][-1]["joints"].append(list(map(float,values)))
        assert len(native)==len(test["states"])
        counts=[len(population) for population in native]
        assert counts[:3]==[8,8,9] and max(counts)==(24 if dense else 9),counts
        assert test["states"][0][0]["fields"][11]>.65
        for frame,(actual,expected) in enumerate(zip(native,test["states"])):
            assert len(actual)==len(expected)
            for i,(a,b) in enumerate(zip(actual,expected)):
                assert a["fields"][13:]==b["fields"][13:]
                for actual_values,expected_values in zip([a["fields"][:13],*a["joints"]],[b["fields"][:13],*b["joints"]]):
                    assert max(abs(x-y) for x,y in zip(actual_values,expected_values))<.00012,(frame,i,actual_values,expected_values)
    print("PASS Anemone checkpoint, form deck, arm joints, hold, stir, Koi and Lava contact, and 24-crown limit.")


def check_koi_motion(page,executable):
    test=page.evaluate(Path(__file__).with_name("koi-fixture.js").read_text())
    raw=base64.b64decode(test["file"])
    assert raw[4]==25 and raw[-4:]==b"SNP2"
    assert native_output(executable,raw[:4]+bytes([24])+raw[5:],["material-state"]).returncode!=0
    # A warm checkpoint ends with the deck and the ordinal of its held fish.
    assert raw[-10:-8]==b"\x02\x00"
    assert native_output(executable,raw[:-10]+b"\xfe\xff"+raw[-8:],["material-state"]).returncode!=0
    assert sorted(test["dealt"][:16])==list(range(16)) and test["dealt"][15]!=test["dealt"][16]
    assert [len(fish) for fish in test["states"]]==[3,3,4]+[24]*19
    output=native_output(executable,raw,["material-state"])
    assert output.returncode==0
    native=[]
    for line in output.stdout.decode().splitlines():
        kind,*values=line.split()
        if kind.isdigit():
            native.append([])
        elif kind=="k":
            native[-1].append(list(map(float,values)))
    assert len(native)==len(test["states"])
    for i,(actual,expected) in enumerate(zip(native,test["states"])):
        assert len(actual)==len(expected)
        for j,(a,b) in enumerate(zip(actual,expected)):
            # Natural wrap lives in the coat table. Custom wrap is seeded.
            assert a[14:16]==b[14:16],(i,j,a,b)
            assert a[15]<16 or a[16]==b[16],(i,j,a,b)
            assert max(abs(x-y) for x,y in zip(a[:14],b[:14]))<.00005,(i,j,a,b)
    print("PASS Koi checkpoint, held stroke, coat deck, markings, schooling and 24-fish limit.")


def check_plasma_motion(page,executable):
    fixture=Path(__file__).with_name("plasma-fixture.js").read_text()
    test=page.evaluate(fixture)
    raw=base64.b64decode(test["file"])
    assert raw[4]==24 and raw[11]==0 and raw[-4:]==b"SNP2"
    count,=struct.unpack_from("<I",raw,32)
    release=next(i for i in range(36,36+count*4,4) if raw[i]==55)
    malformed=raw[:release+1]+b"\x04"+raw[release+2:]
    assert native_output(executable,malformed).returncode!=0
    assert native_output(executable,raw[:4]+bytes([23])+raw[5:]).returncode!=0
    expected=test["states"]
    assert [len(sample["poles"]) for sample in expected]==[2]*3+[3]*4+[4]*17
    assert any(pole[14] for sample in expected for pole in sample["poles"])
    assert any(root[0]>.05 for sample in expected for root in sample["moss"])
    def compare(data,expected):
        result=native_output(executable,data,["material-state"])
        assert result.returncode==0
        actual=[]
        for line in result.stdout.decode().splitlines():
            key,*fields=line.split()
            if key=="p":
                actual[-1]["poles"].append(list(map(float,fields)))
            elif key=="m":
                actual[-1]["moss"].append([float(fields[i]) for i in (11,8,9)])
            elif key.isdigit():
                assert int(key)==len(actual)
                actual.append({"poles":[],"moss":[]})
        assert len(actual)==len(expected)
        for frame,(native,studio) in enumerate(zip(actual,expected)):
            for population in native:
                assert len(native[population])==len(studio[population])
                for a,b in zip(native[population],studio[population]):
                    assert len(a)==len(b) and max(abs(x-y) for x,y in zip(a,b))<.00005,(frame,population,a,b)

    compare(raw,expected)
    capped=page.evaluate(fixture,{"dense":True})
    assert [len(sample["poles"]) for sample in capped["states"]]==[2]*3+[18]*21
    compare(base64.b64decode(capped["file"]),capped["states"])
    stride = 240*240*4
    visible = [i+c for i in range(0,stride,4)
               if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
               for c in range(3)]
    for size,sample in ((100,test),(25,page.evaluate(fixture,{"size":25}))):
        render = native_output(executable,base64.b64decode(sample["file"]),["material-screens"])
        assert render.returncode == 0 and len(render.stdout) == stride*len(sample["states"])
        errors = []
        for shot in sample["frames"]:
            start = shot["index"]*stride
            reference = base64.b64decode(shot["rgba"])
            errors.extend(abs(reference[j]-render.stdout[start+j]) for j in visible)
        assert len(sample["frames"]) == 4
        assert sum(value>20 for value in errors) < 300 and max(errors) < 50, (
            size,sum(value>20 for value in errors),max(errors))
        print(f"PASS Plasma fine channels and forks at {size}% brush size, maximum RGB error {max(errors)}/255.")
    print("PASS Plasma checkpoint, pole links, recharge, release and retirement, conductive arcs and Moss Gel compression.")


def check_moss_spring(page,executable):
    fixture=Path(__file__).with_name("moss-fixture.js").read_text()
    test=page.evaluate(fixture)
    raw=base64.b64decode(test["file"])
    assert raw[4]==23 and raw[11]==0 and raw[-4:]==b"SNP2"
    assert native_output(executable,raw[:4]+bytes([22])+raw[5:],["material-state"]).returncode!=0
    size,=struct.unpack_from("<I",raw,len(raw)-8)
    capsule=len(raw)-8-size+55+1+16*8
    assert raw[capsule] in (0,1)
    assert native_output(executable,raw[:capsule]+bytes([2])+raw[capsule+1:],["material-state"]).returncode!=0
    result=native_output(executable,raw,["material-state"])
    assert result.returncode==0
    native=[]
    for line in result.stdout.decode().splitlines():
        if line.startswith("m "):
            native[-1].append([float(value) for value in line.split()[1:]])
        else:
            tick,mode,grid,films,bursts=map(int,line.split())
            assert tick==len(native) and mode==20 and not films and not bursts
            native.append([])
    assert list(map(len,native))==[10]*14+[15]*10
    assert len(native)==len(test["states"])
    for actual,expected in zip(native,test["states"]):
        for body,reference in zip(actual,expected):
            assert max(abs(a-b) for a,b in zip(body,reference))<.00001,(body,reference)
    squash_column=9
    compression=[max(body[squash_column] for body in frame[:5]) for frame in native]
    assert compression[5]>.02 and compression[9]<compression[5] and compression[13]>compression[9]
    rendered=native_output(executable,raw,["material-screens"])
    stride=240*240*4
    assert rendered.returncode==0 and len(rendered.stdout)==stride*len(native)
    visible=[i+c for i in range(0,stride,4)
             if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
             for c in range(3)]
    count=0
    for shot in test["frames"]:
        start=shot["tick"]*stride
        reference=base64.b64decode(shot["rgba"])
        count+=sum(abs(reference[j]-rendered.stdout[start+j])>20 for j in visible)
    assert len(test["frames"])==6 and count<350,count
    print(f"PASS Moss Gel stems, leaves and dew against Studio, {count} RGB differences above 20 levels.")
    print("PASS Moss Gel checkpoint, planted taps, compression and recovery, and a new rim planting.")


def check_foam_drainage(page,executable):
    fixture=Path(__file__).with_name("foam-fixture.js").read_text()
    reference=page.evaluate(fixture)
    raw=base64.b64decode(reference["file"])
    assert raw[4]==22 and raw[8]==4 and raw[11]==0 and raw[-4:]==b"SNP2"
    assert native_output(executable,raw[:4]+bytes([21])+raw[5:],["material-state"]).returncode!=0
    counts=list(map(len,reference["populations"]))
    assert counts[-1]==0 and 0 < counts[11] < counts[0] and counts==sorted(counts,reverse=True)
    def compare_motion(file,expected,mode):
        motion=native_output(executable,file,["material-visible-state"])
        assert motion.returncode==0
        current=[]
        for line in motion.stdout.decode().splitlines():
            if line.startswith("s "):
                current[-1].append([float(value) for value in line.split()[1:]])
            else:
                frame,playing,grid,films,bursts=map(int,line.split())
                assert frame==len(current) and playing==mode and not films and not bursts
                current.append([])
        assert list(map(len,current))==list(map(len,expected))
        for actual,studio in zip(current,expected):
            for replay,body in zip(actual,studio):
                assert max(abs(a-b) for a,b in zip(replay,body))<.00002,(replay,body)

    compare_motion(raw,reference["populations"],20)
    iris=page.evaluate(fixture,True)
    assert all(len(group)==152 for group in iris["populations"])
    compare_motion(base64.b64decode(iris["file"]),iris["populations"],16)

    stride=240*240*4
    display=native_output(executable,raw,["material-screens"])
    assert display.returncode==0 and len(display.stdout)==stride*len(counts)
    largest=0
    for sample in reference["samples"]:
        frame=sample["frame"]
        expected=base64.b64decode(sample["rgba"])
        actual=display.stdout[frame*stride:(frame+1)*stride]
        rgb=[abs(actual[i+c]-expected[i+c]) for i in range(0,stride,4)
             if (2*((i//4)%240)+1-240)**2+(2*((i//4)//240)+1-240)**2<240**2
             for c in range(3)]
        largest=max(largest,max(rgb))
        assert max(rgb)<=3,(frame,max(rgb))
    data_size,=struct.unpack_from("<I",raw,len(raw)-8)
    start=len(raw)-8-data_size
    first_particle=start+55
    assert raw[first_particle]==17
    bad=raw[:first_particle+1+7*8]+struct.pack("<d",float("nan"))+raw[first_particle+1+8*8:]
    assert native_output(executable,bad,["material-state"]).returncode!=0
    print(f"PASS Sea Foam drainage, raft motion and fading optics. Film count {counts[0]} to {counts[-1]}, "
          f"maximum RGB error {largest}.")


def check_ink_fields(page, executable):
    natural = ["e", 108, 97, .78, 1.25, 749, 0, 0, 0]
    violet = ["e", 129, 107, .54, 1.9, 752, 0, 0x1764be9, 0]
    palette = ["e", 116, 109, .69, 1.3, 763, 1, 0, 1.85]
    rim = ["e", 221, 152, .61, 2.2, 768, 1, 0, .12]
    take = [
        ["p"], natural, ["p"], *([["t", 20, 0]] * 6), ["p"],
        violet, palette, ["s", 123, 105, 5, -8, 1.75], *([["t", 3, 1]] * 18), ["p"],
        rim, *([["t", 0, 1]] * 24), ["p"],
        ["r"], natural, ["p"], *([["t", 20, 0]] * 6), ["p"],
    ]
    fixture = Path(__file__).with_name("ink-fixture.js").read_text()
    expected = page.evaluate(fixture, take)
    commands = "".join(" ".join(map(str, action)) + "\n" for action in take).encode()
    native = native_output(executable, commands, ["ink-fields"])
    assert native.returncode == 0, (native.returncode, native.stderr)
    assert expected[1] == expected[5] and expected[2] == expected[6]
    offset = 0
    peak_height = peak_colour = 0
    for index, sample in enumerate(expected):
        heights, ids, tints, lit, velocities = [base64.b64decode(plane) for plane in sample]
        planes = []
        for plane in (heights, ids, tints, lit, velocities):
            planes.append(native.stdout[offset:offset+len(plane)])
            offset += len(plane)
        assert planes[1] == ids, (index, "different material coverage")
        assert planes[2] == tints, (index, "different palette")
        maximum = max(abs(a[0]-b[0]) for a,b in zip(struct.iter_unpack("<f", planes[0]), struct.iter_unpack("<f", heights)))
        colours = max(abs(a-b) for a,b in zip(planes[3],lit))
        velocity = max(abs(a-b) for a,b in zip(struct.unpack("<dd",planes[4]),struct.unpack("<dd",velocities)))
        assert maximum <= .00005 and colours <= 1 and velocity <= .00001, (index, maximum, colours, velocity)
        peak_height = max(peak_height, maximum)
        peak_colour = max(peak_colour, colours)
    assert offset == len(native.stdout)
    print(f"PASS Ink Drop transport, wisps, velocity exchange, fixed and animated colours and clear. "
          f"Maximum dye field difference {peak_height:.6g}, lit RGB/alpha difference {peak_colour}.")


def main():
    with tempfile.TemporaryDirectory() as directory:
        executable = Path(directory) / "native"
        subprocess.run(["clang++", "-std=c++11", "-Wall", "-Wextra", "-Werror",
                        "-ffp-contract=off", "-fsanitize=undefined", "-fno-sanitize-recover=all",
                        str(Path(__file__).with_name("native.cpp")), "-o", str(executable)],
                       check=True)
        handler = partial(QuietHandler, directory=ROOT / "dist")
        with StudioServer(("127.0.0.1", 0), handler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(channel="chrome")
                    software = software_canvas(browser)
                    print("Canvas drawing: CPU, wider limits for seven checks" if software
                          else "Canvas drawing: GPU, close limits")
                    page = browser.new_page(viewport={"width": 1220, "height": 850})
                    url = f"http://127.0.0.1:{server.server_port}/"
                    page.goto(url+'?light=0')
                    fixtures = list(map(base64.b64decode, page.evaluate(FIXTURES)))
                    assert [data[4] for data in fixtures] == list(range(1, 11))
                    for data in fixtures:
                        assert compare_events(executable, data) == 6
                    check_bad_files(executable, fixtures[-1])
                    page.locator("#play").click()
                    screen = page.locator("#screen")
                    screen.click(position={"x": 115, "y": 125})
                    page.locator("#stop").click()
                    page.locator("#export").click()
                    with page.expect_download() as download:
                        page.locator("#downloadLoop").click()
                    live_download = download.value.path().read_bytes()
                    assert compare_events(executable, live_download) > 0
                    print("PASS native scheduling on WOOK v1–v10 and a Studio download, including rejection and rewind")
                    check_checkpoint(page, executable)
                    check_timing(page, executable)
                    check_projections(page, executable)
                    check_lava(page, executable)
                    for mode,name in ((20,"Free play"),(3,"Vortex"),(6,"Lava lamp"),(13,"Crystal cave"),(14,"Solar flare")):
                        check_checkpoint_download(browser, url, executable, mode, name)
                    check_checkpoint_download(browser, url, executable, 6, "Lava lamp", lava=True)
                    check_mirror(page, executable)
                    check_kaleidoscope(page, executable)
                    check_brush(page, executable)
                    fixture = check_soap(page, executable, live_download)
                    animated = check_palettes(page, executable)
                    check_glitter(page, executable)
                    check_ink_fields(page, executable)
                    check_foam_drainage(page, executable)
                    check_moss_spring(page, executable)
                    check_plasma_motion(page, executable)
                    check_iris_raster(page,executable)
                    check_koi_motion(page, executable)
                    check_anemone_motion(page, executable)
                    check_reef_raster(page, executable)
                    check_screen_gradient(page, executable)
                    check_glass_brush_sizes(page, executable)
                    assert native_output(executable,b"",["path-winding"]).returncode==0
                    check_jelly_motion(page, executable)
                    check_glass_wake(page, executable)
                    check_glass_jelly_motion(browser, url, executable)
                    scenes = {frame["tick"]:frame["screen"] for frame in fixture["snapshots"]}
                    check_mixer(page, executable, (scenes[0],scenes[8]))
                    check_mixed_take(page, executable, fixture)
                    reflected = next(frame["screen"] for frame in animated["snapshots"] if frame["tick"]==8)
                    check_touchback(page, executable, (scenes[4],scenes[8],reflected))
                    check_browser_simulator(browser,url,executable,base64.b64decode(fixture["file"]),fixtures[-1])
                    check_simulator_handoff(browser,url,executable)
                    failed = []
                    for check,*arguments in (
                        (check_display_fade,page,executable,software),
                        (check_fade_checkpoint,page,executable),
                        (check_authored_fades,browser,url,executable,software),
                        (check_melt_raster,page,executable,software),
                        (check_melt_tile_capture,page),
                        (check_pixel_melt_export,browser,url),
                        (check_prism_bloom,browser,url,executable,software),
                        (check_material_download,browser,url,executable,"Ink drop",software),
                        (check_material_download,browser,url,executable,"Sea foam",software),
                        (check_material_download,browser,url,executable,"Moss gel",software),
                        (check_material_download,browser,url,executable,"Plasma",software),
                        (check_material_download,browser,url,executable,"Koi",software),
                        (check_material_download,browser,url,executable,"Anemones",software),
                        (check_material_download,browser,url,executable,"Moon jellies",software),
                        (check_painted_eye,browser,url,executable,15,"Glass eye",software),
                        (check_painted_eye,browser,url,executable,16,"Feline gaze",software),
                        (check_painted_eye,browser,url,executable,5,"Particle iris",software),
                        (check_feline_pop,page,executable),
                        (check_eye_touch_response,page,software),
                        (check_eye_touch_handoff,page),
                    ):
                        try:
                            check(*arguments)
                        except AssertionError as error:
                            traceback.print_exc()
                            failed.append((check.__name__,str(error)))
                    browser.close()
                    assert not failed, failed
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    main()
