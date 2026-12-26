// Optional NAME1 metadata on the wire. The LOOP1 file on disk stays untouched.
import {crc32} from './loop-files.js';

export function pendantTitle(name=''){
 const clean=String(name??'').normalize('NFC')
  .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ')
  .replace(/\s+/gu,' ').trim();
 return Array.from(clean).slice(0,48).join('').trimEnd();
}

export function pendantFileTitle(filename){
 const name=pendantTitle(String(filename).replace(/(?:\.pendant(?: \(\d+\))?)?\.bin$/i,''));
 // Studio's unnamed download and indexed save placeholders are not titles.
 return /^wook_loop(?:_\d+)?(?: \(\d+\))?$/i.test(name)?'':name;
}

function linesOf(ctx,title){
 if(ctx.measureText(title).width<=126)return [title];
 const chars=typeof Intl.Segmenter==='function'
  ?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(title),s=>s.segment)
  :Array.from(title);
 let rows=[title],best=Infinity;
 for(let i=1;i<chars.length;i++){
  const pair=[chars.slice(0,i).join('').trimEnd(),chars.slice(i).join('').trimStart()];
  const width=Math.max(...pair.map(line=>ctx.measureText(line).width));
  // Prefer a word boundary unless it would leave one row badly compressed.
  const cost=width+((chars[i]===' '||chars[i-1]===' ')?0:28);
  if(cost<best){rows=pair;best=cost;}
 }
 return rows;
}

// Rasterize once on the computer with its installed Unicode fonts.
// The pendant only needs to blit a 128 × 24 monochrome mask.
export function titlePacket(name){
 const title=pendantTitle(name),bytes=new Uint8Array(8+576);
 const view=new DataView(bytes.buffer),payload=bytes.subarray(8);
 payload.set(new TextEncoder().encode(title));
 if(title){
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=72;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.scale(3,3);
  ctx.font='bold 16px Arial, sans-serif';
  const lines=linesOf(ctx,title),height=24/lines.length;
  if(lines.length===2)ctx.font='bold 11px Arial, sans-serif';
  ctx.textAlign='center';ctx.fillStyle='white';
  lines.forEach((line,i)=>{
   const m=ctx.measureText(line),above=m.actualBoundingBoxAscent,below=m.actualBoundingBoxDescent;
   const w=Math.max(m.width,m.actualBoundingBoxLeft+m.actualBoundingBoxRight);
   ctx.save();
   ctx.translate(64,(i+.5)*height);
   ctx.scale(Math.min(1,125/Math.max(w,1)),Math.min(1,(height-1)/Math.max(above+below,1)));
   ctx.fillText(line,(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,(above-below)/2);
   ctx.restore();
  });
  // Text is white. Threshold its 3 × 3 coverage to retain thin strokes.
  // Keep the outline and bright details of full-colour emoji so a square
  // glyph with an opaque background doesn't become a solid block.
  const rgba=ctx.getImageData(0,0,384,72).data;
  for(let y=0;y<24;y++)for(let x=0;x<128;x++){
   let coverage=0;
   for(let p=4*(y*3*384+x*3)+3,end=p+3*384*4;p<end;p+=384*4)
    coverage+=rgba[p]+rgba[p+4]+rgba[p+8];
   if(coverage<9*90)continue;
   const i=4*((y*3+1)*384+x*3+1);
   if(rgba[i]+2*rgba[i+1]+rgba[i+2]<4*115 && x>0 && x<127 && y>0 && y<23 &&
      Math.min(rgba[i+3-12],rgba[i+3+12],rgba[i+3-384*12],rgba[i+3+384*12])>128)continue;
   payload[192+y*16+(x>>3)]|=128>>(x&7);
  }
 }
 view.setUint32(0,payload.length,true);
 view.setUint32(4,crc32(payload),true);
 return bytes;
}
