"""Compare native WOOK input and optics to the current Studio in Chrome."""

import base64
from functools import partial
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests"))
from release import QuietHandler, StudioServer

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

OPTICS = """async grid => {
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
  try{effect(layer,7,1.2,10,{x:120,y:120,dx:0,dy:0,grid});}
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
        pigment, reference = map(base64.b64decode, page.evaluate(OPTICS, grid))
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


def check_soap(page, executable, live_download):
    assert live_download[8] == 2
    assert native_output(executable, live_download, ["soap-state"]).returncode == 0
    fixture = page.evaluate(Path(__file__).with_name("soap-fixture.js").read_text())
    file = base64.b64decode(fixture["file"])
    state = native_output(executable, file, ["soap-state"])
    assert state.returncode == 0, state.stderr
    rows = state.stdout.decode().splitlines()
    assert len(rows) == len(fixture["telemetry"])
    for got, expected in zip(rows, fixture["telemetry"]):
        actual = got.split()
        if isinstance(expected[0], str):
            assert actual[0] == expected[0]
            actual, expected = actual[1:], expected[1:]
        assert len(actual) == len(expected)
        assert all(abs(float(a)-b) < 2e-10 for a,b in zip(actual, expected)), (got, expected)

    worst = 0
    for sample in fixture["snapshots"]:
        expected = base64.b64decode(sample["raw"])
        result = native_output(executable, file, ["soap-film", str(sample["tick"])])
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
        result = native_output(executable, file, ["soap-screen", str(sample["tick"])])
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


def check_soap_mixed_take(page, executable, fixture):
    code = Path(__file__).with_name("mixer-fixture.js").read_text()
    scenes = {item["tick"]:item["screen"] for item in fixture["snapshots"]}
    timeline = page.evaluate(code, {"lengths": [8,55,33], "phases": []})["timeline"]
    seam_ticks = [(6,8), (57,63), (94,0), (6,8)]
    frame_indices = []
    for a,b in seam_ticks:
        frame_indices.append(next(i for i,entry in enumerate(timeline) if entry[:2] == [a,b]))
    result = native_output(executable, base64.b64decode(fixture["file"]),
                           ["soap-mix", *map(str,frame_indices)])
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
    print("PASS native WOOK-to-display soap takes across both authored seams, wrap and rewind")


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
                    page = browser.new_page(viewport={"width": 1220, "height": 850})
                    page.goto(f"http://127.0.0.1:{server.server_port}/")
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
                    check_mirror(page, executable)
                    check_brush(page, executable)
                    fixture = check_soap(page, executable, live_download)
                    scenes = {frame["tick"]:frame["screen"] for frame in fixture["snapshots"]}
                    check_mixer(page, executable, (scenes[0],scenes[8]))
                    check_soap_mixed_take(page, executable, fixture)
                    browser.close()
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    main()
