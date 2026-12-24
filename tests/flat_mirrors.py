"""Check exact mirror landmarks, real LOOP1 JPEGs, and rigid touch movement."""
import base64
from loop_motion import verify


def check_flat_mirrors(page):
    # Use a stripe offset from the centre. A radial trace alone would miss
    # nonlinear changes in radius that turn a rectangular stroke into a fan.
    with page.expect_download() as download:
        page.evaluate("""async()=>{
          const {createMaterialEffects}=await import('./material-effects.js');
          const {captureFrame}=await import('./loops.js');
          const {compileMotion}=await import('./loop-motion.js');
          const {downloadPendant}=await import('./loop-usb.js');
          const {makeResponseRecorder}=await import('./material-touch.js');
          const {foldCounts}=await import('./touch-controls.js');
          const c=document.createElement('canvas');c.width=c.height=240;
          const src=c.getContext('2d',{willReadFrequently:true}),fx=createMaterialEffects();
          const record=makeResponseRecorder(),ids=new Uint8Array(240*240);
          for(let i=0;i<ids.length;i++)ids[i]=i%240<188?4:6;
          const timeline=[];
          for(const mode of [0,13])for(const fold of foldCounts){
            const t=1.7,period=2*Math.PI/fold;
            const gesture={focusX:156,focusY:92,x:126,y:120,dx:4,dy:-2};
            const angle=mode===0?.27*t:-period*(.08*Math.sin(t*.31)+.3*.27-28/120*.13);
            src.clearRect(0,0,240,240);
            src.save();src.translate(120,120);src.rotate(angle);
            src.fillStyle='white';src.fillRect(42,4,64,4);src.restore();
            const out=fx(c,mode,t,fold,gesture);
            const pixels=out.getContext('2d').getImageData(0,0,240,240).data;
            const a=await captureFrame(out);
            const map=record({ids,rgba:src.getImageData(0,0,240,240).data},
              (ctx,layer)=>ctx.drawImage(fx(layer,mode,t,fold,gesture,true),0,0),true);
            for(let x=165;x<=222;x++){
              const d=x-119.5;
              const hit=fx.pick({x,y:125},(px,py)=>[px,py]);
              const u=119.5+d*Math.cos(angle)-5.5*Math.sin(angle);
              const v=119.5+d*Math.sin(angle)+5.5*Math.cos(angle);
              if(!hit||Math.hypot(hit[0]-u,hit[1]-v)>.708)
                throw Error('Mirror picked wrong material '+[mode,fold,x,hit]);
              for(const y of [113,114,125,126]){
                const i=(y*240+x)*4;
                if(pixels[i+3]<220||!map[3*(Math.floor(y/6)*40+Math.floor(x/6))])
                  throw Error('Stripe or map missing '+[mode,fold,x,y]);
              }
            }
            timeline.push({a,t:0,motion:compileMotion({mode,fold},map)});
          }
          await downloadPendant({timeline,blend:0},{name:'Straight glass'},()=>true);
        }""")
    data = download.value.path().read_bytes()
    assert download.value.suggested_filename == 'Straight glass.pendant.bin'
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
      for(const jpeg of images){
        const bitmap=await createImageBitmap(new Blob([jpeg],{type:'image/jpeg'}));
        src.drawImage(bitmap,0,0);bitmap.close();
        const d=read(src);
        for(let x=165;x<=222;x++)for(const y of [113,114,125,126]){
          if(d[(y*240+x)*4]<75||d[((y<120?118:121)*240+x)*4]>40)
            throw Error('Bent exported edge '+[x,y]);
        }
      }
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
      for(const mode of ['tiles','kaleidoscope','crystal']){
        for(const grid of mode==='tiles'?[1,2,3,4,5,6]:[1]){
          const side=240/grid,middle=side/2;
          const draw=t=>tool.draw(src,t,32,10,false,null,null,[.63,.57,.21],{fold:10,grid});
          tool.reset(mode);tool.start({x:156,y:96},0);
          draw(16);tool.move({x:197,y:156},21);draw(80);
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
          tool.end(154);draw(155);draw(1800);
          if(read(out).some((v,i)=>v!==image.data[i]))throw Error('Residual pan');
        }
      }
    }""", base64.b64encode(data).decode())
    print('PASS flat mirror picks, mixed maps, 12 straight-edge JPEGs and integer touch across all grids',flush=True)
