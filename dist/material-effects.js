import {mirrorAxis,drawFolded,foldDetail} from './symmetry.js';
// Remap the colour and coverage of the material together.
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
 const falloff=symmetric.createRadialGradient(CENTER,CENTER,0,CENTER,CENTER,CENTER);
 falloff.addColorStop(0,'rgba(0,0,0,.4)');
 falloff.addColorStop(1,'black');
 // A bright reflection of every sector keeps sparse marks visible. Lay
 // moving mirrored facets over it in depth order so unrelated RGB maxima
 // can't turn a dense mixture into a flat white disc.
 function facets(fold,t){
   const src=result.data,dst=facet.data,period=TAU/fold;
   for(const {a,r,pixel} of polar){
     const wedge=abs(a-period*Math.round(a/period));
     const ray=wedge+.32*t+.012*r;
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
 // Map a tap back through the same deformation used for the last frame.
 const sourcePixel=new Uint16Array(SIZE*SIZE);
 let lastMode,lastTime,lastFold;
 apply.pick=(p,hit)=>{
   const u=p.x-CENTER,v=p.y-CENTER,r=hypot(u,v),a=atan2(v,u);
   function lookup(x,y){
     if(x<0||x>=SIZE||y<0||y>=SIZE)return;
     const i=sourcePixel[floor(y)*SIZE+floor(x)];
     if(!i)return;
     const dx=i%SIZE-CENTER,dy=floor(i/SIZE)-CENTER;
     return hit(dx+CENTER,dy+CENTER);
   }
   if(lastMode!==0)return lookup(p.x,p.y);
   // The unwarped film is in front of its reflections.
   const front=hit(p.x,p.y);
   if(front)return front;
   const period=TAU/lastFold,wedge=abs(a-period*Math.round(a/period));
   const ray=wedge+.32*lastTime+.012*r;
   function at(angle){return lookup(CENTER+r*cos(angle),CENTER+r*sin(angle));}
   for(let k=0;k<4;k++){const b=at(ray+k*PI/2);if(b)return b;}
   for(let k=0;k<lastFold;k++){const b=at(a+k*period)||at(-a+k*period);if(b)return b;}
 };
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
   density:area/(width*height),reach:min(1,Math.sqrt(area)/90)};
 }
 function apply(layer,mode,t,fold,gesture,properties=false){
  if(!properties){lastMode=mode;lastTime=t;lastFold=fold;sourcePixel.fill(0);}
  source.clearRect(0,0,SIZE,SIZE);
  source.drawImage(layer,0,0);
  const data=source.getImageData(0,0,SIZE,SIZE).data,out=result.data;
  if(mode===1)brushDirections(data,gesture);
  const lace=mode===0?foldProfile(data):0;
  const detail=foldDetail(fold);
  const twist=.54+.46*detail;
  const shape=[4,10,11,13].includes(mode)?footprint(data):null;
  const steer=((gesture.focusX??120)-120)/120,lift=((gesture.focusY??120)-120)/120;
  const pitch=.195+.055*steer;
  const period=TAU/fold;
  const tileSide=SIZE/(gesture.grid??2);
  // Keep the recorded axes aligned with drifting petals and facets.
  const caveTurn=mode===13?-period*(.08*sin(t*.31)+steer*.27):0;
  if(!properties)apply.pose=mode===13?{phase:caveTurn,fold}:null;
  const gx=gesture.x,gy=gesture.y,dx=gesture.dx,dy=gesture.dy;
  for(const {x,y,u,v,r,a,pixel} of polar){
   let sx=x,sy=y,brightness=1,opacity=1,split=0;
   const px=x-gx,py=y-gy,dist=hypot(px,py),near=1/(1+dist*dist/1500);
   switch(mode){
   case 0:{ // Counter-rotate concentric bands inside the mirrored rosette.
    const seam=.5+.5*cos(fold*a);
    const angle=a+twist*(.46*sin(r*.044-t*.68)+.15*sin(2*a+t*.27));
    const lobe=.5+.5*cos(fold*a+.85*sin(r*.075-t));
    const stretch=(.49-.41*lace)*lobe+.16*lace*cos(2*fold*a+r*.07+t)+.11*sin(r*.081-t*1.3);
    const radius=r*(1+twist*(stretch-.33));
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
    brightness=.81+.35*(1-abs(petal)/span)+.14*cos(q*11+t);
    break;
   }
   case 6:{
    sx+=3.2*sin(y*.032+t*.56)+1.7*cos(x*.035+y*.02);
    sy+=4*cos(x*.038-t*.52)+2*sin(y*.04+t*.43);break;
   }
   case 7:{
    sx=mirrorAxis(x+.5,tileSide)*SIZE-.5;
    sy=mirrorAxis(y+.5,tileSide)*SIZE-.5;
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
    const shine=cos(a-t*.42-steer*2.5+Math.sign(side)*.85);
    brightness=(face?.76:1.06)+.28*shine+.12*(1-bevel);
    if(abs(depth-bevel)<.018)brightness*=1.35;
    break;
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
   if(!properties)sourcePixel[pixel>>2]=iy*SIZE+ix;
   const at=(iy*SIZE+ix)*4,fx=sx-ix,fy=sy-iy;
   const w0=(1-fx)*(1-fy)*data[at+3],w1=fx*(1-fy)*data[at+7];
   const w2=(1-fx)*fy*data[at+SIZE*4+3],w3=fx*fy*data[at+SIZE*4+7];
   const alpha=w0+w1+w2+w3;out[pixel+3]=alpha*opacity;
   if(alpha<.5)continue;
   for(let c=0;c<3;c++){
    const q=at+c;
    let value=(data[q]*w0+data[q+4]*w1+data[q+SIZE*4]*w2+data[q+SIZE*4+4]*w3)/alpha;
    if(!properties&&(mode===1||split)){
     const cell=(y>>2)*cols+(x>>2);
     const length=2+min(5,hypot(dx,dy)*.34);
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
  if(mode===0){
   drawFolded(symmetric,output.canvas,fold);
   facets(fold,t);
   // Keep the live brush in focus. Fade the mirrors towards the hub,
   // where every sector overlaps. The touch map takes this same path.
   symmetric.save();
   symmetric.globalCompositeOperation='destination-in';
   symmetric.globalAlpha=.78+.16*detail;
   symmetric.fillStyle=falloff;
   symmetric.fillRect(0,0,SIZE,SIZE);
   symmetric.globalCompositeOperation='source-over';
   symmetric.globalAlpha=1-.22*detail;
   symmetric.drawImage(layer,0,0);
   symmetric.restore();
   return symmetric.canvas;
  }
  return output.canvas;
 }
 return apply;
}
