import {drawFolded} from './symmetry.js';
// Distort a transparent material texture independently of the procedural backdrop.
// All coordinates are display pixels, including the gesture origin and pull vector.
const {sin,cos,abs,hypot,atan2,floor,min,max,PI}=Math;
const SIZE=240,CENTER=120,TAU=2*PI;
function surface(){
 const c=document.createElement('canvas');c.width=c.height=SIZE;
 return c.getContext('2d',{willReadFrequently:true});
}
export function createMaterialEffects(){
 const source=surface(),output=surface(),symmetric=surface(),result=output.createImageData(SIZE,SIZE);
 const facet=output.createImageData(SIZE,SIZE);
 // A bright reflection of every sector keeps sparse marks visible. Lay
 // moving mirrored facets over it in depth order so unrelated RGB maxima
 // can't turn a dense mixture into a flat white disc.
 function facets(fold,t,crystal){
   const src=result.data,dst=facet.data,period=TAU/fold;
   for(const {a,r,pixel} of polar){
     const wedge=abs(a-period*Math.round(a/period));
     const ray=wedge+(crystal?.12:.32)*t+.012*r;
     let red=0,green=0,blue=0,left=1;
     let u=r*cos(ray),v=r*sin(ray);
     for(let k=0;k<4&&left>.025;k++){
       const sx=CENTER-.5+u,sy=CENTER-.5+v;
       const next=-v;v=u;u=next;
       const x=floor(sx),y=floor(sy);
       if(x<0||y<0||x>=SIZE-1||y>=SIZE-1)continue;
       const fx=sx-x,fy=sy-y,i=(y*SIZE+x)*4;
       const gain=left*.84/255;
       for(let j=0;j<4;j++){
         const at=i+(j&1)*4+(j>>1)*SIZE*4;
         const weight=gain*src[at+3]*(j&1?fx:1-fx)*(j>>1?fy:1-fy);
         red+=src[at]*weight;green+=src[at+1]*weight;blue+=src[at+2]*weight;
         left-=weight;
       }
     }
     const cover=1-left;
     dst[pixel+3]=cover*246;
     if(cover>0){
       dst[pixel]=red/cover;dst[pixel+1]=green/cover;dst[pixel+2]=blue/cover;
     }
   }
   output.putImageData(facet,0,0);
   symmetric.drawImage(output.canvas,0,0);
 }
 const polar=[];
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const u=x+.5-CENTER,v=y+.5-CENTER,r=hypot(u,v);
  if(r<CENTER)polar.push({x,y,u,v,r,a:atan2(v,u),pixel:(y*SIZE+x)*4});
 }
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
  const direction=atan2(g.dy,g.dx);
  for(let y=0;y<cols;y++)for(let x=0;x<cols;x++){
   const i=y*cols+x,l=light[y*cols+max(0,x-1)],r=light[y*cols+min(cols-1,x+1)];
   const u=light[max(0,y-1)*cols+x],d=light[min(cols-1,y+1)*cols+x];
   const a=r-l,b=d-u,n=hypot(a,b);
   tx[i]=n>2?-b/n:cos(direction);ty[i]=n>2?a/n:sin(direction);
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
 function apply(layer,mode,t,fold,gesture){
  source.clearRect(0,0,SIZE,SIZE);
  const copies=mode===4?5:1;
  for(let k=0;k<copies;k++){
   source.save();source.translate(CENTER,CENTER);source.rotate(k*TAU/copies);
   if(k%2)source.scale(1,-1);source.drawImage(layer,-CENTER,-CENTER);source.restore();
  }
  const data=source.getImageData(0,0,SIZE,SIZE).data,out=result.data;
  if(mode===1)brushDirections(data,gesture);
  const lace=mode===0?foldProfile(data):0;
  const gx=gesture.x,gy=gesture.y,dx=gesture.dx,dy=gesture.dy;
  for(const {x,y,u,v,r,a,pixel} of polar){
   let sx=x,sy=y,brightness=1,opacity=1,split=0;
   const px=x-gx,py=y-gy,dist=hypot(px,py),near=1/(1+dist*dist/1500);
   switch(mode){
   case 0:{ // Counter-rotate concentric bands inside the mirrored rosette.
    const seam=.5+.5*cos(fold*a);
    const angle=a+.46*sin(r*.044-t*.68)+.15*sin(2*a+t*.27);
    const lobe=.5+.5*cos(fold*a+.85*sin(r*.075-t));
    const radius=r*(.67+(.49-.41*lace)*lobe+.16*lace*cos(2*fold*a+r*.07+t)+.11*sin(r*.081-t*1.3));
    brightness=.82+.33*seam;
    sx=CENTER+radius*cos(angle);sy=CENTER+radius*sin(angle);break;
   }
   case 1:{ // Pull parallel bristles through the pigment and mix adjacent fibers.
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
    const petal=1+.23*cos(5*a-t*.29)*sin(r*.025);
    sx=CENTER+u*petal;sy=CENTER+v*petal;split=1.7;break;
   }
   case 6:{
    sx+=9*sin(y*.042+t*.56)+5*cos(x*.035+y*.02);
    sy+=13*cos(x*.048-t*.52)+6*sin(y*.06+t*.43);break;
   }
   case 7:{ // Four reflected tiles of the entire material layer.
    sx=SIZE-abs(x*2-SIZE);sy=SIZE-abs(y*2-SIZE);break;
   }
   case 8:{
    const horizontal=((x>>3)+(y>>3))%2===0;
    if(horizontal)sx+=12*sin(y*.095+t);else sy+=12*cos(x*.095-t);
    brightness=horizontal?1.13:.78;break;
   }
   case 10:{
    sx+=14*sin(y*.029+x*.02+t*.49);
    sy+=17*cos(x*.037+t*.66)+5*sin(x*.10+t*.22);split=1.4;break;
   }
   case 11:{
    const angle=a+.95*Math.log(1+r/25)+t*.11;
    const radius=r*(1+.11*sin(3*a-r*.055+t*.47));
    sx=CENTER+radius*cos(angle);sy=CENTER+radius*sin(angle);break;
   }
   case 12:{
    const silk=sin(x*.22+y*.18+t)*cos(y*.25-x*.14-t*.52);
    sx+=6*silk;sy+=4*sin(x*.2+t);brightness=.91+.2*silk;break;
   }
   case 13:{
    // A prismatic cut has flat triangular faces and a second, inverted
    // reflection in the outer crown. Each fold gets the same bevels.
    const bevel=abs(((a/TAU+1)*fold%1)-.5)*2;
    const depth=r*(.76+.59*bevel),band=floor(depth/29);
    const face=depth%29>29*bevel?1:-1;
    const ray=a+.06*face+.13*band;
    const distance=116-abs(116-depth)+face*3;
    sx=CENTER+distance*cos(ray);sy=CENTER+distance*sin(ray);
    brightness=.73+.19*face+.24*bevel+.16*cos(band*2+t);
    split=2.3;break;
   }
   case 14:{
    const flare=1-.57*(.5+.5*cos(9*a+t*.4))**3*(.5+.5*sin(t*3.2-r*.026));
    sx=CENTER+u*flare;sy=CENTER+v*flare;brightness=1+.18*(1-flare)*4;break;
   }
   }
   // Bilinear interpolation prevents holes at curved boundaries. Premultiplying
   // the four samples keeps highlights clean at the transparent paint edges.
   const ix=floor(sx),iy=floor(sy);
   if(ix<0||iy<0||ix>=SIZE-1||iy>=SIZE-1){out[pixel+3]=0;continue;}
   const at=(iy*SIZE+ix)*4,fx=sx-ix,fy=sy-iy;
   const w0=(1-fx)*(1-fy)*data[at+3],w1=fx*(1-fy)*data[at+7];
   const w2=(1-fx)*fy*data[at+SIZE*4+3],w3=fx*fy*data[at+SIZE*4+7];
   const alpha=w0+w1+w2+w3;out[pixel+3]=alpha*opacity;
   if(alpha<.5)continue;
   for(let c=0;c<3;c++){
    const q=at+c;
    let value=(data[q]*w0+data[q+4]*w1+data[q+SIZE*4]*w2+data[q+SIZE*4+4]*w3)/alpha;
    if(mode===1||split){
     const cell=(y>>2)*cols+(x>>2);
     const length=2+min(5,hypot(dx,dy)*.34);
     const ox=mode===1?Math.round(tx[cell]*length):Math.round((c-1)*split);
     const oy=mode===1?Math.round(ty[cell]*length):0;
     const neighbor=(max(0,min(SIZE-1,iy+oy))*SIZE+max(0,min(SIZE-1,ix+ox)))*4;
     const weight=(mode===1?.34:.44)*data[neighbor+3]/255;
     value=value*(1-weight)+data[neighbor+c]*weight;
    }
    out[pixel+c]=value*brightness;
   }
  }
  output.putImageData(result,0,0);
  if(mode===0||mode===13){
   drawFolded(symmetric,output.canvas,fold);
   facets(fold,t,mode===13);
   return symmetric.canvas;
  }
  return output.canvas;
 }
 return apply;
}
