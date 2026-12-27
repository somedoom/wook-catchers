// Bodies use the same pixel scale as the liquid solver. Each brush releases a
// different population. The collision grid includes both solids and soft matter.
import {blendTint,tintNow} from './material-colour.js';
import {mixContact} from './contact.js';
import {makeCurrent} from './current.js';
import {JELLY,hatch,swim,trail} from './moon-jelly.js';
import {KOI,ANEMONE,seedReef,swimKoi,school} from './reef.js';
import {koiVarieties} from './koi-coats.js';
import {makeVarietyDeck} from './varieties.js';
import {forms,bendPolyp,disturbPolyp} from './anemones.js';
import {LAVA,lavaForce,joinLava} from './lava.js';
import {makeInk} from './ink.js';
const {sin, cos, min, max, hypot, abs, atan2, exp, sqrt} = Math, TAU = 2 * Math.PI;
const SLIME=0, CHROME=3, GLITTER=4, INK=5, ICE=7, FERRO=8, DUST=9,
  MOSS=10, WAX=11, PEARL=12, PLASMA=13, POLLEN=14, VELVET=15, CONFETTI=16, FOAM=17;
const clamp = (v, a, b) => max(a, min(b, v));
const specs = [];
// Inverse response times to a moving medium, in material shelf order.
// Honey, bubble films and ink have dedicated integrators.
const coupling=[3.4,0,0,2.6,7.6,0,4.5,1.3,5,6,3.8,2.4,1.65,9,11,0,6.8,5.6,3.65,4.3,5.1];
function species(id, count, radius, scatter, gravity, drag, bounce, shape, depth) {
  specs[id] = {count, radius, scatter, gravity, drag, bounce, shape, depth};
}
species(SLIME,1,10,2,41,1.8,.04,'dome',10);
species(CHROME,2,6.3,5,35,1.35,.18,'dome',8);
species(GLITTER,6,2.5,10,18,1.2,.12,'flake',4);
species(LAVA,2,6.7,5,0,0,0,'molten',0);
species(ICE,2,9,8,45,.48,.52,'facet',8);
species(FERRO,3,5.3,10,3,3.3,.08,'dome',8);
species(DUST,5,2.2,19,0,.7,.05,'facet',4);
species(MOSS,5,3.6,7,0,4.2,.02,'haze',5);
species(WAX,2,6.6,5,62,1.5,.02,'dome',7);
species(PEARL,1,7,3,76,.38,.70,'dome',10);
species(PLASMA,1,4,0,0,3.1,.08,'charge',0);
species(POLLEN,6,2.2,16,-19,1.4,.1,'dome',3);
species(VELVET,8,1.2,7,0,0,0,'haze',4);
species(CONFETTI,3,4.2,12,58,1.05,.3,'flake',3);
species(FOAM,3,6.4,8,-17,2.1,.1,'film',5);
species(JELLY,1,18,0,0,1.12,.12,'bell',0);
species(KOI,1,10,0,0,0,.1,'fish',0);
species(ANEMONE,1,8,0,0,0,.1,'polyp',0);
const soft = m => m===SLIME||m===WAX||m===FOAM;
const solid = m => m===ICE||m===PEARL;

// A cool base shows between flashes. A moving reflection
// crosses neighbouring flakes together, with individual tilt and groove angle.
const spectrum=[0x00ecfa,0x007bff,0x363aff,0x962aff,0xff19ad,
  0xff0510,0xff1c03,0xff4300,0xff7804,0xffb41c,0xfaff25,0x63ff03,0x00ff58,0x00ffb7,0x00eaff];
function sixth(v){const cube=v*v*v;return cube*cube;}
function foil(b,light,offset,tint,strip,lit){
  const delta=b.angle+b.phase+offset-light;
  const facing=cos(delta),turn=sin(delta),front=max(0,facing),rear=max(0,-turn);
  const glint=lit?front*sixth(front):front**7;
  // A second reflection lights the reverse side on the way through a turn.
  const back=lit?sixth(rear):rear**6;
  const sheen=.5+.5*facing;
  let colour=tint;
  if(!colour){
    const band=(spectrum.length*(1+(b.phase*7+offset)/TAU) + 3.5*turn)%spectrum.length;
    const index=Math.floor(band);
    const rainbow=blendTint(spectrum[index],spectrum[(index+1)%spectrum.length],band-index);
    const base=blendTint(0x164cba,0x00e6dd,.5+.5*sin(b.phase*3+offset));
    // Narrow cuts catch a second, warmer reflection across the moving light.
    // Let it travel from scarlet to orange before fading back into teal.
    const warmFace=strip?max(0,cos(delta-.65)):0;
    // The illuminated strip throws a narrower flash than the broad face.
    // Keep the deep blue underside visible during the rest of the turn.
    const warm=lit?warmFace*sixth(warmFace):warmFace**4;
    colour=blendTint(base,rainbow,.08+.56*sheen+.36*glint);
    if(back>0){
      const reverse=blendTint(0x1421ff,0x20ff09,.5+.5*sin(3*delta+b.phase+offset));
      colour=blendTint(colour,reverse,.92*back);
    }
    if(warm>0){
      const fire=blendTint(0xff0326,0xff8a00,.5+.5*sin(2*delta+b.phase));
      colour=blendTint(colour,fire,warm);
    }
  }
  const gain=tint ? .55+.52*sheen+.44*glint:.68+.48*sheen+.55*glint+.53*back;
  const white=(lit?sixth(glint):glint**6)*(tint?48:34);
  const channel=shift=>Math.min(255,Math.round(((colour>>shift)&255)*gain+white));
  return 0x1000000|(channel(16)<<16)|(channel(8)<<8)|channel(0);
}

export function makeMaterialBodies() {
  const coats=makeVarietyDeck(koiVarieties),polyps=makeVarietyDeck(forms);
  const bodies=[], ink=makeInk(), grid=new Map();
  let tip=null, clock=0, mixedWake=false, pendingWake=false;
  const jets=[];
  const swimCurrent={feed(x,y,dx,dy,r,weight){
    current.feed(x,y,dx,dy,r,weight);jets.push([x,y,dx,dy,r]);
  }};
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
    if(mat===PLASMA&&!site){
      // A stationary finger energises a pole. A long sweep leaves new poles.
      const poles=bodies.filter(b=>b.alive&&b.mat===PLASMA);
      const close=poles.find(b=>hypot(x-b.x,y-b.y)<15*scale);
      if(close){
        close.power=1;close.focusX=x;close.focusY=y;tip=close;
        return;
      }
      if(poles.length>=18)poles[0].alive=false;
    }
    if(mat===MOSS&&!site){
      let planted=false;
      for(const b of bodies)if(b.mat===MOSS){
        const press=1-min(hypot(x-b.ax,y-b.ay),hypot(x-b.x,y-b.y))/(scale*22);
        if(press>0)b.press=max(press,b.press);
        if(hypot(x-b.ax,y-b.ay)<scale*6)planted=true;
      }
      if(planted)return;
    }
    if(mat===ANEMONE&&!site){
      // Tapping a planted crown makes it withdraw instead of stacking a clone.
      const crown=bodies.find(b=>b.mat===ANEMONE&&b.alive&&hypot(x-b.x,y-b.y)<b.r);
      if(crown){tip=crown;disturbPolyp(crown,x,y,dx,dy,19);return crown;}
    }
    if((mat===KOI||mat===ANEMONE)&&!site){
      if(tip?.alive&&tip.mat===mat&&hypot(tip.ax-x,tip.ay-y)<scale*17){
        if(mat===ANEMONE){disturbPolyp(tip,x,y,dx,dy,19);return tip;}
        if(tip.age<.6)return;
      }
      const group=bodies.filter(b=>b.mat===mat&&b.alive);
      if(group.length>=24)group[0].alive=false;
    }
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
      if(mat===LAVA){
        b.travelX=b.travelY=0;
        if(i){b.r*=.63;b.vx+=cos(phi)*23;b.vy+=sin(phi)*23;}
      }
      if(mat===KOI||mat===ANEMONE){
        seedReef(b,rand,scale,dx,dy,coats,polyps);
        tip=b;
      }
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
      if(mat===DUST){b.ax=x;b.ay=y;}
      if(mat===PLASMA){
        b.density=0;
        b.size=scale*(site ? .42 : 1);
        b.power=site?0:1;b.focusX=x;b.focusY=y;
        if(tip?.mat===PLASMA&&tip.alive)b.previous=tip;
        tip=b;
      }
      if(mat===MOSS){
        b.size=scale*(site ? .63 : 1);
        b.reach=(12+rand()*17)*b.size;
        b.lean=(rand()-.5)*25*b.size;
        b.press=b.squash=b.rate=b.charge=0;
        b.capsule=rand()<.16;
      }
      if(bodies.length>=440)retire();
      bodies.push(b);
      if(mat===ANEMONE)return b;
    }
  }

  function stir(x,y,dx,dy,size) {
    ink.stir(x,y,dx,dy,size);
    pendingWake=true;
    current.feed(x,y,clamp(dx*18,-160,160),clamp(dy*18,-160,160),18*size,5);
    for(const b of bodies){
      const w=max(0,1-hypot(b.x-x,b.y-y)/(b.r+25*size));
      if(b.mat===JELLY){
        for(const {nodes} of b.arms)for(const n of nodes){
          const pull=max(0,1-hypot(n.x-x,n.y-y)/(22*size))*.17;
          n.px-=clamp(dx,-12,12)*pull;n.py-=clamp(dy,-12,12)*pull;
        }
      }
      if(b.mat===ANEMONE&&hypot(b.x-x,b.y-y)<38*b.size+15*size){
        disturbPolyp(b,x,y,dx,dy,12*size/b.size);
      }
      if(b.mat===PLASMA&&!b.site){
        const pull=1-hypot(x-b.x,y-b.y)/(90*b.size);
        if(pull>0){b.focusX=x;b.focusY=y;b.power=max(b.power,sqrt(pull));}
      }
      if(b.mat===MOSS)b.press=max(b.press,w);
      if(!w)continue;
      if(b.mat===VELVET){
        const heading=atan2(dy,dx), turn=atan2(sin(heading-b.rest),cos(heading-b.rest));
        b.rest+=turn*min(.88,w*hypot(dx,dy)*.32);
      }else{
        b.vx=clamp(b.vx+dx*w*2.7,-120,120);b.vy=clamp(b.vy+dy*w*2.7,-120,120);
        b.spin=clamp(b.spin+w*(dx-dy)*.13,-7,7);
        if(b.mat===LAVA)b.warmth=min(1,b.warmth+w*hypot(dx,dy)*.022);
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

  function forces(b,dt,flow,wake) {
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
      case KOI:
        swimKoi(b,dt);
        break;
      case ANEMONE:
        bendPolyp(b,dt,flow,wake);
        // The foot is tethered while the crown follows the moving medium.
        if(!b.site){
          fx+=(b.ax-b.x)*45;
          fy+=(b.ay-b.y)*45;
        }
        drag=5;
        break;
      case JELLY:swim(b,dt,clock,ink,swimCurrent);break;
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
      case LAVA:
        lavaForce(b,dt,clock,flow?.mode===6);
        return;
      case ICE: b.angle+=b.spin*dt;b.spin*=exp(-.65*dt);break;
      case DUST: {
        const dx=b.ax-b.x,dy=b.ay-b.y;
        const d=max(1,hypot(dx,dy)),w=1.6+1.3*sin(a);
        const band=12+14*(1+sin(a*3));
        fx+=dx*(d-band)*6/d-dy*w;fy+=dy*(d-band)*6/d+dx*w;break;
      }
      case PLASMA:
        b.power*=exp(-dt*2.7);
        fx+=(b.ax-b.x)*6+34*sin(clock*2.2+a);
        fy+=(b.ay-b.y)*6+27*cos(clock*1.6+a);
        break;
      case MOSS: {
        // Anchored stalk and a faster compression spring for the leaf crown.
        b.press*=exp(-dt*4);
        b.rate+=(115*(b.press-b.squash)-10*b.rate)*dt;
        b.squash+=b.rate*dt;b.charge*=exp(-dt*3);
        const growth=(1-exp(-b.age*2.45))*(1-.72*b.squash);
        const sway=sin(clock*1.8+a)+.8*sin(clock*1.4+b.ax*.056);
        fx+=(b.ax+(b.lean+2.7*b.size*sway)*growth-b.x)*43;
        fy+=(b.ay-growth*b.reach-b.y)*43;
        break;
      }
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

  function interact(a,b,dx,dy,d,dt,lamp) {
    const reach=a.r+b.r,same=a.mat===b.mat;
    const elastic=solid(a.mat)||solid(b.mat);
    if(!same&&(a.mat===ANEMONE||b.mat===ANEMONE)){
      const polyp=a.mat===ANEMONE?a:b,visitor=a===polyp?b:a;
      if((visitor.mat===KOI||visitor.mat===LAVA)&&d<reach+12*polyp.size){
        disturbPolyp(polyp,visitor.x,visitor.y,visitor.vx*dt,visitor.vy*dt,visitor.r/polyp.size+4);
      }
    }
    if(!same&&!(solid(a.mat)&&solid(b.mat)))return mixContact(a,b,dx,dy,d,dt);
    if(a.mat===VELVET||b.mat===VELVET)return;
    const nx=d?dx/d:1,ny=d?dy/d:0;
    if(same&&a.mat===LAVA)return joinLava(a,b,dx,dy,d,dt,lamp);
    if(same&&a.mat===KOI)school(a,b,dx,dy,d);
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
    mixedWake=Boolean(mixed);pendingWake=false;
    if(mixed){
      ink.share(current);
      current.step([bodies,honey,bubbles],dt);
    }else current.clear();
    jets.length=0;
    ink.advance(dt,flow,mixed?current:null);clock+=dt;
    grid.clear();
    for(const b of bodies){
      if(b.mat===PLASMA){
        b.arc=null;
        if(!b.previous?.alive)b.previous=null;
      }
      if(flow){
        if(b.mat===VELVET){
          const current=flow.sample(b.x,b.y),speed=hypot(current.x,current.y);
          if(speed>1)b.rest+=atan2(sin(atan2(current.y,current.x)-b.rest),cos(atan2(current.y,current.x)-b.rest))*min(.12,speed*dt*.08);
        }else if(b.mat!==WAX||b.warmth>.02){
          const transfer=coupling[b.mat];
          flow.push(b,dt,transfer);
        }
      }
      b.age+=dt;forces(b,dt,flow,mixed?current:null);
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
          // Two pieces of foil only exchange impulses at contact. Other
          // pairs retain their wider reach for attraction and wakes.
          const dx=b.x-a.x,dy=b.y-a.y;
          const reach=b.mat===GLITTER&&a.mat===GLITTER?a.r+b.r:max(48,1.48*(a.r+b.r));
          if(abs(dx)<reach&&abs(dy)<reach)interact(a,b,dx,dy,hypot(dx,dy),dt,flow?.mode===6);
        }
      }
      if(liquid||!b.alive)return;
      const key=cellY*32+cellX;
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(b);
    }
    const poles=bodies.filter(b=>b.mat===PLASMA);
    for(const pole of poles){
      let density=0;
      for(const other of poles)if(other!==pole){
        density+=max(0,1-hypot(other.x-pole.x,other.y-pole.y)/(112*pole.size));
      }
      pole.density+=(density-pole.density)*(1-exp(-dt*6));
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
    // Keep this lattice in sync with the WOOK v29 Moon Jelly solver.
    // Stabilize the next contact without storing additional poses.
    for(const b of bodies)if(b.mat===JELLY){
      b.x=jellyPosition(b.x);b.y=jellyPosition(b.y);
      b.vx=jellyPosition(b.vx);b.vy=jellyPosition(b.vy);
      b.angle=jellyPosition(b.angle);b.turn=jellyPosition(b.turn);b.spin=jellyPosition(b.spin);
      for(const arm of b.arms)for(const node of arm.nodes){
        node.x=jellyPosition(node.x);node.y=jellyPosition(node.y);
        node.px=jellyPosition(node.px);node.py=jellyPosition(node.py);
      }
    }
  }
  function jellyPosition(value){return Math.round(value*4096)/4096;}
  function floorCell(v){return Math.floor(v/32);}
  // Expose only the dye mass and colour needed for a saved return, never
  // the mutable pressure solver or brush history.
  function renderCheckpoint(){
    if(!ink.wet)return {clock};
    const mass=new Float32Array(240*240),tint=new Uint32Array(mass.length);
    ink.paint(mass,new Uint8Array(mass.length),tint);
    return {clock,mass,tint};
  }
  function paint(height,ids,finish,deposit,tints,frame) {
    return paintBodies(height,ids,finish,deposit,tints,frame?.bodies??bodies,frame?.clock??clock,
      frame?frame.ink(height,ids,tints):ink.paint(height,ids,tints));
  }
  function paintBodies(height,ids,finish,deposit,tints,bodies,clock,hasInk){
    function dab(b,x,y,r,depth,angle=b.angle,aspect=1,shape=specs[b.mat].shape){
      deposit(height,ids,finish,b.mat,x,y,r,depth,angle,aspect,shape,b.mat===VELVET?angle:b.phase,tints,b.colour,b);
    }

    for(const b of bodies){
      if(b.mat===JELLY||b.mat===KOI||b.mat===ANEMONE||b.mat===LAVA||b.mat===PLASMA)continue;
      const m=b.mat,s=specs[m];
      let r=b.r,aspect=b.aspect,depth=s.depth;
      b.colour=tintNow(b.tint);
      if(m===MOSS){
        const swell=.68+.35*(1-exp(-b.age*2));
        dab(b,b.ax,b.ay,r*3.36*swell,depth,b.squash*.2,1.13+.43*b.squash);
        continue;
      }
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
        const lit=deposit.illumination;
        const strip=b.phase<TAU*.32;
        if(lit)r*=strip?.795:.85;
        const width=strip?max(.56,r*(lit?.26:.22)):max(.75,r*face);
        const length=strip?r*(lit?1.34:1.52):r;
        const sweep=clock*1.65+b.x*.026+b.y*.014;
        const light=.95*sin(sweep)+.32*sin(3*sweep);
        b.colour=foil(b,light,0,tint,strip,lit);
        dab(b,b.x,b.y,sqrt(length*width),depth,b.angle,sqrt(length/width),strip?'strip':'hex');
        // Fine cuts ride the same current without consuming extra physics bodies.
        // A return joins angles modulo one revolution. The near and far
        // cuts must meet again after any whole number of turns.
        const flutter=lit?.12*sin(clock*1.65+b.phase):0;
        const turn=lit?.385*sin(b.angle+b.phase)+flutter:.32*b.angle;
        const scatter=lit?.78*cos(b.angle+b.phase)-flutter:turn;
        for(let j=1;j<=(lit?7:4);j++){
          const a=b.phase+j*2.4+(j<4?turn:scatter),d=b.r*(1.4+j*.68);
          const sliver=j===1||j===4||j===6;
          b.colour=foil(b,light,j*2.1,tint,sliver,lit);
          const size=lit?(j>4?max(.57,b.r*(sliver?.31:.245)):max(.77,r*(sliver?.50:.37)))
                        :max(.72,r*(sliver?.44:.31));
          dab(b,b.x+d*cos(a),b.y+d*sin(a),size,depth*.82,b.angle+j*1.7,
              sliver?(lit?1.875:2.2):1,sliver?'strip':'hex');
        }
        continue;
      }
      if(m===CONFETTI)aspect=1.35+.8*abs(cos(b.angle+b.phase));
      if(m===ICE)aspect=.55+.27*(1+sin(b.phase));
      if(m===PEARL)aspect=1;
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
  function checkpoint() {
    if(ink.wet||pendingWake||bodies.some(b=>b.mat!==GLITTER&&b.mat!==LAVA&&b.mat!==FOAM&&b.mat!==MOSS&&b.mat!==PLASMA&&b.mat!==KOI&&b.mat!==ANEMONE&&b.mat!==JELLY))return null;
    const stroke=(deck,mat)=>({...deck.checkpoint(),tip:tip?.mat===mat&&tip.alive?bodies.indexOf(tip):-1});
    const koi=stroke(coats,KOI),anemone=stroke(polyps,ANEMONE);
    const jelly={tip:tip?.mat===JELLY&&tip.alive?bodies.indexOf(tip):-1,jets};
    if(!mixedWake)return {particles:bodies,wake:null,koi,anemone,jelly};
    const wake=new Float32Array(24*24*2);
    let i=0;
    for(let y=1;y<=24;y++)for(let x=1;x<=24;x++){
      const speed=current.sample(10*(x-.5),10*(y-.5));
      wake[i++]=speed.x;wake[i++]=speed.y;
    }
    return {particles:bodies,wake,koi,anemone,jelly};
  }
  return {bodies,emit,stir,advance,paint,checkpoint,renderCheckpoint,release(){tip=null;},clear(){
    bodies.length=0;grid.clear();tip=null;clock=0;mixedWake=pendingWake=false;
    ink.clear();current.clear();jets.length=0;coats.reset();polyps.reset();
  }};
}
