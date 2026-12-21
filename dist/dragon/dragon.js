import * as T from '../vendor/three.module.min.js';
import {body,tau,steps,clamp} from './form.js';
import {face,foot} from './face.js';
import {coat} from './coats.js';
import {Flight} from './flight.js';
import {horizon,motes} from './sky.js';

const canvas=document.querySelector('canvas');
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(31.05,1,.1,50);
camera.position.z=18;
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
scene.fog=new T.FogExp2(0x60647b,.018);
const {material,depth,wind}=coat();
const light=new T.DirectionalLight(0xffebce,2.98);
light.position.set(-4,9,5);
light.castShadow=true;
light.shadow.mapSize.set(1024,1024);
Object.assign(light.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.5,far:24});
light.shadow.normalBias=.022;light.shadow.bias=-.00013;
const rim=new T.DirectionalLight(0xffb364,3.85);
rim.position.set(-4,4,-7);
scene.add(new T.HemisphereLight(0xbad7ff,0xa37689,1.14),light,rim);
const time=horizon(scene), dust=motes(scene);
const flight=new Flight();
const spine=body(material), skull=face(material);
scene.add(spine,skull);
const feet=[];
for(const back of [false,true])for(const side of [-1,1]){
  const limb=foot(material,side,back);
  scene.add(limb);feet.push(limb);
}
const pearl=new T.Mesh(new T.SphereGeometry(.105,32,16),new T.MeshBasicMaterial({color:0xfff2b2,transparent:true,depthTest:false,depthWrite:false}));
const lantern=new T.PointLight(0xff9d39,0,4);
const ring=new T.Mesh(new T.RingGeometry(.985,1,72),new T.MeshBasicMaterial({color:0xffde9b,transparent:true,depthWrite:false}));
pearl.renderOrder=20;
const wave=new T.PointLight(0xffba5f,0,2.8);
scene.add(pearl,lantern,ring,wave);
function render(){
  const samples=flight.samples,t=flight.age;
  time.value=t;
  wind.set(t,.147*Math.sin(t*1.46)-.118*flight.turn,.121*Math.sin(t*1.95)+flight.affection*.122);
  for(let i=0;i<=steps;i++){
    const joint=spine.skeleton.bones[i];
    joint.position.copy(samples[i].p);
    joint.quaternion.copy(samples[i].q);
    joint.rotateZ(.17*Math.sin(1.7*t-i*.12));
  }
  skull.position.copy(flight.head);
  skull.quaternion.copy(samples[0].q);
  skull.rotateZ(.14*Math.sin(1.7*t)+flight.turn*.085);
  skull.rotateX(-.08-.05*Math.sin(2.1*t)-flight.affection*.23);
  skull.userData.animate(t,flight.affection,flight.ripple,flight.turn);
  feet.forEach((leg,i)=>{
    const joint=spine.skeleton.bones[i<2?19:76];
    leg.position.copy(joint.position);leg.quaternion.copy(joint.quaternion);
    const side=i%2?1:-1, phase=1.52*t-(i<2?0:2.45)+side*.41;
    const tuck=clamp((flight.speed-1.6)*.19);
    leg.rotateX(.41+.31*tuck+.17*Math.sin(phase));
    leg.rotateZ(side*(.09*Math.cos(phase+.8)-.11*tuck)+flight.turn*.09);
  });
  pearl.position.copy(flight.touch);lantern.position.copy(flight.touch);
  const glow=clamp(flight.lure*1.6);
  pearl.scale.setScalar(glow*(1+.12*Math.sin(4*t)));
  lantern.intensity=glow*1.54;
  ring.position.copy(flight.touch);ring.material.opacity=flight.ripple*.8;
  ring.scale.setScalar(.12+(1-flight.ripple)*1.13);
  // Pass a glint from the snout to the plume through the banked turn.
  const progress=1-flight.orbit/3.55;
  const along=steps*progress;
  const i=Math.min(steps-1,Math.floor(along));
  wave.position.lerpVectors(samples[i].p,samples[i+1].p,along-i);
  wave.position.z+=.69;
  wave.intensity=4.5*Math.sin(Math.PI*progress)**2;
  dust(t,flight);
  renderer.render(scene,camera);
  if(!canvas.dataset.ready)canvas.dataset.ready="true";
}
function resize(){
  const resolution=Math.min(1440,Math.round(canvas.clientWidth*Math.max(1.6,devicePixelRatio)));
  if(resolution>0)renderer.setSize(resolution,resolution,false);
}
new ResizeObserver(resize).observe(canvas);
resize();
let before=0;
function tick(ms){
  let remaining=Math.min(.067,(ms-before)*.001);before=ms;
  while(remaining>0){
    const dt=Math.min(1/60,remaining);
    flight.step(dt);
    remaining-=dt;
  }
  render();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

function point(e){
  const r=canvas.getBoundingClientRect(),range=2*(camera.position.z-2.65)*Math.tan(camera.fov*tau/720);
  const x=((e.clientX-r.left)/r.width-.5)*range;
  const y=(.5-(e.clientY-r.top)/r.height)*range;
  const f=Math.min(1,4.02/Math.hypot(x,y));
  return [x*f,y*f];
}
canvas.onpointerdown=e=>{
  if(!e.isPrimary)return;
  canvas.setPointerCapture(e.pointerId);
  flight.call(...point(e),true);
};
canvas.onpointermove=e=>{
  if(canvas.hasPointerCapture(e.pointerId))flight.move(...point(e));
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(e.isPrimary)flight.release();
};
document.querySelector('#call').onclick=()=>flight.call();


// Rotate pigment in sRGB HSL while retaining light-dark variation within
// each scale. The warmer tips follow by less than the scarlet ground.
const paint=[],swatches=[],indexByColor=new Map(),tint=new T.Color();
scene.traverse(mesh=>{
  if(mesh.material!==material)return;
  mesh.customDepthMaterial=depth;
  const attr=mesh.geometry.attributes.color;
  const ids=new Uint32Array(attr.count);
  for(let i=0;i<attr.count;i++){
    tint.fromBufferAttribute(attr,i);
    const key=tint.getHex();
    if(!indexByColor.has(key)){
      const hsl=tint.getHSL({},T.SRGBColorSpace);
      indexByColor.set(key,swatches.length);
      swatches.push({...hsl,origin:tint.clone(),rgb:tint.clone()});
    }
    ids[i]=indexByColor.get(key);
  }
  paint.push({ids,attr});
});
const slider=document.querySelector('#hue');
function dye(){
  const angle=Number(slider.value)/360;
  for(const {h,s,l,origin,rgb} of swatches){
    if(!angle||angle===1||l<.17||l>.78||s<.32){rgb.copy(origin);continue;}
    const follow=h>.5?0:clamp((h-.048)/.081);
    const hue=h+angle+.073*Math.sin(tau*angle)*follow;
    const lift=.086*Math.max(0,Math.cos((hue-.66)*tau))**4;
    rgb.setHSL(hue,s,l+lift,T.SRGBColorSpace);
    if(h>.055 && h<.18)rgb.lerp(origin,clamp((h-.055)/.044)*.86);
  }
  for(const {ids,attr} of paint){
    for(let i=0;i<ids.length;i++){
      const {r,g,b}=swatches[ids[i]].rgb;
      attr.setXYZ(i,r,g,b);
    }
    attr.needsUpdate=true;
  }
  try{localStorage.setItem('wook.ember.hue',slider.value);}catch{}
}
try{slider.value=localStorage.getItem('wook.ember.hue')||'0';}catch{}
slider.oninput=dye;
dye();
canvas.onkeydown=e=>{
  if(e.key===' '||e.key==='Enter'){e.preventDefault();flight.call();}
};
