// Pass renderer time, touch and optional beat data through the pendant API.
// Keep layout, pointer capture and RGB565 conversion outside the renderer.
import {microphone} from './lights-mic.js';

const canvas=document.querySelector('canvas');
const ctx=canvas.getContext('2d',{alpha:false});
const image=ctx.createImageData(240,240);
const hint=document.querySelector('#hint');
const pause=document.querySelector('#pause');
const micButton=document.querySelector('#mic');
const instructions='Tap to change her glow. Hold to let her circle your finger or drag to lead her.';
const frequency=1000/30;
let running=true, next=0, active=null, engine, pixels, mic;
let x=120,y=120;
const arrows={ArrowLeft:[-9,0], ArrowRight:[9,0], ArrowUp:[0,-9], ArrowDown:[0,9]};

function paint(ms) {
  mic.sample(ms);
  const ptr=engine.render(ms);
  if (!pixels) pixels=new Uint16Array(engine.memory.buffer,ptr,240*240);
  const data=image.data;
  for(let i=0,j=0;i<pixels.length;i++,j+=4){
    const p=pixels[i];
    data[j]=(p>>8&248)|(p>>13);
    data[j+1]=(p>>3&252)|(p>>9&3);
    data[j+2]=(p<<3&248)|(p>>2&7);
    data[j+3]=255;
  }
  ctx.putImageData(image,0,0);
}

function animate(ms){
  if(running&&!document.hidden&&ms+.5>=next) {
    paint(ms);
    next+=frequency;
    if(next<=ms)next=ms+frequency;
  }
  requestAnimationFrame(animate);
}
function run(playing){
  if(!playing)mic.stop();
  running=playing;
  pause.textContent=playing?'Pause':'Play';
  next=0;
}
function release(){
  if(active===null)return;
  engine.touch(0,x,y);
  active=null;
  next=0;
}

function point(event) {
  const box=canvas.getBoundingClientRect();
  x=Math.floor((event.clientX-box.x)*240/box.width);
  y=Math.floor((event.clientY-box.y)*240/box.height);
  engine.touch(1,x,y);
}

function connect(){
  engine.select_scene(2);
  hint.textContent=instructions;
  canvas.addEventListener('pointerdown',event=>{
    if(active!==null||event.button!==0)return;
    active=event.pointerId;
    canvas.setPointerCapture(active);
    run(true);
    point(event);
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId===active)point(event);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(type,event=>{if(event.pointerId===active)release();});
  }
  canvas.addEventListener('keydown',event=>{
    if(active!==null&&active!=='keys')return;
    const d=arrows[event.key];
    if(!d&&event.code!=='Space')return;
    event.preventDefault();
    if(d) {
      x=Math.min(239,Math.max(0,x+d[0]));
      y=Math.min(239,Math.max(0,y+d[1]));
    }else active='keys';
    run(true);
    engine.touch(1,x,y);
    if(active===null)engine.touch(0,x,y);
  });
  canvas.addEventListener('keyup',event=>{
    if(event.code==='Space'&&active==='keys')release();
  });
  canvas.addEventListener('blur',release);
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',release);
  mic=microphone(micButton,hint,engine.listen,()=>run(true),instructions);
  micButton.disabled=false;
  pause.disabled=false;
  pause.onclick=()=>{release();run(!running);};
  requestAnimationFrame(animate);
}

document.querySelector('#studio').onclick=()=>{if(history.length===1)window.close();};
try{
  const response=await fetch(new URL('lights.wasm',import.meta.url));
  if(!response.ok)throw new Error('Navi renderer HTTP '+response.status);
  const result=await WebAssembly.instantiate(await response.arrayBuffer());
  engine=result.instance.exports;
  connect();
}catch(error){
  hint.textContent='Could not load the pendant preview. Reload Navi to try again.';
  console.error(error);
}
