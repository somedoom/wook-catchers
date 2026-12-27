import {mirrorAxis} from './symmetry.js';

// Travel, buoyancy and sideways drift in material shelf order. The response
// travels with a captured frame even if the selected brush changes later.
const traits=[
 [ .82, 0,.13], // slime
 [ .44,-.42,.04], // honey
 [1.12,.95,.18], // soap
 [ .69,-.14,.32], // chrome
 [1.34,.13,.82], // glitter
 [1.16,-.16,.64], // ink
 [ .63,.57,.21], // lava
 [ .74,-.08,.12], // ice
 [1.04,0,.06], // ferrofluid
 [1.42,.41,.73], // stardust
 [ .71,.08,.23], // moss
 [ .35,-.33,.03], // wax
 [ .58,-.52,.1], // pearls
 [1.28,.22,.52], // plasma
 [1.38,.69,.55], // pollen
 [ .38,0,.17], // velvet
 [1.21,-.38,.94], // confetti
 [ .91,.77,.28], // foam
 [ .78,.62,.45], // Moon jellies
 [1.23,.07,.76], // Koi
 [ .53,.16,.47] // Anemones
];
export const response=id=>traits[id]??[1,0,0];
// ImageData clamps and rounds the three profile channels. Perform that
// conversion once per material, not once per painted pixel on every frame.
const channels=new Uint8ClampedArray(traits.flatMap(([a,b,c])=>[a*150,120+b*120,c*240]));
const size=240,step=6,n=size/step;
function surface(){
 const c=document.createElement('canvas');c.width=c.height=size;
 return c.getContext('2d',{willReadFrequently:true});
}
// Project a second, invisible layer through the same geometry. Each six-pixel
// neighbourhood stores three mechanical properties, independent of paint tint.
export function makeResponseRecorder(){
 const raw=surface(),projected=surface(),image=raw.createImageData(size,size);
 return function capture({ids,rgba},project,force=false){
  let first=-1,mixed=false;
  for(let i=0;i<ids.length;i++){
   if(!rgba[4*i+3])continue;
   if(first<0)first=ids[i];
   if(first!==ids[i]){mixed=true;break;}
  }
  if(!mixed&&!force)return response(first);
  const d=image.data;
  for(let i=0;i<ids.length;i++){
   const j=i*4,k=ids[i]*3;
   d[j+3]=rgba[j+3];
   if(!d[j+3])continue;
   d[j]=channels[k];d[j+1]=channels[k+1];d[j+2]=channels[k+2];
  }
  raw.putImageData(image,0,0);projected.clearRect(0,0,size,size);
  project(projected,raw.canvas);
  const pixels=projected.getImageData(0,0,size,size).data;
  const map=new Uint8Array(n*n*3);
  for(let y=0,k=0;y<size;y+=step)for(let x=0;x<size;x+=step){
   let mass=0,a=0,b=0,c=0;
   for(let row=y;row<y+step;row++)for(let j=4*(row*size+x),end=j+4*step;j<end;j+=4){
    const w=pixels[j+3];mass+=w;a+=pixels[j]*w;b+=pixels[j+1]*w;c+=pixels[j+2]*w;
   }
   map[k++]=mass?a/mass:0;map[k++]=mass?b/mass:120;map[k++]=mass?c/mass:0;
  }
  return map;
 };
}
// Integrate an elastic displacement field in loop coordinates. Always sample
// the current pristine frame so a long hold never accumulates resampling blur.
export function makeMaterialTouch(sample){
 const ctx=surface(),image=ctx.createImageData(size,size),stride=n+1;
 const field=new Float32Array(stride*stride*4);
 let point,down,origin,kick,last,active,deformed,leanX,leanY;
 function reset(){point=kick=null;active=deformed=false;leanX=leanY=0;field.fill(0);}
 reset();
 function start(p,t){kick=null;point=origin=last=p;down=t;active=true;}
 function move(p){if(point)point=p;}
 function end(t,cancel){
  if(point&&!cancel&&t-down<280&&Math.hypot(point.x-origin.x,point.y-origin.y)<7)kick={...point,t};
  point=null;
 }
 // Integrate a single spring field in the original material coordinates.
 // Each reflection reads that field with its own orientation and scale.
 const axis=new Float32Array(size),orientation=new Float32Array(size);
 let previousGrid=0;
 function draw(src,now,elapsed,profile,strength,grid=1,lava=false,sensor=null){
  // Tilt drives every node, including empty space between materials.
  // A change of direction throws the mix. A steady slope simply holds it.
  const gx=Number.isFinite(sensor?.x)?sensor.x:0,gy=Number.isFinite(sensor?.y)?sensor.y:0;
  const scale=34/Math.max(1,Math.hypot(gx,gy));
  const tiltX=gx*scale,tiltY=gy*scale;
  if(tiltX||tiltY)active=true;
  if(!active)return src;
  const throwX=17*(tiltX-leanX),throwY=17*(tiltY-leanY);
  leanX=tiltX;leanY=tiltY;
  const side=size/grid;
  if(grid!==previousGrid){
   previousGrid=grid;
   for(let i=0;i<size;i++){
    axis[i]=grid===1?i:mirrorAxis(i+.5,side)*size;
    orientation[i]=(Math.floor(i/side)%2?-1:1)/grid;
   }
  }
  const dt=Math.min(40,Math.max(0,elapsed))/1000;
  if(kick&&now-kick.t>360)kick=null;
  const p=point||kick,age=kick?Math.max(0,now-kick.t)/360:0;
  const project=value=>grid===1?value:mirrorAxis(value,side)*size;
  const px=p?project(p.x):0,py=p?project(p.y):0;
  const carry=point?Math.min(3,40/Math.max(12,elapsed)):0;
  const travelX=point?Math.max(-64,Math.min(64,px-project(last.x))):0;
  const travelY=point?Math.max(-64,Math.min(64,py-project(last.y))):0;
  // Read the mixed-material map from one central copy of the tile.
  const cell=Math.floor((grid-1)/2);
  const node=i=>grid===1?i:Math.round((cell*n+(cell%2?n-i:i))/grid);
  const push=kick?Math.sin(Math.PI*Math.sqrt(age))*21:0;
  const pull=point?Math.min(1,(now-down)/320):0;
  const towX=lava&&point?(px-origin.x)*.36+travelX*carry*.17:0;
  const towY=lava&&point?(py-origin.y)*.36+travelY*carry*.17:0;
  let peak=0;
  for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
   const i=(y*stride+x)*4;
   let a=1,b=0,c=0;
   if(profile?.length===3)[a,b,c]=profile;
   else if(profile){
    // Average the cells meeting this node. Empty neighbours contribute
    // no mass, so the edge of a bubble rises with the rest of its film.
    let mass=0,travel=0,lift=0,swirl=0;
    const column=node(x),line=node(y);
    for(let row=Math.max(0,line-1);row<=Math.min(n-1,line);row++)
     for(let col=Math.max(0,column-1);col<=Math.min(n-1,column);col++){
      const k=3*(row*n+col);
      if(!profile[k])continue;
      travel+=profile[k];lift+=profile[k+1];swirl+=profile[k+2];mass++;
     }
    if(mass){a=travel/(150*mass);b=lift/(120*mass)-1;c=swirl/(240*mass);}
   }
   let tx=0,ty=0;
   if(p&&lava){
    // One smooth, bounded pull. Never lens the already displaced image.
    // Its width exceeds the maximum displacement even on a fast reversal.
    const u=x*step-px,v=y*step-py;
    const weight=Math.exp(-(u*u+v*v)/4400);
    const spread=.12*pull+.011*push;
    const mx=towX+u*spread-v*c*pull*.12;
    const my=towY+v*spread+u*c*pull*.12-(pull*20+push*.75)*(1+b*.28);
    const gain=weight*32/Math.sqrt(1024+mx*mx+my*my);
    tx=mx*gain;ty=my*gain;
   }else if(p){
    const u=x*step-px,v=y*step-py,r=Math.sqrt(u*u+v*v+120);
    const near=Math.exp(-r*r/3700)*strength;
    const radial=push/r-pull*.36,swirl=c*(pull*.32+push*.015);
    tx=near*(a*(u*radial-v*swirl)+carry*travelX);
    ty=near*(a*(v*radial+u*swirl)+carry*travelY-b*(pull*13+push*.6));
   }
   if(tiltX||tiltY||throwX||throwY){
    const u=x*step-120,v=y*step-120;
    const room=Math.max(0,1-(u*u+v*v)/14400);
    tx+=room*tiltX;ty+=room*tiltY;
    field[i+2]+=room*throwX;field[i+3]+=room*throwY;
   }
   const speed=lava||tiltX||tiltY?13+3*a:9+8*a,decay=Math.exp(-speed*dt);
   for(let j=i;j<i+2;j++){
    const target=j===i?tx:ty,error=field[j]-target;
    const impulse=(field[j+2]+speed*error)*dt;
    field[j]=target+(error+impulse)*decay;
    field[j+2]=(field[j+2]-speed*impulse)*decay;
    peak=Math.max(peak,Math.abs(field[j]),Math.abs(field[j+2])*.04);
   }
  }
  if(point)last=point;
  if(!p&&!tiltX&&!tiltY&&peak<.02){reset();return src;}
  deformed=peak>=.01;
  if(!deformed)return src;
  const pixels=src.getImageData(0,0,size,size).data,d=image.data;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const gx=axis[x]/step,gy=axis[y]/step;
   const i=(Math.floor(gy)*stride+Math.floor(gx))*4,j=i+stride*4;
   const u=gx%1,v=gy%1;
   const l=(1-u)*(1-v),r=u*(1-v),s=(1-u)*v,t=u*v;
   const dx=l*field[i]+r*field[i+4]+s*field[j]+t*field[j+4];
   const dy=l*field[i+1]+r*field[i+5]+s*field[j+1]+t*field[j+5];
   sample(pixels,d,4*(y*size+x),x-dx*orientation[x],y-dy*orientation[y],1);
  }
  ctx.putImageData(image,0,0);return ctx;
 }
 // Hit-test against the same bilinear grid as the visible picture.
 function sourcePoint(p){
  if(!deformed)return p;
  const x=Math.min(239,Math.max(0,Math.floor(p.x))),y=Math.min(239,Math.max(0,Math.floor(p.y)));
  const a=axis[x]/step,b=axis[y]/step,u=a%1,v=b%1;
  const i=(Math.floor(b)*stride+Math.floor(a))*4,j=i+stride*4;
  const shift=k=>(1-v)*((1-u)*field[i+k]+u*field[i+4+k])+v*((1-u)*field[j+k]+u*field[j+4+k]);
  const dx=x-shift(0)*orientation[x]-120,dy=y-shift(1)*orientation[y]-120;
  const gain=119/Math.max(119,Math.hypot(dx,dy));
  return {x:120+dx*gain,y:120+dy*gain};
 }
 return {start,move,end,draw,reset,sourcePoint};
}
