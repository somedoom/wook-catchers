// Keep the original exposure. Mirror pairs hinge around a fixed centre.
// Tiles glide in opposite directions inside their own cells.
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

// Each half-wedge turns as a rigid sheet. Cache its direction on a fold
// change and leave the corners outside the visible circle untouched.
function polarities(count){
 const sign=new Int8Array(size*size);
 for(let j=120;j<size;j++)for(let i=120;i<size;i++){
  const u=i-119.5,v=j-119.5;
  if(u*u+v*v>=14400)continue;
  const k=Math.ceil(Math.atan2(v,u)*count/Math.PI)-1;
  const side=k%2?-1:1;
  sign[j*size+i]=sign[(239-j)*size+239-i]=side;
  sign[(239-j)*size+i]=sign[j*size+239-i]=-side;
 }
 return sign;
}

export function makeMirrorTouch(output){
 const columns=new Uint8Array(size);
 let image,dest,lookup,point,origin,moved,down,x,y,stamp;
 let gesture,amount,since,painted,sign,folds;
 let gridSeen,shiftX,shiftY,source,cosine,sinus;
 function reset(){
  gridSeen=shiftX=shiftY=0;source=null;cosine=1;sinus=0;
  point=origin=stamp=null;moved=since=-Infinity;down=false;painted=false;
  x=y=amount=gesture=0;
 }
 reset();
 function start(p,now){
  point=origin=p;since=now;moved=-Infinity;down=true;painted=false;
  x=y=amount=gesture=0;
 }
 function move(p,now,radial){
  if(!down)return;
  const dx=p.x-point.x,dy=p.y-point.y;
  if(dx*dx+dy*dy<1)return;
  moved=now;
  if(radial){
   const u=point.x-120,v=point.y-120;
   const r=Math.hypot(u,v);
   // Clamp at each sample so the first reverse motion opens the fold.
   gesture=limit(gesture+(r-Math.hypot(u+dx,v+dy))/88+(u*dy-v*dx)/(Math.max(r,24)*155),.94);
  }
  point=p;
 }
 function end(now,cancelled){
  // A complete flick may arrive between frames. Keep the tap visible
  // when the radial and tangential contributions almost cancel.
  if(!painted&&Math.abs(gesture)<.16)gesture=gesture<0?-.16:.16;
  down=false;
  if(cancelled)since=-Infinity;
 }
 function draw(src,now,mode,grid,count,original){
  const elapsed=stamp===null?.064:Math.max(0,now-stamp)*.001;
  const dt=Math.min(.12,elapsed);
  stamp=now;painted=true;
  source=null;gridSeen=mode==='tiles'?grid:0;cosine=1;sinus=0;
  let dx=0,dy=0;
  if(mode==='tiles'){
   const [carry,spring]=mirrorForces.tiles;
   const press=down||now-since<100;
   const gain=carry/128,rise=down&&now-moved>=100?1:1-Math.exp(-(press?dt:elapsed*.56)*spring);
   const tap=!down&&moved===-Infinity&&gesture!==0;
   const tx=press?limit((tap?.12*(point.x-120):.55*(point.x-origin.x))*gain,16):0;
   const ty=press?limit((tap?.12*(point.y-120):.55*(point.y-origin.y))*gain,16):0;
   x+=(tx-x)*rise;y+=(ty-y)*rise;
   dx=round(x/grid);dy=round(y/grid);
   if(!dx&&!dy&&grid>1&&Math.max(Math.abs(x),Math.abs(y))>=.5){
    if(Math.abs(x)>Math.abs(y))dx=Math.sign(x);else dy=Math.sign(y);
   }
   shiftX=dx;shiftY=dy;
   if(grid===1||!dx&&!dy){
    if(dx||dy){output.fillStyle='#000';output.fillRect(0,0,size,size);}
    output.drawImage(src.canvas,dx,dy);
    return;
   }
  }else{
   const press=down||now-since<100;
   const goal=press?gesture*(mode==='crystal'?.78:1):0;
   amount+=(goal-amount)*(1-Math.exp(press?-dt/.044:-elapsed/.18));
   if((down&&now-moved>=100)||Math.abs(goal-amount)<.002)amount=goal;
   if(!count&&!amount){output.drawImage(src.canvas,0,0);return;}
  }
  if(!image){image=output.createImageData(size,size);dest=new Uint32Array(image.data.buffer);}
  const data=new Uint32Array(src.getImageData(0,0,size,size).data.buffer);
  if(mode==='tiles'){
   const side=size/grid;
   for(let i=0;i<size;i++)columns[i]=tile(i,dx,side);
   for(let j=0;j<size;j++){
    const row=tile(j,dy,side)*size;
    for(let i=0;i<size;i++)dest[j*size+i]=data[row+columns[i]];
   }
  }else{
   const n=count||original;
   if(folds!==n){sign=polarities(n);folds=n;}
   if(count&&(lookup?.count!==count||lookup.original!==original))lookup=refold(count,original);
   const angle=amount*Math.PI/n;
   cosine=Math.cos(angle);sinus=Math.sin(angle);
   if(count)source=data;
   for(let j=0,p=0;j<size;j++)for(let i=0;i<size;i++,p++)dest[p]=data[reflected(i,j,p)];
  }
  output.putImageData(image,0,0);
 }
 // Rendering and hit-testing share the exact texel, including hidden panes
 // uncovered when the user chooses a different replay fold count.
 function reflected(i,j,p){
  if(!sign?.[p])return p;
  const u=i-119.5,v=j-119.5,sine=sinus*sign[p];
  let a=Math.floor(120+u*cosine+v*sine),b=Math.floor(120+v*cosine-u*sine);
  const ax=a-119.5,by=b-119.5;
  if(ax*ax+by*by>=14400){
   if(Math.abs(ax)>Math.abs(by))a-=Math.sign(ax);else b-=Math.sign(by);
  }
  const at=b*size+a;
  if(!source)return at;
  const {bands,map}=lookup,start=at*bands;
  let index=map[start];
  for(let k=1;k<bands&&!(source[index]&0xf8fcf8);k++)
   if(map[start+k])index=map[start+k];
  return index;
 }
 function sourcePoint(p){
  const i=Math.min(239,Math.max(0,Math.floor(p.x))),j=Math.min(239,Math.max(0,Math.floor(p.y)));
  if(gridSeen===1)return {x:i-shiftX,y:j-shiftY};
  if(gridSeen)return {x:tile(i,shiftX,size/gridSeen),y:tile(j,shiftY,size/gridSeen)};
  const at=reflected(i,j,j*size+i);
  return {x:at%size,y:Math.floor(at/size)};
 }
 return {reset,start,move,end,draw,sourcePoint};
}
