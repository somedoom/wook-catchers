async ({mode,grid,frames,events,profile,profiles,phase,particleFrame,rings}) => {
  const {mirrorForces}=await import('./symmetry.js');
  const {createPlaybackTouch}=await import('./playback-touch.js');
  const surface=()=>Object.assign(document.createElement('canvas'),{width:240,height:240})
    .getContext('2d',{willReadFrequently:true});
  const source=surface(), output=surface(), priorOutput=surface(), samples=[];
  const input=frames.map(frame=>new ImageData(Uint8ClampedArray.from(atob(frame),b=>b.charCodeAt(0)),240,240));
  source.putImageData(input[0],0,0);
  let view={mode,grid,phase},previousView=null;
  let touch=createPlaybackTouch(output), previous=createPlaybackTouch(priorOutput);
  const initialTouch=touch;
  let contact=null,lastRelease=-Infinity,handoff=0;
  touch.reset(mode);
  function follow(next,t){
    const old=view;
    view=next;
    if(old.mode===next.mode)return;
    previousView=null;
    if(!mirrorForces[next.mode] && (contact || t-lastRelease<900)){
      // Each response keeps its context. Composite their outputs below.
      [touch,previous]=[previous,touch];
      previousView=old;
      handoff=t;
    }
    touch.reset(next.mode);
    if(contact){
      touch.start(contact.origin,contact.since,true);
      if(contact.origin!==contact.point)touch.move(contact.point,t);
    }
  }
  function draw(response,now,dt,v){
    const material=profiles?.[v.mode]??profile;
    response.draw(source,now,dt,v.mode==='kaleidoscope'?v.grid:10,false,null,particleFrame??null,
                  Array.isArray(material)?material:material?Uint8Array.from(atob(material),c=>c.charCodeAt(0)):[1.12,.95,.18],{grid:v.grid,fold:v.grid,phase:v.phase,rings});
  }
  for(const [op,t,x,y] of events){
    if(op==='i')source.putImageData(input[t],0,0);
    if(op==='v')follow({mode:['free','tiles','kaleidoscope','glass'][x],grid:y},t);
    if(op==='s'){
      const point={x,y};
      contact={origin:point,point,since:t};
      previousView=null;
      touch.start(point,t);
    }
    if(op==='m'&&contact){
      const r=Math.hypot(x-120,y-120);
      const point=r>120?{x:120+(x-120)*120/r,y:120+(y-120)*120/r}:{x,y};
      contact.point=point;
      touch.move(point,t);
      if(previousView)previous.move(point,t);
    }
    if(op==='e'||op==='c'){
      touch.end(t,op==='c');
      if(previousView)previous.end(t,op==='c');
      contact=null;
      lastRelease=op==='c'?-Infinity:t;
    }
    if(op==='p'||op==='f'){
      output.clearRect(0,0,240,240);
      priorOutput.clearRect(0,0,240,240);
      const blend=Math.min(1,Math.max(0,(t-handoff)/180));
      if(blend>=1)previousView=null;
      if(previousView)draw(previous,t,x,previousView);
      draw(touch,t,x,view);
      const active=touch===initialTouch?output:priorOutput;
      const inactive=active===output?priorOutput:output;
      if(previousView){
        active.globalAlpha=1-blend*blend*(3-2*blend);
        active.drawImage(inactive.canvas,0,0);
        active.globalAlpha=1;
      }
      if(op==='p'){
        let binary='';
        const data=active.getImageData(0,0,240,240).data;
        for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
        samples.push(btoa(binary));
      }
    }
  }
  return samples;
}
