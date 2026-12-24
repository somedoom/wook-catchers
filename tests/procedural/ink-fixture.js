// Compare the unprojected paint and its lit pixels against Studio's live solver.
async (operations)=>{
  const {makeInk}=await import('/ink.js');
  const {makePigment}=await import('/pigment.js');
  const count=240*240,ink=makeInk(),pigment=makePigment();
  const resetTracer=()=>({x:111,y:115,r:3.25,vx:11,vy:-7,mat:4});
  let tracer=resetTracer(),elapsed=0;
  const palette={colours:[0xca41fb,0x55f2a1],
    ramp:Uint32Array.from({length:512},(_,i)=>i<256?0x1ca41fb:0x155f2a1),
    get elapsed(){return elapsed;}};
  const base=new ImageData(240,240);
  for(let i=0;i<count;i++){
    const x=i%240,y=Math.floor(i/240);
    base.data.set([x,y,(x+y)%256,255],i*4);
  }
  const flow=(x,y)=>({x:(120-y)*.45,y:(x-120)*.45});
  const current=(x,y)=>({x:(y-120)*.19,y:(120-x)*.27});
  function random(seed) {
    return ()=>{
      seed=(seed+0x6d2b79f5)|0;
      let bits=Math.imul(seed^seed>>>15,seed|1);
      bits^=bits+Math.imul(bits^bits>>>7,bits|61);
      return ((bits^bits>>>14)>>>0)/4294967296;
    };
  }
  function encode(array) {
    const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    let text='';
    for(let i=0;i<bytes.length;i+=0x4000)text+=String.fromCharCode(...bytes.subarray(i,i+0x4000));
    return btoa(text);
  }
  const samples=[];
  for(const [action,...args] of operations){
    if(action==='e'){
      const [x,y,pressure,scale,seed,track,solid,offset]=args;
      ink.emit(x,y,pressure,scale,random(seed),track?{palette,offset}:solid);
    }else if(action==='s')ink.stir(...args);
    else if(action==='t'){
      const [mode,mixed]=args;
      elapsed+=.02;
      ink.advance(1/60,mode===20?null:{mode,sample:flow},mixed?{sample:current}:null);
      if(mixed)ink.couple(tracer,1/60);
    }else if(action==='r'){
      ink.clear();
      tracer=resetTracer();
      elapsed=0;
    }else if(action==='p'){
      const height=new Float32Array(count),ids=new Uint8Array(count),tints=new Uint32Array(count);
      ink.paint(height,ids,tints);
      pigment.shade(base,0,{bodies:[],paint:(h,i,_finish,_deposit,t)=>ink.paint(h,i,t)},10,20);
      samples.push([height,ids,tints,pigment.rgba,Float64Array.of(tracer.vx,tracer.vy)].map(encode));
    }
  }
  return samples;
}
