import {tiltVector} from './tilt.js';
const FPS=12; // WOOK display frames per second.

const $=id=>document.getElementById(id);
const display=$('display'),context=display.getContext('2d');
const status=$('status'),position=$('position'),play=$('play'),time=$('time');
const bundledWorker=$('bundledWorker');
const workerURL=bundledWorker
 ?URL.createObjectURL(new Blob([decode(bundledWorker)],{type:'application/javascript'}))
 :new URL('./firmware-sim-worker.js',import.meta.url);
const worker=new Worker(workerURL);
const engineURL=bundledWorker?null:new URL('./firmware-sim.wasm',import.meta.url).href;
if(bundledWorker)addEventListener('pagehide',()=>URL.revokeObjectURL(workerURL),{once:true});
let bundledEngine=$('bundledEngine');

function decode(element){
 return Uint8Array.from(atob(element.textContent.trim()),c=>c.charCodeAt(0)).buffer;
}
const size=display.width,limit=256*1024;
let count=0,frame=0,shown=-1,lastRequest=-Infinity,playing=false;
let started=0,offset=0,busy=false,token=0,filename='';
let pointer=null,keyDown=false,touchUntil=-Infinity;
let mirror=false,frozen=false,fraction=0;
// Share the Studio screen orientation convention, including the offline pack.
const tiltButton=$('fluidTilt');
let gravity=null,tiltUntil=-Infinity,tiltRequest=0,sensing=false,timeout;
function tiltOff(){
 ++tiltRequest;clearTimeout(timeout);
 removeEventListener('deviceorientation',orient);
 if(gravity)tiltUntil=performance.now()+1900;
 gravity=null;sensing=false;
 tiltButton.setAttribute('aria-pressed','false');
 tiltButton.textContent='Phone tilt';
}
function orient(event){
 if(!sensing||!Number.isFinite(event.beta)||!Number.isFinite(event.gamma))return;
 const g=tiltVector(event.beta,event.gamma,screen.orientation?.angle??window.orientation??0);
 if(!gravity)gravity=g;
 else{gravity.x+=(g.x-gravity.x)*.27;gravity.y+=(g.y-gravity.y)*.27;}
 tiltUntil=performance.now()+1900;
}
tiltButton.onclick=async()=>{
 if(sensing)return tiltOff();
 const request=++tiltRequest;
 function unavailable(){
  if(request!==tiltRequest)return;
  tiltOff();tiltButton.textContent='No sensor';
 }
 try{
  const api=window.DeviceOrientationEvent;
  if(!api||api.requestPermission&&await api.requestPermission()!=='granted')return unavailable();
  if(request!==tiltRequest)return;
  sensing=true;
  tiltButton.setAttribute('aria-pressed','true');
  tiltButton.textContent='Stop tilt';
  addEventListener('deviceorientation',orient);
  timeout=setTimeout(()=>{if(!gravity)unavailable();},2000);
 }catch{unavailable();}
};
function releaseControls(){
 tiltOff();tiltUntil=-Infinity;tiltButton.hidden=true;
 const id=pointer;
 pointer=null;keyDown=frozen=mirror=false;fraction=0;touchUntil=-Infinity;
 if(id!==null&&display.hasPointerCapture(id))display.releasePointerCapture(id);
}

function paintBlack(){
 context.fillStyle='#000';
 context.fillRect(0,0,size,size);
}
paintBlack();

function controls(){
 play.disabled=count<2;
 position.disabled=count<2;
 play.textContent=playing?'Pause':'Play';
}
function showPosition(index){
 position.value=index;
 time.textContent=(index/FPS).toFixed(1)+' s';
 position.setAttribute('aria-valuetext',time.textContent);
}
function clear(){
 count=frame=0;shown=-1;playing=false;busy=false;lastRequest=-Infinity;
 releaseControls();
 delete display.dataset.frame;
 position.max=0;showPosition(0);controls();paintBlack();
}

function fail(message){
 clear();
 status.textContent=message;
}

function open(file,name){
 const load=++token;
 clear();
 if(file.size>limit){
  fail('Choose a Doom Studio loop 256 KiB or smaller.');
  return;
 }
 filename=name;
 status.textContent='Opening '+name+'…';
 file.arrayBuffer().then(bytes=>{
  if(load!==token)return;
  if(bundledEngine){
   const engineBytes=decode(bundledEngine);
   worker.postMessage({type:'open',token:load,bytes,engineBytes},[bytes,engineBytes]);
   bundledEngine=null;
  }else worker.postMessage({type:'open',token:load,bytes,engineURL},[bytes]);
 }).catch(()=>{if(load===token)fail('Could not read this file.');});
}

$('loopFile').addEventListener('change',event=>{
 const file=event.target.files[0];
 if(file)open(file,file.name);
 // Selecting the same file again should reload an updated export.
 event.target.value='';
});

worker.onmessage=({data})=>{
 if(data.token!==token)return;
 if(data.type==='error'){
  fail('Could not run the firmware simulator.');
  return;
 }
 if(data.type==='open'){
  if(data.result===2){
   fail('This loop uses a material or effect the firmware simulator does not support yet.');
   return;
  }
  if(data.result||!data.frames){
   fail('Could not open this Doom Studio loop. The file may be invalid or too long.');
   return;
  }
  count=data.frames;frame=0;position.max=count-1;
  status.textContent=filename+' · WOOK '+data.version+' · '+(count/FPS).toFixed(1)+' s';
  controls();showPosition(0);
  return;
 }
 if(data.type==='draw'){
  context.putImageData(new ImageData(data.pixels,size,size),0,0);
  if(!data.fluid&&!tiltButton.hidden)tiltOff();
  tiltButton.hidden=!data.fluid;
  shown=data.frame;mirror=data.mirror;display.dataset.frame=shown;busy=false;
  if(playing)showPosition(shown);
 }
};

worker.onerror=()=>fail('Could not load the firmware simulator.');

play.addEventListener('click',()=>{
 playing=!playing;
 if(playing){
  started=performance.now();
  offset=frame;
 }else if(shown>=0){
  ++token;busy=false;
  frame=shown;showPosition(frame);
 }
 controls();
});

position.addEventListener('input',()=>{
 ++token;busy=false;playing=false;frame=position.valueAsNumber;
 releaseControls();
 worker.postMessage({type:'clear',token});
 shown=-1;controls();showPosition(frame);
});

function animate(now){
 requestAnimationFrame(animate);
 if(!count||busy||now-lastRequest<1000/30-1)return;
 if(playing&&!frozen)frame=(offset+Math.floor(Math.max(0,now-started)*FPS/1000))%count;
 if(frame===shown&&now>touchUntil&&now>tiltUntil)return;
 const elapsed=Number.isFinite(lastRequest)?Math.min(100,now-lastRequest):0;
 lastRequest=now;busy=true;
 worker.postMessage({type:'draw',token,frame,now,elapsed,tiltX:gravity?.x,tiltY:gravity?.y});
}
requestAnimationFrame(animate);

function point(event){
 const bounds=display.getBoundingClientRect();
 const x=size*(event.clientX-bounds.left)/bounds.width,y=size*(event.clientY-bounds.top)/bounds.height;
 const radius=Math.hypot(x-size/2,y-size/2);
 if(radius>size/2)return {x:size/2+(x-size/2)*size/(2*radius),y:size/2+(y-size/2)*size/(2*radius)};
 return {x,y};
}

function touch(kind,{x=size/2,y=size/2}={}){
 const now=performance.now();
 let pinned=-1;
 if(kind===0&&mirror){
  // Invalidate a render in flight before it can replace the exposed frame.
  const phase=Math.max(0,now-started)*FPS/1000;
  fraction=playing&&(offset+Math.floor(phase))%count===shown?phase%1:0;
  ++token;busy=false;frame=pinned=shown;frozen=true;
 }else if(kind>=2&&frozen){
  frozen=false;offset=frame=shown;started=now-fraction*1000/FPS;
 }
 touchUntil=kind<2?Infinity:now+1900;
 worker.postMessage({type:'touch',token,kind,x,y,now,pinned});
}

display.addEventListener('pointerdown',event=>{
 if(shown<0||event.button!==0||pointer!==null||keyDown)return;
 event.preventDefault();
 pointer=event.pointerId;
 display.focus({preventScroll:true});display.setPointerCapture(pointer);
 touch(0,point(event));
});
display.addEventListener('pointermove',event=>{
 if(event.pointerId===pointer)touch(1,point(event));
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])display.addEventListener(event,e=>{
 if(e.pointerId!==pointer)return;
 if(event==='pointerup')touch(1,point(e));
 touch(event==='pointerup'?2:3);
 pointer=null;
});

display.addEventListener('keydown',event=>{
 if(shown<0||event.code!=='Space')return;
 event.preventDefault();
 if(!keyDown&&pointer===null){keyDown=true;touch(0);}
});
display.addEventListener('keyup',event=>{
 if(event.code!=='Space'||!keyDown)return;
 event.preventDefault();keyDown=false;touch(2);
});
function interruptTouch(){
 if(pointer===null&&!keyDown&&!frozen)return;
 touch(3);
 const id=pointer;
 pointer=null;keyDown=false;
 if(id!==null&&display.hasPointerCapture(id))display.releasePointerCapture(id);
}
window.addEventListener('blur',interruptTouch);
document.addEventListener('visibilitychange',()=>{if(document.hidden)interruptTouch();});
display.addEventListener('blur',()=>{
 if(keyDown){keyDown=false;touch(3);}
});

// Studio opens a short-lived blob URL on the same origin. Remove it from the
// address before fetching and revoke it after taking a local copy.
const handedOff=location.hash.slice(1);
if(handedOff){
 history.replaceState(null,'',location.pathname+location.search);
 let url='';
 try{url=decodeURIComponent(handedOff);}catch{}
 if(url.startsWith('blob:'+location.origin+'/')){
  const incoming=token;
  fetch(url).then(response=>{
   if(!response.ok)throw Error('Loop unavailable');
   return response.blob();
  }).then(file=>{if(incoming===token)open(file,'wook_procedural.bin');})
    .catch(()=>{if(incoming===token)fail('The Studio handoff expired. Choose a .bin file to open it.');})
    .finally(()=>URL.revokeObjectURL(url));
 }
}
