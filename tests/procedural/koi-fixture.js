async ()=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const scene=makeMaterialPhysics();
  let seed=712,material=19,tint=0;
  const deposit=(x,y)=>scene.emit(material,x,y,185/255,++seed,{scale:1,dx:0,dy:0,tint});
  deposit(80,95);
  deposit(123,111);
  deposit(210,115);
  scene.advance(6/60);
  const initial={mode:20,material,materialSize:100,seed,fold:10,phase:.65,flowTime:0};
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null}
  });
  const stamp=(x,y)=>{
    take.brush({x,y},185/255,null,false);
    deposit(x,y);
  };
  const release=()=>{scene.release();take.releasePaint(1);};
  const states=[];
  let dealt=[];
  for(let frame=0;frame<22;frame++){
    if(frame===1)stamp(218,115); // Same held stroke as the checkpoint.
    if(frame===2){release();stamp(218,115);}
    if(frame===3)for(let i=0;i<25;i++){
      release();
      stamp(42+(i%5)*38,42+Math.floor(i/5)*38);
    }
    if(frame===3)dealt=scene.bodies.map(b=>b.coatIndex);
    if(frame===6){tint=0x122bf78;take.add('tint',0x22,0xbf,0x78);release();stamp(143,134);}
    if(frame===9){scene.release();material=4;take.add('material',4);stamp(126,151);}
    if(frame===10){scene.release();material=19;take.add('material',19);stamp(135,152);}
    take.clock(5/60);
    take.physics(scene.advance(5/60),true);
    take.draw(1,false);take.capture(frame===0);
    states.push(scene.bodies.filter(b=>b.mat===19).map(b=>
      [b.x,b.y,b.r,b.vx,b.vy,b.phase,b.age,b.angle,b.size,b.beat,b.speed,b.turn,b.schoolX,b.schoolY,
       b.markings,b.coatIndex,Number(Boolean(b.coat.wrap))]));
  }
  const file=encodeCheckpointLoop(take,0);
  return {file:btoa(String.fromCharCode(...file)),states,dealt};
}
