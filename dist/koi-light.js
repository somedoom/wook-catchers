import {koi} from './reef.js';
import {tintNow} from './material-colour.js';
import {makeBrush,clamp} from './lit-brush.js';
import {touchLight} from './illumination.js';

const {sin,cos,min,max,floor,round,abs}=Math;
const sample=3,width=42*sample,height=24*sample;
// Keep each individual coat, its cropped spots and all the rays of both
// fins. Movement comes from the current spine, tail beat and bank angle.
export function makeKoiLight(){
  const paint=makeBrush(),coats=new WeakMap();
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const curve=new Float32Array(width);

  // A five-tap reconstruction filter keeps the rays of the fins stable
  // under small changes in scale and bank. For permanent coats build it
  // once, in premultiplied alpha, at the same resolution as the markings.
  function soften(data){
    const dst=new Uint8ClampedArray(data.length),stride=width*4;
    for(let k=stride+4;k<data.length-stride-4;k+=4){
      const a=data[k+3]*2,l=data[k-1],r=data[k+7],u=data[k-stride+3],d=data[k+stride+3];
      const weight=a+l+r+u+d;
      if(!weight)continue;
      dst[k+3]=weight/6;
      for(let j=k;j<k+3;j++)dst[j]=(a*data[j]+l*data[j-4]+r*data[j+4]+u*data[j-stride]+d*data[j+stride])/weight;
    }
    return dst;
  }

  function coatOf(b){
    const key=b.key??b,tint=tintNow(b.tint);
    // A cycling palette may change the secondary colour before its first
    // stop changes. Repaint the whole coat on every palette step.
    const phase=b.tint?.palette?.elapsed;
    let coat=coats.get(key);
    if(!coat||coat.tint!==tint||coat.phase!==phase){
      ctx.clearRect(0,0,width,height);
      ctx.save();ctx.scale(sample,sample);ctx.translate(25,12);
      koi(ctx,{...b,beat:0},true);
      ctx.restore();
      const pixels=ctx.getImageData(0,0,width,height).data;
      coat={tint,phase,pixels:phase==null?soften(pixels):pixels};
      coats.set(key,coat);
    }
    return coat;
  }

  function fish(b,hand){
    const {pixels:texture,phase}=coatOf(b);
    const x=b.x,y=b.y,a=b.angle,s=b.size*1.06,c=cos(a),n=sin(a);
    const pressure=touchLight(hand,x,y);
    const beat=b.beat,roll=sin(beat*.67),fin=sin(beat*.51);
    const turn=min(2.7,max(-2.7,b.turn));
    for(let col=0;col<width;col++){
      const u=min(1.24,max(0,(38-(col+.5)/sample)*.04));
      curve[col]=u*u*(5.13*sin(beat-4*u)-1.73*turn);
    }
    const tail=curve[10],hue=b.tint?tintNow(b.tint):b.coat.metallic?0xffc65b:0xff8e61;
    const bank=sin(b.beat*.61+b.gleam);
    paint.halo(x-6*c*s,y-6*n*s,20*s,hue,.109+.25*pressure);
    for(const side of [-1,1]){
      const v=tail+side*(5.8+roll);
      const dx=x-s*(21*c+n*v),dy=y+s*(c*v-21*n);
      const ex=dx-s*(9*c-4*n*bank),ey=dy-s*(9*n+4*c*bank);
      paint.stroke(dx,dy,ex,ey,.57*s,.13*s,hue,.67,0,true);
      const slip=(b.age*.79+b.gleam+side*.23)%1;
      paint.dot(dx+(ex-dx)*slip,dy+(ey-dy)*slip,s*(.48+.44*pressure),0xe3ffff,.68,true);
    }

    // Rotate the spine into local coordinates once per scanline. The
    // coat is sampled after the flexion, while highlights roll across it.
    const spanX=s*(21*abs(c)+20*abs(n)),spanY=s*(21*abs(n)+20*abs(c));
    const x0=max(0,floor(x-s*4*c-spanX)),x1=min(239,floor(x-s*4*c+spanX));
    const y0=max(0,floor(y-s*4*n-spanY)),y1=min(239,floor(y-s*4*n+spanY));
    const gleam=.29+.52*(.5+.5*sin(beat*.57+b.gleam));
    const glintX=13-25*gleam,tilt=1/(1.037+.047*roll);
    const sway=.055*fin;
    for(let py=y0;py<=y1;py++){
      const oy=(py+.5-y)/s;
      for(let px=x0;px<=x1;px++){
        const ox=(px+.5-x)/s;
        const u=c*ox+n*oy;
        if(u<=-24||u>15.25)continue;
        let col=floor((u+25)*sample);
        const v=(c*oy-n*ox-curve[col])*tilt;
        if(abs(v)>11.4)continue;
        // Pectoral fins paddle in opposition, with a softer trailing edge.
        const lift=u>-6&&u<6?max(0,abs(v)-4):0;
        col+=round(sway*lift*v*sample);
        const row=floor((12+v*(u<-11?1-.082*roll:1))*sample);
        if(row<1||row>=height-1)continue;
        const k=(row*width+col)*4;
        if(phase==null&&!texture[k+3])continue;
        const glint=max(0,1-abs(v+.22*u+.72*roll)*.52-abs(u-glintX)*.124);
        const flash=(56+91*pressure)*glint*glint;
        const gain=.88+.14*clamp(1-v*.28)+.092*pressure;
        if(phase==null){
          paint.cover(py*240+px,texture[k]*gain+flash,texture[k+1]*gain+flash,texture[k+2]*gain+flash,texture[k+3]/255);
          continue;
        }
        // On a cycling palette only filter the pixels currently visible.
        const up=k-width*4,down=k+width*4;
        const a=texture[k+3]*2,l=texture[k-1],m=texture[k+7],p=texture[up+3],z=texture[down+3];
        const alpha=a+l+m+p+z;
        if(!alpha)continue;
        const ramp=gain/alpha;
        const red=a*texture[k]+l*texture[k-4]+m*texture[k+4]+p*texture[up]+z*texture[down];
        const green=a*texture[k+1]+l*texture[k-3]+m*texture[k+5]+p*texture[up+1]+z*texture[down+1];
        const blue=a*texture[k+2]+l*texture[k-2]+m*texture[k+6]+p*texture[up+2]+z*texture[down+2];
        paint.cover(py*240+px,red*ramp+flash,green*ramp+flash,blue*ramp+flash,alpha/1530);
      }
    }
  }

  return (pixels,ids,names,bodies,hand)=>{
    const owner=names?.direct(pixels);
    paint.start(pixels,ids,19,owner);
    for(const b of bodies)if(b.mat===19){
      owner?.start(b);
      fish(b,hand);
    }
  };
}
