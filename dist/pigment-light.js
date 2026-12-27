import {makeBrush,clamp} from './lit-brush.js';
import {blendTint} from './material-colour.js';
import {touchLight} from './illumination.js';

const {sin,cos,max,min,abs,sqrt,exp}=Math;
const film=new Float32Array(1025),reflection=new Float32Array(1025);
const transmission=new Float32Array(2049),opacity=new Float32Array(2049);
for(let i=0;i<=1024;i++){
  const r2=i/1024;
  film[i]=.087*(1-r2)+.74*exp(-((sqrt(r2)-.877)**2)/.0127);
  reflection[i]=.41*exp(-r2/.103);
}
for(let i=0;i<=2048;i++){
  transmission[i]=exp(-i*.59/128);opacity[i]=1-exp(-i*1.48/128);
}

// Film thickness and the lens reflection are invariant under the rotation
// and stretch of the foam ellipsoid. Tabulate both in local coordinates.
export function filmHeight(u,v,r2){
  const d2=(u+.30)**2+(v+.50)**2;
  const glint=(u-.41)**2+(v-.53)**2;
  return film[r2*1024+.5|0]+(d2<.233?reflection[d2*4394|0]:0)+
    (glint<.017?.23*(1-glint/.017):0);
}

// A glitter group can contain hundreds of subpixel cuts. Rasterize just
// their transformed bounds, in the same shared height and coverage fields.
export function cutFoil(height,ids,x,y,r,depth,angle,aspect,shape,tints,tint,pieces){
  const rx=r*aspect,ry=r/aspect,c=cos(angle),s=sin(angle),hex=shape==='hex';
  const w=abs(rx*c)+abs(ry*s)+.8,h=abs(rx*s)+abs(ry*c)+.8;
  const l=max(0,Math.ceil(x-w)),end=min(239,Math.floor(x+w));
  const top=max(0,Math.ceil(y-h)),bot=min(239,Math.floor(y+h)),scale=min(rx,ry);
  const sx=.5*scale/rx,sy=.8660254*scale/ry;
  const face=.8660254*scale+.5;
  for(let v=top;v<=bot;v++){
    const a=(v-y)*s,b=(v-y)*c;
    for(let u=l;u<=end;u++){
      const dx=abs((u-x)*c+a),dy=abs(b-(u-x)*s);
      let value;
      if(hex){
        const m=dx*sx;
        value=face-max(2*m,m+sy*dy);
      }else value=min(rx-dx,ry-dy)+.5;
      if(value<=0)continue;
      const i=v*240+u,k=min(1,value)*depth,old=height[i];
      if(k>old)height[i]=k;
      if(k>old*.42){ids[i]=4;tints[i]=tint;}
      if(pieces&&k>=old)pieces.release(i);
    }
  }
}

// Moss roots merge into a continuous gel. Most neighbours are the same
// material, so avoid the general shape dispatcher for the common case.
export function mossBed(height,ids,x,y,r,depth,angle,aspect,tints,tint,pieces,baseTints){
  const rx=r*aspect,ry=r/aspect,c=cos(angle),s=sin(angle);
  const w=abs(rx*c)+abs(ry*s),h=abs(rx*s)+abs(ry*c);
  const l=max(0,Math.floor(x-w)),end=min(239,Math.ceil(x+w));
  const top=max(0,Math.floor(y-h)),bot=min(239,Math.ceil(y+h));
  const k=1/(depth*1.5),ix=c/rx,iy=s/ry;
  for(let v=top;v<=bot;v++){
    const a=(v-y)*s/rx,b=(v-y)*c/ry;
    for(let u=l;u<=end;u++){
      const dx=(u-x)*ix+a,dy=b-(u-x)*iy;
      const f=1-dx*dx-dy*dy;
      if(f<=0)continue;
      const i=v*240+u,bump=depth*f*f,old=height[i],mat=ids[i];
      height[i]=mat===10?old+bump*(1-old*k):max(old,bump);
      if(old&&(mat===10||mat===5||mat===0||mat===11)&&(mat!==10||tint||tints[i])){
        tints[i]=blendTint(tints[i]||baseTints[mat],tint||baseTints[10],bump/(old+bump));
      }else if(bump>old*.42)tints[i]=tint;
      if(bump>old*.42)ids[i]=10;
      if(pieces&&bump>=old)pieces.release(i);
    }
  }
}

export function makePigmentLight(height,tints,out,ids){
  let time,hand,active;
  const brush=makeBrush(),shimmerX=new Float32Array(240),shimmerY=new Float32Array(240);
  function begin(t,gesture){
    time=t;hand=gesture;
    active=hand.held||hand.pulse>.015||hand.engagement>.015;
    for(let k=0;k<240;k++){
      shimmerX[k]=sin(k*.068+t*.84)+.32*sin(k*.172-t*.32);
      shimmerY[k]=cos(k*.057-t*.69)+.49*cos(k*.143+t*.49);
    }
  }

  function surface(i,x,y,h,mat){
    const j=i*4,tint=tints[i];
    const pulse=active?touchLight(hand,x,y):0;
    const gx=height[i-1]-height[i+1],gy=height[i-240]-height[i+240];
    const drift=.48*shimmerX[x]+.36*shimmerY[y];
    if(mat===4){
      // The face and the sheared edge of a cut pick up opposing strip lights.
      const edge=clamp((abs(gx)+abs(gy))*.21);
      const mirror=clamp(.33-.13*gx-.18*gy+.16*drift);
      const cold=max(0,.17*gx+.11*gy-.19*drift);
      const gain=.72+.36*mirror+.22*pulse;
      const white=mirror*mirror*edge*(8+14*pulse);
      out[j]=(tint>>16&255)*gain+white+cold*1.5;
      out[j+1]=(tint>>8&255)*gain+white+cold*2.5;
      out[j+2]=(tint&255)*gain+white+cold*5.2;
      out[j+3]=255*clamp(h/3);return;
    }
    if(mat===5){
      // Backlight the suspended edges. A grazing view of an overturned fold
      // casts a hot pink line, the cooler adjacent fold reflects cyan.
      const d=min(2048,h*128+.5|0),v=transmission[d];
      const line=clamp((abs(gx)+abs(gy))*.74);
      const veil=clamp(.5+.47*gy+.53*gx-.27*drift+.17*pulse);
      const blue=veil*line,red=(1-veil)*line;
      const silk=max(0,1-abs(v-.41-drift*.16-pulse*.08)*10);
      const speck=silk*silk*(32+51*line);
      const light=speck+59*pulse*line;
      if(tint){
        const k=.39+.59*v+.51*line+.34*pulse;
        const shine=light+v*36+line*18;
        out[j]=(tint>>16&255)*k+shine;
        out[j+1]=(tint>>8&255)*k+shine;
        out[j+2]=(tint&255)*k+shine;
      }else{
        out[j]=33+90*v+147*red+light+43*pulse;
        out[j+1]=8+99*v*v+132*blue+27*red+light;
        out[j+2]=104+144*v+62*line+light+44*drift;
      }
      out[j+3]=255*min(1,opacity[d]+.27*line);return;
    }

    const n=1/sqrt(1+gx*gx+gy*gy),nx=gx*n,ny=gy*n;
    const normal=clamp(.49*n-.53*nx-.68*ny+.11*drift);
    const light=normal*normal,sky=clamp(.38*n+.31*nx+.49*ny);
    const caustic=max(0,1-abs(nx*.55+ny*.82+.34-.28*drift)*4.6);
    if(mat===17){
      // The green face opens onto a thin lavender or copper meniscus.
      const shell=clamp(h*.34),rim=(1-n),tone=clamp(.44+.51*drift+.34*nx);
      const spec=91*light*light+48*caustic*caustic+38*pulse;
      const k=.49+.34*light+.33*shell+.18*pulse;
      if(tint){
        out[j]=(tint>>16&255)*k+spec;
        out[j+1]=(tint>>8&255)*k+spec;
        out[j+2]=(tint&255)*k+spec;
      }else{
        out[j]=(12+153*tone*rim+66*shell*shell)*k+spec;
        out[j+1]=(139+78*shell-71*rim*tone+83*sky)*k+spec;
        out[j+2]=(175+48*shell+65*rim-95*tone)*k+spec;
      }
      out[j+3]=255*clamp(h*.56);return;
    }
    // A rich green transmitted underside remains visible between the leaves.
    const spec=74*caustic*caustic+97*light*light+31*pulse;
    const fill=clamp(h/6),k=.17+.47*light+.34*fill+.18*pulse;
    const base=tint||0x07ab85;
    out[j]=(base>>16&255)*k+spec+light*23;
    out[j+1]=(base>>8&255)*k+spec+sky*43;
    out[j+2]=(base&255)*k+spec+sky*82;
    out[j+3]=255*clamp(h*1.15);
  }

  function glints(bodies){
    brush.start(out,ids,4,null);
    for(const b of bodies)if(b.mat===4){
      const {x,y,phase,angle}=b;
      // The cross follows the turning flake. A touch sweeps a patch of
      // aligned reflections through the bed rather than raising every face.
      const pulse=active?touchLight(hand,x,y):0;
      const v=cos(angle+phase-.91*sin(time*1.54+x*.026+y*.014));
      const intensity=clamp((v-.992)*123+pulse*.91);
      if(intensity<.04)continue;
      const r=b.r*(.82+.93*intensity),a=.35*sin(phase+angle);
      const dx=cos(a)*r,dy=sin(a)*r;
      const col=tints[(y|0)*240+(x|0)]||b.colour||0x9bffff;
      brush.halo(x,y,r*1.17,col,.21*intensity);
      for(let s=-1;s<2;s+=2){
        brush.stroke(x,y,x+dx*s,y+dy*s,.45,.07,col,intensity*.71,0,true);
        brush.stroke(x,y,x-dy*s*.79,y+dx*s*.79,.36,.06,col,intensity*.52,0,true);
      }
      brush.dot(x,y,.68,0xffffff,intensity*.31,true);
    }
  }
  return {surface,begin,glints};
}
