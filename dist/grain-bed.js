// A kernel is two linked contact points. Off-centre impacts turn it and
// the long side can bridge two neighbours. Distances are display pixels.
const step=1/90, stride=64, limit=1900;
const {sqrt,min,max,cos,sin,abs,atan2}=Math;
export const capacity=limit;
export function makeBed(){
 const dots=[],heads=new Int32Array(stride*stride),links=new Int32Array(2*limit);
 let remainder=0,sleep=0,settledX=0,settledY=0,travelX=0,travelY=0;
 function reset(){dots.length=0;sleep=remainder=0;}
 function put(seed,x,y,angle,vx=0,vy=0){
  sleep=0;
  const u=cos(angle)*seed.half,v=sin(angle)*seed.half;
  for(const side of [-1,1]){
   const px=x+u*side,py=y+v*side;
   dots.push({x:px,y:py,ox:px-step*vx,oy:py-step*vy,r:seed.r,span:seed.half*2,
    drag:seed.drag,slip:seed.slip,touch:false});
  }
  return dots.length-2;
 }
 function nudge(x,y,amount){
  sleep=0;
  for(const a of dots){
   const dx=a.x-x,dy=a.y-y,d=sqrt(dx*dx+dy*dy)||1;
   const kick=amount*step*max(0,1-d/69)/d;
   a.ox-=dx*kick;a.oy-=dy*kick;
  }
 }
 function solve(gx,gy,target){
  for(const a of dots){
   const dx=a.x-a.ox,dy=a.y-a.oy;
   // Rolling resistance on contact. Limit free flight to less than one
   // diameter per substep even if the display missed a paint.
   const d2=dx*dx+dy*dy;
   const carry=d2>3.24?1.8/sqrt(d2):a.touch?(d2<.001?0:a.slip):a.drag-(target?.gain??0)*7;
   a.ox=a.x;a.oy=a.y;a.touch=false;
   a.x+=dx*carry+gx*step*step;
   a.y+=dy*carry+gy*step*step;
  }
  // On a saved join, gradually steer the *centres* into the opening
  // configuration. Contacts and orientation still resolve underneath.
  if(target){
   for(let i=0,j=0;i<dots.length;i+=2,j+=7){
    const a=dots[i],b=dots[i+1];
    const u=(target.points[j]-(a.x+b.x)*.5)*target.gain;
    const v=(target.points[j+1]-(a.y+b.y)*.5)*target.gain;
    a.x+=u;b.x+=u;a.y+=v;b.y+=v;
   }
  }
  for(let pass=0;pass<(dots.length>2200?5:3);pass++){
   heads.fill(-1);
   for(let i=0;i<dots.length;i++){
    const a=dots[i],key=((a.x+8)>>2)+stride*((a.y+8)>>2);
    for(let row=key-stride;row<=key+stride;row+=stride){
     for(let col=row-1;col<=row+1;col++){
      for(let j=heads[col];j>=0;j=links[j]){
       if((i>>1)===(j>>1))continue;
       const b=dots[j],reach=a.r+b.r;
       let dx=b.x-a.x,dy=b.y-a.y;
       if(abs(dx)>=reach||abs(dy)>=reach)continue;
       let d2=dx*dx+dy*dy;
       if(d2>=reach*reach)continue;
       if(d2<1e-8){dx=.001;dy=0;d2=1e-6;}
       const d=sqrt(d2),nx=dx/d,ny=dy/d,overlap=(reach-d)*.5;
       // Bound tangential correction by normal load (dry friction).
       const slip=((a.x-a.ox-b.x+b.ox)*ny-(a.y-a.oy-b.y+b.oy)*nx)*.22;
       const friction=max(-overlap*.38,min(overlap*.38,slip));
       const u=nx*overlap+ny*friction,v=ny*overlap-nx*friction;
       a.x-=u;a.y-=v;b.x+=u;b.y+=v;
       a.touch=b.touch=true;
      }
     }
    }
    links[i]=heads[key];heads[key]=i;
   }
   for(let i=0;i<dots.length;i+=2){
    const a=dots[i],b=dots[i+1],dx=b.x-a.x,dy=b.y-a.y;
    const k=.5*(a.span/(sqrt(dx*dx+dy*dy)||1)-1);
    a.x-=k*dx;a.y-=k*dy;b.x+=k*dx;b.y+=k*dy;
   }
   for(const a of dots){
    const dx=a.x-120,dy=a.y-120,r=119.6-a.r,d2=dx*dx+dy*dy;
    if(d2>r*r){
     const ratio=r/sqrt(d2);
     a.x=120+ratio*dx;a.y=120+ratio*dy;a.touch=true;
    }
   }
  }
 }
 function advance(seconds,gravity,target){
  if(!dots.length)return;
  if(target||abs(gravity.x-settledX)+abs(gravity.y-settledY)>.045){
   sleep=0;settledX=gravity.x;settledY=gravity.y;
  }
  if(sleep>=.32)return;
  remainder+=min(.1,max(0,seconds));
  while(remainder>=step){
   solve(gravity.x*565,gravity.y*565,target);
   remainder-=step;
   if(target)continue;
   // Ignore contact vibration in deep stacks, never a travelling front.
   let dx=0,dy=0,fast=0;
   for(const a of dots){
    const u=a.x-a.ox,v=a.y-a.oy;
    dx+=u;dy+=v;
    if(!a.touch&&u*u+v*v>.4)fast++;
   }
   if(!sleep)travelX=travelY=0;
   travelX+=dx/dots.length;travelY+=dy/dots.length;
   const still=abs(travelX)+abs(travelY)<.45&&fast<=dots.length*.004;
   sleep=still?sleep+step:0;
   if(sleep>=.32){
    for(const a of dots){a.ox=a.x;a.oy=a.y;}
    remainder=0;
   }
  }
 }
 function read(index,p){
  const a=dots[index],b=dots[index+1];
  p.x=(a.x+b.x)*.5;p.y=(a.y+b.y)*.5;
  p.angle=atan2(b.y-a.y,b.x-a.x);
  p.vx=(a.x+b.x-a.ox-b.ox)*.5/step;p.vy=(a.y+b.y-a.oy-b.oy)*.5/step;
 }
 return {put,read,nudge,advance,reset};
}
