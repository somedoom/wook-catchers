async ()=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {irisGeometry,irisInput}=await import('./iris.js');
  const {makeModeFlow}=await import('./mode-flow.js');
  const scene=makeMaterialPhysics();
  const mode=15,pose={x:120,y:120,blink:0,pressure:0};
  const initial={mode,material:10,materialSize:100,seed:1337,fold:10,phase:.65,flowTime:0};
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null},eye:pose
  });
  let phase=initial.phase,seed=initial.seed;
  for(const [material,x,y] of [[10,74,95],[13,163,106],[17,116,179],[18,148,64]]){
    take.add('material',material);
    take.brush({x,y},.5,null,false);
    const input=irisInput(x,y,irisGeometry(mode,pose,phase,true),mode);
    scene.emit(material,input.x,input.y,.5,++seed,{dx:0,dy:0,scale:material===18?1.12:1.45});
    phase+=.006;
  }
  take.clock(1/60);take.eyeState(pose);
  take.physics(scene.advance(1/60,makeModeFlow().set(mode,0,10,{eye:pose})),true);
  take.jellyGlow(.3);take.draw(1,false);take.capture(true,.3);
  const expected=scene.bodies.map(body=>[body.mat,body.r]);
  const file=encodeCheckpointLoop(take,0);
  return {expected,file:btoa(Array.from(file,byte=>String.fromCharCode(byte)).join(''))};
}
