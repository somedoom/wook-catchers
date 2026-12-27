import {mountColours} from './chumbii-editor.js';
import {rainbowBurst} from './chumbii-palette.js';
import {hatch, trail} from './moon-jelly.js';
import {spinStroke,rollDecay,marginLength,createBellWake,createFrond,filamentCount,centralFilamentCount,filamentLength,filamentWake,oralArmLengths} from './chumbii-wake.js';
import {bellVertex, bellProfile, frontRimDepth, drawTissue, drawLagoon} from './chumbii-tissue.js';
import {makeCurrent} from './current.js';

const dialog = document.querySelector('#petTank');
const glass = document.querySelector('#petGlass');
const ctx = glass.getContext('2d');
const layer = document.createElement('canvas');
const tissue = layer.getContext('2d');
// Keep gestures and simulation in pendant coordinates while sampling the
// browser preview at the physical size of its lens.
let previewPixels = 240, previewDensity = devicePixelRatio;
layer.width = layer.height = 240;
function resizePreview() {
  const width = glass.getBoundingClientRect().width;
  if (!width) return;
  previewDensity = devicePixelRatio;
  const pixels = Math.min(1536, Math.max(240, Math.round(width * Math.max(1.75,devicePixelRatio))));
  if (pixels === glass.width) return;
  previewPixels = layer.width = layer.height = glass.width = glass.height = pixels;
  for (const context of [ctx,tissue]) context.setTransform(pixels/240,0,0,pixels/240,0,0);
}
new ResizeObserver(resizePreview).observe(glass);
const water = makeCurrent({open:true});

const pet = {x: 120, y: 106, vx: 5, vy: -2, age: 0, phase: .8};
hatch(pet, 1.47, .8, Math.random);
mountColours((angle,colours)=>{
  pet.paletteAngle=angle;
  pet.colours=colours;
  const channels={};
  for(const [key,rgb] of Object.entries(pet.colours)){
    channels[key]=rgb.map(v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));
  }
  const tissues={...channels,bell:channels.crown,fold:channels.pearl};
  pet.tintShade=(white,alpha,tissue='bell')=>'rgba('+tissues[tissue].map(v=>Math.round(v+(255-v)*white)).join(',')+','+alpha+')';
  glass.style.backgroundColor='hsl(214 67% 17%)';
});

pet.bend = .28;
pet.wake=createBellWake();
pet.rimDepth=frontRimDepth(pet);
pet.roll = 0;
let rollSpeed = 0, burstStart = -Infinity, lastBellTap = -Infinity;
pet.spinLight = 0;
pet.period = 2.95;
const restRadius = pet.r;
const central = pet.arms.filter(arm=>Math.abs(arm.side)<.39);
const fourth = {...central[1], phase:central[1].phase+Math.PI/2,
  nodes:central[1].nodes.map(node=>({...node}))};
pet.arms=[...central,fourth];
pet.arms.forEach((arm,i)=>{
  arm.mouthAzimuth=i*Math.PI/2;
  arm.frond=createFrond(i);
  arm.restStep=restRadius*oralArmLengths[i]/(arm.nodes.length-1);
});
for(let i=0;i<filamentCount+centralFilamentCount;i++) {
  const innerIndex=i-filamentCount;
  const parent=innerIndex<0 ? null : pet.arms[Math.floor(innerIndex/2)];
  const seam=parent?.nodes[Math.round((innerIndex%2===0 ? .27 : .35)*(parent.nodes.length-1))];
  const rimAzimuth=i*2*Math.PI/filamentCount;
  const length=filamentLength(i)*restRadius;
  const segments=Math.ceil(length/(restRadius*.3));
  const step=length/segments;
  const nodes=Array.from({length:segments+1},(_,j)=>{
    const u=restRadius*Math.cos(rimAzimuth), v=step*j;
    const x=(seam?.x ?? pet.x+Math.cos(pet.angle)*u)-Math.sin(pet.angle)*v;
    const y=(seam?.y ?? pet.y+Math.sin(pet.angle)*u)+Math.cos(pet.angle)*v;
    const flow = seam ? null : filamentWake(length*j/segments/restRadius,j/segments,i);
    return {x,y,px:x,py:y,flow};
  });
  pet.arms.push({seam,outer:!parent,rimAzimuth,phase:rimAzimuth*2.39,nodes,step,restStep:step});
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let depth = .55, target = null, contact = null, glow = 0, ring = null;
let frame, lastTime, remainder = 0;
let parked;
// During volume rendering WebGPU already integrates every filament. If an
// adapter goes away, carry the saved Canvas chains into the current pose.
function restoreChains() {
  if (!parked) return;
  const angle=pet.angle-parked.angle, scale=pet.r/parked.r;
  const c=Math.cos(angle)*scale, s=Math.sin(angle)*scale;
  for(const arm of pet.arms) for(const p of arm.nodes) {
    const x=p.x-parked.x,y=p.y-parked.y;
    p.x=p.px=pet.x+c*x-s*y;
    p.y=p.py=pet.y+s*x+c*y;
  }
  water.clear();
  parked=null;
}
const dt = 1 / 60;
let lean = 0, poseOffset = 0, twirl = null, curiousSince = -Infinity;
const limit = (v, low, high) => Math.max(low, Math.min(high, v));
function turnFrom(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
function invite(p) {
  call(p);
  curiousSince = pet.age;
  target.until = pet.age + 4.5;
}

function withinRadius(x,y,radius) {
  const dx=x-120, dy=y-120;
  const scale=radius/Math.max(radius,Math.hypot(dx,dy));
  return {x:120+dx*scale, y:120+dy*scale};
}

// Choose a place to explore for several strokes. Keep the course through
// each glide so his direction changes with the next swimming effort.
let destination={x:147,y:81}, nextVisit=6, bank=0, beat=0;
function propel() {
  if(pet.age>nextVisit){
    const direction=pet.angle+(Math.random()-.5)*2.5;
    destination=withinRadius(pet.x+66*Math.sin(direction),pet.y-66*Math.cos(direction),120+.18*pet.r);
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
  if(volume.hidden && effort>.04) water.feed(pet.x-dx*pet.r*.65,pet.y-dy*pet.r*.65,-dx*49*effort,-dy*49*effort,pet.r*.8,.8);
}

function step() {
  if(!volume.hidden) parked ??= {x:pet.x,y:pet.y,r:pet.r,angle:pet.angle};
  const previousAngle = pet.angle;
  pet.angle -= poseOffset;
  pet.age += dt;
  pet.burst=rainbowBurst(pet.age-burstStart);
  const curiosity = pet.age - curiousSince;
  const investigating = curiosity < 4.5;
  const spin = twirl && spinStroke(pet.age-twirl.start,twirl.sign);
  const driftDepth=.50 + .29*Math.sin(pet.age*.26);
  const near = spin ? Math.min(.96,twirl.depth + spin.lift) :
    contact ? .86 : investigating ? .72 : driftDepth;
  depth += (near - depth) * dt * 1.6;
  const zoom = .73 + .45 * depth;
  pet.r = restRadius * zoom;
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
  // The display crops the ocean. Keep swimming across its rim, then steer
  // home gradually, leaving trailing tissue free to pass out of sight.
  const radius=Math.hypot(pet.x-120,pet.y-120);
  // On a free glide, turn before the shoulder reaches the bezel. A hand
  // can still invite him all the way out to the glass.
  if (!spin && !contact && !(target?.until>pet.age) && radius>60) {
    const drift=limit((radius-60)/26,0,1);
    const force=drift*drift*34*dt/radius;
    pet.vx+=(120-pet.x)*force;
    pet.vy+=(120-pet.y)*force;
    if (radius>68 && (pet.vx*(pet.x-120)+pet.vy*(pet.y-120))>0) {
      destination=withinRadius(240-pet.x,240-pet.y,40);
      nextVisit=pet.age+4;
    }
  }
  const overshoot=Math.max(0,radius-120);
  if (overshoot>0) {
    const inward=2.8*overshoot*dt/radius;
    pet.vx+=(120-pet.x)*inward;
    pet.vy+=(120-pet.y)*inward;
    if (!contact && overshoot>.14*pet.r) {
      destination=withinRadius(pet.x,pet.y,120-2*pet.r);
      nextVisit=pet.age+4;
    }
  }
  if (spin) {
    // Sweep across the current and glide back along a wider arc. Give
    // the turn room near the display edge without snapping to the center.
    const inward=spin.light*limit((radius-46)/48,0,1)*.54;
    pet.vx+=(Math.cos(pet.angle)*spin.sway*25+(120-pet.x)*inward)*dt;
    pet.vy+=(Math.sin(pet.angle)*spin.sway*25+(120-pet.y)*inward)*dt;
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
  pet.spinLight=spin?.light ?? 0;
  pet.spinPitch=spin?.pitch ?? 0;
  pet.spinProgress=spin?.progress ?? 0;
  if (spin) {
    poseOffset+=spin.bank;
    rollSpeed+=spin.torque*dt;
    if (spin.progress===1) twirl=null;
  }
  const decay = Math.exp(-dt/rollDecay);
  pet.roll += rollSpeed*rollDecay*(1-decay);
  rollSpeed *= decay;
  pet.angle += poseOffset;
  const turn = limit(turnFrom(pet.angle-previousAngle)/(1.65*dt),-1,1);
  pet.bellBank = (pet.bellBank ?? 0)*Math.exp(-dt*4.8) + turn*(1-Math.exp(-dt*4.8));
  glow *= Math.exp(-dt * 1.7);
  if (!volume.hidden) return;
  restoreChains();
  for (const arm of pet.arms) arm.step = arm.restStep * zoom;
  water.step([], dt);
  // Match the fallback chain roots to the projected margin of the 3D bell.
  const rim = bellProfile(pet.swim,1+marginLength);
  pet.span = pet.r*rim.radius;
  pet.lip = -pet.r*rim.height;
  pet.pitch = .32+.20*Math.sin(pet.age*.37)-.55*pet.spinPitch;
  pet.rimDepth=frontRimDepth(pet);
  pet.wake.advance(rim.radius,dt);
  for (const arm of pet.arms) {
    if (!arm.frond) continue;
    arm.frond.advance(pet.wake,dt);
  }
  // The free edge can face inward even as the shoulder expands. Use
  // each local hem point for the outer roots, leaving oral seams intact.
  const c=Math.cos(pet.angle), s=Math.sin(pet.angle);
  for (const arm of pet.arms) {
    if (!arm.outer) continue;
    const [x,y]=bellVertex(pet,1,arm.rimAzimuth+pet.roll);
    arm.seam ??= {};
    arm.seam.x=pet.x+c*x-s*y;
    arm.seam.y=pet.y+s*x+c*y;
  }
  trail(pet, dt, pet.age, null, water, []);
  for (const arm of pet.arms) {
    const centerArm=arm.frond!==undefined;
    for (let j=1;j<arm.nodes.length;j++) {
      const node=arm.nodes[j];
      if (node.flow?.gather) {
        // Project the inward current onto the moving ribbon cross-section.
        const last = central[0].nodes.length-1;
        const row = node.flow.row * last;
        const lo = Math.max(0,Math.round(row)-1), hi = Math.min(last,Math.round(row)+1);
        let x=0, y=0, dx=0, dy=0;
        for (let i=0; i<oralArmLengths.length; i++) {
          const a=pet.arms[i].nodes[lo], b=pet.arms[i].nodes[hi];
          x+=a.x; y+=a.y; dx+=b.x-a.x; dy+=b.y-a.y;
        }
        const span=Math.hypot(dx,dy)||1;
        const side=((x/oralArmLengths.length-node.x)*dy-(y/oralArmLengths.length-node.y)*dx)/span;
        const pull=Math.sign(side)*limit((Math.abs(side)-.38*pet.r)*2.65,0,3.4*pet.r);
        const impulse=pull*node.flow.gather*dt*(1-Math.exp(-dt*1.85));
        node.px-=impulse*dy/span;
        node.py+=impulse*dx/span;
      }
      if(centerArm){
        const root = arm.nodes[0];
        const downX = -Math.sin(pet.angle), downY = Math.cos(pet.angle);
        const depth = (node.x-root.x)*downX + (node.y-root.y)*downY;
        const rootDepth=(root.x-pet.x)*downX+(root.y-pet.y)*downY;
        const t=Math.min(1,j/((arm.nodes.length-1)*.23));
        const clearance=(pet.rimDepth-rootDepth)*t*t*(3-2*t);
        const correction = Math.max(0,clearance-depth);
        node.x += downX*correction; node.px += downX*correction;
        node.y += downY*correction; node.py += downY*correction;
        const side=(node.x-pet.x)*downY-(node.y-pet.y)*downX;
        const speed=pet.wake.at((rootDepth+depth-pet.rimDepth)/pet.r);
        const coupling=Math.min(1,speed)*(1-Math.exp(-dt*6));
        const impulse=speed*pet.r*dt;
        const entrain=limit(side/pet.r,-1,1)*1.6;
        node.px-=coupling*(impulse*(.85*downX-entrain*downY)-(node.x-node.px));
        node.py-=coupling*(impulse*(.85*downY+entrain*downX)-(node.y-node.py));
      }

    }
  }
}

const volume = document.querySelector('#petVolume');
let drawVolume, loadingVolume, drawing = false, lastVolume = 0;
async function prepareVolume() {
  if (!navigator.gpu || !await navigator.gpu.requestAdapter()) return;
  const {createTank} = await import('./vendor/chumbii-gpu.js');
  drawVolume = await createTank(volume, () => ({...pet, previewPixels, depth, glow, lean:poseOffset, finger:contact, wave:ring}));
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
  if (devicePixelRatio!==previewDensity) resizePreview();
  remainder += Math.min(.08, (now - lastTime) / 1000) * (reduced.matches ? .5 : 1);
  lastTime = now;
  while (remainder >= dt) {step(); remainder -= dt;}
  if(drawVolume && !drawing) void renderVolume(now);
  if(!volume.hidden){frame=requestAnimationFrame(paint);return;}
  if (parked) {frame=requestAnimationFrame(paint);return;}
  drawLagoon(ctx,pet,contact,glow);
  tissue.clearRect(0,0,240,240);
  drawTissue(tissue, pet);
  ctx.globalAlpha = .76 + .20 * depth + .04 * glow;
  ctx.drawImage(layer,0,0,240,240);
  ctx.globalAlpha = 1;
  if (ring) {
    const elapsed = pet.age - ring.time;
    if (elapsed < 1.2) {
      ctx.strokeStyle = 'rgba(154,236,255,' + .5 * (1 - elapsed / 1.2) + ')';
      ctx.lineWidth = .7;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 2 + elapsed * 57.6, 0, Math.PI * 2);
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
function hitsBell(p) {
  if (drawVolume && !volume.hidden) return drawVolume.hitsBell(p);
  const dx=p.x-pet.x, dy=p.y-pet.y, c=Math.cos(pet.angle), s=Math.sin(pet.angle);
  const across=(dx*c+dy*s)/(pet.r*1.34);
  const along=((-dx*s+dy*c)/pet.r+.32)/.85;
  return across*across+along*along<=1;
}
// Test nested recent arcs, so a loop still works at the end of a long drag.
// A turn needs area, fairly even radii and one sustained direction. A slash
// past the animal or a back-and-forth rub should stay a stroke.
function drawnLoop(points,p) {
  const last=points.at(-1);
  if (Math.hypot(p.x-last.x,p.y-last.y)<2) return 0;
  if (points.length>=96) points.splice(0,64,...points.slice(0,64).filter((_,i)=>!(i%2)));
  points.push(p);
  let lowX=p.x,highX=p.x,lowY=p.y,highY=p.y,area=0;
  for(let i=points.length-2;i>=0;i--){
    const a=points[i], b=points[i+1];
    area+=(a.x-p.x)*(b.y-p.y)-(a.y-p.y)*(b.x-p.x);
    lowX=Math.min(lowX,a.x);highX=Math.max(highX,a.x);
    lowY=Math.min(lowY,a.y);highY=Math.max(highY,a.y);
    const w=highX-lowX,h=highY-lowY, r=(w+h)/4;
    if (points.length-i<6 || r<10 || Math.min(w,h)<1.2*r ||
        Math.abs(area)<1.24*w*h || Math.hypot(p.x-a.x,p.y-a.y)>1.47*r) continue;
    const x=(lowX+highX)/2,y=(lowY+highY)/2;
    let previous=Math.atan2(a.y-y,a.x-x),turn=0,total=0,error=0;
    for(let j=i+1;j<points.length;j++){
      const dx=points[j].x-x,dy=points[j].y-y;
      const angle=Math.atan2(dy,dx), change=turnFrom(angle-previous);
      turn+=change; total+=Math.abs(change); previous=angle;
      error+=Math.abs(Math.hypot(dx,dy)-r);
    }
    if (Math.abs(turn)>Math.PI*1.6 && Math.abs(turn)>.84*total &&
        error<.28*r*(points.length-i)) return turn;
  }
  return 0;
}
glass.onpointerdown = event => {
  if (contact || event.button !== 0) return;
  glass.setPointerCapture(event.pointerId);
  const p = position(event);
  const center=withinRadius(pet.x,pet.y,95);
  contact = {...p, id: event.pointerId, time: event.timeStamp, vx: 0, vy: 0};
  Object.assign(contact,{start:event.timeStamp, distance:0, slow:0, movedAt:-Infinity,
    cx:center.x, cy:center.y, sweep:0, points:[p], spun:false, bellTap:hitsBell(p)});
  ring = {...p,time:pet.age};
  glow = Math.max(.52,glow);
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
  const turn=contact.spun||twirl ? 0 :
    Math.abs(contact.sweep)>Math.PI*1.6 ? contact.sweep : drawnLoop(contact.points,p);
  if(turn){
    twirl={sign:Math.sign(turn),start:pet.age,depth};
    contact.spun=true;
    glow=.6;
  }
  if(volume.hidden) water.feed(p.x, p.y, vx, vy, 28, 4);
  Object.assign(contact, p, {vx, vy, time: event.timeStamp});
  target = {...p, until: pet.age + 2};
};
glass.onlostpointercapture = glass.onpointercancel = glass.onpointerup = event => {
  if (contact?.id !== event.pointerId) return;
  if(event.type==='pointerup' && contact.distance<5 && event.timeStamp-contact.start<280) {
    if(contact.bellTap && event.timeStamp-lastBellTap<=350) {
      if(!pet.burst) burstStart=pet.age;
      lastBellTap=-Infinity;
    } else {
      lastBellTap=contact.bellTap ? event.timeStamp : -Infinity;
      invite(position(event));
    }
  }
  else if (event.type === 'pointerup' && !contact.spun && event.timeStamp - contact.time < 130 && Math.hypot(contact.vx, contact.vy) > 85) {
    pet.vx += .12 * contact.vx;
    pet.vy += .12 * contact.vy;
    target = null;
  }
  if (event.type!=='pointerup' || contact.distance>=5 || event.timeStamp-contact.start>=280) lastBellTap=-Infinity;
  contact = null;
};
document.querySelector('#petCall').onclick = () => invite({x: 120, y: 120});
document.querySelector('#visitChumbii').onclick = () => {
  dialog.showModal();
  resizePreview();
  loadingVolume ??= prepareVolume().catch(error => console.warn('Chumbii is using the 2D tank.',error));
  lastTime = performance.now();
  paint(lastTime);
};
dialog.onclose = () => {
  cancelAnimationFrame(frame);
  contact = target = null;
  lastBellTap=burstStart=-Infinity;
  pet.burst=null;
  remainder = 0;
};
if (['#chumbii','#chumbii-colours'].includes(location.hash)) document.querySelector('#visitChumbii').click();
