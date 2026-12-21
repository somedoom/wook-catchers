import {makeGrainTouch} from './pixel-melt.js';
import {makePatternTouch,isPattern} from './pattern-touch.js';
import {makeMaterialTouch} from './material-touch.js';
import {createSpecialEyeTouch} from './special-eye-touch.js';
import {createIrisTouch} from './iris-touch.js';
import {rippleHoldDelay} from './touch-controls.js';

const size = 240, center = size / 2, tau = 2 * Math.PI;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const radius = point => Math.hypot(point.x - center, point.y - center);
const angle = point => Math.atan2(point.y - center, point.x - center);

const rippleShapes = {
 tap: {life: 650, reach: 119, width: 8},
 splash: {life: 950, reach: 162, width: 13},
 wake: {life: 780, reach: 78, width: 12},
 drip: {life: 1100, reach: 91, width: 20},
 swell: {life: 1350, reach: 148, width: 27}
};

export function createPlaybackTouch(output) {
 const pattern=makePatternTouch(output,samplePixel);
 const motion=makeMaterialTouch(samplePixel);
 const grains=makeGrainTouch(output);
 const iris=createIrisTouch(output);
 const special=createSpecialEyeTouch(output,samplePixel);
 const usesSpecial=()=>['compound','stardust','oracle'].includes(mode);
 const usesGaze=()=>['eye','glass','feline'].includes(mode);
 const result = output.createImageData(size, size);
 let eyePoint=null, winceStart=-Infinity, gazeUntil=-Infinity, gazeX=0, gazeY=0, dilation=0;
 let rippleStrength = 1;
 let stroke=null, releaseAt=null;
 let mode = 'ripple', contact, lastTap;
 let pulses = [], rotation = 0, scale = 0, morph = 0, hue = 0;
 let touchAngle=0;
 let turn = 0, zoom = 0, fold = 0, colorShift = 0;
 const angles = new Float32Array(size * size), radii = new Float32Array(size * size);
 for (let i = 0; i < angles.length; i++) {
  const x = i % size + .5 - center, y = Math.floor(i / size) + .5 - center;
  angles[i] = Math.atan2(y, x);
  radii[i] = Math.sqrt(x * x + y * y);
 }

 function reset(next = mode) {
  grains.reset();special.reset();iris.reset();motion.reset();pattern.reset();
  mode = next;
  eyePoint=null;winceStart=gazeUntil=-Infinity;gazeX=gazeY=dilation=0;
  stroke = releaseAt = null;
  contact = lastTap = null;
  pulses = [];
  rotation = scale = morph = hue = 0;
  touchAngle = turn = zoom = fold = colorShift = 0;
 }

 function pulse(point, now, strength, headingX=0, headingY=0, shape="wake") {
  pulses.push({...point, now, strength, headingX, headingY,shape:rippleShapes[shape]});
  if (pulses.length > 14) pulses.shift();
 }

 function start(point, now, continuing=false) {
  if (releaseAt!==null) finish(now,true);
  if(mode==='kaleidoscope')touchAngle=angle(point);
  stroke={origin:point,dragged:false,lastMove:-Infinity};
  if(mode!=='ambient'&&mode!=='iris')motion.start(point,now);
  if(mode==='melt')grains.start(point);
  if(isPattern(mode))return pattern.start(point,now);
  if(usesSpecial())return special.start(point,now);
  if(mode==='iris')return iris.start(point,now);
  if (mode === 'ambient') return;
  const double = lastTap && now - lastTap.now < 320 && distance(point, lastTap) < 25;
  lastTap = null;
  contact = {start: point, point, since: now, nextDrip: now + 350,
   wake: point, lastWake: now, rim: radius(point) >= 96, moved: false, double};
  if(usesGaze()){eyePoint=point;if(!continuing)winceStart=now;return;}
  if(!continuing&&mode!=='ripple')pulse(point, now, double ? 1.7 : 1);
 }

 function move(point, now) {
  if(!stroke || releaseAt!==null)return;
  if(distance(point,stroke.origin)>5)stroke.dragged=true;
  if(stroke.dragged){stroke.lastMove=now;stroke.rendered=false;}
  motion.move(point);
  if(mode==='melt')grains.move(point);
  if(isPattern(mode))return pattern.move(point);
  if(usesSpecial())return special.move(point);
  if(mode==='iris')return iris.move(point);
  if (!contact || distance(point, contact.point) < 2) return;
  const previous = contact.point;
  contact.point = point;
  if(usesGaze()){eyePoint=point;return;}
  if (!contact.moved && distance(point, contact.start) < 5) return;
  const firstDrag = !contact.moved;
  contact.moved = true;
  contact.nextDrip = now + 350;
  if (mode === 'kaleidoscope') {
   if (contact.rim) {
    const delta = angle(point) - angle(previous);
    rotation += Math.atan2(Math.sin(delta), Math.cos(delta));
   } else {
    scale = clamp((radius(point) - radius(contact.start)) / 110, -.42, .52);
   }
   morph = .9;
  } else {
   if (mode === 'color') hue = clamp((point.x - contact.start.x) * .027, -2.7, 2.7);
   if ((mode==='ripple' && firstDrag) || (now - contact.lastWake >= 45 && distance(point, contact.wake) >= 8)) {
    const from = contact.wake;
    const length = distance(point, from);
    const count = Math.min(4, Math.ceil(length / 14));
    for (let step = 1; step <= count; step++) {
     const fraction = step / count;
     pulse({x: from.x + fraction * (point.x - from.x),
      y: from.y + fraction * (point.y - from.y)}, now, .52 / Math.sqrt(count), (point.x-from.x)/length, (point.y-from.y)/length);
    }
    contact.wake = point;
    contact.lastWake = now;
   }
  }
 }

 function end(now, cancelled = false) {
  // A flick can arrive entirely between paints. Give the final position
  // time to drive the springs before switching to their release phase.
  if(!cancelled && stroke?.dragged && (!stroke.rendered || now-stroke.lastMove<80)){
   releaseAt=stroke.lastMove+80;
   return;
  }
  finish(now,cancelled);
 }

 function finish(now,cancelled){
  releaseAt=stroke=null;
  motion.end(now,cancelled);
  if(mode==='melt')grains.end(now);
  if(isPattern(mode))return pattern.end(now,cancelled);
  if(usesSpecial())return special.end(now,cancelled);
  if(mode==='iris')return iris.end(now,cancelled);
  if(mode==='ripple' && contact && !cancelled && !contact.moved){
   const duration=now-contact.since;
   if(duration>=rippleHoldDelay){
    pulse(contact.start,now,.85+.8*clamp((duration-rippleHoldDelay)/800,0,1),0,0,'swell');
   }else if(contact.double){
    pulse(contact.start,now,1.65,0,0,'splash');
    pulse(contact.start,now+95,.78,0,0,'tap');
   }else{
    pulse(contact.start,now,1.25,0,0,'tap');
   }
  }
  if (contact && !cancelled && !contact.moved && !contact.double && now - contact.since < rippleHoldDelay) {
   lastTap = {...contact.start, now};
  }
  if(usesGaze()&&contact){
   gazeUntil=cancelled?now:now+420;
   if(cancelled)winceStart=-Infinity;
  }
  contact = null;
  // Settle from the equivalent nearest orientation after a multi-turn rim sweep.
  turn = Math.atan2(Math.sin(turn),Math.cos(turn));
  rotation = scale = morph = hue = 0;
 }

 function draw(source, now, elapsed, count, holdFolds=false, pupil=null, particles=null, profile=null, pose=null, sensor=null) {
  if(releaseAt!==null){
   if(!stroke.rendered)releaseAt=Math.max(releaseAt,now+48);
   if(now>=releaseAt)finish(now,false);
  }
  if(stroke)stroke.rendered=true;
  if(mode==='melt'&&pose?.bank){
   if(!grains.draw(now,elapsed,pose,sensor))output.drawImage(source.canvas,0,0);
   return;
  }
  const strength=mode==='ripple'?rippleStrength*.65:mode==='color'?1:usesGaze()?.32:.58;
  source=motion.draw(source,now,elapsed,profile,strength,mode==='tiles' ? pose?.grid??2 : 1);
  if(isPattern(mode))return pattern.draw(source,now,elapsed,mode,pose);
  if(usesSpecial())return special.draw(source,now,elapsed,mode);
  if(mode==='iris')return iris.draw(source,now,particles,profile);
  if(usesGaze()){
   drawEye(source,now,elapsed,pupil);
   return;
  }
  const lifetime = mode === 'color' ? 1450 : mode === 'ripple' ? 1150 : 820;
  pulses = pulses.filter(wave => now - wave.now < (mode==='ripple'?wave.shape.life:lifetime));
  if (contact && now >= contact.nextDrip && (mode!=='ripple'||!contact.moved)) {
   if (mode === 'kaleidoscope') morph = Math.max(morph, .8);
   else if(mode==='ripple')pulse(contact.start,now,.55,0,0,'drip');
   else pulse(contact.point, now, .85);
   contact.nextDrip = now + (mode==='ripple'?440:240);
  }
  const ease = 1 - Math.exp(-Math.max(0, elapsed) / (contact ? 42 : 145));
  turn += (rotation - turn) * ease;
  zoom += (scale - zoom) * ease;
  fold += (morph - fold) * ease;
  colorShift += (hue - colorShift) * ease;
  const pressed=mode==='ripple' && contact && !contact.moved;
  if (!pressed && !holdFolds && !pulses.length && Math.abs(colorShift) + Math.abs(turn) + Math.abs(zoom) + fold < .008) {
   output.drawImage(source.canvas, 0, 0);
   return;
  }

  const data = source.getImageData(0, 0, size, size).data;
  const dest = result.data;
  const waves = pulses.filter(wave=>wave.now<=now).map(wave => {
   const age = Math.max(0, now - wave.now) / (mode==='ripple'?wave.shape.life:lifetime);
   if(mode==='ripple'){
    const attack=Math.min(1,age*40);
    const radius=3+age*wave.shape.reach, width=wave.shape.width;
    return {...wave,radius,width,extent:(width+radius)/.76,gain:attack*rippleStrength*wave.strength*(1-age)**1.5};
   }
   return {...wave, radius: 3 + age * 110, extent: 60 + age * 205, gain: wave.strength * (1 - age) ** 2};
  });
  if(pressed){
   const charge=1-Math.exp(-Math.max(0,now-contact.since)/430);
   const radius=4+15*charge, width=4+8*charge;
   waves.push({...contact.start,headingX:0,headingY:0,radius,width,extent:radius+width,
    gain:rippleStrength*(.38+.78*charge)});
  }
  const bloom = mode === 'kaleidoscope'
   ? waves.reduce((total, wave) => total + .19 * wave.gain * Math.min(1, (now - wave.now) / 85), 0) : 0;
  const sector = tau / count;
  // A captured rosette already has mirrors. Stretch one recorded wedge
  // to the requested count, using the touched sector for material motion.
  const original=pose?.fold??count;
  const segment=Math.floor(touchAngle*original/Math.PI);
  const axis=(segment+(segment&1))*Math.PI/original;
  const direction=(segment&1?-1:1)*count/original;
  const kaleidoscope = mode === 'kaleidoscope', colorFlow = mode === 'color';
  for (let y = 0; y < size; y++) {
   for (let x = 0; x < size; x++) {
    const index = (y * size + x) * 4;
    let sx = x, sy = y, color = 0, crest = 0;
    if (kaleidoscope) {
     const rotated = angles[index / 4] - turn;
     const wrapped = ((rotated % sector) + sector) % sector;
     const folded = Math.min(wrapped, sector - wrapped);
     const mirrored = axis + folded * direction;
     const radial = radii[index / 4];
     const petal = Math.cos(rotated * count);
     const opening = (zoom+.12*fold) * (.55 + .45 * petal) + bloom * (.65 + .35 * petal);
     const r = radial / (1 + opening * Math.sin(Math.min(1,radial/130)*Math.PI*.85));
     sx = center - .5 + r * Math.cos(mirrored);
     sy = center - .5 + r * Math.sin(mirrored);
    } else {
     for (const wave of waves) {
      const dx = x - wave.x, dy = y - wave.y;
      if (Math.abs(dx) > wave.extent || Math.abs(dy) > wave.extent) continue;
      const along=dx*wave.headingX+dy*wave.headingY;
      // A moving fingertip leaves a wider fan behind it and compresses the front.
      const r = Math.sqrt(dx * dx + dy * dy) + along*.24;
      if(colorFlow){
       const width=11+wave.radius*.39;
       const curl=6*Math.sin(dy*.055+wave.radius*.032);
       const band=(r-wave.radius*.72+curl)/width;
       if(Math.abs(band)<2.8){
        const flow=wave.gain*Math.exp(-band*band);
        color+=flow*(.67+colorShift*.46);
        sx-=flow*(.21*dx-.12*dy);
        sy-=flow*(.21*dy+.12*dx);
       }
       continue;
      }
      const offset = r - wave.radius;
      if (Math.abs(offset) > wave.width) continue;
      const envelope = 1 - (offset / wave.width) ** 2;
      const strength = wave.gain * envelope * envelope;
      if (r > 0) {
       const slope = Math.sin(offset * 4.8 / wave.width) * strength;
       crest += slope;
       const shift = 6 * slope / r;
       sx += dx * shift;
       sy += dy * shift;
      }
     }
    }
    samplePixel(data, dest, index, sx, sy, 1);
    if (crest !== 0) {
     const glint = Math.min(.56, Math.max(0,crest)*.38);
     const shade = 1 + Math.max(-.45, Math.min(0,crest)*.32);
     for(let ch=0;ch<3;ch++){
      const v=dest[index+ch];
      dest[index+ch]=v*(shade+glint*.72);
     }
    }
    if (Math.abs(color) > .008) {
     // Rotate chroma about the grayscale axis while preserving the average intensity.
     const red = dest[index], green = dest[index + 1], blue = dest[index + 2];
     const mid = (red + green + blue) / 3;
     const cosine = Math.cos(color), sine = Math.sin(color) / Math.sqrt(3);
     dest[index] = mid + (red - mid) * cosine + (blue - green) * sine;
     dest[index + 1] = mid + (green - mid) * cosine + (red - blue) * sine;
     dest[index + 2] = mid + (blue - mid) * cosine + (green - red) * sine;
     // Silver and monochrome artwork pick up an interference tint along the flow.
     const neutral=1-(Math.max(red,green,blue)-Math.min(red,green,blue))/255;
     const tint=neutral*Math.sin(Math.min(Math.PI/2,Math.abs(color)))*mid*(1-mid/255)*.85;
     dest[index]+=tint*Math.sin(color+.5);
     dest[index+1]+=tint*Math.sin(color+2.6);
     dest[index+2]+=tint*Math.sin(color+4.7);
    }
   }
  }
  output.putImageData(result, 0, 0);
 }

 function drawEye(source,now,elapsed,pupil){
  const requested=contact&&(pupil||mode==='glass'||mode==='feline')?clamp((now-contact.since-180)/850,0,1):0;
  dilation+=(requested-dilation)*(1-Math.exp(-elapsed/(requested>dilation?85:240)));
  const target=contact||now<gazeUntil?eyePoint:null;
  const feline = mode === 'feline';
  const trackingTime = feline ? 44 : 75;
  const follow = 1-Math.exp(-elapsed/(target ? trackingTime : 165));
  const reachX = feline ? .36 : .28;
  const reachY = feline ? .23 : .18;
  gazeX += ((target ? (target.x-center)*reachX : 0)-gazeX)*follow;
  gazeY += ((target ? (target.y-center)*reachY : 0)-gazeY)*follow;
  const age = Math.max(0,now-winceStart);
  const closeTime = feline ? 56 : 85;
  const openTime = feline ? 165 : 230;
  const blink = age<closeTime ? Math.sin(Math.max(0,age)/closeTime*Math.PI/2)
   : Math.max(0,1-(age-closeTime)/openTime)**2;
  if(blink===0&&dilation<.002&&Math.abs(gazeX)+Math.abs(gazeY)<.035){
   output.drawImage(source.canvas,0,0);return;
  }
  const pixels=source.getImageData(0,0,size,size).data;
  const dest=result.data;
  dest.set(pixels);
  const px=pupil?.x??center,py=pupil?.y??center;
  const width=feline?126:118,radius=feline?106:87;
  for(let x=0;x<size;x++){
   const u=(x-center)/width;
   if(Math.abs(u)>=1)continue;
   // Pin the corners of the almond and leave the outer face stationary.
   const arch=1-u*u, lid=(feline?93:85)*arch, outer=Math.min(120,lid+26);
   const opening=lid*(1-.89*blink);
   for(let y=Math.ceil(center-outer);y<center+outer;y++){
    const dy=y-center, height=Math.abs(dy);
    const sampleHeight=height<opening?height*lid/opening:
     lid+(height-opening)*(outer-lid)/(outer-opening);
    const sy=Math.sign(dy)*sampleHeight;
    // Follow the moving recorded pupil. Ease to zero at the lid and rim.
    const lens=Math.max(0,1-((x-px)**2+(center+sy-py)**2)/(radius*radius));
    const gain=lens*Math.min(1,(outer-sampleHeight)/24);
    let sourceX=x-gazeX*gain;
    let sourceY=center+sy-gazeY*gain;
    if(mode==='glass'){
     const focus=dilation*gain*.39;
     sourceX+=(px-sourceX)*focus;sourceY+=(py-sourceY)*focus;
    }
    if((pupil||mode==='feline')&&dilation>.002&&mode!=='glass'){
     // Stretch the slit horizontally, tapering at both tips and the outer iris.
     const dx=sourceX-px,dy=sourceY-py;
     const mask=Math.max(0,1-(dx/82)**2-(dy/76)**2);
     sourceX-=dx*mask*mask*.76*dilation*(pupil?.weight??1);
    }
    samplePixel(pixels,dest,(y*size+x)*4,sourceX,sourceY,1);
   }
  }
  output.putImageData(result,0,0);
 }

 return {start, move, end, reset, draw, setStrength(value){rippleStrength=value;}};
}

function samplePixel(source, dest, index, x, y, mix) {
 const dx = x - center, dy = y - center, squared = dx * dx + dy * dy;
 if (squared > (center - 1) ** 2) {
  const inset = (center - 1) / Math.sqrt(squared);
  x = center + dx * inset;
  y = center + dy * inset;
 }
 const left = Math.floor(x), top = Math.floor(y);
 const horizontal = x - left, vertical = y - top;
 const offset = (top * size + left) * 4;
 const right = left < size - 1 ? 4 : 0;
 const bottom = top < size - 1 ? size * 4 : 0;
 for (let c = 0; c < 4; c++) {
  const row = offset + c;
  const a = source[row] + (source[row + right] - source[row]) * horizontal;
  const b = source[row + bottom] + (source[row + bottom + right] - source[row + bottom]) * horizontal;
  const sample = a + (b - a) * vertical;
  dest[index + c] = mix === 1 ? sample : dest[index + c] + (sample - dest[index + c]) * mix;
 }
}
