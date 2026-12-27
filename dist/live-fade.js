// The WOOK display cue saves a 16-bit blend position. When a second
// transition freezes this one, even a small sampling difference survives
// into the next clip. Match firmware/procedural/LiveFadeRaster.h directly.
export function createLiveFade(screen,source){
 const coord=new Uint16Array(240);
 let still=null;
 function freeze(){source.drawImage(screen,0,0);still=null;}
 function composite(ctx,eased,expand){
  const progress=Math.round(eased*65535)/65535;
  const opacity=Math.round((1-progress)*255);
  if(!opacity)return;
  if(!still)still=source.getImageData(0,0,240,240);
  if(!progress){ctx.putImageData(still,0,0);return;}
  const frozen=still.data,frame=ctx.getImageData(0,0,240,240),out=frame.data;
  if(!expand){
   for(let i=0;i<out.length;i+=4){
    for(let c=i;c<i+3;c++)out[c]=((out[c]*(255-opacity)+frozen[c]*opacity+127)/255)|0;
   }
  }else{
   // Both surfaces are opaque. Keep all four samples and the background
   // at full precision until the final byte, even on software Canvas.
   const pad=2.4*progress,scale=240/(240+2*pad);
   for(let i=0;i<240;i++)coord[i]=Math.round(256*((i+pad+.5)*scale-.5));
   const base=(255-opacity)*65536,total=255*65536;
   let k=0;
   for(let y=0;y<240;y++){
    const top=(coord[y]>>8)*960,down=Math.min(top+960,239*960);
    const dy=coord[y]&255,up=(256-dy)*opacity,low=dy*opacity;
    for(let x=0;x<240;x++,k+=4){
     const left=(coord[x]>>8)*4,right=Math.min(left+4,239*4);
     const dx=coord[x]&255,sx=256-dx;
     for(let c=0;c<3;c++){
      const a=frozen[top+left+c]*sx+frozen[top+right+c]*dx;
      const b=frozen[down+left+c]*sx+frozen[down+right+c]*dx;
      out[k+c]=((out[k+c]*base+a*up+b*low+total/2)/total)|0;
     }
    }
   }
  }
  ctx.putImageData(frame,0,0);
 }
 return {freeze,composite};
}
