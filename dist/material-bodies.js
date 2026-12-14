// Bodies use the same pixel scale as the liquid solver. Each brush releases a
// different population. The collision grid includes both solids and soft matter.
import {blendTint,tintNow} from './material-colour.js';
import {mixContact} from './contact.js';
import {makeCurrent} from './current.js';
import {JELLY,hatch,swim,trail} from './moon-jelly.js';
import {makeInk} from './ink.js';
const {sin, cos, min, max, hypot, abs, atan2, exp, sqrt} = Math, TAU = 2 * Math.PI;
const SLIME=0, CHROME=3, GLITTER=4, INK=5, LAVA=6, ICE=7, FERRO=8, DUST=9,
  MOSS=10, WAX=11, PEARL=12, PLASMA=13, POLLEN=14, VELVET=15, CONFETTI=16, FOAM=17;
const clamp = (v, a, b) => max(a, min(b, v));
const specs = [];
// Inverse response times to a moving medium, in material shelf order.
// Honey, bubble films and ink have dedicated integrators.
const coupling=[3.4,0,0,2.6,7.6,0,4.5,1.3,5,6,3.8,2.4,1.65,9,11,0,6.8,5.6,3.65];
function species(id, count, radius, scatter, gravity, drag, bounce, shape, depth) {
  specs[id] = {count, radius, scatter, gravity, drag, bounce, shape, depth};
}
species(SLIME,1,10,2,41,1.8,.04,'dome',10);
species(CHROME,2,6.3,5,35,1.35,.18,'dome',8);
species(GLITTER,6,2.5,10,18,1.2,.12,'flake',4);
species(LAVA,2,8,5,-7,1.5,.03,'dome',8);
species(ICE,2,9,8,45,.48,.52,'facet',8);
species(FERRO,3,5.3,10,3,3.3,.08,'dome',8);
species(DUST,5,2.2,19,0,.7,.05,'facet',4);
species(MOSS,4,4.2,7,0,3,.02,'haze',6);
species(WAX,2,6.6,5,62,1.5,.02,'dome',7);
species(PEARL,1,7,3,76,.38,.70,'dome',10);
species(PLASMA,4,2,13,0,1.8,.08,'dome',5);
species(POLLEN,6,2.2,16,-19,1.4,.1,'dome',3);
species(VELVET,8,1.2,7,0,0,0,'haze',4);
species(CONFETTI,3,4.2,12,58,1.05,.3,'flake',3);
species(FOAM,3,6.4,8,-17,2.1,.1,'film',5);
species(JELLY,1,18,0,0,1.12,.12,'bell',0);
const soft = m => m===SLIME||m===LAVA||m===WAX||m===FOAM;
const solid = m => m===ICE||m===PEARL;

// A cool base shows between flashes. A moving reflection
// crosses neighbouring flakes together, with individual tilt and groove angle.
const spectrum=[0x00ecfa,0x007bff,0x363aff,0x962aff,0xff19ad,
  0xff0510,0xff1c03,0xff4300,0xff7804,0xffb41c,0xfaff25,0x63ff03,0x00ff58,0x00ffb7,0x00eaff];
function foil(b,clock,offset,tint,strip){
  const tilt=b.angle+b.phase+offset;
  const light=.95*sin(clock*1.36+b.x*.026+b.y*.014);
  const delta=tilt-light;
  const glint=max(0,cos(delta))**7;
  const sheen=.5+.5*cos(delta);
  const band=(spectrum.length*(1+(b.phase*7+offset)/TAU) + 2.1*sin(delta))%spectrum.length;
  const index=Math.floor(band);
  const rainbow=blendTint(spectrum[index],spectrum[(index+1)%spectrum.length],band-index);
  const base=blendTint(0x153573,0x00b6bc,.5+.5*sin(b.phase*3+offset));
  // Narrow cuts catch a second, warmer reflection across the moving light.
  // Let it travel from scarlet to orange before fading back into teal.
  const warm=strip&&!tint?max(0,cos(delta-.65))**5:0;
  const fire=blendTint(0xff0900,0xff8305,.5+.5*sin(2*delta+b.phase));
  const colour=tint||blendTint(blendTint(base,rainbow,.09+.36*sheen+.55*glint),fire,warm);
  const gain=.55+.52*sheen+.44*glint;
  const white=glint**6*(tint?48:15);
  const channel=shift=>Math.min(255,Math.round(((colour>>shift)&255)*gain+white));
  return 0x1000000|(channel(16)<<16)|(channel(8)<<8)|channel(0);
}

export function makeMaterialBodies() {
  const bodies=[], ink=makeInk(), grid=new Map();
  let tip=null, clock=0;
  const current=makeCurrent(), counts=new Uint16Array(specs.length);
  function retire(){
    // Spend the fixed budget on whole deposits. Prefer the oldest member
    // of an overrepresented brush before removing a sparse earlier line.
    counts.fill(0);
    for(const b of bodies)counts[b.mat]++;
    let largest=0;
    for(const b of bodies)largest=max(largest,counts[b.mat]/specs[b.mat].count);
    const i=bodies.findIndex(b=>counts[b.mat]/specs[b.mat].count>=largest*.87);
    bodies.splice(i,1)[0].alive=false;
  }
  function emit(mat,x,y,pressure,rand,{dx,dy,scale,speed=0,tint=0,site}) {
    if(mat===INK){ink.emit(x,y,pressure,scale,rand,tint);return;}
    const s=specs[mat];
    if(mat===JELLY&&!site){
      if(tip?.mat===JELLY&&tip.alive&&tip.age<.54&&hypot(tip.x-x,tip.y-y)<scale*32)return;
      const school=bodies.filter(b=>b.mat===JELLY);
      if(school.length>=16)school[0].alive=false;
    }
    for(let i=0;i<s.count;i++){
      const phi=rand()*TAU, dist=scale*s.scatter*sqrt(rand());
      const r=max(.75,s.radius*scale*(.62+.70*rand())*(.84+.32*pressure));
      const px=x+cos(phi)*dist,py=y+sin(phi)*dist,spin=(rand()-.5)*4;
      const launch=mat===ICE?62:mat===GLITTER?43:mat===CONFETTI?32:mat===DUST?26:5;
      const b={site,mat,tint,x:px,y:py,ax:px,ay:py,r,vx:dx*1.1+cos(phi)*launch,vy:dy*1.1+sin(phi)*launch,
        angle:mat===VELVET?-.9+(rand()-.5)*.65:phi, spin, phase:rand()*TAU, age:0,
        warmth:.79+rand()*.21, rest:0, link:null, alive:true, aspect:.83+.38*rand()};
      if(mat===JELLY){hatch(b,scale,pressure,rand);tip=b;}
      if(mat===VELVET){b.rest=b.angle;b.vx=b.vy=0;}
      if(mat===SLIME){
        if(tip?.alive&&tip.mat===mat){
          const distance=hypot(px-tip.x,py-tip.y);
          if(distance<(tip.r+r)*2.6){b.link=tip;b.rest=max((tip.r+r)*.53,distance*.62);}
        }
        b.r*=1-min(.3,speed/1200);
        tip=b;
      }
      if(mat===FERRO){b.ax=x;b.ay=y;b.field=1;}
      if(mat===DUST||mat===PLASMA){b.ax=x;b.ay=y;}
      if(bodies.length>=440)retire();
      bodies.push(b);
    }
  }

  function stir(x,y,dx,dy,size) {
    ink.stir(x,y,dx,dy,size);
    current.feed(x,y,clamp(dx*18,-160,160),clamp(dy*18,-160,160),18*size,5);
    for(const b of bodies){
      const w=max(0,1-hypot(b.x-x,b.y-y)/(b.r+25*size));
      if(b.mat===JELLY){
        for(const {nodes} of b.arms)for(const n of nodes){
          const pull=max(0,1-hypot(n.x-x,n.y-y)/(22*size))*.17;
          n.px-=clamp(dx,-12,12)*pull;n.py-=clamp(dy,-12,12)*pull;
        }
      }
      if(!w)continue;
      if(b.mat===VELVET){
        const heading=atan2(dy,dx), turn=atan2(sin(heading-b.rest),cos(heading-b.rest));
        b.rest+=turn*min(.88,w*hypot(dx,dy)*.32);
      }else{
        b.vx=clamp(b.vx+dx*w*2.7,-120,120);b.vy=clamp(b.vy+dy*w*2.7,-120,120);
        b.spin=clamp(b.spin+w*(dx-dy)*.13,-7,7);
        if(b.mat===WAX)b.warmth=min(1,b.warmth+w*hypot(dx,dy)*.04);
        if(b.mat===FERRO){b.ax=x;b.ay=y;b.field=1.4;}
        if(b.mat===CHROME){
          const grip=w**3*9;
          b.vx=clamp(b.vx+dx*grip,-180,180);
          b.vy=clamp(b.vy+dy*grip,-180,180);
        }
      }
    }
  }

  function forces(b,dt) {
    const s=specs[b.mat],m=b.mat,a=b.phase;
    let fx=0,fy=s.gravity,drag=s.drag;
    if(m===VELVET){
      const turn=atan2(sin(b.rest-b.angle),cos(b.rest-b.angle));
      b.spin=(b.spin+turn*55*dt)*exp(-6*dt);
      b.angle+=b.spin*dt;return;
    }
    if(b.link){
      const p=b.link,dx=p.x-b.x,dy=p.y-b.y,d=hypot(dx,dy);
      if(!p.alive||d>b.rest*3.3)b.link=null;
      else if(d>b.rest){
        // A stretched slime strand gradually takes a longer resting length.
        const strain=d-b.rest,yieldLimit=b.rest*.16;
        b.rest+=dt*1.9*max(0,strain-yieldLimit);
        const pull=(d-b.rest)*19/d;
        fx+=dx*pull;fy+=dy*pull;p.vx-=dx*pull*dt;p.vy-=dy*pull*dt;
      }
    }
    switch(m){
      case JELLY:swim(b,dt,clock,ink,current);break;
      case SLIME: // Creep towards the floor while the stretched network relaxes.
        // Thick lobes sag faster and pull a neck behind them.
        fy*=.35+.09*b.r;drag+=.55*b.r/10;break;
      case FERRO: {
        const dx=b.ax-b.x,dy=b.ay-b.y,d=max(2,hypot(dx,dy));
        const target=atan2(-dy,-dx)+.26*sin(clock*2+b.phase);
        b.angle+=atan2(sin(target-b.angle),cos(target-b.angle))*min(1,dt*11);
        b.field*=exp(-dt*1.5);
        const gain=(d-7)*(.9+7*b.field)/d;
        fx+=dx*gain;fy+=dy*gain;break;
      }
      case GLITTER:
        fx+=18*sin(b.age*2.7+a);b.angle+=(1.1+b.spin)*dt;break;
      case LAVA: {
        const target=clamp((b.y-25)/180,.05,.98);
        b.warmth+=(target-b.warmth)*dt*.30;
        fy=(.53-b.warmth)*96;fx=17*sin(a*.35+b.y*.026+clock*.29);break;
      }
      case ICE: b.angle+=b.spin*dt;b.spin*=exp(-.65*dt);break;
      case DUST: case PLASMA: {
        const dx=b.ax-b.x,dy=b.ay-b.y;
        if(m===DUST){
          const d=max(1,hypot(dx,dy)),w=1.6+1.3*sin(a);
          const band=12+14*(1+sin(a*3));
          fx+=dx*(d-band)*6/d-dy*w;fy+=dy*(d-band)*6/d+dx*w;break;
        }
        const radius=max(6,hypot(dx,dy)),orbit=58;
        fx+=dx*1.9-dy*orbit/radius;
        fy+=dy*1.9+dx*orbit/radius;
        fx+=12*sin(clock*3.1+a);fy+=15*cos(clock*2.7+a);
        break;
      }
      case MOSS:
        const growth=1-exp(-b.age*1.85);
        fx+=(b.ax+cos(a)*growth*14-b.x)*23;
        fy+=(b.ay-growth*(12+9*sin(a))-b.y)*23;
        b.warmth+=dt*.32;break;
      case WAX:
        b.warmth=max(0,b.warmth-dt*(.22+1/(12+b.r)));
        drag+=12*(1-b.warmth)**2;fy*=b.warmth*(.38+1.18*cos(a)**4);
        if(!b.warmth){b.vx=b.vy=0;return;}break;
      case POLLEN:
        fx+=42*sin(clock*2.4+b.y*.05)+26*cos(clock*5.3+a*1.7);
        fy+=13*cos(clock*2.5+a);break;
      case CONFETTI:
        fx+=87*sin(b.angle+b.age*2);fy-=35*abs(cos(b.angle));
        b.angle+=(1.5+b.spin)*dt;break;
      case FOAM:
        fx+=11*sin(clock*.7+a*.4+b.y*.04);
        b.warmth-=dt*(.045+.19*max(0,sin(a))**4);
        if(b.warmth<.12){
          for(const other of bodies)if(other.mat===FOAM){
            const dx=other.x-b.x,dy=other.y-b.y,k=max(0,1-hypot(dx,dy)/24);
            other.vx+=dx*k*6;other.vy+=dy*k*6;
          }
        }
        break;
    }
    b.vx=clamp((b.vx+fx*dt)*exp(-drag*dt),-135,135);
    b.vy=clamp((b.vy+fy*dt)*exp(-drag*dt),-135,135);
    b.x+=b.vx*dt;b.y+=b.vy*dt;
  }

  function interact(a,b,dx,dy,d,dt) {
    const reach=a.r+b.r,same=a.mat===b.mat;
    const elastic=solid(a.mat)||solid(b.mat);
    if(!same&&!(solid(a.mat)&&solid(b.mat)))return mixContact(a,b,dx,dy,d,dt);
    if(a.mat===VELVET||b.mat===VELVET)return;
    const nx=d?dx/d:1,ny=d?dy/d:0;
    if(same&&a.mat===PLASMA&&d<36){
      const sign=cos(a.phase)*cos(b.phase)>0?-1:1;
      const k=sign*.28*(1-d/36);a.vx+=nx*k;a.vy+=ny*k;b.vx-=nx*k;b.vy-=ny*k;
      return;
    }
    if(same&&a.mat===CHROME){
      // Short-range pressure plus surface tension. Retain every parcel so
      // opposing fingertip velocities can tear a pooled surface apart.
      const q=d/reach;
      if(q>=1.68)return;
      const weight=1-q/1.68;
      const tension=dt*weight*(q<.8?620*(q-.8):67*(q-.8));
      const shear=hypot(b.vx-a.vx,b.vy-a.vy);
      const viscosity=weight*.077/(1+shear*.025);
      const jx=nx*tension+(b.vx-a.vx)*viscosity;
      const jy=ny*tension+(b.vy-a.vy)*viscosity;
      a.vx+=jx;a.vy+=jy;b.vx-=jx;b.vy-=jy;
      return;
    }
    if(same&&a.mat===FERRO&&d<reach*2.8){
      // Aligned dipoles form chains. Side-by-side peaks repel.
      const alignment=cos(a.angle)*nx+sin(a.angle)*ny;
      const force=(3*alignment*alignment-1)*(1-d/(reach*2.8))*.63;
      a.vx+=nx*force;a.vy+=ny*force;b.vx-=nx*force;b.vy-=ny*force;
    }
    const isSoft=same&&soft(a.mat);
    if(d>reach*(isSoft?1.48:1))return;
    if(isSoft&&d>reach*.9){
      const tension=(1.48-d/reach)*(a.mat===FOAM?.65:.31);
      a.vx+=nx*tension;a.vy+=ny*tension;b.vx-=nx*tension;b.vy-=ny*tension;
      return;
    }
    const penetration=reach*(isSoft?.73:.95)-d;
    if(penetration<=0)return;
    const share=b.r*b.r/(a.r*a.r+b.r*b.r), push=penetration*(isSoft?.22:.64);
    const anchoredA=a.mat===WAX&&a.warmth===0,anchoredB=b.mat===WAX&&b.warmth===0;
    const ka=anchoredA?0:anchoredB?1:share,kb=anchoredB?0:anchoredA?1:1-share;
    a.x-=nx*push*ka;a.y-=ny*push*ka;b.x+=nx*push*kb;b.y+=ny*push*kb;
    const normal=min(0,(b.vx-a.vx)*nx+(b.vy-a.vy)*ny);
    const rebound=elastic&&normal< -9?max(specs[a.mat].bounce,specs[b.mat].bounce):0;
    const impulse=normal*(1+rebound);
    a.vx+=nx*impulse*ka;a.vy+=ny*impulse*ka;b.vx-=nx*impulse*kb;b.vy-=ny*impulse*kb;
    if(elastic){
      // Coulomb friction caps the tangential impulse at the impact load.
      const slip=(b.vy-a.vy)*nx-(b.vx-a.vx)*ny-b.spin*b.r-a.spin*a.r;
      // A pearl glances off the slick shard more readily than another pearl.
      const frictionLimit=!same?.035:a.mat===ICE?.08:.24;
      const cap=abs(impulse)*frictionLimit;
      const friction=clamp(slip/3,-cap,cap);
      a.vx-=ny*friction*ka;a.vy+=nx*friction*ka;
      b.vx+=ny*friction*kb;b.vy-=nx*friction*kb;
      a.spin+=2*friction*ka/a.r;b.spin+=2*friction*kb/b.r;
    }
  }
  function advance(dt,flow,honey=[],bubbles=[]) {
    const first=bodies[0]?.mat??honey[0]?.mat??bubbles[0]?.mat;
    const mixed=first!==undefined&&(ink.wet||honey.length&&first!==1||bubbles.length&&first!==2||bodies.some(b=>b.mat!==first));
    if(mixed){
      ink.share(current);
      current.step([bodies,honey,bubbles],dt);
    }else current.clear();
    ink.advance(dt,flow,mixed?current:null);clock+=dt;
    grid.clear();
    for(const b of bodies){
      if(b.mat===PLASMA)b.arc=null;
      if(flow){
        if(b.mat===VELVET){
          const current=flow.sample(b.x,b.y),speed=hypot(current.x,current.y);
          if(speed>1)b.rest+=atan2(sin(atan2(current.y,current.x)-b.rest),cos(atan2(current.y,current.x)-b.rest))*min(.12,speed*dt*.08);
        }else if(b.mat!==WAX||b.warmth>.02){
          const transfer=coupling[b.mat];
          flow.push(b,dt,transfer);
        }
      }
      b.age+=dt;forces(b,dt);
      if(b.mat===FOAM&&b.warmth<=.12){b.alive=false;continue;}
      couple(b);
    }
    // Reuse the body grid for films and syrup. Their own solver handles
    // liquid-to-liquid contacts and the lifetime of threads and bubbles.
    for(const b of honey)couple(b,true);
    for(const b of bubbles)couple(b,true);
    function couple(b,liquid=false){
      ink.couple(b,dt);
      const cellX=floorCell(b.x),cellY=floorCell(b.y);
      // A wide brush can make a footprint wider than a cell.
      for(let j=cellY-2;j<=cellY+2;j++)for(let i=cellX-2;i<=cellX+2;i++){
        const neighbours=grid.get(j*32+i);
        if(neighbours)for(const a of neighbours){
          if(!a.alive||b.alive===false||b.popped)continue;
          const dx=b.x-a.x,dy=b.y-a.y,reach=max(48,1.48*(a.r+b.r));
          if(abs(dx)<reach&&abs(dy)<reach)interact(a,b,dx,dy,hypot(dx,dy),dt);
        }
      }
      if(liquid||!b.alive)return;
      const key=cellY*32+cellX;
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(b);
    }
    let flakes;
    for(let i=bodies.length-1;i>=0;i--){
      const b=bodies[i];
      if(!b.alive){bodies.splice(i,1);continue;}
      const dx=b.x-120,dy=b.y-120,d=hypot(dx,dy),overlap=d+b.r-119;
      if(overlap>0){
        const nx=dx/d,ny=dy/d,normal=max(0,b.vx*nx+b.vy*ny)*(1+specs[b.mat].bounce);
        b.x-=overlap*nx;b.y-=overlap*ny;b.vx-=normal*nx;b.vy-=normal*ny;
        if(b.mat===ICE)b.spin+=normal*nx*.07;
      }
      if(b.mat===JELLY){
        flakes??=bodies.filter(g=>g.mat===GLITTER);
        trail(b,dt,clock,flow,mixed?current:null,flakes);
      }
    }
  }
  function floorCell(v){return Math.floor(v/32);}
  function paint(height,ids,finish,deposit,tints) {
    const hasInk=ink.paint(height,ids,tints);
    function dab(b,x,y,r,depth,angle=b.angle,aspect=1,shape=specs[b.mat].shape){
      deposit(height,ids,finish,b.mat,x,y,r,depth,angle,aspect,shape,b.mat===VELVET?angle:b.phase,tints,b.colour);
    }
    const charges=[];
    for(const b of bodies){
      if(b.mat===JELLY)continue;
      const m=b.mat,s=specs[m];
      let r=b.r,aspect=b.aspect,depth=s.depth;
      b.colour=tintNow(b.tint);
      if(m===FERRO){
        const length=r*(1.65+1.1*b.field+.52*sin(b.phase+clock*2.4));
        const vx=cos(b.angle),vy=sin(b.angle);
        const width=r*.86,half=length*.63;
        dab(b,b.x+vx*length*.43,b.y+vy*length*.43,sqrt(width*half),depth*1.42,b.angle,sqrt(half/width),'peak');
        r*=1.12;
      }
      if(m===CHROME){
        const speed=hypot(b.vx,b.vy);
        const stretch=1+min(.75,speed*.0065);
        dab(b,b.x,b.y,r*1.95,depth,atan2(b.vy,b.vx),stretch);
        continue;
      }
      if(m===SLIME){
        const p=b.link;
        if(p){
          const dx=p.x-b.x,dy=p.y-b.y,d=hypot(dx,dy),angle=atan2(dy,dx);
          const width=min(r,p.r)*clamp(sqrt(b.rest/max(d,.1)),.3,.95);
          const n=Math.ceil(d/max(2,width*.75));
          for(let j=1;j<n;j++)dab(b,b.x+dx*j/n,b.y+dy*j/n,width,depth*.87,angle,1.15);
        }
        aspect=1+min(.4,hypot(b.vx,b.vy)*.013);
        r*=1.48;
      }
      if(m===GLITTER){
        const tint=b.colour,face=.38+.62*abs(cos(b.angle+b.phase));
        const strip=b.phase<TAU*.32;
        const width=strip?max(.56,r*.22):max(.75,r*face);
        const length=strip?r*1.52:r;
        b.colour=foil(b,clock,0,tint,strip);
        dab(b,b.x,b.y,sqrt(length*width),depth,b.angle,sqrt(length/width),strip?'strip':'hex');
        // Fine cuts ride the same current without consuming extra physics bodies.
        for(let j=1;j<=3;j++){
          const a=b.phase+j*2.4+b.angle*.32,d=r*(1.4+j*.68);
          const sliver=j===1;
          b.colour=foil(b,clock,j*2.1,tint,sliver);
          dab(b,b.x+d*cos(a),b.y+d*sin(a),max(.72,r*(sliver?.44:.31)),
              depth*.82,b.angle+j*1.7,sliver?2.2:1,sliver?'strip':'hex');
        }
        continue;
      }
      if(m===CONFETTI)aspect=1.35+.8*abs(cos(b.angle+b.phase));
      if(m===ICE)aspect=.55+.27*(1+sin(b.phase));
      if(m===PEARL)aspect=1;
      if(m===MOSS){
        const length=hypot(b.ax-b.x,b.ay-b.y),angle=atan2(b.y-b.ay,b.x-b.ax);
        for(let i=0;i<length;i+=2){
          const u=i/length;
          dab(b,b.ax+cos(angle)*i,b.ay+sin(angle)*i,r*(.50-.24*u),depth*.68,angle,1.3);
        }
        r*=.35+.85*(1-exp(-b.age*2.4));aspect=1.55;depth*=.9+.18*sin(b.phase);
      }
      if(m===LAVA){aspect=.86+.16*sin(b.phase+b.age*.7);depth*=.78+.34*b.warmth;}
      if(m===WAX){
        const trail=min(32,max(0,b.y-b.ay));
        for(let j=3;j<trail;j+=3)dab(b,b.x+(b.ax-b.x)*j/trail,b.y-j,r*.56,depth*.68,Math.PI/2,1.6);
        aspect=.95-.27*b.warmth;
      }
      if(m===DUST){
        const speed=hypot(b.vx,b.vy);
        if(speed>3)dab(b,b.x-b.vx*.078,b.y-b.vy*.078,r*.78,depth*.85,atan2(b.vy,b.vx),min(7,1+speed*.07),'dome');
        const flash=.5+.5*cos(clock*3+b.phase);
        r*=.9+.7*flash;
        if(flash>.86)dab(b,b.x,b.y,r*1.4,depth,b.angle+Math.PI/2,2.5,'facet');
      }
      if(m===PLASMA){
        let nearest=b.arc?.target,dist=b.arc?.distance??42;
        for(const a of charges){
          const d=hypot(a.x-b.x,a.y-b.y);
          if(!b.arc&&d<dist){dist=d;nearest=a;}
        }
        if(nearest){
          const dx=nearest.x-b.x,dy=nearest.y-b.y,n=Math.ceil(dist/1.25);
          const pulse=sin(clock*9+b.phase);
          for(let j=1;j<n;j++){
            const u=j/n,k=sin(Math.PI*u)*(sin(u*18+clock*6+b.phase)+.55*sin(u*37-clock*9))*2.1;
            dab(b,b.x+u*dx-dy*k/max(1,dist),b.y+u*dy+dx*k/max(1,dist),max(.8,r*.48),3.3+pulse);
          }
        }
        charges.push(b);
      }
      if(m===VELVET){
        dab(b,b.x,b.y,r*2.6,1.1,b.angle,1.48,'haze');
        const length=r*(9+2*sin(b.phase)),bend=.54*sin(b.phase+clock*2.4+b.x*.08);
        for(let j=0;j<7;j++){
          const u=j/6,a=b.angle+bend*u;
          dab(b,b.x+cos(a)*length*u,b.y+sin(a)*length*u,r*(1.35-.7*u),depth*(.7+.3*u),a,1.85);
        }
        continue;
      }
      if(m===FOAM){r*=.58+.47*(1-exp(-b.age*3))+.23*(1-b.warmth);depth*=min(1,b.warmth*2.5);}
      dab(b,b.x,b.y,r,depth,b.angle,aspect);
    }
    return !!bodies.length||hasInk;
  }
  return {bodies,emit,stir,advance,paint,release(){tip=null;},clear(){bodies.length=0;grid.clear();tip=null;clock=0;ink.clear();current.clear();}};
}
