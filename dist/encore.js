import {microphone} from './lights-mic.js';
import {encore} from './encore-scenes.js';
import {exampleTouch} from './encore-gestures.js';

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const stage=params.get('stage')==='1';
const offline=document.getElementById('offline');
const candidate=location.hash.slice(1)||params.get('scene');
const piece=encore.find(item=>item.key===candidate)||encore[0];
const flight=piece.key==='nightshift';
const canvas=$('face'),ctx=canvas.getContext('2d',{alpha:false});
const pause=$('pause'),tilt=$('tilt'),lcd=$('lcd'),focus=$('focus');
document.title=piece.title+' · Wook Studio';
document.body.style.setProperty('--accent',piece.accent);
document.body.style.setProperty('--shade',piece.shade);
if(stage)document.body.classList.add('stage','full');
document.querySelector('h1').textContent=piece.title;
$('index').textContent='Scene 0'+(encore.indexOf(piece)+1)+' / 03';
$('hint').textContent=piece.hint;
$('advice').textContent=piece.tip;
canvas.ariaLabel=piece.title+'. Drag, or use arrow keys and Space.';
if(offline){
 $('home').removeAttribute('href');
 addEventListener('hashchange',()=>location.reload());
}else $('home').href='show.html#'+piece.key;
for(const item of encore){
 const link=document.createElement('a');
 link.href=offline?'#'+item.key:item.link;
 link.textContent=item.title;
 if(item===piece)link.setAttribute('aria-current','page');
 document.querySelector('nav').append(link);
}

let engine,mic;
let running=true,held=null,tap=false,pulse=0,x=120,y=120,zero=null,tx=0,ty=0;
let origin=null,pressed=false,lastX=120,lastY=120;
let frame,tick=0,previous=0,scale=0,grid,device,pending=0,slow=0,quick=0;
const lesson=$('lesson'),finger=$('finger');
let fixed=params.get('size')==='240',demoAt=null,exampleHeld=false;
let circuit=0,nextSide=1;
function demonstrate(on,side=0){
 circuit=on?side:0;
 if(circuit)nextSide=-circuit;
 $('circuit').textContent=circuit?(nextSide<0?'Fly a left circuit':'Fly a right circuit'):'Fly with the dragon';
 if(pressed)engine.advance(Math.floor(tick),0,lastX,lastY,0,tx,ty,pulse);
 pressed=exampleHeld=false;origin=null;tap=false;
 demoAt=on?tick:null;
 lesson.hidden=true;
 $('demo').textContent=on?'Take over':'Show me';
 $('demo').setAttribute('aria-pressed',String(on));
 if(on){release();run(true);}
}
const pixels=[null,240,480,720];
const scaleForSize=()=>innerWidth<630||Math.min(canvas.clientWidth,canvas.clientHeight)*devicePixelRatio<485?2:3;
const keys=new Set();
function input(dt){
 if(demoAt!==null){
  const t=(tick-demoAt)*.001;
  if(t>=(circuit?18:15))demonstrate(false);
  else{
   const contact=exampleTouch(piece.key,t,engine,circuit);
   if(!stage){
    lesson.hidden=!contact;
    if(contact)finger.style.transform=`translate(${contact[0]*100/240}%,${contact[1]*100/240}%)`;
   }
   exampleHeld=!!contact;
   if(contact)[x,y]=contact;
  }
 }
 if(held==='keys'){
  const d=Number(keys.has('right'))-Number(keys.has('left'));
  const h=Number(keys.has('down'))-Number(keys.has('up'));
  x=Math.min(239,Math.max(0,flight?120+98*d:x+dt*120*d));
  y=Math.min(239,Math.max(0,flight?120+86*h:y+dt*120*h));
 }
 // A whole swipe can land between paints. Grab at the point of contact,
 // then apply motion to the final position, using the frame time only once.
 if(origin&&(origin.x!==x||origin.y!==y)){
  engine.advance(Math.round(tick-dt*1000),0,origin.x,origin.y,1,tx,ty,pulse);
 }
 pressed=held!==null||tap||exampleHeld;
 engine.advance(Math.floor(tick),dt,x,y,+pressed,tx,ty,pulse);
 lastX=x;lastY=y;origin=null;tap=false;
}
function draw(){
 const size=pixels[scale],ptr=engine.render(scale);
 if(!frame||size!==frame.width){
  canvas.width=canvas.height=size;
  frame=scale===1?ctx.createImageData(size,size):new ImageData(new Uint8ClampedArray(engine.memory.buffer,ptr,4*size*size),size,size);
  if(scale===1){
   grid=new Uint16Array(engine.memory.buffer,ptr,size*size);
   device=new Uint32Array(frame.data.buffer);
  }
  canvas.classList.toggle('lcd',scale===1);
  $('resolution').textContent=size+' × '+size+(scale===1?' · RGB565':'');
 }
 if(scale===1){
  for(let i=0;i<57600;i++){
   const v=grid[i],r=v>>11,g=v>>5&63,b=v&31;
   device[i]=0xff000000|((b<<3|b>>2)<<16)|((g<<2|g>>4)<<8)|r<<3|r>>2;
  }
 }
 ctx.putImageData(frame,0,0);
}
function loop(ms){
 pending=0;
 if(document.hidden||!running)return;
 const dt=previous?Math.min(100,Math.max(0,ms-previous)):0;
 tick+=dt;previous=ms;
 const start=performance.now();
 mic.sample(ms);
 input(dt*.001);draw();
 // Resolution changes only between complete renders. World units, time
 // and inputs are independent of this choice.
 const cost=performance.now()-start;
 if(!fixed){
  slow=cost>17?slow+1:Math.max(0,slow-1);
  quick=cost<6?quick+1:0;
  if(slow>=10&&scale>1){scale--;quick=slow=0;}
  else if(quick>=180&&scale<scaleForSize()){scale++;quick=slow=0;}
 }
 pending=requestAnimationFrame(loop);
}
function run(on){
 running=on;pause.textContent=on?'Pause':'Play';
 if(!on){cancel();mic.stop();stopTilt();}
 if(!on||document.hidden){
  cancelAnimationFrame(pending);pending=0;previous=0;
 }else if(!pending){previous=0;pending=requestAnimationFrame(loop);}
}
function point(e){
 const b=canvas.getBoundingClientRect();
 x=Math.max(0,Math.min(239,240*(e.clientX-b.left)/b.width));
 y=Math.max(0,Math.min(239,240*(e.clientY-b.top)/b.height));
}
function release(){
 held=null;keys.clear();
}
function cancel(){
 release();origin=null;tap=false;
}
function takeOver(){
 if(demoAt!==null)demonstrate(false);
 // Finish the last contact before a second grab, even if a display tick
 // has not yet observed the release. A second held key is the same touch.
 if(held===null){
  if(tap)input(0);
  if(pressed)input(0);
 }
 if(stage&&parent!==window)parent.postMessage({type:'wook-input'},location.origin==='null'?'*':location.origin);
}
function connect(){
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||held!==null)return;
  takeOver();
  held=e.pointerId;
  canvas.focus({preventScroll:true});
  canvas.setPointerCapture(held);
  point(e);origin={x,y};tap=true;run(true);
 });
 canvas.addEventListener('pointermove',e=>{if(e.pointerId===held)point(e);});
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(type,e=>{
   if(e.pointerId!==held)return;
   if(type==='pointerup'){
    point(e);
    if(x!==lastX||y!==lastY)tap=true;
    release();
   }else cancel();
  });
 }
 // Latch a key tap for one simulation tick too.
 const key=e=>({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',KeyA:'left',KeyW:'up',KeyD:'right',KeyS:'down',Space:'space'})[e.code];
 addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return;
  const code=key(e);
  if(!code){
   if(stage||e.repeat)return;
   if(e.code==='KeyF')focus.click();
   if(e.code==='KeyR')location.reload();
   if(e.code==='KeyP')pause.click();
   if(e.code==='Escape'&&document.body.classList.contains('full'))focus.click();
   return;
  }
  if(e.code==='Space'&&e.target.closest?.('button,a'))return;
  if(held!==null&&held!=='keys')return;
  e.preventDefault();
  if(e.repeat)return;
  takeOver();
  keys.add(code);held='keys';tap=true;run(true);
  if(flight){x=code==='left'?22:code==='right'?218:120;y=code==='up'?34:code==='down'?206:120;}
  else if(code!=='space'){
   x=Math.max(0,Math.min(239,x+(code==='left'?-8:code==='right'?8:0)));
   y=Math.max(0,Math.min(239,y+(code==='up'?-8:code==='down'?8:0)));
  }
 });
 addEventListener('keyup',e=>{
  keys.delete(key(e));if(held==='keys'&&!keys.size)release();
 });
 addEventListener('blur',cancel);
 canvas.addEventListener('blur',()=>{if(held==='keys')cancel();});
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cancel();stopTilt();}
  run(running);
 });
}
function motion(e){
 if(!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
 zero??={x:e.gamma,y:e.beta};
 const dx=e.gamma-zero.x,dy=e.beta-zero.y;
 const a=(window.screen.orientation?.angle||0)*Math.PI/180;
 tx=Math.max(-1,Math.min(1,(dx*Math.cos(a)+dy*Math.sin(a))/23));
 ty=Math.max(-1,Math.min(1,(dy*Math.cos(a)-dx*Math.sin(a))/23));
}
function stopTilt(){
 removeEventListener('deviceorientation',motion);
 zero=null;tx=ty=0;
 tilt.textContent='Tilt off';tilt.setAttribute('aria-pressed','false');
}
function expand(on){
 document.body.classList.toggle('full',on);
 focus.setAttribute('aria-pressed',String(on));
 focus.title=focus.ariaLabel=on?'Exit full screen (F)':'Full screen (F)';
 focus.querySelector('path').setAttribute('d',on?'M5 5l14 14 M19 5 5 19':'M3 10V3h7 M14 3h7v7 M3 14v7h7 M14 21h7v-7');
}
function controls(){
 mic=microphone($('mic'),$('advice'),v=>{pulse=v;},()=>run(true),piece.tip,'Sound is moving the scene. Tap Mic on to stop.');
 $('mic').disabled=pause.disabled=$('demo').disabled=false;
 $('demo').onclick=()=>demonstrate(demoAt===null);
 const direction=flight?params.get('circuit'):null;
 const side=direction==='left'?-1:direction==='right'?1:0;
 if(flight&&!stage){
  $('circuit').hidden=false;
  $('circuit').onclick=()=>demonstrate(true,nextSide);
 }
 if((side||params.get('demo')==='1')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  demonstrate(true,side);
 pause.onclick=()=>run(!running);
 lcd.setAttribute('aria-pressed',String(fixed));
 lcd.onclick=()=>{
  fixed=!fixed;scale=fixed?1:scaleForSize();quick=slow=0;
  lcd.setAttribute('aria-pressed',String(fixed));draw();
 };
 $('restart').onclick=()=>location.reload();
 focus.onclick=()=>{
  const on=!document.body.classList.contains('full');
  expand(on);
  if(on)document.documentElement.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 };
 if(!stage)document.addEventListener('fullscreenchange',()=>expand(!!document.fullscreenElement));
 if('DeviceOrientationEvent'in window&&!stage){
  tilt.hidden=false;
  tilt.onclick=async()=>{
   if(tilt.getAttribute('aria-pressed')==='true'){stopTilt();return;}
   try{
    if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')throw Error();
    if(document.hidden)return;
    run(true);
    tilt.setAttribute('aria-pressed','true');tilt.textContent='Tilt on';
    addEventListener('deviceorientation',motion);
   }catch{$('advice').textContent='Tilt unavailable. You can still drag to play.';}
  };
  addEventListener('pagehide',stopTilt);
 }
}
async function bytes(){
 if(offline){
  const source=JSON.parse(offline.textContent)[piece.key];
  return Uint8Array.from(atob(source),ch=>ch.charCodeAt(0));
 }
 const response=await fetch(new URL(piece.key+'.wasm',import.meta.url));
 if(!response.ok)throw Error('Scene request failed ('+response.status+')');
 return response.arrayBuffer();
}
try{
 const math=Object.create(Math);
 math.fmod=(x,y)=>x%y;
 const module=await WebAssembly.instantiate(await bytes(),{math});
 engine=module.instance.exports;
 engine.__wasm_call_ctors();
 scale=fixed?1:scaleForSize();
 controls();connect();
 input(0);draw();
 $('loading').hidden=true;
 document.body.dataset.ready=piece.key;
 run(true);
}catch(error){
 $('loading').textContent='Could not start '+piece.title+'. Reload to try again.';
 console.error(error);
}
