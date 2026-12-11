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
hatch(pet, 1.72, .8, Math.random);
pet.hue = 189;
pet.bend = .28;
const restRadius = pet.r;
for (const arm of pet.arms) arm.restStep = arm.step;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let depth = .55, target = null, contact = null, glow = 0, ring = null;
let frame, lastTime, remainder = 0;
const dt = 1 / 60;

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
  pet.age += dt;
  const radial = Math.hypot(pet.x - 120, pet.y - 120) / 120;
  const near = contact ? 1 : .48 + .31 * Math.sin(pet.age * .43) - .25 * radial;
  depth += (near - depth) * dt * 1.6;
  const zoom = .73 + .45 * depth;
  pet.r = restRadius * zoom;
  for (const arm of pet.arms) arm.step = arm.restStep * zoom;
  swim(pet, dt, pet.age, ink, water);
  if (target && (contact || pet.age < target.until)) {
    const dx = target.x - pet.x, dy = target.y - pet.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dx, -dy) - pet.angle;
    if (distance > 6) pet.angle += Math.atan2(Math.sin(angle), Math.cos(angle)) * dt * 2.3;
    const pull = Math.min(3, 95 / Math.max(1, distance));
    pet.vx += dx * pull * dt;
    pet.vy += dy * pull * dt;
  }
  const drag = Math.exp(-dt * (contact ? 2.3 : 1.15));
  pet.vx *= drag;
  pet.vy *= drag;
  pet.x += dt * pet.vx;
  pet.y += dt * pet.vy;
  keepInside(pet, 117 - pet.r * 1.6);
  water.step([], dt);
  // Match the fallback chain roots to the projected margin of the 3D bell.
  const rimPhase = pet.swim * 2*Math.PI - .93*.93*.95 + Math.PI*.5;
  const rimPolar = (Math.sin(rimPhase+3)*.15+.5)*.93*Math.PI;
  pet.span = pet.r*Math.sin(rimPolar)*(1.3+.30*Math.sin(rimPhase));
  pet.lip = -pet.r*Math.cos(rimPolar);
  pet.pitch = .32+.20*Math.sin(pet.age*.37);
  trail(pet, dt, pet.age, null, water, []);
  for (const arm of pet.arms) {
    for (const node of arm.nodes) keepInside(node, 119);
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
  call(p);
};
glass.onpointermove = event => {
  if (contact?.id !== event.pointerId) return;
  const p = position(event);
  const elapsed = Math.max(.008, (event.timeStamp - contact.time) / 1000);
  const bound = v => Math.max(-180, Math.min(180, v));
  const vx = bound((p.x - contact.x) / elapsed), vy = bound((p.y - contact.y) / elapsed);
  water.feed(p.x, p.y, vx, vy, 28, 4);
  Object.assign(contact, p, {vx, vy, time: event.timeStamp});
  target = {...p, until: pet.age + 2};
};
glass.onlostpointercapture = glass.onpointercancel = glass.onpointerup = event => {
  if (contact?.id !== event.pointerId) return;
  if (event.type === 'pointerup' && event.timeStamp - contact.time < 130 && Math.hypot(contact.vx, contact.vy) > 45) {
    pet.vx += .38 * contact.vx;
    pet.vy += .38 * contact.vy;
    target = null;
  }
  contact = null;
};
document.querySelector('#petCall').onclick = () => call({x: 120, y: 120});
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
