"""Compare the CPU cost of Studio's 240 px brush simulation and render.

Run from the Studio checkout with Python 3.12, Playwright and Chrome.
python -B tests/paint_frames.py /tmp/paint --modes 20 4 --mats 4 20
python -B tests/paint_frames.py /tmp/tap --modes 0 --tap 120 120 --folds 16
Use --classic --source <old dist> to time the same trace on an older build.
Medians are milliseconds of main-thread work, not display or pendant FPS.
"""
import argparse
import base64
import json
from functools import partial
from pathlib import Path
from statistics import median, quantiles
from threading import Thread

from playwright.sync_api import sync_playwright

from release import QuietHandler, StudioServer

# Run the production simulation and compositor under a fixed 60 Hz clock.
# Set up the trace and warm up before timing. The wall timer is independent
# of the simulation timer. Do the readback and any PNG export afterwards.
FIXTURE = r"""
globalThis.paintFrames=({modeId:m,material:j,lit,frames,warm,photo,series,tap,folds})=>{
  const original=performance.now,wall=original.bind(performance);
  let time=0;
  performance.now=()=>time;
  try{
    function visible(){
      const p=ctx.getImageData(0,0,240,240).data;
      let n=0;
      for(let i=0;i<p.length;i+=4)if(p[i]|p[i+1]|p[i+2])n++;
      return n;
    }
    $('reset').click();
    if(lit!==!!gesture.illumination)$('light').click();
    if(lit!==!!gesture.illumination)throw Error('Light switch failed');
    Object.assign(gesture,{x:120,y:120,dx:0,dy:0,focusX:120,focusY:120,engagement:0});
    chooseMode(m);chooseMaterial(j);
    if(folds){
      $('folds').value=String(folds);
      $('folds').dispatchEvent(new Event('change'));
      if(fold!==folds)throw Error('Unsupported fold count '+folds);
    }
    drawLive();
    if(visible())throw Error('Lit on black '+[m,j]);
    setTempo(96,true);
    function step(held=false){
      const dt=1/60,follow=1-Math.exp(-dt*14);
      time+=dt*1000;
      colours.advance(dt);
      gesture.held=held;
      gesture.engagement+=((held?1:0)-gesture.engagement)*(1-Math.exp(-dt*(held?12:3.5)));
      gesture.focusX+=((held?gesture.x:120)-gesture.focusX)*follow;
      gesture.focusY+=((held?gesture.y:120)-gesture.focusY)*follow;
      if(isEye(m))eye.step(dt,held,false,eyeStir,m);
      const current=m===3||m===2?water:m===FREE_PLAY?null:modeFlow.set(m,flowTime,fold,gesture);
      if(isParticleEye(m))irisParticles.advance(dt,current);
      physics.advance(dt,current);
      if(m===4)bloom.advance(dt,false,current);
      flowTime+=dt;
    }
    let previous=null;
    for(let i=0;i<(tap?1:32);i++){
      const angle=i*.206;
      const p=tap?{x:tap[0],y:tap[1]}:{x:120+72*Math.cos(angle),y:120+46*Math.sin(2*angle)};
      place(p,.7,previous);previous=p;
      step(true);
      // Feed the actual bed throughout the stroke, including in the baseline.
      if(m===9)drawLive();
    }
    releasePaint(3);
    for(let i=0;i<10;i++)step();
    for(let i=0;i<warm;i++){step();drawLive();}
    const render=[],total=[];
    for(let i=0;i<frames;i++){
      const s=wall();step();const t=wall();drawLive();const e=wall();
      render.push(e-t);total.push(e-s);
    }
    const count=visible(),name=liveModes[m].name+' / '+materials[j][0];
    if(count<20)throw Error('Missing material pixels in '+name);
    const image=photo?screen.toDataURL():null,sequence=[];
    // Measure the optional 30 Hz series after the timing window. Keep hue
    // statistics independent of exposure and record newly bright pixels.
    const colour={hues:Array(12).fill(0),white:0,bright:0,saturated:[],flashes:[],step:[]};
    let last=null;
    for(let n=0;n<series;n++){
      step();step();drawLive();
      const pixels=ctx.getImageData(0,0,240,240).data;
      let saturated=0,flashes=0,drift=0;
      for(let i=0;i<pixels.length;i+=4){
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        const hi=Math.max(r,g,b),lo=Math.min(r,g,b),diff=hi-lo;
        if(last){
          if(hi>=200&&Math.max(last[i],last[i+1],last[i+2])<130)flashes++;
          drift+=Math.abs(r-last[i])+Math.abs(g-last[i+1])+Math.abs(b-last[i+2]);
        }
        if(hi>100)colour.bright++;
        if(lo>180)colour.white++;
        if(hi<100||100*diff<36*hi)continue;
        const a=hi===r?(g-b)/diff:hi===g?2+(b-r)/diff:4+(r-g)/diff;
        colour.hues[Math.floor(12.5+2*a)%12]++;
        saturated++;
      }
      colour.saturated.push(saturated);
      if(last){
        colour.flashes.push(flashes);
        colour.step.push(drift/(3*240*240));
      }
      last=pixels;
      if(photo)sequence.push(screen.toDataURL());
    }
    return {m,j,name,count,render,total,sequence,image,colour:series?colour:null};
  }finally{performance.now=original;}
};
"""


def save(path, url):
    path.write_bytes(base64.b64decode(url.split(",")[1]))


def summarise(records, against):
    def times(data):
        return {(rec["m"], rec["j"]): median(rec["total"]) for rec in data}

    current = times(records)
    def describe(values):
        if len(values) == 1:
            return f"{values[0]:.2f} ms"
        p95 = quantiles(values, n=100, method="inclusive")[94]
        return f"median {median(values):.2f} ms, 95th percentile {p95:.2f} ms"

    print(f"Total CPU over {len(current)} combinations, {describe(list(current.values()))}.")
    if against:
        old = times(json.loads((against / "frames.json").read_text())["frames"])
        matching = [old[pair] for pair in current]
        faster = sum(old[key] > ms for key, ms in current.items())
        print(f"Matched baseline {describe(matching)}. {faster} combinations faster.")


def describe_series(colour):
    hues = colour["hues"]
    def percent(bins):
        return f"{100*sum(bins)/max(1, sum(hues)):.1f}%"
    parts = [percent(group) for group in
             (hues[5:9], hues[:2], hues[2:3], hues[3:5], hues[9:])]
    white = 100*colour["white"]/max(1, colour["bright"])
    print("  Cool, fire, yellow, green, purple/pink", *parts,
          f"and {white:.2f}% near white.")
    print(f"  Median saturated pixels {median(colour['saturated']):.1f}, "
          f"flashes {median(colour['flashes'] or [0]):.1f}, "
          f"RGB step {median(colour['step'] or [0]):.2f}.")


def run(args):
    args.out.mkdir(exist_ok=True, parents=True)
    records = []
    handler = partial(QuietHandler, directory=str(args.source.resolve()))
    with StudioServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1400, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        # The autonomous gaze picks from a random sequence on entering an eye.
        page.add_init_script("""let gaze=237;
          Math.random=()=>((gaze=Math.imul(1664525,gaze)+1013904223)>>>0)/4294967296;
        """)

        def expose(route):
            response = route.fetch()
            source = response.text().replace("requestAnimationFrame(tick);", "")
            route.fulfill(response=response, body=source+FIXTURE)

        if args.js:
            page.route("**/light-raster.wasm", lambda route: route.fulfill(status=204))
        page.route("**/studio.js?*", expose)
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.wait_for_function("typeof paintFrames==='function'")
        accelerated = False
        if (args.source / "light-raster.js").is_file():
            accelerated = page.evaluate("async()=>await (await import('./light-raster.js')).rasterReady")
            assert accelerated != args.js, "Expected the selected optics implementation"
        print(f"Chrome {browser.version}. Accelerated {accelerated}. "
              "Median render and total CPU ms.", flush=True)
        for mode in args.modes:
            for mat in args.mats:
                record = page.evaluate("paintFrames", dict(
                    modeId=mode, material=mat, lit=not args.classic, frames=args.frames,
                    warm=args.warm, photo=not args.no_photo, series=args.series,
                    tap=args.tap, folds=args.folds))
                for index, frame in enumerate(record.pop("sequence")):
                    save(args.out / f"{mode}-{mat}-{index:03d}.png", frame)
                image = record.pop("image")
                if image:
                    save(args.out / f"{mode}-{mat}.png", image)
                records.append(record)
                print(f"{record['name']:33} {median(record['render']):6.2f}"
                      f" {median(record['total']):6.2f}", flush=True)
                if args.series:
                    describe_series(record["colour"])
            result = dict(version=browser.version, lit=not args.classic, wasm=accelerated, warm=args.warm,
                          measured=args.frames, frames=records, tap=args.tap, folds=args.folds)
            (args.out / "frames.json").write_text(json.dumps(result, indent=1))
        assert not errors, errors
        summarise(records, args.against)
        browser.close()
        server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--source", type=Path, default=Path("dist"))
    parser.add_argument("--classic", action="store_true")
    parser.add_argument("--js", action="store_true", help="Exercise the JavaScript fallback")
    parser.add_argument("--frames", default=24, type=int)
    parser.add_argument("--warm", default=16, type=int)
    parser.add_argument("--modes", nargs="+", type=int,
                        default=[20, 0, 4, 13, 14, 3, 6, 7, 9, 5, 15, 16])
    parser.add_argument("--mats", nargs="+", type=int,
                        default=[2, 19, 20, 4, 5, 6, 10, 13, 17, 18])
    parser.add_argument("--tap", nargs=2, type=int, metavar=("X","Y"), help="Place one brush sample and release")
    parser.add_argument("--folds", type=int, choices=(4,6,8,10,12,16))
    parser.add_argument("--series", type=int, default=0, help="Additional frames to save at 30 Hz")
    parser.add_argument("--against", type=Path, help="Directory with baseline frames.json")
    parser.add_argument("--no-photo", action="store_true")
    args = parser.parse_args()
    if args.frames < 1 or args.warm < 0 or args.series < 0:
        parser.error("Use at least one measured frame and nonnegative warm and series counts.")
    run(args)
