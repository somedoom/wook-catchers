// Build an offline copy of the same viewer and worker used by the site.
export async function offlineSimulator(){
 async function asset(path,kind='text'){
  const response=await fetch(new URL(path,import.meta.url));
  if(!response.ok)throw Error('Simulator file unavailable');
  return response[kind]();
 }
 function base64(buffer){
  const bytes=new Uint8Array(buffer);
  let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
 }
 const [html,css,app,worker,wasm,font,notices,fontNotice,tilt]=await Promise.all([
  asset('firmware-sim.html'),asset('firmware-sim.css'),asset('firmware-sim.js'),
  asset('firmware-sim-worker.js','arrayBuffer'),asset('firmware-sim.wasm','arrayBuffer'),
  asset('assets/paint-desk/silkscreen.ttf','arrayBuffer'),asset('firmware-sim-notices.txt'),
  asset('assets/paint-desk/OFL.txt'),asset('tilt.js','arrayBuffer')
 ]);
 const doc=new DOMParser().parseFromString(html,'text/html');
 const style=doc.createElement('style');
 style.textContent=css.replace('assets/paint-desk/silkscreen.ttf','data:font/ttf;base64,'+base64(font));
 doc.querySelector('link[rel=stylesheet]').replaceWith(style);
 doc.querySelector('link[rel=icon]')?.remove();
 doc.querySelector('header.bar')?.remove();

 for(const [id,bytes] of [['bundledWorker',worker],['bundledEngine',wasm]]){
  const data=doc.createElement('script');
  data.id=id;
  data.type='application/octet-stream';
  data.textContent=base64(bytes);
  doc.head.append(data);
 }
 const script=doc.createElement('script');
 script.type='module';
 script.textContent=app.replace('./tilt.js','data:text/javascript;base64,'+base64(tilt)).replace(/<\/script/gi,'<\\/script');
 doc.querySelector('script[src]').replaceWith(script);

 const rights=doc.createElement('details'),heading=doc.createElement('summary'),text=doc.createElement('pre');
 rights.className='runtime-notices';
 heading.textContent='Runtime and font notices';
 text.textContent=notices+'\n\nSilkscreen\n\n'+fontNotice;
 rights.append(heading,text);
 doc.body.append(rights);
 return new TextEncoder().encode('<!doctype html>\n'+doc.documentElement.outerHTML);
}
