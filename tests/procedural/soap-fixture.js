async () => {
  const {makeLoopRecording,encodeLoop}=await import('./loops.js');
  const {makeMaterialPhysics}=await import('./material-physics.js');
  const {makePigment}=await import('./pigment.js');
  const {makeLiquidOptics}=await import('./liquid-optics.js');
  const {makeModeFlow}=await import('./mode-flow.js');
  const {brushSpacing}=await import('./visuals.js');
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
  const flow=makeModeFlow(), warp=createMaterialEffects();
  const initial={mode:20,material:2,materialSize:100,fold:10,
                 seed:100,phase:Math.fround(.65),flowTime:Math.fround(.29)};
  const record=makeLoopRecording(initial);
  const snapshots=[],telemetry=[];
  let {mode,seed,flowTime}=initial;
  let remainder=0,size=100,grid=2,tint=0,point=null;
  function place(x,y,pressure,connect=false){
    const to={x,y},from=connect?point:null;
    record.brush(to,pressure/255,from,false,size);
    const dx=from?x-from.x:0,dy=from?y-from.y:0,scale=size/100;
    const distance=Math.hypot(dx,dy),gap=brushSpacing[2]*scale;
    const deposit=(px,py)=>physics.emit(2,px,py,pressure/255,++seed,
      {dx,dy,scale,tint,held:!from||distance<.15});
    if(!from){remainder=0;deposit(x,y);}
    else{
      physics.stir(x,y,dx,dy,scale);
      for(let at=gap-remainder;at<=distance;at+=gap)deposit(from.x+dx*(at/distance),from.y+dy*(at/distance));
      remainder=(remainder+distance)%gap;
    }
    point=to;
  }
  function capture(tick) {
    const layer=pigment.shade(background,flowTime,physics,10,mode);
    const prototype=CanvasRenderingContext2D.prototype, old=prototype.putImageData;
    let raw;
    prototype.putImageData=function(image,...args){raw=image;return old.call(this,image,...args);};
    let rendered;
    try{rendered=optics(layer,physics,background);}
    finally{prototype.putImageData=old;}
    output.fillStyle='#000';output.fillRect(0,0,240,240);
    output.drawImage(mode===7?warp(rendered,7,flowTime,10,{grid,x:120,y:120,dx:0,dy:0}):rendered,0,0);
    snapshots.push({tick,hasBurst:physics.bursts.length>0,raw:encode(raw?.data??new Uint8ClampedArray(240*240*4)),
                    screen:encode(output.getImageData(0,0,240,240).data)});
  }
  for(let tick=0;tick<96;tick++){
    if(tick===0){place(110,123,165);place(201,145,105);}
    if(tick===1){place(186,125,207,true);place(172,108,175,true);}
    if(tick===3){tint=0x1bb4195;record.add('tint',187,65,149);size=135;remainder*=1.35;place(104,108,210);}
    if(tick===4){place(146,125,188,true);place(159,139,188,true);}
    if(tick===8){mode=7;grid=5;record.add('mode',mode);record.add('grid',grid);}
    if(tick===18){
      const b=physics.bubbles[0];
      record.add('pop',Math.round(b.x),Math.round(b.y),Math.round(b.r));
      physics.pop(b);
    }
    if(tick===22){tint=0;record.add('naturalTint');place(83,80,181);}
    if(tick===63){record.add('reset');physics.clear();mode=20;grid=2;tint=0;flowTime=0;seed=10;}
    if(tick===65){place(22,119,208);place(120,119,220,true);}
    record.capture(tick===0||tick===8||tick===63);
    for(let i=0;i<5;i++){
      physics.advance(1/60,mode===7?flow.set(mode,flowTime,10,{}):null);
      flowTime+=1/60;
    }
    telemetry.push([tick,mode,grid,physics.bubbles.length,physics.bursts.length]);
    for(const b of physics.bubbles)telemetry.push(['f',b.x,b.y,b.r,b.vx,b.vy,b.age,b.axis,b.squash]);
    for(const b of physics.bursts)telemetry.push(['b',b.x,b.y,b.r,b.phase,b.age,b.vx,b.vy,b.duration]);
    if([0,4,6,8,18,22,46,57,63,94,95].includes(tick))capture(tick);
  }
  return {file:encode(encodeLoop(record,0)),snapshots,telemetry};
}
