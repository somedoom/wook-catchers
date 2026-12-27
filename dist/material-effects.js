import {makeOpticalProjection} from './optical-projection.js';
import {layerPixels} from './illumination.js';
import {mirrorAxis,foldDetail} from './symmetry.js';
// Remap the colour and coverage of the material together.
// All coordinates are display pixels, including the gesture origin and pull vector.
const {sin,cos,abs,hypot,atan2,floor,min,max,PI}=Math;
const SIZE=240,CENTER=120,TAU=2*PI;
function surface(){
 const c=document.createElement('canvas');c.width=c.height=SIZE;
 return c.getContext('2d',{willReadFrequently:true});
}
export function createMaterialEffects(){
 const source=surface(),output=surface(),result=output.createImageData(SIZE,SIZE);
 const packed=new Uint32Array(result.data.buffer);
 let lace=0,projection;
 const sourcePixel=new Uint16Array(SIZE*SIZE);
 apply.sourcePixel=sourcePixel;
 apply.pick=(p,hit)=>{
   if(p.x<0||p.x>=SIZE||p.y<0||p.y>=SIZE)return;
   const i=sourcePixel[floor(p.y)*SIZE+floor(p.x)];
   if(i)return hit(i%SIZE,floor(i/SIZE));
 };
 // A single mirrored wedge. Sample the painted sectors in depth order so
 // overlapping scales keep their colour and empty sectors reveal the next.
 function kaleidoscope(data,t,count,properties,phase){
  const spin=phase?.spin??.27*t,tilt=phase?.tilt??.68*t,breathe=phase?.breathe??1.3*t;
  const period=TAU/count,detail=foldDetail(count);
  // Touch properties must use the silhouette of the displayed material.
  if(!properties)lace=foldProfile(data);
  const dst=result.data;
  // Colour and the recorded touch map share the same folds. Only changing
  // the mirror count changes the sector axes and their angular profile.
  if(directions.length!==count){
   directions.length=0;
   for(let k=0;k<count;k++)directions.push([cos(k*period),sin(k*period)]);
   for(let j=0;j<quadrant.length;j++){
    const a=quadrant[j].a;
    wedges[j]=abs(a-period*Math.round(a/period));
    lobes[j]=cos(count*wedges[j]);
   }
  }
  for(let j=0;j<quadrant.length;j++){
   const {x,r,pixel}=quadrant[j],wedge=wedges[j],lobe=lobes[j];
   const turn=spin+(.09+.14*detail)*sin(r*.033-tilt);
   const bend=(.041+.062*detail)*lobe+(.026+.06*detail)*sin(r*.06-breathe+lace*lobe);
   const radius=r*(1+min(1,(CENTER-r)/26)*bend);
   let red=0,green=0,blue=0,left=1,best=0,pick=0;
   for(let side=1;side>=-1&&left>.01;side-=2){
    const ray=turn+side*wedge;
    const u=radius*cos(ray),v=radius*sin(ray);
    for(let k=0;k<count&&left>.01;k++){
     const c=directions[k][0],s=directions[k][1];
     const sx=CENTER-.5+u*c-v*s,sy=CENTER-.5+u*s+v*c;
     const ix=floor(sx),iy=floor(sy);
     if(ix<0||iy<0||ix>=SIZE-1||iy>=SIZE-1)continue;
     const at=4*(iy*SIZE+ix);
     if(!(data[at+3]|data[at+7]|data[at+SIZE*4+3]|data[at+SIZE*4+7]))continue;
     const fx=sx-ix,fy=sy-iy;
     const w0=(1-fx)*(1-fy)*data[at+3],w1=fx*(1-fy)*data[at+7];
     const w2=(1-fx)*fy*data[at+SIZE*4+3],w3=fx*fy*data[at+SIZE*4+7];
     const alpha=w0+w1+w2+w3;
     if(alpha<.5)continue;
     const gain=left/255;
     if(alpha*gain>best){best=alpha*gain;pick=Math.round(sy)*SIZE+Math.round(sx);}
     for(let j=0;j<4;j++){
      const i=at+(j&1)*4+(j>>1)*SIZE*4;
      const w=gain*(j===0?w0:j===1?w1:j===2?w2:w3);
      red+=data[i]*w;green+=data[i+1]*w;blue+=data[i+2]*w;
     }
     left-=alpha*gain;
    }
   }
   const opacity=1-left,light=properties?1:.98+.16*lobe;
   const gain=opacity>0?light/opacity:0;
   dst[pixel]=red*gain;dst[pixel+1]=green*gain;dst[pixel+2]=blue*gain;dst[pixel+3]=opacity*255;
   const here=pixel>>2,across=here+SIZE-1-2*x;
   const opposite=SIZE*SIZE-1-here,below=SIZE*SIZE-1-across;
   packed[across]=packed[opposite]=packed[below]=packed[here];
   if(!properties)sourcePixel[here]=sourcePixel[across]=sourcePixel[opposite]=sourcePixel[below]=pick;
  }
  output.putImageData(result,0,0);
  return output.canvas;
 }
 const polar=[];
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const u=x+.5-CENTER,v=y+.5-CENTER,r=hypot(u,v);
  if(r<CENTER)polar.push({x,y,u,v,r,a:atan2(v,u),pixel:(y*SIZE+x)*4});
 }
 // Four quadrants share the same folded projection and touch source.
 const quadrant=polar.filter(p=>p.x>=CENTER&&p.y>=CENTER);
 const directions=[],wedges=new Float64Array(quadrant.length),lobes=new Float64Array(quadrant.length);
 const mirrored=new Float64Array(SIZE);
 const sway=new Float64Array(SIZE),roll=new Float64Array(SIZE),liftY=new Float64Array(SIZE);
 let mirrorSide=0;
 // Follow isophotes (tangents to luminance contours), as in Hertzmann's
 // painterly strokes. Average orientation on a coarse grid to avoid shimmer.
 const cols=60,light=new Float32Array(cols*cols),tx=new Float32Array(light.length),ty=new Float32Array(light.length);
 function brushDirections(data,g){
  for(let y=0;y<cols;y++)for(let x=0;x<cols;x++){
   let sum=0;
   for(let j=0;j<4;j+=2)for(let i=0;i<4;i+=2){
    const at=((4*y+j)*SIZE+4*x+i)*4;
    sum+=(.21*data[at]+.72*data[at+1]+.07*data[at+2]+45)*data[at+3]/255;
   }
   light[y*cols+x]=sum*.25;
  }
  const direction=atan2(g.dy,g.dx),along=cos(direction),across=sin(direction);
  for(let y=0;y<cols;y++)for(let x=0;x<cols;x++){
   const i=y*cols+x,l=light[y*cols+max(0,x-1)],r=light[y*cols+min(cols-1,x+1)];
   const u=light[max(0,y-1)*cols+x],d=light[min(cols-1,y+1)*cols+x];
   const a=r-l,b=d-u,n=hypot(a,b);
   tx[i]=n>2?-b/n:along;ty[i]=n>2?a/n:across;
  }
 }
 // Estimate coverage and fragmentation from the live alpha silhouette.
 // A scattering of grains opens a lace pattern. Pools stretch into lobes.
 function foldProfile(data){
   let area=0,boundary=0;
   for(let y=2;y<SIZE;y+=2)for(let x=2;x<SIZE;x+=2){
     const i=(y*SIZE+x)*4+3;
     if(data[i]<60)continue;
     area++;
     if(data[i-8]<60||data[i-SIZE*8]<60)boundary++;
   }
   return min(1,boundary/max(1,area)*1.5);
 }
 // Measure the occupied surface so every stroke influences the pattern's scale,
 // position and density. Transparent gaps stay gaps in the transformed material.
 function footprint(data){
  let left=SIZE,top=SIZE,right=-1,bottom=-1,area=0;
  for(let i=3;i<data.length;i+=4){
   if(data[i]<4)continue;
   const x=(i>>2)%SIZE,y=floor((i>>2)/SIZE);
   left=min(left,x);right=max(right,x);top=min(top,y);bottom=max(bottom,y);
   area+=data[i]/255;
  }
  const width=max(3,right-left+2),height=max(3,bottom-top+2);
  return {cx:(left+right)/2,cy:(top+bottom)/2,width,height,
   density:area/(width*height),reach:min(1,Math.sqrt(area)/90),left,right,top,bottom,coverage:Math.round(area*255)};
 }
 function apply(layer,mode,t,fold,gesture,properties=false){
  if(!properties){sourcePixel.fill(0);apply.pose=null;}
  const lit=gesture.illumination&&(mode===0||mode===4||mode===6||mode===7||mode===13||mode===14);
  let image=lit&&!properties&&layer[layerPixels];
  if(!image){
   source.clearRect(0,0,SIZE,SIZE);
   source.drawImage(layer,0,0);
   image=source.getImageData(0,0,SIZE,SIZE);
  }
  const data=image.data,out=result.data;
  if(mode===1)brushDirections(data,gesture);
  if(mode===0&&!lit){
   return kaleidoscope(data,t,fold,properties,gesture.optics);
  }
  const shape=gesture.shape??([4,10,11,13].includes(mode)?footprint(data):null);
  if(mode===4)apply.bloomFootprint=shape;
  const steer=((gesture.focusX??120)-120)/120,lift=((gesture.focusY??120)-120)/120;
  const pitch=.195+.055*steer;
  const period=TAU/fold;
  const tileSide=SIZE/(gesture.grid??2);
  if(!lit&&mode===7&&mirrorSide!==tileSide){
   for(let i=0;i<SIZE;i++)mirrored[i]=mirrorAxis(i+.5,tileSide)*SIZE-.5;
   mirrorSide=tileSide;
  }
  // Keep the recorded axes aligned with drifting petals and facets.
  const waves=gesture.waves;
  // Reuse the same flow samples along each row or column of the lamp.
  if(!lit&&mode===6)for(let i=0;i<SIZE;i++){
   sway[i]=3.2*sin(i*.032+(waves?.sway??t*.56));
   roll[i]=4*cos(i*.038-(waves?.roll??t*.52));
   liftY[i]=2*sin(i*.04+(waves?.lift??t*.43));
  }
  const caveTurn=mode===13?-period*(.08*sin(waves?.cave??t*.31)+steer*.27):0;
  if(!properties&&mode===13)apply.pose={phase:caveTurn,fold,shape,footprint:shape};
  if(lit){
   if(mode===0&&!properties)lace=foldProfile(data);
   projection??=makeOpticalProjection(polar,quadrant,sourcePixel,out);
   projection(data,mode,t,fold,gesture,properties,shape,lace,caveTurn,steer,lift);
   output.putImageData(result,0,0);
   return output.canvas;
  }
  const gx=gesture.x,gy=gesture.y,dx=gesture.dx,dy=gesture.dy;
  const length=mode===1?2+min(5,hypot(dx,dy)*.34):0;
  for(const {x,y,u,v,r,a,pixel} of polar){
   let sx=x,sy=y,brightness=1,opacity=1,split=0;
   switch(mode){
   case 1:{ // Pull parallel bristles through the pigment and mix adjacent fibers.
    const dist=hypot(x-gx,y-gy),near=1/(1+dist*dist/1500);
    const cell=(y>>2)*cols+(x>>2),along=tx[cell],across=ty[cell];
    const bristle=sin((y*along-x*across)*1.6)*.68;
    sx-=dx*near*1.35+across*bristle;sy-=dy*near*1.35-along*bristle;
    brightness=.97+.045*bristle;break;
   }
   case 2:{
    const wave=gesture.water.sample(x,y);
    sx+=wave.x*.023;sy+=wave.y*.023;brightness=1+Math.max(-.22,Math.min(.28,(wave.x+wave.y)*.003));
    break;
   }
   case 4:{
    // Unroll the brush footprint along each petal. Its tapered cross-section
    // pinches toward the tip, with a smaller whorl offset between outer petals.
    const n=8, turn=gesture.bloom?.phase??0;
    const length=gesture.bloom?.radius??114;
    const base=gesture.bloom?.inner??0;
    if(r<base || r>length){out[pixel+3]=0;continue;}
    const inner=base===0 && r<length*.43;
    const seam=base || length*.43;
    const q=inner?r/seam:(r-seam)/(length-seam);
    const theta=(a-turn+(inner?PI/n:0))*n/TAU;
    const petal=theta-Math.round(theta);
    const span=.06+(.37+.06*shape.density)*sin(PI*min(1,q))**.72;
    if(q>1||abs(petal)>span){out[pixel+3]=0;continue;}
    sx=shape.cx+shape.width*petal/(2*span);
    sy=shape.cy+shape.height*(q-.5)*(inner?-1:1);
    brightness=.74+.50*(1-abs(petal)/span)+.16*cos(q*11+t);
    break;
   }
   case 6:{
    sx+=sway[y]+1.7*cos(x*.035+y*.02);
    sy+=roll[x]+liftY[y];break;
   }
   case 7:{
    sx=mirrored[x];sy=mirrored[y];
    break;
   }
   case 8:{
    const horizontal=((x>>3)+(y>>3))%2===0;
    if(horizontal)sx+=12*sin(y*.095+t);else sy+=12*cos(x*.095-t);
    brightness=horizontal?1.13:.78;break;
   }
   case 10:{
    // Lift and shear the actual columns of pigment into a pleated curtain.
    const width=min(240,shape.width*2.5+34+shape.reach*70);
    const local=(x-(shape.cx*.54+CENTER*.46))/width;
    const nearHand=Math.exp(-((x-(gesture.focusX??120))**2)/2800);
    const ridge=shape.cy*.57+CENTER*.43+20*sin(local*7+t*.68)+9*cos(local*15-t*.44)+lift*48*nearHand;
    const height=min(200,shape.height*2.3+27)*(1+.17*sin(x*.17+t));
    const q=(y-ridge)/height;
    sx=shape.cx+shape.width*(local+q*(.2*steer+.08*sin(t*.5+local*6)));
    sy=shape.cy+q*shape.height;
    brightness=.96+.21*sin(x*1.7+q*4+t*.6);
    opacity=max(0,min(1,1.28-abs(q)*1.65));
    break;
   }
   case 11:{
    // Wrap the two axes of the paint around a logarithmic coil. Each turn
    // is fed by the same source, with the local thickness set by the deposit.
    const outer=78+39*shape.reach;
    const theta=a-t*.16-lift*.72+(shape.cx-CENTER)*.009;
    const turns=(Math.log(max(.5,r)/outer)/pitch-theta)/TAU;
    const across=turns-floor(turns);
    const along=theta/TAU+floor(turns);
    const channel=across+sin(across*PI)*(.055+.045*lift);
    const chamber=along*24+channel*.67;
    const edge=chamber-floor(chamber);
    if(r>outer||channel<.035||channel>.975){out[pixel+3]=0;continue;}
    sx=shape.cx+shape.width*(abs(along-2*floor(along/2)-1)-.5);
    sy=shape.cy+shape.height*(channel-.5);
    brightness=(.8+.4*sin(PI*channel))*(edge<.09?.63:1);
    break;
   }
   case 12:{
    const silk=sin(x*.22+y*.18+t)*cos(y*.25-x*.14-t*.52);
    sx+=6*silk;sy+=4*sin(x*.2+t);brightness=.91+.2*silk;break;
   }
   case 13:{
    // Mirror the full stroke across each ridge and shade its diagonal faces.
    const sector=(a-caveTurn)/period;
    const side=2*(sector-Math.round(sector)), bevel=abs(side);
    const tip=9+(22+13*shape.density)*bevel+lift*10;
    const base=88+32*shape.reach;
    const depth=(r-tip)/(base-tip);
    if(depth<0||depth>1){out[pixel+3]=0;continue;}
    const face=depth<bevel;
    sx=shape.cx+shape.width*(depth-.5);
    sy=shape.cy+shape.height*(bevel-.5);
    const shine=cos(a-(waves?.shine??t*.42)-steer*2.5+Math.sign(side)*.85);
    brightness=(face?.76:1.06)+.28*shine+.12*(1-bevel);
    brightness*=1+.51*max(0,1-abs(depth-bevel)*26);
    break;
   }
   case 14:{
    const ray=.5+.5*cos(9*a+(waves?.flare??t*.4));
    const flare=1-.57*ray*ray*ray*(.5+.5*sin((waves?.pulse??t*3.2)-r*.026));
    sx=CENTER+u*flare;sy=CENTER+v*flare;brightness=.97+(1-flare)*1.04;break;
   }
   }
   // Bilinear interpolation prevents holes at curved boundaries. Premultiplying
   // the four samples keeps highlights clean at the transparent paint edges.
   const ix=floor(sx),iy=floor(sy);
   if(ix<0||iy<0||ix>=SIZE-1||iy>=SIZE-1){out[pixel+3]=0;continue;}
   if(!properties)sourcePixel[pixel>>2]=iy*SIZE+ix;
   const at=(iy*SIZE+ix)*4;
   // Preserve the hit target even in transparent gaps. Empty neighbourhoods
   // need no colour interpolation on either the visible or the response pass.
   if(!(data[at+3]|data[at+7]|data[at+SIZE*4+3]|data[at+SIZE*4+7])){
    out[pixel+3]=0;continue;
   }
   const fx=sx-ix,fy=sy-iy;
   const w0=(1-fx)*(1-fy)*data[at+3],w1=fx*(1-fy)*data[at+7];
   const w2=(1-fx)*fy*data[at+SIZE*4+3],w3=fx*fy*data[at+SIZE*4+7];
   const alpha=w0+w1+w2+w3;out[pixel+3]=alpha*opacity;
   if(alpha<.5)continue;
   for(let c=0;c<3;c++){
    const q=at+c;
    let value=(data[q]*w0+data[q+4]*w1+data[q+SIZE*4]*w2+data[q+SIZE*4+4]*w3)/alpha;
    if(!properties&&(mode===1||split)){
     const cell=(y>>2)*cols+(x>>2);
     const ox=mode===1?Math.round(tx[cell]*length):Math.round((c-1)*split);
     const oy=mode===1?Math.round(ty[cell]*length):0;
     const neighbor=(max(0,min(SIZE-1,iy+oy))*SIZE+max(0,min(SIZE-1,ix+ox)))*4;
     const weight=(mode===1?.34:.44)*data[neighbor+3]/255;
     value=value*(1-weight)+data[neighbor+c]*weight;
    }
    out[pixel+c]=properties?value:value*brightness;
   }
  }
  output.putImageData(result,0,0);
  return output.canvas;
 }
 return apply;
}
