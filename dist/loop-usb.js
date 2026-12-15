import {showFrame,FPS} from './loops.js';
import {grade} from './colour.js';

const dialog=document.querySelector('#loopTransfer');
const send=document.querySelector('#writeLoop');
const status=document.querySelector('#loopTransferStatus');
const encoder=new TextEncoder();
const bar=dialog.querySelector('progress');
let frames=[],busy=false,job=0;

function packet(bytes){
 const out=new Uint8Array(bytes.length+8), view=new DataView(out.buffer);
 let crc=0xffffffff;
 for(const b of bytes){
  crc^=b;
  for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 view.setUint32(0,bytes.length,true);
 view.setUint32(4,~crc,true);
 out.set(bytes,8);
 return out;
}

export async function prepareLoop(timeline,blend,colour){
 if(!timeline.length||dialog.open)return;
 const token=++job;
 dialog.showModal();
 frames=[];send.disabled=true;
 bar.max=timeline.length;bar.value=0;
 status.textContent='Preparing frames…';
 const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 let total=0;
 try{
  if(timeline.length>720)throw Error('Choose a loop of 60 seconds or less.');
  for(const frame of timeline){
   await showFrame(ctx,frame,blend);
   grade(ctx,colour);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.82));
   if(!blob || blob.type!=='image/jpeg' || blob.size>32768)throw Error('This frame cannot fit. Try a simpler loop.');
   const data=packet(new Uint8Array(await blob.arrayBuffer()));
   if(token!==job)return;
   total+=data.length;
   if(total>6*1024*1024)throw Error('Over 6 MiB. Record a shorter loop.');
   frames.push(data);bar.value=frames.length;
  }
  status.textContent=navigator.serial?
   (frames.length/FPS).toFixed(1)+' s of playback · Allow about '+Math.ceil(total/10000+frames.length*.07+3)+' s to transfer.':
   'USB unavailable here. Open Studio in desktop Chrome before recording.';
  send.disabled=!navigator.serial;
 }catch(error){if(token===job)status.textContent=error.message;}
}

let cancelled=false;
dialog.oncancel=e=>{if(busy){e.preventDefault();cancelled=true;}};
dialog.onclose=()=>{job++;frames=[];};
const close=dialog.querySelector('#closeTransfer');
close.onclick=()=>{if(busy){cancelled=true;status.textContent='Stopping after this frame…';}else dialog.close();};

async function expect(reader,line){
 const timer=setTimeout(()=>reader.cancel().catch(()=>{}),8500);
 try{
  let text='';
  while(text.length<64){
   const {value,done}=await reader.read();
   if(done)break;
   text+=new TextDecoder().decode(value);
   if(text.includes('\n')){
    if((Array.isArray(line)?line:[line]).some(s=>text===s+'\n'||text===s+'\r\n'))return;
    break;
   }
  }
  throw Error('Receiver did not confirm. Check the firmware and retry.');
 }finally{clearTimeout(timer);}
}

send.onclick=async()=>{
 if(busy||!frames.length)return;
 busy=send.disabled=true;cancelled=false;bar.value=0;close.textContent='Cancel';
 let port,reader,writer;
 try{
  port=await navigator.serial.requestPort();
  await port.open({baudRate:115200});
  reader=port.readable.getReader();writer=port.writable.getWriter();
  status.textContent='Checking the receiver…';
  await expect(reader,['READY CHUM1','READY CHUM2','READY LOOP1']);
  for(let i=0;i<=frames.length;i++){
   if(cancelled)throw Error('Stopped. Wait 12 seconds before retrying.');
   const bytes=i?frames[i-1]:encoder.encode('LOOP1 '+String(frames.length).padStart(3,'0')+'\n');
   status.textContent='Sending frame '+Math.max(1,i)+' of '+frames.length+'…';
   const timer=setTimeout(()=>writer.abort().catch(()=>{}),8500);
   try{await writer.write(bytes);}finally{clearTimeout(timer);}
   await expect(reader,i===frames.length?'SAVED LOOP1 '+i:'NEXT '+i);
   bar.value=i;
  }
  status.textContent='Loop saved. Hold BOOT to switch between the loop and Chumbii.';
 }catch(e){
  status.textContent=e.name==='NotFoundError'?'No port selected.':
   e instanceof DOMException?'USB transfer incomplete. Reconnect and retry.':e.message;
 }finally{
  reader?.releaseLock();writer?.releaseLock();
  if(port)await port.close().catch(()=>{});
  busy=send.disabled=false;close.textContent='Close';
 }
};
