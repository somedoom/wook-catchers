// Light is scattered from the displayed material. There is no independent
// background layer. A clear dish is black with or without illumination.
const {min,max,abs,sqrt}=Math;
// Within one draw only. Expose the reusable straight-alpha source to
// projection and liquid optics when there was no subsequent canvas drawing.
export const layerPixels=Symbol('straight material layer');
export const unit=x=>max(0,min(1,x));

// Closest integer index with half ties towards +infinity, even for
// negative wave phases. Test the fraction directly: floor(x+.5) can
// round up one representable value before a tie.
export function nearestIndex(x){
  const lo=Math.floor(x);
  return lo+Number(x-lo>=.5);
}

// Pressure casts a local highlight. On lift the edge moves out through
// neighbouring bodies. Pulse is Studio's decay clock, also carried through
// the generated return frames.
export function touchLight(hand,x,y){
  const dx=x-hand.x,dy=y-hand.y;
  const r=sqrt(dx*dx+dy*dy),strike=hand.pulse||0;
  const hold=max(hand.engagement||0,hand.held?.68:0);
  const wave=max(0,1-abs(r-156*(1-strike))/22);
  return min(1,hold*max(0,1-r/90)+strike*wave*wave);
}

function sheet(n){
  const c=document.createElement('canvas');c.width=c.height=n;
  return c.getContext('2d',{alpha:false,willReadFrequently:true});
}

export function makeIllumination(){
  // Separate the fine pencil of scattered light from the wide, much dimmer
  // body. The first downsample is a 2x2 box, so fine filaments never wink
  // out between samples. Only the resolutions of the reflection change.
  let half,near,far;
  return (ctx,mode,time,hand)=>{
    if(!half){half=sheet(120);near=sheet(60);far=sheet(30);}
    half.drawImage(ctx.canvas,0,0,120,120);
    near.drawImage(half.canvas,0,0,60,60);
    far.drawImage(near.canvas,0,0,30,30);
    ctx.save();ctx.imageSmoothingEnabled=true;
    ctx.globalCompositeOperation='screen';
    const eye=mode===5||mode===15||mode===16;
    const glow=eye?.074:mode===0?.11:mode===4||mode===13?.23:mode===6?.15:.091;
    if(mode===3){
      // Draw light carried by the same vortex core and signed speed that
      // steer the bodies. Reversing the current reverses the wake.
      const [x,y,spin,,pull]=hand.vortex??hand.water?.vortexState()??[120,120,1,1,0];
      const speed=min(1.8,abs(spin)),travel=spin*(.032+.011*pull);
      ctx.save();ctx.translate(x,y);
      for(let i=1;i<=6;i++){
        ctx.rotate(-travel);
        ctx.scale(1.009+.012*pull,1.009+.012*pull);
        ctx.globalAlpha=(.135-i*.018)*speed;
        ctx.drawImage(i<3?half.canvas:near.canvas,-x,-y,240,240);
      }
      ctx.restore();
    }else if(mode===13||mode===14||mode===4){
      // The source remains in focus. Rays inside the cut prism catch a
      // small amount of light on their way to the polished outer surface.
      const spread=mode===14?6:mode===13?3:2;
      for(let i=1;i<=4;i++){
        const d=i*spread;
        ctx.globalAlpha=(mode===14?.14:.093)*(1-.17*i);
        ctx.drawImage(i<3?half.canvas:near.canvas,-d,-d,240+2*d,240+2*d);
      }
    }
    ctx.globalAlpha=glow;
    ctx.drawImage(near.canvas,0,0,240,240);
    ctx.globalAlpha=glow*.65;
    ctx.drawImage(far.canvas,0,0,240,240);
    ctx.restore();
  };
}
