async material=>{
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const scene=makeMaterialPhysics(), pigment=makePigment();
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=240;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const environment=ctx.createImageData(240,240);
  const initial={mode:20,material,materialSize:100,seed:223,fold:10,phase:.65,flowTime:0};
  for(let i=0;i<8;i++){
    scene.release();
    scene.emit(material,54+44*(i%4),62+87*Math.floor(i/4),185/255,224+i,{scale:1,dx:0,dy:0});
  }
  scene.advance(.12);
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null}
  });
  const frames=[];
  for(let frame=0;frame<6;frame++){
    take.clock(5/60);
    take.physics(scene.advance(5/60),true);
    take.draw(1,false);
    take.capture(frame===0);
    ctx.fillStyle='#000';
    ctx.fillRect(0,0,240,240);
    ctx.drawImage(pigment.shade(environment,.65+(frame+1)*5/60,scene,10,20),0,0);
    const pixels=ctx.getImageData(0,0,240,240).data;
    let binary='';
    for(let i=0;i<pixels.length;i+=8192)binary+=String.fromCharCode(...pixels.subarray(i,i+8192));
    frames.push(btoa(binary));
  }
  const file=encodeCheckpointLoop(take,0);
  return {frames,file:btoa(String.fromCharCode(...file))};
}
