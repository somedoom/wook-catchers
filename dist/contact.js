// Mixed contacts run after each material's own forces, in display pixels.
// Both bodies use their actual relative velocity, including the active mode's flow.
const SLIME=0,HONEY=1,BUBBLE=2,CHROME=3,GLITTER=4,LAVA=6,ICE=7,FERRO=8,
  DUST=9,MOSS=10,WAX=11,PEARL=12,PLASMA=13,POLLEN=14,VELVET=15,CONFETTI=16,FOAM=17;
const {min,max,abs,atan2,sin,cos,hypot}=Math;
const grain=m=>m===GLITTER||m===DUST||m===POLLEN||m===CONFETTI;
const film=m=>m===FOAM||m===BUBBLE;
const sticky=b=>b.mat===HONEY||b.mat===SLIME||b.mat===WAX&&b.warmth>.08;
const rigid=b=>b.mat===PEARL||b.mat===ICE||b.mat===CHROME||b.mat===WAX&&b.warmth<=.08;
function mass(b){
  if(b.mat===VELVET||b.mat===WAX&&b.warmth===0)return Infinity;
  const density=rigid(b)?3:film(b.mat)?.08:grain(b.mat)?.2:1;
  return b.r*b.r*density;
}

function brushPile(fibre,b,d){
  const pressure=max(0,1-d/(b.r+10*fibre.r));
  if(!pressure)return;
  const heading=atan2(b.vy+.4*(fibre.y-b.y),b.vx+.4*(fibre.x-b.x));
  const turn=heading-fibre.rest;
  fibre.rest+=atan2(sin(turn),cos(turn))*.19*pressure;
  const friction=pressure*(grain(b.mat)?.18:rigid(b)?.016:.045);
  b.vx*=1-friction;b.vy*=1-friction;
}

function discharge(charge,b,d){
  const conductive=b.mat===CHROME||b.mat===FERRO||b.mat===GLITTER;
  const radius=b.r+(conductive?42:19);
  if(d>=radius)return;
  if(b.mat===MOSS){
    b.charge=max(b.charge,1-d/radius);
    b.press=max(b.press,b.charge*.42);
  }
  const attraction=conductive?1.25:.32;
  const gain=attraction*(1-d/radius)/max(d,1);
  const x=(b.x-charge.x)*gain,y=(b.y-charge.y)*gain;
  charge.vx+=x;charge.vy+=y;
  if(grain(b.mat)){b.vx-=x;b.vy-=y;}
  if(!charge.arc||charge.arc.distance>d)charge.arc={target:b,distance:d};
}

function exchangeHeat(hot,cold,contact,dt){
  const transfer=dt*contact*hot.warmth;
  if(cold.mat===WAX){
    cold.warmth=min(1,cold.warmth+transfer*3.8);
    hot.warmth=max(0,hot.warmth-transfer*.25);
  }else if(cold.mat===ICE){
    hot.warmth=max(0,hot.warmth-transfer*3);
    cold.r*=1-transfer*.82;
    if(cold.r<.8)cold.alive=false;
  }else if(cold.mat===HONEY){
    cold.vy+=transfer*58;
  }else if(cold.mat===FOAM) cold.warmth-=transfer*4;
}

export function mixContact(a,b,dx,dy,d,dt){
  if(a.mat===FERRO||b.mat===FERRO){
    const f=a.mat===FERRO?a:b,other=f===a?b:a;
    if((other.mat===CHROME||other.mat===PLASMA)&&d<45){
      const gain=1-d/45;
      f.field=max(f.field,gain*2);
      f.ax=other.x;f.ay=other.y;
      const x=(other.x-f.x)*gain*.2,y=(other.y-f.y)*gain*.2;
      f.vx+=x;f.vy+=y;other.vx-=x*.13;other.vy-=y*.13;
    }
  }
  if(a.mat===PLASMA)discharge(a,b,d);
  if(b.mat===PLASMA)discharge(b,a,d);
  if(a.mat===VELVET||b.mat===VELVET){
    if(a.mat===VELVET)brushPile(a,b,d);else brushPile(b,a,d);
    return;
  }
  const reach=a.r+b.r,contact=1-d/reach;
  if(contact<-.28)return;
  const nx=d?dx/d:1,ny=d?dy/d:0;
  if(contact>0){
    if(a.mat===LAVA||a.mat===PLASMA)exchangeHeat(a,b,contact,dt);
    if(b.mat===LAVA||b.mat===PLASMA)exchangeHeat(b,a,contact,dt);
    if(a.mat===BUBBLE||b.mat===BUBBLE){
      const bubble=a.mat===BUBBLE?a:b,other=bubble===a?b:a;
      if(other.mat===ICE||other.mat===PLASMA||other.mat===LAVA&&other.warmth>.44){
        bubble.popped=true;return;
      }
      bubble.axis=atan2(dy,dx);bubble.squash=max(bubble.squash,min(.26,contact*.46));
    }
  }
  const stickyPair=sticky(a)||sticky(b),raft=film(a.mat)&&film(b.mat);
  const lodged=(stickyPair||a.mat===MOSS||b.mat===MOSS)&&(grain(a.mat)||grain(b.mat));
  const ma=mass(a),mb=mass(b),share=ma===Infinity?0:mb===Infinity?1:mb/(ma+mb);
  const target=lodged?.55:raft?.91:stickyPair?.8:.98;
  const overlap=reach*target-d;
  const vx=b.vx-a.vx,vy=b.vy-a.vy,normal=vx*nx+vy*ny;
  let push=0,impulse=0,drag=0;
  if(overlap>0){
    push=overlap*(lodged?.08:stickyPair?.22:.58);
    const rebound=rigid(a)&&rigid(b)?.46:film(a.mat)||film(b.mat)?.24:.07;
    impulse=min(0,normal)*(1+rebound);
    drag=grain(a.mat)&&grain(b.mat)?.025:.085;
  }
  if(stickyPair||raft||lodged){
    // Surface tension pulls nearby grains in, while a hard flick breaks contact.
    const grip=max(0,1-hypot(vx,vy)/155)*min(1,(contact+.28)*4);
    impulse+=max(0,-overlap)*grip*dt*(lodged?95:raft?52:29);
    drag=max(drag,grip*(lodged?.58:raft?.16:rigid(a)||rigid(b)?.13:.28));
  }
  if(!push&&!drag&&!impulse)return;
  const jx=nx*impulse+drag*(vx-nx*min(normal,0));
  const jy=ny*impulse+drag*(vy-ny*min(normal,0));
  a.x-=nx*push*share;a.y-=ny*push*share;
  b.x+=nx*push*(1-share);b.y+=ny*push*(1-share);
  a.vx+=jx*share;a.vy+=jy*share;b.vx-=jx*(1-share);b.vy-=jy*(1-share);
  const slip=ny*vx-nx*vy;
  if(a.spin!==undefined)a.spin+=drag*share*(slip/max(1,a.r)-a.spin);
  if(b.spin!==undefined)b.spin+=drag*(1-share)*(slip/max(1,b.r)-b.spin);
}
