import {layerPixels,makeIllumination} from './illumination.js';
import {makeGrainLight} from './grain-light.js';
import {capacity,makeBed} from './grain-bed.js';
import {response} from './material-touch.js';

const {abs,sin,cos,hypot,atan2,floor,min,max,sqrt,round,PI}=Math;
const tile=5,side=240/tile,fields=7;
const clamp=t=>max(0,min(1,t));
const ease=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
const spin=(a,b,t)=>a+atan2(sin(b-a),cos(b-a))*t;
export const meltDuration=3200;
function sheet(width,height){
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 return canvas.getContext('2d');
}
// Pack each frozen patch and a bevelled rice kernel side by side. A take
// shares the atlas across frames, including frames in the closing motion.
const atlasSheet=()=>sheet(64*28,Math.ceil(capacity/64)*12);
function atlas(lit){
 return {art:lit?null:atlasSheet(),seeds:[],frozen:new Uint8ClampedArray(capacity*tile*tile*4)};
}
function drawSeed(a,{srcX,srcY,red,green,blue}){
 const tint=(gain,light)=>'rgb('+[red,green,blue].map(v=>round(v*gain+light)).join(' ')+')';
 const grad=a.createLinearGradient(0,srcY+1,0,srcY+11);
 grad.addColorStop(0,tint(.70,12));grad.addColorStop(.26,tint(1.06,67));
 grad.addColorStop(.53,tint(1.08,2));grad.addColorStop(1,tint(.37,0));
 a.fillStyle=grad;a.beginPath();a.ellipse(srcX+17,srcY+6,9.8,5,0,0,PI*2);a.fill();
}
// The lit bed samples frozen patches directly. Only create the classic
// gradient atlas for a lit painting if the artist switches lighting.
function classicArt(bank){
 if(!bank.art){
  const a=bank.art=atlasSheet(),image=a.createImageData(tile,tile);
  for(let i=0;i<bank.seeds.length;i++){
   const seed=bank.seeds[i],base=i*tile*tile*4;
   image.data.set(bank.frozen.subarray(base,base+tile*tile*4));
   a.putImageData(image,seed.srcX,seed.srcY);
   drawSeed(a,seed);
  }
 }
 return bank.art.canvas;
}
function seed(bank,raw,px,py,pixels,ids){
 let mass=0,r=0,g=0,b=0,id=0,peak=0;
 for(let y=py;y<py+tile;y++)for(let x=px;x<px+tile;x++){
  const i=(y*240+x)*4,w=pixels[i+3];
  mass+=w;r+=pixels[i]*w;g+=pixels[i+1]*w;b+=pixels[i+2]*w;
  if(w>peak){peak=w;id=ids[i/4];}
 }
 if(mass<85)return;
 const i=bank.seeds.length,srcX=i%64*28,srcY=(i>>6)*12;
 const a=bank.art;
 if(a)a.drawImage(raw,px,py,tile,tile,srcX,srcY,tile,tile);
 for(let row=0;row<tile;row++){
  const base=((py+row)*240+px)*4;
  bank.frozen.set(pixels.subarray(base,base+tile*4),(i*tile+row)*tile*4);
 }
 const [speed,lift,drift]=response(id);
 const alpha=sqrt(mass/(tile*tile*255));
 const noise=.5+.5*sin(i*61.7+px*9.3+py);
 const rad=1.03+.36*alpha+.08*noise,half=.88+noise*.42+.15*alpha;
 const grain={id,srcX,srcY,red:r/mass,green:g/mass,blue:b/mass,r:rad,half,x:px+tile/2,y:py+tile/2,noise,
  drag:.995-.02*max(0,lift)-.006*drift,slip:.76+.135*speed,
  alpha};
 if(a)drawSeed(a,grain);
 bank.seeds.push(grain);
 return grain;
}
// Pixel melt moves the grains after the original paint has been sampled.
// Export from their final positions, including grains on the closing path.
export function grainResponse({bank,points}){
 const seeds=bank.seeds;
 if(!points.length)return response(-1);
 const first=seeds[0].id;
 let mixed=false;
 for(let j=0;j<points.length;j+=fields)if(seeds[j/fields].id!==first){mixed=true;break;}
 if(!mixed)return response(first);
 const sums=new Float32Array(40*40*4),map=new Uint8Array(40*40*3);
 for(let j=0;j<points.length;j+=fields){
  const x=floor(points[j]/6),y=floor(points[j+1]/6);
  if(x<0||y<0||x>=40||y>=40)continue;
  const g=seeds[j/fields],w=g.alpha*points[j+6],k=4*(40*y+x);
  const [travel,lift,drift]=response(g.id);
  sums[k]+=w;sums[k+1]+=travel*w;sums[k+2]+=lift*w;sums[k+3]+=drift*w;
 }
 for(let k=0,i=0;k<sums.length;k+=4,i+=3){
  const w=sums[k]||1;
  map[i]=round(150*sums[k+1]/w);
  map[i+1]=round(120*(1+sums[k+2]/w));
  map[i+2]=round(240*sums[k+3]/w);
 }
 return map;
}
let grainLight;
export function drawGrains(ctx,{bank,points,gravity,illumination},hidden){
 if(illumination){
   grainLight??=makeGrainLight();
   grainLight(ctx,bank,points,gravity,hidden);
   return;
 }
 const art=classicArt(bank);
 ctx.save();
 for(let j=0,i=0;j<points.length;j+=fields,i++){
  const g=bank.seeds[i],x=points[j],y=points[j+1],a=points[j+2],loose=points[j+3],scale=points[j+6];
  if(scale<.01||g.film&&hidden?.has(g.film))continue;
  if(loose<1){
   ctx.setTransform(1,0,0,1,0,0);
   ctx.globalAlpha=1-loose;
   ctx.drawImage(art,g.srcX,g.srcY,tile,tile,x-tile/2,y-tile/2,tile,tile);
  }
  if(loose>0){
   const c=cos(a)*scale,s=sin(a)*scale;
   ctx.setTransform(c,s,-s,c,x,y);
   ctx.globalAlpha=(.35+.65*g.alpha)*loose;
   const w=g.r+g.half;
   ctx.drawImage(art,g.srcX+7,g.srcY+1,20,10,-w,-g.r,2*w,2*g.r);
  }
 }
 ctx.restore();
}

export function makePixelMelt(){
 const bed=makeBed(),pending=[],grains=[];
 const recent=new Map(),popped=new Set();
 let bank,previous,pose,held=false;
 function reset(){
  bank=pose=previous=null;held=false;
  grains.length=pending.length=0;recent.clear();popped.clear();bed.reset();
 }
 reset();
 function deposit(x,y,radius,now){pending.push({x,y,radius,now});}
 function sample(layer,ids,films){
  const pixels=(layer[layerPixels]||layer.getContext('2d').getImageData(0,0,240,240)).data;
  for(const {x,y,radius,now} of pending){
   for(let row=max(0,floor((y-radius)/tile));row<min(side,(y+radius)/tile);row++)
    for(let col=max(0,floor((x-radius)/tile));col<min(side,(x+radius)/tile);col++){
     if(grains.length===capacity)return;
     const key=row*side+col,px=col*tile,py=row*tile;
     const u=px+tile/2,v=py+tile/2;
     if(hypot(u-120,v-120)>118||hypot(u-x,v-y)>radius)continue;
     const old=recent.get(key);
     if(old&&(old.index<0||now-old.born<1050))continue;
     const g=seed(bank,layer,px,py,pixels,ids);
     if(!g)continue;
     if(films){
      for(let i=0;i<25&&!g.film;i++)g.film=films[(py+Math.floor(i/5))*240+px+i%5];
      if(g.film)bank.hasFilms=true;
     }
     const p={g,x:u,y:v,angle:g.noise*PI,born:now,index:-1,loose:0,vx:0,vy:0};
     grains.push(p);recent.set(key,p);
    }
  }
 }
 function reform(on,now){
  held=on;bed.reset();
  for(const p of grains){
   p.index=!on&&p.start&&p.loose>0?bed.put(p.g,p.x,p.y,p.angle):-1;
   p.start=on?{x:p.x,y:p.y,a:p.angle,loose:p.loose}:null;
   p.born=now;
  }
 }
 function draw(ctx,layer,now,ids,gravity,films,gesture){
  bank??=atlas(gesture?.illumination);
  if(pending.length){sample(layer,ids,films);pending.length=0;}
  const dt=previous===null?0:(now-previous)/1000;
  previous=now;
  bed.advance(dt,gravity);
  const points=new Float32Array(fields*grains.length);
  let k=0;
  for(const p of grains){
   const {g,start}=p;
   if(held&&start){
    const f=ease(clamp((now-p.born-g.noise*230)/740));
    p.x=mix(start.x,g.x,f);p.y=mix(start.y,g.y,f);
    p.angle=start.a+f*PI;p.loose=start.loose*(1-ease(clamp((f-.82)/.18)));
    p.vx=p.vy=0;
   }else if(!held){
    const height=(g.x-120)*gravity.x+(g.y-120)*gravity.y;
    const age=now-p.born-590+height*1.45-g.noise*290;
    if(p.index<0){
     p.loose=max(p.loose,ease(clamp(age/150)));
     if(age>=150)p.index=bed.put(g,p.x,p.y,p.angle,(g.noise-.5)*12,0);
    }
    if(p.index>=0){bed.read(p.index,p);p.loose=1;}
   }
   points[k++]=p.x;points[k++]=p.y;points[k++]=p.angle;points[k++]=p.loose;
   points[k++]=p.vx;points[k++]=p.vy;points[k++]=g.film&&popped.has(g.film)?0:1;
  }
  pose={bank,points,gravity:{...gravity},illumination:!!gesture?.illumination};
  drawGrains(ctx,pose);
 }
 function pick(p){
  if(!bank?.hasFilms)return;
  for(let i=grains.length-1;i>=0;i--){
   const {g,x,y}=grains[i];
   if(g.film&&!popped.has(g.film)&&(p.x-x)**2+(p.y-y)**2<=36)return g.film;
  }
 }
 return {reset,deposit,reform,draw,pick,pop(id){popped.add(id);},get needsLayer(){return pending.length>0;},get pose(){return pose;},get held(){return held;},get full(){return grains.length>=capacity;}};
}

// Continue the measured velocity at both ends. Settled grains travel along
// the bowl instead of taking a chord through the air. Excess grains drain
// through the low edge in waves, leaving the exact opening population.
function joinGrains(last,first,t,seconds){
 const a=last.points,b=first.points,points=new Float32Array(a.length);
 const s=ease(t),gravity=last.gravity;
 const down=atan2(gravity.y,gravity.x);
 for(let k=0;k<a.length;k+=fields){
  const g=last.bank.seeds[k/fields];
  const x=a[k],y=a[k+1],angle=a[k+2],loose=a[k+3];
  const extra=k>=b.length;
  const r=hypot(x-120,y-120),start=atan2(y-120,x-120);
  const end=extra?down+(g.noise-.5)*1.3:atan2(b[k+1]-120,b[k]-120);
  const finalR=extra?127:hypot(b[k]-120,b[k+1]-120);
  const u=extra?clamp((t-.22*g.noise)/.76):t,v=ease(u);
  const phase=spin(start,end,v),radius=mix(r,finalR,v);
  const tx=extra?120+finalR*cos(end):b[k],ty=extra?120+finalR*sin(end):b[k+1];
  const rim=clamp((min(r,finalR)-57)/44);
  const tangent=seconds*u*(1-u);
  let px=mix(mix(x,tx,v),120+radius*cos(phase),rim)+tangent*(a[k+4]*(1-u)-(extra?0:b[k+4])*u);
  let py=mix(mix(y,ty,v),120+radius*sin(phase),rim)+tangent*(a[k+5]*(1-u)-(extra?0:b[k+5])*u);
  const d=hypot(px-120,py-120);
  if(!extra&&d>119){px=120+(px-120)*119/d;py=120+(py-120)*119/d;}
  points[k]=px;points[k+1]=py;
  points[k+2]=extra?angle+v*PI:spin(angle,b[k+2],s);
  const looseEnd=extra?1:b[k+3];
  points[k+3]=mix(loose,looseEnd,ease(clamp((v-(looseEnd>loose?0:.72))/.28)));
  points[k+6]=extra?clamp((125-d)/7):1;
 }
 return {bank:last.bank,points,gravity,illumination:last.illumination};
}

function loadBed(bed,{bank,points:p}){
 for(let k=0;k<p.length;k+=fields)bed.put(bank.seeds[k/fields],p[k],p[k+1],p[k+2],p[k+4],p[k+5]);
}
export function makeGrainReturn(last,first,seconds){
 const bed=makeBed(),body={};
 loadBed(bed,last);
 let previous=0;
 return t=>{
  const frame=joinGrains(last,first,t,seconds),p=frame.points;
  const roll=ease(clamp(t*2.8)),lock=ease(clamp((t-.42)/.58));
  const gravity={x:mix(last.gravity.x,first.gravity.x,roll),y:mix(last.gravity.y,first.gravity.y,roll)};
  bed.advance((t-previous)*seconds,gravity,{points:p,gain:.001+.021*lock});
  previous=t;
  for(let k=0;k<p.length;k+=fields){
   bed.read(2*k/fields,body);
   // Grain paths become exact only as they settle or reattach to art.
   const blend=1-(1-lock)*p[k+3];
   p[k]=mix(body.x,p[k],blend);p[k+1]=mix(body.y,p[k+1],blend);
   p[k+2]=spin(body.angle,p[k+2],blend);
   p[k+4]=mix(body.vx,first.points[k+4]||0,lock);
   p[k+5]=mix(body.vy,first.points[k+5]||0,lock);
  }
  frame.gravity=gravity;
  return frame;
 };
}

// A live touch borrows the actual grains in the displayed frame. Keep the
// bed running through wraps, then return each grain to the moving take.
export function makeGrainTouch(output){
 const bed=makeBed(),illuminate=makeIllumination();
 let finger,kick,release,pose,gravity,began,visible;
 function reset(){visible=finger=kick=pose=null;release=-Infinity;bed.reset();}
 function start(p){finger=p;kick=p;release=Infinity;}
 function move(p){if(finger)finger=p;}
 function end(t){finger=null;release=t;}
 function draw(now,elapsed,frame,sensor,hidden){
  visible=frame;
  if(sensor)release=Infinity;
  else if(!finger&&release===Infinity)release=now;
  if(!frame||now-release>1250||pose&&pose.bank!==frame.bank){
   if(pose){pose=null;bed.reset();}
   if(!frame||!sensor&&!finger&&!kick)return false;
  }
  if(!pose){
   pose=frame;gravity=pose.gravity;
   began=now;loadBed(bed,pose);
  }
  if(kick){bed.nudge(kick.x,kick.y,105);kick=null;}
  if(finger){
   const x=finger.x-120,y=finger.y-120,m=max(72,hypot(x,y));
   gravity={x:x/m,y:y/m};
  }else if(sensor)gravity=sensor;
  bed.advance(elapsed/1000,gravity);
  const p=new Float32Array(pose.points),body={};
  for(let k=0;k<p.length;k+=fields){
   bed.read(2*k/fields,body);
   p[k]=body.x;p[k+1]=body.y;p[k+2]=body.angle;p[k+3]=mix(p[k+3],1,clamp((now-began)/135));
   p[k+4]=body.vx;p[k+5]=body.vy;
  }
  const live={bank:pose.bank,points:p,gravity,illumination:pose.illumination};
  const u=clamp((now-release-240)/1010);
  // On release the recorded population may have grown since contact.
  let shown=live;
  if(u>0)shown=p.length>=frame.points.length?joinGrains(live,frame,u,1):joinGrains(frame,live,1-u,1);
  output.fillStyle='black';output.fillRect(0,0,240,240);
  visible=shown;drawGrains(output,shown,hidden);
  if(shown.illumination)illuminate(output,9);
  return true;
 }
 reset();
 function hit(p,hidden){
  if(!visible?.bank?.hasFilms)return;
  const {bank,points}=visible;
  for(let k=points.length-7;k>=0;k-=7){
   const id=bank.seeds[k/7].film;
   if(id&&!hidden.has(id)&&points[k+6]>.05&&(p.x-points[k])**2+(p.y-points[k+1])**2<=36)return id;
  }
 }
 return {reset,start,move,end,draw,hit};
}
