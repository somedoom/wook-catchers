// Small, anti-aliased brush primitives for the 240 px dish. Work directly
// in straight RGBA so each hairline carries its real coverage to touchback.
// Positions and widths stay fractional all the way to the sample.
const {max,min,abs,sqrt,floor}=Math;
export const clamp=x=>max(0,min(1,x));
export function mix(a,b,t){
  const r=a>>16&255,g=a>>8&255,j=a&255;
  return ((r+((b>>16&255)-r)*t+.5)<<16) |
         ((g+((b>>8&255)-g)*t+.5)<<8) | ((j+((b&255)-j)*t+.5)|0);
}
export function shade(c,weight,lift=0){
  return (min(255,(c>>16&255)*weight+lift)<<16)|
         (min(255,(c>>8&255)*weight+lift)<<8)|(min(255,(c&255)*weight+lift)|0);
}
const S=240;
const littleEndian=new Uint8Array(Uint32Array.of(1).buffer)[0]===1;
export function makeBrush(){
  let rgba,ids,material,pieces,packed;
  function start(pixels,names,mat,owners){
    if(rgba!==pixels&&littleEndian)packed=new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.length/4);
    rgba=pixels;ids=names;material=mat;pieces=owners;
  }

  function cover(i,r,g,b,a){
    if(a<.001)return;
    const j=i<<2;
    if(pieces)pieces.cover(i,a*255);
    const old=rgba[j+3];
    if(!old||a>.998){
      ids[i]=material;
      rgba[j]=r;rgba[j+1]=g;rgba[j+2]=b;rgba[j+3]=a*255;
      return;
    }
    const left=old*(1-a),opacity=255*a+left;
    if(255*a>left*.45)ids[i]=material;
    const k=255*a/opacity;
    rgba[j]+=k*(r-rgba[j]);
    rgba[j+1]+=k*(g-rgba[j+1]);
    rgba[j+2]+=k*(b-rgba[j+2]);
    rgba[j+3]=opacity;
  }

  // Make additive light visible on dark paint while keeping an alpha
  // silhouette when the filament crosses another material or open water.
  function light(i,r,g,b,a){
    if(a<.001)return;
    const j=i<<2,old=rgba[j+3];
    if(a*255>old*.45)ids[i]=material;
    if(pieces)pieces.cover(i,a*255);
    if(!old){
      rgba[j]=r;rgba[j+1]=g;rgba[j+2]=b;rgba[j+3]=a*255;
      return;
    }
    const alpha=old+a*(255-old),inv=1/alpha;
    const gain=(255*a)*inv,base=old*inv,mask=base*a/255;
    if(littleEndian){
      const prev=packed[i];
      packed[i]=min(255,.5+(prev&255)*(base-mask*r)+gain*r)|
         min(255,.5+(prev>>8&255)*(base-mask*g)+gain*g)<<8|
         min(255,.5+(prev>>16&255)*(base-mask*b)+gain*b)<<16|
         (alpha+.5)<<24;
      return;
    }
    rgba[j]=rgba[j]*(base-mask*r)+gain*r;
    rgba[j+1]=rgba[j+1]*(base-mask*g)+gain*g;
    rgba[j+2]=rgba[j+2]*(base-mask*b)+gain*b;
    rgba[j+3]=alpha;
  }
  function halo(x,y,r,c,a){
    if(!(r>0))return;
    a=min(1,a);
    const red=c>>16&255,green=c>>8&255,blue=c&255;
    const x0=max(0,floor(x-r)),x1=min(239,floor(x+r));
    const y0=max(0,floor(y-r)),y1=min(239,floor(y+r));
    const inv=1/(r*r);
    // A sample contributing less than half a byte rounds to transparent.
    const minimum=Math.cbrt(.5/(255*a));
    for(let v=y0;v<=y1;v++){
      const slice=1-(v+.5-y)**2*inv;
      if(slice<minimum)continue;
      const reach=r*sqrt(slice-minimum);
      const start=max(x0,floor(x-reach)),end=min(x1,floor(x+reach));
      for(let u=start;u<=end;u++){
        const energy=slice-(u+.5-x)**2*inv;
        if(energy<minimum)continue;
        const i=v*S+u,j=i*4,alpha=a*energy*energy*energy;
        if(!pieces&&!rgba[j+3]){
          ids[i]=material;
          rgba[j]=red;rgba[j+1]=green;rgba[j+2]=blue;rgba[j+3]=alpha*255;
        }else light(i,red,green,blue,alpha);
      }
    }
  }
  function dot(x,y,r,c,a=1,bright=false){
    const red=c>>16&255,green=c>>8&255,blue=c&255;
    const x0=max(0,floor(x-r-.5)),x1=min(239,floor(x+r+.5));
    const y0=max(0,floor(y-r-.5)),y1=min(239,floor(y+r+.5));
    const limit=(r+.5)**2;
    for(let v=y0;v<=y1;v++){
      const q=(v+.5-y)**2;
      for(let u=x0;u<=x1;u++){
        const l=(u+.5-x)**2+q;
        if(l>=limit)continue;
        const alpha=min(1,2*r,r+.5-sqrt(l))*a;
        if(bright)light(v*S+u,red,green,blue,alpha);
        else cover(v*S+u,red,green,blue,alpha);
      }
    }
  }
  function pearl(x,y,r,c,a=1){
    const red=c>>16&255,green=c>>8&255,blue=c&255;
    const x0=max(0,floor(x-r-.5)),x1=min(239,floor(x+r+.5));
    const y0=max(0,floor(y-r-.5)),y1=min(239,floor(y+r+.5));
    const limit=(r+.5)**2,inv=1/max(.65,r);
    for(let v=y0;v<=y1;v++){
      const dy=v+.5-y;
      for(let u=x0;u<=x1;u++){
        const dx=u+.5-x,l=dx*dx+dy*dy;
        if(l>=limit)continue;
        const d=sqrt(l),alpha=min(1,2*r,r+.5-d)*a;
        const nx=dx*inv,ny=dy*inv;
        const bead=max(0,1-3.8*((nx+.27)**2+(ny+.31)**2));
        const rim=max(0,1-abs(d*inv-.78)*4);
        const gain=.72-.26*ny-.17*nx+.41*rim;
        const spec=bead*bead*185+rim*42;
        cover(v*S+u,red*gain+spec,green*gain+spec,blue*gain+spec,alpha);
      }
    }
  }

  // A tapered leaf and its raised vein in one sample. Bend the centre
  // around a shallow arc so tips fan away from the anchored stem.
  function leaf(x,y,ex,ey,w,colour,vein){
    const dx=ex-x,dy=ey-y,length=sqrt(dx*dx+dy*dy)||1;
    const u=dx/length,v=dy/length;
    const r=colour>>16&255,g=colour>>8&255,b=colour&255;
    const vr=vein>>16&255,vg=vein>>8&255,vb=vein&255;
    const reach=w*1.4+.5;
    const x0=max(0,floor(min(x,ex)-reach)),x1=min(239,floor(max(x,ex)+reach));
    const y0=max(0,floor(min(y,ey)-reach)),y1=min(239,floor(max(y,ey)+reach));
    for(let py=y0;py<=y1;py++){
      const oy=py+.5-y;
      for(let px=x0;px<=x1;px++){
        const ox=px+.5-x,t=(ox*u+oy*v)/length;
        if(t<0||t>1)continue;
        const arch=4*t*(1-t),k=w*(.19+.81*arch);
        const across=oy*u-ox*v+w*.34*arch,d=abs(across);
        if(d>k+.5)continue;
        const gain=.99-.48*across/k-.29*d/k;
        const line=max(0,.72-abs(across+.17*k))*arch;
        cover(py*S+px,r*gain+vr*line,g*gain+vg*line,b*gain+vb*line,min(1,k+.5-d));
      }
    }
  }

  // A subpixel filament reaches at most two samples across. Integrate
  // the true fractional length of its first and last pixels as well.
  function filament(x,y,dx,dy,w,r,c,a){
    const steep=abs(dy)>abs(dx);
    let start=steep?y:x,other=steep?x:y,length=steep?dy:dx,rise=steep?dx:dy;
    if(length<0){
      start+=length;other+=rise;length=-length;rise=-rise;
      const t=r;r=w;w=t;
    }
    const end=start+length,slope=rise/length,step=steep?1:S;
    const red=c>>16&255,green=c>>8&255,blue=c&255;
    const gain=2*a*sqrt(1+slope*slope);
    for(let i=max(0,floor(start));i<=min(239,floor(end));i++){
      const f=i+.5-start,offset=other+slope*f-.5,base=floor(offset);
      if(base<0||base>=239)continue;
      const frac=offset-base,b=(steep?i*S+base:base*S+i);
      const alpha=min(1,gain*(w+(r-w)*clamp(f/length))*min(1,length,i+1-start,end-i));
      light(b,red,green,blue,alpha*(1-frac));
      light(b+step,red,green,blue,alpha*frac);
    }
  }

  // A tapered round stroke. A short major-axis span on each row prevents
  // diagonal strokes from scanning their entire bounding rectangle.
  function stroke(x,y,ex,ey,w,r,c,a=1,relief=0,bright=false){
    const dx=ex-x,dy=ey-y,extent=max(w,r)+.5;
    const f=dx*dx+dy*dy,inv=f>1e-6?1/f:0;
    if(bright&&extent<=1.05&&f>.2)return filament(x,y,dx,dy,w,r,c,a);
    const red=c>>16&255,green=c>>8&255,blue=c&255;
    const x0=max(0,floor(min(x,ex)-extent)),x1=min(239,floor(max(x,ex)+extent));
    const y0=max(0,floor(min(y,ey)-extent)),y1=min(239,floor(max(y,ey)+extent));
    const slope=abs(dy)>extent*2?dx/dy:0,reach=extent*(1+abs(slope));
    for(let v=y0;v<=y1;v++){
      const py=v+.5-y,cx=x+py*slope;
      const start=slope?max(x0,floor(cx-reach)):x0,end=slope?min(x1,floor(cx+reach)):x1;
      for(let u=start;u<=end;u++){
        const px=u+.5-x,t=clamp((px*dx+py*dy)*inv),rad=w+t*(r-w);
        const ox=px-t*dx,oy=py-t*dy,d2=ox*ox+oy*oy;
        if(d2>=(rad+.5)**2)continue;
        const d=sqrt(d2),alpha=min(1,2*rad,rad+.5-d)*a;
        if(bright)light(v*S+u,red,green,blue,alpha);
        else if(relief){
          const ir=1/max(.75,rad),lit=(.53*ox+.79*oy)*ir;
          const gain=1-relief*(.5*lit+.34*d*ir);
          const gloss=relief*max(0,1-abs(lit+.28)*2.8)*68;
          cover(v*S+u,red*gain+gloss,green*gain+gloss,blue*gain+gloss,alpha);
        }else cover(v*S+u,red,green,blue,alpha);
      }
    }
  }
  // A narrow luminous core inside a softer filament. Evaluate one signed
  // distance and composite both contributions at once in straight alpha.
  function cord(x,y,ex,ey,w,outer,inner,glow,power){
    const dx=ex-x,dy=ey-y,inv=1/max(1e-6,dx*dx+dy*dy);
    const edge=w+.5,core=.32*w+.5;
    const x0=max(0,Math.ceil(min(x,ex)-edge-.5)),x1=min(239,floor(max(x,ex)+edge-.5));
    const y0=max(0,Math.ceil(min(y,ey)-edge-.5)),y1=min(239,floor(max(y,ey)+edge-.5));
    const r=outer>>16&255,g=outer>>8&255,b=outer&255;
    const ir=inner>>16&255,ig=inner>>8&255,ib=inner&255;
    for(let v=y0;v<=y1;v++){
      const py=v+.5-y;
      for(let u=x0;u<=x1;u++){
        const px=u+.5-x,t=clamp((px*dx+py*dy)*inv);
        const ox=px-t*dx,oy=py-t*dy,d2=ox*ox+oy*oy;
        if(d2>=edge*edge)continue;
        const d=sqrt(d2),a=min(1,edge-d)*glow;
        const c=max(0,min(1,.64*w,core-d))*power;
        if(!c)light(v*S+u,r,g,b,a);
        else{
          const alpha=a+c-a*c,k=1/alpha,q=a*c/255;
          light(v*S+u,(r*a+ir*c-r*ir*q)*k,(g*a+ig*c-g*ig*q)*k,(b*a+ib*c-b*ib*q)*k,alpha);
        }
      }
    }
  }
  return {start,dot,pearl,stroke,leaf,halo,cover,light,cord};
}
