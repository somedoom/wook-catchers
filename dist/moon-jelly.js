import {tintNow} from './material-colour.js';

export const JELLY=18;
const {sin,cos,abs,min,max,hypot,atan2,PI}=Math,TAU=2*PI;
const unit=x=>min(1,max(0,x));
const ease=x=>.5-.5*cos(PI*unit(x));
const parts=12;
const stroke=p=>ease(p/.26)-ease((p-.26)/.46);
export function hatch(b,scale,pressure,random){
  b.size=scale*(.82+.29*pressure)*(.82+.33*random());
  if(b.site)b.size*=.44;
  b.r=18*b.size;
  b.angle=(random()-.5)*1.62;
  b.turn=0;b.spin=0;b.swim=random();b.period=1.57+random()*.83;
  b.pitch=.18+.28*random();
  b.hue=173+random()*119;
  b.arms=Array.from({length:b.site?5:9},(_,i)=>{
    const side=2*i/(b.site?4:8)-1;
    const length=b.r*(1.74+1.65*random()-.72*abs(side));
    const phase=TAU*random();
    const nodes=Array.from({length:parts+1},(_,j)=>{
      const f=j/parts,u=side*b.r*(.78-.32*f)+.18*b.r*sin(6*f+phase)*f,v=b.r*.23+f*length;
      const x=b.x+cos(b.angle)*u-sin(b.angle)*v,y=b.y+sin(b.angle)*u+cos(b.angle)*v;
      return {x,y,px:x,py:y};
    });
    return {side,phase,nodes,step:length/parts};
  });
  bell(b);
}

// The margin trails the crown. Recovery overshoots the resting width before
// the glide, as in the swimming sequences in Gemmell et al. (PMC3816424).
function bell(b){
  const p=b.swim,flex=stroke(p),rim=stroke((p+.935)%1);
  b.span=b.r*(1.19-.39*rim+.085*sin(PI*unit((p-.52)/.39)));
  b.height=b.r*(.82+.54*flex);
  b.lip=b.r*(.16+.36*rim);
  b.curl=.24*(rim-flex);
}
export function swim(b,dt,clock,ink,current){
  b.swim=(b.swim+dt/b.period)%1;bell(b);
  const p=b.swim,jet=sin(PI*unit(p/.29))**2,refill=sin(PI*unit((p-.57)/.30))**2;
  const x=b.x-120,y=b.y-120,d=hypot(x,y);
  const edge=unit((d+b.r-69)/46);
  const course=atan2(-x,y),steer=atan2(sin(course-b.angle),cos(course-b.angle));
  const drift=.44*sin(clock*.83+b.phase)+.18*sin(clock*1.92+b.phase);
  b.turn+=(drift+edge*steer*1.32-b.turn)*dt*2.15;
  b.angle+=dt*(max(-1.14,min(1.14,b.turn))+.11*b.spin);
  b.spin*=Math.exp(-3*dt);
  const dx=sin(b.angle),dy=-cos(b.angle);
  const push=(jet*138+refill*53+3)*Math.sqrt(b.size);
  b.vx+=dx*dt*push;b.vy+=dy*dt*push;
  if(jet>.01){
    const x=b.x-dx*b.r*.55,y=b.y-dy*b.r*.55;
    ink.stir(x,y,-dx*jet*1.75,-dy*jet*1.75,b.size*.83);
    current.feed(x,y,-dx*jet*56,-dy*jet*56,b.r*.78,.8);
  }
}

// Damped Verlet chains follow the moving rim. The free ends retain momentum
// and sample the current at their own positions, including the vortex core.
export function trail(b,dt,time,flow,current,flakes){
  const c=cos(b.angle),s=sin(b.angle);
  for(const arm of b.arms){
    const {nodes,step,side,phase}=arm;
    const parts=nodes.length-1;
    const oral = arm.mouthAzimuth;
    const rim=arm.rimAzimuth===undefined ? null : arm.rimAzimuth+b.roll;
    const u = rim!==null ? b.span*cos(rim) : oral===undefined ? side*b.span*.86 : .19*b.r*cos(oral+b.roll);
    const v = rim!==null ? b.lip+b.pitch*b.span*sin(rim) : oral===undefined ? b.lip+b.pitch*b.span*.54*(1-side*side)
      : b.lip-.39*b.r+.11*b.r*sin(oral+b.roll);
    nodes[0].x=arm.seam?.x ?? b.x+c*u-s*v;nodes[0].y=arm.seam?.y ?? b.y+s*u+c*v;
    for(let j=1;j<=parts;j++){
      const n=nodes[j],f=j/parts,x=n.x,y=n.y;
      const local=flow?.sample(x,y),wake=current?.sample(x,y);
      const vx=(local?.x||0)*.63+(wake?.x||0)*.37,vy=(local?.y||0)*.63+(wake?.y||0)*.37;
      if (rim!==null) {
        const currentX=vx+b.r*.46*sin(y*.035+x*.015-time*.65);
        const currentY=vy+b.r*.30*cos(x*.033-y*.019+time*.53);
        const drag=1-Math.exp(-dt*1.85);
        n.x+=(x-n.px)*(1-drag)+currentX*dt*drag;
        n.y+=(y-n.py)*(1-drag)+currentY*dt*drag;
        n.px=x;n.py=y;
        continue;
      }
      const wave=sin(3.65*time+phase-6*f)+.63*sin(2.4*time+b.phase-4*f);
      const behind=(y-b.y)*c-(x-b.x)*s;
      const pull=((1.5-f)*63+max(0,f*arm.step*parts*.65-behind)*4)*b.size;
      const flutter=wave*(.43+f)*78*b.size;
      n.x+=.932*(x-n.px)+dt*(.068*vx+dt*(c*flutter-s*pull));
      n.y+=.932*(y-n.py)+dt*(.068*vy+dt*(s*flutter+c*pull));
      n.px=x;n.py=y;
    }
    // Light bend resistance next to the bell, tapering to free tips.
    if(b.bend)for(let j=1;j<parts;j++){
      const prev=nodes[j-1],n=nodes[j],next=nodes[j+1];
      const stiffness=b.bend*(1-j/parts);
      n.x+=stiffness*((prev.x+next.x)*.5-n.x);
      n.y+=stiffness*((prev.y+next.y)*.5-n.y);
    }
    for(let pass=0;pass<3;pass++)for(let j=1;j<=parts;j++){
      const a=nodes[j-1],n=nodes[j],dx=n.x-a.x,dy=n.y-a.y;
      const f=j/parts, response=arm.frond;
      const fold=response ? response.fold+(response.tipFold-response.fold)*f : 0;
      const d=hypot(dx,dy)||.001,k=(1-step*(1-.22*fold)/d)*(j===1?1:.5);
      n.x-=k*dx;n.y-=k*dy;
      if(j>1){a.x+=k*dx;a.y+=k*dy;}
    }
    for(let j=2;j<=parts;j+=3){
      const n=nodes[j];
      for(const g of flakes){
        if(abs(g.x-n.x)>7||abs(g.y-n.y)>7)continue;
        const w=.16*max(0,1-hypot(g.x-n.x,g.y-n.y)/7);
        g.vx+=w*((n.x-n.px)/dt-g.vx);g.vy+=w*((n.y-n.py)/dt-g.vy);
      }
    }
  }
}

const pulse=beat=>(.5+.5*cos(TAU*beat))**1.75;
export function drawJelly(ctx,b,beat){
  const tint=tintNow(b.tint),light=pulse(beat);
  const hue=b.hue+10*sin(b.age*.65+b.phase);
  const main=tint?'#'+(tint&0xffffff).toString(16).padStart(6,'0'):'hsl('+hue+' 100% 65%)';
  const accent=tint?main:'hsl('+(hue+66)+' 100% 73%)';
  const ice=tint?'#fffaff':'#d9fff9';
  const w=b.span,h=b.height,lip=b.lip,depth=w*(b.pitch+.055*sin(b.age*1.4+b.phase));
  const r=b.r;
  function halo(x,y,radius,colour,strength){
    const g=ctx.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,colour);g.addColorStop(1,'transparent');
    ctx.globalAlpha=strength;ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  ctx.globalCompositeOperation='screen';
  halo(b.x,b.y,2.35*r,main,.042+.51*light);
  for(const {nodes,side,phase} of b.arms){
    const thick=abs(side)<.34;
    ctx.beginPath();ctx.moveTo(nodes[0].x,nodes[0].y);
    for(let j=1;j<parts;j++){
      const a=nodes[j],n=nodes[j+1];
      ctx.quadraticCurveTo(a.x,a.y,(n.x+a.x)/2,(n.y+a.y)/2);
    }
    const tip=nodes[parts];ctx.lineTo(tip.x,tip.y);
    const g=ctx.createLinearGradient(nodes[0].x,nodes[0].y,tip.x,tip.y);
    g.addColorStop(0,main);g.addColorStop(.56,accent);g.addColorStop(1,'transparent');
    ctx.strokeStyle=g;ctx.lineWidth=r*(thick?.19:.066);
    ctx.globalAlpha=.19+.37*light;ctx.stroke();
    ctx.strokeStyle=thick?ice:main;ctx.lineWidth=max(.35,r*(thick?.048:.024));
    ctx.globalAlpha=.23+.37*light;ctx.stroke();
    for(let j=1;j<=parts;j++){
      const f=j/parts,n=nodes[j],wave=pulse(beat-(.71+.18*cos(phase))*f+.085*sin(phase));
      if(thick){
        ctx.globalAlpha=(.14+.36*wave)*(1-.68*f);
        ctx.fillStyle=accent;ctx.beginPath();
        ctx.arc(n.x+sin(phase+j*2.3-b.age*3)*r*.06,n.y,r*.09*(1-.5*f),0,TAU);ctx.fill();
      }
      if(wave>.52&&sin(j*17+phase)>.05){
        ctx.globalAlpha=wave*.78;ctx.fillStyle=ice;
        ctx.beginPath();ctx.arc(n.x,n.y,max(.34,r*.038*wave),0,TAU);ctx.fill();
      }
    }
  }
  ctx.translate(b.x,b.y);ctx.rotate(b.angle);
  ctx.translate(0,lip);
  const top=-h;
  function fringe(sign,reverse=false){
    for(let j=0;j<=40;j++){
      const a=PI*(reverse?1-j/40:j/40),x=w*cos(a);
      const y=sin(a)*(sign*depth+r*.06*cos(10*a+b.phase)+b.turn*r*.07*cos(a));
      if(!j&&!reverse)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
  }
  ctx.beginPath();fringe(-1);ctx.lineWidth=max(.45,r*.045);
  ctx.strokeStyle=accent;ctx.globalAlpha=.42+.38*light;ctx.stroke();
  // Four folded, translucent horseshoes show through the dome.
  for(let i=0;i<4;i++){
    const a=i*PI/2+b.phase+b.age*.14;
    ctx.save();ctx.translate(.32*w*cos(a),-.32*h+.34*depth*sin(a));ctx.scale(1,.56);
    ctx.rotate(a);ctx.beginPath();ctx.ellipse(0,0,w*.19,w*.21,0,.6,TAU-.6);
    ctx.lineWidth=.093*r;ctx.strokeStyle=accent;ctx.globalAlpha=.37+.5*light;ctx.stroke();
    ctx.lineWidth=.028*r;ctx.strokeStyle=ice;ctx.stroke();ctx.restore();
  }
  ctx.beginPath();ctx.moveTo(-w,0);
  for(const side of [-1,1]){
    const edge=side*w,shoulder=edge*(1.04+b.curl+side*.075*b.turn);
    if(side<0)ctx.bezierCurveTo(shoulder,-.53*h,edge*.64,top,0,top);
    else ctx.bezierCurveTo(edge*.64,top,shoulder,-.53*h,edge,0);
  }
  fringe(1,true);ctx.closePath();
  const glass=ctx.createRadialGradient(-w*.14,-h*.18,0,0,-h*.22,w*1.1);
  for(const [p,col] of [[0,accent],[.46,main],[.82,accent],[1,ice]])glass.addColorStop(p,col);
  ctx.fillStyle=glass;ctx.globalAlpha=.19+.43*light;ctx.fill();
  ctx.lineWidth=max(.6,.054*r);ctx.strokeStyle=main;ctx.globalAlpha=.4+.59*light;ctx.stroke();
  ctx.save();ctx.clip();
  for(let i=0;i<17;i++){
    const a=PI*i/16,x=cos(a)*w;
    ctx.beginPath();ctx.moveTo(x*.09,top+.06*h);
    ctx.bezierCurveTo(x*.61,top,x*(1.02+b.curl),-.46*h,x,depth*sin(a)+.07*r);
    ctx.strokeStyle=i%2?accent:ice;ctx.globalAlpha=(i%2?.18:.28)+.24*light;
    ctx.lineWidth=max(.3,r*(i%4?.016:.032));ctx.stroke();
  }
  for(let j=0;j<26;j++){
    const a=b.phase+j*2.399963,q=Math.sqrt((j+.5)/26);
    ctx.fillStyle=j%3?ice:main;ctx.globalAlpha=(.22+.53*light)*(.69+.3*sin(a+b.age*1.9));
    ctx.beginPath();ctx.arc(w*q*cos(a),h*(-.34+.64*q*sin(a)),r*(.011+.013*(.5+.5*sin(7*a))),0,TAU);ctx.fill();
  }
  halo(-.31*w,-.76*h,.54*r,ice,.17+.32*light);
  ctx.restore();
  ctx.beginPath();fringe(1);ctx.strokeStyle=ice;ctx.lineWidth=max(.55,.046*r);
  ctx.globalAlpha=.51+.45*light;ctx.stroke();
  ctx.beginPath();ctx.moveTo(-.79*w,-.46*h);ctx.quadraticCurveTo(-.56*w,-.91*h,-.16*w,-.93*h);
  ctx.lineWidth=r*.058;ctx.globalAlpha=.48+.43*light;ctx.stroke();
  ctx.restore();
}
