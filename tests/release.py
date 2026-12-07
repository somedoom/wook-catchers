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


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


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
        assert q("#materialCount").inner_text() == "12"
        shelf = q(".material").all_inner_texts()
        q("#matNext").click()
        shelf += q(".material").all_inner_texts()
        assert shelf == ["Slime bucket","Honey spoon","Soap bubbles","Liquid chrome","Glitter",
                         "Ink drop","Lava","Ferrofluid","Moss gel","Plasma","Sea foam","Moon jellies"], shelf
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
        for mode in range(21):
            q("#reset").click()
            if mode < 20:
                q(".bank").nth(mode//5).click()
                q("#modes button").nth(mode%5).click()
            assert screen.evaluate("""c=>!c.getContext('2d').getImageData(0,0,240,240)
                .data.some((v,i)=>i%4!==3 && v>0)"""), mode
        q("#play").click()
        q(".material").nth(2).click()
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
        check_mirrors(page)
        assert q("#audioModes button").count() == 6
        for button in q("#audioModes button").all():
            button.click()
        q("#audioPlay").click()
        page.wait_for_function("document.querySelector('#audioTrack').currentTime > 0")
        q("#audioBack").click()
        page.set_viewport_size({"width":390,"height":850})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.goto(url+"touchback.html")
        assert q("#playbackModes article").count() == 21
        assert q("#playbackModes dd").count() == 63
        assert not errors, errors
        browser.close()
        print("PASS shelf, saved palettes, black starts, bubble pop export, audio, mobile and guide", flush=True)


if __name__ == "__main__":
    handler = partial(QuietHandler, directory=str(root/"dist"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        smoke(url)
        subprocess.run([sys.executable, "-B", str(root/"tests/playback_materials.py")],
                       env={**os.environ, "STUDIO_URL":url}, check=True)
        server.shutdown()
