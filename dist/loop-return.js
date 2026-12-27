import {makeIllumination} from './illumination.js';
import {captureFilms,grainFilms,parcelFilms} from './loop-bubbles.js';
import {FPS,captureFrame} from './loops.js';
import {secondsPerStop} from './material-colour.js';
import {grade} from './colour.js';
import {makePigment} from './pigment.js';
import {makeLiquidOptics} from './liquid-optics.js';
import {createMaterialEffects} from './material-effects.js';
import {makeIrisView,irisGeometry} from './iris.js';
import {particleFrame} from './iris-particles.js';
import {isEye} from './eye-motion.js';
import {makeModeFlow} from './mode-flow.js';
import {makeResponseRecorder} from './material-touch.js';
import {drawGrains,makeGrainReturn} from './pixel-melt.js';
import {transport} from './loop-transport.js';

const {abs,min,max,sin,cos,hypot,PI}=Math,TAU=PI*2;
const mix=(x,y,t)=>x+(y-x)*t;
const ease=t=>t*t*(3-2*t);
const limit=x=>max(0,min(1,x));
const cyclic=(a,b,t,period)=>a+(b-a-period*Math.round((b-a)/period))*t;

// Keep identity across the two samples. Marks and palette ramps are immutable,
// but the palette clock, arm nodes and polyp bends keep changing while drawing.
function snapshot(body){
 const {site,previous,link,...copy}=body;
 copy.key=body;
 copy.previousKey=previous;
 if(body.arms)copy.arms=structuredClone(body.arms);
 if(body.tint?.palette)copy.tint={offset:body.tint.offset,palette:{...body.tint.palette}};
 return copy;
}
export function bookmark(sim,mode,fold,time,beat,gesture,colour,profile,transition){
 const {x,y,dx,dy,focusX,focusY,grid,engagement,held,scatter,eye,illumination,pulse}=gesture;
 const vortex=mode===3&&illumination?gesture.water?.vortexState():null;
 return {...sim.renderCheckpoint(),paint:sim.paint,mode,fold,time,beat,grid,profile,transition,
   x,y,colour:{...colour},hand:{x,y,dx,dy,focusX,focusY,grid,engagement,held,scatter,illumination,pulse,vortex,eye:{...eye}},
   bodies:sim.bodies.map(snapshot),bubbles:sim.bubbles.map(snapshot),bursts:sim.bursts.map(snapshot)};
}
function numeric(a,b,t){
 const out={...a};
 for(const key in a)if(typeof a[key]==='number'&&typeof b[key]==='number')out[key]=mix(a[key],b[key],t);
 return out;
}
function pair(last,first){
 const remaining=new Map(first.map(b=>[b.key,b]));
 const paths=last.map(b=>{
  const end=remaining.get(b.key);
  remaining.delete(b.key);
  return [b,end];
 });
 for(const b of remaining.values())paths.push([null,b]);
 return paths;
}
function path(a,b,t,s,seconds,flow){
 const p=a||b,q=b||a;
 const body=numeric(p,q,s);
 const age=(a?t:t-1)*seconds;
 const both=a&&b,travel=both?seconds*t*(1-t):age;
 const push=flow.sample(body.x,body.y);
 // The vortex runs its own water solver during capture. Continue the turn
 // around the centre when connecting its two angular positions.
 if(flow.mode===3){
  const u=body.x-120,v=body.y-120,spin=80/(hypot(u,v)+25);
  push.x=-v*spin;push.y=u*spin;
 }
 // The endpoint tangents continue the simulation instead of reversing it.
 const vx=both?p.vx*(1-t)-q.vx*t:p.vx;
 const vy=both?p.vy*(1-t)-q.vy*t:p.vy;
 const bend=both?sin(PI*t)**2*.16:.18*age*age;
 let dx=travel*vx+bend*push.x,dy=travel*vy+bend*push.y;
 let scale=1;
 if(!both){
  const progress=a?t:1-t;
  const delay=.15+.34*(1+sin(p.phase*13))*.5;
  const retreat=ease(limit((progress-delay)/(.97-delay)));
  scale=1-retreat;
  if(scale<.025)return null;
  body.age=max(0,p.age+age);
  if(p.mat===2||p.mat===17)dy-=34*retreat;
  if(p.mat===19){
   dx+=Math.sign(age)*cos(p.angle)*retreat*52;
   dy+=Math.sign(age)*sin(p.angle)*retreat*52;
   body.beat=p.beat+age*8;
  }
  if(p.mat===20){body.recoil=retreat;dx=dy=0;}
  if(p.mat===10)body.press=retreat;
  if(p.mat===13)body.power*=scale;
  body.r*=scale;
  if(body.size)body.size*=scale;
 }else{
  if(p.axis!==undefined)body.axis=cyclic(p.axis,q.axis,s,PI);
  if(p.angle!==undefined)body.angle=cyclic(p.angle,q.angle,s,TAU);
  if(p.mat===19){
   // Head follows a curved swimming path, tail keeps beating through the join.
   const tangent=6*t*(1-t)/seconds;
   const ux=(q.x-p.x)*tangent+p.vx*(1-t)*(1-3*t)+q.vx*t*(3*t-2);
   const uy=(q.y-p.y)*tangent+p.vy*(1-t)*(1-3*t)+q.vy*t*(3*t-2);
   if(hypot(ux,uy)>2)body.angle=cyclic(body.angle,Math.atan2(uy,ux),sin(PI*t)**.6,TAU);
   body.beat=cyclic(p.beat,q.beat-TAU*seconds,t,TAU)+TAU*seconds*t;
  }
  if(p.tint?.palette){
   const {palette,offset}=p.tint;
   const delta=seconds/secondsPerStop;
   body.tint={offset,palette:{...palette,elapsed:cyclic(palette.elapsed,q.tint.palette.elapsed-delta,s,palette.colours.length)+delta*t}};
  }
 }
 body.x+=dx;body.y+=dy;
 if(p.mat===18){
  for(const key of ['span','height','lip'])body[key]*=scale;
  body.arms=p.arms.map((arm,i)=>({...arm,nodes:arm.nodes.map((n,j)=>{
   const m=q.arms[i].nodes[j],lag=1-.65*j/arm.nodes.length;
   return {x:body.x+(mix(n.x-p.x,m.x-q.x,s)-dx*(1-lag))*scale,
           y:body.y+(mix(n.y-p.y,m.y-q.y,s)-dy*(1-lag))*scale};
  })}));
 }
 if(p.mat===20)body.arms=p.arms.map((arm,i)=>numeric(arm,q.arms[i],s));
 return body;
}

function makeReturnPainter(a,b,seconds,light){
 const bodies=pair(a.bodies,b.bodies),films=pair(a.bubbles,b.bubbles);
 const dye=transport(a,b,true),pigment=makePigment(),optics=makeLiquidOptics();
 const warp=createMaterialEffects(),iris=isEye(a.mode)&&makeIrisView();
 const lightPass=makeIllumination();
 const flow=makeModeFlow(),response=makeResponseRecorder();
 return (ctx,t)=>{
  const s=ease(t),{mode,fold}=a;
  const hand=numeric(a.hand,b.hand,s);
  hand.eye=numeric(a.hand.eye,b.hand.eye,s);
  if(hand.vortex&&b.hand.vortex)hand.vortex=hand.vortex.map((v,i)=>mix(v,b.hand.vortex[i],s));
  const time=a.time+seconds*t+(b.time-a.time-seconds)*s;
  // Solve periodic coordinates on the nearest cycle. A minute of recorded
  // rotation must not be squeezed backwards into a one-second return.
  function phase(rate,period=TAU){
   const delta=rate*seconds;
   return cyclic(rate*a.time,rate*b.time-delta,s,period)+delta*t;
  }
  if(mode===0)hand.optics={spin:phase(.27,TAU/fold),tilt:phase(.68),breathe:phase(1.3)};
  if(mode===13&&a.pose?.shape&&b.pose?.shape)hand.shape=numeric(a.pose.shape,b.pose.shape,s);
  hand.waves={sway:phase(.56),roll:phase(.52),lift:phase(.43),flare:phase(.4),pulse:phase(3.2),
    cave:phase(.31),shine:phase(.42)};
  const cycles=seconds*(a.bpm+b.bpm)/120;
  const beat=cyclic(a.beat,b.beat-cycles,s,1)+seconds*t*mix(a.bpm,b.bpm,t/2)/60;
  flow.set(mode,time,fold,hand);
  const move=([p,q])=>path(p,q,t,s,seconds,flow);
  const sim={bodies:bodies.map(move).filter(Boolean),bubbles:films.map(move).filter(Boolean),
   honey:[],threads:[],bursts:[],clock:cyclic(a.clock,b.clock-seconds,s,TAU/1.65)+seconds*t,
   ink:(height,ids,tints)=>dye(t,height,ids,tints),
   paint:(...args)=>a.paint(...args,sim)};
  const links=new Map(sim.bodies.map(v=>[v.key,v]));
  for(const body of sim.bodies)if(body.previousKey)body.previous=links.get(body.previousKey);
  for(const [end,dt] of [[a,t*seconds],[b,(t-1)*seconds]])for(const burst of end.bursts){
   const age=burst.age+dt;
   if(age>=0&&age<burst.duration)sim.bursts.push({...burst,age});
  }
  const raw=optics(pigment.shade(light,time,sim,fold,mode,true,hand),sim,light,beat,pigment,hand);
  const eye=iris&&irisGeometry(mode,hand.eye,time,hand.held);
  if(eye){
   const rate=mode===16?.9:mode===15?.83:1.7;
   eye.hole+=((mode===5?3:2)*(sin(phase(rate))-sin(time*rate)));
  }
  function draw(target,layer,properties){
   if(eye)iris(target,layer,mode,eye,properties,hand);
   else if(mode===20||mode===3)target.drawImage(layer,0,0);
   else target.drawImage(warp(layer,mode,time,fold,hand,properties),0,0);
  }
  draw(ctx,raw,false);
  if(hand.illumination)lightPass(ctx,mode,time,hand,sim.bodies[0]?.mat,fold);
  const colour=numeric(a.colour,b.colour,s);
  colour.hue=cyclic(a.colour.hue,b.colour.hue,s,360);
  grade(ctx,colour);
  const pose=mode===7?{grid:a.grid}:mode===0?{fold}:warp.pose;
  return {mode,fold,pose,beat,films:captureFilms(pigment,mode,warp,eye),grid:a.grid,scatter:hand.scatter,profile:response(pigment,(target,layer)=>draw(target,layer,true)),
    pupil:eye&&{x:eye.x,y:eye.y},particles:mode===5?particleFrame(sim,eye):null};
 };
}

async function pixels(ctx,blob){
 const bitmap=await createImageBitmap(blob);
 ctx.drawImage(bitmap,0,0);bitmap.close();
 return ctx.getImageData(0,0,240,240).data;
}
function difference(a,b){
 let error=0,count=0;
 for(let i=0;i<a.length;i+=4){
  if(max(a[i],a[i+1],a[i+2],b[i],b[i+1],b[i+2])<9)continue;
  error+=abs(a[i]-b[i])+abs(a[i+1]-b[i+1])+abs(a[i+2]-b[i+2]);count++;
 }
 return error/(3*max(1,count));
}

// The next tick after the last generated sample is the actual first frame.
// Never append a duplicate start or consume any of the opening gesture.
export async function closeTake(list,last,first,light,remember){
 if(list.length<2)return list;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const a=await pixels(ctx,list.at(-1).a),b=await pixels(ctx,list[0].a);
 const gap=difference(a,b);
 if(gap<1)return list;
 const compatible=last.mode===first.mode&&last.hand?.illumination===first.hand?.illumination&&!first.transition&&!last.transition&&
   ![4,9].includes(last.mode)&&last.fold===first.fold&&last.grid===first.grid;
 // A naturally closed take keeps its timing. Compare the jump with
 // motion on both sides before deciding whether a return is needed.
 if(compatible&&list.length>3&&gap<24){
  const incoming=difference(b,await pixels(ctx,list[1].a));
  const outgoing=difference(a,await pixels(ctx,list.at(-2).a));
  if(gap<=min(incoming,outgoing)*1.05)return list;
 }
 const grainJoin=last.mode===9&&first.mode===9&&last.pose?.bank&&last.pose.bank===first.pose?.bank&&
   !last.transition&&!first.transition;
 const count=min(24,max(grainJoin?17:5,Math.ceil(gap*.16)+(compatible?3:8)));
 const seconds=(count+1)/FPS;
 let paint;
 if(grainJoin){
  const project=makeGrainReturn(last.pose,first.pose,seconds),lightPass=makeIllumination();
  paint=(target,t)=>{
   const pose=project(t);
   drawGrains(target,pose);
   if(last.hand?.illumination)lightPass(target,9,mix(last.time,first.time,t),last.hand,null,last.fold);
   const colour=numeric(last.colour,first.colour,ease(t));
   colour.hue=cyclic(last.colour.hue,first.colour.hue,ease(t),360);
   grade(target,colour);
   return {mode:9,fold:last.fold,grid:last.grid,pose,films:grainFilms(pose)};
  };
 }else if(compatible)paint=makeReturnPainter(last,first,seconds,light);
 else{
  // Sealed petals and changes of projection have no shared dish. Carry their
  // actual projected parcels across the change of coordinates instead.
  const move=transport({...last,pixels:a},{...first,pixels:b},false,seconds);
  const image=ctx.createImageData(240,240);
  paint=(target,t)=>{
   image.data.fill(0);move(t,image.data);
   for(let k=3;k<image.data.length;k+=4)image.data[k]=255;
   target.putImageData(image,0,0);
   return {...(t<.5?last:first),films:parcelFilms(move.films)};
  };
 }
 const clip=list.at(-1).clip,frames=[];
 for(let i=1;i<=count;i++){
  ctx.fillStyle='black';ctx.fillRect(0,0,240,240);
  const info=paint(ctx,i/(count+1));
  const blob=await captureFrame(canvas,!!last.hand?.illumination);
  remember(blob,info);
  frames.push({a:blob,b:null,t:0,clip,returning:true});
 }
 return list.concat(frames);
}
