import {mirrorForces} from './symmetry.js';
// WT02 travels inside each LOOP1 packet. The JPEG stays independently
// decodable. Existing command and checkpoint WOOK streams never pass here.
import {crc32} from './loop-files.js';
import {grainResponse} from './pixel-melt.js';
import {response} from './material-touch.js';
import {defaultGrid,foldCounts,mirrorGrids} from './touch-controls.js';

// Geometry, radius, radial pull, curl, lift, drag, spring, beat, tilt.
// Keep the public mode IDs in order, including the retired shelf entries.
const programs=[
 [1, 93,-46, 40,  0,...mirrorForces.kaleidoscope,175, 89], // Kaleidoscope
 [0, 44, 18,  0, -5,202, 8, 57, 76], // Oil paint
 [0, 82,-92,  0,  0, 64,20,202,101], // Ripple pool
 [3,104, 48, 93,  0,124,11,177,142], // Vortex
 [4, 84,-66, 29,  9,110,12,182, 90], // Prism bloom
 [5, 75,-64, 18,  7,118,17,152, 92], // Particle iris
 [6, 57, 32,  9, 68,123, 9,106,161], // Lava lamp
 [2, 64,-36,  0,  0,...mirrorForces.tiles,144,122], // Mirror tiles
 [0, 44,-30, 31,  0,143,24,178, 84], // Neon weave
 [6, 76,-32,  4,-40,162,12,138,228], // Pixel melt
 [0, 67, 18, 14, 58,142,11,130,114], // Aurora
 [3, 89, 54,-55,  0, 99,13,152, 89], // Spiral shell
 [0, 50,-22, 19,  4,174,16,133,104], // Moire silk
 [1, 68, 48,-18,  0,...mirrorForces.crystal,194,148], // Crystal cave
 [7, 97,-80, 32, 16,133,17,233,103], // Solar flare
 [5, 78,-28,  0,  0, 95,15, 81,111], // Glass eye
 [5, 64, 33,  0,  0,141,19,112,137], // Feline gaze
 [5, 48,-48, 10,  0, 86,17,129,111], // Compound eye
 [5, 76,-73, 50,  9,156,13,188,113], // Stardust eye
 [5, 94, 27,-49,  0,109,12,142, 94], // Oracle eye
 [0, 65, 40,  0,  0,142,14,128,128]  // Free play
];

export function compileMotion({mode,fold,grid=defaultGrid,scatter=1},profile){
 const forces=programs[mode].slice();
 if(mode===5)forces[2]=Math.round(-64*scatter);
 const field=profile??response(-1);
 const out=new Uint8Array(field.length+18);
 if(field.length===3){
  const [speed,lift,drift]=field;
  out.set([Math.round(150*speed),Math.round(120*(lift+1)),Math.round(240*drift)]);
 }else out.set(field);
 out.set([mode,fold,grid,...forces,field.length&255,field.length>>8,87,84,48,50],field.length);
 return out;
}

// Match Studio replay's choice at a clip seam, including ties. Keep the
// resulting bytes with the timeline so IndexedDB needs no live WeakMaps.
export function captureMotion(timeline,modes,responses){
 for(const frame of timeline){
  const key=frame.t>.5?frame.b:frame.a;
  const meta=modes.get(key);
  const field=meta.mode===9 && meta.pose?.bank?grainResponse(meta.pose):responses.get(key);
  frame.motion=compileMotion(meta,field);
  if(meta.films)frame.films=meta.films;
 }
}

export const maxBytes=6*1024*1024, maxFrame=32768, maxFrames=720;
export const loopHeader=n=>new TextEncoder().encode('LOOP1 '+String(n).padStart(3,'0')+'\n');
export function packet(jpeg,motion){
 const n=jpeg.length+(motion?.length??0);
 if(n>maxFrame)throw Error('A frame exceeds 32 KiB. Try a simpler loop.');
 const out=new Uint8Array(n+8),view=new DataView(out.buffer);
 out.set(jpeg,8);
 if(motion)out.set(motion,8+jpeg.length);
 view.setUint32(0,n,true);
 view.setUint32(4,crc32(out.subarray(8)),true);
 return out;
}

function requireValid(ok){
 if(!ok)throw Error('Invalid Pendant .bin. Choose a complete file exported by Studio.');
}

// Accept only the single-scan baseline JPEG produced by the 240 px export.
// Walk length-delimited segments so a marker inside a table cannot end it.
function checkJPEG(data){
 const view=new DataView(data.buffer,data.byteOffset,data.length);
 requireValid(data.length>=4 && view.getUint16(0)===0xffd8);
 let frame=false,quant=false,huffman=false;
 for(let i=2;i+4<=data.length;){
  requireValid(data[i]===255);
  const tag=data[i+1],len=view.getUint16(i+2),end=i+2+len;
  requireValid(len>=2 && end<=data.length);
  if(i===2&&tag===0xef&&end>=10&&view.getUint32(6)===0x57425031){
   requireValid(len>=6&&(len-6)%8===0);
   let area=0;
   for(let j=10;j<end;j+=8){
    const w=data[j+4],h=data[j+5];
    area+=w*h;
    requireValid(view.getUint16(j)!==0&&w&&h&&data[j+2]+w<=240&&data[j+3]+h<=240&&area<=57600);
   }
  }
  if(tag===0xc0){
   requireValid(!frame && len===17 && data[i+4]===8 && data[i+9]===3 &&
    view.getUint16(i+5)===240 && view.getUint16(i+7)===240);
   frame=true;
  }else if(tag===0xdb)quant=true;
  else if(tag===0xc4)huffman=true;
  else if(tag===0xda){
   requireValid(frame && quant && huffman && len===12 && data[i+4]===3 && end<data.length-2);
   for(let p=end;p<data.length-2;p++){
    if(data[p]!==255)continue;
    const code=data[++p];
    requireValid(p<data.length-2 && (code===0 || code>=0xd0 && code<=0xd7));
   }
   requireValid(view.getUint16(data.length-2)===0xffd9);
   return;
  }else requireValid(tag===0xdd || tag===0xfe || tag>=0xe0 && tag<=0xef);
  i=end;
 }
 requireValid(false);
}

export function parsePendant(bytes){
 requireValid(bytes instanceof Uint8Array && bytes.length>=10 && bytes.length<=maxBytes+10);
 const header=String.fromCharCode(...bytes.subarray(0,10));
 requireValid(/^LOOP1 [0-9]{3}\n$/.test(header));
 const count=Number(header.slice(6,9));
 requireValid(count>=1 && count<=maxFrames);
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
 let pos=10;
 const packets=[],images=[];
 for(let i=0;i<count;i++){
  requireValid(pos+8<=bytes.length);
  const n=view.getUint32(pos,true),end=pos+8+n;
  requireValid(n>=25 && n<=maxFrame && end<=bytes.length);
  requireValid(view.getUint32(pos+4,true)===crc32(bytes.subarray(pos+8,end)));
  const mode=bytes[end-18],size=view.getUint16(end-6,true);
  requireValid(view.getUint32(end-4)===0x57543032 && (size===3 || size===4800) &&
   size+22<=n && mode<programs.length && foldCounts.includes(bytes[end-17]) &&
   mirrorGrids.includes(bytes[end-16]) && bytes[end-15]===programs[mode][0] &&
   bytes[end-14]>=12 && bytes[end-14]<=120 && bytes[end-9]>=4 && bytes[end-9]<=36);
  const image=bytes.subarray(pos+8,end-18-size);
  checkJPEG(image);
  packets.push(bytes.subarray(pos,end));images.push(image);
  pos=end;
 }
 requireValid(pos===bytes.length);
 return {packets,images};
}
