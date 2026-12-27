// Ripple drop kernel and height/velocity integration adapted from Evan Wallace,
// WebGL Water (2011, MIT). See water-license.txt.
// A damped height-field wave with a reflecting circular wall and a separate
// rotating current. Rendering and material transport sample the same fields.
const S=80, CELL=240/S, N=S*S, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wet=new Uint8Array(N),cells=[],adjacent=new Int32Array(N*4);
for(let i=0;i<N;i++){
  const x=i%S+.5-S/2,y=(i/S|0)+.5-S/2;
  if(x*x+y*y<(S/2-.5)**2){wet[i]=1;cells.push(i);}
}
for(const i of cells)[i-1,i+1,i-S,i+S].forEach((j,k)=>adjacent[4*i+k]=wet[j]?j:i);
export function makeWater(){
  let mode=0,h=new Float32Array(N),next=new Float32Array(N);
  const vertical=new Float32Array(N);
  const gradX=new Float32Array(N),gradY=new Float32Array(N),velocity={x:0,y:0},raw={x:0,y:0};
  let coreX=120,coreY=120,spin=1,drive=1,clock=0,lastSplash=-1,moveCore=false,lastContact=null,pulling=0;
  const tracers=Array.from({length:96},(_,i)=>{
    const a=i*2.39996323,r=8+108*Math.sqrt((i+.5)/96);
    return {startX:120+r*Math.cos(a),startY:120+r*Math.sin(a),trail:new Float32Array(30)};
  });
  let head=0;
  let surface,context,image;
  const rebounds=[];
  function enter(value){
    mode=value;coreX=coreY=120;spin=drive=1;clock=0;lastSplash=-1;moveCore=false;lastContact=null;pulling=0;head=0;
    rebounds.length=0;h.fill(0);vertical.fill(0);next.fill(0);gradX.fill(0);gradY.fill(0);
    for(const p of tracers)for(let j=0;j<30;j+=2){p.trail[j]=p.startX;p.trail[j+1]=p.startY;}
  }
  function touch(p,previous,pressure,scale,start){
    const dx=previous?p.x-previous.x:0,dy=previous?p.y-previous.y:0;
    if(mode===3){
      const rx=p.x-coreX,ry=p.y-coreY,r=Math.hypot(rx,ry);
      if(start)moveCore=r<16;
      if(previous){
        pulling=Math.min(1,pulling+Math.hypot(dx,dy)*.022);
        if(moveCore){
          const d=Math.hypot(p.x-120,p.y-120),k=Math.min(1,78/Math.max(1,d));
          coreX=120+(p.x-120)*k;coreY=120+(p.y-120)*k;
        }else drive=clamp(drive+(rx*dy-ry*dx)/Math.max(36,r)*.034,-2.7,2.7);
      }
      return;
    }
    if(mode!==2||(!start&&clock-lastSplash<(previous?.055:.32)))return;
    lastSplash=clock;
    const cx=p.x/CELL-.5,cy=p.y/CELL-.5,r=(3.5+1.2*pressure)*Math.sqrt(scale);
    const impulse=(start?1:previous?.55:.36)*(.65+.55*pressure);
    if(previous&&lastContact)displace(lastContact.x,lastContact.y,r,-impulse*.65);
    displace(cx,cy,r,impulse);
    lastContact={x:cx,y:cy};
    if(start){
      if(rebounds.length>=20)rebounds.splice(0,2);
      rebounds.push({cx,cy,r,power:-.66*impulse,at:clock+.14},{cx,cy,r:r*.8,power:.30*impulse,at:clock+.28});
    }
  }
  function displace(cx,cy,r,impulse){
    for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(S-1,cy+r);y++)for(let x=Math.max(0,Math.floor(cx-r));x<=Math.min(S-1,cx+r);x++){
      const i=y*S+x,q=((x-cx)**2+(y-cy)**2)/(r*r);
      if(wet[i]&&q<1){
        const cap=.5+.5*Math.cos(Math.PI*Math.sqrt(q));
        h[i]=clamp(h[i]-impulse*cap*3.2,-8,8);
      }
    }
  }
  // Lamb–Oseen azimuthal profile, evaluated through its finite centre limit.
  // https://doi.org/10.1007/s00348-012-1435-9
  function angular(r){
    const q=(r/55)**2;
    return spin*3.35*(q<1e-6?1:-Math.expm1(-q)/q);
  }
  function step(dt){
    clock+=dt;
    if(mode===3){
      spin+=(drive-spin)*(1-Math.exp(-dt*6));
      drive+=(Math.sign(drive||1)*.94-drive)*(1-Math.exp(-dt*.35));
      pulling*=Math.exp(-dt*1.1);
      const last=head;head=(head+2)%30;
      for(const p of tracers){
        const x=p.trail[last],y=p.trail[last+1],v=sample(x,y);
        sample(x+v.x*dt*.5,y+v.y*dt*.5,v);
        p.trail[head]=x+v.x*dt;p.trail[head+1]=y+v.y*dt;
      }
      return;
    }
    if(mode!==2)return;
    for(let j=rebounds.length-1;j>=0;j--){
      const wave=rebounds[j];
      if(clock>=wave.at){displace(wave.cx,wave.cy,wave.r,wave.power);rebounds.splice(j,1);}
    }
    const courant=(95*dt/CELL)**2;
    for(const i of cells){
      const j=i*4,l=h[adjacent[j]],r=h[adjacent[j+1]],t=h[adjacent[j+2]],b=h[adjacent[j+3]];
      const mean=(l+r+t+b)*.25;
      vertical[i]=(vertical[i]+4*courant*(mean-h[i]))*.985;
      next[i]=h[i]+vertical[i];
      gradX[i]=(r-l)*.5;gradY[i]=(b-t)*.5;
    }
    [h,next]=[next,h];
  }
  function sample(x,y,out=raw){
    if(mode===3){
      const dx=x-coreX,dy=y-coreY,r=Math.hypot(dx,dy),omega=angular(r);
      const sink=-.38*pulling*Math.abs(spin)*(r-17)/Math.max(12,r);
      out.x=-dy*omega+dx*sink;out.y=dx*omega+dy*sink;
      const bx=x-120,by=y-120,edge=Math.hypot(bx,by);
      if(edge>108){
        const outward=Math.max(0,(out.x*bx+out.y*by)/(edge*edge))*Math.min(1,(edge-108)/10);
        out.x-=bx*outward;out.y-=by*outward;
      }
    }else{
      const gx=clamp(x/CELL-.5,0,S-1.001),gy=clamp(y/CELL-.5,0,S-1.001);
      const ix=gx|0,iy=gy|0,fx=gx-ix,fy=gy-iy,i=iy*S+ix;
      const a=(1-fx)*(1-fy),b=fx*(1-fy),c=(1-fx)*fy,d=fx*fy;
      out.x=-105*(gradX[i]*a+gradX[i+1]*b+gradX[i+S]*c+gradX[i+S+1]*d);
      out.y=-105*(gradY[i]*a+gradY[i+1]*b+gradY[i+S]*c+gradY[i+S+1]*d);
    }
    return out;
  }
  function push(body,dt,response){
    const f=sample(body.x,body.y,velocity),gain=1-Math.exp(-response*dt);
    if(mode===3){
      // Turn momentum with the local streamline. Tangential drag alone
      // sends the slowest responders straight out of a tight bend.
      const x=body.x-coreX,y=body.y-coreY,r2=x*x+y*y;
      const turn=clamp((x*body.vy-y*body.vx)/Math.max(196,r2),-8,8)*dt*.91;
      const c=Math.cos(turn),s=Math.sin(turn),vx=body.vx*c-body.vy*s,vy=body.vy*c+body.vx*s;
      body.vx=vx+(f.x-vx)*gain;body.vy=vy+(f.y-vy)*gain;
    }
    else{body.vx+=f.x*gain*2.6;body.vy+=f.y*gain*2.6;}
  }
  function draw(c){
    if(mode===3){
      const glow=c.createRadialGradient(coreX,coreY,3,coreX,coreY,164);
      glow.addColorStop(0,'#080714');glow.addColorStop(.36,'#24183a');glow.addColorStop(1,'#100e20');
      c.fillStyle=glow;c.fillRect(0,0,240,240);c.lineCap='round';
      tracers.forEach((p,i)=>{
        c.beginPath();
        for(let k=0;k<15;k++){const j=(head+2+k*2)%30;c.lineTo(p.trail[j],p.trail[j+1]);}
        c.lineWidth=.45+(i%3)*.28;c.strokeStyle=['#9985bd68','#71a3b657','#e6a49958'][i%3];c.stroke();
      });
    }else{
      if(!surface){surface=document.createElement('canvas');surface.width=surface.height=S;context=surface.getContext('2d');image=context.createImageData(S,S);}
      for(const i of cells){
        const slope=clamp(gradX[i]*.56+gradY[i]*.83,-1.25,1.25),crest=Math.max(0,-slope),depth=Math.max(0,slope);
        const rim=Math.min(1,Math.hypot(gradX[i],gradY[i])*1.6);
        const j=i*4;image.data[j]=10+crest*185+rim*28-depth*8;image.data[j+1]=27+crest*205+rim*60-depth*23;
        image.data[j+2]=38+crest*189+rim*64-depth*26;image.data[j+3]=255;
      }
      context.putImageData(image,0,0);c.fillStyle='#080e17';c.fillRect(0,0,240,240);c.imageSmoothingQuality='high';c.drawImage(surface,0,0,240,240);
    }
  }
  function vortexState(){return [coreX,coreY,spin,drive,pulling,Number(moveCore)];}
  return {enter,touch,step,sample,push,draw,vortexState,get mode(){return mode;}};
}
