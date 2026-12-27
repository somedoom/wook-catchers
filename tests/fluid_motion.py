"""Regression for Lava, shared fluid tilt and material hit coordinates."""
from pathlib import Path


def check_fluid_motion(page):
    # Deliberately different material weights meet on the centre line.
    result=page.evaluate("""async()=>{
      const {createPlaybackTouch}=await import('./playback-touch.js');
      const {tiltVector}=await import('./tilt.js');
      const make=()=>Object.assign(document.createElement('canvas'),{width:240,height:240})
        .getContext('2d',{willReadFrequently:true});
      const src=make(),out=make(),tool=createPlaybackTouch(out),texture=src.createImageData(240,240);
      const profile=new Uint8Array(4800);
      for(let i=0;i<1600;i++)profile.set(i%40<20?[94,188,50]:[201,136,197],i*3);
      for(let i=0;i<57600;i++)texture.data.set([i%240,i/240|0,156,255],i*4);
      src.putImageData(texture,0,0);
      let now=0;
      const frame=(x=0,y=0)=>tool.draw(src,now+=32,32,8,false,null,null,profile,{fold:8,grid:3},{x,y});
      const offset=(x=120,y=120)=>{const p=tool.sourcePoint({x,y});return [x-p.x,y-p.y]};
      function hit(){
        const data=out.getImageData(0,0,240,240).data;
        for(let y=65;y<180;y+=5)for(let x=62;x<180;x+=5){
          const p=tool.sourcePoint({x,y}),at=4*(y*240+x);
          if(Math.max(Math.abs(p.x-data[at]),Math.abs(p.y-data[at+1]))>1.6)
            throw Error('Inaccurate film pick '+[x,y,p.x,p.y,data[at],data[at+1]]);
        }
      }
      if(tiltVector(0,40,0).x<=0||tiltVector(40,0,0).y<=0||
         tiltVector(40,0,90).x<=0||tiltVector(0,40,90).y>=0)throw Error('Reversed gravity');
      for(const mode of ['lava','free','vortex']){
        tool.reset(mode);frame(1,0);
        if(offset()[0]<8)throw Error('Slow tilt onset');
        for(let i=0;i<18;i++)frame(1,0);
        for(const x of [44,181])if(offset(x)[0]<15)throw Error('Tilt missed a material');
        for(let i=0;i<12;i++)frame(-.5,.8);
        if(offset()[0]>-12||offset()[1]<23)throw Error('Wrong tilt direction');
        hit();
        for(let i=0;i<45;i++)frame();
        if(offset().some(Boolean))throw Error('Gravity persisted at rest');
      }
      tool.reset('lava');tool.start({x:92,y:106},now);
      let peak=0,step=0,prev=offset();
      for(let i=0;i<35;i++){
        if(i===12||i===19)tool.move({x:210,y:178},now);
        if(i===16||i===28)tool.move({x:31,y:89},now);
        frame();
        const d=offset();
        step=Math.max(step,Math.hypot(d[0]-prev[0],d[1]-prev[1]));prev=d;
        for(let x=40;x<196;x+=3)for(let y=40;y<196;y+=3)peak=Math.max(peak,Math.hypot(...offset(x,y)));
        hit();
      }
      if(peak<10||peak>33||step>12)throw Error('Lava discontinuity '+[peak,step]);
      tool.end(now);for(let i=0;i<60;i++)frame();
      if(out.getImageData(0,0,240,240).data.some((v,i)=>v!==texture.data[i]))
        throw Error('Did not return to original source');
      for(const mode of ['kaleidoscope','tiles','crystal']){
        tool.reset(mode);frame(1,0);
        if(offset().some(Boolean))throw Error('Tilt disturbed mirror');
        tool.start({x:183,y:107},now);tool.move({x:130,y:158},now+6);frame();hit();
      }
      return {peak,step};
    }""")
    # Use the portable module with a real timed WOOK display stream.
    fixture=page.evaluate((Path(__file__).parent/'procedural/material-fixture.js').read_text(),
                          {'effect':6,'checkpoint':True,'timed':True,'mixed':True,'extended':True,'glitter':True})
    page.evaluate("""async ({file})=>{
      const {instance}=await WebAssembly.instantiate(await (await fetch('firmware-sim.wasm')).arrayBuffer(),{});
      const api=instance.exports;api._initialize();
      const bytes=Uint8Array.from(atob(file),c=>c.charCodeAt(0));
      new Uint8Array(api.memory.buffer,api.wook_input(),bytes.length).set(bytes);
      if(api.wook_open(bytes.length))throw Error('Invalid fluid test stream');
      const render=t=>{
        if(!api.wook_render(0,t,32)||!api.wook_fluid())throw Error('Missing fluid mode');
        return new Uint8Array(api.memory.buffer,api.wook_pixels(),240*240*4).slice();
      };
      const base=render(0);api.wook_tilt(1,0,1);
      const changed=render(32);
      if(!base.some((v,i)=>v!==changed[i]))throw Error('Firmware ignored tilt');
      api.wook_tilt(0,0,40);
      for(let i=2;i<=48;i++)render(i*32);
      if(render(1600).some((v,i)=>v!==base[i]))throw Error('Firmware failed to settle');
    }""", {'file':fixture['file']})
    print(f"PASS mixed fluid tilt, Lava reversal, inverse film hits and WASM settle, max displacement {result['peak']:.2f}px, largest step {result['step']:.2f}px", flush=True)
