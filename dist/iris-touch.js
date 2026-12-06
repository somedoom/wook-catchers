import {irisHoldDelay} from './touch-controls.js';

// Move the light carried by recorded grains. Their resting positions and colours
// come from the current playback frame, including its gaze and lid motion.
export function createIrisTouch(output) {
 const size=output.canvas.width, cells=Math.ceil(size/2), total=cells*cells;
 const dx=new Float32Array(total), dy=new Float32Array(total);
 const vx=new Float32Array(total), vy=new Float32Array(total);
 const variation=new Float32Array(total);
 for(let i=0;i<total;i++) variation[i]=((Math.imul(i+1,2654435761)>>>0)/4294967296);
 const result=output.createImageData(size,size);
 const light=new Float32Array(size*size*3);
 let finger=null, active=false, last=0;
 function reset(){
  finger=null;active=false;last=0;
  for(const field of [dx,dy,vx,vy])field.fill(0);
 }
 function start(point,now){finger={...point,start:point,since:now,travel:0};}
 function move(point){
  if(!finger)return;
  finger.travel=Math.max(finger.travel,Math.hypot(point.x-finger.start.x,point.y-finger.start.y));
  finger.x=point.x;finger.y=point.y;
 }
 function end(now,cancelled){
  if(finger&&!cancelled&&now-finger.since<irisHoldDelay&&finger.travel<10){
   for(let i=0;i<total;i++){
    const x=(i%cells)*2+1-finger.x,y=Math.floor(i/cells)*2+1-finger.y;
    const r=Math.hypot(x,y),noise=variation[i];
    const kick=(160+260*noise)*Math.exp(-r*r/3900);
    const theta=Math.atan2(y,x)+(noise-.5)*1.2;
    vx[i]+=kick*Math.cos(theta);vy[i]+=kick*Math.sin(theta);
   }
   active=true;last=now;
  }
  finger=null;
 }
 // Assign each film or flake one displacement, keeping its recorded silhouette intact.
 const owners=new Int32Array(size*size), scores=new Float32Array(size*size);
 function groupPixels({eye,shapes}){
  owners.fill(-1);scores.fill(1);
  for(let i=0;i<shapes.length;i+=5){
   const x=shapes[i],y=shapes[i+1],rx=shapes[i+2],ry=shapes[i+3];
   const theta=Math.atan2(y-eye.y,x-eye.x),c=Math.cos(theta),s=Math.sin(theta);
   const limit=Math.ceil(Math.max(rx,ry));
   for(let py=Math.max(0,Math.floor(y-limit));py<=Math.min(size-1,y+limit);py++){
    for(let px=Math.max(0,Math.floor(x-limit));px<=Math.min(size-1,x+limit);px++){
     const u=px-x,v=py-y,j=py*size+px;
     const score=((u*c+v*s)/rx)**2+((v*c-u*s)/ry)**2;
     if(score<scores[j]){scores[j]=score;owners[j]=i;}
    }
   }
  }
 }
 function draw(source,now,frame,profile){
  const age=finger?now-finger.since:0;
  const pull=Math.min(1,Math.max(0,(age-irisHoldDelay)/320,finger?finger.travel/55:0));
  if(!active&&!pull){output.drawImage(source.canvas,0,0);last=now;return;}
  const dt=Math.min(.04,Math.max(0,(now-last)/1000));last=now;
  const damping=Math.exp(-dt*13);
  let peak=0;
  for(let i=0;i<total;i++){
   let tx=0,ty=0;
   if(pull){
    const x=finger.x-(i%cells*2+1),y=finger.y-(Math.floor(i/cells)*2+1);
    const attraction=pull*(frame?.eye ? .42+.28*variation[i] : .58+.34*variation[i])*Math.exp(-(x*x+y*y)/9200);
    tx=x*attraction;ty=y*attraction;
   }
   vx[i]=(vx[i]+(tx-dx[i])*100*dt)*damping;
   vy[i]=(vy[i]+(ty-dy[i])*100*dt)*damping;
   dx[i]+=vx[i]*dt;dy[i]+=vy[i]*dt;
   peak=Math.max(peak,Math.abs(dx[i])+Math.abs(dy[i]),(Math.abs(vx[i])+Math.abs(vy[i]))*.05);
  }
  active=peak>.035||pull>0;
  if(!active){
   for(const field of [dx,dy,vx,vy])field.fill(0);
   output.drawImage(source.canvas,0,0);return;
  }
  const data=source.getImageData(0,0,size,size).data;
  result.data.set(data);light.fill(0);
  if(frame)groupPixels(frame);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const pixel=y*size+x,j=pixel*4, owner=frame?owners[pixel]:-1;
   let cell=(y>>1)*cells+(x>>1);
   if(frame&&owner<0){
    const eye=frame.eye;
    if((x-eye.x)**2+(y-eye.y)**2>eye.r**2)continue;
   }
   if(owner>=0){
    const cx=Math.max(0,Math.min(size-1,frame.shapes[owner]));
    const cy=Math.max(0,Math.min(size-1,frame.shapes[owner+1]));
    cell=(cy>>1)*cells+(cx>>1);
   }
   if(Math.abs(dx[cell])+Math.abs(dy[cell])<.02)continue;
   // Keep the dark field and underlying paint. Extract bright, compact features.
   const neighbor=(Math.min(y+3,size-1)*size+Math.min(x+2,size-1))*4;
   const base=(data[neighbor]+data[neighbor+1]+data[neighbor+2])/3;
   const brightness=(data[j]+data[j+1]+data[j+2])/3;
   const weight=owner>=0||profile?1:Math.min(1,Math.max(0,(brightness-Math.max(12,base*.65))/65));
   if(!weight)continue;
   const k=3*(Math.floor(y/6)*40+Math.floor(x/6));
   const travelScale=owner>=0?(frame.shapes[owner+4]===2?.9:1.22):profile?.length===3?profile[0]:profile?.[k]?profile[k]/150:1;
   const lift=owner>=0?0:profile?.length===3?profile[1]:profile?.[k]?profile[k+1]/120-1:0;
   let px=x+dx[cell]*travelScale,py=y+dy[cell]*travelScale-lift*Math.min(8,Math.abs(dx[cell])+Math.abs(dy[cell]));
   if(owner>=0){
    const travel=Math.min(1,Math.hypot(dx[cell],dy[cell])/18);
    if(frame.shapes[owner+4]===2)py-=travel*6;
    else{
     const angle=travel*(variation[cell]-.5)*2.6;
     const u=x-frame.shapes[owner],v=y-frame.shapes[owner+1];
     px+=u*(Math.cos(angle)-1)-v*Math.sin(angle);
     py+=u*Math.sin(angle)+v*(Math.cos(angle)-1);
    }
   }
   const ix=Math.floor(px),iy=Math.floor(py);
   const fx=px-ix,fy=py-iy;
   for(let ch=0;ch<3;ch++){
    const flux=data[j+ch]*weight;
    light[pixel*3+ch]-=flux;
    if(ix<0||iy<0||ix>=size-1||iy>=size-1)continue;
    const k=(iy*size+ix)*3+ch;
    const incoming=flux*(owner<0?1:1-.32*Math.min(1,Math.hypot(dx[cell],dy[cell])/28));
    light[k]+=incoming*(1-fx)*(1-fy);light[k+3]+=incoming*fx*(1-fy);
    light[k+size*3]+=incoming*(1-fx)*fy;light[k+size*3+3]+=incoming*fx*fy;
   }
  }
  for(let i=0;i<size*size;i++)for(let ch=0;ch<3;ch++)result.data[i*4+ch]+=light[i*3+ch];
  output.putImageData(result,0,0);
 }
 return {start,move,end,draw,reset};
}
