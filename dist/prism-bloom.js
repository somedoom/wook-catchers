import {makeMaterialPhysics} from './material-physics.js';

const radius = 114;
const shrinkRate = .21;
const minimumScale = .12;

// All the sealed rings shrink in step with the newest one. Differentiate
// its scale and divide by that scale to get the current fractional speed.
export function bloomContraction(outer){
 return outer>0?shrinkRate*Math.max(0,1-radius*minimumScale/outer):0;
}
const nextStroke = 1.5;
const continuousStroke = 3.2;

function surface(){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=240;
 return canvas.getContext('2d');
}

// Keep full-resolution originals. Scaling the previous frame repeatedly
// would blur thin bubble rims and glitter before they reached the centre.
export function makePrismBloom(onOpen){
 const rings=[];
 let brush=null;
 let age=0, idle=0, turn=0;
 let current=null;
 function reset(){
  rings.length=0;
  current=brush=null;
  age=idle=turn=0;
 }
 function open(inner){
  current={radius, inner, phase:turn, image:surface(), properties:surface(), scale:1, sealed:false};
  rings.push(current);
  age=idle=0;
  onOpen?.(inner);
 }
 function stop(){
  if(current)current.sealed=true;
 }
 function advance(dt,recording,flow){
  if(!current)open(0);
  if(recording){
   age+=dt;
   idle+=dt;
   // Slow down near the centre while waiting for another stroke.
   const scale=minimumScale+(1-minimumScale)*Math.exp(-shrinkRate*age);
   const ratio=scale/current.scale;
   for(const ring of rings)ring.scale*=ratio;
   while(rings[0].scale*radius<1)rings.shift();
   if(idle>=nextStroke)current.sealed=true;
  }
  return current.sealed?0:brush?.advance(dt,flow)??0;
 }
 function stroke(fresh){
  if(!current)open(0);
  if(age>=continuousStroke || (fresh && age>=nextStroke)){
   const inner=radius*current.scale;
   turn=(turn+Math.PI/8)%(2*Math.PI);
   // The main dish retains all strokes for switching to another mode.
   // A clean dish supplies just the new petals around the previous image.
   brush=makeMaterialPhysics();
   open(inner);
  }
  current.sealed=false;
  idle=0;
 }
 function draw(target,layer,properties=false){
  const key=properties?'properties':'image';
  if(!current.sealed && layer){
   const buffer=current[key];
   buffer.clearRect(0,0,240,240);
   buffer.drawImage(layer,0,0);
  }
  for(const ring of rings){
   const half=120*ring.scale;
   target.drawImage(ring[key].canvas,120-half,120-half,2*half,2*half);
  }
 }
 function pick(p){
  if(!current || current.sealed)return null;
  const x=(p.x-120)/current.scale, y=(p.y-120)/current.scale;
  if(Math.hypot(x,y)<current.inner)return null;
  return {x:120+x,y:120+y};
 }
 function pose(){
  return rings.map(ring=>({inner:ring.inner*ring.scale,outer:radius*ring.scale,phase:ring.phase}));
 }
 return {reset,stop,advance,stroke,draw,pick,pose,rings,
  get brush(){return brush;},
  get current(){return current;}
 };
}
