async progress=>{
  const {createLiveFade}=await import('./live-fade.js');
  const size=240;
  const context=read=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    return canvas.getContext('2d',{willReadFrequently:read});
  };
  const frozen=context(false),screen=context(true);
  const source=screen.createImageData(size,size),base=screen.createImageData(size,size);
  for(let i=0;i<size*size;i++){
    const x=i%size,y=Math.floor(i/size);
    source.data.set([(x*17+y*197)%256,Math.floor(x/2)%2*255,Math.floor(y/2)%2*255,255],4*i);
    base.data.set([(x*23+y*11)%256,(x+y)%256,254-x*5%255,255],4*i);
  }
  function encode(rgba){
    let bytes='';
    for(let i=0;i<rgba.length;i+=8192)bytes+=String.fromCharCode(...rgba.subarray(i,i+8192));
    return btoa(bytes);
  }

  screen.putImageData(source,0,0);
  const live=createLiveFade(screen.canvas,frozen);
  live.freeze();
  const frames=[],authored=[];
  for(const expand of [false,true])for(const value of progress){
    const fraction=value/65535,pad=expand?2.4*fraction:0;
    screen.putImageData(base,0,0);
    screen.globalAlpha=1-fraction;
    screen.drawImage(frozen.canvas,-pad,-pad,size+2*pad,size+2*pad);
    screen.globalAlpha=1;
    frames.push(encode(screen.getImageData(0,0,size,size).data));
    screen.putImageData(base,0,0);
    live.composite(screen,fraction,expand);
    authored.push(encode(screen.getImageData(0,0,size,size).data));
  }
  return {frozen:encode(source.data),base:encode(base.data),frames,authored};
}
