// Gaze targets are in display pixels. Quantize cues at creation so the exported
// performance uses the same targets and response times as the live eye.
export const isEye = mode => mode === 5 || (mode >= 15 && mode <= 19);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function makeEyeMotion(emit, random = Math.random) {
  const pose = {x:120, y:120, blink:0};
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
  function direct(p){
    followUp=null;untilLook=.8;
    aim(120+(p.x-120)*.41,120+(p.y-120)*.30,76);
  }
  function wince(p){
    followUp=null;untilLook=.68;untilBlink=2+random()*2;doubleBlink=false;
    aim(120-(p.x-120)*.16,120-(p.y-120)*.11,52);
    blink(.99,.43);
  }
  function enter(){
    pose.x=tx=120;pose.y=ty=120;pose.blink=0;lag=100;
    age=1;untilLook=.22+random()*.36;untilBlink=1.8+random()*2.6;followUp=null;doubleBlink=false;
  }
  function snapshot(){
    emit('eyePose',Math.round(pose.x),Math.round(pose.y),0);
    emit('gaze',tx,ty,Math.round(lag/4));
    if(age<duration)emit('blink',Math.round(strength*255),Math.round(duration*100),Math.round(age/duration*255));
  }
  function step(dt,held,reduced,stir,mode){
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

// Stable polar positions let each sampled material grain follow the recorded gaze.
const grainCount=1600, grainSamples=new Uint32Array(240*240);
const grains=Array.from({length:grainCount},(_,i)=>{
 const angle=i*2.39996323, u=((i*619)%grainCount)/grainCount;
 const r=Math.sqrt(.085+.915*u);
 return {x:r*Math.cos(angle),y:r*Math.sin(angle),size:.9+(i%4)*.24};
});
function grainMaterial(ctx,material,x,y,radius){
 const data=material.getContext('2d').getImageData(0,0,240,240).data;
 let count=0;
 for(let i=0;i<data.length;i+=4)if(data[i+3]>24)grainSamples[count++]=i;
 if(!count)return;
 for(let i=0;i<grains.length;i++){
  const g=grains[i], j=grainSamples[Math.floor(i*count/grains.length)];
  ctx.fillStyle='rgba('+data[j]+','+data[j+1]+','+data[j+2]+','+data[j+3]/255+')';
  ctx.fillRect(x+radius*g.x,y+radius*g.y,g.size,g.size);
 }
}
// Wrap the complete paint surface around the pupil. A center dab and a rim
// stroke both land on iris tissue, even as the iris changes position.
const irisFilm=document.createElement('canvas');
irisFilm.width=irisFilm.height=192;
const filmCtx=irisFilm.getContext('2d');
const filmPixels=filmCtx.createImageData(192,192);
const textureMaps=new Map();
function wrapMaterial(material,inner){
 let map=textureMaps.get(inner);
 if(!map){
  map=new Int32Array(192*192).fill(-1);
  for(let i=0;i<map.length;i++){
   const x=(i%192+.5-96)/96,y=(Math.floor(i/192)+.5-96)/96;
   const radius=Math.hypot(x,y);
   if(radius<inner||radius>1)continue;
   const u=(Math.atan2(y,x)+Math.PI)/(2*Math.PI);
   const v=(radius-inner)/(1-inner);
   map[i]=4*(Math.min(239,Math.floor(v*240))*240+Math.min(239,Math.floor(u*240)));
  }
  textureMaps.set(inner,map);
 }
 const src=material.getContext('2d').getImageData(0,0,240,240).data;
 const out=filmPixels.data;
 for(let i=0;i<map.length;i++){
  const j=map[i],k=i*4;
  if(j<0){out[k+3]=0;continue;}
  out[k]=src[j];out[k+1]=src[j+1];out[k+2]=src[j+2];out[k+3]=src[j+3];
 }
 filmCtx.putImageData(filmPixels,0,0);
 return irisFilm;
}
export function compositeEye(ctx,scene,material,mode,pose) {
 ctx.drawImage(scene,0,0);
 const open=Math.max(.035,1-pose.blink);
 ctx.save();
 if(mode===17){
  // Each facet carries a miniature of the material bonded to its own lens.
  const film=wrapMaterial(material,.28);
  for(let row=-1;row<11;row++)for(let col=-1;col<10;col++){
   const x=(col+Math.abs(row%2)*.5)*30,y=row*25.98;
   ctx.save();ctx.beginPath();ctx.ellipse(x,y,13,13*open,0,0,2*Math.PI);ctx.clip();
   const direction=Math.atan2(120+(pose.y-120)*3-y,120+(pose.x-120)*3-x);
   ctx.beginPath();ctx.rect(x-15,y-15,30,30);
   ctx.ellipse(x+6*Math.cos(direction),y+open*6*Math.sin(direction),4.5,4.5*open,0,0,Math.PI*2);
   ctx.clip('evenodd');ctx.globalAlpha=.78;ctx.drawImage(film,x-13,y-13*open,26,26*open);ctx.restore();
  }
  ctx.restore();return;
 }
 const width=mode===19?71:mode===5?102:126;
 const height=({5:48,15:66,16:93,18:61,19:38})[mode]*open;
 const x=mode===19?120+(pose.x-120)*.70:pose.x,y=mode===19?120+(pose.y-120)*.63:pose.y;
 const radius=({5:42,15:54,16:106,18:73,19:32})[mode];
 ctx.beginPath();ctx.moveTo(120-width,120);
 ctx.bezierCurveTo(120-width*.45,120-height*1.32,120+width*.48,120-height*1.32,120+width,120);
 ctx.bezierCurveTo(120+width*.48,120+height*1.32,120-width*.45,120+height*1.32,120-width,120);
 ctx.closePath();ctx.clip();
 ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
 if(mode===16)ctx.ellipse(x,y,9,75,0,0,Math.PI*2);
 else ctx.arc(x,y,({5:12,15:18,18:22,19:14})[mode],0,Math.PI*2);
 ctx.clip('evenodd');
 if(mode===5||mode===18)grainMaterial(ctx,material,x,y,radius);
 else{
  ctx.globalAlpha=.88;
  ctx.drawImage(wrapMaterial(material,mode===16?.12:mode===19?.48:.39),x-radius,y-radius,2*radius,2*radius);
 }
 ctx.restore();
}
