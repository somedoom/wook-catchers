// An optical height field joins adjacent deposits into a single continuous surface.
// Pigment identity and thickness survive mode changes independently of the backdrop.
import {blendTint,tintNow} from './material-colour.js';
import {makeLavaSurface,LAVA} from './lava.js';
import {ANEMONE,KOI,koi} from './reef.js';
import {drawPolyp} from './anemones.js';
import {layerPixels} from './illumination.js';
import {makeKoiLight} from './koi-light.js';
import {makeReefLight} from './reef-light.js';
import {makePigmentLight,filmHeight,cutFoil,mossBed} from './pigment-light.js';
import {drawPlasma,makeDischarge} from './plasma.js';
import {drawMoss} from './moss.js';
import {materials} from './visuals.js';
import {FOAM,isNamed,makePieceMap} from './named-pieces.js';
const S=240,N=S*S,{min,max,sqrt,cos,sin,abs,floor,hypot,atan2,round}=Math;
// Reference depth, environment reflection and specular strength by material ID.
const optics=[
 [12,.64,1],null,null,[11,.08,1.35],[4,.28,1.4],[5,.36,.65],[9,.28,.7],[8,.83,1.1],
 [9,.18,.85],[4,.12,.32],[7,.32,.46],[8,.22,.54],[9,.48,1.3],[6,.67,1.15],
 [4,.13,.42],[5,.1,.22],[3,.25,.95],[5,.76,1.07]
];
const rgb=materials.map(m=>[1,3,5].map(k=>parseInt(m[3].slice(k,k+2),16)));
const baseTints=materials.map(m=>0x1000000|parseInt(m[3].slice(1),16));
const wet=m=>m===0||m===5||m===10||m===11;
const cap=x=>min(1,max(0,x));
// Local coordinates make each deposit a sculpted footprint. The same field drives
// edge softness, surface normals and refraction when a mode folds the pigment.
function deposit(height,ids,finish,mat,x,y,radius,depth,angle,aspect,shape,surface,tints,tint,body,pieces,lit){
 const rx=radius*aspect,ry=radius/aspect,reach=max(rx,ry)+(mat===4?1:0);
 const ca=cos(angle),sa=sin(angle);
 const fluid=mat===0||mat===10||mat===11;
 for(let py=max(0,floor(y-reach));py<=min(S-1,Math.ceil(y+reach));py++){
  for(let px=max(0,floor(x-reach));px<=min(S-1,Math.ceil(x+reach));px++){
   const ox=px-x,oy=py-y,u=(ox*ca+oy*sa)/rx,v=(oy*ca-ox*sa)/ry;
   const r2=u*u+v*v;
   let bump;
   if(shape==='peak'){
    if(abs(u)>=1)continue;
    const width=(1-u)*.53;
    bump=cap(1-abs(v)/width)*sqrt(1-u*u);
   }else if(shape==='facet')bump=1-abs(u)-abs(v);
   else if(shape==='hex'){
    const edge=max(abs(u),.5*abs(u)+.8660254*abs(v));
    bump=cap((.8660254-edge)*min(rx,ry)+.5);
   }else if(shape==='strip')bump=cap(min(rx*(1-abs(u)),ry*(1-abs(v)))+.5);
   else if(shape==='flake')bump=cap((1-max(abs(u),abs(v)))*5);
   else if(shape==='film'){
    if(r2>=1)continue;
    if(lit)bump=filmHeight(u,v,r2);
    else{
     const r=sqrt(r2);
     bump=.051*(1-r2)+.76*Math.exp(-((r-.89)**2)/.007)+.41*Math.exp(-((u+.3)**2+(v+.50)**2)/.024);
    }
   }else{
    if(r2>=1)continue;
    bump=fluid?(1-r2)**2:shape==='haze'?(1-r2)**2:sqrt(1-r2)*(1-r2*.52);
   }
   if(bump<=0)continue;
   bump*=depth;
   const index=py*S+px,old=height[index];
   if(mat===3){
    // Compact density kernels merge without a seam, retaining the
    // separate velocities and pigment of the parcels inside the pool.
    const density=depth*(1-r2)**3;
    if(density<.025)continue;
    if(old){
      height[index]=old+density;
      if(tint||tints[index])tints[index]=blendTint(tints[index]||baseTints[3],tint||baseTints[3],density/(old+density));
    }else{
      height[index]=density;tints[index]=tint;
    }
    continue;
   }
   if(fluid&&ids[index]===mat){
    // Saturating density gives adjacent lobes a shared surface and a level interior.
    height[index]=old+bump*(1-old/(depth*1.5));
   }else height[index]=max(old,bump);
   // Rings of neighbouring foam cross. The one drawn brighter owns a pixel.
   if(pieces&&bump>=old){if(body&&isNamed(mat))pieces.own(index,body);else pieces.release(index);}
   const previous=ids[index];
   const overlap=old>0&&wet(previous)&&fluid;
   if(overlap&&(previous!==mat||tint||tints[index])){
    const weight=bump/(old+bump);
    tints[index]=blendTint(tints[index]||baseTints[previous],tint||baseTints[mat],weight);
   }else if(!old||bump>old*.42)tints[index]=tint;
   if(!old||bump>old*.42){ids[index]=mat;finish[index]=surface;}
  }
 }
}
export function makePigment(){
 const pieces=makePieceMap(),drawBodies=makeBodyLayer(pieces);
 let naming=false,lit=false;
 let reef,plasma,school,illumination;
 let lava;
 const workHeight=new Float32Array(N),workIds=new Uint8Array(N),finish=new Float32Array(N);
 const radiusMap=new Float32Array(N),angleMap=new Float32Array(N);
 for(let i=0;i<N;i++){const x=i%S-120,y=floor(i/S)-120;radiusMap[i]=hypot(x,y);angleMap[i]=atan2(y,x);}
 const tints=new Uint32Array(N);
 // A local map of the other materials supplies bent coloured reflections.
 const neighbours=new Uint32Array(N),metal=new Float32Array(N),metalTints=new Uint32Array(N);
 let hasMetal=false;
 function lay(height,ids,finish,mat,x,y,radius,depth,angle,aspect,shape,surface,tints,tint,body){
   if(lit&&mat===10)return mossBed(height,ids,x,y,radius,depth,angle,aspect,tints,tint,naming?pieces:null,baseTints);
   if(lit&&mat===4)return cutFoil(height,ids,x,y,radius,depth,angle,aspect,shape,tints,tint,naming?pieces:null);
   if(naming&&body&&mat===FOAM)pieces.ring(body,x,y,radius,angle,aspect);
   if(mat===3){
     hasMetal=true;height=metal;tints=metalTints;
   }
   deposit(height,ids,finish,mat,x,y,radius,depth,angle,aspect,shape,surface,tints,tint,body,naming?pieces:null,lit);
 }
 function environment(sim){
   neighbours.fill(0);
   for(let i=0;i<N;i++){
     if(workHeight[i]>.12&&workIds[i]!==3)neighbours[i]=tints[i]||baseTints[workIds[i]];
   }
   for(const list of [sim.honey,sim.bubbles])for(const b of list){
     const tint=tintNow(b.tint)||baseTints[b.mat];
     for(let y=max(0,floor(b.y-b.r));y<min(S,b.y+b.r);y++){
       const width=sqrt(max(0,b.r*b.r-(y-b.y)**2));
       neighbours.fill(tint,y*S+max(0,floor(b.x-width)),y*S+min(S,Math.ceil(b.x+width)));
     }
   }
 }
 function chrome(i,x,y,h,t,bg){
   const opacity=cap((h-.74)*2.6);
   if(!opacity)return;
   const slope=.81/sqrt(max(1,h));
   const dx=(metal[i-1]-metal[i+1])*slope;
   const dy=(metal[i-S]-metal[i+S])*slope;
   const inv=1/(1+dx*dx+dy*dy);
   const rx=2*dx*inv,ry=2*dy*inv,rz=2*inv-1;
   const horizon=ry+.19*rx+.11*sin(x*.027+t*.33)+.1*rz;
   const sky=cap(.5-horizon*18);
   const light=cap(1-abs(horizon+.28)*4.6);
   const rim=cap(1-abs(horizon-.69)*8.5);
   const strip=cap(1-abs(rx+.48*ry+.35)*13)*cap(.7+rz);
   const specular=max(0,(.837-.47*dx-.28*dy)*sqrt(inv))**55;
   const sx=min(239,max(0,round(x+rx*32))),sy=min(239,max(0,round(y+ry*32)));
   const ref=sy*S+sx;
   const neighbour=neighbours[ref]||neighbours[min(239,max(0,round(y+ry*17)))*S+min(239,max(0,round(x+rx*17)))];
   const warm=cap((horizon-.10)*1.3),cool=cap(1+horizon);
   const accent=neighbour||metalTints[i];
   const weight=neighbour?.62:metalTints[i]?.52:0;
   const shine=light*150+rim*122+strip*234+specular*300+cap(1.5-h)*152;
   for(let k=0;k<3;k++){
     const upper=[14,26,54][k]+[162,179,196][k]*cool;
     const lower=[5,4,10][k]+[177,155,138][k]*warm;
     const room=sky*upper+(1-sky)*lower;
     const hue=accent>>(16-k*8)&255;
     const reflection=room*.80+bg[ref*4+k]*.20;
     out[4*i+k]=reflection*(1-weight)+hue*weight*(.42+.8*room/255)+shine;
   }
   out[i*4+3]=255*opacity;
 }

 const c=document.createElement('canvas');c.width=c.height=S;
 const ctx=c.getContext('2d'),image=ctx.createImageData(S,S),out=image.data;
 function shade(base,t,physics,fold,mode,recordCoverage=true,hand){
  lit=!!hand?.illumination;lay.illumination=lit;c[layerPixels]=null;
  workHeight.fill(0);out.fill(0);tints.fill(0);
  naming=recordCoverage;pieces.clear();
  if(hasMetal){metal.fill(0);metalTints.fill(0);hasMetal=false;}
  if(!physics.paint(workHeight,workIds,finish,lay,tints)){
   ctx.clearRect(0,0,S,S);if(lit)c[layerPixels]=image;
   return c;
  }
  const bg=base.data;
  if(hasMetal)environment(physics);
  if(lit){
    illumination??=makePigmentLight(workHeight,tints,out,workIds);
    illumination.begin(t,hand);
    // A nonempty height field without particle bodies is entirely ink.
    // Its lighting still changes on every tick, including between dye steps.
    if(!physics.bodies.length){
      for(let y=1;y<S-1;y++)for(let x=1;x<S-1;x++){
        const i=y*S+x,h=workHeight[i];
        if(h>=.016)illumination.surface(i,x,y,h,5);
      }
      ctx.putImageData(image,0,0);
      c[layerPixels]=image;
      return c;
    }
  }
  for(let y=1;y<S-1;y++)for(let x=1;x<S-1;x++){
   const i=y*S+x,h=workHeight[i];
   if(hasMetal&&metal[i]>.74&&metal[i]>.5*h){workIds[i]=3;chrome(i,x,y,metal[i],t,bg);continue;}
   if(h<.016)continue;
   const mat=workIds[i],color=rgb[mat],opts=optics[mat];
   if(lit&&(mat===4||mat===5||mat===10||mat===FOAM)){
    illumination.surface(i,x,y,h,mat);continue;
   }
   if(mat===4){
    // The whole foil face reflects one colour. Only coverage fades at its edge.
    const foil=tints[i];
    out[i*4]=foil>>16&255;out[i*4+1]=foil>>8&255;out[i*4+2]=foil&255;
    out[i*4+3]=255*cap(h/3.2);continue;
   }
   if(mat===5){
    // Thin suspended wisps scatter lavender light. Dense cores absorb it.
    const transmission=Math.exp(-h*.59),opacity=1-Math.exp(-h*1.48);
    out[i*4]=51+185*transmission+bg[i*4]*.075;
    out[i*4+1]=24+164*transmission+bg[i*4+1]*.065;
    out[i*4+2]=161+90*transmission+bg[i*4+2]*.075;
    if(tints[i]){
     for(let k=0;k<3;k++){
      const channel=tints[i]>>(16-k*8)&255;
      out[i*4+k]=channel*(.50+.50*transmission)+transmission*20+bg[i*4+k]*.045;
     }
    }
    out[i*4+3]=255*opacity;continue;
   }
   const dx=(workHeight[i-1]-workHeight[i+1])*.66,dy=(workHeight[i-S]-workHeight[i+S])*.66;
   const n=1/sqrt(1+dx*dx+dy*dy),nx=dx*n,ny=dy*n;
   const angle=angleMap[i],radius=radiusMap[i];
   const folded=abs(cos(angle*fold*.5+.33*sin(radius*.06-t*.22)));
   const inner=.5+.5*cos(radius*.10-folded*1.1+h*.38+t*.25);
   const caustic=inner**7,light=cap(-nx*.51-ny*.65+n*.57);
   const shine=(max(0,-nx*.37-ny*.49+n*.79)**27+max(0,nx*.64+ny*.35+n*.66)**41*.58)*opts[2];
   const bx=min(239,max(0,Math.round(x-nx*13+h*.16*cos(angle*2)))),by=min(239,max(0,Math.round(y-ny*13+h*.14*sin(angle*2))));
   let ref=(by*S+bx)*4;
   const ix=min(239,max(0,Math.round(120+cos(folded*.85+t*.04)*radius*.73+nx*15))),iy=min(239,max(0,Math.round(120+sin(folded*2.8)*radius*.73+ny*19)));
   const second=(iy*S+ix)*4,fill=cap(h/opts[0]),fresnel=(1-n)**2;
   let pocket=0;
   if(mat===0){
    const row=floor(y/14),col=floor((x+row*5)/17),offset=sin(row*31+col*17);
    const cell=hypot((x+row*5)%17-8-offset*3,y%14-7-2*cos(col*8+row));
    pocket=max(0,1-abs(cell-(1.2+.9*abs(offset)))*1.75)*.60;
   }
   for(let k=0;k<3;k++){
    const refracted=bg[ref+k]*(.6+.4*inner)+bg[second+k]*(.4-.4*inner);
    let pigment=color[k]*(.21+.70*light+.22*caustic);
    let glass=opts[1]*(.66-.28*fill),highlight=shine*196+caustic*(17+13*fresnel);
    if(mat===0){pigment=[47,144,63][k]*(.18+.92*light)+[55,63,-11][k]*caustic;glass=.37+.19*(1-fill);highlight=shine*140+caustic*15+pocket*45;}
    if(mat===17){pigment=[78,218,208][k]*(.56+.44*light);glass=.38+.13*n;highlight+=17+(1-n)*92;}
    if(mat===8){
     const ribbon=max(0,1-abs(nx*.72+ny*.48+.21)*5);
     pigment=[11,12,32][k]+[59,84,196][k]*ribbon+[71,39,99][k]*fresnel;
     glass=.13;highlight=shine*214+ribbon**5*110+fresnel*28;
    }
    if(mat===16){pigment=(131+98*cos(k*2.1+finish[i]))*(.77+.23*light);highlight=8*light;glass=.06;}
    if(mat===7){pigment=[92,166,207][k]*(.55+.50*light)+[45,44,38][k]*fresnel;highlight+=50*caustic;}
    if(mat===9){const star=max(0,cos(t*2.8+finish[i]))**12;pigment=[245,196,147][k]+[5,29,90][k]*cos(finish[i]);highlight=star*105+shine*42;glass=.16;}
    if(mat===10){
      pigment=[10,158,113][k]*(.19+.73*light+.12*caustic);
      glass=.16;highlight=shine*184+caustic*13+fresnel*24;
    }
    if(mat===11){pigment=color[k]*(.48+.34*light)+[25,9,14][k]*fresnel;highlight*=.51;}
    if(mat===12){pigment=([210,197,203][k]+19*cos(k*2+nx*2.6+ny*1.7+h*.18))*(.54+.53*light);glass=.22;highlight=shine*115+23*fresnel;}
    if(mat===14){pigment*=.91+.41*abs(sin(i*3.41));highlight*=.1;}
    if(mat===15){const sheen=.5+.5*cos(finish[i]+.65);pigment=[85,65,143][k]*(.55+.65*sheen)+[44,40,56][k]*sheen*fill;glass=.05;highlight=shine*23+light*7;}
    if(tints[i])pigment=(tints[i]>>(16-k*8)&255)*(.27+.77*light+.18*caustic);
    out[i*4+k]=pigment*(1-glass)+refracted*glass+highlight;
   }
   out[i*4+3]=255*(mat===17?cap(h*.48):cap(h*1.65));
  }
  if(physics.bodies.some(b=>b.mat===LAVA)){
    lava??=makeLavaSurface();
    lava(physics.bodies,out,workIds,t,mode===6,hand);
  }
  if(lit){
    if(physics.bodies.some(b=>b.mat===4))illumination.glints(physics.bodies);
    reef??=makeReefLight();
    if(physics.bodies.some(b=>b.mat===13))plasma??=makeDischarge();
    // Folded groups only need individual identities to cover an existing
    // named foam rim. Otherwise the projection already owns the addresses.
    const names=naming&&(pieces.used||![0,4,5,7,9,13,15,16].includes(mode))?pieces:null;
    reef(out,workIds,names,physics.bodies,hand,plasma);
    if(physics.bodies.some(b=>b.mat===KOI)){
      school??=makeKoiLight();
      school(out,workIds,names,physics.bodies,hand);
    }
  }
  ctx.putImageData(image,0,0);
  if(lit)c[layerPixels]=image;
  else drawBodies(ctx,physics.bodies,workIds,out,recordCoverage);
  return c;
 }
 return {shade,pieces,ids:workIds,rgba:out};
}

// Render before soap optics and mode projection. Keep the same coverage
// mask for touchbacks, including where a filament passes over opaque ink.
function makeBodyLayer(pieces){
  const layer=document.createElement('canvas');
  layer.width=layer.height=S;
  const ctx=layer.getContext('2d',{willReadFrequently:true});
  return (target,bodies,ids,pixels,recordCoverage)=>{
    for(const mat of [10,13,ANEMONE,KOI]){
      const group=bodies.filter(b=>b.mat===mat);
      if(!group.length)continue;
      const place=(ctx,b)=>{
        ctx.translate(b.x,b.y);ctx.scale(b.size,b.size);
        if(mat===KOI)koi(ctx,b);
        else drawPolyp(ctx,b);
      };
      if(recordCoverage&&isNamed(mat))pieces.trace(target,group,b=>34*b.size,place);
      ctx.clearRect(0,0,S,S);
      group.forEach((b,i)=>{
        ctx.save();
        if(mat===13)drawPlasma(ctx,b,i,group);
        else if(mat===10)drawMoss(ctx,b);
        else place(ctx,b);
        ctx.restore();
      });
      target.drawImage(layer,0,0);
      // Live painting picks from the simulation. Only captured touchback
      // and the grain bed need a pixel-by-pixel material map.
      if(!recordCoverage)continue;
      const mask=ctx.getImageData(0,0,S,S).data;
      for(let i=3;i<mask.length;i+=4){
        if(mask[i]>0){
          if(mask[i]>pixels[i]*.45)ids[i>>2]=mat;
          pixels[i]+=mask[i]*(1-pixels[i]/255);
        }
      }
    }
  };
}
