"""Run against Studio served from dist on port 8774 with Playwright and Chrome."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome',args=['--disk-cache-size=1048576','--disable-background-networking','--disable-gpu-shader-disk-cache']);p=b.new_page(viewport={'width':1440,'height':980});p.set_default_timeout(6000);errs=[];p.on('pageerror',lambda e: (errs.append(str(e)),print(e,flush=True)));p.goto(os.environ.get('STUDIO_URL','http://127.0.0.1:8774/'))
 p.locator('#play').click();s=p.locator('#screen');s.scroll_into_view_if_needed();box=s.bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']/2
 for m in [1,2,4]:
  p.locator('.material').nth(m).click();p.mouse.move(x-32,y-8);p.mouse.down();p.mouse.move(x+25,y+18,steps=6);p.mouse.up()
 for bank in p.locator('.bank').all():
  bank.click()
  for button in p.locator('#modes button').all():
   button.click();p.mouse.click(x+20,y);p.wait_for_timeout(145)
 p.locator('#stop').click();p.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
 assert p.locator('#touchMode').count()==0
 modes=p.evaluate("""async()=> (await import('./touch-controls.js')).liveModes.map(m=>m.playback)""")
 assert len(set(modes))==21
 p.mouse.click(x+23,y)
 # A press starting on a mirror intentionally freezes that exposure.
 # Start elsewhere to test all twelve handoffs on one sustained gesture.
 p.wait_for_function("!['Kaleidoscope','Crystal cave','Mirror tiles'].includes(document.querySelector('#touchHint').textContent)")
 p.mouse.move(x+20,y+8)
 p.mouse.down()
 p.wait_for_timeout(355)
 p.mouse.move(x-35,y+8,steps=5)
 seen=p.evaluate("""async()=>{
  const names=new Set();
  const end=performance.now()+45000;
  while(performance.now()<end && names.size<12){
   const mode=document.querySelector('#touchHint').textContent;
   const hint=document.querySelector('#gesture');
   if(mode!=='Kaleidoscope' && (hint.hidden || hint.textContent!==mode))
    throw Error('Stale touchback label for '+mode);
   names.add(mode);
   await new Promise(requestAnimationFrame);
  }
  return [...names];
 }""")
 p.mouse.up()
 print('Modes during sustained touch',seen,flush=True)
 assert len(seen)==12,seen
 assert not errs,errs
 print(p.evaluate("""async modes=>{
 const {createPlaybackTouch}=await import('./playback-touch.js'),{response}=await import('./material-touch.js');
 const mk=()=>{const c=document.createElement('canvas');c.width=c.height=240;return c.getContext('2d',{willReadFrequently:true})};
 const src=mk(),out=mk(),tool=createPlaybackTouch(out),report={};
 function fill(blank){src.fillStyle='black';src.fillRect(0,0,240,240);if(!blank){src.fillStyle='#d8bf69';for(let x=64;x<180;x+=9)for(let y=75;y<168;y+=8)src.fillRect(x,y,4,4)}}
 const pixels=c=>c.getImageData(0,0,240,240).data;
 for(const mode of modes){
 const stats=[];
 for(const action of ['tap','hold','drag','flick','black']){
 fill(action==='black');const orig=pixels(src);
 const diff=()=>{let d=pixels(out),n=0;for(let i=0;i<d.length;i+=4)if((orig[i]>15)!==(d[i]>15))n++;return n};
 tool.reset(mode);tool.start({x:143,y:126},0);
 const draw=t=>tool.draw(src,t,40,8,false,null,null,response(2));
 if(action==='tap'||action==='black')tool.end(45);
 if(action==='drag')tool.move({x:111,y:98},70);
 // A complete swipe can fall between two paints on a busy device.
 if(action==='flick'){
  tool.move({x:104,y:96},9);
  tool.end(11);
 }
 for(let t=80;t<=200;t+=40)draw(t);
 if(action==='hold'||action==='drag'){for(let t=240;t<=720;t+=40)draw(t);tool.end(730)}
 const n=diff();stats.push(n);
 const still=action==='hold'&&['tiles','crystal','kaleidoscope'].includes(mode);
 if(still&&pixels(out).some((v,i)=>v!==orig[i]))throw Error('Mirror drift '+mode);
 if((action==='black'||still)?n!==0:n===0)throw Error(mode+' '+action+' '+n);
 for(let t=760;t<=3000;t+=40)draw(t);
 if(diff())throw Error(mode+' did not settle '+diff());
 }
 report[mode]=stats;
 }
 // A buoyant material must move in matching directions in reflected cells.
 for(const grid of [2,3,4,5,6]){
  const side=240/grid,seam=side*Math.floor(grid/2);
  src.fillStyle='black';src.fillRect(0,0,240,240);src.fillStyle='#cd7';
  for(let x=0;x<240;x+=8)for(let y=0;y<240;y+=8)src.fillRect(x+2,y+2,4,4);
  // Eight pixels is both the repeat period and a full two-tile pan.
  // Preserve the grid and add a symmetric non-repeating landmark.
  src.fillStyle='#fff';src.fillRect(seam-2,0,4,240);
  const original=pixels(src);
  const finger={x:seam-side*.3,y:seam-side*.3};
  for(const gesture of ['tap','hold','swipe']){
   tool.reset('tiles');tool.start(finger,0);
   if(gesture==='tap')tool.end(12);
   if(gesture==='swipe')tool.move({x:seam+side*.23,y:finger.y},14);
   for(let t=16;t<=(gesture==='hold'?640:128);t+=16)
    tool.draw(src,t,16,10,false,null,null,response(2),{grid});
   const d=pixels(out);
   let error=0,changed=0;
   for(let y=seam-side*.5;y<seam;y++)for(let x=seam-side*.5;x<seam;x++){
    const i=4*(240*y+x);
    error+=Math.abs(d[i]-d[4*(240*y+2*seam-x-1)]);
    error+=Math.abs(d[i]-d[4*(240*(2*seam-y-1)+x)]);
    changed+=Math.abs(d[i]-original[i]);
   }
   if(error>changed*.02 || (gesture==='hold'?changed!==0:changed<100))throw Error([grid,gesture,error,changed].join(' '));
  }
 }
 // Same recorded texture and touch, changing only the captured material.
 fill(false);
 const {makeResponseRecorder}=await import('./material-touch.js');
 const capture=makeResponseRecorder(),ids=new Uint8Array(240*240),rgba=pixels(src);
 // Test the recorded map independently of replay smoothing. Each six-pixel
 // column is solid, then every other column is erased in the next frame.
 for(let i=0;i<ids.length;i++)ids[i]=Math.floor(i%240/6)%21;
 const probe=rgba.slice();
 for(const erase of [false,true]){
  if(erase)for(let i=0;i<ids.length;i++)if(ids[i]%2)probe[i*4+3]=0;
  const map=capture({ids,rgba:probe},(ctx,layer)=>ctx.drawImage(layer,0,0));
  for(let j=0;j<1600;j++){
   const id=j%40%21,[a,b,c]=erase&&id%2?[0,0,0]:response(id);
   const sample=new Uint8ClampedArray([a*150,120+b*120,c*240]);
   if(sample.some((v,k)=>map[j*3+k]!==v))throw Error('Captured response '+id);
  }
 }
 for(let i=0;i<ids.length;i++)ids[i]=i%240<120?1:2;
 const mixed=capture({ids,rgba},(ctx,layer)=>ctx.drawImage(layer,0,0));
 const signature=profile=>{
  tool.reset('ripple');tool.start({x:120,y:120},0);
  for(let t=40;t<=400;t+=40)tool.draw(src,t,40,8,false,null,null,profile);
  const d=pixels(out);let left=0,right=0;
  for(let i=0;i<d.length;i+=4){
   if((i/4)%240<114)left+=Math.abs(d[i]-rgba[i]);
   if((i/4)%240>126)right+=Math.abs(d[i]-rgba[i]);
  }
  return [left,right];
 };
 const samples=Array.from({length:21},(_,id)=>signature(response(id)));
 const count=new Set(samples.map(String)).size;
 if(count!==21)throw Error('Indistinguishable material responses '+count);
 const pair=signature(mixed);
 if(pair[0]!==samples[1][0]||pair[1]!==samples[2][1]){
  // The mixed map quantizes each physical property to a byte.
  if(Math.abs(pair[0]-samples[1][0])>samples[1][0]*.06||Math.abs(pair[1]-samples[2][1])>samples[2][1]*.06)
   throw Error('Mixed material mismatch '+JSON.stringify({pair,samples}));
 }
 report.profiles=count;report.mixed=pair;
 return report}""",modes),flush=True)
