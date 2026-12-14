// Reef bodies share the brush seed, contact grid and fixed simulation step.
import {drawPolyp,growPolyp} from './anemones.js';
import {drawCoat,koiColours,markKoi} from './koi-coats.js';

export const KOI=19, ANEMONE=20;
const {abs,atan2,cos,exp,hypot,min,max,PI,sin}=Math;
const TAU=2*PI;
const clamp=(x,lo,hi)=>max(lo,min(hi,x));

export function seedReef(b,random,scale,dx,dy,coats,polyps){
  const size=scale*(b.site ? .65 : 1)*(.84+.32*random());
  b.r=(b.mat===KOI?10:8)*size;
  b.size=size;
  b.beat=b.phase;
  if(b.mat===KOI){
    if(hypot(dx,dy)>.01)b.angle=atan2(dy,dx);
    b.vx=24*cos(b.angle);
    b.vy=24*sin(b.angle);
    b.turn=0;
    b.schoolX=b.schoolY=0;
    b.speed=19+random()*15;
    markKoi(b,random,coats);
  }else{
    growPolyp(b,random,polyps);
  }
}

// Separation is handled by the contact solver. More distant neighbours align
// their headings and turn towards the local centre of the school.
export function school(a,b,dx,dy,d){
  if(d>=48)return;
  const k=(1-d/48)*.38, pull=(d-a.r-b.r)*.046;
  const x=(b.vx-a.vx+dx*pull)*k, y=(b.vy-a.vy+dy*pull)*k;
  a.schoolX+=x;a.schoolY+=y;b.schoolX-=x;b.schoolY-=y;
}

export function swimKoi(b,dt){
  const x=b.x-120,y=b.y-120,r=hypot(x,y)||1;
  const approach=clamp((r+b.r-81)/31,0,1);
  const side=x*sin(b.angle)-y*cos(b.angle)>=0?1:-1;
  const drift=.38*sin(b.age*1.6+b.phase)+.28*sin(b.age*.75+b.phase*3);
  const cruise=b.speed*(1+.26*cos(b.beat*.5));
  let vx=cruise*cos(b.angle+drift)+b.schoolX+.34*b.vx;
  let vy=cruise*sin(b.angle+drift)+b.schoolY+.34*b.vy;
  b.schoolX=b.schoolY=0;
  // Look ahead and carve a banked turn before the nose reaches the bezel.
  const steer=approach*max(0,(vx*x+vy*y)/r+18);
  vx-=steer*(1.55*x+.78*side*y)/r;
  vy-=steer*(1.55*y-.78*side*x)/r;
  const error=atan2(vy,vx)-b.angle;
  const turn=clamp(atan2(sin(error),cos(error))*5,-5,5);
  b.turn+=(turn-b.turn)*(1-exp(-dt*8));
  b.angle+=b.turn*dt;
  b.beat+=dt*(6.3+.13*hypot(b.vx,b.vy)+.5*abs(b.turn));
  const gain=1-exp(-dt*3.1);
  b.vx+=(cruise*cos(b.angle)-b.vx)*gain;
  b.vy+=(cruise*sin(b.angle)-b.vy)*gain;
}

function oval(ctx,x,y,w,h,fill,angle=0){
  ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,TAU);ctx.fillStyle=fill;ctx.fill();
}

function koi(ctx,b){
  const colours=koiColours(b);
  ctx.rotate(b.angle);
  const stroke=sin(b.beat);
  const bend=u=>u*u*(5.2*sin(b.beat-4*u)-2.2*b.turn);
  const tail=bend(1);
  const fan=bend(1.22);
  const fin=b.coat.edge||colours[0];
  const ray=colours[1]||fin;
  ctx.fillStyle=fin+'bf';
  ctx.strokeStyle=ray+'c0';
  ctx.lineWidth=.6;
  for(const side of [-1,1]){
    // Forked tail with independently flexing tips and fine fin rays.
    ctx.beginPath();ctx.moveTo(-9,tail);
    ctx.quadraticCurveTo(-15,fan+side*4,-23,fan+side*(7+stroke));
    ctx.quadraticCurveTo(-21,fan+side*2,-17,fan);
    ctx.closePath();ctx.fill();
    ctx.strokeStyle='#ffffff75';ctx.stroke();
    ctx.strokeStyle=ray+'bb';
    for(let j=1;j<=3;j++){
      ctx.beginPath();ctx.moveTo(-10,tail);
      ctx.lineTo(-17-1.5*j,fan+side*(1.6*j+stroke));ctx.stroke();
    }
    ctx.save();ctx.translate(4,side*3.3);ctx.rotate(side*.22*cos(b.beat*.54));
    ctx.beginPath();ctx.moveTo(2,0);ctx.quadraticCurveTo(-1,side*9,-8,side*6);
    ctx.lineTo(-3,0);ctx.fill();
    ctx.strokeStyle='#ffffff78';ctx.lineWidth=.47;ctx.stroke();
    for(let j=0;j<3;j++){
      ctx.beginPath();ctx.moveTo(1,0);ctx.lineTo(-1-j*2,side*(4+.9*j));ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(13,0);
  ctx.bezierCurveTo(12,-7,3,-7,-3,bend(.62)-3.8);
  ctx.quadraticCurveTo(-8,bend(.83)-2,-12,tail-1.3);
  ctx.lineTo(-12,tail+1.3);
  ctx.quadraticCurveTo(-8,bend(.83)+2,-3,bend(.62)+3.8);
  ctx.bezierCurveTo(3,7,12,7,13,0);
  ctx.strokeStyle='#ffffff65';ctx.lineWidth=.7;ctx.stroke();
  ctx.save();ctx.clip();
  drawCoat(ctx,b,bend,colours);
  ctx.restore();
  for(const side of [-1,1]){
    ctx.beginPath();ctx.moveTo(6,side*2.4);ctx.quadraticCurveTo(4.6,side*3.4,5.2,side*4.8);
    ctx.strokeStyle='#00000056';ctx.lineWidth=.5;ctx.stroke();
    oval(ctx,9,side*3.4,1.15,1.04,'#141414');
    oval(ctx,9.4,side*3.1,.4,.4,'#fff');
  }
}

// Composite before the soap optics and mode projection. A separate mask keeps
// the touch response identifiable even against fully opaque underlying ink.
export function makeReefLayer(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  return function draw(target,bodies,ids,pixels){
    for(const mat of [ANEMONE,KOI]){
      if(!bodies.some(b=>b.mat===mat))continue;
      ctx.clearRect(0,0,240,240);
      for(const b of bodies){
        if(b.mat!==mat)continue;
        ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.size,b.size);
        if(mat===KOI)koi(ctx,b);
        else drawPolyp(ctx,b);
        ctx.restore();
      }
      target.drawImage(canvas,0,0);
      const mask=ctx.getImageData(0,0,240,240).data;
      for(let i=3;i<mask.length;i+=4){
        if(mask[i]>0){
          if(mask[i]>pixels[i]*.45)ids[i>>2]=mat;
          pixels[i]+=mask[i]*(1-pixels[i]/255);
        }
      }
    }
  };
}
