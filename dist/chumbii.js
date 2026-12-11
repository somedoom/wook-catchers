import {pigments, rotatePigment} from './chumbii-palette.js';
import {hatch, trail} from './moon-jelly.js';
import {bellProfile, drawTissue} from './chumbii-tissue.js';
import {makeCurrent} from './current.js';

const dialog = document.querySelector('#petTank');
const glass = document.querySelector('#petGlass');
const ctx = glass.getContext('2d');
const layer = document.createElement('canvas');
const tissue = layer.getContext('2d');
const lens = document.querySelector('#petLens');
const view = {halfWidth:120, halfHeight:120};
function resizeOcean() {
  const {width,height} = lens.getBoundingClientRect();
  if (!width || !height) return;
  const short = Math.min(width,height);
  const oldWidth=view.halfWidth, oldHeight=view.halfHeight;
  view.halfWidth = 120*width/short;
  view.halfHeight = 120*height/short;
  const dx=(pet.x-120)*(view.halfWidth/oldWidth-1);
  const dy=(pet.y-120)*(view.halfHeight/oldHeight-1);
  pet.x+=dx;pet.y+=dy;
  for (const arm of pet.arms) for (const node of arm.nodes) {
    node.x+=dx;node.px+=dx;node.y+=dy;node.py+=dy;
  }
  const dpr = Math.min(devicePixelRatio, 1800/Math.max(width,height));
  if (glass.width===Math.round(width*dpr) && glass.height===Math.round(height*dpr)) return;
  glass.width = layer.width = Math.round(width*dpr);
  glass.height = layer.height = Math.round(height*dpr);
  const scale = Math.min(glass.width,glass.height)/240;
  for (const context of [ctx,tissue])
    context.setTransform(scale,0,0,scale,glass.width/2-120*scale,glass.height/2-120*scale);
}
new ResizeObserver(resizeOcean).observe(lens);

const field = makeCurrent({open:true});
const water = {
  step:field.step,
  feed(x,y,vx,vy,r,weight) {
    const sx=120/view.halfWidth, sy=120/view.halfHeight;
    field.feed(120+(x-120)*sx,120+(y-120)*sy,vx*sx,vy*sy,r*Math.sqrt(sx*sy),weight);
  },
  sample(x,y) {
    const sx=120/view.halfWidth, sy=120/view.halfHeight;
    const v=field.sample(120+(x-120)*sx,120+(y-120)*sy);
    return {x:v.x/sx,y:v.y/sy};
  }
};

const pet = {x: 120, y: 106, vx: 5, vy: -2, age: 0, phase: .8};
hatch(pet, 1.47, .8, Math.random);
const picker=document.querySelector('#petColour');
try {
  const saved=localStorage.getItem('chumbii-palette-angle');
  if(saved!==null && Number.isFinite(Number(saved))) picker.value=saved;
} catch {}
function setPalette(){
  pet.paletteAngle=picker.valueAsNumber % 360;
  const label=pet.paletteAngle ? pet.paletteAngle+'° palette shift' : 'Original Aurelia palette';
  picker.setAttribute('aria-valuetext',label);
  picker.title=label;
  const channels={};
  for(const [key,rgb] of Object.entries(pigments)){
    channels[key]=rotatePigment(rgb,pet.paletteAngle,key).map(v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));
  }
  const tissues={bell:channels.crown,rim:channels.rim,arms:channels.fold,fold:channels.pearl,underside:channels.underside};
  pet.tintShade=(white,alpha,tissue='bell')=>'rgba('+tissues[tissue].map(v=>Math.round(v+(255-v)*white)).join(',')+','+alpha+')';
  glass.style.backgroundColor='hsl(214 67% 17%)';
}
setPalette();
picker.oninput=setPalette;
picker.onchange=()=>{setPalette();try{localStorage.setItem('chumbii-palette-angle',picker.value);}catch{}};

pet.bend = .28;
pet.roll = 0;
let rollSpeed = 0;
pet.spinLight = 0;
pet.period = 2.95;
const restRadius = pet.r;
const central = pet.arms.filter(arm=>Math.abs(arm.side)<.39);
const fourth = {...central[1], phase:central[1].phase+Math.PI/2,
  nodes:central[1].nodes.map(node=>({...node}))};
pet.arms.push(fourth);
[...central,fourth].forEach((arm,i)=>{arm.mouthAzimuth=i*Math.PI/2;});
for (const [i,arm] of pet.arms.entries()) {
  arm.restStep=arm.step*(Math.abs(arm.side)<.39?1:i%3===0?.70:.32);
}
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

function oceanBounds(inset=0) {
  return {left:120-view.halfWidth+inset,right:120+view.halfWidth-inset,
    top:120-view.halfHeight+inset,bottom:120+view.halfHeight-inset};
}

// Choose a place to explore for several strokes. Keep the course through
// each glide so his direction changes with the next swimming effort.
let destination={x:147,y:81}, nextVisit=6, bank=0, beat=0;
function propel() {
  if(pet.age>nextVisit){
    const direction=pet.angle+(Math.random()-.5)*2.5;
    destination={x:pet.x+66*Math.sin(direction),y:pet.y-66*Math.cos(direction)};
    const bounds = oceanBounds(-pet.r*.18);
    destination.x = limit(destination.x,bounds.left,bounds.right);
    destination.y = limit(destination.y,bounds.top,bounds.bottom);
    nextVisit=pet.age+5+Math.random()*5;
  }
  const previous=pet.swim;
  pet.swim=(pet.swim+dt/pet.period)%1;
  if(pet.swim<previous){
    beat++;
    pet.period=(contact?3.1:2.6)+.48*Math.sin(beat*1.9)+.31*Math.cos(beat*.73);
  }
  const effort=Math.sin(Math.PI*limit(pet.swim/.30,0,1))**2;
  const refill=Math.sin(Math.PI*limit((pet.swim-.49)/.31,0,1))**2;
  const angle=Math.atan2(destination.x-pet.x,pet.y-destination.y);
  const desired=target&&(contact||target.until>pet.age)?0:limit(turnFrom(angle-pet.angle),-1,1);
  bank+=(desired-bank)*(1-Math.exp(-dt*1.8));
  pet.angle+=bank*(effort*1.5+.16)*dt;
  pet.bank=bank;
  const noticing=pet.age-curiousSince<.34;
  const push=(effort*94+refill*18)*(noticing?.12:contact?.58:1);
  const dx=Math.sin(pet.angle),dy=-Math.cos(pet.angle);
  pet.vx+=dx*push*dt;
  pet.vy+=dy*push*dt;
  if(effort>.04) water.feed(pet.x-dx*pet.r*.65,pet.y-dy*pet.r*.65,-dx*49*effort,-dy*49*effort,pet.r*.8,.8);
}

function step() {
  pet.angle -= poseOffset;
  pet.age += dt;
  const curiosity = pet.age - curiousSince;
  const investigating = curiosity < 4.5;
  const near = contact ? .86 : investigating ? .72 : .50 + .29*Math.sin(pet.age*.26);
  depth += (near - depth) * dt * 1.6;
  const zoom = .73 + .45 * depth;
  pet.r = restRadius * zoom;
  for (const arm of pet.arms) arm.step = arm.restStep * zoom;
  propel();
  if (!twirl && target && (contact || pet.age < target.until)) {
    const dx = target.x - pet.x, dy = target.y - pet.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dx, -dy) - pet.angle;
    if (distance > 6) pet.angle += limit(turnFrom(angle)*2.4,-1.65,1.65)*dt;
    // Orient first, then coast to a stop just short of the knock.
    const approach = investigating ? limit((curiosity-.12)*2,0,1)*limit((distance-9)/18,0,1) : 1;
    const pull = approach * Math.min(2.5, 45 / Math.max(1, distance));
    pet.vx += dx * pull * dt;
    pet.vy += dy * pull * dt;
  }
  // Turn back into the current after the bell crosses the viewport edge.
  // The bell and trailing tips can pass through the frame independently.
  const bounds = oceanBounds(pet.r*.20);
  const returnX = limit(pet.x,bounds.left,bounds.right)-pet.x;
  const returnY = limit(pet.y,bounds.top,bounds.bottom)-pet.y;
  pet.vx += returnX*2.8*dt;
  pet.vy += returnY*2.8*dt;
  if (!contact && (Math.abs(returnX)+Math.abs(returnY)>pet.r*.30)) {
    destination.x = limit(pet.x,bounds.left+pet.r*2,bounds.right-pet.r*2);
    destination.y = limit(pet.y,bounds.top+pet.r*2,bounds.bottom-pet.r*2);
    nextVisit = pet.age+4;
  }
  const drag = Math.exp(-dt * (contact ? 2.25 : 1.05));
  pet.vx *= drag;
  pet.vy *= drag;
  const speed = Math.hypot(pet.vx,pet.vy);
  const brake = Math.min(1, 28 / Math.max(1,speed));
  pet.vx *= brake; pet.vy *= brake;
  pet.x += dt * pet.vx;
  pet.y += dt * pet.vy;
  const stroking = contact && !twirl && performance.now()-contact.movedAt < 180 && contact.slow > .12;
  const affection = stroking ? limit(turnFrom(Math.atan2(contact.x-pet.x,pet.y-contact.y)-pet.angle),-.42,.42) : 0;
  lean += (affection-lean)*(1-Math.exp(-dt*(stroking?3.4:2.5)));
  poseOffset = lean + (investigating ? .13*Math.sin(3*curiosity)*Math.sin(Math.PI*curiosity/4.5) : 0);
  if(twirl){
    const f = limit((pet.age-twirl.start)/4.4,0,1);
    // A shallow rolling arc lets the tips follow without winding the chains around the bell.
    poseOffset += twirl.sign*.42*Math.sin(2*Math.PI*f)*Math.sin(Math.PI*f);
    // The gesture supplies torque for a short stroke. Water drag acts
    // throughout, so angular velocity carries through the gesture release.
    const stroke = limit((pet.age-twirl.start)/2.4,0,1);
    rollSpeed += twirl.sign * (4*Math.PI/(2.4*1.55)) * Math.sin(Math.PI*stroke)**2 * dt;
    pet.spinLight = Math.sin(Math.PI*f)**2;
    if (f===1) {twirl=null;pet.spinLight=0;}
  }
  const decay = Math.exp(-dt/1.55);
  pet.roll += rollSpeed*1.55*(1-decay);
  rollSpeed *= decay;
  pet.angle += poseOffset;
  water.step([], dt);
  // Match the fallback chain roots to the projected margin of the 3D bell.
  const rim = bellProfile(pet.swim,.93);
  pet.span = pet.r*rim.radius;
  pet.lip = -pet.r*rim.height;
  pet.pitch = .32+.20*Math.sin(pet.age*.37);
  trail(pet, dt, pet.age, null, water, []);
  for (const arm of pet.arms) {
    const centerArm=Math.abs(arm.side)<.39;
    for (let j=1;j<arm.nodes.length;j++) {
      const node=arm.nodes[j];
      if(centerArm){
        const root = arm.nodes[0];
        const downX = -Math.sin(pet.angle), downY = Math.cos(pet.angle);
        const depth = (node.x-root.x)*downX + (node.y-root.y)*downY;
        const clearance = Math.min(.7*pet.r, .34*j*arm.step);
        const correction = Math.max(0,clearance-depth);
        node.x += downX*correction; node.px += downX*correction;
        node.y += downY*correction; node.py += downY*correction;
      }

    }
  }
  glow *= Math.exp(-dt * 1.7);
}

const volume = document.querySelector('#petVolume');
let drawVolume, loadingVolume, drawing = false, lastVolume = 0;
async function prepareVolume() {
  if (!navigator.gpu || !await navigator.gpu.requestAdapter()) return;
  const {createTank} = await import('./vendor/chumbii-gpu.js');
  drawVolume = await createTank(volume, () => ({...pet, depth, glow, lean:poseOffset, finger:contact}));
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
  const {left,top,right,bottom} = oceanBounds();
  const width=right-left, height=bottom-top;
  ctx.clearRect(left,top,width,height);
  tissue.clearRect(left,top,width,height);
  drawTissue(tissue, pet, depth, glow);
  ctx.globalAlpha = .66 + .30 * depth + .04 * glow;
  ctx.drawImage(layer, left, top, width, height);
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
  const units = 240/Math.min(box.width,box.height);
  return {x:120+(event.clientX-box.left-box.width/2)*units,
    y:120+(event.clientY-box.top-box.height/2)*units};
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
  const bounds=oceanBounds(25);
  contact = {...p, id: event.pointerId, time: event.timeStamp, vx: 0, vy: 0};
  Object.assign(contact,{start:event.timeStamp, distance:0, slow:0, movedAt:-Infinity,
    cx:limit(pet.x,bounds.left,bounds.right), cy:limit(pet.y,bounds.top,bounds.bottom), sweep:0, spun:false});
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
  resizeOcean();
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
