// Lit projections use the same source addresses as their coverage pass.
// Resolve each repeated sample once and copy its packed colour and pick
// address together. Branches below work at the full 240 px display size.
import {foldDetail} from './symmetry.js';
import {nearestIndex as round} from './illumination.js';

const {sin,cos,abs,max,min,floor,PI}=Math;
const C=120,S=240,N=S*S,turn=PI*2,rev=N-1;
const wave=Float32Array.from({length:8192},(_,i)=>sin(turn*i/8192));
const pulse=a=>wave[round(a*1303.7972938)&8191];
const crest=a=>wave[round(a*1303.7972938+2048)&8191];
const taper=Float32Array.from({length:4097},(_,i)=>sin(i*PI/4096)**.72);

export function makeOpticalProjection(polar,quadrant,sourcePixel,out){
  const packed=new Uint32Array(out.buffer);
  const n=polar.length,at=new Uint16Array(n),radial=new Float32Array(n),turns=new Float32Array(n);
  // Guard slots on both ends give each radial bin a two-pixel halo.
  const shell=new Uint8Array(N),ink=new Uint8Array(C+4),wet=new Uint8Array(C);
  shell.fill(C);
  const heat=new Float32Array(n);
  for(let i=0;i<n;i++){
    const {x,y,r,a,pixel}=polar[i];
    at[i]=pixel>>2;radial[i]=r;turns[i]=a/turn;
    shell[at[i]]=floor(r);
    heat[i]=1.7*cos(x*.035+y*.02);
  }
  const q=quadrant.length;
  const ix=new Uint16Array(q),across=new Uint16Array(q),rotated=new Uint16Array(q);
  const radius=new Float32Array(q),angle=new Float32Array(q),pos16=new Uint16Array(q);
  for(let j=0;j<q;j++){
    const {x,y,r,a,pixel}=quadrant[j];
    ix[j]=pixel>>2;across[j]=y*S+S-1-x;rotated[j]=x*S+S-1-y;
    radius[j]=r;angle[j]=a/turn;pos16[j]=round(radius[j]*16);
  }
  let data,properties;
  // Keep the exact pick address even in a gap. Resolve the support
  // before computing glints, grain and edge light on a transparent patch.
  function locate(i,sx,sy){
    const x=floor(sx),y=floor(sy);
    if(x<0||x>238||y<0||y>238)return -1;
    const src=y*S+x,j=src*4;
    if(!properties)sourcePixel[i]=src;
    return data[j+3]|data[j+7]|data[j+963]|data[j+967]?j:-1;
  }
  function channel(j,a,b,c,d){
    return data[j]*a+data[j+4]*b+data[j+960]*c+data[j+964]*d;
  }
  // Premultiply before interpolation. Keep fine edges even if three of
  // the four samples are empty, and avoid dividing each channel separately.
  function sample(i,j,sx,sy,gain,red,blue,spark){
    const fx=sx-floor(sx),fy=sy-floor(sy);
    const a=(1-fx)*(1-fy)*data[j+3],b=fx*(1-fy)*data[j+7];
    const c=(1-fx)*fy*data[j+963],d=fx*fy*data[j+967];
    const alpha=a+b+c+d;
    if(alpha<.5)return;
    const p=i*4,k=1/alpha;
    out[p]=channel(j,a,b,c,d)*k*(gain+red)+spark;
    out[p+1]=channel(j+1,a,b,c,d)*k*gain+spark;
    out[p+2]=channel(j+2,a,b,c,d)*k*(gain+blue)+spark;
    out[p+3]=alpha;
  }
  function repeat(i,j){
    packed[j]=packed[rev-i]=packed[rev-j]=packed[i];
    if(!properties)sourcePixel[j]=sourcePixel[rev-i]=sourcePixel[rev-j]=sourcePixel[i];
  }

  const axisX=new Float64Array(16),axisY=new Float64Array(16);
  const cosW=new Float32Array(q),sinW=new Float32Array(q),lobe=new Float32Array(q);
  const twistX=new Float32Array(1921),twistY=new Float32Array(1921);
  let folds=0;
  function kaleidoscope(t,count,h,lace){
    const spin=h.optics?.spin??.27*t,tilt=h.optics?.tilt??.68*t,breathe=h.optics?.breathe??1.3*t;
    // A bilinear footprint is at most sqrt(2) source pixels from
    // the rotated point. Ignore annuli without any contributing samples.
    ink.fill(0);
    for(let i=0;i<N;i++)if(data[i*4+3])ink[shell[i]+2]=1;
    for(let i=0;i<C;i++)wet[i]=ink[i]|ink[i+1]|ink[i+2]|ink[i+3]|ink[i+4];
    const period=turn/count,detail=foldDetail(count);
    if(count!==folds){
      folds=count;
      for(let k=0;k<count;k++){
        axisX[k]=cos(k*period);axisY[k]=sin(k*period);
      }
      for(let j=0;j<q;j++){
        const a=angle[j]*count,w=abs(a-round(a))*period;
        cosW[j]=cos(w);sinW[j]=sin(w);lobe[j]=cos(w*count);
      }
    }
    // Rotation only depends on distance to centre. A 1/16 pixel table
    // removes repeated trigonometry at all the matching radii.
    for(let i=0;i<=1920;i++){
      const phase=spin+(.09+.14*detail)*sin(i*.033/16-tilt);
      twistX[i]=cos(phase);twistY[i]=sin(phase);
    }
    const engage=h.engagement||0,release=h.pulse||0;
    for(let j=0;j<q;j++){
      const r=radius[j],m=lobe[j],pos=pos16[j];
      const bend=(.041+.062*detail)*m+(.026+.06*detail)*pulse(r*.06-breathe+lace*m);
      const d=r*(1+min(1,(C-r)/26)*bend);
      if(d<C&&!wet[floor(d)])continue;
      const x=d*twistX[pos],y=d*twistY[pos],cw=cosW[j],sw=sinW[j];
      let rr=0,gg=0,bb=0,left=1,best=0,pick=0;
      for(let side=1;side>=-1&&left>.01;side-=2){
        const u=x*cw-y*sw*side,v=y*cw+x*sw*side;
        for(let k=0;k<count&&left>.01;k++){
          const sx=119.5+u*axisX[k]-v*axisY[k],sy=119.5+u*axisY[k]+v*axisX[k];
          const px=floor(sx),py=floor(sy);
          if(px<0||py<0||px>238||py>238)continue;
          const off=(py*S+px)*4;
          if(!(data[off+3]|data[off+7]|data[off+963]|data[off+967]))continue;
          const fx=sx-px,fy=sy-py;
          const a=(1-fx)*(1-fy)*data[off+3],b=fx*(1-fy)*data[off+7];
          const c=(1-fx)*fy*data[off+963],e=fx*fy*data[off+967];
          const alpha=a+b+c+e;
          if(alpha<.5)continue;
          const gain=left/255;
          if(alpha*gain>best){best=alpha*gain;pick=round(sy)*S+round(sx);}
          rr+=gain*(data[off]*a+data[off+4]*b+data[off+960]*c+data[off+964]*e);
          gg+=gain*(data[off+1]*a+data[off+5]*b+data[off+961]*c+data[off+965]*e);
          bb+=gain*(data[off+2]*a+data[off+6]*b+data[off+962]*c+data[off+966]*e);
          left-=alpha*gain;
        }
      }
      const opacity=1-left;
      if(!opacity)continue;
      const dest=ix[j],p=dest*4;
      if(properties){
        out[p]=rr/opacity;out[p+1]=gg/opacity;out[p+2]=bb/opacity;
      }else{
        // A raised centre facet meets a darker recessed one. The cut
        // follows the mirrored silhouette exactly, including on a rim turn.
        const roll=crest(.152*r-.81*breathe+2.23*m);
        const cut=max(0,1-abs(roll+.19*m)*8.4);
        const wave=release*max(0,1-abs(r-134*(1-release))/16);
        const seam=max(0,1-abs(m-.89)*12);
        const gloss=8*seam+cut*(18+21*engage)+39*wave*wave;
        const light=.86+.21*m+.17*roll+.25*cut+.26*wave;
        const colour=.12*roll+.085*m;
        out[p]=rr*(light-colour)/opacity+gloss;
        out[p+1]=gg*light/opacity+gloss;
        out[p+2]=bb*(light+colour)/opacity+gloss;
        sourcePixel[dest]=pick;
      }
      out[p+3]=opacity*255;
      repeat(dest,across[j]);
    }
  }

  function prism(t,h,shape){
    const {phase=0,radius:outer=114,inner:base=0}=h.bloom??{};
    const seam=base||outer*.43;
    const shift=phase*8/turn,span=.37+.06*shape.density,release=h.pulse||0;
    for(let j=0;j<q;j++){
      const r=radius[j];
      if(r<base||r>outer)continue;
      const inner=base===0&&r<seam;
      const u=inner?r/seam:(r-seam)/(outer-seam);
      const a=angle[j]*8-shift+(inner?.5:0),petal=a-round(a);
      const width=.06+span*taper[round(u*4096)];
      if(abs(petal)>width)continue;
      const z=petal/width,v=abs(z);
      const sx=shape.cx+.5*shape.width*z,sy=shape.cy+shape.height*(u-.5)*(inner?-1:1);
      const hit=locate(ix[j],sx,sy);
      if(hit<0){repeat(ix[j],rotated[j]);continue;}
      if(properties){sample(ix[j],hit,sx,sy,1,0,0,0);repeat(ix[j],rotated[j]);continue;}
      const vein=max(0,1-v*16),edge=max(0,1-abs(.89-v)*16);
      const fibre=crest(24*z+4*u+1.47*pulse(6*u-t));
      const flow=crest(9*u-v*1.9-t*1.45);
      const flash=release*max(0,1-abs(u-(1-release))*4);
      const gain=.74+.52*(1-v)+.18*flow+.085*fibre+.18*flash;
      const sheen=.17*z+.1*flow;
      const tip=27*vein+51*edge+32*flash*flash;
      sample(ix[j],hit,sx,sy,gain,-sheen,sheen,tip);
      repeat(ix[j],rotated[j]);
    }
  }

  // Build a double-width reflected row. The rest of the pattern repeats
  // every two cells, including when the last cell has no reflected mate.
  function repeatTiles(data,side){
    if(side===S)return;
    for(let row=0;row<S*side;row+=S){
      for(let x=0;x<side;x++)data[row+side+x]=data[row+side-1-x];
      for(let x=2*side;x<S;x*=2)data.copyWithin(row+x,row,row+min(x,S-x));
    }
    for(let y=side;y<2*side;y++){
      const row=(2*side-1-y)*S;
      data.copyWithin(y*S,row,row+S);
    }
    for(let y=2*side;y<S;y*=2)data.copyWithin(y*S,0,min(y,S-y)*S);
  }

  // All supported grids divide 240 evenly. Resolve one cell then copy
  // the repeated reflections. Every copy retains the source hit address.
  function mirrors(t,h){
    const grid=h.grid??2;
    if(!Number.isInteger(grid)||grid<1||S%grid)return;
    const side=S/grid,engage=h.engagement||0;
    const step=S/side;
    for(let y=0;y<side;y++){
      const sy=(y+.5)*step-.5;
      for(let x=0;x<side;x++){
        const sx=(x+.5)*step-.5;
        const hit=locate(y*S+x,sx,sy);
        if(hit<0)continue;
        if(properties){sample(y*S+x,hit,sx,sy,1,0,0,0);continue;}
        const u=(x+.5)/side,v=(y+.5)/side;
        const crease=min(u,v,1-u,1-v);
        const edge=max(0,1-crease*31);
        const z=pulse((u+v)*4.7-t*.8+.51*engage);
        const strip=max(0,1-abs(z-.31)*5.4);
        const glow=.94+.075*z+strip*.19+.13*engage;
        sample(y*S+x,hit,sx,sy,glow,.09*strip,.07*edge,22*edge+11*strip);
      }
    }
    repeatTiles(packed,side);
    if(!properties)repeatTiles(sourcePixel,side);
    // Do not extend a touchable tile beyond the round drawing area.
    for(let y=0;y<S;y++){
      const inset=Math.ceil(C-.5-Math.sqrt(C*C-(y+.5-C)**2));
      const start=y*S,end=start+S;
      packed.fill(0,start,start+inset);packed.fill(0,end-inset,end);
      if(!properties){sourcePixel.fill(0,start,start+inset);sourcePixel.fill(0,end-inset,end);}
    }
  }

  const sway=new Float32Array(S),roll=new Float32Array(S),rise=new Float32Array(S);
  function lamp(t,h){
    const waves=h.waves;
    for(let i=0;i<S;i++){
      sway[i]=3.2*sin(i*.032+(waves?.sway??t*.56));
      roll[i]=4*cos(i*.038-(waves?.roll??t*.52));
      rise[i]=2*sin(i*.04+(waves?.lift??t*.43));
    }
    const release=h.pulse||0;
    for(let j=0;j<n;j++){
      const i=at[j],x=i%S,y=i/S|0;
      const sx=x+sway[y]+heat[j],sy=y+roll[x]+rise[y];
      const hit=locate(i,sx,sy);
      if(hit<0)continue;
      if(properties){sample(i,hit,sx,sy,1,0,0,0);continue;}
      // Rising bands bend around the physical columns. The hot plate
      // below catches the lower rim and cools to violet at the top.
      const phase=roll[x]*.28+rise[y]*.51+heat[j]*.35;
      const reflect=max(0,1-abs(phase-.4)*5.4);
      const depth=y/S;
      const wave=release*max(0,1-abs(y-h.y+138*(1-release))/26);
      const glow=.91+.11*depth+.14*phase+.18*wave;
      sample(i,hit,sx,sy,glow,.17*depth,.14*(1-depth),38*reflect*reflect+23*wave);
    }
  }

  function crystal(t,h,fold,shape,caveTurn,steer,lift){
    const start=caveTurn*fold/turn,shine=(h.waves?.shine??t*.42)+steer*2.5;
    const base=88+32*shape.reach,tipHeight=22+13*shape.density;
    const release=h.pulse||0,engage=h.engagement||0;
    for(let j=0;j<n;j++){
      const sector=turns[j]*fold-start,side=2*(sector-round(sector)),bevel=abs(side);
      const tip=9+tipHeight*bevel+lift*10;
      const depth=(radial[j]-tip)/(base-tip);
      if(depth<0||depth>1)continue;
      const sx=shape.cx+shape.width*(depth-.5),sy=shape.cy+shape.height*(bevel-.5);
      const hit=locate(at[j],sx,sy);
      if(hit<0)continue;
      if(properties){sample(at[j],hit,sx,sy,1,0,0,0);continue;}
      // Three differently oriented planes meet on each ridge. The narrow
      // polished edge catches light first, then passes it into the inclusion.
      const normal=turn*turns[j]-shine+Math.sign(side)*.85;
      const diagonal=depth-bevel;
      const ridge=max(0,1-abs(diagonal)*30);
      const stria=crest(28*depth+5.7*bevel+.77*t);
      const key=crest(normal+(diagonal<0?-.48:.28));
      const cut=max(0,1-abs(bevel-.075)*18);
      const edge=max(0,1-abs(.93-bevel)*27);
      const glint=max(0,1-abs(depth-.28*bevel-.17*key-.41-.18*engage)*17);
      const hot=release*max(0,1-abs(depth-(1-release))*7);
      const gain=(diagonal<0?.68:1.12)+.26*key+.081*stria+.49*ridge+.18*glint+.32*hot;
      const hue=.24*side+.13*key-.15*ridge;
      sample(at[j],hit,sx,sy,gain,.06-hue,.06+hue,49*ridge+24*cut+23*edge+39*hot+30*glint*glint);
    }
  }

  function solar(t,h){
    const phase=h.waves?.flare??t*.4,swell=h.waves?.pulse??t*3.2;
    const release=h.pulse||0,press=h.engagement||0;
    for(let j=0;j<n;j++){
      const i=at[j],x=i%S+.5-C,y=(i/S|0)+.5-C,r=radial[j];
      const az=9*turns[j]*turn+phase;
      const ray=.5+.5*crest(az);
      const ejection=ray*ray*ray*(.5+.5*pulse(swell-r*.026));
      const flare=1-.57*ejection;
      const sx=C+x*flare,sy=C+y*flare;
      const hit=locate(i,sx,sy);
      if(hit<0)continue;
      if(properties){sample(i,hit,sx,sy,1,0,0,0);continue;}
      // Solar prominences rise in nine lobes. A faster thread of light
      // travels outward along each ray as the pointer lifts.
      const filament=crest(az*2.7+2.3*ray+r*.039-swell*.27);
      const stream=max(0,1-abs(.74-filament)*5.6);
      const rim=max(0,1-abs(.74-ray)*13);
      const wave=release*max(0,1-abs(r-148*(1-release))/26);
      const gain=.91+.64*ejection+.12*filament+.22*press*ray+.26*wave;
      sample(i,hit,sx,sy,gain,.21*ray,.15*(1-ray),17*rim+31*stream*ray+43*wave*wave);
    }
  }

  return (source,mode,t,fold,h,coverage,shape,lace,caveTurn,steer,lift)=>{
    packed.fill(0);
    data=source;properties=coverage;
    switch(mode){
      case 0:kaleidoscope(t,fold,h,lace);break;
      case 4:prism(t,h,shape);break;
      case 6:lamp(t,h);break;
      case 7:mirrors(t,h);break;
      case 13:crystal(t,h,fold,shape,caveTurn,steer,lift);break;
      case 14:solar(t,h);break;
    }
    data=null;
  };
}
