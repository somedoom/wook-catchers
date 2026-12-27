import {layerPixels} from './illumination.js';
import {makeLens} from './iris-optics.js';
import {makeIrisLight} from './iris-light.js';
// The solver uses a circular 240 px dish. Map that dish onto the coloured
// annulus of a moving eye, leaving both the pupil and the lids untouched.
const TAU=Math.PI*2, SIZE=240, MID=120;
const {min,max,abs,sin,cos,hypot,sqrt,atan2}=Math;
export const isParticleEye=mode=>mode===5||mode===16||mode===18;

// Gaze-linked lids follow the pupil slightly as it looks up or down.
export function lidOpening(pose,minOpen=.035){
  return max(minOpen,(1-(pose?.blink??0))*(1-.12*((pose?.y??120)-120)/29));
}
export function irisGeometry(mode,pose,time,held){
  const open=lidOpening(pose),focus=pose.pressure??Number(held);
  switch(mode){
    case 5:return {x:pose.x,y:pose.y,r:72,hole:18+3*sin(time*1.7)+4*focus,width:115,height:64*open,time};
    case 15:return {x:pose.x,y:pose.y,r:87,hole:25+2*sin(time*.83)+focus*9,width:118,height:85*open,focus};
    case 16:return {x:pose.x,y:pose.y,r:106,hole:8+2*sin(time*.9)+focus*19+pose.blink*6,slit:true,width:126,height:93*lidOpening(pose,.055)};
    case 18:return {x:pose.x,y:pose.y,r:72,hole:22,width:120,height:49*open};
    case 19:return {x:120+(pose.x-120)*.7,y:120+(pose.y-120)*.63,r:55,hole:15,width:92,height:56*open};
    case 17:return {x:pose.x,y:pose.y,r:15.3,hole:5.6,open};
  }
}
export function felinePupil(path,w){
  path.moveTo(0,-77);path.bezierCurveTo(w*1.5,-35,w*1.5,35,0,77);
  path.bezierCurveTo(-w*1.5,35,-w*1.5,-35,0,-77);path.closePath();
}
function facet(x,y,eye){
  const a=atan2(120+(eye.y-120)*3-y,120+(eye.x-120)*3-x);
  return {x:x+6*cos(a),y:y+6*sin(a)*eye.open};
}
// Along either half of the cubic slit, the normalized coordinates
// are x = 1 - z² and y = (84z - 7z³) / 77, for z from zero to one.
// Intersect the paint ray with this same boundary for rendering and picking.
function innerRadius(eye,c,s){
  if(!eye.slit)return eye.hole/eye.r;
  const u=abs(c)*eye.r/(eye.hole*1.125),v=abs(s)*eye.r/77;
  let z=2*v/(sqrt(u*u+4*v*v)+u);
  z-=(u*z*(12-z*z)-11*v*(1-z*z))/(u*(12-3*z*z)+22*v*z);
  return u>v?(1-z*z)/u:z*(12-z*z)/(11*v);
}
function sourceRadius(q,inner,focus){
  const u=max(0,min(1,(q-inner)/(1-inner)));
  return focus===undefined?u:u*(1-(.42+focus*.31)*(1-u*u));
}
export function irisInput(x,y,eye,mode,pick=false){
  let cx=eye.x,cy=eye.y,rotation=0;
  if(mode===17){
    let best=Infinity,lens;
    const near=Math.round(y/39.836);
    for(let row=near-1;row<=near+1;row++){
      const shift=abs(row%2)*23,fx=Math.round((x-shift)/46)*46+shift,fy=row*39.836;
      const d=(fx-x)**2+(fy-y)**2;
      if(d<best){best=d;lens=facet(fx,fy,pick?eye:{...eye,open:1});rotation=atan2(fy-120,fx-120)+.025*(eye.x-120);}
    }
    // A blink closes the lid over the touch surface. Keep input in the
    // open lens plane so neighbouring taps meet even at full closure.
    cx=lens.x;cy=lens.y;
  }
  const dx=x-cx,dy=(y-cy)/(pick&&mode===17?eye.open:1),r=hypot(dx,dy);
  if(pick&&(r>eye.r||mode!==17&&abs(y-120)>eye.height*(1-((x-120)/eye.width)**2)))return null;
  const c=r?dx/r:1,s=r?dy/r:0;
  const inner=innerRadius(eye,c,s);
  if(pick&&r<inner*eye.r)return null;
  const d=pick?119*sourceRadius(r/eye.r,inner,eye.focus):120*min(.91,max(mode===17?.025:.16,sourceRadius(r/eye.r,inner,eye.focus)));
  return {x:120+(c*cos(rotation)+s*sin(rotation))*d,y:120+(s*cos(rotation)-c*sin(rotation))*d};
}

function clipLids(ctx,width,height){
  ctx.beginPath();ctx.moveTo(120-width,120);
  ctx.bezierCurveTo(120-width*.45,120-height*1.32,120+width*.48,120-height*1.32,120+width,120);
  ctx.bezierCurveTo(120+width*.48,120+height*1.32,120-width*.45,120+height*1.32,120-width,120);
  ctx.closePath();ctx.clip();
}
function clipIris(ctx,eye){
  const path=new Path2D();
  path.arc(0,0,eye.r,0,TAU);path.closePath();
  if(eye.slit)felinePupil(path,eye.hole);
  else{path.moveTo(eye.hole,0);path.arc(0,0,eye.hole,0,TAU);path.closePath();}
  ctx.clip(path,'evenodd');
}

let sampledClip;
export function samplesIrisClip(){
  if(sampledClip!==undefined)return sampledClip;
  // A transformed Canvas image can switch to sampled clipping even when
  // vector draws on the same destination use analytic coverage.
  const out=document.createElement('canvas'),src=document.createElement('canvas');
  out.width=out.height=48;src.width=src.height=80;
  const ctx=out.getContext('2d',{willReadFrequently:true}),paint=src.getContext('2d');
  const white=paint.createImageData(80,80);white.data.fill(255);paint.putImageData(white,0,0);
  const ring=new Path2D(),inner=20.247081771;
  ring.arc(24,24,24,0,TAU);ring.closePath();
  ring.moveTo(24+inner,24);ring.arc(24,24,inner,0,TAU);ring.closePath();
  ctx.clip(ring,'evenodd');ctx.drawImage(src,0,0,48,48);
  sampledClip=ctx.getImageData(33,6,1,1).data[3]===128&&ctx.getImageData(6,14,1,1).data[3]===128;
  return sampledClip;
}

export function makeIrisView(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
  const brush=canvas.getContext('2d'),image=brush.createImageData(SIZE,SIZE);
  const radius=new Float32Array(SIZE*SIZE),ux=new Float32Array(radius.length),uy=new Float32Array(radius.length);
  for(let i=0;i<radius.length;i++){
    const x=(i%SIZE+.5-MID)/MID,y=((i/SIZE|0)+.5-MID)/MID,d=hypot(x,y);
    radius[i]=d;ux[i]=x/d;uy[i]=y/d;
  }
  const light=makeIrisLight(radius,ux,uy);
  // A constrained iris can be only a few pixels wide on the pendant.
  // Distribute sparse strokes around its circumference before projection.
  const surround=document.createElement('canvas');surround.width=surround.height=SIZE;
  const ring=surround.getContext('2d',{willReadFrequently:true});
  let lens;
  function project(layer,eye,mode,lit,hand){
    const count=mode===17?3:mode===19?4:mode===15?3:1;
    if(count>1){
      ring.clearRect(0,0,SIZE,SIZE);ring.save();ring.translate(MID,MID);
      for(let j=0;j<count;j++){
        ring.save();
        ring.rotate(TAU*j/count);
        ring.drawImage(layer,-MID,-MID);ring.restore();
      }
      ring.restore();layer=surround;
    }
    const src=(hand&&layer[layerPixels]||layer.getContext('2d').getImageData(0,0,SIZE,SIZE)).data,out=image.data;
    if(lit&&!light.gather(src))return false;
    if(hand){
      lens??=makeLens(innerRadius,sourceRadius,light.sectors,light.mean);
      lens(out,src,eye,mode,hand);
      brush.putImageData(image,0,0);
      return true;
    }
    for(let i=0;i<radius.length;i++){
      const q=radius[i],k=i*4;
      if(q>1){out[k+3]=0;continue;}
      const c=ux[i],s=uy[i],inner=innerRadius(eye,c,s);
      if(q<inner-.03){out[k+3]=0;continue;}
      const d=119*sourceRadius(q,inner,eye.focus);
      const j=4*((MID+s*d|0)*SIZE+(MID+c*d|0));
      if(lit)light.shade(out,src,i,j,max(0,(q-inner)/(1-inner)),mode);
      else{out[k]=src[j];out[k+1]=src[j+1];out[k+2]=src[j+2];out[k+3]=src[j+3];}
    }
    brush.putImageData(image,0,0);
    return true;
  }
  return function draw(ctx,layer,mode,eye,properties=false,gesture){
    const lit=!properties&&(mode===5||mode===15||mode===16);
    const hand=lit&&gesture?.illumination?gesture:null;
    if(!project(layer,eye,mode,lit,hand))return;
    if(hand){
      ctx.drawImage(canvas,0,0);
      light.lids(ctx,eye,mode);
      if(mode!==5){
        ctx.save();
        clipLids(ctx,eye.width,eye.height);
        ctx.translate(eye.x,eye.y);clipIris(ctx,eye);
        ctx.globalAlpha=mode===15?.54:.72;
        light.finish(ctx,eye,mode,gesture);
        ctx.restore();
      }
      return;
    }
    if(lit){
      // Projection has copied the lens to its own canvas. Reuse both the
      // image bytes and the rotated-source canvas for the corneal light.
      light.cornea(image.data,eye);
      ring.putImageData(image,0,0);
      ctx.drawImage(surround,0,0);
      light.lids(ctx,eye,mode);
    }
    ctx.save();
    if(mode===17){
      // Each facet is a separate eye. Its pupil tracks the gaze locally.
      for(let row=0;row<=10;row++)for(let col=-1;col<=8;col++){
        const x=(col+abs(row%2)*.5)*46,y=row*39.836,c=facet(x,y,eye);
        ctx.save();ctx.beginPath();
        for(let k=0;k<6;k++){const angle=k*TAU/6+Math.PI/6;ctx.lineTo(x+25.07*cos(angle),y+25.07*sin(angle));}
        ctx.closePath();ctx.clip();ctx.translate(c.x,c.y);ctx.scale(1,eye.open);
        ctx.rotate(atan2(y-120,x-120)+.025*(eye.x-120));
        clipIris(ctx,eye);ctx.drawImage(canvas,-eye.r,-eye.r,2*eye.r,2*eye.r);ctx.restore();
      }
    }else{
      clipLids(ctx,eye.width,eye.height);
      ctx.translate(eye.x,eye.y);clipIris(ctx,eye);
      ctx.drawImage(canvas,-eye.r,-eye.r,eye.r*2,eye.r*2);
      if(lit)light.finish(ctx,eye,mode,gesture);
    }
    ctx.restore();
  };
}
