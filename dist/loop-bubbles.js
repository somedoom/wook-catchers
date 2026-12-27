import {irisInput} from './iris.js';

// Capture the same visible film coverage as liquid-optics. The identity
// survives reflected copies, clip transitions and the closing simulation.
const ids=new WeakMap();
let serial=0;
export function filmId(b){
 const key=b.key??b;
 if(!ids.has(key))ids.set(key,serial=serial%65535+1);
 return ids.get(key);
}
const width=240,area=width*width;
const mask=new Uint16Array(area),back=new Uint16Array(area);
const runs=new Uint8Array(8*960);
function pack(){
 // Prefer exact silhouettes. On busy frames coarsen the background
 // samples first and only then reduce the mask resolution.
 for(const step of [1,2,3,4,5,6,8]){
  let n=0;
  const maxLength=step===1?7:step*7;
  for(let y=0;y<240&&n<runs.length;y+=step){
   for(let x=0;x<240&&n<runs.length;){
    const at=(y+(step>>1))*240+x+(step>>1),id=mask[at];
    if(!id){x+=step;continue;}
    let w=step;
    while(x+w<240&&w<maxLength&&mask[at+w]===id)w+=step;
    const col=back[at+(w>>1)-(step>>1)];
    runs[n++]=id;runs[n++]=id>>8;runs[n++]=x;runs[n++]=y;
    runs[n++]=w;runs[n++]=step;runs[n++]=col;runs[n++]=col>>8;
    x+=w;
   }
  }
  if(n<runs.length)return n?runs.slice(0,n):undefined;
 }
}
function eyeIndex(x,y,shape,mode,source){
 const p=irisInput(x+.5,y+.5,shape,mode,true);
 if(!p)return -1;
 const u=p.x-120,v=p.y-120,n=mode===15||mode===17?3:mode===19?4:1;
 for(let k=n-1;k>=0;k--){
  const a=k*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a);
  const j=Math.floor(120+v*c-u*s)*240+Math.floor(120+u*c+v*s);
  if(source[j])return j;
 }
 return -1;
}
// Sealed Prism bloom rings retain their own full-size frozen film spans.
// Reproject each ring from that original, just like its colour layer.
export function bloomFilms(rings){
 if(!rings.some(r=>r.films))return;
 mask.fill(0);
 for(const {films:f,scale} of rings){
  if(!f)continue;
  const at=x=>Math.round(120+(x-120)*scale);
  for(let k=0;k<f.length;k+=8){
   const left=at(f[k+2]),right=at(f[k+2]+f[k+4]),bottom=at(f[k+3]+f[k+5]);
   for(let y=at(f[k+3]);y<bottom;y++){
    const i=y*240;
    mask.fill(f[k]+256*f[k+1],i+left,i+right);
    back.fill(f[k+6]+256*f[k+7],i+left,i+right);
   }
  }
 }
 return pack();
}
// Pixel melt fragments a single soap film into many moving patches. Retain
// the ID from the original patch, even after the grains have separated.
export function grainFilms(pose){
 if(!pose?.bank?.hasFilms)return;
 const {bank,points}=pose;
 mask.fill(0);back.fill(0);
 for(let k=0;k<points.length;k+=7){
  const id=bank.seeds[k/7].film;
  if(!id||points[k+6]<.05)continue;
  const x=Math.floor(points[k]),y=Math.floor(points[k+1]);
  if(x<0||x>239||y<0||y>239)continue;
  for(let j=Math.max(0,y-2);j<=Math.min(239,y+2);j++)
   mask.fill(id,j*240+Math.max(0,x-2),j*240+Math.min(240,x+3));
 }
 return pack();
}
// Cross-mode loop closures transport individual parcels of paint. Transfer
// identity and reveal colour with the parcel, including its four splats.
export function filmPixels(runs){
 if(!runs?.length)return;
 const pixels=new Uint32Array(area);
 for(let k=0;k<runs.length;k+=8){
  const x=runs[k+2],y=runs[k+3],w=runs[k+4],h=runs[k+5];
  const value=runs[k]|runs[k+1]<<8|runs[k+6]<<16|runs[k+7]<<24;
  for(let j=y;j<y+h;j++)pixels.fill(value,j*240+x,j*240+x+w);
 }
 return pixels;
}
export function parcelFilms(pixels){
 if(!pixels)return;
 for(let i=0;i<area;i++){mask[i]=pixels[i];back[i]=pixels[i]>>>16;}
 return pack();
}
export function captureFilms(pigment,mode,warp,eye){
 const source=pigment.filmIds,rgba=pigment.filmUnder;
 if(!source||!rgba||mode===9)return;
 mask.fill(0);
 const plain=mode===20||mode===3;
 for(let i=0;i<area;i++){
  let j=i;
  if(eye)j=eyeIndex(i%240,i/240|0,eye,mode,source);
  else if(!plain)j=warp.sourcePixel[i];
  const id=source[j];
  if(!id)continue;
  mask[i]=id;
  const k=j*4,a=rgba[k+3]/255;
  back[i]=((rgba[k]*a&248)<<8)|((rgba[k+1]*a&252)<<3)|(rgba[k+2]*a>>3);
 }
 return pack();
}

// Optional APP15 immediately after JPEG SOI. A legacy decoder skips
// this segment. The normal WT02 size bound and packet CRC include it.
export function withFilms(jpeg,spans){
 if(!spans?.length)return jpeg;
 const len=6+spans.length,out=new Uint8Array(jpeg.length+len+2);
 out.set([255,216,255,239,len>>8,len,87,66,80,49]);
 out.set(spans,10);out.set(jpeg.subarray(2),10+spans.length);
 return out;
}

export function createPops(){
 const removed=new Set();
 let cycle=0,layer;
 function hit(spans,{x,y}){
  if(!spans)return;
  let best=17,picked;
  for(let i=0;i<spans.length;i+=8){
   const id=spans[i]+256*spans[i+1];
   if(removed.has(id))continue;
   const u=spans[i+2],v=spans[i+3];
   const dx=Math.max(0,u-x,x-u-spans[i+4]+1),dy=Math.max(0,v-y,y-v-spans[i+5]+1);
   const d=dx*dx+dy*dy;
   if(d<best){best=d;picked=id;if(!best)break;}
  }
  return picked;
 }
 function draw(canvas,spans){
  if(!spans||!removed.size)return canvas;
  if(!layer){
   const c=document.createElement('canvas');c.width=c.height=240;
   layer=c.getContext('2d');
  }
  layer.drawImage(canvas,0,0);
  for(let i=0;i<spans.length;i+=8){
   if(!removed.has(spans[i]+256*spans[i+1]))continue;
   const c=spans[i+6]+256*spans[i+7];
   layer.fillStyle='rgb('+(c>>11<<3)+' '+(c>>5&63)*4+' '+(c&31)*8+')';
   layer.fillRect(spans[i+2],spans[i+3],spans[i+4],spans[i+5]);
  }
  return layer.canvas;
 }
 return {hit,draw,removed,pop(id){if(id)removed.add(id);},
  reset(){removed.clear();cycle=0;},
  advance(next){if(next!==cycle){removed.clear();cycle=next;return true;}return false;}};
}
