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
                    assert compare_events(executable, download.value.path().read_bytes()) > 0
                    print("PASS native scheduling on WOOK v1–v10 and a Studio download, including rejection and rewind")
                    check_mirror(page, executable)
                    check_brush(page, executable)
                    browser.close()
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    main()
