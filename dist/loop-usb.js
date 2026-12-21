import {crc32} from './loop-files.js';
import {showFrame,FPS} from './loops.js';
import {grade} from './colour.js';

const dialog=document.querySelector('#loopTransfer');
const send=document.querySelector('#writeLoop');
const status=document.querySelector('#loopTransferStatus');
const encoder=new TextEncoder();
const bar=dialog.querySelector('progress');
let frames=[],procedural=null,video=null,busy=false,job=0;
const chunkSize=1024, maxProceduralBytes=256*1024;

function packet(bytes){
 const out=new Uint8Array(bytes.length+8), view=new DataView(out.buffer);
 view.setUint32(0,bytes.length,true);
 view.setUint32(4,crc32(bytes),true);
 out.set(bytes,8);
 return out;
}

function commandFile(bytes){
 if(!bytes)return null;
 const data=new Uint8Array(bytes);
 return data.length>=28 && data.length<=maxProceduralBytes &&
   data[0]===87 && data[1]===79 && data[2]===79 && data[3]===75?data:null;
}

export async function prepareLoop(timeline,blend,colour,bytes){
 if(!timeline.length||dialog.open)return;
 const token=++job;
 dialog.showModal();
 frames=[];send.disabled=true;
 procedural=commandFile(bytes);
 video={timeline,blend,colour};
 bar.max=timeline.length;bar.value=0;
 if(procedural){
  status.textContent=navigator.serial?
   (timeline.length/FPS).toFixed(1)+' s · '+procedural.length.toLocaleString()+' bytes of procedural data.':
   'USB unavailable here. Use desktop Chrome to send a loop.';
  send.disabled=!navigator.serial;
  return;
 }
 try{
  await prepareVideo(token);
  if(token!==job)return;
  status.textContent=navigator.serial?
   (timeline.length/FPS).toFixed(1)+' s of frame playback.':
   'USB unavailable here. Use desktop Chrome to send a loop.';
  send.disabled=!navigator.serial;
 }catch(error){if(token===job)status.textContent=error.message;}
}

async function prepareVideo(token) {
 const {timeline,blend,colour}=video;
 status.textContent='Preparing frames…';
 bar.max=timeline.length;bar.value=0;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 let total=0;
 const pending=[];
 if(timeline.length>720)throw Error('Choose a loop of 60 seconds or less.');
 for(const frame of timeline){
  if(token!==job||cancelled)throw Error('Transfer stopped.');
  await showFrame(ctx,frame,blend);
  grade(ctx,colour);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.82));
  if(!blob || blob.type!=='image/jpeg' || blob.size>32768)throw Error('This frame cannot fit. Try a simpler loop.');
  const data=packet(new Uint8Array(await blob.arrayBuffer()));
  total+=data.length;
  if(total>6*1024*1024)throw Error('Over 6 MiB. Record a shorter loop.');
  pending.push(data);bar.value=pending.length;
 }
 frames=pending;
}

let cancelled=false;
dialog.oncancel=e=>{if(busy){e.preventDefault();cancelled=true;}};
dialog.onclose=()=>{job++;frames=[];procedural=video=null;cancelled=false;};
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
 if(!procedural)throw Error('This receiver needs a procedural WOOK file.');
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
 busy=send.disabled=true;cancelled=false;bar.value=0;close.textContent='Cancel';
 let port,reader,writer;
 try{
  port=await navigator.serial.requestPort();
  await port.open({baudRate:115200});
  reader=port.readable.getReader();writer=port.writable.getWriter();
  status.textContent='Checking the receiver…';
  const expect=replies(reader);
  const legacy=['READY CHUM1','READY CHUM2','READY LOOP1'];
  let ready=await expect([...legacy,'READY WOOK1']);
  if(procedural && ready!=='READY WOOK1'){
   await sendPacket(writer,encoder.encode('WOOK?\n'));
   ready=await expect(['READY WOOK1','ERROR',...legacy]);
  }
  if(ready==='READY WOOK1'){
   await sendCommands(writer,expect);
   return;
  }
  if(!frames.length)await prepareVideo(job);
  bar.max=frames.length;bar.value=0;
  await sendPacket(writer,encoder.encode('LOOP1 '+String(frames.length).padStart(3,'0')+'\n'));
  await expect('NEXT 0');
  for(let i=0;i<frames.length;i++){
   status.textContent='Sending frame '+(i+1)+' of '+frames.length+'…';
   await sendPacket(writer,frames[i]);
   await expect(i+1===frames.length?'SAVED LOOP1 '+(i+1):'NEXT '+(i+1));
   bar.value=i+1;
  }
  status.textContent='Loop saved as frames. Live material touch requires procedural firmware.';
 }catch(e){
  status.textContent=e.name==='NotFoundError'?'No port selected.':
   e instanceof DOMException?'USB transfer incomplete. Reconnect and retry.':e.message;
 }finally{
  reader?.releaseLock();writer?.releaseLock();
  if(port)await port.close().catch(()=>{});
  busy=send.disabled=false;close.textContent='Close';
 }
};
