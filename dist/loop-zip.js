import {downloadFile,crc32,loopFilename} from './loop-files.js';
import {offlineSimulator} from './firmware-sim-pack.js';

// The supplied kits are single-disk classic ZIPs without an archive comment.
// Leave all original entries (including the installer permissions) intact.
// Insert stored loop files before the directory and extend its index.
export function withLoops(kit,files,simulator=null){
 const entries=[];
 const text=new TextEncoder();
 const used=new Set();
 for(const file of files){
  const {id,bytes,procedural}=file;
  if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid saved loop');
  const base=loopFilename(file).slice(0,-4);
  let stem=base,n=2;
  while(used.has(stem.toLowerCase()))stem=base+' ('+(n++)+')';
  used.add(stem.toLowerCase());
  const name=stem+'.bin';
  entries.push({path:'Loops/'+name,bytes});
  if(procedural)entries.push({path:'Simulator/'+name,bytes:procedural});
 }
 if(entries.length>files.length){
  if(!simulator)throw Error('Simulator required');
  entries.push({path:'Simulator/Open firmware simulator.html',bytes:simulator},
   {path:'Simulator/README.txt',bytes:text.encode(
    `Open “Open firmware simulator.html” in your browser. Choose one of the .bin files in this folder, then click Play or scrub the timeline. Tap, hold or drag the display to test touchback. The simulator works offline.

The files in Simulator are for the simulator. To play a saved loop on the pendant, use Send via USB on the firmware page after installing the correct kit for your board.
`
   )});
 }
 const view=new DataView(kit.buffer,kit.byteOffset,kit.length);
 const end=kit.length-22;
 const start=view.getUint32(end+16,true);
 const count=view.getUint16(end+10,true);
 if(view.getUint32(end,true)!==0x06054b50 || view.getUint32(end+4,true)!==0 ||
    view.getUint16(end+8,true)!==count || view.getUint16(end+20,true)!==0 ||
    start+view.getUint32(end+12,true)!==end || view.getUint32(start,true)!==0x02014b50 ||
    count+entries.length>=65535)throw Error('Unsupported kit');
 const content=[kit.subarray(0,start)],index=[kit.subarray(start,end)];
 let offset=start;
 for(const {path,bytes} of entries){
  const name=text.encode(path);
  const local=new Uint8Array(30+name.length);
  const header=new DataView(local.buffer);
  header.setUint32(0,0x04034b50,true);
  header.setUint16(4,20,true);
  header.setUint16(6,0x0800,true); // UTF-8 names
  header.setUint16(12,33,true); // DOS epoch, 1 January 1980
  header.setUint32(14,crc32(bytes),true);
  header.setUint32(18,bytes.length,true);
  header.setUint32(22,bytes.length,true);
  header.setUint16(26,name.length,true);
  local.set(name,30);
  const entry=new Uint8Array(46+name.length);
  const info=new DataView(entry.buffer);
  info.setUint32(0,0x02014b50,true);
  info.setUint16(4,20,true);
  entry.set(local.subarray(4,30),6);
  info.setUint32(42,offset,true);
  entry.set(name,46);
  content.push(local,bytes);
  index.push(entry);
  offset+=local.length+bytes.length;
 }
 const tail=kit.slice(end);
 const footer=new DataView(tail.buffer);
 const size=index.reduce((n,part)=>n+part.length,0);
 if(offset+size>=0xffffffff)throw Error('Kit too large');
 footer.setUint16(8,count+entries.length,true);
 footer.setUint16(10,count+entries.length,true);
 footer.setUint32(12,size,true);
 footer.setUint32(16,offset,true);
 return new Blob([...content,...index,tail],{type:'application/zip'});
}

export async function downloadKit(kit,files){
 const [response,simulator]=await Promise.all([
  fetch(kit.url),files.some(file=>file.procedural)?offlineSimulator():null
 ]);
 if(!response.ok)throw Error('Firmware unavailable');
 const archive=withLoops(new Uint8Array(await response.arrayBuffer()),files,simulator);
 downloadFile(archive,kit.file);
}
