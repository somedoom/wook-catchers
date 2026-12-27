async (anchored=false)=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {makePigment}=await import('./pigment.js');
  const {makeLiquidOptics}=await import('./liquid-optics.js');
  const {makeIrisParticles}=await import('./iris-particles.js');
  const {makeModeFlow}=await import('./mode-flow.js');
  const scene=makeMaterialPhysics(),pigment=makePigment(),optics=makeLiquidOptics();
  const surface=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=240;
    return canvas.getContext('2d',{willReadFrequently:true});
  };
  const light=surface(),output=surface(),gradient=light.createLinearGradient(0,0,195,240);
  for (const [at,colour] of [[0,'#302644'],[.27,'#a5cad6'],[.34,'#46394e'],[.55,'#211d30'],[.81,'#c19071'],[1,'#47445e']])
    gradient.addColorStop(at,colour);
  light.fillStyle=gradient;
  light.fillRect(0,0,240,240);
  const background=light.getImageData(0,0,240,240);
  const encode=bytes=>{
    let text='';
    for (let i=0;i<bytes.length;i+=8192) text+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(text);
  };

  const initial={mode:anchored?16:20,material:4,materialSize:100,seed:111,fold:10,phase:.65,flowTime:0};
  const recording=makeLoopRecording(initial,{timed:true});
  const pose={x:120,y:120,blink:0,pressure:0};
  let simulation=scene,iris=null;
  if (anchored) {
    iris=makeIrisParticles();
    iris.add(17,120,120,111,{scale:1},false);
    simulation=iris.live();
    // One film drains while its two neighbors still have their original anchors.
    simulation.bodies[0].warmth=.121;
  } else {
    scene.emit(17,108,102,.7,111,{scale:1.4,dx:4,dy:2});
    scene.emit(17,129,115,.8,110,{scale:1.1,dx:-5,dy:0,tint:0x13aeaa7});
    for (const [i,body] of scene.bodies.entries()) body.warmth=.13+i*.045;
  }
  recording.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:iris?.checkpoint()??{sites:[],surface:null},eye:pose
  });
  const flow=makeModeFlow();
  const samples=[],populations=[];
  for (let frame=0;frame<(anchored?5:90);frame++){
    recording.clock(.08333333);
    if (anchored) {
      recording.eyeState(pose);
      recording.irisStep(iris.advance(5/60,flow.set(16,frame*.08333333,10,{eye:pose})));
    }
    const steps=scene.advance(5/60);
    recording.physics(steps,true);
    recording.draw(1,false);
    recording.capture(frame===0);
    populations.push(simulation.bodies.map(b=>[b.x,b.y,b.r,b.vx,b.vy,b.age,b.warmth,b.angle,b.aspect]));
    if (anchored||![0,3,11,29,59,89].includes(frame)) continue;
    output.fillStyle='#000';
    output.fillRect(0,0,240,240);
    const layer=pigment.shade(background,(frame+1)*.08333333+initial.phase,scene,10,20);
    output.drawImage(optics(layer,scene,background,0,pigment),0,0);
    samples.push({frame,rgba:encode(output.getImageData(0,0,240,240).data)});
  }
  return {file:encode(encodeCheckpointLoop(recording,0)),samples,populations};
}
