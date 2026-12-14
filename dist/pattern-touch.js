// These gestures deform the current material frame after its local spring
// response. All offsets decay to zero, so playback never accumulates blur.
import {mirrorAxis} from './symmetry.js';
const {sin, cos, atan2, hypot, exp, min, max, abs, PI} = Math;
const tau = 2 * PI;
const size = 240;
const center = 120;
const patterns = new Set(['oil','vortex','bloom','lava','tiles','weave','melt',
  'aurora','shell','silk','crystal','solar','free']);
export const isPattern = mode => patterns.has(mode);

export function makePatternTouch(output, sample) {
 const result = output.createImageData(size, size);
 let origin, point, down, dragging, tapped, hold, dx, dy, turn, rotation, aimX, aimY;

 function reset() {
  origin = point = null;
  tapped = -Infinity;
  dragging = false;
  hold = dx = dy = turn = rotation = 0;
  aimX = aimY = center;
 }
 reset();

 function start(p, now) {
  origin = point = p;
  down = now;
  dragging = false;
  rotation = 0;
  tapped = -Infinity;
  aimX = p.x;
  aimY = p.y;
 }
 function move(p) {
  if (!point) return;
  if (hypot(p.x-origin.x, p.y-origin.y)>5) dragging = true;
  const u = point.x-center, v = point.y-center;
  const x = p.x-center, y = p.y-center;
  if (dragging && hypot(u,v)>16 && hypot(x,y)>16) {
   rotation += atan2(u*y-v*x, u*x+v*y);
  }
  point = p;
 }
 function end(now, cancelled) {
  if (point && !cancelled && !dragging && now-down<280) tapped = now;
  point = null;
 }

 function draw(src, now, dt, mode, pose) {
  const ease = 1-exp(-max(0,dt)/(point ? 60 : 185));
  const moving = point && dragging;
  const pressure = point && !dragging ? min(1,max(0,(now-down-230)/440)) : 0;
  hold += (pressure-hold)*ease;
  dx += ((moving ? (point.x-origin.x)/100 : 0)-dx)*ease;
  dy += ((moving ? (point.y-origin.y)/100 : 0)-dy)*ease;
  turn += ((moving ? rotation : 0)-turn)*ease;
  if (point) {
   aimX += (point.x-aimX)*ease;
   aimY += (point.y-aimY)*ease;
  }
  const age = max(0,(now-tapped)/1000);
  const pulse = age<.92 ? sin(min(1,age/.09)*PI/2)*(1-age/.92)**1.6 : 0;
  // Free play uses the full material response without an additional pattern.
  if (mode==='free' || hold+abs(dx)+abs(dy)+abs(turn)+pulse<.001) {
   output.drawImage(src.canvas,0,0);
   return;
  }
  const data = src.getImageData(0,0,size,size).data;
  const dest = result.data;
  dest.set(data);
  const aim = atan2(aimY-center,aimX-center);
  const at = hypot(aimX-center,aimY-center);
  const folds = pose?.fold ?? 10, phase = pose?.phase ?? 0;
  const time = now/1000;
  const side=size/(pose?.grid??2), scale=side/center;
  const tileX=mirrorAxis(aimX,side), tileY=mirrorAxis(aimY,side);
  const direction=x=>Math.floor(x/side)%2?-1:1;
  // After crossing a seam, the copy under the finger still follows it.
  const slideX=direction(aimX)*dx*min(90,26/scale);
  const slideY=direction(aimY)*dy*min(90,26/scale);
  for (let x=0; x<size; x++) {
   const u=x-center, w=x-aimX;
   const column=exp(-w*w/2400);
   const wave = pulse ? pulse*exp(-(((abs(w)-age*155)/24)**2))*cos(w*.09-age*14) : 0;
   for (let y=0; y<size; y++) {
    const v=y-center, h=y-aimY, radius2=u*u+v*v;
    if (radius2>=center*center) continue;
    const near=exp(-(w*w+h*h)/3100);
    let sx=x, sy=y;
    switch (mode) {
     case 'oil': {
      const bristle=1+.18*sin(y*1.8+x*.15);
      const press=near*(hold*.46+pulse*.64);
      sx-=w*press+near*bristle*(dx*39+pulse*8);
      sy-=h*press+near*bristle*dy*39;
      break;
     }
     case 'vortex': {
      const spin=near*(pulse*1.6+hold*(1.9+.32*sin(time*4))+dx*1.6-dy);
      sx=aimX+w*cos(spin)-h*sin(spin);
      sy=aimY+w*sin(spin)+h*cos(spin);
      break;
     }
     case 'lava': {
      const buoyancy=exp(-(w*w+(h+hold*22)**2)/1500);
      sx-=buoyancy*(dx*32+w*(pulse*.48+hold*.28));
      sy+=buoyancy*(pulse*21+hold*(35+5*sin(time*4))-dy*30);
      break;
     }
     case 'tiles': {
      const mx=(mirrorAxis(x+.5,side)-tileX)*center;
      const my=(mirrorAxis(y+.5,side)-tileY)*center;
      const lens=exp(-(mx*mx+my*my)/1400)*scale;
      const mag=pulse*.8+hold*.56;
      sx-=direction(x)*lens*(mx*mag+slideX);
      sy-=direction(y)*lens*(my*mag+slideY);
      break;
     }
     case 'weave': {
      const pluck=pulse*sin(time*20)*13;
      const horizontal=sin(x*.38)*sin(y*.38)>0;
      if (horizontal) sx-=near*(pluck+hold*12*sin(y*.38)+dx*31+dy*9);
      else sy-=near*(pluck+hold*12*cos(x*.38)+dy*31+dx*9);
      break;
     }
     case 'melt': {
      const block=Math.floor(x/4);
      const drop=exp(-((block*4+2-aimX)**2)/1150)*(.68+.32*sin(block*17));
      const fall=drop*(pulse*28+hold*48+dy*36);
      sy-=4*Math.round(fall/4);
      sx-=4*Math.round(drop*dx*6);
      break;
     }
     case 'aurora':
      sx-=dx*column*(34+v*.21)+hold*column*5*sin(v*.055+time*4);
      sy+=wave*28+column*(hold*(34+6*sin(time*5+w*.07))-dy*39);
      break;
     case 'silk': {
      const pleat=sin((w+h)*.16-time*4);
      const shift=near*(pulse*13*cos((w-h)*.14)+hold*12*pleat);
      sx+=shift-near*dx*24;
      sy-=shift+near*dy*24;
      break;
     }
     default: {
      const a=atan2(v,u), r=Math.sqrt(radius2), q=r/center;
      const fan=(1+cos(a-aim))*.5;
      let twist=0, scale=1;
      if (mode==='bloom') {
       let angle=phase;
       let whorl=max(-1,min(1,(r-38)/9));
       if(pose?.rings){
        const rings=pose.rings;
        let i=rings.length-1;
        while(i>0 && r<rings[i].inner)i--;
        angle=rings[i].phase;
        const seam=rings[i].inner || rings[i].outer*.43;
        whorl=min(1,(r-seam)/6);
        if(i===0)whorl=max(-1,whorl);
       }
       const petal=.5+.5*whorl*cos(8*(a-angle));
       scale-=(hold*(.15+.13*petal)+pulse*fan**4*(.24+.23*petal))*(1-.84*q**4);
       twist=turn*.65+dx*.36+dy*(q-.5)*.9+hold*.07*whorl*sin(8*(a-angle));
      } else if (mode==='shell') {
       const front=pulse ? pulse*exp(-((Math.log((r+8)/(max(35,at)+8))+age*2.6)**2)/.17) : 0;
       twist=front*.72+hold*1.55*(1-q)+turn*.72+dx*(1.35-q);
       scale+=.17*hold-.22*dy-.12*front;
      } else if (mode==='crystal') {
       const arc=(a-phase)*folds/tau, sector=Math.round(arc);
       const facet=1-2*abs(arc-sector);
       const distance=Math.acos(max(-1,min(1,cos(phase+sector*tau/folds-aim))));
       const strike=pulse ? pulse*exp(-(((distance-age*4.6)/.65)**2)) : 0;
       scale+=facet*((hold*fan**3+strike)*.47+dy*.32);
       twist=turn*.5+dx*.42+facet*dy*.14;
      } else if (mode==='solar') {
       const rays=.7+.3*cos(a*9-time*3);
       scale-=fan**6*rays*(pulse*.52+hold*.42);
       twist=(turn*.6+dx*.55-dy*.32)*q;
      }
      sx=center+scale*(u*cos(twist)+v*sin(twist));
      sy=center+scale*(v*cos(twist)-u*sin(twist));
     }
    }
    const i=4*(y*size+x);
    if ((sx-center)**2+(sy-center)**2>center**2) {
     dest[i]=dest[i+1]=dest[i+2]=0;
    } else {
     sample(data,dest,i,sx,sy,1);
    }
   }
  }
  output.putImageData(result,0,0);
 }
 return {reset,start,move,end,draw};
}
