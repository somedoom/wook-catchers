// Keep the command file and captured frames in one transaction. Opening the
// chooser reads only the small files. Frames are needed for USB playback.
async function access(store,mode,action){
 const db=await new Promise((resolve,reject)=>{
  const open=indexedDB.open('wook-loop-files',1);
  open.onupgradeneeded=()=>{
   open.result.createObjectStore('files',{keyPath:'id',autoIncrement:true});
   open.result.createObjectStore('frames');
  };
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>resolve(open.result);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(store,mode);
   tx.onabort=()=>reject(tx.error);
   let request;
   try{request=action(tx);}catch(error){tx.abort();reject(error);return;}
   tx.oncomplete=()=>resolve(request?.result);
  });
 }finally{db.close();}
}

export function getFiles(){
 return access('files','readonly',tx=>tx.objectStore('files').getAll());
}
export function getFrames(id){
 return access('frames','readonly',tx=>tx.objectStore('frames').get(id));
}
export function saveLoop(bytes,playback,procedural=null){
 return access(['files','frames'],'readwrite',tx=>{
  const file=tx.objectStore('files').add({bytes,procedural,time:Date.now(),count:playback.timeline.length});
  file.onsuccess=()=>{
   try{tx.objectStore('frames').add(playback,file.result);}
   catch{tx.abort();}
  };
  return file;
 });
}
export function removeLoop(id){
 return access(['files','frames'],'readwrite',tx=>{
  tx.objectStore('files').delete(id);
  tx.objectStore('frames').delete(id);
 });
}

export function simulatorLink(bytes){
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
 setTimeout(()=>URL.revokeObjectURL(url),60000);
 return 'firmware-sim.html#'+encodeURIComponent(url);
}

export function downloadFile(blob,name){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);
 link.download=name;
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
export function downloadLoop(bytes,name='wook_loop.bin'){
 downloadFile(new Blob([bytes],{type:'application/octet-stream'}),name);
}

export function crc32(bytes){
 let crc=0xffffffff;
 for(const b of bytes){
  crc^=b;
  for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return ~crc>>>0;
}
