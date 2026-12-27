// The two contact points of a loose grain define a tiny convex capsule.
// Reuse one display-sized surface through live motion, replay and returns.
const {min,max,abs,sin,cos,sqrt,round,floor}=Math;
const size=240,tile=5,fields=7;
export function makeGrainLight(){
  const image=new ImageData(size,size);
  const out=image.data,words=new Uint32Array(out.buffer);
  function frozen(i,pixels,x,y,opacity){
    const x0=round(x-2.5),y0=round(y-2.5),start=i*tile*tile*4;
    for(let dy=0;dy<tile;dy++){
      const iy=y0+dy;
      if(iy<0||iy>=size)continue;
      for(let dx=0;dx<tile;dx++){
        const ix=x0+dx;
        if(ix<0||ix>=size)continue;
        const source=start+(dy*tile+dx)*4,j=(iy*size+ix)*4;
        const a=opacity*pixels[source+3]/255;
        out[j]+=(pixels[source]-out[j])*a;
        out[j+1]+=(pixels[source+1]-out[j+1])*a;
        out[j+2]+=(pixels[source+2]-out[j+2])*a;
      }
    }
  }
  return (ctx,bank,points,gravity,hidden)=>{
    words.fill(0xff000000);
    const gx=gravity?.x||0,gy=gravity?.y||0;
    for(let j=0,i=0;j<points.length;j+=fields,i++){
      const g=bank.seeds[i],x=points[j],y=points[j+1],angle=points[j+2];
      const loose=points[j+3],scale=points[j+6];
      if(scale<.01||g.film&&hidden?.has(g.film))continue;
      if(loose<1)frozen(i,bank.frozen,x,y,1-loose);
      if(loose<=0)continue;
      const c=cos(angle),s=sin(angle),r=g.r*scale,span=g.half*scale;
      const w=abs(span*c)+r+.5,h=abs(span*s)+r+.5;
      const x0=max(0,floor(x-w)),x1=min(239,floor(x+w));
      const y0=max(0,floor(y-h)),y1=min(239,floor(y+h));
      const speed=min(1,(abs(points[j+4])+abs(points[j+5]))*.007);
      const tilt=.53*c+.79*s+.18*(gx*c+gy*s);
      const glint=max(0,1-abs(tilt-.31)*4.5);
      const sheen=(glint*glint*48+33*speed)*g.alpha;
      const alpha=(.44+.56*g.alpha)*loose,inv=1/max(.3,r);
      for(let py=y0;py<=y1;py++){
        const dy=py+.5-y;
        for(let px=x0;px<=x1;px++){
          const dx=px+.5-x;
          const position=min(span,max(-span,dx*c+dy*s));
          const ox=dx-c*position,oy=dy-s*position;
          const d=sqrt(ox*ox+oy*oy);
          if(d>=r+.5)continue;
          const coverage=min(1,r+.5-d)*alpha;
          const light=(ox*.48+oy*.76)*inv;
          const facet=max(0,1-abs(light+.31)*2.8);
          const rim=max(0,1-abs(d*inv-.76)*4);
          const gain=.94-.44*light-.16*d*inv+.13*rim;
          const spec=(41+sheen)*facet*facet+13*rim;
          const k=(py*240+px)*4;
          out[k]+=(g.red*gain+spec-out[k])*coverage;
          out[k+1]+=(g.green*gain+spec-out[k+1])*coverage;
          out[k+2]+=(g.blue*gain+spec-out[k+2])*coverage;
        }
      }
    }
    ctx.putImageData(image,0,0);
  };
}
