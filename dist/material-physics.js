// The simulation runs in display pixels and seconds, independently of the optical mode.
import {makeMaterialBodies} from './material-bodies.js';
const STEP = 1 / 60;
const CENTER = 120;
const TAU = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function generator(seed) {
  const next=() => {
    seed = (seed + 0x6d2b79f5) | 0;
    let bits = Math.imul(seed ^ seed >>> 15, seed | 1);
    bits ^= bits + Math.imul(bits ^ bits >>> 7, bits | 61);
    return ((bits ^ bits >>> 14) >>> 0) / 4294967296;
  };
  next.state=()=>seed>>>0;
  return next;
}

function contain(body, bounce) {
  const dx = body.x - CENTER, dy = body.y - CENTER;
  const distance = Math.hypot(dx, dy);
  const overlap = distance + body.r - 119;
  if (overlap <= 0) return false;
  const nx = dx / distance, ny = dy / distance;
  body.x -= overlap * nx;
  body.y -= overlap * ny;
  const impulse = (1 + bounce) * Math.max(0, body.vx * nx + body.vy * ny);
  body.vx -= impulse * nx;
  body.vy -= impulse * ny;
  return true;
}

function contacts(bodies, honey) {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j], dx = b.x - a.x, dy = b.y - a.y;
      const reach = a.r + b.r;
      if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
      const distance = Math.hypot(dx, dy);
      const overlap = reach * (honey ? .74 : .98) - distance;
      if (overlap <= 0) continue;
      const nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0;
      const share = b.r ** 2 / (a.r ** 2 + b.r ** 2);
      const push = overlap * (honey ? .33 : .65);
      a.x -= nx * push * share; a.y -= ny * push * share;
      b.x += nx * push * (1 - share); b.y += ny * push * (1 - share);
      const dvx = b.vx - a.vx, dvy = b.vy - a.vy;
      const normal = Math.min(0, dvx * nx + dvy * ny);
      const ix = honey ? .16 * dvx + .52 * normal * nx : 1.42 * normal * nx;
      const iy = honey ? .16 * dvy + .52 * normal * ny : 1.42 * normal * ny;
      a.vx += ix * share; a.vy += iy * share;
      b.vx -= ix * (1 - share); b.vy -= iy * (1 - share);
      if (!honey && overlap > .35) {
        a.axis = b.axis = Math.atan2(ny, nx);
        a.squash = Math.max(a.squash, Math.min(.18, overlap / a.r * .35));
        b.squash = Math.max(b.squash, Math.min(.18, overlap / b.r * .35));
      }
    }
  }
}

export function makeMaterialPhysics({iris=false}={}) {
  const matter = makeMaterialBodies();
  const bubbles = [], honey = [], threads = [], bursts = [];
  const anchors=iris?new WeakMap():null;
  let remainder = 0, time = 0, lastBead = null;

  function emit(mat, x, y, pressure, seed, motion) {
    const {dx, dy, scale, held} = motion;
    const rand = generator(seed);
    if (mat !== 1 && mat !== 2) return matter.emit(mat, x, y, pressure, rand, motion);
    if (mat === 2) {
      const count = held && rand() < .55 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const r = Math.max(1.8, (5 + 12 * rand() ** 1.5) * (.77 + pressure * .43) * scale * (i ? .55 : 1));
        const a = rand() * TAU;
        const bubble = {site:motion.site,mat:2,tint:motion.tint??0,x: x + Math.cos(a) * r * .55, y: y + Math.sin(a) * r * .55, r,
          vx: (rand() - .5) * 21 + dx * 1.4, vy: -9 - rand() * 11 + dy,
          age: 0, phase: rand() * TAU, rate: .55 + rand() * .85, life: 2.6 + rand() * 4.2,
          rimTime: 0, rimLife: .38 + rand() * 1.25, squash: 0, axis: a};
        contain(bubble, .2);
        if (bubbles.length >= 56) burst(bubbles.shift());
        bubbles.push(bubble);
      }
      return;
    }
    const r = Math.max(1.35, (3 + 2.6 * rand()) * (.76 + pressure * .5) * scale);
    const bead = {site:motion.site,mat:1,tint:motion.tint??0,x: x + (rand() - .5) * r * .6, y, r, vx: dx + (rand() - .5) * 5, vy: 3 + dy * .7};
    contain(bead, .03);
    if (honey.length >= 150) {
      const oldest = honey.shift();
      for (let i = threads.length - 1; i >= 0; i--) {
        if (threads[i].a === oldest || threads[i].b === oldest) threads.splice(i, 1);
      }
    }
    honey.push(bead);
    if (lastBead) {
      const rest = (lastBead.r + r) * .86;
      if (Math.hypot(bead.x - lastBead.x, bead.y - lastBead.y) < rest * 3.2) {
        threads.push({a: lastBead, b: bead, rest});
      }
    }
    lastBead = bead;
  }

  function burst(b) {
    if (bursts.length >= 24) bursts.shift();
    bursts.push({tint:b.tint,x: b.x, y: b.y, r: b.r, phase: b.phase, age: 0,
      vx:b.vx*.36,vy:b.vy*.36,duration:.39+Math.min(.14,b.r*.006)});
    // The retracting film kicks the nearest films and floating material.
    for(const group of [bubbles,honey,matter.bodies])for(const a of group){
      if(a===b||a.mat===15||a.mat===11&&a.warmth<.02)continue;
      const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
      if(!d||d>b.r*2.4+a.r+10)continue;
      const kick=52*Math.min(1,b.r/9)*Math.min(1,7/a.r)*(1-d/(b.r*2.4+a.r+10))/d;
      a.vx+=dx*kick;a.vy+=dy*kick;
      if(a.mat===2){a.squash=Math.max(a.squash,.14);a.axis=Math.atan2(dy,dx);}
    }
  }
  function pop(b){
    const index=bubbles.indexOf(b);
    if(index<0)return false;
    bubbles.splice(index,1);burst(b);return true;
  }

  function stir(x, y, dx, dy, size) {
    matter.stir(x, y, dx, dy, size);
    for (const bodies of [bubbles, honey]) {
      for (const b of bodies) {
        const weight = Math.max(0, 1 - Math.hypot(b.x - x, b.y - y) / (b.r + 25 * size));
        b.vx = clamp(b.vx + dx * weight * 1.8, -100, 100);
        b.vy = clamp(b.vy + dy * weight * 1.8, -100, 100);
      }
    }
  }

  function displaceFilms() {
    for (const b of bubbles) {
      for (const h of honey) {
        const dx = b.x - h.x, dy = b.y - h.y, reach = b.r + h.r;
        if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue;
        const dist = Math.hypot(dx, dy);
        if (dist >= reach) continue;
        const nx = dist ? dx / dist : 0, ny = dist ? dy / dist : -1;
        const overlap = reach - dist;
        b.x += nx * overlap * .52; b.y += ny * overlap * .52;
        h.x -= nx * overlap * .085; h.y -= ny * overlap * .085;
        // The syrup wets the film. A sliding bubble drags the strand
        // sideways while the bead weighs down the bubble.
        const slip=(b.vy-h.vy)*nx-(b.vx-h.vx)*ny;
        const shear=slip*Math.min(.32,.05+overlap/reach);
        b.vx+=ny*shear;b.vy-=nx*shear;
        h.vx-=ny*shear*.18;h.vy+=nx*shear*.18;
        const approach = Math.min(0, (b.vx - h.vx) * nx + (b.vy - h.vy) * ny);
        b.vx -= nx * approach * .68; b.vy -= ny * approach * .68;
        h.vx += nx * approach * .12; h.vy += ny * approach * .12;
        b.axis = Math.atan2(ny, nx);
        b.squash = Math.max(b.squash, Math.min(.17, overlap / b.r * .35));
      }
    }
  }

  function step(flow) {
    time += STEP;
    if(anchors){
      for(const population of [matter.bodies,honey,bubbles])for(const b of population){
        let root=anchors.get(b);
        if(!root){root={x:b.x,y:b.y};anchors.set(b,root);}
        const twist=flow?.mode===18?time*.49:.035*Math.sin(.8*time+root.y*.03);
        const u=root.x-120,v=root.y-120;
        const x=120+u*Math.cos(twist)-v*Math.sin(twist),y=120+v*Math.cos(twist)+u*Math.sin(twist);
        b.vx+=(x-b.x)*STEP*16;b.vy+=(y-b.y)*STEP*16;
      }
    }
    if(flow){
      flow.step?.(STEP);
      for(const b of bubbles)flow.push(b,STEP,8);
      for(const b of honey)flow.push(b,STEP,3.9);
    }
    matter.advance(STEP,flow,honey,bubbles);
    for (let i = bursts.length - 1; i >= 0; i--) {
      if ((bursts[i].age += STEP) > bursts[i].duration) bursts.splice(i, 1);
    }
    for (let i = threads.length - 1; i >= 0; i--) {
      const {a, b, rest} = threads[i], dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > rest * 3.7) { threads.splice(i, 1); continue; }
      if (dist <= rest) continue;
      const stretch = STEP * (dist - rest) * 26 / dist;
      a.vx += dx * stretch; a.vy += dy * stretch;
      b.vx -= dx * stretch; b.vy -= dy * stretch;
    }
    for (const b of honey) {
      b.vx *= .982; b.vy = (b.vy + (91 + b.r * 1.3) * STEP) * .986;
      b.x += b.vx * STEP; b.y += b.vy * STEP;
    }
    contacts(honey, true);

    for (const b of bubbles) {
      b.age += STEP;
      b.squash *= .92;
      const drift = Math.sin(b.phase + b.age * b.rate) + .46 * Math.cos(time * .74 + b.y * .031);
      b.vx = (b.vx + drift * 15 * STEP) * .986;
      b.vy = (b.vy - (18 + b.r * .68) * STEP) * .985;
      b.x += b.vx * STEP; b.y += b.vy * STEP;
    }
    contacts(bubbles, false);
    displaceFilms();
    for (const b of honey) if (contain(b, .015)) { b.vx *= .95; b.vy *= .95; }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (contain(b, .32) && b.y < CENTER) b.rimTime += STEP;
      if (b.popped || b.age > b.life || b.rimTime > b.rimLife) pop(b);
    }
  }

  return {bubbles, honey, threads, bursts, pop, bodies:matter.bodies, emit, stir, paint:matter.paint,renderCheckpoint:matter.renderCheckpoint,
    checkpoint(includeIris=false) {
      if((iris&&!includeIris)||honey.length||threads.length)return null;
      const state=matter.checkpoint();
      if(!state)return null;
      const roots=iris?[...bubbles,...state.particles].map(b=>anchors.get(b)??b):null;
      return {...state,bubbles,bursts,time,roots};
    },
    replaceSite(site) {
      // Iris deposits are independent. A site owns one batch of grains,
      // a single unlinked honey bead, or a film. Ink diffuses freely.
      for(const group of [matter.bodies,honey,bubbles]){
        for(let i=group.length-1;i>=0;i--)if(group[i].site===site){
          group[i].alive=false;group.splice(i,1);
        }
      }
    },
    release() { lastBead = null; matter.release(); },
    advance(dt,flow=null) {
      remainder += clamp(dt, 0, .16);
      let steps=0;
      while (remainder + 1e-9 >= STEP) { step(flow); remainder -= STEP; steps++; }
      return steps;
    },
    clear() {
      bubbles.length = honey.length = threads.length = bursts.length = 0;
      lastBead = null; remainder = time = 0; matter.clear();
    }
  };
}
