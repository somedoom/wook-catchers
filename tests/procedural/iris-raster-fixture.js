async ({pose,time,mode,rimPaint=false})=>{
  const {makeIrisView,irisGeometry,samplesIrisClip}=await import('./iris.js');
  const size=240;
  function context(options){const canvas=document.createElement('canvas');canvas.width=canvas.height=size;return canvas.getContext('2d',options);}
  const source=context({willReadFrequently:true});
  // Exercise sampled vector strokes as well as sampled image clips.
  const target=context();
  if(rimPaint){
    source.fillStyle='#f9810f';
    source.fillRect(239,102,1,36);
    source.fillStyle='rgba(8,77,255,.4)';
    source.fillRect(118,105,4,23);
  }else{
    const colour=source.createLinearGradient(0,0,size,size);
    colour.addColorStop(0,'#51cdff');colour.addColorStop(.48,'#f56aaf');colour.addColorStop(1,'#aea4ff');
    source.fillStyle=colour;
    source.fillRect(0,0,size,size);
    source.globalCompositeOperation='destination-out';
    for(let j=0;j<45;j++){
      const theta=j*2.39996323,r=112*Math.sqrt((j+.5)/45);
      source.globalAlpha=.24+.47*(j%4)/3;
      source.beginPath();
      source.arc(120+r*Math.cos(theta),120+r*Math.sin(theta),3+j%7,0,Math.PI*2);
      source.fill();
    }
  }
  const eye=irisGeometry(mode,pose,time,Boolean(pose.pressure));
  const sampled=samplesIrisClip(),draw=makeIrisView();
  // Prime the destination with an iris draw so sampled dashes use the
  // same persistent canvas path as live Studio.
  const warmup=mode===5&&sampled?3:0;
  for(let frame=0;frame<=warmup;frame++){
    target.fillStyle='#000';target.fillRect(0,0,size,size);
    draw(target,source.canvas,mode,eye,false,{eye:pose,scatter:1});
  }
  function data(ctx){
    const pixels=ctx.getImageData(0,0,size,size).data;
    let text='';
    for(let j=0;j<pixels.length;j+=8192)text+=String.fromCharCode(...pixels.subarray(j,j+8192));
    return btoa(text);
  }
  return {input:data(source),output:data(target),eye,sampled};
}
