"""Check exact mirror landmarks, real LOOP1 JPEGs, and rigid touch movement."""
import base64
from loop_motion import verify


def check_exposed_paint(page):
    """The lit sampler must keep hit addresses even in transparent mirror cells."""
    counts = page.evaluate("""async()=>{
      const {nearestIndex}=await import('./illumination.js');
      const {makeOpticalProjection}=await import('./optical-projection.js');
      for(let i=-4096;i<=4096;i++){
        const half=i+.5,step=Number.EPSILON*Math.abs(half);
        for(const v of [half-step,half,half+step])
          if(nearestIndex(v)!==Math.round(v))throw Error('Phase index '+v);
      }
      const src=new Uint8ClampedArray(240*240*4),out=src.slice(),picks=new Uint16Array(240*240);
      const polar=[];
      for(let y=0;y<240;y++)for(let x=0;x<240;x++){
        const u=x-119.5,v=y-119.5,r=Math.hypot(u,v),pixel=(y*240+x)*4;
        if(r<120)polar.push({x,y,u,v,r,a:Math.atan2(v,u),pixel});
        src.set([x,y,162,((x>>3)^(y>>4))&1?194:0],pixel);
      }
      const draw=makeOpticalProjection(polar,polar.filter(p=>p.x>=120&&p.y>=120),picks,out);
      const alpha=new Uint8ClampedArray(1);
      let addresses=0,unpainted=0;
      for(let grid=1;grid<=6;grid++){
        picks.fill(0);
        draw(src,7,4,8,{grid},false);
        const visible=out.slice();
        draw(src,7,4,8,{grid},true);
        // Fold in screen space instead of repeating the sampled cell.
        function coordinate(i){
          const side=240/grid,t=i%(2*side);
          return (Math.min(t,2*side-1-t)+.5)*grid-.5;
        }
        for(let y=0;y<240;y++)for(let x=0;x<240;x++){
          const i=y*240+x,u=coordinate(x),v=coordinate(y),a=Math.floor(u),b=Math.floor(v);
          const inside=(x-119.5)**2+(y-119.5)**2<14400 && a<239 && b<239;
          const at=inside?b*240+a:0,fx=u-a,fy=v-b;
          const sample=offset=>src[(at+offset)*4+3];
          alpha[0]=inside?(1-fy)*((1-fx)*sample(0)+fx*sample(1))+
            fy*((1-fx)*sample(240)+fx*sample(241)):0;
          if(picks[i]!==at||visible[i*4+3]!==alpha[0]||out[i*4+3]!==alpha[0])
            throw Error('Mirror address or coverage '+[grid,x,y,at,picks[i]]);
          if(inside&&!alpha[0])unpainted++;
          addresses++;
        }
      }
      for(const grid of [-2,0,3.125,7]){
        draw(src,7,4,8,{grid},false);
        if(out.some(v=>v))throw Error('Unsupported grid '+grid);
      }
      // Change the ring size on the same surface to catch stale masks
      // and the loss of thin bands near the rim or centre.
      for(const centre of [2,72,116,35,2]){
        src.fill(0);
        for(const {r,pixel} of polar)if(Math.abs(r-centre)<2)src[pixel+3]=255;
        draw(src,0,2,16,{optics:{spin:-.8,tilt:1,breathe:1}},true,null,.7);
        const outer=centre+2;
        let lit=0;
        for(const {r,pixel} of polar){
          if(!out[pixel+3])continue;
          if(Math.abs(r-centre)>4+outer*.28)throw Error('Stale annulus '+[centre,r]);
          lit++;
        }
        if(lit<centre*2)throw Error('Lost ring '+[centre,lit]);
      }
      return [addresses,unpainted];
    }""")
    assert counts[0] == 345600 and counts[1] > 80000, counts
    print('PASS six lit mirror grids, sparse rings, phase ties and transparent picks', counts, flush=True)


def check_flat_mirrors(page):
    check_exposed_paint(page)
    # Raw colour and mixed material response checksums recorded from c468085.
    # Protect both original looks before checking the separate replay gesture.
    expected = [
        [3133061382,306260224], [2152823638,3523426526], [814105388,1308802486],
        [1870709754,129500597], [1823611238,3162274214], [2576973040,3552956327],
        [602655893,568648101], [2338955390,833642939], [73597888,654604560],
        [2813588019,122795182], [1008029189,4129540250], [3394519201,1050590029],
    ]
    with page.expect_download() as download:
        actual = page.evaluate("""async()=>{
          const {createMaterialEffects}=await import('./material-effects.js');
          const {captureFrame}=await import('./loops.js');
          const {compileMotion}=await import('./loop-motion.js');
          const {downloadPendant}=await import('./loop-usb.js');
          const {makeResponseRecorder}=await import('./material-touch.js');
          const {crc32}=await import('./loop-files.js');
          const {foldCounts}=await import('./touch-controls.js');
          const c=document.createElement('canvas');c.width=c.height=240;
          const src=c.getContext('2d',{willReadFrequently:true}),fx=createMaterialEffects();
          const record=makeResponseRecorder(),ids=new Uint8Array(240*240);
          const exposure=src.createImageData(240,240);
          for(let y=0,i=0;y<240;y++)for(let x=0;x<240;x++,i++){
            ids[i]=x<172?4:6;
            if((x-126)**2+(y-108)**2<102**2){
              const stripe=y>118&&y<124;
              exposure.data.set(stripe?[251,237,210,255]:[x,24+y*.8,x<154?194:40,255],i*4);
            }
          }
          src.putImageData(exposure,0,0);
          const timeline=[],signatures=[];
          window.originalMirrors=[];
          for(const mode of [0,13])for(const fold of foldCounts){
            const t=1.7,gesture={focusX:156,focusY:92,x:126,y:120,dx:4,dy:-2};
            const out=fx(c,mode,t,fold,gesture);
            const pixels=out.getContext('2d').getImageData(0,0,240,240).data;
            window.originalMirrors.push(pixels);
            const a=await captureFrame(out);
            const map=record({ids,rgba:exposure.data},
              (ctx,layer)=>ctx.drawImage(fx(layer,mode,t,fold,gesture,true),0,0),true);
            signatures.push([crc32(pixels),crc32(map)]);
            timeline.push({a,t:0,motion:compileMotion({mode,fold},map)});
          }
          await downloadPendant({timeline,blend:0},{name:'Mirror pairs'},()=>true);
          return signatures;
        }""")
    assert actual==expected, actual
    data = download.value.path().read_bytes()
    assert download.value.suggested_filename == 'Mirror pairs.pendant.bin'
    trailers = verify(data)
    assert len(trailers) == 12 and all(len(t) == 4818 for t in trailers)
    page.evaluate("""async text=>{
      const {parsePendant}=await import('./loop-motion.js');
      const {createPlaybackTouch}=await import('./playback-touch.js');
      const {images}=parsePendant(Uint8Array.from(atob(text),s=>s.charCodeAt(0)));
      function surface(){
        const c=document.createElement('canvas');c.width=c.height=240;
        return c.getContext('2d',{willReadFrequently:true});
      }
      const src=surface(),out=surface(),tool=createPlaybackTouch(out);
      const read=ctx=>ctx.getImageData(0,0,240,240).data;
      for(const [j,jpeg] of images.entries()){
        const bitmap=await createImageBitmap(new Blob([jpeg],{type:'image/jpeg'}));
        src.drawImage(bitmap,0,0);bitmap.close();
        const d=read(src),ref=window.originalMirrors[j];
        let error=0;
        for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)
          error+=Math.abs(d[i+k]-ref[i+k]*ref[i+3]/255);
        // The original WebP → JPEG conversion has mean RGB error
        // 4.36–8.12 here. The lossless source CRCs are checked above.
        if(error/(3*240*240)>9)throw Error('Exported art changed '+[j,error/(3*240*240)]);
      }
      delete window.originalMirrors;
      // Tightening a 45-degree half-wedge to 11.25 degrees still shows
      // a narrow mark that was 32 degrees off axis before the change.
      src.fillStyle='black';src.fillRect(0,0,240,240);
      src.fillStyle='white';src.fillRect(184,159,8,8);
      tool.reset('kaleidoscope');tool.draw(src,100,16,16,true,null,null,null,{fold:4});
      if(!read(out).some((v,i)=>i%4===0&&v>200))throw Error('Tighter folds lost paint');
      // Every pixel names its source coordinate. Read the translation once
      // from the first pane and verify all copies, including tile overshoot.
      const image=src.createImageData(240,240);
      for(let j=0;j<240*240;j++)image.data.set([j%240,Math.floor(j/240),237,255],4*j);
      src.putImageData(image,0,0);
      const {foldCounts}=await import('./touch-controls.js');
      // Check the entire disc. Each alternating half-wedge is one rotation,
      // keeping radius and the exact centre. Test reversal after saturation.
      for(const mode of ['kaleidoscope','crystal'])for(const fold of foldCounts){
        const draw=t=>tool.draw(src,t,32,fold,false,null,null,[.63,.57,.21],{fold});
        const pose=(amount)=>{
          const turn=amount*(mode==='crystal'?.78:1)*Math.PI/fold,data=read(out);
          for(let y=0;y<240;y++)for(let x=0;x<240;x++){
            const u=x-119.5,v=y-119.5,r=Math.hypot(u,v),i=4*(y*240+x);
            if(r>=120)continue;
            const alpha=Math.atan2(v,u),q=Math.atan2(Math.abs(v),Math.abs(u));
            const side=(Math.ceil(q*fold/Math.PI)%2?1:-1)*Math.sign(u*v);
            const angle=alpha-side*turn;
            const a=data[i],b=data[i+1];
            const error=Math.hypot(a-119.5-r*Math.cos(angle),b-119.5-r*Math.sin(angle));
            if(data[i+2]!==237||error>(r>119.29?1.59:.708)||Math.hypot(a-119.5,b-119.5)>=120)
              throw Error('Nonrigid fold '+[mode,fold,amount,x,y,a,b,error]);
            if(r<1&&(a!==x||b!==y))throw Error('Moving centre');
          }
        };
        const settle=t=>{for(let i=1;i<=4;i++)draw(t+i*100);};
        tool.reset(mode);tool.start({x:220,y:120},0);draw(64);
        pose(0);
        tool.move({x:220.45,y:120.3},68);settle(70);pose(0);
        tool.move({x:135,y:120},480);draw(580);pose(.94);draw(860);pose(.94);
        tool.move({x:223,y:120},890);settle(890);pose(-.06);
        tool.end(1300);draw(3100);
        if(read(out).some((v,i)=>v!==image.data[i]))throw Error('Residual fold');
        tool.reset(mode);tool.start({x:220,y:120},0);tool.move({x:120,y:220},20);
        tool.move({x:20,y:120},40);tool.move({x:120,y:220},60);
        settle(60);pose(.94-100/155);
        tool.reset(mode);tool.start({x:120,y:120},0);tool.end(16);draw(64);
        pose(.16*(1-Math.exp(-64/44)));
        draw(100);pose(.16*(1-Math.exp(-64/44))*Math.exp(-36/180));
        // The incoming and circular parts of this entire swipe almost cancel.
        // If it fits between paints, a short fold must still show its sign.
        tool.reset(mode);tool.start({x:143,y:126},0);tool.move({x:113,y:104},9);
        tool.end(11);draw(80);pose(-.16*(1-Math.exp(-64/44)));
        draw(200);pose(-.16*(1-Math.exp(-64/44))*Math.exp(-120/180));
        tool.reset(mode);tool.start({x:143,y:126},0);draw(1);
        tool.move({x:113,y:104},9);tool.end(11);draw(80);
        const tiny=(Math.hypot(23,6)-Math.hypot(7,16))/88-326/(24*155);
        pose(tiny*(1-Math.exp(-79/44)));
      }
      {
        const mode='tiles';
        for(const grid of [1,2,3,4,5,6]){
          const side=240/grid,middle=side/2;
          const draw=t=>tool.draw(src,t,32,10,false,null,null,[.63,.57,.21],{fold:10,grid});
          tool.reset(mode);tool.start({x:156,y:96},0);
          draw(16);
          if(read(out).some((v,i)=>v!==image.data[i]))throw Error('Tile moved before drag');
          tool.move({x:197,y:156},21);draw(121);
          const data=read(out),at=(middle*240+middle)*4;
          const dx=middle-data[at],dy=middle-data[at+1];
          if(!(dx||dy)||Math.max(Math.abs(dx),Math.abs(dy))>16)throw Error('Invalid pan');
          function expected(i,shift){
            if(grid===1)return i-shift;
            const n=Math.floor(i/side),start=side*n;
            const a=i-start+.5+(n%2?shift:-shift);
            return start+Math.floor(side-Math.abs(Math.abs(a)-side));
          }
          for(let y=0;y<240;y++)for(let x=0;x<240;x++){
            const u=expected(x,dx),v=expected(y,dy),k=4*(240*y+x);
            const outside=u<0||v<0||u>=240||v>=240;
            if(outside?(data[k]||data[k+1]||data[k+2]):
                         data[k]!==u||data[k+1]!==v||data[k+2]!==237)
              throw Error('Nonrigid playback '+[mode,grid,x,y,dx,dy]);
          }
          draw(650);
          if(read(out).some((v,i)=>v!==data[i]))throw Error('Held tile drift');
          tool.end(654);draw(655);draw(2300);
          if(read(out).some((v,i)=>v!==image.data[i]))throw Error('Residual pan');
        }
      }
    }""", base64.b64encode(data).decode())
    print('PASS original mirror art, mixed maps, 12 JPEGs, anchored folding, reversal and tile grids',flush=True)


def check_mirror_freeze(source):
    """Use a real Studio capture and the corresponding worker replay."""
    page=source.context.browser.new_page()
    page.goto(source.url)
    # The classic command renderer replays this same authored mirror pose.
    page.locator('#light[aria-pressed="true"]').click()
    page.get_by_role("button", name="Kaleidoscope", exact=True).click()
    page.get_by_role("button", name="Glitter", exact=True).click()
    page.locator("#play").click()
    def centre(canvas):
        box=canvas.bounding_box()
        return box['x']+box['width']/2,box['y']+box['height']/2
    x,y=centre(page.locator('#screen'))
    page.mouse.move(x+71,y)
    page.mouse.down()
    page.mouse.move(x+10,y+36,steps=15)
    page.wait_for_timeout(350)
    page.mouse.up()
    page.locator('#stop').click()
    page.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
    page.wait_for_timeout(270)
    def freeze(canvas,cursor):
        x,y=centre(canvas)
        page.mouse.move(x+82,y)
        page.mouse.down()
        snapshot=lambda:canvas.evaluate("c=>["+cursor+",c.toDataURL()]")
        before=snapshot()
        page.wait_for_timeout(340)
        assert snapshot()==before, "Stationary touch changed the recording"
        page.mouse.move(x+27,y,steps=4)
        page.wait_for_timeout(200)
        dragged=snapshot()
        assert dragged[0]==before[0] and dragged[1]!=before[1], "Lost the held source"
        page.wait_for_timeout(360)
        assert snapshot()==dragged, "Drift after movement"
        page.mouse.up()
        page.wait_for_timeout(180)
        assert snapshot()[0]!=before[0], "Loop did not resume"
    freeze(page.locator('#screen'),"document.querySelector('#playhead').style.left")
    page.locator('#export').click()
    with page.expect_download() as pending:
        page.locator('#downloadProceduralLoop').click()
    data=pending.value.path().read_bytes()
    page.goto(source.url.split('#')[0].rsplit('/',1)[0]+'/firmware-sim.html')
    def load():
        page.locator('#loopFile').set_input_files({'name':'fold.bin','mimeType':'application/octet-stream','buffer':data})
        page.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
    load()
    page.locator('#play').click()
    page.wait_for_timeout(230)
    canvas=page.locator('#display')
    freeze(canvas,"c.dataset.frame")
    page.locator('#play').click()
    slider=page.locator('#position')
    slider.press('End')
    page.wait_for_function("document.querySelector('#display').dataset.frame===document.querySelector('#position').max")
    canvas.focus()
    page.keyboard.down('Space')
    page.wait_for_timeout(180)
    assert canvas.get_attribute('data-frame')==slider.get_attribute('max')
    slider.press('Home')
    page.keyboard.up('Space')
    page.wait_for_function("document.querySelector('#display').dataset.frame==='0'")
    load()
    assert page.locator('#play').inner_text()=='Play'
    page.close()
    print('PASS mirror source freeze, drag, resume, pause, scrub and reset',flush=True)
