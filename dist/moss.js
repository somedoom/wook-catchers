import {tintNow,colourAt} from './material-colour.js';

const {sin,cos,hypot,min,max,exp}=Math;
function shade(n,gain,shine=0){
  const channel=shift=>Math.round(((n>>shift)&255)*gain+shine);
  return 'rgb('+channel(16)+','+channel(8)+','+channel(0)+')';
}

function dew(ctx,x,y,r,colour){
  const g=ctx.createRadialGradient(x-r*.28,y-r*.37,0,x,y,r);
  g.addColorStop(0,'#ffffff');g.addColorStop(.24,shade(colour,1.18,35));
  g.addColorStop(.53,shade(colour,.52));g.addColorStop(.84,shade(colour,.93));
  g.addColorStop(1,shade(colour,1.1,65));
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}

export function drawMoss(ctx,b){
  const p=b.phase,t=b.age;
  const tint=tintNow(b.tint);
  const base=tint||0x1cb88d;
  const high=b.tint?.palette?colourAt(b.tint.palette,b.tint.offset+1):tint||(b.capsule?0xffc246:sin(p)>.1?0xcaf445:0x58ffc4);
  const s=b.size*(.35+.65*(1-exp(-t*4)));
  const dx=b.x-b.ax,dy=b.y-b.ay,length=hypot(dx,dy);
  ctx.translate(b.ax,b.ay);ctx.rotate(Math.atan2(dx,-dy));
  const bend=(sin(t*1.9+p)*1.5+b.vx*.045+sin(p)*2.5)*s;
  const tip=length*(b.capsule?1.26:1);
  const arc=u=>4*bend*u*(1-u);
  const grad=ctx.createLinearGradient(0,0,0,-max(1,tip));
  grad.addColorStop(0,shade(base,.28));grad.addColorStop(.72,shade(base,.96));grad.addColorStop(1,shade(high,1));
  ctx.strokeStyle=grad;ctx.lineWidth=s*(b.capsule?1.05:1.8);
  ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(2*bend,-tip*.5,0,-tip);ctx.stroke();
  const count=b.capsule?3:7;
  for(let i=0;i<count;i++){
    const u=.14+i*.12,side=i%2?1:-1;
    const x=arc(u),y=-tip*u;
    const size=s*(.38+.62*min(1,t*3-u))*(1.07+.18*cos(p+3*i));
    const span=side*(5.4-2.6*u)*size;
    const lift=(3.4+3*u+sin(t*2+p+i))*size*(1-.55*b.squash);
    ctx.fillStyle=shade(i>=5?high:base,.5+u*.57+.11*sin(i+p),b.charge*110);
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+span,y-lift*.14,x+span,y-lift);
    ctx.quadraticCurveTo(x+span*.27,y-lift*.89,x,y);ctx.fill();
    ctx.strokeStyle=shade(high,.52+u*.47,25+b.charge*80);
    ctx.lineWidth=.6*s;ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+span*.67,y-lift*.42,x+span,y-lift);ctx.stroke();
  }
  if(b.capsule){
    ctx.translate(0,-tip);ctx.rotate(.5*sin(p));
    ctx.scale(1,1.64);dew(ctx,0,0,2.34*s,high);
  }else if(sin(p)>.2||b.charge>.12){
    dew(ctx,0,-tip,s*(1.9+b.charge*2.2),high);
  }
}
