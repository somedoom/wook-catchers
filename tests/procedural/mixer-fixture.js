async ({lengths, phases, a, b, flatEcho=false, levels=[.125,.5,.875], styles=[0,1,2]}) => {
  const {makeTimeline,showFrame}=await import('./loops.js');
  const phaseMap=new WeakMap();
  let start=0;
  const clips=lengths.map(length=>Array.from({length},()=>{
    const frame={index:start};
    if(phases[start]>=0)phaseMap.set(frame,phases[start]);
    start++;
    return frame;
  }));
  const timeline=makeTimeline(clips,phaseMap,{wrap:true}).map(({a,b,t})=>[a.index,b?.index??65535,t]);
  if(!a||!b)return {timeline};

  const canvas=Object.assign(document.createElement('canvas'),{width:240,height:240});
  const ctx=canvas.getContext('2d');
  const asImage=async raw=>{
    ctx.putImageData(new ImageData(Uint8ClampedArray.from(atob(raw),v=>v.charCodeAt(0)),240,240),0,0);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  };
  const first=await asImage(a), second=await asImage(b), blends=[];
  for(const style of styles) for(const amount of levels){
    const frame={a:first,b:second,t:amount,flatEcho};
    await showFrame(ctx,frame,style);
    const data=ctx.getImageData(0,0,240,240).data;
    let binary='';
    for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
    blends.push({style,amount,rgba:btoa(binary)});
  }
  return {timeline,blends};
}
