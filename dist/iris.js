// The solver uses a circular 240 px dish. Map that dish onto the coloured
// annulus of a moving eye, leaving both the pupil and the lids untouched.
const TAU=Math.PI*2, SIZE=240, MID=120;
const {min,max,abs,sin,cos,hypot,sqrt,atan2}=Math;
export const isParticleEye=mode=>mode===5||mode===18;

export function pupilWidth(cat,time,held,blink){
  const squeeze=(held ? .55 : 0)+blink*.65;
  return cat?8+12*squeeze+3*sin(time*.9):19+5*squeeze+2.5*sin(time*.83);
}
// Gaze-linked lids follow the pupil slightly as it looks up or down.
export function lidOpening(pose,minOpen=.035){
  return max(minOpen,(1-(pose?.blink??0))*(1-.12*((pose?.y??120)-120)/29));
}
export function irisGeometry(mode,pose,time,held){
  const open=lidOpening(pose);
  switch(mode){
    case 5:return {x:pose.x,y:pose.y,r:49,hole:13,width:102,height:46*open};
    case 15:return {x:pose.x,y:pose.y,r:66,hole:pupilWidth(false,time,held,pose.blink),width:126,height:66*lidOpening(pose,.055)};
    case 16:return {x:pose.x,y:pose.y,r:106,hole:pupilWidth(true,time,held,pose.blink),slit:true,width:126,height:93*lidOpening(pose,.055)};
    case 18:return {x:pose.x,y:pose.y,r:72,hole:22,width:120,height:49*open};
    case 19:return {x:120+(pose.x-120)*.7,y:120+(pose.y-120)*.63,r:55,hole:15,width:92,height:56*open};
    case 17:return {x:pose.x,y:pose.y,r:15.3,hole:5.6,open};
  }
}
export function felinePupil(path,w){
  path.moveTo(0,-77);path.bezierCurveTo(w*1.5,-35,w*1.5,35,0,77);
  path.bezierCurveTo(-w*1.5,35,-w*1.5,-35,0,-77);path.closePath();
}
function facet(x,y,eye){
  const a=atan2(120+(eye.y-120)*3-y,120+(eye.x-120)*3-x);
  return {x:x+6*cos(a),y:y+6*sin(a)*eye.open};
}
// The slit clip uses its exact Bézier outline. Its radial approximation is
// only used to concentrate the paint beside the pupil.
function innerRadius(eye,c,s){
  if(!eye.slit)return eye.hole/eye.r;
  return 1/hypot(c*eye.r/(eye.hole*1.125),s*eye.r/77);
}
function sourceRadius(q,inner,glass){
  const u=max(0,min(1,(q-inner)/(1-inner)));
  return glass?u*(.82+.18*u*u):u;
}
export function irisInput(x,y,eye,mode){
  let cx=eye.x,cy=eye.y,rotation=0;
  if(mode===17){
    let best=Infinity,lens;
    const near=Math.round(y/39.836);
    for(let row=near-1;row<=near+1;row++){
      const shift=abs(row%2)*23,fx=Math.round((x-shift)/46)*46+shift,fy=row*39.836;
      const d=(fx-x)**2+(fy-y)**2;
      if(d<best){best=d;lens=facet(fx,fy,{...eye,open:1});rotation=atan2(fy-120,fx-120)+.025*(eye.x-120);}
    }
    // A blink closes the lid over the touch surface. Keep input in the
    // open lens plane so neighbouring taps meet even at full closure.
    cx=lens.x;cy=lens.y;
  }
  const dx=x-cx,dy=y-cy,r=hypot(dx,dy);
  const c=r?dx/r:1,s=r?dy/r:0;
  const inner=innerRadius(eye,c,s);
  const d=120*min(.91,max(mode===17?.025:.16,sourceRadius(r/eye.r,inner,mode===15)));
  return {x:120+(c*cos(rotation)+s*sin(rotation))*d,y:120+(s*cos(rotation)-c*sin(rotation))*d};
}

function clipLids(ctx,width,height){
  ctx.beginPath();ctx.moveTo(120-width,120);
  ctx.bezierCurveTo(120-width*.45,120-height*1.32,120+width*.48,120-height*1.32,120+width,120);
  ctx.bezierCurveTo(120+width*.48,120+height*1.32,120-width*.45,120+height*1.32,120-width,120);
  ctx.closePath();ctx.clip();
}
function clipIris(ctx,eye){
  const path=new Path2D();
  path.arc(0,0,eye.r,0,TAU);path.closePath();
  if(eye.slit)felinePupil(path,eye.hole);
  else{path.moveTo(eye.hole,0);path.arc(0,0,eye.hole,0,TAU);path.closePath();}
  ctx.clip(path,'evenodd');
}

export function makeIrisView(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
  const brush=canvas.getContext('2d'),image=brush.createImageData(SIZE,SIZE);
  const radius=new Float32Array(SIZE*SIZE),ux=new Float32Array(radius.length),uy=new Float32Array(radius.length);
  for(let i=0;i<radius.length;i++){
    const x=(i%SIZE+.5-MID)/MID,y=((i/SIZE|0)+.5-MID)/MID,d=hypot(x,y);
    radius[i]=d;ux[i]=x/d;uy[i]=y/d;
  }
  // A constrained iris can be only a few pixels wide on the pendant.
  // Distribute sparse strokes around its circumference before projection.
  const surround=document.createElement('canvas');surround.width=surround.height=SIZE;
  const ring=surround.getContext('2d',{willReadFrequently:true});
  function project(layer,eye,mode){
    const count=mode===17?3:mode===19?4:mode===15?3:mode===16?2:1;
    if(count>1){
      ring.clearRect(0,0,SIZE,SIZE);ring.save();ring.translate(MID,MID);
      for(let j=0;j<count;j++){
        ring.save();
        if(mode===16&&j)ring.scale(-1,1);
        else ring.rotate(TAU*j/count);
        ring.drawImage(layer,-MID,-MID);ring.restore();
      }
      ring.restore();layer=surround;
    }
    const src=layer.getContext('2d').getImageData(0,0,SIZE,SIZE).data,out=image.data;
    for(let i=0;i<radius.length;i++){
      const q=radius[i],k=i*4;
      if(q>1){out[k+3]=0;continue;}
      const c=ux[i],s=uy[i],inner=innerRadius(eye,c,s);
      if(q<inner-.03){out[k+3]=0;continue;}
      const d=119*sourceRadius(q,inner,mode===15);
      const j=4*((MID+s*d|0)*SIZE+(MID+c*d|0));
      out[k]=src[j];out[k+1]=src[j+1];out[k+2]=src[j+2];out[k+3]=src[j+3];
    }
    brush.putImageData(image,0,0);
  }
  return function draw(ctx,scene,layer,mode,eye){
    project(layer,eye,mode);
    ctx.save();
    if(mode===17){
      // Each facet is a separate eye. Its pupil tracks the gaze locally.
      for(let row=0;row<=10;row++)for(let col=-1;col<=8;col++){
        const x=(col+abs(row%2)*.5)*46,y=row*39.836,c=facet(x,y,eye);
        ctx.save();ctx.beginPath();
        for(let k=0;k<6;k++){const angle=k*TAU/6+Math.PI/6;ctx.lineTo(x+25.07*cos(angle),y+25.07*sin(angle));}
        ctx.closePath();ctx.clip();ctx.translate(c.x,c.y);ctx.scale(1,eye.open);
        ctx.rotate(atan2(y-120,x-120)+.025*(eye.x-120));
        clipIris(ctx,eye);ctx.drawImage(canvas,-eye.r,-eye.r,2*eye.r,2*eye.r);ctx.restore();
      }
    }else{
      clipLids(ctx,eye.width,eye.height);
      ctx.translate(eye.x,eye.y);clipIris(ctx,eye);
      ctx.drawImage(canvas,-eye.r,-eye.r,eye.r*2,eye.r*2);
      if(mode===15){
        ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.71;ctx.strokeStyle='#d1fffc';ctx.lineWidth=1.1;
        ctx.beginPath();ctx.arc(0,0,65,3.8,4.44);ctx.stroke();
        ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(-15,-16,8,3.7,-.55,0,TAU);ctx.fill();
      }
    }
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation='source-atop';
    ctx.globalAlpha=mode===16?.34:.14;
    ctx.drawImage(scene,0,0);
    ctx.restore();
  };
}
