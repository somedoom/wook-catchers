import {getFiles,getFrames,removeLoop,downloadLoop,simulatorLink,loopFilename} from './loop-files.js';
import {prepareLoop,downloadPendant} from './loop-usb.js';
import {downloadAnimation} from './loop-png.js';
import {FPS} from './loops.js';

const section=document.getElementById('savedLoops');
const list=document.getElementById('loopList');
const error=document.getElementById('fileError');
const unchecked=new Set();
function failure(message){
 error.textContent=message;
 error.hidden=false;
}

function loopRow(file){
 const row=document.createElement('article');
 const name=file.name||'Loop '+file.id;
 const label=document.createElement('label');
 const box=document.createElement('input');
 box.type='checkbox';
 box.checked=!unchecked.has(file.id);
 box.onchange=()=>box.checked?unchecked.delete(file.id):unchecked.add(file.id);
 box.file=file;
 const icon=document.createElement('img');
 icon.alt='';
 icon.src='assets/paint-desk/disk.svg';
 const info=document.createElement('span');
 info.textContent=(file.count/FPS).toFixed(1)+' s · '+new Date(file.time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
 label.append(box,icon,name,info);
 row.append(label);
 function action(text,handler){
  const b=document.createElement('button');
  b.textContent=text;
  b.setAttribute('aria-label',text+' · '+name);
  b.onclick=handler;
  row.append(b);
 }
 action('Get .bin',()=>downloadLoop(file.bytes,loopFilename(file)));
 if(file.procedural){
  const preview=document.createElement('a');
  preview.textContent='Preview';
  preview.setAttribute('aria-label','Preview in firmware simulator · '+name);
  preview.href='firmware-sim.html';
  preview.target='_blank';
  preview.rel='noopener';
  preview.onclick=()=>{preview.href=simulatorLink(file.procedural);};
  row.append(preview);
 }

 action('Send via USB',async()=>{
  try{
   const playback=await getFrames(file.id);
   if(!playback){await refresh();return;}
   // Keep the same transport decision as Send loop on the paint desk.
   // Earlier saves have no flag and retain their command fallback.
   const commands=playback.needsFrames?null:file.procedural??file.bytes;
   await prepareLoop(playback.timeline,playback.blend,playback.colour,commands,file.name);
  }catch{failure('Couldn’t open this loop. Try again in the browser where you saved it.');}
 });
 if(file.motion)action('Pendant .bin',async event=>{
  const button=event.currentTarget;
  button.disabled=true;error.hidden=true;
  try{
   const playback=await getFrames(file.id);
   if(!playback){await refresh();return;}
   await downloadPendant(playback,file,p=>{
    button.textContent=p+'%';
    return button.isConnected;
   });
  }catch(e){failure(e.message);}
  finally{button.disabled=false;button.textContent='Pendant .bin';}
 });
 action('Looping PNG',async event=>{
  const button=event.currentTarget;
  button.disabled=true;
  try{
   const playback=await getFrames(file.id);
   if(!playback){await refresh();return;}
   await downloadAnimation(playback,p=>{
    button.textContent=p+'%';
    return button.isConnected;
   },'wook_loop_'+file.id+'.png');
  }catch{failure('Couldn’t create an animation from this saved loop.');}
  finally{button.disabled=false;button.textContent='Looping PNG';}
 });
 action('Remove',async()=>{
  if(!confirm('Remove '+name+' from this browser?'))return;
  try{
   await removeLoop(file.id);
   try{localStorage.setItem('wook-loops-changed',String(Date.now()));}catch{}
   await refresh();
  }catch{failure('Couldn’t remove this loop. Please try again.');}
 });
 return row;
}

let generation=0;
async function refresh(){
 const job=++generation;
 try{
  const files=await getFiles();
  if(job!==generation)return;
  list.replaceChildren(...files.reverse().map(loopRow));
  section.hidden=!files.length;
  list.dispatchEvent(new Event('change'));
  if(files.length && location.hash==='#savedLoops')section.scrollIntoView({block:'nearest'});
 }catch{
  failure('Saved loops are unavailable in this browser. You can still download firmware.');
 }
}
window.addEventListener('pageshow',refresh);
window.addEventListener('storage',e=>{if(e.key==='wook-loops-changed')refresh();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
