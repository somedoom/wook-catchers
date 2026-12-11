// The water between bodies carries the wake of the previous stroke. Cell
// velocities are in display pixels/s. Exchange is weighted by displaced area,
// so a shower of glitter can't overwhelm a single moving pearl.
const S=26, cell=10, grid=()=>new Float32Array(S*S);
const clamp=x=>Math.max(-155,Math.min(155,x));
const nodes=[], oceanNodes=[];
for(let y=1;y<S-1;y++)for(let x=1;x<S-1;x++){
  const a=x-12.5,b=y-12.5,r=Math.hypot(a,b);
  oceanNodes.push({i:y*S+x,x,y,nx:0,ny:0,edge:0});
  if(r<12.5)nodes.push({i:y*S+x,x,y,nx:a/r,ny:b/r,edge:Math.max(0,Math.min(1,r-10.8))});
}
function read(field,x,y){
  const i=(y|0)*S+(x|0),a=x%1,b=y%1;
  return (field[i]*(1-a)+field[i+1]*a)*(1-b)+(field[i+S]*(1-a)+field[i+S+1]*a)*b;
}
export function makeCurrent({open=false}={}){
  const activeNodes=open?oceanNodes:nodes;
  let u=grid(),v=grid(),nextU=grid(),nextV=grid();
  const mass=grid(),mx=grid(),my=grid(),speed={x:0,y:0};
  function feed(x,y,vx,vy,r,weight){
    const a=x/cell+.5,b=y/cell+.5,R=1.8+r/cell;
    for(let j=Math.max(1,Math.ceil(b-R));j<=Math.min(S-2,b+R);j++)
      for(let k=Math.max(1,Math.ceil(a-R));k<=Math.min(S-2,a+R);k++){
        const f=1-((k-a)**2+(j-b)**2)/(R*R);
        if(f<=0)continue;
        const i=j*S+k,w=f*f*weight;
        mass[i]+=w;mx[i]+=w*vx;my[i]+=w*vy;
      }
  }
  function sample(x,y){
    const a=Math.max(.5,Math.min(24.5,x/cell+.5)),b=Math.max(.5,Math.min(24.5,y/cell+.5));
    speed.x=read(u,a,b);speed.y=read(v,a,b);return speed;
  }
  function transport(field,i,x,y){
    const spread=field[i-1]+field[i+1]+field[i-S]+field[i+S];
    return .974*(.72*read(field,x,y)+.07*spread);
  }
  function step(groups,dt){
    for(const group of groups)for(const b of group){
      if(b.mat===15)continue;
      feed(b.x,b.y,b.vx,b.vy,b.r,Math.min(2,b.r*b.r/55)*(b.mat===2?.36:1));
    }
    for(const {i,x,y,nx,ny,edge} of activeNodes){
      const a=x-u[i]*dt/cell,b=y-v[i]*dt/cell;
      let vx=transport(u,i,a,b),vy=transport(v,i,a,b);
      const gain=.36/(1+mass[i]);
      vx+=gain*(mx[i]-mass[i]*vx);vy+=gain*(my[i]-mass[i]*vy);
      const wall=edge*(vx*nx+vy*ny);
      nextU[i]=clamp(vx-wall*nx);nextV[i]=clamp(vy-wall*ny);
    }
    [u,nextU]=[nextU,u];[v,nextV]=[nextV,v];
    mass.fill(0);mx.fill(0);my.fill(0);
    for(const group of groups)for(const b of group){
      const {x,y}=sample(b.x,b.y);
      if(b.mat===15){
        if(x*x+y*y>9){const turn=Math.atan2(y,x)-b.rest;b.rest+=Math.atan2(Math.sin(turn),Math.cos(turn))*.055;}
        continue;
      }
      if(b.mat===11&&b.warmth<.02)continue;
      const gain=dt*(b.mat===12||b.mat===7?1.6:b.r<4||b.mat===17?8:3.6);
      b.vx+=gain*(x-b.vx);b.vy+=gain*(y-b.vy);
      // Loose orbit centres travel with the water. Rooted moss and fibres stay put.
      if(b.mat===9||b.mat===13||b.mat===8){
        const pull=dt*(b.mat===8?.32:.72);
        b.ax+=pull*x;b.ay+=pull*y;
        const scale=Math.min(1,113/Math.hypot(b.ax-120,b.ay-120));
        b.ax=120+(b.ax-120)*scale;b.ay=120+(b.ay-120)*scale;
      }
    }
  }
  return {step,sample,feed,clear(){for(const f of [u,v,nextU,nextV,mass,mx,my])f.fill(0);}};
}
