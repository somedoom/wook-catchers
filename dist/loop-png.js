import {FPS,showFrame} from './loops.js';
import {grade} from './colour.js';
import {crc32,downloadFile} from './loop-files.js';

const words=(...values)=>{
 const data=new Uint8Array(values.length*4),view=new DataView(data.buffer);
 values.forEach((v,i)=>view.setUint32(i*4,v));
 return data;
};
function chunk(type,...parts){
 const data=new Uint8Array(4+parts.reduce((n,p)=>n+p.length,0));
 data.set(new TextEncoder().encode(type));
 let offset=4;
 for(const p of parts){data.set(p,offset);offset+=p.length;}
 return new Blob([words(data.length-4),data,words(crc32(data))]);
}

// Canvas supplies complete compressed PNG scanlines. Reuse them losslessly
// in an infinite APNG. Each frame replaces the full display at capture FPS.
export async function downloadAnimation({timeline,blend,colour},progress,name='wook_loop.png'){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const parts=[];
 let sequence=0;
 for(let i=0;i<timeline.length;i++){
  if(!progress(Math.floor(100*i/timeline.length)))return;
  await showFrame(ctx,timeline[i],blend);
  grade(ctx,colour);
  ctx.globalCompositeOperation='destination-in';
  ctx.beginPath();ctx.arc(120,120,120,0,2*Math.PI);ctx.fill();
  ctx.globalCompositeOperation='source-over';
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  const png=new Uint8Array(await blob.arrayBuffer()),view=new DataView(png.buffer);
  if(!i)parts.push(png.slice(0,33),chunk('acTL',words(timeline.length,0)));
  parts.push(chunk('fcTL',words(sequence++,240,240,0,0),new Uint8Array([0,1,0,FPS,0,0])));
  for(let pos=8;pos<png.length;){
   const length=view.getUint32(pos);
   if(view.getUint32(pos+4)===0x49444154){
    parts.push(i?chunk('fdAT',words(sequence++),png.subarray(pos+8,pos+8+length)):png.slice(pos,pos+12+length));
   }
   pos+=12+length;
  }
 }
 if(progress(100))downloadFile(new Blob([...parts,chunk('IEND')],{type:'image/png'}),name);
}
