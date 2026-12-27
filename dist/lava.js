// A compact density kernel joins moving parcels into one surface. Transport
// heat and pigment with the same weights so the surface survives a split.
import {tintNow} from './material-colour.js';
import {touchLight} from './illumination.js';
const {abs,cos,sin,exp,floor,ceil,hypot,min,max}=Math;
const S=240, clamp=x=>max(0,min(1,x));
export const LAVA=6;

export function lavaForce(b,dt,time,lamp){
  // Free play cools to a viscous crust. The lamp reheats its floor, cools
  // its ceiling and lets a detached parcel retain enough heat to overshoot.
  const heater=clamp((b.y-83)/110);
  const target=lamp?heater:.12+.15*heater;
  const exchange=lamp ? .35+1.12*abs(b.y-120)/120 : .21;
  b.warmth+=(target-b.warmth)*(1-exp(-dt*exchange));
  const hot=b.warmth, wobble=sin(time*.84+.04*b.y+b.phase);
  const drag=lamp?1.14:2.12+6.4*(1-hot)**3;
  const lift=lamp?(.52-hot)*242+16*cos(b.phase):13+33*hot;
  const sway=lamp?24*wobble+32*sin(b.x*.088+time*.65):14*hot*sin(time*.58+.042*b.y);
  const decay=exp(-drag*dt);
  b.vx=(b.vx+sway*dt)*decay;
  b.vy=(b.vy+lift*dt)*decay;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  // Retain local travel while relaxing accumulated shear at a join.
  b.travelX+=(b.vx-b.travelX*.44)*dt;
  b.travelY+=(b.vy-b.travelY*.44)*dt;
}

export function joinLava(a,b,dx,dy,d,dt,lamp){
  const width=a.r+b.r,q=d/width;
  if(q>1.66||!d)return;
  const share=b.r*b.r/(a.r*a.r+b.r*b.r);
  const weight=1-q/1.66;
  const shear=hypot(a.vx-b.vx,a.vy-b.vy);
  const heat=(a.warmth+b.warmth)*.5;
  const tension=lamp?62:165;
  const cohesion=weight*(q-.81)*(q<.81?1080:tension)/(1+shear*.015);
  const viscosity=weight*(lamp?4:7+10*(1-heat))/(1+shear*.022);
  const jx=dt*(dx/d*cohesion+(b.vx-a.vx)*viscosity);
  const jy=dt*(dy/d*cohesion+(b.vy-a.vy)*viscosity);
  a.vx+=jx*share;a.vy+=jy*share;
  b.vx-=jx*(1-share);b.vy-=jy*(1-share);
  const transfer=dt*1.48*weight*(b.warmth-a.warmth);
  a.warmth+=transfer*share;b.warmth-=transfer*(1-share);
  if(q<.61){
    const separate=(.61-q)*width*.46/d;
    a.x-=dx*separate*share;a.y-=dy*separate*share;
    b.x+=dx*separate*(1-share);b.y+=dy*separate*(1-share);
  }
}

// The lit surface follows parcel travel, including the internal texture.
// A periodic table keeps the nested folds phase-coherent as a blob splits.
const waves=Float32Array.from({length:4096},(_,i)=>sin(i*Math.PI/2048));
const ripple=a=>waves[roundPhase(a)&4095];
const roundPhase=a=>Math.round(a*651.8986469);

export function makeLavaSurface(){
  const field=()=>new Float32Array(S*S);
  const density=field(),heat=field(),shiftX=field(),shiftY=field();
  const dyed=field(),red=field(),green=field(),blue=field();
  function add(b,lamp,lit){
    const tint=tintNow(b.tint);
    const speed=hypot(b.vx,b.vy);
    const stretch=1+min(.54,speed*.006);
    const r=b.r*(lamp?2.38:2.86),reach=r*stretch;
    const nx=speed?b.vx/speed:1,ny=speed?b.vy/speed:0;
    const left=max(1,floor(b.x-reach)),right=min(238,ceil(b.x+reach));
    const top=max(1,floor(b.y-reach)),bottom=min(238,ceil(b.y+reach));
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const dx=x-b.x,dy=y-b.y;
      const u=(nx*dx+ny*dy)/(r*stretch),v=(nx*dy-ny*dx)*stretch/r;
      const falloff=1-u*u-v*v;
      if(falloff<=0)continue;
      const w=lit?falloff*falloff*falloff:falloff**3,i=y*S+x;
      density[i]+=w;
      heat[i]+=b.warmth*w;
      shiftX[i]+=b.travelX*w;shiftY[i]+=b.travelY*w;
      if(tint){
        dyed[i]+=w;
        red[i]+=(tint>>16&255)*w;green[i]+=(tint>>8&255)*w;blue[i]+=(tint&255)*w;
      }
    }
  }
  return function render(bodies,pixels,ids,time,lamp,hand){
    const lit=hand?.illumination;
    const active=lit&&(hand.held||hand.pulse>.015||hand.engagement>.015);
    for(const buffer of [density,heat,shiftX,shiftY,dyed,red,green,blue])buffer.fill(0);
    for(const b of bodies)if(b.mat===LAVA)add(b,lamp,lit);
    for(let i=S+1;i<S*(S-1)-1;i++){
      const d=density[i];
      if(d<.012)continue;
      const touch=active?touchLight(hand,i%S,floor(i/S)):0;
      const hot=clamp(heat[i]/d+.26*touch);
      const x=i%S-shiftX[i]/d*.67,y=floor(i/S)-shiftY[i]/d*.72;
      const edge=clamp((d-.27)*12);
      const optical=max(0,d-.26);
      const depth=lit?1-1/(1+optical*(1.5+1.25*optical)):1-exp(-optical*1.5);
      const fall=clamp(d*3.3);
      const halo=(1-edge)*(lit?fall*(.16+.84*fall):fall**1.7);
      const dx=density[i-1]-density[i+1],dy=density[i-S]-density[i+S];
      const light=clamp(.48-1.7*dx-2.6*dy);
      let emission,glint,r,g,b;
      if(lit&&lamp){
        // Glassy meniscus, violet reflected edge and a moving plume
        // suspended inside the denser molten wax.
        const u=1-depth;
        const spine=ripple(x*.092+.86*ripple(y*.076+time)+time*.23);
        const flame=ripple(.175*x-.098*y+spine+.27*time);
        emission=clamp(.11+hot*.46+.32*depth+.17*spine+.085*flame+.13*touch);
        const core=emission*emission;
        const litEdge=clamp(.54-1.62*dx-2.6*dy);
        const stripe=max(0,1-abs(dx*4.8+dy*2.4+.45+spine*.19)*2.94);
        const rim=clamp(u*1.63-.44);
        glint=68*rim*litEdge+139*stripe*stripe*litEdge+19*core;
        r=125+143*emission+61*rim;
        g=3+215*core*emission+28*rim;
        b=22+143*(1-hot)*(1-hot)+97*(1-litEdge)*rim+53*core*core;
      }else if(lit){
        // Lift dark basalt plates out of a fine branching seam network.
        // The second, thinner set of fissures runs across the main folds.
        const fold=ripple(.101*x+.064*y+1.34*ripple(y*.073+time*.4)+.41*ripple(.174*x+1.57));
        const crease=ripple(.215*y+fold*1.87+.57*ripple(x*.26+y*.12+1.57)+time*.32);
        const fracture=ripple(.167*x-.088*y+.97*crease+fold);
        const thread=ripple(.267*x+.313*y+1.54*fracture+.81*fold);
        const cut=min(abs(crease),abs(fracture)*1.32);
        const seam=max(0,1-cut*3.4);
        const vein=max(0,1-abs(thread)*5.1);
        const fill=clamp((hot-.56)*1.44+.37*fold+.19*crease+depth*.26);
        const shadow=clamp(.28+.21*fracture+.15*fold+.29*hot+.11*thread);
        emission=clamp(.031+.74*fill+seam*(.99-.52*fill)+vein*vein*.32+.14*touch);
        const core=emission*emission;
        const crust=(1-fill)*shadow*light;
        const rim=max(0,1-depth*2.4);
        glint=18*crust+19*rim*light+29*seam*seam;
        r=12+243*clamp(emission*1.67-.13)+52*rim;
        g=3+201*core*emission+51*seam*seam+19*rim;
        b=17+115*core*core*core+24*crust+17*touch;
      }else if(lamp){
        // Smooth luminous wax with a meniscus and a moving internal plume.
        const spine=sin(x*.086+.75*sin(y*.067+time)+time*.21);
        emission=clamp(.19+hot*.39+depth*.34+.1*spine);
        glint=82*(1-depth)**3*light+32*light**4;
        r=104+162*emission;g=9+202*emission**3;b=38+139*(1-hot)**2;
      }else{
        // Fold an advected sheet into ropes. Cooling darkens the high plates
        // first, leaving a branching network of exposed incandescent seams.
        const fold=sin(.101*x+.064*y+1.27*sin(y*.073+time*.4)+.41*cos(.174*x));
        const crease=sin(.215*y+fold*1.87+.57*cos(x*.26+y*.12)+time*.32);
        const fracture=sin(.167*x-.088*y+.87*crease+fold);
        const seam=exp(-12*min(crease*crease,fracture*fracture*1.4));
        const molten=clamp((hot-.44)*1.36+.29*fold+.17*crease+depth*.21);
        const crust=clamp(.14+hot*.42+.18*fold+.1*fracture);
        emission=clamp(.07+molten*.74+seam*(1-.64*molten)*(.42+.36*hot)+.09*light);
        emission*=.68+.32*clamp(depth*4);
        glint=11*light*crust+7*(1-hot);
        r=20+235*clamp(emission*1.76-.24);
        g=6+234*emission**2.95;b=20+118*emission**6;
      }
      if(dyed[i]){
        const colour=dyed[i]/d;
        const radiance=.15+1.27*emission;
        r=r*(1-colour)+red[i]/d*radiance;
        g=g*(1-colour)+green[i]/d*radiance;
        b=b*(1-colour)+blue[i]/d*radiance;
        glint+=colour*85*emission**4;
      }
      const j=i*4;
      const opacity=edge+.56*halo;
      const behind=pixels[j+3]/255*(1-opacity);
      const alpha=opacity+behind;
      const glow=halo*(.5+.5*hot);
      const weight=edge+glow*.38;
      pixels[j]=((r+glint)*weight+pixels[j]*behind)/alpha;
      pixels[j+1]=((g+glint)*weight+pixels[j+1]*behind)/alpha;
      pixels[j+2]=((b+glint)*weight+pixels[j+2]*behind)/alpha;
      pixels[j+3]=alpha*255;
      if(opacity>behind)ids[i]=LAVA;
    }
  };
}
