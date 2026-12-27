// Gather colour around the real paint, including translucent films. Empty
// sectors borrow their neighbours' colour, never a fixed eye palette.
const {sin,cos,min,max,PI}=Math,TAU=2*PI,bins=48;
export function makeIrisLight(radius,ux,uy){
  const sectors=new Float32Array(bins*4),mean=new Float32Array(4);
  // Two 16-bit channels keep the original fibre cache size. Warp each
  // bundle before splitting it into finer threads. The collar is anchored
  // to those threads while its radius follows the moving pupil.
  const azimuth=new Float32Array(radius.length),sector=new Uint8Array(radius.length);
  const fibre=new Int16Array(radius.length),collar=new Uint16Array(radius.length);
  function wave(t){
    const x=t-Math.floor(t+.5);
    return x*(8-16*Math.abs(x));
  }
  for(let i=0;i<radius.length;i++){
    const q=radius[i];
    if(q>1){sector[i]=255;continue;}
    azimuth[i]=(Math.atan2(uy[i],ux[i])+PI)*bins/TAU;
    sector[i]=(azimuth[i]|0)*4;
    const t=azimuth[i]/bins;
    const arch=wave(9*t+.15*wave(5*t));
    const tuft=wave(26*t+.21*arch-.52*q);
    const split=t+.0031*tuft+.0017*wave(43*t+.86*q);
    const ray=wave(83*split+.38*q+.055*wave(7*t+2*q));
    const thread=wave(171*split-1.13*q+.18*ray+.085*wave(22*t-3*q));
    fibre[i]=32767*(.32*tuft+.41*ray+.27*thread);
    collar[i]=65535*(.31+.072*arch+.048*wave(17*t+.18*tuft)+.024*tuft+.013*thread);
  }
  function gather(src){
    sectors.fill(0);
    // Preserve the exact Float32 sum order while keeping the four
    // running totals in registers. No pixel contributes outside the dish.
    let red=0,green=0,blue=0,alpha=0;
    for(let i=0,j=0;i<sector.length;i++,j+=4){
      const a=src[j+3],bin=sector[i];
      if(!a||bin===255)continue;
      const w=a/255,r=src[j]*w,g=src[j+1]*w,b=src[j+2]*w;
      sectors[bin]+=r;sectors[bin+1]+=g;sectors[bin+2]+=b;sectors[bin+3]+=w;
      red=Math.fround(red+r);green=Math.fround(green+g);
      blue=Math.fround(blue+b);alpha=Math.fround(alpha+w);
    }
    mean[0]=red;mean[1]=green;mean[2]=blue;mean[3]=alpha;
    if(mean[3]<.1)return false;
    const scale=1/max(1,mean[3]);
    for(let k=0;k<3;k++)mean[k]*=scale;
    const gain=min(2.2,193/max(1,mean[0],mean[1],mean[2]));
    const weight=1+mean[3]/bins*.52;
    for(let b=0;b<sectors.length;b+=4)for(let k=0;k<3;k++)
      sectors[b+k]=gain*(sectors[b+k]+weight*mean[k])/(sectors[b+3]+weight);
    return true;
  }
  function shade(out,src,i,j,u,mode){
    const k=i*4,q=radius[i],a=azimuth[i],b=(a|0)*4,next=(b+4)%sectors.length;
    const mix=a-(a|0),grain=fibre[i]/32767,film=src[j+3]/255;
    // A raised, ruffled collarette casts a shadow into the outer fibres.
    // The thinner inner rim and the ridge both hug a slit as it widens.
    const fold=u-collar[i]/65535;
    const crest=max(0,1-16*Math.abs(fold)),shoulder=max(0,1-7*Math.abs(fold+.036));
    const valley=max(0,1-13*Math.abs(fold-.066));
    const ring=max(0,1-28*Math.abs(u-.060-.011*grain));
    const raised=crest*crest*(1.07+.52*grain)+.37*shoulder+.66*ring;
    const limb=min(1,(1-q)*6.5);
    const cut=.065+.935*limb*limb*(3-2*limb);
    let base,texture,shine=0;
    if(mode===16){
      base=.45+.57*grain+.29*grain*grain+1.08*raised;
      texture=film*(.81+.36*grain);
    }else if(mode===15){
      const caustic=max(0,uy[i]*.75+ux[i]*.54);
      const arc=max(0,1-22*Math.abs(q-.84+.045*ux[i]));
      base=.22+.16*grain+.19*u*u+.38*caustic+arc*caustic+.65*raised;
      shine=caustic*caustic*arc*106+ring*24;
      texture=film*(1.02+.13*grain);
    }else{
      base=.13+.14*grain+.57*raised;
      texture=film*1.06;
    }
    const light=cut*(.87+.23*uy[i]+.06*ux[i])*(1-.51*valley)*(.14+.86*min(1,u*27));
    for(let ch=0;ch<3;ch++){
      const tint=sectors[b+ch]*(1-mix)+sectors[next+ch]*mix;
      out[k+ch]=(base*tint*(1-film*.53)+texture*src[j+ch]+shine)*light;
    }
    out[k+3]=255;
  }
  // Paint only the visible whites and the highlight seen through the pupil.
  // Use the same screen-space coordinates and cubic lid as IrisRaster.h.
  function cornea(data,eye){
    const {x,y,r,hole,width,height,slit}=eye;
    const size=slit?min(5,hole*.38):hole*.203;
    const gx=x-.37*hole+(120-x)*(slit?.028:.081);
    const gy=y-(slit?25:hole*.47)+(120-y)*.078;
    const red=48+.52*mean[0],green=48+.52*mean[1],blue=48+.52*mean[2];
    data.fill(0);
    for(let i=0;i<240;i++){
      const u=i+.5-120,p=u/width;
      if(Math.abs(p)>=1)continue;
      let t=(p+1)*.5;
      for(let n=0;n<3;n++)
        t-=(t*(1.65+t*(1.14-.79*t))-1-p)/(1.65+t*(2.28-2.37*t));
      const h=height*3.96*t*(1-t);
      const dx=i+.5-x,edge=dx*dx-r*r,glint=i+.5-gx;
      const side=.97-.66*p*p;
      const start=max(0,Math.ceil(119.5-h)),end=min(240,Math.ceil(119.5+h));
      for(let j=start;j<end;j++){
        const v=j+.5-120,dy=j+.5-y,k=(j*240+i)*4;
        const outside=edge+dy*dy;
        const lip=h-v,top=h+v;
        if(outside>0){
          // Shadow under the upper lid, a narrow wet edge along the lower.
          const depth=min(1,outside/(r*27));
          const globe=max(.08,side-.43*v*v/14400);
          const light=globe*(.48+.52*depth)*min(1,top*.052)*min(1,lip*.114);
          const wet=max(0,1-.48*(lip-3.4)*(lip-3.4))*min(1,top*.1)*globe*53;
          data[k]=red*light+wet;
          data[k+1]=green*light+wet;
          data[k+2]=blue*light+wet;
        }else{
          const gyDist=j+.5-gy;
          if(Math.abs(glint)>size*2.7||Math.abs(gyDist)>size*1.65)continue;
          const a=(glint+.37*gyDist)/size,b=gyDist/(size*.73);
          const d=a*a+b*b;
          const bead=max(0,1-5*((a-1.58)**2+(b+.52)**2));
          const glow=max(0,1-d*.218);
          const spot=min(1,max(0,2.4-1.94*d)+.32*glow*glow+bead);
          if(spot<=0)continue;
          const light=spot*min(1,top*.25,lip*.25);
          data[k]=233*light;
          data[k+1]=251*light;
          data[k+2]=255*light;
        }
        data[k+3]=255;
      }
    }
  }
  function finish(ctx,eye,mode,g){
    const {r,x,y,hole}=eye;
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    if(mode===5){
      // Seeded groups separate on a tap, then settle into orbit as the lid rises.
      const kick=(g?.eye?.scatter??0)*(g?.scatter??1),t=eye.time;
      const colours=[];
      for(let b=0;b<sectors.length;b+=4)
        colours[b]='rgb('+sectors[b]+' '+sectors[b+1]+' '+sectors[b+2]+')';
      for(let band=0;band<6;band++){
        const n=52+band*13,turn=t*(band%2?-.14:.19)+band*1.43;
        for(let i=0;i<n;i++){
          const a=turn+i*TAU/n,seed=sin(i*78.31+band*11.41);
          const wave=sin(a*7+band+t*1.6);
          const d=hole+3+(r-hole-7)*band/5+2*wave+seed*2+kick*seed*23;
          if(d<hole||d>r)continue;
          const b=(Math.floor((a/TAU+.5)*bins)%bins+bins)%bins*4;
          const l=.62+.48*seed+.18*wave;
          ctx.fillStyle=colours[b];ctx.globalAlpha=max(0,min(1,l));
          ctx.beginPath();ctx.arc(d*cos(a),d*sin(a),.72+.47*seed,0,TAU);ctx.fill();
        }
      }
    }else{
      // Reflections move less than the pupil, as if on the outer cornea.
      const glass=mode===15;
      ctx.translate((120-x)*.45,(120-y)*.45);
      const bloom=ctx.createRadialGradient(-.34*r,-.46*r,1,-.34*r,-.46*r,r*.62);
      bloom.addColorStop(0,glass?'#eefaff70':'#eefaff3a');bloom.addColorStop(1,'#ffffff00');
      ctx.fillStyle=bloom;ctx.fillRect(-r,-r,2*r,2*r);
      ctx.lineCap='round';
      function arc(rad,start,end,width,alpha){
        ctx.strokeStyle='rgba(236,251,255,'+alpha+')';ctx.lineWidth=width;
        ctx.beginPath();ctx.arc(0,0,r*rad,start,end);ctx.stroke();
      }
      if(glass){
        arc(.93,3.38,4.99,1.35,.83);arc(.93,5.07,5.27,1,.64);
        arc(.96,.12,1.51,2.1,.66);arc(.73,3.67,4.18,6,.4);
      }
      ctx.fillStyle='#ffffffd9';ctx.beginPath();
      ctx.ellipse(-.33*r,-.43*r,r*.115,r*.053,-.63,0,TAU);ctx.fill();
      ctx.beginPath();ctx.arc(-.16*r,-.52*r,r*.028,0,TAU);ctx.fill();
    }
    ctx.restore();
  }
  function lids(ctx,eye,mode){
    const w=eye.width,h=eye.height;
    ctx.save();ctx.translate(120,120);
    ctx.strokeStyle='rgb('+mean[0]+' '+mean[1]+' '+mean[2]+')';
    for(const side of [-1,1]){
      ctx.beginPath();ctx.moveTo(-w,0);
      ctx.bezierCurveTo(-w*.45,side*h*1.32,w*.48,side*h*1.32,w,0);
      if(mode===5){ctx.setLineDash([.25,3.4]);ctx.lineCap='round';}
      ctx.globalAlpha=.16;ctx.lineWidth=mode===5?4:5;ctx.stroke();
      ctx.globalAlpha=mode===16?.48:.85;ctx.lineWidth=mode===5?1.55:1.05;ctx.stroke();
    }
    ctx.restore();
  }
  return {gather,shade,cornea,finish,lids,sectors,mean};
}
