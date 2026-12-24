async (options) => {
  const {extended=false,glitter=false,mixed=false,checkpoint=false,timed=false,effect=20,lava=false}=options??{};
  const {makeLoopRecording,encodeLoop}=await import('./loops.js');
  const {captureCheckpoint,encodeCheckpointLoop}=await import('./loop-checkpoint.js');
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const {makeLiquidOptics}=await import('./liquid-optics.js');
  const {makeModeFlow}=await import('./mode-flow.js');
  const {makeWater}=await import('./water.js');
  const {brushSpacing}=await import('./visuals.js');
  const {makeResponseRecorder}=await import('./material-touch.js');
  const {tintNow}=await import('./material-colour.js');
  const {createMaterialEffects}=await import('./material-effects.js');
  const encode=data=>{
    let binary='';
    for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(binary);
  };
  const image=()=>Object.assign(document.createElement('canvas'),{width:240,height:240})
    .getContext('2d',{willReadFrequently:true});
  const light=image(), output=image();
  const gradient=light.createLinearGradient(0,0,195,240);
  for(const [at,colour] of [[0,'#302644'],[.27,'#a5cad6'],[.34,'#46394e'],[.55,'#211d30'],[.81,'#c19071'],[1,'#47445e']])
    gradient.addColorStop(at,colour);
  light.fillStyle=gradient;light.fillRect(0,0,240,240);
  const background=light.getImageData(0,0,240,240);
  const physics=makeMaterialPhysics(), pigment=makePigment(), optics=makeLiquidOptics();
  const water=effect===3?makeWater():null;
  water?.enter(effect);
  const flow=makeModeFlow(), warp=createMaterialEffects(), response=makeResponseRecorder();
  const initial={mode:effect,material:lava?6:glitter?4:2,materialSize:100,fold:10,
                 seed:100,phase:Math.fround(.65),flowTime:Math.fround(.29)};
  let record=makeLoopRecording(initial);
  const snapshots=[],telemetry=[],tints=[];
  let {mode,seed,flowTime,material}=initial;
  let remainder=0,size=100,grid=2,tint=0,point=null;
  const gesture={x:120,y:120,dx:0,dy:0,held:false,focusX:120,focusY:120};
  let palette=null, stopsPhase=0, clock=0, phase=initial.phase, folds=10;
  function startPalette(swatches,centiseconds){
    record.add('palette',swatches.length,centiseconds);
    for(const value of swatches)record.add('swatch',value>>16&255,value>>8&255,value&255);
    const ramp=new Uint32Array(swatches.length*256), started=clock;
    for(let i=0;i<ramp.length;i++){
      const j=Math.floor(i/256),a=swatches[j].toString(16).padStart(6,'0');
      const b=swatches[(j+1)%swatches.length].toString(16).padStart(6,'0');
      output.fillStyle='color-mix(in oklch shorter hue,#'+a+' '+(1-(i%256)/256)*100+'%,#'+b+')';
      output.fillRect(0,0,1,1);
      const [r,g,b8]=output.getImageData(0,0,1,1).data;
      ramp[i]=0x1000000|r<<16|g<<8|b8;
    }
    palette={colours:swatches,ramp, get elapsed(){return (clock-started)*100/centiseconds;}};
  }
  function usePhase(value){
    stopsPhase=value;
    const raw=Math.round(value*65536);
    record.add('phase',raw&255,raw>>8&255,raw>>16&255);
  }
  function chooseMaterial(next){
    material=next;remainder=0;physics.release();record.add('material',next);
  }
  function place(x,y,pressure,connect=false,fresh=!connect){
    const to={x,y},from=connect?point:null;
    const rim=!!from&&mode===0&&Math.hypot(x-120,y-120)>97;
    if(rim){
      const turn=Math.atan2(y-120,x-120)-Math.atan2(from.y-120,from.x-120);
      phase+=Math.atan2(Math.sin(turn),Math.cos(turn))*.8;
    }
    if(water&&palette)usePhase(stopsPhase);
    record.brush(to,pressure/255,from,rim,size,effect===3&&!from&&!fresh);
    water?.touch(to,from,pressure/255,size/100,fresh);
    const dx=from?x-from.x:0,dy=from?y-from.y:0,scale=size/100;
    const distance=Math.hypot(dx,dy),gap=brushSpacing[material]*scale;
    const deposit=(px,py,along=0)=>physics.emit(material,px,py,pressure/255,++seed,
      {dx,dy,scale,tint:palette ? {palette,offset:stopsPhase+along-palette.elapsed} : tint,
       held:!from||distance<.15});
    if(!from){remainder=0;deposit(x,y);}
    else{
      physics.stir(x,y,dx,dy,scale);
      for(let at=gap-remainder;at<=distance;at+=gap)deposit(from.x+dx*(at/distance),from.y+dy*(at/distance),at/80);
      remainder=(remainder+distance)%gap;
    }
    phase+=distance*.0016+.006;
    point=to;
  }
  function capture(tick) {
    const prototype=CanvasRenderingContext2D.prototype, old=prototype.putImageData;
    let raw;
    prototype.putImageData=function(image,...args){raw=image;return old.call(this,image,...args);};
    let rendered;
    try{rendered=optics(pigment.shade(background,lava?flowTime+phase:flowTime,physics,10,mode),physics,background,0,pigment);}
    finally{prototype.putImageData=old;}
    output.fillStyle='#000';output.fillRect(0,0,240,240);
    const input={...gesture,grid};
    output.drawImage(mode===20||mode===3?rendered:warp(rendered,mode,flowTime+phase,folds,input),0,0);
    const pose=warp.pose;
    if(timed&&mode===13&&pose)record.footprint(pose.footprint);
    const profile=mixed?response(pigment,(target,layer)=>{
      target.drawImage(mode===20||mode===3?layer:warp(layer,mode,flowTime+phase,folds,input,true),0,0);
    }):null;
    snapshots.push({tick,pose,profile:profile?.length>3?encode(profile):null,hasBurst:physics.bursts.length>0,raw:encode(raw?.data??new Uint8ClampedArray(240*240*4)),
                    screen:encode(output.getImageData(0,0,240,240).data)});
  }
  for(let tick=0;tick<(checkpoint?28:96);tick++){
    if(tick===0){place(110,123,165);place(201,145,105);}
    if(tick===1){place(186,125,207,true);place(172,108,175,true);}
    if(tick===3){
      if(extended){startPalette([0xff415f,0x27cee9,0xffe354],125);usePhase(2.5);}
      else{tint=0x1bb4195;record.add('tint',187,65,149);}
      if(mixed)chooseMaterial(2);
      size=135;remainder*=1.35;place(104,108,210);
    }
    if(tick===4){if(extended)usePhase(1.75);place(146,125,188,true);place(159,139,188,true);}
    if(extended&&tick===6){
      startPalette([0xffffff,0x000000,0xb65cff,0xff9d32],checkpoint?125:75);
      usePhase(3.875);
      if(lava&&mixed)chooseMaterial(4);
      place(136,112,175);
    }
    if(tick===8){
      mode=effect!==20?effect:extended?0:7;grid=extended?2:5;
      record.add('mode',mode);
      if(extended){folds=8;record.add('fold',folds);}
      else record.add('grid',grid);
    }
    if(lava&&mixed&&tick===17){
      chooseMaterial(6);place(113,106,192);
      chooseMaterial(2);place(112,108,175);
    }
    if(checkpoint&&tick===18){
      record=makeLoopRecording({mode,material,fold:folds,materialSize:size,seed,phase,flowTime},{timed});
      if(water&&palette){
        record.add('palette',palette.colours.length,125);
        for(const value of palette.colours)record.add('swatch',value>>16&255,value>>8&255,value&255);
      }
    }
    if(tick===18&&!lava&&physics.bubbles.length){
      const b=extended?physics.bubbles.find(b=>b.tint?.palette):physics.bubbles[0];
      if(b){record.add('pop',Math.round(b.x),Math.round(b.y),Math.round(b.r));
      physics.pop(b);}
    }
    if(tick===22){tint=0;palette=null;record.add('naturalTint');if(mixed)chooseMaterial(lava?6:4);place(83,80,181);}
    if(tick===63){record.add('reset');physics.clear();mode=20;grid=2;folds=10;tint=0;palette=null;flowTime=clock=0;phase=.65;seed=10;}
    if(tick===65){place(22,119,208);place(120,119,220,true);}
    if(timed && tick>=18){
      function batch(dt,advanceFlow,action){
        record.clock(dt);
        clock+=dt;
        action?.();
        const steps=physics.advance(dt,water??(mode!==20?flow.set(mode,flowTime,folds,gesture):null));
        if(advanceFlow)flowTime+=dt;
        if(mode===6&&gesture.held)record.grip(gesture);
        record.physics(steps,advanceFlow);
      }
      Object.assign(gesture,{x:112.25+tick,y:100.5,dx:2.3125,dy:-3.75,
        held:tick<23,focusX:128.375+tick,focusY:146.25-tick});
      batch(tick%2?.039:.054,tick%3!==0,mode===3&&tick===19?()=>{
        place(120,120,175);
        place(141,117,192,true);
        place(151,104,180,false,false);
      }:mode===3&&tick===23?()=>{
        place(91,99,175);
        place(83,117,180,true);
        place(89,144,175,true);
      }:null);
      batch(tick%2?.037:.031,true,tick===19?()=>place(146.1250152587890625,111.25,175.25,true):null);
    }else{
      for(let i=0;i<5;i++){
        physics.advance(1/60,water??(mode!==20?flow.set(mode,flowTime,folds,{}):null));
        flowTime+=1/60;clock+=1/60;
      }
    }
    if(timed&&tick>=18&&mode===13)record.focus(gesture.focusX,gesture.focusY);
    if(checkpoint && tick<18){
      record.capture(tick===0||tick===8||tick===63);
      continue;
    }
    if(checkpoint && tick===18)record.checkpoint=captureCheckpoint(physics.checkpoint(),{
      mode,material,size,fold:folds,grid,seed,phase,flowTime,brushDistance:remainder,
      colour:{hue:0,saturation:100,brightness:100},origin:record.origin,palette,vortex:water?.vortexState()
    });
    const frame=checkpoint?tick-18:tick;
    telemetry.push([frame,mode,grid,physics.bubbles.length,physics.bursts.length]);
    for(const b of physics.bubbles)telemetry.push(['f',b.x,b.y,b.r,b.vx,b.vy,b.age,b.axis,b.squash]);
    for(const b of physics.bursts)telemetry.push(['b',b.x,b.y,b.r,b.phase,b.age,b.vx,b.vy,b.duration]);
    for(const b of physics.bodies){
      if(b.mat===6)telemetry.push(['l',b.x,b.y,b.r,b.vx,b.vy,b.warmth,b.travelX,b.travelY]);
      else telemetry.push(['g',b.x,b.y,b.r,b.vx,b.vy,b.age,b.angle,b.spin]);
    }
    tints.push([frame,...physics.bubbles.map(b=>tintNow(b.tint)),-1,...physics.bursts.map(b=>tintNow(b.tint))]);
    if(timed||(mixed?[0,4,6,8,18,22,57,63,94,95]:glitter?[0,4,8,18,22,63,95]:extended?[4,6,8,18,22,46,63]:[0,4,6,8,18,22,46,57,63,94,95]).includes(tick))capture(frame);
    if(mode===3)record.draw(1,true);
    record.capture(tick===0||tick===8||tick===63||checkpoint&&tick===18);
  }
  const legacy=encodeLoop(record,0);
  return {file:encode(checkpoint?encodeCheckpointLoop(record,0):legacy),
    legacyCheckpoint:timed&&!lava&&!water?encode(encodeCheckpointLoop({...record,timedClips:undefined},0)):null,
    snapshots,telemetry,tints};
}
