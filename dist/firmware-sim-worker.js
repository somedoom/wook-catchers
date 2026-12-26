const rasterBytes=240*240*4;
let engine;
async function loadEngine(bytes,url){
 if(!bytes){
  const response=await fetch(url);
  if(!response.ok)throw Error('Simulator download failed');
  bytes=await response.arrayBuffer();
 }
 const {instance}=await WebAssembly.instantiate(bytes,{});
 instance.exports._initialize();
 return instance.exports;
}

let loading;
self.onmessage=async ({data})=>{
 const {type,token}=data;
 try{
  if(type==='open'){
   loading??=loadEngine(data.engineBytes,data.engineURL);
   engine=await loading;
   const file=new Uint8Array(data.bytes);
   const capacity=engine.wook_capacity();
   if(!file.length||file.length>capacity){
    engine.wook_open(0);
    self.postMessage({type,token,result:1,frames:0});
    return;
   }
   new Uint8Array(engine.memory.buffer,engine.wook_input(),file.length).set(file);
   const result=engine.wook_open(file.length);
   self.postMessage({type,token,result,frames:engine.wook_frames(),version:file[4]});
   return;
  }
  if(!engine)return;
  if(type==='touch'){
   // A pending draw can be ahead of the last frame shown by the page.
   if(data.pinned>=0&&!engine.wook_render(data.pinned,data.now,0))throw Error('Cannot restore visible frame');
   engine.wook_touch(data.kind,data.x,data.y,data.now);
  }
  if(type==='clear')engine.wook_reset_touch();
  if(type==='draw'){
   engine.wook_tilt(data.tiltX??0,data.tiltY??0,data.now);
   if(!engine.wook_render(data.frame,data.now,data.elapsed))throw Error('Cannot render frame');
   const pixels=new Uint8ClampedArray(engine.memory.buffer,engine.wook_pixels(),rasterBytes).slice();
   self.postMessage({type,token,frame:data.frame,mirror:!!engine.wook_mirror(),fluid:!!engine.wook_fluid(),pixels},[pixels.buffer]);
  }
 }catch{
  self.postMessage({type:'error',token});
 }
};
