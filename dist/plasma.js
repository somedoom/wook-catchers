import {tintNow,colourAt} from './material-colour.js';

const {sin,cos,hypot,min,exp,PI}=Math;
const hex=n=>'#'+(n&0xffffff).toString(16).padStart(6,'0');

function glow(ctx,x,y,r,colour,opacity){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,colour);g.addColorStop(.28,colour+'62');g.addColorStop(1,colour+'00');
  ctx.globalAlpha=opacity;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}

// Pin the ends of each filament. Advect the broad bends slowly and let
// smaller kinks travel along the channel faster than the forks.
function streamer(ctx,b,x,y,seed,strength,bridge,root,tip){
  const dx=x-b.x,dy=y-b.y,d=hypot(dx,dy);
  if(d<3)return;
  const t=b.age,scale=Math.sqrt(b.size),nx=-dy/d,ny=dx/d;
  const width=(bridge?1.6:1)*scale;
  const path=new Path2D(),forks=new Path2D();
  path.moveTo(b.x,b.y);
  const steps=Math.ceil(d/1.7);
  const pulse=(t*1.25+seed)%1;
  let sparkX=b.x,sparkY=b.y;
  for(let i=1;i<=steps;i++){
    const u=i/steps,w=sin(PI*u);
    const offset=w*min(d,78)*(.18*sin(5*u+seed+t*3)+.069*sin(13*u-seed-t*5)
      +.035*sin(23*u+seed*3+t*7)+.017*sin(54*u-t*11+seed));
    const px=b.x+u*dx+nx*offset,py=b.y+u*dy+ny*offset;
    path.lineTo(px,py);
    if(bridge&&i===Math.ceil(steps*pulse)){sparkX=px;sparkY=py;}
    if(i===Math.floor(steps*(.5+.18*cos(seed)))||i===Math.floor(steps*.78)){
      const side=sin(seed+i/steps*10)>0?1:-1;
      forks.moveTo(px,py);
      for(let j=1;j<=6;j++){
        const a=j*.041;
        const divergence=side*d*a*(.74+.27*sin(t*4+seed+j*.65))+.55*sin(j*5);
        forks.lineTo(px+a*dx+nx*divergence,py+a*dy+ny*divergence);
      }
    }
  }
  const colour=ctx.createLinearGradient(b.x,b.y,x,y);
  colour.addColorStop(0,root);colour.addColorStop(.36,root);colour.addColorStop(.9,tip);
  ctx.strokeStyle=colour;
  ctx.globalAlpha=strength*.55;ctx.lineWidth=.75*width;ctx.stroke(forks);
  for(const [spread,opacity] of [[8,.074],[4,.17],[1.8,.74],[.66,.92]]){
    ctx.globalAlpha=opacity*strength;ctx.lineWidth=spread*width;
    if(spread<1)ctx.strokeStyle='#e9ffff';
    ctx.stroke(path);
  }
  glow(ctx,x,y,7*width,tip,strength*.81);
  if(bridge){
    glow(ctx,sparkX,sparkY,5*width,root,strength*.64);
  }
}

export function drawPlasma(ctx,b,index,poles){
  const tint=tintNow(b.tint);
  const root=tint?hex(tint):'#425eff';
  const tip=b.tint?.palette?hex(colourAt(b.tint.palette,b.tint.offset+1)):tint?root:'#ff228d';
  const t=b.age,s=b.size,p=b.phase;
  const birth=.23+.77*(1-exp(-t*11));
  const count=b.site?2:2+10/(1+2*b.density);
  const radius=(34+39/(1+b.density))*s*birth;
  const focus=hypot(b.focusX-b.x,b.focusY-b.y);
  const pull=b.power*min(1,focus/16);
  ctx.globalCompositeOperation='lighter';ctx.lineCap=ctx.lineJoin='round';
  glow(ctx,b.x,b.y,radius*.81,root,.33);
  for(let j=0;j<count;j++){
    const seed=p+j*17.22;
    const a=p+j*2.399963+t*.25+.26*sin(t*1.8+seed)+.16*cos(t*2.7+seed*3);
    const wave=.5+.5*sin(t*(2.7+.57*sin(seed))+seed);
    const r=radius*(.55+.34*wave+.12*sin(seed))*(1+.28*b.power);
    const k=j<3?pull:0;
    const x=b.x+r*cos(a)*(1-k)+(b.focusX-b.x)*k;
    const y=b.y+r*sin(a)*(1-k)+(b.focusY-b.y)*k;
    streamer(ctx,b,x,y,seed,min(1,count-j)*(.36+.55*wave+.09*b.power),false,root,tip);
  }
  // The brush chain takes precedence. A separated pole can reconnect
  // across another stroke, or discharge into a nearby material.
  let target=b.previous,limit=108*s;
  if(!target||hypot(b.x-target.x,b.y-target.y)>limit){
    target=null;
    for(let j=0;j<index;j++){
      const a=poles[j],d=hypot(a.x-b.x,a.y-b.y);
      if(d<limit){limit=d;target=a;}
    }
  }
  if(target)streamer(ctx,b,target.x,target.y,p+2,.84,true,root,tip);
  if(b.arc)streamer(ctx,b,b.arc.target.x,b.arc.target.y,p+7,.93,true,root,tip);
  const r=(6+2*sin(t*4+p)+3*b.power)*s;
  glow(ctx,b.x,b.y,r*2.6,tip,.62);
  glow(ctx,b.x,b.y,r,root,.95);
  glow(ctx,b.x,b.y,r*.56,'#fffeff',1);
}
