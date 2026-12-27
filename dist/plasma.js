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

// The illuminated form shares the poles, links and focus of the original
// discharge. Draw each branch once into linear charge and colour fields,
// then resolve all the hot cores together so crossings burn white.
export function makeDischarge(){
  const n=240*240,energy=new Float32Array(n);
  const red=new Float32Array(n),green=new Float32Array(n),blue=new Float32Array(n);
  const {max,abs,floor,sqrt}=Math;
  function spark(x,y,r,p,c){
    if(r<.01||p<=.001)return;
    const l=max(0,floor(x-r)),h=min(239,floor(x+r)),a=max(0,floor(y-r)),b=min(239,floor(y+r));
    const inv=1/(r*r),cr=(c>>16&255)/255,cg=(c>>8&255)/255,cb=(c&255)/255;
    for(let yy=a;yy<=b;yy++){
      const v=1-(yy+.5-y)**2*inv;
      for(let xx=l;xx<=h;xx++){
        const f=v-(xx+.5-x)**2*inv;
        if(f<=0)continue;
        const i=yy*240+xx,e=f*f*f*p;
        energy[i]+=e;red[i]+=e*cr;green[i]+=e*cg;blue[i]+=e*cb;
      }
    }
  }
  function trace(x,y,r,k,a,b,v){
    const l=max(0,floor(x-r)),h=min(239,floor(x+r)),t=max(0,floor(y-r)),bottom=min(239,floor(y+r));
    const inv=1/(r*r),cr=((a>>16&255)*(1-v)+(b>>16&255)*v)/255;
    const cg=((a>>8&255)*(1-v)+(b>>8&255)*v)/255,cb=((a&255)*(1-v)+(b&255)*v)/255;
    for(let yy=t;yy<=bottom;yy++){
      const dy=(yy+.5-y)**2;
      for(let xx=l;xx<=h;xx++){
        const f=((xx+.5-x)**2+dy)*inv;
        if(f>1)continue;
        const tail=1-f,core=max(0,1-f*13);
        const i=yy*240+xx,e=k*(.14*tail*tail*tail+1.42*core*core);
        energy[i]+=e;red[i]+=e*cr;green[i]+=e*cg;blue[i]+=e*cb;
      }
    }
  }
  function sparkLine(b,tx,ty,seed,gain,bridge,root,tip){
    const dx=tx-b.x,dy=ty-b.y,d=hypot(dx,dy);
    if(d<=2)return;
    const t=b.age,nx=-dy/d,ny=dx/d,s=sqrt(b.size);
    const radius=max(2.85,s*(bridge?4.62:3.48));
    const count=Math.ceil(d*.5),flight=(t*1.19+seed)%1;
    let sx=b.x,sy=b.y;
    const fork=Math.floor(count*(.5+.18*cos(seed)));
    for(let j=1;j<=count;j++){
      const u=j/count,w=sin(PI*u);
      const voltage=sin(5*u+seed+t*3)*.17+sin(13*u-seed-t*5)*.07+
          sin(23*u+seed*3+t*7)*.036+sin(54*u-t*11+seed)*.018;
      const delta=w*min(d,79)*voltage;
      const x=b.x+dx*u+nx*delta,y=b.y+dy*u+ny*delta;
      const ax=x-sx,ay=y-sy;
      const steps=Math.ceil(sqrt(ax*ax+ay*ay)*.92);
      const charge=max(0,1-abs(u-flight)*10);
      const k=(.41+charge*charge*.93+(bridge?.38:0))*gain;
      const v=min(1,max(0,(u-.32)*1.37));
      for(let n=0;n<steps;n++)trace(sx+ax*n/steps,sy+ay*n/steps,radius,k,root,tip,v);
      if(j===fork||j===Math.floor(count*.78)){
        const side=sin(seed+u*10)>0?1:-1;
        for(let l=0;l<9;l++){
          const h=l*.023,div=side*d*h*(.76+.31*sin(t*4+seed+h*15))+.57*sin(l*1.7);
          trace(x+dx*h+nx*div,y+dy*h+ny*div,radius*.68,k*(1-l*.097),root,tip,v);
        }
      }
      if(j===Math.ceil(count*flight))spark(x,y,radius*1.75,.72*gain,tip);
      sx=x;sy=y;
    }
    spark(tx,ty,radius*2,.55*gain,tip);
    spark(tx,ty,radius*.47,gain*1.65,0xffffff);
  }
  return (pixels,ids,poles)=>{
    energy.fill(0);red.fill(0);green.fill(0);blue.fill(0);
    for(let index=0;index<poles.length;index++){
      const b=poles[index],t=b.age,s=b.size,p=b.phase;
      const root=tintNow(b.tint)||0x4732ff;
      const tip=b.tint?.palette?colourAt(b.tint.palette,b.tint.offset+1):b.tint?root:0xff157a;
      const growth=.23+.77*(1-exp(-t*11)),count=b.site?2:2+10/(1+2*b.density);
      const radius=(34+39/(1+b.density))*s*growth;
      const pull=b.power*min(1,hypot(b.focusX-b.x,b.focusY-b.y)/16);
      spark(b.x,b.y,radius*.69,.13,root);
      for(let j=0;j<count;j++){
        const seed=p+j*17.22;
        const a=p+j*2.399963+t*.25+.26*sin(t*1.8+seed)+.16*cos(t*2.7+seed*3);
        const wave=.5+.5*sin(t*(2.7+.57*sin(seed))+seed);
        const r=radius*(.55+.34*wave+.12*sin(seed))*(1+.28*b.power);
        const k=j<3?pull:0;
        const x=b.x+r*cos(a)*(1-k)+(b.focusX-b.x)*k;
        const y=b.y+r*sin(a)*(1-k)+(b.focusY-b.y)*k;
        sparkLine(b,x,y,seed,min(1,count-j)*(.46+.54*wave+.19*b.power),false,root,tip);
      }
      let target=b.previous,limit=108*s;
      if(!target||hypot(b.x-target.x,b.y-target.y)>limit){
        target=null;
        for(let j=0;j<index;j++){
          const a=poles[j],d=hypot(a.x-b.x,a.y-b.y);
          if(d<limit){target=a;limit=d;}
        }
      }
      if(target)sparkLine(b,target.x,target.y,p+2,.87,true,root,tip);
      if(b.arc)sparkLine(b,b.arc.target.x,b.arc.target.y,p+7,.93,true,root,tip);
      const r=(6+2*sin(t*4+p)+3*b.power)*s;
      spark(b.x,b.y,r*2.74,.48,root);
      spark(b.x,b.y,r,1.35,root);
      spark(b.x,b.y,r*.51,1.45,0xffffff);
    }
    for(let i=0;i<n;i++){
      const total=energy[i];
      if(total<.001)continue;
      const j=4*i,alpha=min(1,1.45*total);
      const under=pixels[j+3]/255*(1-alpha),inv=1/(under+alpha);
      const hot=min(1,max(0,total-.79)),gain=340/(1+.29*total),warm=hot*hot*210;
      pixels[j]=(pixels[j]*under+gain*red[i]+warm)*inv;
      pixels[j+1]=(pixels[j+1]*under+gain*green[i]+warm)*inv;
      pixels[j+2]=(pixels[j+2]*under+gain*blue[i]+warm)*inv;
      pixels[j+3]=255*(under+alpha);
      if(alpha>under*.45)ids[i]=13;
    }
  };
}
