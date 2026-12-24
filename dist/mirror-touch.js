// A recorded frame is already reflected. Move the glass in whole pixels,
// never through the elastic field used for paint in Free play.
import {mirrorForces} from './symmetry.js';

const size=240;
const limit=(x,n)=>Math.max(-n,Math.min(n,x));
const round=x=>Math.sign(x)*Math.round(Math.abs(x));

function tile(i,delta,side){
 const cell=Math.floor(i/side),start=cell*side;
 const k=i-start+(cell%2?delta:-delta);
 return start+(k<0?-1-k:k>=side?2*side-1-k:k);
}

// Only the Folds selector needs a new projection. Reflect the unchanged
// lengths of the original exposure. Cache the lookup until the next change.
function refold(count,original){
 // A tighter mirror splits the old wedge into several rigid reflected
 // panes. Keep all of them so a sparse mark outside the first stays visible.
 const bands=Math.ceil(count/original),period=2*Math.PI/count;
 const map=new Uint16Array(size*size*bands);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x-119.5,v=y-119.5,r=Math.hypot(u,v),a=Math.atan2(v,u);
  if(r>=120)continue;
  const wedge=Math.abs(a-period*Math.round(a/period));
  for(let k=0;k<bands;k++){
   const angle=k*period*.5+(k%2?period*.5-wedge:wedge);
   if(k&&angle>Math.PI/original)continue;
   map[(y*size+x)*bands+k]=Math.floor(120+r*Math.sin(angle))*size+Math.floor(120+r*Math.cos(angle));
  }
 }
 return {map,bands,count,original};
}

export function makeMirrorTouch(output){
 const columns=new Uint8Array(size);
 let image,dest,lookup,point,last,released,down,x,y,stamp;
 function reset(){
  point=last=stamp=null;released=-Infinity;down=false;x=y=0;
 }
 reset();
 function start(p){point=last=p;down=true;}
 function move(p){if(down)point=p;}
 function end(now,cancelled){down=false;released=cancelled?-Infinity:now;}
 function draw(src,now,mode,grid,count,original){
  const [carry,spring]=mirrorForces[mode];
  const dt=stamp===null?.064:Math.min(.12,Math.max(0,now-stamp)*.001);
  const press=down||now-released<100;
  const gain=carry/128,rise=1-Math.exp(-dt*spring*(press?1:.56));
  const tx=press?(.12*(point.x-120)+.55*limit(point.x-last.x,30))*gain:0;
  const ty=press?(.12*(point.y-120)+.55*limit(point.y-last.y,30))*gain:0;
  x+=(tx-x)*rise;y+=(ty-y)*rise;
  if(!down&&now-released>1200)x=y=0;
  stamp=now;last=point;
  let dx=round(limit(x,16)/grid),dy=round(limit(y,16)/grid);
  if(!dx&&!dy&&grid>1&&Math.max(Math.abs(x),Math.abs(y))>=.5){
   if(Math.abs(x)>Math.abs(y))dx=Math.sign(x);else dy=Math.sign(y);
  }
  if(!count&&grid===1){
   if(dx||dy){output.fillStyle='#000';output.fillRect(0,0,size,size);}
   output.drawImage(src.canvas,dx,dy);
   return;
  }
  if(!count&&!dx&&!dy){output.drawImage(src.canvas,0,0);return;}
  if(!image){image=output.createImageData(size,size);dest=new Uint32Array(image.data.buffer);}
  const data=new Uint32Array(src.getImageData(0,0,size,size).data.buffer);
  if(count){
   if(lookup?.count!==count||lookup.original!==original)lookup=refold(count,original);
   const {bands,map}=lookup;
   dest.fill(0xff000000);
   for(let j=Math.max(0,dy);j<Math.min(size,size+dy);j++)
    for(let i=Math.max(0,dx);i<Math.min(size,size+dx);i++){
     const start=((j-dy)*size+i-dx)*bands;
     if(!map[start])continue;
     let colour=data[map[start]];
     for(let k=1;k<bands&&!(colour&0xf8fcf8);k++)
      if(map[start+k])colour=data[map[start+k]];
     dest[j*size+i]=colour;
    }
  }else{
   const side=size/grid;
   for(let i=0;i<size;i++)columns[i]=tile(i,dx,side);
   for(let j=0;j<size;j++){
    const row=tile(j,dy,side)*size;
    for(let i=0;i<size;i++)dest[j*size+i]=data[row+columns[i]];
   }
  }
  output.putImageData(image,0,0);
 }
 return {reset,start,move,end,draw};
}
