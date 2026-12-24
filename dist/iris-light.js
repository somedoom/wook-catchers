// Gather colour around the real paint, including translucent films. Empty
// sectors borrow their neighbours' colour, never a fixed eye palette.
const {sin,cos,min,max,PI}=Math,TAU=2*PI,bins=48;
export function makeIrisLight(radius,ux,uy){
  const sectors=new Float32Array(bins*4),mean=new Float32Array(4);
  const azimuth=new Float32Array(radius.length),fibre=new Float32Array(radius.length);
  for(let i=0;i<radius.length;i++){
    const a=Math.atan2(uy[i],ux[i]),q=radius[i];
    azimuth[i]=(a+PI)*bins/TAU;
    // Nested fine fibres and broader branching bundles belonging to the iris.
    const branch=a+.012*sin(a*23+q*6)+.006*sin(a*39-q*12);
    fibre[i]=.45*sin(branch*91+q*4)+.32*cos(branch*177-q*7)+.23*sin(a*43+q*2);
  }
  function gather(src){
    sectors.fill(0);mean.fill(0);
    for(let i=0;i<radius.length;i++){
      const j=4*i;
      if(!src[j+3]||radius[i]>1)continue;
      const w=src[j+3]/255,bin=(azimuth[i]|0)*4;
      for(let k=0;k<3;k++){
        const value=src[j+k]*w;
        sectors[bin+k]+=value;mean[k]+=value;
      }
      sectors[bin+3]+=w;mean[3]+=w;
    }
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
    const mix=a-(a|0),grain=fibre[i],film=src[j+3]/255;
    // Both vignette powers use the same radius. Avoid two general
    // exponentiations for each of the roughly 45,000 lit lens samples.
    const q2=q*q,q6=q2*q2*q2,q14=q6*q6*q2;
    let base,texture,shine=0;
    if(mode===16){
      const tufts=sin(16*u+grain*2.6+a*.65);
      const rim=max(0,1-12*u);
      base=(.49+.43*grain+.15*tufts)*(1-.65*q6)+rim*.59;
      texture=film*(.96+.34*grain);
    }else if(mode===15){
      const caustic=max(0,uy[i]*.75+ux[i]*.54);
      const arc=max(0,1-22*Math.abs(q-.87+.045*ux[i]));
      base=.13+.12*grain+.32*u*u+.40*caustic+arc*caustic;
      shine=caustic*caustic*arc*106+max(0,1-25*u)*65;
      texture=film*1.10;
    }else{
      base=.11+.09*grain;
      texture=film*1.08;
    }
    const light=(1-.64*q14)*(.96-.18*uy[i]);
    for(let ch=0;ch<3;ch++){
      const tint=sectors[b+ch]*(1-mix)+sectors[next+ch]*mix;
      out[k+ch]=(base*tint*(1-film*.64)+texture*src[j+ch]+shine)*light;
    }
    out[k+3]=255;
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
  return {gather,shade,finish,lids};
}
