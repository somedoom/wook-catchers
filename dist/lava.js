// A compact density kernel joins moving parcels into one surface. Transport
// heat and pigment with the same weights so the surface survives a split.
import {tintNow} from './material-colour.js';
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

export function makeLavaSurface(){
  const field=()=>new Float32Array(S*S);
  const density=field(),heat=field(),shiftX=field(),shiftY=field();
  const dyed=field(),red=field(),green=field(),blue=field();
  function add(b,lamp){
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
      const w=falloff**3,i=y*S+x;
      density[i]+=w;
      heat[i]+=b.warmth*w;
      shiftX[i]+=b.travelX*w;shiftY[i]+=b.travelY*w;
      if(tint){
        dyed[i]+=w;
        red[i]+=(tint>>16&255)*w;green[i]+=(tint>>8&255)*w;blue[i]+=(tint&255)*w;
      }
    }
  }
  return function render(bodies,pixels,ids,time,lamp){
    for(const buffer of [density,heat,shiftX,shiftY,dyed,red,green,blue])buffer.fill(0);
    for(const b of bodies)if(b.mat===LAVA)add(b,lamp);
    for(let i=S+1;i<S*(S-1)-1;i++){
      const d=density[i];
      if(d<.012)continue;
      const hot=clamp(heat[i]/d);
      const x=i%S-shiftX[i]/d*.67,y=floor(i/S)-shiftY[i]/d*.72;
      const edge=clamp((d-.27)*12);
      const depth=1-exp(-max(0,d-.26)*1.5);
      const halo=(1-edge)*clamp(d*3.3)**1.7;
      const dx=density[i-1]-density[i+1],dy=density[i-S]-density[i+S];
      const light=clamp(.48-1.7*dx-2.6*dy);
      let emission,glint,r,g,b;
      if(lamp){
        // Smooth luminous wax with a meniscus and a moving internal plume.
        const spine=sin(x*.086+.75*sin(y*.067+time)+time*.21);
        emission=clamp(.19+hot*.39+depth*.34+.1*spine);
        glint=62*(1-depth)**3*light+32*light**4;
        r=150+123*emission;g=12+175*emission**3;b=27+145*(1-hot)**2;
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
        r=22+234*clamp(emission*2.07-.29);
        g=6+234*emission**2.95;b=12+92*emission**6;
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
