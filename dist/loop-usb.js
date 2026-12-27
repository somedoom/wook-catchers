import {makePendantJPEG} from './pendant-jpeg.js';
import {withFilms} from './loop-bubbles.js';
import {crc32,downloadFile,loopFilename} from './loop-files.js';
import {pendantTitle,pendantFileTitle,titlePacket} from './loop-title.js';
import {showFrame,FPS} from './loops.js';
import {grade} from './colour.js';
import {loopHeader,packet,parsePendant,maxBytes,maxFrame,maxFrames} from './loop-motion.js';

const dialog=document.querySelector('#loopTransfer');
const send=document.querySelector('#writeLoop');
const status=document.querySelector('#loopTransferStatus');
const title=document.querySelector('#pendantTitle');
title.oninput=e=>{
 if(!e.isComposing && Array.from(title.value).length>48)
  title.value=Array.from(title.value).slice(0,48).join('');
};
const encoder=new TextEncoder();
const bar=dialog.querySelector('progress');
let frames=[],procedural=null,video=null,busy=false,job=0,fromFile=false;
const chunkSize=1024, maxProceduralBytes=256*1024;

function commandFile(bytes){
 if(!bytes)return null;
 const data=new Uint8Array(bytes);
 return data.length>=28 && data.length<=maxProceduralBytes &&
   data[0]===87 && data[1]===79 && data[2]===79 && data[3]===75?data:null;
}

function begin(count,name){
 title.value=pendantTitle(name);
 dialog.showModal();
 frames=[];procedural=video=null;fromFile=false;cancelled=false;
 send.disabled=true;bar.max=count;bar.value=0;
 return ++job;
}
function enable(message){
 status.textContent=navigator.serial?message:'USB unavailable here. Use desktop Chrome to send a loop.';
 send.disabled=!navigator.serial;
}

export async function prepareLoop(timeline,blend,colour,bytes,name){
 if(!timeline.length||dialog.open)return;
 const token=begin(timeline.length,name);
 procedural=commandFile(bytes);
 video={timeline,blend,colour};
 const duration=(timeline.length/FPS).toFixed(1)+' s';
 const info=timeline.every(f=>f.motion)?
  'Includes live motion on compatible pendants.':'Frame playback on the pendant. This save has no motion map.';
 if(procedural){
  enable(duration+' · '+procedural.length.toLocaleString()+' bytes of procedural data. '+info);
  return;
 }
 try{
  await prepareVideo(token);
  if(token===job)enable(duration+' · '+info);
 }catch(error){if(token===job)status.textContent=error.message;}
}

// Encode once. The negotiated receiver decides whether the JPEG is sent
// alone or followed by the motion captured for this frame.
async function renderFrames({timeline,blend,colour},progress){
 if(!timeline.length||timeline.length>maxFrames)throw Error('Choose a loop of 60 seconds or less.');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const pending=[];
 // Illuminated recordings use lossless PNG throughout the timeline. Keep
 // their one-pixel colour changes even when the packet size is constrained.
 const fullColour=timeline[0].a?.type==='image/png'?makePendantJPEG():null;
 const filmBytes=frame=>frame.films?.length?8+frame.films.length:0;
 const trailers=frame=>filmBytes(frame)+(frame.motion?.length??0);
 // Bound the extra decoder work of full-resolution colour on the pendant.
 const colourBudget=24*1024;
 let available=maxBytes-timeline.reduce((bytes,f)=>bytes+8+trailers(f),0);
 let total=0;
 for(const frame of timeline){
  await showFrame(ctx,frame,blend);
  grade(ctx,colour);
  let image;
  if(fullColour){
   // Reserve every frame's packet header and metadata first. Carry
   // unused space forward without letting a dense frame starve the tail.
   const limit=Math.min(colourBudget,maxFrame-trailers(frame),Math.floor(available/(timeline.length-pending.length)));
   image=fullColour(ctx.getImageData(0,0,240,240).data,limit);
   if(!image)throw Error('This frame cannot fit. Try a shorter loop.');
   available-=image.length;
  }else{
   let blob;
   for(const quality of [.82,.72,.58,.43]){
    blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(!blob || blob.type!=='image/jpeg')throw Error('JPEG frame unavailable in this browser.');
    if(blob.size+trailers(frame)<=maxFrame)break;
   }
   if(blob.size+filmBytes(frame)>maxFrame)throw Error('This frame cannot fit. Try a simpler loop.');
   image=new Uint8Array(await blob.arrayBuffer());
  }
  total+=image.length+filmBytes(frame)+8;
  if(total>maxBytes)throw Error('Over 6 MiB. Record a shorter loop.');
  pending.push(withFilms(image,frame.films));
  if(!progress(pending.length))throw Error('Transfer stopped.');
 }
 return pending;
}

function makePackets(images,timeline,motion){
 let total=0;
 return images.map((image,i)=>{
  const data=packet(image,motion?timeline[i].motion:null);
  total+=data.length;
  if(total>maxBytes)throw Error('Over 6 MiB with motion. Record a shorter loop.');
  return data;
 });
}

export async function downloadPendant(playback,file,progress){
 const {timeline}=playback;
 if(!timeline.every(f=>f.motion))throw Error('This save has no motion map. Record a new take in Studio.');
 const images=await renderFrames(playback,n=>progress(Math.round(100*n/timeline.length)));
 const packets=makePackets(images,timeline,true);
 const blob=new Blob([loopHeader(packets.length),...packets],{type:'application/octet-stream'});
 downloadFile(blob,loopFilename(file).replace(/\.bin$/,'.pendant.bin'));
}

async function prepareVideo(token){
 status.textContent='Preparing frames…';
 bar.max=video.timeline.length;bar.value=0;
 frames=await renderFrames(video,n=>{
  if(token!==job||cancelled)return false;
  bar.value=n;
  return true;
 });
}

const picker=document.querySelector('#pendantFile');
document.querySelector('#openPendant').onclick=()=>picker.click();
picker.onchange=async()=>{
 const file=picker.files[0];
 picker.value='';
 if(!file||dialog.open)return;
 const token=begin(1,pendantFileTitle(file.name));
 status.textContent='Checking Pendant .bin…';
 try{
  if(file.size>maxBytes+10)throw Error('Over 6 MiB. Choose a smaller Pendant .bin.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(token!==job)return;
  const {packets,images}=parsePendant(bytes);
  // Validate every bounded image before enabling a write, including files
  // from other browsers. Preserve the original packet bytes for transport.
  bar.max=images.length;
  for(const image of images){
   const bitmap=await createImageBitmap(new Blob([image],{type:'image/jpeg'}));
   const valid=bitmap.width===240 && bitmap.height===240;
   bitmap.close();
   if(!valid)throw Error('Expected 240 × 240 frames.');
   if(token!==job)return;
   bar.value++;
  }
  frames=packets;fromFile=true;
  enable(file.name+' · '+(frames.length/FPS).toFixed(1)+' s. Requires a pendant with motion support.');
 }catch(error){
  if(token===job)status.textContent=error instanceof DOMException?
   'Couldn’t decode this Pendant .bin. Try a fresh download.':error.message;
 }
};

let cancelled=false;
dialog.oncancel=e=>{if(busy){e.preventDefault();cancelled=true;}};
dialog.onclose=()=>{if(dialog.open)return;job++;frames=[];procedural=video=null;cancelled=fromFile=false;};
const close=dialog.querySelector('#closeTransfer');
close.onclick=()=>{if(busy){cancelled=true;status.textContent='Stopping after this packet…';}else dialog.close();};

function replies(reader){
 let pending='';
 const decoder=new TextDecoder();
 return async expected=>{
  const accepted=Array.isArray(expected)?expected:[expected];
  const timer=setTimeout(()=>reader.cancel().catch(()=>{}),8500);
  try{
   while(true){
    const split=pending.indexOf('\n');
    if(split>=0){
     const line=pending.slice(0,split).trimEnd();
     pending=pending.slice(split+1);
     if(accepted.includes(line))return line;
     if(line.startsWith('ERROR'))break;
     continue;
    }
    if(pending.length>512)pending='';
    const {value,done}=await reader.read();
    if(done)break;
    pending+=decoder.decode(value,{stream:true});
   }
   throw Error('Receiver did not confirm. Check the firmware and retry.');
  }finally{clearTimeout(timer);}
 };
}

async function sendPacket(writer,bytes){
 if(cancelled)throw Error('Stopped. Wait 12 seconds before retrying.');
 const timer=setTimeout(()=>writer.abort().catch(()=>{}),8500);
 try{await writer.write(bytes);}finally{clearTimeout(timer);}
}

async function sendCommands(writer,expect){
 if(!procedural)throw Error('This receiver accepts classic commands only. This take requires frame playback. No loop sent.');
 const count=Math.ceil(procedural.length/chunkSize);
 bar.max=count;bar.value=0;
 await sendPacket(writer,encoder.encode('WOOK1 '+procedural.length+' '+crc32(procedural)+'\n'));
 await expect('NEXT WOOK1 0');
 let confirmed;
 for(let i=0;i<count;i++){
  status.textContent='Sending procedural data '+(i+1)+' of '+count+'…';
  await sendPacket(writer,procedural.subarray(i*chunkSize,(i+1)*chunkSize));
  confirmed=await expect(i+1===count?['SAVED WOOK1 '+procedural.length,'LOADED WOOK1 '+procedural.length]:
    'NEXT WOOK1 '+(i+1));
  bar.value=i+1;
 }
 status.textContent=confirmed.startsWith('SAVED')?'Loop saved with live touch data.':
  'Procedural loop loaded for this session.';
}

send.onclick=async()=>{
 if(busy||(!frames.length&&!procedural))return;
 const name=pendantTitle(title.value);
 title.value=name;
 busy=title.disabled=send.disabled=true;cancelled=false;bar.value=0;close.textContent='Cancel';
 let port,reader,writer;
 try{
  port=await navigator.serial.requestPort();
  await port.open({baudRate:115200});
  reader=port.readable.getReader();writer=port.writable.getWriter();
  status.textContent='Checking the receiver…';
  const expect=replies(reader);
  const legacy=['READY CHUM1','READY CHUM2','READY LOOP1'];
  // Keep the first banner compatible with preset tools. A motion-aware
  // receiver advertises its extension only when queried, followed by its
  // ordinary ready line so older Studio builds can continue with JPEGs.
  let ready=await expect([...legacy,'READY WOOK1']);
  const hasMotion=fromFile || video.timeline.every(f=>f.motion);
  let named=false;
  if((procedural || hasMotion || name) && ready!=='READY WOOK1'){
   await sendPacket(writer,encoder.encode('WOOK?\n'));
   ready=await expect(['READY NAME1','READY MOTION1','READY WOOK1','ERROR',...legacy]);
   if(ready==='READY NAME1'){
    named=!!name;
    ready=await expect('READY MOTION1');
   }
  }
  const motion=ready==='READY MOTION1';
  if(motion)await expect(['READY CHUM2','READY LOOP1']);
  if(fromFile && !motion)throw Error('This receiver needs motion support to load a Pendant .bin. No loop sent.');
  if(ready==='READY WOOK1'){
   await sendCommands(writer,expect);
   if(name)status.textContent+=' This receiver does not support names.';
   return;
  }
  if(!frames.length)await prepareVideo(job);
  const useMotion=motion && hasMotion;
  const packets=fromFile?frames:makePackets(frames,video.timeline,useMotion);
  bar.max=packets.length;bar.value=0;
  // A failed title acknowledgement must never trigger an unguarded retry.
  // Only the initial USB header changes. LOOP1 files and frame bytes are identical.
  if(named){
   const label=titlePacket(name);
   if(packets.reduce((n,p)=>n+p.length,label.length)>maxBytes)
    throw Error('Over 6 MiB with the name. Shorten the loop or clear its name.');
   await sendPacket(writer,encoder.encode('LOOP2 '+String(packets.length).padStart(3,'0')+'\n'));
   await expect('NEXT NAME');
   await sendPacket(writer,label);
  }else await sendPacket(writer,loopHeader(packets.length));
  await expect('NEXT 0');
  for(let i=0;i<frames.length;i++){
   status.textContent='Sending frame '+(i+1)+' of '+frames.length+'…';
   await sendPacket(writer,packets[i]);
   await expect(i+1===frames.length?'SAVED LOOP1 '+(i+1):'NEXT '+(i+1));
   bar.value=i+1;
  }
  status.textContent=useMotion?'Loop saved with mode and material motion.':
   'Loop saved as frames only. Live motion needs both a motion-enabled recording and compatible firmware.';
  if(name)status.textContent+=named?' Name saved as “'+name+'”.':' This receiver does not support names.';
 }catch(e){
  status.textContent=e.name==='NotFoundError'?'No port selected.':
   e instanceof DOMException?'USB transfer incomplete. Reconnect and retry.':e.message;
 }finally{
  reader?.releaseLock();writer?.releaseLock();
  if(port)await port.close().catch(()=>{});
  busy=title.disabled=send.disabled=false;close.textContent='Close';
 }
};
