"""Measure complete Studio paint ticks and draw cadence on a live Chrome page.

Use on an otherwise idle test host. An empty desk and an off-screen desk
are measured separately. No target frame rate is assumed.
"""
import argparse
import json
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from release import QuietHandler, StudioServer

# Keep the browser's real animation clock. Count a new display only when
# Studio starts painting its screen, not once per callback in a capped build.
WATCH = r"""
const run=requestAnimationFrame.bind(window), samples=[];
let painted=false;
window.requestAnimationFrame=cb=>cb.name!=='tick'?run(cb):run(stamp=>{
  const start=performance.now();painted=false;
  cb(stamp);
  samples.push([start,performance.now()-start,painted]);
});
const fill=CanvasRenderingContext2D.prototype.fillRect;
CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
  if(this.canvas.id==='screen'&&w===240&&h===240&&x===0&&y===0)painted=true;
  return fill.call(this,x,y,w,h);
};
window.sampleStage=async seconds=>{
  samples.length=0;
  const start=performance.now();
  await new Promise(done=>setTimeout(done,seconds*1000));
  const elapsed=(performance.now()-start)/1000, paints=samples.filter(p=>p[2]);
  const durations=paints.map(p=>p[1]).sort((a,b)=>a-b);
  const intervals=paints.slice(1).map((p,i)=>p[0]-paints[i][0]).sort((a,b)=>a-b);
  const q=(v,t)=>v[Math.floor(v.length*t)]||0;
  const rect=document.querySelector('#screen').getBoundingClientRect();
  return {elapsed,cpuPerSec:samples.reduce((a,b)=>a+b[1],0)/elapsed,fps:paints.length/elapsed,
          raf:samples.length/elapsed,frames:paints.length,visible:rect.top<innerHeight&&rect.bottom>0,
          p50:q(durations,.5),p95:q(durations,.95),p95interval:q(intervals,.95)};
};
"""

SEED = r"""
globalThis.seedPainting=([m,j])=>{
  $('reset').click();chooseMode(m);chooseMaterial(j);
  let previous=null;
  for(let i=0;i<32;i++){
    const a=i*.206,p={x:120+72*Math.cos(a),y:120+46*Math.sin(2*a)};
    place(p,.7,previous);previous=p;
  }
  releasePaint(3);
  return liveModes[m].name+' / '+materials[j][0];
};
"""


def measure(args):
    rows, errors = {}, []
    handler = partial(QuietHandler, directory=str(args.source.resolve()))
    with StudioServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1450, "height": 950})
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(WATCH)

        def expose(route):
            response = route.fetch()
            route.fulfill(response=response, body=response.text()+SEED)

        page.route("**/studio.js?*", expose)
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.wait_for_function("typeof seedPainting==='function'")

        def take(label, seconds, visible=True):
            item = page.evaluate("sampleStage", seconds)
            assert item["raf"] > 0 and item["visible"] == visible
            if visible and label != "blank":
                assert item["frames"] > 0
            rows[label] = item
            print(f"{label:33} {item['fps']:5.1f} draws/s, median {item['p50']:5.2f} ms,"
                  f" total {item['cpuPerSec']:6.1f} ms/s", flush=True)

        take("blank", 2)
        screen = page.locator("#screen")
        for mode, material in [(20, 18), (20, 4), (16, 10), (5, 20), (9, 20)]:
            name = page.evaluate("seedPainting", [mode, material])
            screen.scroll_into_view_if_needed()
            page.wait_for_timeout(900)
            take(name, args.seconds)
            if mode == 16:
                # Exercise the visibility observer without hiding the tab.
                page.evaluate("""()=>{
                    document.querySelector('#stage').style.marginTop='2100px';
                    window.scrollTo(0,0);
                }""")
                page.wait_for_timeout(400)
                take(name+" hidden", 2, False)
                page.evaluate("()=>document.querySelector('#stage').style.marginTop=''")
                screen.scroll_into_view_if_needed()
                page.wait_for_timeout(300)
                take(name+" restored", 1)
        assert not errors, errors
        args.out.mkdir(exist_ok=True, parents=True)
        results = {"chrome": browser.version, "rows": rows}
        (args.out / "dwell.json").write_text(json.dumps(results, indent=1))
        browser.close()
        server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--source", type=Path, default=Path("dist"))
    parser.add_argument("--seconds", type=float, default=3.1)
    options = parser.parse_args()
    if options.seconds <= 0:
        parser.error("Use a positive number of seconds")
    measure(options)
