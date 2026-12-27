async ()=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {makePigment}=await import('./pigment.js');
  const scene=makeMaterialPhysics();
  const pigment=makePigment();
  const canvas=Object.assign(document.createElement('canvas'),{width:240,height:240});
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const softbox=ctx.createLinearGradient(0,0,195,240);
  for(const [at,colour] of [[0,'#302644'],[.27,'#a5cad6'],[.34,'#46394e'],[.55,'#211d30'],[.81,'#c19071'],[1,'#47445e']])softbox.addColorStop(at,colour);
  ctx.fillStyle=softbox;ctx.fillRect(0,0,240,240);
  const environment=ctx.getImageData(0,0,240,240);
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
  const states=[],frames=[];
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
    if([0,3,8,13,18,23].includes(tick)){
      ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
      ctx.drawImage(pigment.shade(environment,.65+(tick+1)*.08333333,scene,10,20),0,0);
      const pixels=ctx.getImageData(0,0,240,240).data;
      let binary='';
      for(let i=0;i<pixels.length;i+=8192)binary+=String.fromCharCode(...pixels.subarray(i,i+8192));
      frames.push({tick,rgba:btoa(binary)});
    }
  }
  const file=encodeCheckpointLoop(take,0);
  return {file:btoa(String.fromCharCode(...file)),states,frames};
}
