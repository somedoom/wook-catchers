async (dense=false)=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const scene=makeMaterialPhysics();
  let seed=516,material=20;
  const pressure=185/255;
  const deposit=(x,y)=>scene.emit(material,x,y,pressure,++seed,{scale:1,dx:0,dy:0});
  const positions=[[55,55],[99,55],[143,55],[187,55],[63,99],[96,103],[141,103],[182,105]];
  const planted=[];
  for(const [x,y] of positions){
    scene.release();
    planted.push(deposit(x,y).formIndex);
  }
  scene.advance(6/60);
  scene.emit(20,55,55,pressure,++seed,{scale:1,dx:0,dy:0});
  const initial={mode:20,material,materialSize:100,seed,fold:10,phase:.65,flowTime:0};
  const take=makeLoopRecording(initial,{timed:true});
  const checkpoint=scene.checkpoint();
  take.irisCheckpoint=captureCheckpoint(checkpoint,{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null}
  });
  const stamp=(x,y)=>{take.brush({x,y},pressure,null,false);deposit(x,y);};
  const select=id=>{scene.release();material=id;take.add('material',id);};
  const release=()=>{scene.release();take.releasePaint(1);};
  const states=[];
  for(let frame=0;frame<20;frame++){
    if(frame===1)stamp(69,55); // The held tip from the checkpoint is still in reach.
    if(frame===2){release();stamp(69,55);}
    if(dense&&frame===3)for(let i=0;i<24;i++){
      release();
      stamp(18+(i%8)*28,136+Math.floor(i/8)*26);
    }
    if(!dense&&frame===4){
      const previous={x:74,y:99},point={x:90,y:101};
      take.brush(point,pressure,previous,false);
      scene.stir(point.x,point.y,16,2,1);
    }
    if(!dense&&frame===6){select(19);stamp(86,106);stamp(137,111);}
    if(!dense&&frame===12){select(6);stamp(104,108);}
    take.clock(5/60);
    take.physics(scene.advance(5/60),true);
    take.draw(1,false);take.capture(frame===0);
    states.push(scene.bodies.filter(b=>b.mat===20).map(b=>({
      fields:[b.x,b.y,b.r,b.vx,b.vy,b.phase,b.age,b.size,b.beat,b.rotation,b.tilt,b.recoil,b.flash,
              b.arrangement,b.formIndex,b.colourway,b.arms.length],
      joints:b.arms.map(a=>[a.swing,a.speed,a.tip,a.tipSpeed,a.drawIn,a.impact])
    })));
  }
  const file=encodeCheckpointLoop(take,0);
  return {file:btoa(Array.from(file,b=>String.fromCharCode(b)).join('')),states,planted};
}
