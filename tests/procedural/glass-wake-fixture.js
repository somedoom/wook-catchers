async ({seed,variable,fresh})=>{
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makeEyeMotion}=await import('./eye-motion.js');
  const {makeLoopRecording}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {irisGeometry,irisInput}=await import('./iris.js');
  const {makeModeFlow}=await import('./mode-flow.js');
  const {brushForDisplay}=await import('./brush.js');
  const scene=makeMaterialPhysics(),flow=makeModeFlow(),mode=15;
  const offset=seed;
  let randomSeed=40992;
  const eye=makeEyeMotion(()=>{},()=>((randomSeed=(1664525*randomSeed+1013904223)>>>0)/4294967296));
  eye.enter();

  // Arm Glass eye with a moving 5 × 3 school and jets from the previous swim.
  let material=18,phase=.65,flowTime=1.375;
  for(let i=0;i<15;i++){
    const x=(.23+i%5*.135)*240,y=(.29+Math.floor(i/5)*.19)*240;
    scene.emit(18,x,y,.5,++seed,{dx:0,dy:0,scale:1.15});
    scene.release();
    // The last bell can be unsimulated at arming, between pointer and RAF.
    if(!fresh||i<14)scene.advance((3+i%2)/60);
  }
  const initial={mode,material,materialSize:115,seed,fold:10,phase,flowTime};
  const take=makeLoopRecording(initial,{timed:true});
  take.irisCheckpoint=captureCheckpoint(scene.checkpoint(),{
    ...initial,size:115,grid:2,brushDistance:0,colour:{hue:0,saturation:100,brightness:100},
    iris:{sites:[],surface:null},eye:eye.pose
  });
  const input=(x,y)=>irisInput(x,y,irisGeometry(mode,eye.pose,flowTime+phase,false),mode);
  function stir(x,y,dx,dy,size){
    const p=input(x,y);
    scene.stir(p.x,p.y,dx,dy,size);
  }
  let last=null,distance=0;
  function paint(x,y){
    const quantize=v=>Math.round(v*240*65536)/65536;
    const p={x:quantize(x),y:quantize(y)};
    const dx=last?p.x-last.x:0,dy=last?p.y-last.y:0,length=Math.hypot(dx,dy);
    const size=brushForDisplay(material,mode,10,2),scale=size/100;
    const spacing=(material===4?10:56)*scale;
    eye.direct(p,mode);
    take.brush(p,.5,last,false,size);
    function emit(x,y){
      const q=input(x,y);
      scene.emit(material,q.x,q.y,.5,++seed,{dx,dy,scale:scale*(material===4?1.45:1.12),held:!last});
    }
    if(last){
      stir(p.x,p.y,dx,dy,scale);
      for(let at=spacing-distance;at<=length;at+=spacing){
        const u=at/length;
        emit(last.x+dx*u,last.y+dy*u);
      }
      distance=(distance+length)%spacing;
    }else emit(p.x,p.y);
    phase+=length*.0016+.006;
    last=p;
  }
  function release(){
    last=null;
    distance=0;
    scene.release();
    if(material===18)take.releasePaint(1);
  }

  // A blink and a brush overlap the previous swim. Mixed frame intervals
  // produce both one- and two-step batches under the same pointer path.
  const frames=[],arms=[],cadence=[.01666667,.03333333,.01666667,.018,.01666667,.025,.01666667];
  for(let i=0;i<125;i++){
    const t=i%60,dt=variable?cadence[(i+offset)%cadence.length]:cadence[0];
    if(i===60){material=4;scene.release();take.add('material',4);}
    if(i<120&&t===3){paint(.34,.38);eye.wince(last,mode);release();}
    if(t>=6&&t<18)paint(.34+(t-6)*.022,.46+(t-6)*.018);
    if(t===18)release();
    take.clock(dt);
    eye.step(dt,!!last,false,stir,mode);
    take.eyeState(eye.pose);
    const steps=scene.advance(dt,flow.set(mode,flowTime,10,{eye:eye.pose}));
    flowTime+=dt;
    take.physics(steps,true);
    if(i%5!==4)continue;
    take.jellyGlow(.3);take.draw(1,false);take.capture(!frames.length,.3);
    // Compare arm poses near the end of each stroke.
    if(frames.length===11||frames.length===21){
      for(const b of scene.bodies)if(b.mat===18){
        for(const a of b.arms)for(const n of a.nodes)arms.push([n.x,n.y,n.px,n.py]);
      }
    }
    frames.push(scene.bodies.filter(b=>b.mat===4).map(b=>[b.x,b.y,b.vx,b.vy]));
  }
  const file=encodeCheckpointLoop(take,0);
  return {file:btoa(Array.from(file,b=>String.fromCharCode(b)).join('')),frames,arms};
}
