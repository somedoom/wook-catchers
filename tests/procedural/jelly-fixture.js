async ({dense=false,count=18,every=1}={})=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeLoopRecording,makeTimeline}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const scene=makeMaterialPhysics();
  let seed=223,material=18;
  const pressure=185/255;
  const deposit=(x,y)=>scene.emit(material,x,y,pressure,++seed,{scale:1,dx:0,dy:0});
  deposit(95,90);
  deposit(154,98);
  scene.advance(4/60);
  const initial={mode:20,material,materialSize:100,seed,fold:10,phase:.65,flowTime:0};
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:100,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null},jellyGlow:.76
  });
  const stamp=(x,y)=>{take.brush({x,y},pressure,null,false);deposit(x,y);};
  const release=()=>{scene.release();take.releasePaint(1);};
  const states=[],clips=[[],[]],phases=new Map();
  for(let frame=0;frame<count;frame++){
    if(frame===1)stamp(158,98);
    if(frame===2){release();stamp(167,98);}
    if(dense&&frame===4)for(let i=0;i<22;i++){
      release();stamp(35+i%6*30,45+Math.floor(i/6)*36);
    }
    if(!dense&&frame===3){
      const previous={x:100,y:125},point={x:112,y:124};
      take.brush(point,pressure,previous,false);
      scene.stir(point.x,point.y,12,-1,1);
    }
    if(!dense&&frame===6){
      scene.release();material=4;take.add('material',4);
      const bell=scene.bodies.find(body=>body.mat===18);
      stamp(Math.round(bell.x+bell.r*.82),Math.round(bell.y));
      stamp(135,148);
    }
    if(!dense&&frame===8){
      scene.release();material=18;take.add('material',18);stamp(66,85);
    }
    take.clock(5/60);
    take.physics(scene.advance(5/60),true);
    const glow=(.22+frame*.143)%1;
    take.jellyGlow(glow);
    take.draw(1,false);take.capture(frame===0||frame===8,glow);
    const sample={index:frame};
    clips[frame<8?0:1].push(sample);phases.set(sample,glow);
    if(frame%every===0||frame===count-1)states.push({frame,glow,jellies:scene.bodies.filter(b=>b.mat===18).map(b=>({
      fields:[b.x,b.y,b.r,b.vx,b.vy,b.phase,b.age,b.size,b.angle,b.turn,b.spin,b.swim,b.period,b.pitch,b.hue],
      nodes:b.arms.flatMap(a=>a.nodes.map(n=>[n.x,n.y,n.px,n.py]))
    }))});
  }
  const file=encodeCheckpointLoop(take,0);
  const timeline=makeTimeline(clips,phases,{wrap:true}).map(({a,b,t})=>[a.index,b?.index??65535,t]);
  return {file:btoa(Array.from(file,b=>String.fromCharCode(b)).join('')),states,timeline};
}
