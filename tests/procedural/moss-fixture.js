async ()=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const scene=makeMaterialPhysics();
  let seed=90;
  const stamp=({x,y})=>scene.emit(10,x,y,190/255,++seed,{scale:1,dx:0,dy:0});
  const plant={x:92,y:121};
  stamp(plant);
  stamp({x:140,y:147});
  scene.advance(.1);
  const initial={mode:20,material:10,materialSize:100,seed,fold:10,phase:.65,flowTime:0};
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null}
  });
  const states=[];
  for (let tick=0;tick<24;tick++){
    if (tick===2||tick===10) {
      take.brush(plant,190/255,null,false);
      stamp(plant);
    }
    if (tick===14) {
      const edge={x:226,y:133};
      take.brush(edge,190/255,null,false);
      stamp(edge);
    }
    take.clock(.08333333);
    take.physics(scene.advance(5/60),true);
    take.draw(1,false);
    take.capture(tick===0);
    states.push(scene.bodies.map(b=>[b.x,b.y,b.r,b.vx,b.vy,b.ax,b.ay,b.age,b.press,b.squash,b.rate]));
  }
  const file=encodeCheckpointLoop(take,0);
  return {file:btoa(String.fromCharCode(...file)),states};
}
