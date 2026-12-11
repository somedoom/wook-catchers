import {hatch, swim, trail} from './moon-jelly.js';
import {drawTissue} from './chumbii-tissue.js';
import {makeCurrent} from './current.js';

const dialog = document.querySelector('#petTank');
const glass = document.querySelector('#petGlass');
const ctx = glass.getContext('2d');
const layer = document.createElement('canvas');
layer.width = layer.height = glass.width;
const tissue = layer.getContext('2d');
const scale = glass.width / 240;
tissue.scale(scale, scale);
ctx.scale(scale, scale);

const water = makeCurrent();
const ink = {stir(x, y, dx, dy, radius) {water.feed(x, y, dx, dy, radius, .2);}};
const pet = {x: 120, y: 106, vx: 5, vy: -2, age: 0, phase: .8};
hatch(pet, 1.47, .8, Math.random);
const picker=document.querySelector('#petColour');
try {
  const saved=localStorage.getItem('chumbii-colour');
  if(/^#[0-9a-f]{6}$/i.test(saved)) picker.value=saved;
} catch {}
function setColour(){
  pet.colour=picker.value;
  const rgb=[1,3,5].map(i=>parseInt(picker.value.slice(i,i+2),16));
  pet.tintShade=(white,alpha)=>'rgba('+rgb.map(v=>Math.round(v+(255-v)*white)).join(',')+','+alpha+')';
}
setColour();
picker.oninput=setColour;
picker.onchange=()=>{setColour();try{localStorage.setItem('chumbii-colour',picker.value);}catch{}};

pet.bend = .28;
pet.roll = 0;
pet.period = 3.7;
const restRadius = pet.r;
for (const arm of pet.arms) arm.restStep = arm.step;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let depth = .55, target = null, contact = null, glow = 0, ring = null;
let frame, lastTime, remainder = 0;
const dt = 1 / 60;
let lean = 0, poseOffset = 0, twirl = null, curiousSince = -Infinity;
const limit = (v, low, high) => Math.max(low, Math.min(high, v));
function turnFrom(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
function invite(p) {
  call(p);
  curiousSince = pet.age;
  target.until = pet.age + 4.5;
}

function keepInside(point, radius) {
  const dx = point.x - 120, dy = point.y - 120;
  const distance = Math.hypot(dx, dy);
  if (distance <= radius) return;
  const nx = dx / distance, ny = dy / distance;
  point.x = 120 + nx * radius;
  point.y = 120 + ny * radius;
  if (point === pet) {
    const outward = Math.max(0, pet.vx * nx + pet.vy * ny);
    pet.vx -= 1.35 * outward * nx;
    pet.vy -= 1.35 * outward * ny;
  }
}

function step() {
  pet.angle -= poseOffset;
  pet.age += dt;
  const curiosity = pet.age - curiousSince;
  const investigating = curiosity < 4.5;
  const radial = Math.hypot(pet.x - 120, pet.y - 120) / 120;
  const near = contact ? .86 : investigating ? .7 : .48 + .31 * Math.sin(pet.age * .43) - .25 * radial;
  depth += (near - depth) * dt * 1.6;
  const zoom = .73 + .45 * depth;
  pet.r = restRadius * zoom;
  for (const arm of pet.arms) arm.step = arm.restStep * zoom;
  swim(pet, dt, pet.age, ink, water);
  if (!twirl && target && (contact || pet.age < target.until)) {
    const dx = target.x - pet.x, dy = target.y - pet.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dx, -dy) - pet.angle;
    if (distance > 6) pet.angle += limit(turnFrom(angle)*1.2,-.65,.65)*dt;
    // Orient first, then coast to a stop just short of the knock.
    const approach = investigating ? limit((curiosity-.12)*2,0,1)*limit((distance-9)/18,0,1) : 1;
    const pull = approach * Math.min(2.5, 45 / Math.max(1, distance));
    pet.vx += dx * pull * dt;
    pet.vy += dy * pull * dt;
  }
  const radialSpeed = ((pet.x-120)*pet.vx+(pet.y-120)*pet.vy)/Math.max(1,radial*120);
  const margin = 117-pet.r*1.6-radial*120;
  if(radialSpeed>0 && margin<16){
    const cushion=radialSpeed*limit(1-margin/16,0,1)*dt*7;
    pet.vx-=cushion*(pet.x-120)/Math.max(1,radial*120);
    pet.vy-=cushion*(pet.y-120)/Math.max(1,radial*120);
  }
  const drag = Math.exp(-dt * (contact ? 2.6 : 1.85));
  pet.vx *= drag;
  pet.vy *= drag;
  const speed = Math.hypot(pet.vx,pet.vy);
  const brake = Math.min(1, 28 / Math.max(1,speed));
  pet.vx *= brake; pet.vy *= brake;
  pet.x += dt * pet.vx;
  pet.y += dt * pet.vy;
  keepInside(pet, 117 - pet.r * 1.6);
  const stroking = contact && !twirl && performance.now()-contact.movedAt < 180 && contact.slow > .12;
  const affection = stroking ? limit(turnFrom(Math.atan2(contact.x-pet.x,pet.y-contact.y)-pet.angle),-.42,.42) : 0;
  lean += (affection-lean)*(1-Math.exp(-dt*(stroking?3.4:2.5)));
  poseOffset = lean + (investigating ? .13*Math.sin(3*curiosity)*Math.sin(Math.PI*curiosity/4.5) : 0);
  if(twirl){
    const f = limit((pet.age-twirl.start)/4.4,0,1);
    // A shallow rolling arc lets the tips follow without winding the chains around the bell.
    poseOffset += twirl.sign*.42*Math.sin(2*Math.PI*f)*Math.sin(Math.PI*f);
    pet.roll = twirl.sign * (f*f*(3-2*f)) * 2*Math.PI;
    if(f===1){twirl=null;pet.roll=0;}
  }
  pet.angle += poseOffset;
  water.step([], dt);
  // Match the fallback chain roots to the projected margin of the 3D bell.
  const rimPhase = pet.swim * 2*Math.PI - .93*.93*.95 + Math.PI*.5;
  const rimPolar = (Math.sin(rimPhase+3)*.075+.5)*.93*Math.PI;
  pet.span = pet.r*Math.sin(rimPolar)*(1.24+.15*Math.sin(rimPhase));
  pet.lip = -pet.r*Math.cos(rimPolar);
  pet.pitch = .32+.20*Math.sin(pet.age*.37);
  trail(pet, dt, pet.age, null, water, []);
  for (const arm of pet.arms) {
    for (const node of arm.nodes.slice(1)) {
      const oldX=node.x,oldY=node.y;
      keepInside(node,119);
      // Remove the outward displacement from Verlet history at glass contact.
      node.px+=node.x-oldX;
      node.py+=node.y-oldY;
    }
  }
  glow *= Math.exp(-dt * 1.7);
}

const volume = document.querySelector('#petVolume');
let drawVolume, loadingVolume, drawing = false, lastVolume = 0;
async function prepareVolume() {
  if (!navigator.gpu || !await navigator.gpu.requestAdapter()) return;
  const {createTank} = await import('./vendor/chumbii-gpu.js');
  drawVolume = await createTank(volume, () => ({...pet, depth, glow, finger:contact}));
}
async function renderVolume(now) {
  drawing = true;
  try {
    await drawVolume(Math.min(.05, (now-lastVolume)/1000));
    volume.hidden = false;
  } catch (error) {
    drawVolume = null;
    volume.hidden = true;
    console.warn('Chumbii switched to the 2D tank.',error);
  } finally {
    lastVolume = now;
    drawing = false;
  }
}
function paint(now) {
  if (!dialog.open) return;
  remainder += Math.min(.08, (now - lastTime) / 1000) * (reduced.matches ? .5 : 1);
  lastTime = now;
  while (remainder >= dt) {step(); remainder -= dt;}
  if(drawVolume && !drawing) void renderVolume(now);
  if(!volume.hidden){frame=requestAnimationFrame(paint);return;}
  ctx.clearRect(0, 0, 240, 240);
  tissue.clearRect(0, 0, 240, 240);
  drawTissue(tissue, pet, depth, glow);
  ctx.globalAlpha = .66 + .30 * depth + .04 * glow;
  ctx.drawImage(layer, 0, 0, 240, 240);
  ctx.globalAlpha = 1;
  if (ring) {
    const elapsed = pet.age - ring.time;
    if (elapsed < 1.2) {
      ctx.strokeStyle = 'rgba(154,236,255,' + .5 * (1 - elapsed / 1.2) + ')';
      ctx.lineWidth = .7;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 2 + elapsed * 21, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  frame = requestAnimationFrame(paint);
}

function position(event) {
  const box = glass.getBoundingClientRect();
  const p = {x: 240 * (event.clientX - box.left) / box.width, y: 240 * (event.clientY - box.top) / box.height};
  keepInside(p, 117);
  return p;
}
function call(p) {
  target = {...p, until: pet.age + 3};
  ring = {...p, time: pet.age};
  glow = 1;
}
glass.onpointerdown = event => {
  if (contact || event.button !== 0) return;
  glass.setPointerCapture(event.pointerId);
  const p = position(event);
  contact = {...p, id: event.pointerId, time: event.timeStamp, vx: 0, vy: 0};
  Object.assign(contact,{start:event.timeStamp, distance:0, slow:0, movedAt:-Infinity,
    cx:pet.x, cy:pet.y, sweep:0, spun:false});
  curiousSince = -Infinity;
  target = {...p,until:pet.age+1};
};
glass.onpointermove = event => {
  if (contact?.id !== event.pointerId) return;
  const p = position(event);
  const elapsed = Math.max(.008, (event.timeStamp - contact.time) / 1000);
  const bound = v => Math.max(-180, Math.min(180, v));
  const vx = bound((p.x - contact.x) / elapsed), vy = bound((p.y - contact.y) / elapsed);
  const travel = Math.hypot(p.x-contact.x,p.y-contact.y);
  const speed = travel/elapsed;
  contact.distance += travel;
  contact.slow = speed>2 && speed<75 && Math.hypot(p.x-pet.x,p.y-pet.y)<pet.r*1.7
    ? contact.slow + Math.min(.12,elapsed) : 0;
  contact.movedAt = performance.now();
  const dx=p.x-contact.cx, dy=p.y-contact.cy, oldX=contact.x-contact.cx, oldY=contact.y-contact.cy;
  const radius=Math.hypot(dx,dy), previous=Math.hypot(oldX,oldY);
  const arc=Math.atan2(oldX*dy-oldY*dx,oldX*dx+oldY*dy);
  if(radius>12 && previous>12 && radius<100 && Math.abs(arc)<.85) contact.sweep+=arc;
  else contact.sweep=0;
  if(!contact.spun && !twirl && Math.abs(contact.sweep)>Math.PI*1.6){
    twirl={sign:Math.sign(contact.sweep),start:pet.age};
    contact.spun=true;
    glow=.6;
  }
  water.feed(p.x, p.y, vx, vy, 28, 4);
  Object.assign(contact, p, {vx, vy, time: event.timeStamp});
  target = {...p, until: pet.age + 2};
};
glass.onlostpointercapture = glass.onpointercancel = glass.onpointerup = event => {
  if (contact?.id !== event.pointerId) return;
  if(event.type==='pointerup' && contact.distance<5 && event.timeStamp-contact.start<280) invite(position(event));
  else if (event.type === 'pointerup' && !contact.spun && event.timeStamp - contact.time < 130 && Math.hypot(contact.vx, contact.vy) > 85) {
    pet.vx += .12 * contact.vx;
    pet.vy += .12 * contact.vy;
    target = null;
  }
  contact = null;
};
document.querySelector('#petCall').onclick = () => invite({x: 120, y: 120});
document.querySelector('#visitChumbii').onclick = () => {
  dialog.showModal();
  loadingVolume ??= prepareVolume().catch(error => console.warn('Chumbii is using the 2D tank.',error));
  lastTime = performance.now();
  paint(lastTime);
};
dialog.onclose = () => {
  cancelAnimationFrame(frame);
  contact = target = null;
  remainder = 0;
};
if (location.hash === '#chumbii') document.querySelector('#visitChumbii').click();
