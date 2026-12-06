import {makeMaterialPhysics} from './material-physics.js';
import {makePigment} from './pigment.js';

export function setupDetailComparison(light) {
 const dialog = document.querySelector('#detailDialog');
 const canvases = [...dialog.querySelectorAll('canvas')];
 const views = canvases.map(canvas => canvas.getContext('2d'));
 const low = document.createElement('canvas');
 low.width = low.height = 120;
 const sample = low.getContext('2d');
 const overlay = document.createElement('canvas');
 overlay.width = overlay.height = 240;
 const touch = overlay.getContext('2d');
 const physics = makeMaterialPhysics();
 const {shade} = makePigment();
 const buttons = [...dialog.querySelectorAll('[data-material]')];
 const pause = dialog.querySelector('#detailPause');
 const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
 let paused = reduced, material = 4, time = 0, previous = 0, request = 0;
 let contact = null;
 const ripples = [];

 function setPause(value) {
  paused = value;
  pause.setAttribute('aria-pressed', String(paused));
  pause.textContent = paused ? 'Play motion' : 'Pause motion';
 }

 function select(value) {
  material = value;
  time = 0;
  ripples.length = 0;
  physics.clear();
  const glitter = material === 4;
  const count = glitter ? 23 : 13;
  for (let i = 0; i < count; i++) {
   const angle = i * 2.39996;
   const radius = 78 * Math.sqrt(i / count);
   physics.emit(material, 120 + radius * Math.cos(angle), 120 + radius * Math.sin(angle), .65,
    191 + i, {dx: 5 * Math.cos(angle), dy: 5 * Math.sin(angle), scale: 1, held: false});
   physics.release();
  }
  for (const button of buttons) button.setAttribute('aria-pressed', String(Number(button.dataset.material) === material));
  dialog.querySelector('#detailNote').textContent = glitter
   ? 'Look at the smallest glitter flashes. Some soften or blend together on the right.'
   : 'Look at the thin bright edges on the chrome. They soften on the right while the larger reflections stay visible.';
 }

 function draw(now) {
  const dt = Math.min(.05, (now - previous) / 1000);
  previous = now;
  if (!paused) {
   time += dt;
   physics.advance(dt);
  }
  const full = shade(light, time, physics, 10);
  sample.clearRect(0, 0, 120, 120);
  sample.drawImage(full, 0, 0, 120, 120);
  touch.clearRect(0, 0, 240, 240);
  while (ripples.length && now - ripples[0].born >= 650) ripples.shift();
  touch.lineWidth = 1.4;
  for (const {x, y, born} of ripples) {
   const age = (now - born) / 650;
   touch.strokeStyle = 'rgba(191,245,255,' + (1 - age) ** 2 + ')';
   touch.beginPath();
   touch.arc(x, y, 3 + age * 40, 0, Math.PI * 2);
   touch.stroke();
  }
  for (const [index, view] of views.entries()) {
   view.fillStyle = '#08070c';
   view.fillRect(0, 0, 240, 240);
   view.drawImage(index ? low : full, 0, 0, 240, 240);
   view.drawImage(overlay, 0, 0);
  }
  request = requestAnimationFrame(draw);
 }

 function pulse(x, y) {
  if (Math.hypot(x - 120, y - 120) > 120) return;
  ripples.push({x, y, born: performance.now()});
  if (ripples.length > 14) ripples.shift();
 }

 for (const canvas of canvases) {
  function point(event) {
   const box = canvas.getBoundingClientRect();
   return {x: (event.clientX - box.left) * 240 / box.width, y: (event.clientY - box.top) * 240 / box.height};
  }
  canvas.onpointerdown = event => {
   if (event.button !== 0 || contact) return;
   canvas.setPointerCapture(event.pointerId);
   contact = {id: event.pointerId, ...point(event)};
   pulse(contact.x, contact.y);
  };
  canvas.onpointermove = event => {
   if (contact?.id !== event.pointerId) return;
   const {x, y} = point(event);
   if (Math.hypot(x - contact.x, y - contact.y) < 12) return;
   contact = {id: event.pointerId, x, y};
   pulse(x, y);
  };
  canvas.onlostpointercapture = event => {
   if (contact?.id === event.pointerId) contact = null;
  };
  canvas.onkeydown = event => {
   if (event.key !== 'Enter' && event.key !== ' ') return;
   event.preventDefault();
   if (!event.repeat) pulse(120, 120);
  };
 }

 for (const button of buttons) button.onclick = () => select(Number(button.dataset.material));
 pause.onclick = () => setPause(!paused);
 dialog.addEventListener('close', () => {
  cancelAnimationFrame(request);
  contact = null;
 });
 function open() {
  if (dialog.open) return;
  select(material);
  setPause(paused);
  dialog.showModal();
  previous = performance.now();
  request = requestAnimationFrame(draw);
 }
 document.querySelector('#compareDetail').onclick = open;
 if (location.hash === '#detail') open();
}
