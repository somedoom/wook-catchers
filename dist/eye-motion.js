// Gaze targets are in display pixels. Quantize cues at creation so the exported
// performance uses the same targets and response times as the live eye.
export const isEye = mode => mode === 5 || (mode >= 15 && mode <= 19);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function makeEyeMotion(emit, random = Math.random) {
  const pose = {x:120, y:120, blink:0,pressure:0,scatter:0};
  let tx=120, ty=120, lag=100, untilLook=0, untilBlink=3, followUp=null;
  let age=1, duration=.25, strength=1, doubleBlink=false;
  function aim(x,y,ms) {
    const a=Math.round(clamp(x,77,163)), b=Math.round(clamp(y,91,149)), c=Math.round(ms/4);
    if(a===tx&&b===ty&&c*4===lag)return;
    tx=a; ty=b; lag=c*4; emit('gaze',a,b,c);
  }
  function blink(power,seconds){
    strength=Math.round(power*255)/255;duration=Math.round(seconds*100)/100;age=0;
    emit('blink',Math.round(strength*255),Math.round(duration*100),0);
  }
  function direct(p,mode){
    followUp=null;untilLook=.8;
    aim(120+(p.x-120)*.41,120+(p.y-120)*.30,mode===16?44:mode===15?124:76);
  }
  function wince(p,mode){
    followUp=null;untilLook=.68;untilBlink=2+random()*2;doubleBlink=false;
    aim(120-(p.x-120)*.16,120-(p.y-120)*.11,52);
    blink(.99,mode===16?.26:mode===15?.46:.34);
    if(mode===5)pose.scatter=1;
  }
  function enter(){
    pose.x=tx=120;pose.y=ty=120;pose.blink=pose.scatter=pose.pressure=0;lag=100;
    age=1;untilLook=.22+random()*.36;untilBlink=1.8+random()*2.6;followUp=null;doubleBlink=false;
  }
  function snapshot(){
    emit('eyePose',Math.round(pose.x),Math.round(pose.y),0);
    emit('gaze',tx,ty,Math.round(lag/4));
    if(age<duration)emit('blink',Math.round(strength*255),Math.round(duration*100),Math.round(age/duration*255));
  }
  function step(dt,held,reduced,stir,mode){
    pose.pressure+=((held?1:0)-pose.pressure)*(1-Math.exp(-dt/(held?.36:.25)));
    pose.scatter*=Math.exp(-dt*3.3);
    const oldX=pose.x,oldY=pose.y,oldBlink=pose.blink;
    if(!held){
      untilLook-=dt;
      if(untilLook<=0){
        if(followUp){
          aim(...followUp);followUp=null;untilLook=.72+random()*1.2;
        }else{
          const kind=random(),side=random()<.5?-1:1, level=(random()-.5)*36;
          if(kind<.38){ // A quick glance, a fixation, then a smaller correction.
            aim(120+side*(20+random()*17),120+level,68);
            followUp=[tx-side*(6+random()*7),ty+random()*7-3,108];untilLook=.22+random()*.36;
          }else if(kind<.77){ // Follow something across the field of view.
            aim(120+side*24,120+level,170);
            followUp=[120-side*(20+random()*18),120-level*.55,470+random()*190];untilLook=.5+random()*.4;
          }else{aim(120+side*(4+random()*12),120+level*.6,220);untilLook=.85+random()*1.45;}
        }
      }
    }
    untilBlink-=dt;
    if(untilBlink<=0 && age>=duration){
      blink(.88+random()*.12,.22+random()*.09);
      if(!doubleBlink&&random()<.22){doubleBlink=true;untilBlink=.39+random()*.12;}
      else{doubleBlink=false;untilBlink=2.4+random()*3.1;}
    }
    age+=dt;
    const p=age/duration;
    const closing=clamp(p/.24,0,1), opening=clamp((p-.34)/.66,0,1);
    pose.blink=p>=1?0:strength*closing*(2-closing)*(1-opening*opening*(3-2*opening));
    const follow=1-Math.exp(-dt*1000/(reduced?Math.max(lag,160):lag));
    pose.x+=(tx-pose.x)*follow;pose.y+=(ty-pose.y)*follow;
    if(mode===15){
      // Use the stored WOOK pose before its gaze and blink move the paint.
      pose.x=Math.round(pose.x*65536)/65536;
      pose.y=Math.round(pose.y*65536)/65536;
      pose.blink=Math.round(pose.blink*1048576)/1048576;
      pose.pressure=Math.round(pose.pressure*1048576)/1048576;
    }
    const dx=pose.x-oldX,dy=pose.y-oldY, lid=pose.blink-oldBlink;
    if(Math.abs(dx)+Math.abs(dy)>.015){
      const pull=mode===16?1.65:mode===15?.84:1.2;
      stir(pose.x,pose.y,dx*pull,dy*pull,2.8);
    }
    if(Math.abs(lid)>.001){
      // Sweep two curved fronts across the material; reopening releases the film.
      for(const offset of [-72,-34,0,34,72]){
        const arch=1-(offset/115)**2, half=(mode===16?80:55)*arch;
        const y=half*(1-(pose.blink+oldBlink)*.5);
        const push=clamp(lid*half*(lid>0?.75:.40),-14,14);
        stir(120+offset,120-y,offset*lid*.08,push,1.56);
        stir(120+offset,120+y,offset*lid*.08,-push*.66,1.48);
      }
    }
  }
  return {pose,enter,direct,wince,step,snapshot};
}
