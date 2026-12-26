async options=>{
  const {dense=false,size=100}=options??{};
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {drawPlasma}=await import('./plasma.js');
  const scene=makeMaterialPhysics();
  const canvas=Object.assign(document.createElement('canvas'),{width:240,height:240});
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const frames=[];
  let material=13,seed=124;
  const emit=(x,y)=>scene.emit(material,x,y,185/255,++seed,{scale:size/100,dx:0,dy:0});
  emit(85,114);
  emit(124,117);
  scene.advance(.075);
  const initial={mode:20,material,materialSize:size,seed,fold:10,phase:.65,flowTime:0};
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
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
    if(!dense&&[0,2,5,9].includes(frame)){
      ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
      ctx.save();
      poles.forEach((pole,index)=>drawPlasma(ctx,pole,index,poles));
      ctx.restore();
      const pixels=ctx.getImageData(0,0,240,240).data;
      let binary='';
      for(let i=0;i<pixels.length;i+=8192)binary+=String.fromCharCode(...pixels.subarray(i,i+8192));
      frames.push({index:frame,rgba:btoa(binary)});
    }
    states.push({
      poles:poles.map(b=>[b.x,b.y,b.r,b.vx,b.vy,b.phase,b.age,b.power,b.focusX,b.focusY,b.density,
                          b.arc?.target.x??0,b.arc?.target.y??0,b.arc?.distance??0,
                          Number(Boolean(b.arc)),poles.indexOf(b.previous)]),
      moss:scene.bodies.filter(b=>b.mat===10).map(b=>[b.charge,b.press,b.squash])
    });
  }
  const file=encodeCheckpointLoop(take,0);
  return {file:btoa(String.fromCharCode(...file)),states,frames};
}
