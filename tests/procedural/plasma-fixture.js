async (dense=false)=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const scene=makeMaterialPhysics();
  let material=13,seed=124;
  const emit=(x,y)=>scene.emit(material,x,y,185/255,++seed,{scale:1,dx:0,dy:0});
  emit(85,114);
  emit(124,117);
  scene.advance(.075);
  const initial={mode:20,material,materialSize:100,seed,fold:10,phase:.65,flowTime:0};
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null}
  });
  const stamp=(x,y)=>{
    take.brush({x,y},185/255,null,false);
    emit(x,y);
  };
  const release=()=>{scene.release();take.releasePaint(1);};
  const materialTo=id=>{scene.release();take.add('material',id);material=id;};
  const states=[];
  for (let frame=0;frame<24;frame++){
    if (dense) {
      if (frame===3) {
        release();
        for (let i=0;i<20;i++) stamp(45+(i%5)*34,52+Math.floor(i/5)*35);
      }
    } else {
      if (frame===3) { release();stamp(85,114);stamp(161,122); }
      if (frame===7) { release();stamp(202,145); }
      if (frame===10) { materialTo(4);stamp(100,117);stamp(142,126); }
      if (frame===13) { materialTo(10);stamp(122,131); }
    }
    take.clock(.08333333);
    take.physics(scene.advance(5/60),true);
    take.draw(1,false);
    take.capture(frame===0);
    const poles=scene.bodies.filter(b=>b.mat===13);
    states.push({
      poles:poles.map(b=>[b.x,b.y,b.r,b.vx,b.vy,b.phase,b.age,b.power,b.focusX,b.focusY,b.density,
                          b.arc?.target.x??0,b.arc?.target.y??0,b.arc?.distance??0,
                          Number(Boolean(b.arc)),poles.indexOf(b.previous)]),
      moss:scene.bodies.filter(b=>b.mat===10).map(b=>[b.charge,b.press,b.squash])
    });
  }
  const file=encodeCheckpointLoop(take,0);
  return {file:btoa(String.fromCharCode(...file)),states};
}
