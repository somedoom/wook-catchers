import {colourAt,tintNow} from './material-colour.js';
// Velocity and dye share a small 2D water tank. The pressure projection makes
// a sinking plume displace water sideways and curl back along the plume's rim.
const S=112, N=S*S, CELL=240/S, DT=1/30, CENTER=(S-1)/2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const grid=()=>new Float32Array(N);
const cells=[], wall=grid(), nx=grid(), ny=grid();
for(let y=1;y<S-1;y++)for(let x=1;x<S-1;x++){
  const i=y*S+x,dx=x-CENTER,dy=y-CENTER,r=Math.hypot(dx,dy);
  if(r>S/2-1.6)continue;
  cells.push(i);wall[i]=clamp(r-(S/2-4.1),0,1);nx[i]=dx/r;ny[i]=dy/r;
}
// Precompute the invariant dish-to-fluid transform. Keep full precision
// so saved command streams still reproduce the original interpolation.
const origin=new Uint8Array(240),blend=new Float64Array(240);
for(let i=0;i<240;i++){
  const k=clamp((i+.5)/CELL-.5,0,S-1.001);
  origin[i]=k;blend[i]=k-origin[i];
}
const spans=[];
for(let n=0;n<cells.length;){
  const begin=cells[n++];
  while(n<cells.length&&cells[n]===cells[n-1]+1)n++;
  spans.push(begin,cells[n-1]+1);
}
function bilinear(a,i,fx,fy){
  return (a[i]+(a[i+1]-a[i])*fx)*(1-fy)+(a[i+S]+(a[i+S+1]-a[i+S])*fx)*fy;
}
function sample(a,x,y){
  x=clamp(x,0,S-1.001);y=clamp(y,0,S-1.001);
  const ix=x|0,iy=y|0,i=iy*S+ix,fx=x-ix,fy=y-iy;
  return bilinear(a,i,fx,fy);
}
export function makeInk(){
  let u=grid(),v=grid(),uNext=grid(),vNext=grid(),dye=grid(),next=grid();
  let pressure=grid(),pNext=grid();
  const curl=grid(),div=grid(),transport=grid();
  let wet=false,clock=0;
  const streaks=[],first=new Uint8Array(S),end=new Uint8Array(S);
  let painted=false,layer,covered;
  // Each ink palette travels with the plume. Transporting a unit vector
  // alongside dye mass lets the last stop mix seamlessly with the first.
  const layers=new Map(),colour=Array.from({length:4},grid);
  function pigment(tint){
    if(!tint)return null;
    const key=tint.palette??tint;
    if(!layers.has(key))layers.set(key,{key,mass:grid(),x:grid(),y:grid(),temp:[grid(),grid(),grid()]});
    const angle=tint.palette?2*Math.PI*tint.offset/key.colours.length:0;
    return {layer:layers.get(key),x:Math.cos(angle),y:Math.sin(angle)};
  }
  function inject(i,amount,source){
    const total=dye[i]+amount,kept=Math.min(4,total),ratio=kept/total;
    dye[i]=kept;
    if(source){
      const {layer,x,y}=source;
      layer.mass[i]+=amount;layer.x[i]+=amount*x;layer.y[i]+=amount*y;
    }
    if(ratio<1)for(const layer of layers.values()){
      layer.mass[i]*=ratio;layer.x[i]*=ratio;layer.y[i]*=ratio;
    }
  }
  function moveColours(){
    for(const layer of layers.values()){
      const [weight,xPhase,yPhase]=layer.temp;
      let peak=0;
      for(const i of cells){
        if(next[i]<.001||transport[i]<.0001){
          weight[i]=xPhase[i]=yPhase[i]=0;continue;
        }
        const x=i%S-u[i]*DT,y=(i/S|0)-v[i]*DT,ratio=next[i]/transport[i];
        weight[i]=sample(layer.mass,x,y)*ratio;
        xPhase[i]=sample(layer.x,x,y)*ratio;yPhase[i]=sample(layer.y,x,y)*ratio;
        peak=Math.max(peak,weight[i]);
      }
      if(peak<.0001){layers.delete(layer.key);continue;}
      layer.temp=[layer.mass,layer.x,layer.y];
      layer.mass=weight;layer.x=xPhase;layer.y=yPhase;
    }
  }
  function resolveColours(){
    for(const channel of colour)channel.fill(0);
    for(const {key,mass,x,y} of layers.values()){
      for(const i of cells){
        if(mass[i]<.0001)continue;
        const tint=typeof key==='number'?key:colourAt(key,Math.atan2(y[i],x[i])*key.colours.length/(2*Math.PI));
        colour[0][i]+=mass[i];
        for(let k=0;k<3;k++)colour[k+1][i]+=mass[i]*(tint>>(16-8*k)&255)/255;
      }
    }
  }
  function brush(x,y,r,fn){
    x=x/CELL-.5;y=y/CELL-.5;r=Math.max(1.2,r/CELL);
    for(let row=Math.max(1,Math.floor(y-r));row<=Math.min(S-2,y+r);row++){
      for(let col=Math.max(1,Math.floor(x-r));col<=Math.min(S-2,x+r);col++){
        const dx=(col-x)/r,dy=(row-y)/r,w=1-dx*dx-dy*dy;
        if(w>0)fn(row*S+col,dx,dy,w);
      }
    }
  }
  function stir(x,y,dx,dy,size){
    if(!wet)return;
    brush(x,y,21*size,(i,_x,_y,w)=>{
      u[i]=clamp(u[i]+dx*1.75*w,-58,58);v[i]=clamp(v[i]+dy*1.75*w,-58,58);
    });
  }
  function emit(x,y,p,scale,rand,tint=0){
    const source=pigment(tint);
    painted=false;wet=true;
    const r=(6.6+4*p)*scale,lean=rand()-.5;
    // Inject denser dye at the leading cap and leave a narrow, dilute wake.
    brush(x,y,r,(i,dx,dy,w)=>{
      const rib=.78+.22*Math.cos(11*dx+2*dy+lean);
      inject(i,2.1*w*w*rib,source);
      v[i]=clamp(v[i]+(15+13*p)*w,-56,56);u[i]+=lean*5*w;
    });
    for(let k=0;k<3;k++){
      const a=(rand()-.5)*.85, tail=.45+k*.46;
      brush(x+r*(lean*.42+a)*tail,y-r*tail,r*(.53-.1*k),(i,_x,_y,w)=>{
        inject(i,w*w*(.80-k*.18),source);
      });
    }
    // Counter-rotating rolls carry dye out across the cap, then up the sides.
    for(const side of [-1,1]){
      const power=-(12+14*rand())*side;
      brush(x+side*r*(.59+.41*rand()),y+r*(rand()*.6-.12),r*(1.28+rand()*.55),(i,dx,dy,w)=>{
        u[i]=clamp(u[i]-power*dy*w,-58,58);v[i]=clamp(v[i]+power*dx*w,-58,58);
      });
    }
    // Sparse filaments trace the same moving water as the dye. They preserve
    // sub-cell folds that a display-sized density grid would blur away.
    for(let n=0;n<4;n++){
      const side=n%2?1:-1,offset=rand()*.5,arc=.7+rand()*.55,points=[];
      for(let j=0;j<20;j++){
        const k=j/19;
        points.push({x:(x+r*(lean*.28+side*(.14+offset+.42*Math.sin(k*Math.PI*arc)))*k)/CELL,
          y:(y+r*(1.03-2.7*k+.19*Math.sin(k*Math.PI*2+offset)))/CELL});
      }
      if(streaks.length>=96)streaks.shift();
      streaks.push({points,tint,age:0,weight:.55+rand()*.35});
    }
  }
  // Exchange momentum locally. Heavy beads plough a wake, light flecks
  // follow it, and a fixed fibre bends as the plume brushes past.
  function couple(b,dt){
    if(!wet)return;
    const x=b.x/CELL-.5,y=b.y/CELL-.5;
    const density=sample(dye,x,y);
    const speed=Math.hypot(b.vx,b.vy);
    if(density<.002&&speed<3)return;
    const waterX=sample(u,x,y)*CELL,waterY=sample(v,x,y)*CELL;
    const dx=b.vx-waterX,dy=b.vy-waterY;
    const heavy=b.mat===7||b.mat===12||b.mat===3;
    const fibre=b.mat===15,light=b.r<4||b.mat===17;
    const wetness=Math.min(1,density*3);
    if(fibre){
      const heading=Math.atan2(waterY,waterX);
      b.rest+=Math.atan2(Math.sin(heading-b.rest),Math.cos(heading-b.rest))*wetness*.12;
    }else if(b.mat!==11||b.warmth>.02){
      const gain=wetness*dt*(heavy?.85:light?8:3.5);
      b.vx-=dx*gain;b.vy-=dy*gain;
      if(b.mat===6)b.warmth*=1-wetness*dt*.7;
    }
    const lift=b.mat===6||b.mat===13?35:b.mat===2?12:0;
    const drag=(heavy?13:light?1.7:6)*dt/CELL;
    brush(b.x,b.y,Math.max(4,1.6*b.r),(i,ox,oy,w)=>{
      const radial=(dx*ox+dy*oy)*.68;
      u[i]=clamp(u[i]+(dx+ox*radial)*w*drag,-58,58);
      v[i]=clamp(v[i]+(dy+oy*radial-lift)*w*drag,-58,58);
    });
  }
  function share(current){
    if(!wet)return;
    for(let y=2;y<S;y+=5)for(let x=2;x<S;x+=5){
      const i=y*S+x;
      if(dye[i]>.015)current.feed((x+.5)*CELL,(y+.5)*CELL,u[i]*CELL,v[i]*CELL,5,Math.min(.8,dye[i]));
    }
  }
  function advance(dt,flow,current){
    if(!wet)return;
    clock+=dt;if(clock+1e-9<DT)return;clock-=DT;painted=false;
    for(let k=0;k<cells.length;k++){
      const i=cells[k];
      const x=i%S-u[i]*DT,y=(i/S|0)-v[i]*DT;
      uNext[i]=sample(u,x,y)*.993;
      vNext[i]=sample(v,x,y)*.993+DT*29*Math.min(1.55,dye[i]);
      if(current&&dye[i]>.002){
        const f=current.sample((i%S+.5)*CELL,((i/S|0)+.5)*CELL);
        uNext[i]+=(f.x/CELL-uNext[i])*DT*2;
        vNext[i]+=(f.y/CELL-vNext[i])*DT*2;
      }
      if(flow){
        const f=flow.sample((i%S+.5)*CELL,((i/S|0)+.5)*CELL);
        const drag=flow.mode===3?1:flow.mode===2||flow.mode===1?0:.55;
        uNext[i]+=(f.x/CELL-drag*uNext[i])*DT*3.6;
        vNext[i]+=(f.y/CELL-drag*vNext[i])*DT*3.6;
      }
    }
    for(const i of cells)curl[i]=.5*(vNext[i+1]-vNext[i-1]-uNext[i+S]+uNext[i-S]);
    for(let k=0;k<cells.length;k++){
      const i=cells[k];
      const dx=.5*(Math.abs(curl[i+1])-Math.abs(curl[i-1]));
      const dy=.5*(Math.abs(curl[i+S])-Math.abs(curl[i-S]));
      const strength=DT*7*curl[i]/(.08+Math.hypot(dx,dy));
      uNext[i]+=dy*strength;vNext[i]-=dx*strength;
    }
    for(const i of cells)div[i]=.5*(uNext[i+1]-uNext[i-1]+vNext[i+S]-vNext[i-S]);
    for(let pass=0;pass<12;pass++){
      // Traverse the same 12 pressure iterations as contiguous row spans.
      for(let row=0;row<spans.length;row+=2){
        const end=spans[row+1];
        for(let i=spans[row];i<end;i++)
          pNext[i]=(pressure[i-1]+pressure[i+1]+pressure[i-S]+pressure[i+S]-div[i])*.25;
      }
      [pressure,pNext]=[pNext,pressure];
    }
    for(let k=0;k<cells.length;k++){
      const i=cells[k];
      let a=uNext[i]-.5*(pressure[i+1]-pressure[i-1]),b=vNext[i]-.5*(pressure[i+S]-pressure[i-S]);
      const normal=(a*nx[i]+b*ny[i])*wall[i];a-=normal*nx[i];b-=normal*ny[i];
      u[i]=clamp(a,-58,58);v[i]=clamp(b,-58,58);
      transport[i]=sample(dye,i%S-u[i]*DT,(i/S|0)-v[i]*DT);
    }
    let peak=0,mass=0,before=0;
    for(let k=0;k<cells.length;k++){
      const i=cells[k];
      const x=i%S,y=i/S|0,dx=u[i]*DT,dy=v[i]*DT;
      // Forward/backward error correction preserves wisps across many small steps.
      const reverse=sample(transport,x+dx,y+dy);
      const j=(clamp(y-dy,0,S-1.001)|0)*S+(clamp(x-dx,0,S-1.001)|0);
      const lo=Math.min(dye[j],dye[j+1],dye[j+S],dye[j+S+1]);
      const hi=Math.max(dye[j],dye[j+1],dye[j+S],dye[j+S+1]);
      const corrected=clamp(transport[i]+.47*(dye[i]-reverse),lo,hi);
      const nearby=.25*(transport[i-1]+transport[i+1]+transport[i-S]+transport[i+S]);
      next[i]=.9994*(.992*corrected+.008*nearby);peak=Math.max(next[i],peak);mass+=next[i];before+=dye[i];
    }
    const retention=mass?Math.min(1.035,before*.9994/mass):1;
    for(const i of cells)next[i]*=retention;
    if(layers.size)moveColours();
    [dye,next]=[next,dye];wet=peak>.003;
    for(let n=streaks.length-1;n>=0;n--){
      const line=streaks[n];line.age+=DT;
      if(line.age>7){streaks.splice(n,1);continue;}
      for(const p of line.points){
        const a=sample(u,p.x,p.y),b=sample(v,p.x,p.y);
        p.x=clamp(p.x+DT*a,1,S-2);p.y=clamp(p.y+DT*b,1,S-2);
      }
    }
  }
  function paint(height,ids,tints){
    if(!wet)return false;
    // The pressure solver changes the density and fine filaments at
    // 30 Hz. Keep their Natural layer between steps. Projection, light
    // and the independent colour clock still run on every display tick.
    if(layers.size||streaks.some(line=>line.tint))return raster(height,ids,tints);
    if(!painted){
      layer??=new Float32Array(240*240);
      covered??=new Uint8Array(240*240);
      layer.fill(0);covered.fill(0);
      raster(layer,covered,null);
      painted=true;
    }
    // Ink goes first into a clean height field, before any particles.
    height.set(layer);
    for(let i=0;i<covered.length;i++)if(covered[i])ids[i]=5;
    return true;
  }
  function raster(height,ids,tints){
    // A sample can only be as thick as the largest of its four neighbours.
    // Retain one cell of interpolation margin on both sides of each row.
    for(let row=0;row<S;row++){
      let l=0,r=S-1;
      while(l<=r&&dye[row*S+l]<.0019)l++;
      while(l<=r&&dye[row*S+r]<.0019)r--;
      first[row]=Math.max(0,Math.floor((l-.5)*CELL));
      end[row]=r<l?0:Math.min(240,Math.ceil((r+1.5)*CELL));
    }
    if(layers.size)resolveColours();
    for(let y=0;y<240;y++){
      const row=origin[y],start=Math.min(first[row],first[row+1]),stop=Math.max(end[row],end[row+1]);
      for(let x=start;x<stop;x++){
        const index=row*S+origin[x],fx=blend[x],fy=blend[y];
        const density=bilinear(dye,index,fx,fy);
        if(density<.002)continue;
        const i=y*240+x;height[i]=density*3.7;ids[i]=5;
        if(layers.size&&tints){
          const tinted=bilinear(colour[0],index,fx,fy),mix=Math.min(1,tinted/density);
          if(mix>.015){
            let packed=0x1000000;
            for(let k=0;k<3;k++){
              const c=255*bilinear(colour[k+1],index,fx,fy)/tinted;
              packed|=clamp(Math.round(c*mix+[129,81,197][k]*(1-mix)),0,255)<<(16-8*k);
            }
            tints[i]=packed;
          }
        }
      }
    }
    for(const line of streaks){
      const dyeTint=tintNow(line.tint);
      const gain=line.weight*Math.exp(-line.age*.46);
      for(let j=1;j<line.points.length;j++){
        const p=line.points[j-1],q=line.points[j],dx=(q.x-p.x)*CELL,dy=(q.y-p.y)*CELL;
        const length=Math.hypot(dx,dy);
        if(length>16)continue;
        const steps=Math.max(1,Math.ceil(length));
        for(let k=0;k<steps;k++){
          const x=p.x*CELL+.5+dx*k/steps,y=p.y*CELL+.5+dy*k/steps;
          if(x<0||y<0||x>=239||y>=239)continue;
          const ix=x|0,iy=y|0,fx=x-ix,fy=y-iy,i=iy*240+ix;
          const strength=gain*Math.min(1,length)/Math.max(1,length/3);
          height[i]+=strength*(1-fx)*(1-fy);height[i+1]+=strength*fx*(1-fy);
          height[i+240]+=strength*(1-fx)*fy;height[i+241]+=strength*fx*fy;
          ids[i]=ids[i+1]=ids[i+240]=ids[i+241]=5;
          if(dyeTint&&tints)for(const k of [i,i+1,i+240,i+241])if(!tints[k])tints[k]=dyeTint;
        }
      }
    }
    return true;
  }
  return {get wet(){return wet;},share,emit,stir,couple,advance,paint,clear(){
    for(const a of [u,v,uNext,vNext,dye,next,pressure,pNext,curl,div,transport])a.fill(0);
    painted=false;wet=false;clock=0;streaks.length=0;layers.clear();
  }};
}
