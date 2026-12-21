import {audioModes,createAudioVisuals} from './audio-visuals.js?v=desk';

const modes=Object.keys(audioModes);
const dense=new Set(['ripple','vortex','kaleidoscope']);
const choose=items=>items[Math.floor(Math.random()*items.length)];

// Single mode keeps the original renderer and its idle-frame optimisation.
export function createAudioMixer(ctx,reduced,selectBase){
 const $=id=>document.getElementById(id);
 const monitor=$('mixMonitor').getContext('2d');
 const narrow=matchMedia('(max-width:850px)');
 const solo=createAudioVisuals(ctx,reduced);
 const layers=['ripple','equalizer','scope'].map((mode,i)=>({
  mode,opacity:[90,52,40][i],locked:false,visible:true,angle:0,zoom:1,gain:1
 }));
 const surfaces=new Map();
 let enabled=false,elapsed=0,previous=null;
 function surface(mode){
  if(!surfaces.has(mode)){
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=240;
   surfaces.set(mode,{canvas,visual:createAudioVisuals(canvas.getContext('2d'),reduced)});
  }
  return surfaces.get(mode);
 }
 function activate(){
  selectBase(layers[0].mode);
  sync();
 }
 function setMode(index,value){
  const other=layers.find(l=>l.mode===value);
  if(other)other.mode=layers[index].mode;
  layers[index].mode=value;
  previous=null;
 }
 const rows=layers.map((layer,i)=>{
  const row=document.createElement('div');
  row.className='sound-layer';
  row.innerHTML=`<input type="checkbox" aria-label="Show layer ${i+1}">
   <select aria-label="Layer ${i+1} visualizer"></select>
   <button type="button" aria-label="Lock layer ${i+1}">Lock</button>
   <label>Opacity <input type="range" aria-label="Layer ${i+1} opacity" min="0" max="100"><output></output></label>`;
  const [show,mode,lock,opacity,out]=row.querySelectorAll('input,select,button,output');
  for(const key of modes)mode.add(new Option(audioModes[key].name,key));
  show.onchange=()=>{layer.visible=show.checked;previous=null;sync()};
  mode.onchange=()=>{setMode(i,mode.value);activate()};
  lock.onclick=()=>{layer.locked=!layer.locked;previous=null;sync()};
  opacity.oninput=()=>{layer.opacity=Number(opacity.value);out.value=layer.opacity+'%';previous=null;sync()};
  $('soundLayers').append(row);
  return {show,mode,lock,opacity,out};
 });
 function sync(){
  $('layerMix').setAttribute('aria-pressed',String(enabled));
  $('layerMix').textContent=enabled?'Layers on':'Mix layers';
  $('layerTools').hidden=!enabled;
  $('mixShuffle').disabled=layers.every(l=>l.locked||!l.visible);
  $('mixUndo').disabled=!previous;
  layers.forEach((l,i)=>{
   const {show,mode,lock,opacity,out}=rows[i];
   show.checked=l.visible;
   mode.value=l.mode;
   lock.setAttribute('aria-pressed',String(l.locked));
   lock.textContent=l.locked?'Locked':'Lock';
   opacity.value=l.opacity;
   out.value=l.opacity+'%';
  });
 }
 $('layerMix').onclick=()=>{
  enabled=!enabled;
  solo.reset();
  activate();
 };
 $('mixDepth').oninput=()=>$('depthValue').value=$('mixDepth').value+'%';
 $('mixShuffle').onclick=()=>{
  previous=layers.map(l=>({...l}));
  const fixed=l=>l.locked||!l.visible;
  const pool=modes.filter(m=>!layers.some(l=>fixed(l)&&l.mode===m));
  // Prefer one full-field texture plus line or ring details. Never duplicate a mode.
  let textured=layers.some(l=>l.visible&&l.locked&&dense.has(l.mode));
  layers.forEach((l,i)=>{
   if(fixed(l))return;
   const preferred=pool.filter(m=>dense.has(m)===!textured);
   const options=preferred.length?preferred:pool;
   l.mode=choose(options.length>1?options.filter(m=>m!==l.mode):options);
   pool.splice(pool.indexOf(l.mode),1);
   textured ||= dense.has(l.mode);
   l.opacity=(i===0?68:dense.has(l.mode)?26:40)+Math.floor(Math.random()*21);
  });
  activate();
 };
 $('mixUndo').onclick=()=>{
  previous.forEach((l,i)=>Object.assign(layers[i],l));
  previous=null;
  activate();
 };
 function reset(){
  solo.reset();
  for(const s of surfaces.values())s.visual.reset();
 }
 function draw(mode,levels,dt,playing){
  if(!enabled){solo.draw(mode,levels,dt,playing);return}
  const drift=$('mixDrift').checked;
  const depth=Number($('mixDepth').value)/100*(reduced ? .22 : 1);
  if(playing&&drift)elapsed+=dt;
  ctx.save();
  ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
  ctx.translate(120,120);ctx.globalCompositeOperation='screen';
  layers.forEach((l,i)=>{
   if(!l.visible)return;
   const s=surface(l.mode);
   s.visual.draw(l.mode,levels,dt,playing);
   if(playing&&drift&&!l.locked){
    const t=elapsed*(.23+i*.047)+i*2,step=1-Math.exp(-dt*1.6);
    l.angle+=(depth*.46*Math.sin(t)-l.angle)*step;
    l.zoom+=(1+depth*.14*(1+Math.sin(.73*t))-l.zoom)*step;
    l.gain+=(1-depth*.22*(1+Math.cos(1.32*t))-l.gain)*step;
   }
   ctx.save();
   ctx.globalAlpha=l.opacity*l.gain/100;
   ctx.rotate(l.angle);ctx.scale(l.zoom,l.zoom);
   ctx.drawImage(s.canvas,-120,-120);
   ctx.restore();
  });
  ctx.restore();
  if(narrow.matches)monitor.drawImage(ctx.canvas,0,0,160,160);
 }
 function send(action,value){
  if(!enabled)solo[action](value);
  else for(const l of layers)if(l.visible){
   let input=value;
   if(action==='touch'){
    const x=(value.x-120)/l.zoom,y=(value.y-120)/l.zoom;
    input={x:120+x*Math.cos(l.angle)+y*Math.sin(l.angle),y:120+y*Math.cos(l.angle)-x*Math.sin(l.angle)};
   }
   surface(l.mode).visual[action](input);
  }
 }
 sync();
 return {draw,reset,touch:p=>send('touch',p),rotate:a=>send('rotate',a),
  has:mode=>enabled&&layers.some(l=>l.visible&&l.mode===mode),
  setBase(mode){if(layers[0].mode!==mode){setMode(0,mode);sync()}},
  base:()=>enabled?layers[0].mode:'ripple',
  mixing:()=>enabled,
  cycle(current){
   if(!enabled)return modes[(modes.indexOf(current)+1)%modes.length];
   if(layers[0].locked||!layers[0].visible)return current;
   return modes.concat(modes).slice(modes.indexOf(current)+1).find(m=>!layers.some(l=>l.mode===m));
  }
 };
}
