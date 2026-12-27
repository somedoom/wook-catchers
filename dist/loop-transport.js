// Transport concentration between two different footprints. Also used when
// a cut changes the projection itself (e.g. mirror tiles to an iris). Each
// parcel has one position. Neither endpoint is drawn behind the other.
import {bloomContraction} from './prism-bloom.js';
import {filmPixels} from './loop-bubbles.js';
const S=240,N=S*S,TAU=Math.PI*2;
const {max,sin,cos,hypot}=Math;

// A spatial quantile map. Partition along alternating axes so adjacent
// material usually travels together. Splitting/merging changes density.
function order(points){
  function partition(begin,end,axis){
    if(end-begin<2)return;
    const half=(begin+end)>>1;
    // Median selection without allocating a sorted list at every level.
    let lo=begin,hi=end-1;
    while(lo<hi){
      const pivot=points[(lo+hi)>>1][axis];
      let i=lo,j=hi;
      while(i<=j){
        while(points[i][axis]<pivot)i++;
        while(points[j][axis]>pivot)j--;
        if(i<=j){const v=points[i];points[i++]=points[j];points[j--]=v;}
      }
      if(half<=j)hi=j;
      else if(half>=i)lo=i;
      else break;
    }
    const other=axis==='x'?'y':'x';
    partition(begin,half,other);partition(half,end,other);
  }
  partition(0,points.length,'x');
}
// A new layer of eight petals opens half a sector from the previous
// layer. Match the same fraction of paint at each radius, so the tips
// can open together instead of travelling through the gaps between them.
function orderPetals(points,phase){
  const petals=Array.from({length:8},()=>[]);
  const turn=phase%(TAU/8);
  for(const p of points){
    const x=p.x-119.5,y=p.y-119.5,r=hypot(x,y);
    const a=(Math.atan2(y,x)-turn)*8/TAU,slot=Math.round(a);
    petals[slot&7].push({r,angle:a-slot,point:p});
    // Approximate linear light so overlapping fine flecks retain their fire.
    p.r*=p.r;p.g*=p.g;p.b*=p.b;
  }
  let i=0;
  for(const wedge of petals){
    // Pair equal-coverage bands, even when the flower has shrunk.
    // Trace each arc in reverse order from its neighbour so a split at
    // the edge of a band only carries light to the next arc beside it.
    wedge.sort((a,b)=>a.r-b.r);
    const bands=52;
    for(let k=0;k<bands;k++){
      const lo=Math.floor(wedge.length*k/bands),hi=Math.floor(wedge.length*(k+1)/bands);
      if(lo===hi)continue;
      const band=wedge.slice(lo,hi);
      band.sort(k&1?(a,b)=>a.angle-b.angle:(a,b)=>b.angle-a.angle);
      for(const sample of band)points[i++]=sample.point;
    }
  }
}
function collect(frame,dye,ring){
  const points=[],films=!dye&&filmPixels(frame.films);
  for(let i=0;i<N;i++){
    const x=i%S,y=i/S|0,k=i*4;
    if(dye){
      const mass=frame.mass?.[i];
      if(!mass)continue;
      const rgb=frame.tint[i];
      points.push({x,y,mass,r:rgb>>16&255,g:rgb>>8&255,b:rgb&255});
    }else{
      if((x-119.5)**2+(y-119.5)**2>14400)continue;
      const data=frame.pixels;
      if(max(data[k],data[k+1],data[k+2])<4)continue;
      points.push({x,y,mass:1,film:films?.[i],r:data[k],g:data[k+1],b:data[k+2]});
    }
  }
  if(ring)orderPetals(points,ring.phase);
  else order(points);
  return points;
}

function motion(frame,x,y,inward){
  if(inward!==undefined)return {x:(119.5-x)*inward,y:(119.5-y)*inward};
  const u=x-120,v=y-120,d=hypot(u,v)||1,a=Math.atan2(v,u);
  const map=frame.profile,k=map?.length===3?0:((y/6|0)*40+(x/6|0))*3;
  const single=map?.length===3;
  const speed=single?map[0]:map?.[k]/150||1;
  const lift=single?map[1]:map?.[k]?map[k+1]/120-1:0;
  const drift=single?map[2]:map?.[k+2]/240||0;
  let spin=0,pull=0,dx=0,dy=0;
  switch(frame.mode){
    case 0:case 13:spin=.19;pull=12*cos(frame.fold*a);break;
    case 3:spin=1.12;pull=-23;break;
    case 4:spin=.18;pull=-d*.49;break;
    case 14:pull=29+10*sin(9*a);break;
    case 7:dx=12*cos(TAU*x*frame.grid/S);dy=12*cos(TAU*y*frame.grid/S);break;
    case 9:dy=46;break;
    case 6:dy=39-82*cos(u*.04);break;
    case 5:case 15:case 16:pull=-19;break;
  }
  return {x:(dx-v*spin+pull*u/d+drift*12*sin(y*.06))*speed,
          y:(dy+u*spin+pull*v/d-23*lift+drift*10*cos(x*.05))*speed};
}
export function transport(from,to,dye=false,seconds=1){
  if(dye&&!from.mass&&!to.mass)return ()=>false;
  const bloom=!dye&&from.mode===4&&to.mode===4;
  const last=bloom&&from.pose?.rings?.at(-1),first=bloom&&to.pose?.rings?.at(-1);
  const petals=last&&first;
  const a=collect(from,dye,petals&&last),b=collect(to,dye,petals&&first),n=max(a.length,b.length);
  // Tangents are displacements over a normalized return interval.
  const leaveSpeed=petals?seconds*bloomContraction(last.outer):undefined;
  const arriveSpeed=petals?seconds*bloomContraction(first.outer):undefined;
  function share(index,length,mass){
    if(!petals)return mass*length/n;
    // A pixel divided among multiple paths must contribute exactly once.
    return mass/(Math.ceil((index+1)*n/length)-Math.ceil(index*n/length));
  }
  const paths=new Float32Array(n*12);
  for(let i=0;i<n;i++){
    const j=Math.floor(i*a.length/n),h=Math.floor(i*b.length/n);
    const start=a[j],end=b[h];
    const p=start||end,q=end||start;
    const v=motion(from,p.x,p.y,leaveSpeed),w=motion(to,q.x,q.y,arriveSpeed);
    const k=i*12;
    paths[k]=start?p.x:to.x;paths[k+1]=start?p.y:to.y;
    paths[k+2]=end?q.x:from.x;paths[k+3]=end?q.y:from.y;
    paths[k+4]=v.x;paths[k+5]=v.y;paths[k+6]=w.x;paths[k+7]=w.y;
    paths[k+8]=start?share(j,a.length,p.mass):0;paths[k+9]=end?share(h,b.length,q.mass):0;
    paths[k+10]=j;paths[k+11]=h;
  }
  const field=new Float32Array(N*4);
  let coat=0,threshold=.18;
  function add(x,y,w,r,g,b){
    if(x<0||y<0||x>=S||y>=S)return;
    const k=4*(y*S+x);
    if(coat&&w>threshold)move.films[k/4]=coat;
    field[k]+=w;field[k+1]+=w*r;field[k+2]+=w*g;field[k+3]+=w*b;
  }
  const move=(t,height,ids,tints)=>{
    move.films?.fill(0);
    field.fill(0);
    const s=t*t*(3-2*t),leave=t*(1-t)**2,arrive=-t*t*(1-t);
    for(let k=0;k<paths.length;k+=12){
      const x=paths[k]*(1-s)+paths[k+2]*s+leave*paths[k+4]+arrive*paths[k+6];
      const y=paths[k+1]*(1-s)+paths[k+3]*s+leave*paths[k+5]+arrive*paths[k+7];
      const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
      const mass=paths[k+8]*(1-s)+paths[k+9]*s;
      const p=a[paths[k+10]],q=b[paths[k+11]],l=p||q,h=q||p;
      if(move.films){
        coat=(s<.5?l:h).film;
        if(petals)threshold=.18*paths[k+(s<.5?8:9)];
      }
      const r=l.r+(h.r-l.r)*s,g=l.g+(h.g-l.g)*s,blue=l.b+(h.b-l.b)*s;
      add(ix,iy,mass*(1-u)*(1-v),r,g,blue);add(ix+1,iy,mass*u*(1-v),r,g,blue);
      add(ix,iy+1,mass*(1-u)*v,r,g,blue);add(ix+1,iy+1,mass*u*v,r,g,blue);
    }
    for(let i=0;i<N;i++){
      const k=4*i,m=field[k];
      if(!m)continue;
      if(dye){
        height[i]=m;ids[i]=5;
        if(field[k+1]+field[k+2]+field[k+3]>0)tints[i]=0x1000000|
          Math.round(field[k+1]/m)<<16|Math.round(field[k+2]/m)<<8|Math.round(field[k+3]/m);
      }else if(petals){
        // Keep at most 1.5 layers of light and roll the highlights off
        // together to preserve the hue at very dense crossings.
        const peak=max(field[k+1],field[k+2],field[k+3]);
        const scale=1/max(1,m/1.5,peak/(255*255));
        for(let c=1;c<=3;c++)height[k+c-1]=Math.sqrt(field[k+c]*scale);
      }else{
        const scale=1/max(m,.85);
        height[k]=field[k+1]*scale;height[k+1]=field[k+2]*scale;height[k+2]=field[k+3]*scale;
      }
    }
    return !!n;
  };
  if(!dye&&(from.films||to.films))move.films=new Uint32Array(N);
  return move;
}
