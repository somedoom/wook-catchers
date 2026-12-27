import {flatMirror} from './symmetry.js';
import {createLiveFade} from './live-fade.js';
import {makePrismBloom} from './prism-bloom.js';
import {makeTilt} from './tilt.js';
import {makePixelMelt,meltDuration} from './pixel-melt.js';
import {makeModeFlow} from './mode-flow.js';
import {makeWater} from './water.js';
import {setupMaterialColour,secondsPerStop} from './material-colour.js?v=paint1';
import {makeIrisView,irisGeometry,irisInput,isParticleEye,samplesIrisClip} from './iris.js';
import {makeIrisParticles} from './iris-particles.js';
import {makeEyeMotion,isEye} from './eye-motion.js';
import {brushForDisplay,makeStrokeFilter} from './brush.js';
import {naturalColour,packColour,grade} from './colour.js';
import {makeMaterialPhysics} from './material-physics.js';
import {makeLiquidOptics} from './liquid-optics.js';
import {paintFreeSchool} from './moon-light.js';
import {makeResponseRecorder} from './material-touch.js';
const captureResponse=makeResponseRecorder(),responses=new WeakMap();
import {makePigment} from './pigment.js';
import {makeIllumination} from './illumination.js';
import {createMaterialEffects} from './material-effects.js';
import {materials,materialNotes,brushSpacing,makeRenderer,shelfIds,spriteIndex} from './visuals.js';
import {captureFilms,createPops,grainFilms,bloomFilms} from './loop-bubbles.js';
import {captureMotion} from './loop-motion.js';
import {bookmark,closeTake} from './loop-return.js';
import {FPS,blends,captureFrame,makeTimeline,showFrame,makeLoopRecording,encodeLoop} from './loops.js';
import {captureCheckpoint,encodeCheckpointLoop} from './loop-checkpoint.js';
import {createPlaybackTouch} from './playback-touch.js';
import {FREE_PLAY,defaultFolds,defaultGrid,mirrorGrids,foldCounts,liveBanks,liveModes,visibleModes,playbackModes,touchTuning} from './touch-controls.js';
const $=id=>document.getElementById(id);
const paths={folder:'M2 19V5h8l2 3h9v3M2 19l3-8h17l-3 8Z',studio:'M3 5h18v14H3z M8 5v14',loops:'M3 8h13l-2-2m2 2-2 2 M21 16H8l2 2m-2-2 2-2 M3 8v5m18 3v-5',help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3 M12 17h.01',chip:'M7 7h10v10H7z M10 2v3m4-3v3M10 19v3m4-3v3M2 10h3m-3 4h3m14-4h3m-3 4h3',blocks:'M3 11l5-3 5 3v6l-5 3-5-3z M3 11l5 3 5-3m-5 3v6 M12 6l4-2 5 3v6l-5 3',spark:'M13 2c0 5 2 8 7 9-5 1-7 4-7 9-1-5-3-8-8-9 5-1 7-4 8-9z M4 2v5m-2-2h5',left:'M14 5l-7 7 7 7',right:'M9 5l7 7-7 7',expand:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',cube:'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5m-9 5v10',reset:'M3 10a9 9 0 1 1 2 8 M3 4v6h6',record:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',play:'M5 3l15 9-15 9z',pause:'M8 5v14m8-14v14',stop:'M5 5h14v14H5z',download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',close:'M6 6l12 12M18 6 6 18'};
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','stop'].includes(n)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
let mat=shelfIds[0],mode=FREE_PLAY,matPage=0,modePage=0,blend=0,phase=.65,fold=defaultFolds,seed=crypto.getRandomValues(new Uint32Array(1))[0];
const glowPhase=new WeakMap();
let bpm=96,beatOrigin=performance.now(),beatOffset=0,taps=[];
const beatAt=now=>beatOffset+(now-beatOrigin)*bpm/60000;
function setTempo(value,sync=false){
 const now=performance.now();
 beatOffset=sync?0:beatAt(now)%1;beatOrigin=now;
 bpm=Math.max(40,Math.min(220,Math.round(value)));
 $('jellyBpm').value=$('jellyRate').value=bpm;
 if(state==='recording'){
  recording.add('tempo',bpm,Math.round(beatOffset*255));
  activity();settleUntil=Math.max(settleUntil,now+240000/bpm);
 }
}
$('jellyBpm').onchange=e=>setTempo(e.target.valueAsNumber||bpm);
$('jellyRate').oninput=e=>setTempo(e.target.valueAsNumber);
$('jellyTap').onclick=()=>{
 const now=performance.now();
 if(now-taps.at(-1)>1600)taps=[];
 if(now-taps.at(-1)<240)return;
 taps.push(now);if(taps.length>6)taps.shift();
 setTempo(taps.length<2?bpm:60000*(taps.length-1)/(now-taps[0]),true);
};
let activePointer=null,point=null,keyboard={x:120,y:120},flowTime=0,strokeTick=0,lastActivity=-Infinity;
let recording, recordedLoop, opening, ending;
const pupilPoses=new WeakMap(),irisFrames=new WeakMap();
let state='live',clips=[],timeline=[],forceClip=false,epoch=0,playStart=0,frameTotal=0,nextSample=-Infinity,lastRecorded=-Infinity;
const screen=$('screen'),ctx=screen.getContext('2d',{willReadFrequently:true});
const pigment=makePigment(),physics=makeMaterialPhysics(),liquidOptics=makeLiquidOptics();
const scene=document.createElement('canvas');scene.width=scene.height=240;
const sceneCtx=scene.getContext('2d');
// Use one studio reflection for the material across all live modes.
const softbox=sceneCtx.createLinearGradient(0,0,195,240);
for(const [at,colour] of [[0,'#302644'],[.27,'#a5cad6'],[.34,'#46394e'],[.55,'#211d30'],[.81,'#c19071'],[1,'#47445e']])softbox.addColorStop(at,colour);
sceneCtx.fillStyle=softbox;sceneCtx.fillRect(0,0,240,240);
const studioLight=sceneCtx.getImageData(0,0,240,240);
const outgoing=document.createElement('canvas');outgoing.width=outgoing.height=240;
const liveFade=createLiveFade(screen,outgoing.getContext('2d'));
let transitionStart=-Infinity;
const TRANSITION_MS=680;
const preview=document.createElement('canvas');preview.width=preview.height=240;
const previewCtx=preview.getContext('2d',{willReadFrequently:true});
let playbackTouch=createPlaybackTouch(ctx);
let previousTouch=createPlaybackTouch(ctx);
const touchLayer=document.createElement('canvas');
touchLayer.width=touchLayer.height=240;
const touchLayerCtx=touchLayer.getContext('2d');
let previousFrame=null, handoffStart=0, lastRelease=-Infinity;
const frameModes = new WeakMap(),pops=createPops();
let activeMode = null;
let playbackContact = null;
let displayedFrame = null, displayedPosition=null;

function followFrame(key, now) {
 const prior=displayedFrame;
 displayedFrame=key;
 const recorded = frameModes.get(key);
 const nextMode = recorded?.mode ?? recordedLoop?.initial.mode ?? FREE_PLAY;
 if (nextMode === activeMode) return;
 // Blend both responses on the same moving footage. Never freeze the last
 // picture or treat a finger held across the boundary as a second tap.
 previousFrame=null;
 // Keep the old mode's elastic field off the incoming mirror.
 if(activeMode!==null && !flatMirror(nextMode) && (playbackContact || now-lastRelease<900)){
  [previousTouch,playbackTouch]=[playbackTouch,previousTouch];
  previousFrame=prior;
  handoffStart=now;
 }
 activeMode = nextMode;
 const {name, playback} = liveModes[activeMode];
 playbackTouch.reset(playback);
 const gestures = playbackModes[playback];
 $('touchHint').textContent = name;
 $('touchHint').title = `Tap · ${gestures.tap} Hold · ${gestures.hold} Drag · ${gestures.drag}`;
 syncFoldControl();
 // Carry the original contact time across a cut so a hold stays a hold.
 if (playbackContact&&!playbackContact.film) {
  const {origin, current, since} = playbackContact;
  playbackTouch.start(origin, since, true);
  if (origin !== current) playbackTouch.move(current, now);
 }
}
for(const n of mirrorGrids)$('mirrorGrid').add(new Option(n+' × '+n,n));
for(const count of foldCounts)$('folds').add(new Option(count,count));
for(const {id,name,min,max,initial} of touchTuning){
 const label=document.createElement('label'),input=document.createElement('input');
 Object.assign(input,{id,type:'range',min,max,value:initial});
 label.append(name,input);$('touchTuning').append(label);
}
$('materialCount').textContent=shelfIds.length;
$('modeCount').textContent=visibleModes.length;
let playbackFolds=null;
const warpMaterials=createMaterialEffects();
const bloom=makePrismBloom(inner=>eachTrace(take=>take.bloomOpen(inner)));
const pixelMelt=makePixelMelt();
let effectHistory=null,paintHistory=null,inkPainted=false;
function eachTrace(apply){
 if(state==='recording')apply(recording);
 if(effectHistory)apply(effectHistory);
 if(paintHistory)apply(paintHistory);
}
const fullHint='Dish full. Tilt to move the grains or Reset to clear the dish.';
function grainActivity(){
 if(mode!==9||!hasPaint||state==='processing'||state==='playback')return;
 activity();settleUntil=Math.max(settleUntil,lastActivity+meltDuration);
}
const tilt=makeTilt(grainActivity,()=>{
 if(state==='processing')return;
 pixelMelt.reform(!pixelMelt.held,performance.now());grainActivity();syncFoldControl();
});
const illumination=makeIllumination();
const gesture={illumination:false,grid:defaultGrid,x:120,y:120,dx:0,dy:0,focusX:120,focusY:120,engagement:0};
const eye=makeEyeMotion((...cue)=>{if(state==='recording')recording.add(...cue);});
gesture.eye=eye.pose;
function setLight(on){
 gesture.illumination=on;
 $('light').setAttribute('aria-pressed',String(on));
}
$('light').onclick=()=>{
 if(state!=='live')return;
 setLight(!gesture.illumination);
 activity();
 drawLive();
};
document.addEventListener('keydown',event=>{
 if(event.defaultPrevented||event.altKey||event.metaKey||event.ctrlKey||event.repeat||
    event.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return;
 if(event.key.toLowerCase()==='l')$('light').click();
});
const modeFlow=makeModeFlow();
const water=makeWater();gesture.water=water;
const irisView=makeIrisView(),irisParticles=makeIrisParticles(()=>{
 if(mode===5||mode===16)eachTrace(take=>take.irisStart());
});
let studyPlayer=null,exampleDown=false;
function geometry(){return irisGeometry(mode,eye.pose,flowTime+phase,activePointer!==null||exampleDown);}
function eyeStir(x,y,dx,dy,size){
 const shape=geometry(),p=irisInput(x,y,shape,mode);
 physics.stir(p.x,p.y,dx,dy,size);
 if(isParticleEye(mode))irisParticles.live()?.stir(p.x,p.y,dx,dy,size);
}
let tapCandidate=null,hasPaint=false,pendingPop=null;
function replayFilm(p){
 return activeMode===9?playbackTouch.grainHit(p,pops.removed):
  pops.hit(frameModes.get(displayedFrame)?.films,playbackTouch.sourcePoint(p)??p);
}
function bubbleAt(p){
 if(mode===9){
  const grain=pixelMelt.pick(p);
  return grain?{grain}:null;
 }
 if(mode===4){
  // Older petals are already baked into a full-resolution ring. Pick in
  // that ring's original coordinates and change only the selected spans.
  for(let i=bloom.rings.length-1;i>=0;i--){
   const ring=bloom.rings[i];
   if(ring===bloom.current&&!ring.sealed||!ring.films)continue;
   const q={x:120+(p.x-120)/ring.scale,y:120+(p.y-120)/ring.scale};
   const id=pops.hit(ring.films,q);
   if(id)return {ring,id};
  }
  p=bloom.pick(p);
  if(!p)return;
 }
 const sim=isParticleEye(mode)?irisParticles.live():bloom.brush??physics;
 if(!sim?.bubbles.length)return;
 function hit(x,y){
  for(let i=sim.bubbles.length-1;i>=0;i--){
   const b=sim.bubbles[i],dx=x-b.x,dy=y-b.y,c=Math.cos(b.axis),s=Math.sin(b.axis);
   const stretch=1-b.squash;
   if(Math.hypot((dx*c+dy*s)/stretch,(dy*c-dx*s)*stretch)<=b.r+2)return {sim,b};
  }
 }
 if(mode===FREE_PLAY||mode===3)return hit(p.x,p.y);
 if(!isEye(mode))return warpMaterials.pick(p,hit);
 const q=irisInput(p.x,p.y,geometry(),mode,true);
 if(!q)return;
 const n=mode===15||mode===17?3:mode===19?4:1;
 const x=q.x-120,y=q.y-120;
 for(let k=n-1;k>=0;k--){
  const a=k*Math.PI*2/n,c=Math.cos(a),s=Math.sin(a);
  const found=hit(120+x*c+y*s,120+y*c-x*s);
  if(found)return found;
 }
}
function popFilm({sim,b,grain,ring,id},p){
 if(ring){
  const film=createPops(),data=ring.films;
  film.pop(id);
  ring.image.drawImage(film.draw(ring.image.canvas,data),0,0);
  let end=0;
  for(let i=0;i<data.length;i+=8){
   if(data[i]+256*data[i+1]===id)continue;
   data.copyWithin(end,i,i+8);end+=8;
  }
  ring.films=data.slice(0,end);
  activity();drawLive();return;
 }
 if(grain){pixelMelt.pop(grain);grainActivity();drawLive();return;}
 const index=sim.bubbles.indexOf(b),count=sim.bubbles.length;
 if(!sim.pop(b))return;
 activity();settleUntil=Math.max(settleUntil,performance.now()+650);
 eachTrace(take=>{
  const xyz=[Math.round(b.x),Math.round(b.y),Math.round(b.r)];
  if((mode===5||mode===16)&&b.site)take.irisPop(...xyz,b.site.index);
  else take.soapPop(...xyz,index,count,mode===4&&sim===bloom.brush);
 });
 if(mode===2)water.touch(p,null,.85,materialSize/100,true);
 winceAt(p);drawLive();
}
function winceAt(p){
 if(isEye(mode)){eye.wince(p,mode);activity();settleUntil=performance.now()+1400;}
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let canvasGrade=naturalColour(),loopGrade=naturalColour();
const colourKeys=['hue','saturation','brightness'];
function syncColour(){
 const playing=state==='playback',g=playing?loopGrade:canvasGrade;
 $('canvasColour').setAttribute('aria-pressed',!playing);$('loopColour').setAttribute('aria-pressed',playing);
 $('loopColour').disabled=!timeline.length||state==='recording'||state==='processing';
 for(const key of colourKeys){$(key).value=g[key];$(key+'Value').value=g[key]+(key==='hue'?'°':'%');}
}
function changeColour(g){
 if(state==='playback')loopGrade=g;
 else{
  canvasGrade=g;
  if(state==='recording')activity();
  eachTrace(take=>take.add('colour',...packColour(g)));
 }
 syncColour();
}
for(const key of colourKeys){
 $(key).oninput=()=>{
  const current=state==='playback'?loopGrade:canvasGrade;
  changeColour({...current,[key]:Number($(key).value)});
 };
}
$('colourToggle').onclick=()=>{const panel=$('colourPanel');panel.hidden=!panel.hidden;$('colourToggle').setAttribute('aria-expanded',!panel.hidden);};
$('resetColour').onclick=()=>changeColour(naturalColour());
$('canvasColour').onclick=()=>live();
$('loopColour').onclick=()=>{if(state!=='playback')startPlayback();};
const strokeFilter=makeStrokeFilter();
let targetPoint=null,penPressure=.5;
$('stability').oninput=()=>$('stabilityValue').value=$('stability').value+'%';
function status(text){$('recStatus').textContent=text;}
function controls(){
 syncFoldControl();
 syncColour();
 const recording=state==='recording',playing=state==='playback';
 $('light').disabled=state!=='live';
 $('light').setAttribute('aria-pressed',String(playing?!!recordedLoop?.illumination:gesture.illumination));
 $('playhead').hidden=!playing;
 $('touchHint').hidden=!playing;
 if(!playing)$('touchHint').removeAttribute('title');
 $('jellyTempo').hidden=playing||mat!==18;
 $('play').disabled=recording||state==='processing';$('stop').disabled=!recording&&!playing;
 $('sendLoop').disabled=$('clearLoop').disabled=$('export').disabled=$('replay').disabled=!timeline.length||recording||state==='processing';
 $('replay').innerHTML=icon(playing?'stop':'play')+'<span>'+(playing?'Stop loop':'Replay')+'</span>';
 $('replay').setAttribute('aria-label',playing?'Stop loop playback':'Replay captured loop');
 $('live').innerHTML='<b></b>'+(recording?'CAPTURING':playing?'LOOP PLAYBACK':'LIVE SIMULATOR');
 $('live').classList.toggle('recording',recording);
 $('play').innerHTML=icon('play')+(recording?'Capturing…':'Play & capture');
 screen.setAttribute('aria-label',playing
  ? 'Round display. Touchback follows the recorded mode. Arrow keys move the touch point and Enter taps.'
  : 'Round display. Paint with a pointer, or use arrow keys and Enter to stamp.');
}
function releasePaint(mask){
 if(mask&1){
  // Spacing belongs to a continuous stroke. A large brush can carry
  // more than the checkpoint's 60px distance limit after a long drag.
  brushDistance=0;
  physics.release();
 }
 if(mask&2)bloom.brush?.release();
 if(mat===13||mat===18||mat===19||mat===20)eachTrace(take=>take.releasePaint(mask));
}
function clearContact(){
 playbackContact=null;
 releasePaint(3);
 tapCandidate=pendingPop=null;
 const pointer=activePointer;
 activePointer=point=targetPoint=null;
 if(pointer!==null&&screen.hasPointerCapture(pointer))screen.releasePointerCapture(pointer);
}
function live(){
 pops.reset();
 if(state!=='playback')return;
 clearContact();playbackTouch.reset();tilt.off();
 state='live';epoch++;status('Ready to record');controls();
 // Idle blank desks skip raster work. Remove the last playback frame now.
 if(!hasPaint)drawLive();
}
function activity(newClip=false){
 live();const now=performance.now();forceClip=forceClip||newClip||(now-lastActivity>450&&now-lastRecorded>450);lastActivity=now;
}
// Shelf positions are separate from the stable physics and loop file IDs.
const pageSize=6,materialPages=Math.ceil(shelfIds.length/pageSize);
function chooseMaterial(i){
 if(mode===9)tilt.manual(false);
 if(mat!==i)eachTrace(take=>take.add('material',i));
 if(i!==mat){physics.release();bloom.brush?.release();}
 mat=i;matPage=Math.floor(shelfIds.indexOf(i)/pageSize);brushDistance=0;fitBrush();materialShelf();
}
// Keep the selected brush visible even while browsing a different shelf.
function toolPicture(el,id){
 el.style.removeProperty('--tool');
 delete el.dataset.tool;
 if(id in spriteIndex)el.style.setProperty('--tool',spriteIndex[id]);
 else el.dataset.tool=materials[id][1];
}
function showTool(){
 const status=$('toolStatus'), playing=state==='playback';
 const picture=status.querySelector('i');
 picture.hidden=playing;
 if(!picture.hidden)toolPicture(status,mat);
 $('toolName').textContent=playing ? 'Touchback · '+liveModes[activeMode??mode].name :
  materials[mat][0]+' · '+liveModes[mode].name;
 screen.classList.toggle('drawing',!playing);
}
function materialShelf(){
 showTool();
 $('jellyTempo').hidden=state==='playback'||mat!==18;
 const host=$('materials'),refocus=host.contains(document.activeElement);host.replaceChildren();$('materialNote').textContent=materialNotes[mat];
 const start=matPage*pageSize;
 shelfIds.slice(start,start+pageSize).forEach(i=>{
  const [label,,tint]=materials[i],b=document.createElement('button');b.className='material';b.style.setProperty('--tint',tint);b.draggable=true;b.title=materialNotes[i];
  b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',mat===i);
  toolPicture(b,i);
  b.innerHTML='<i class="tool-pixel" aria-hidden="true"></i><span>'+label+'</span>';
  b.onclick=()=>{live();chooseMaterial(i);};b.ondragstart=e=>{e.dataTransfer.setData('application/x-wook-material',String(i));e.dataTransfer.effectAllowed='copy';};host.append(b);
 });
 if(refocus)host.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 $('matPage').textContent=(matPage+1)+' / '+materialPages;
}
const bankButtons=liveBanks.map(({name},i)=>{
 const button=document.createElement('button');
 button.className='bank';button.textContent=name;
 button.onclick=()=>{modePage=i;modeShelf();};
 $('modeBanks').append(button);
 return button;
});
function syncFoldControl(){
 showTool();
 const playing=state==='playback';
 const hint=playing ? (activeMode===0 ? '' : liveModes[activeMode]?.name)
                    : liveModes[mode].hint;
 $('gesture').hidden=!hint;
 $('gesture').textContent=hint??'';
 const fluidTilt=playing&&[3,6,20].includes(activeMode);
 tilt.show((playing?activeMode:mode)===9||fluidTilt,playing,pixelMelt.held,fluidTilt);
 $('mirrorLabel').hidden=playing||mode!==7;
 $('mirrorGrid').value=String(gesture.grid);
 $('foldLabel').hidden=(playing?activeMode!==0:!liveModes[mode].folds);
 $('folds').value=String(playing?(playbackFolds??frameModes.get(displayedFrame)?.fold??fold):fold);
}
function chooseMode(i){
 activity(mode!==i);
 if(mode!==i){
  if(hasPaint&&state==='recording')recording.freezeDraw();
  liveFade.freeze();transitionStart=hasPaint?performance.now():-Infinity;
  // Earlier paint replays through the effects it actually encountered.
  paintHistory?.add('mode',i);
  if(state==='recording')recording.add('mode',i);
  if(i===7&&gesture.grid!==defaultGrid){
   paintHistory?.add('grid',gesture.grid);
   if(state==='recording')recording.add('grid',gesture.grid);
  }
  bloom.reset();
  mode=i;water.enter(mode);fitBrush();
  pixelMelt.reset();tilt.reset();
  effectHistory=mode===4?newRecording(performance.now(),true):null;
  if(effectHistory){
   effectHistory.armedCheckpoint=exportCheckpoint(effectHistory);
   effectHistory.irisCheckpoint=exportCheckpoint(effectHistory,true);
  }
  if(mode===9&&hasPaint){
   const now=performance.now();
   pixelMelt.deposit(120,120,120,now);
   settleUntil=now+meltDuration;
  }
  if(isEye(mode)){
   eye.enter();
   if(state==='recording'&&hasPaint)eye.snapshot();
  }
 }
 modeShelf();
}
$('freeMode').onclick=()=>chooseMode(FREE_PLAY);
const modeIcons=new Map();
function modeShelf(){
 $('freeMode').setAttribute('aria-pressed',mode===FREE_PLAY);
 bankButtons.forEach((b,i)=>b.setAttribute('aria-pressed',i===modePage));
 syncFoldControl();

 const refocus=$('modes').contains(document.activeElement);
 $('modes').replaceChildren();
 liveBanks[modePage].ids.forEach(i=>{
  const {name}=liveModes[i];
  const b=document.createElement('button');b.className='mode';b.setAttribute('aria-pressed',mode===i);
  if(!modeIcons.has(i)){
   const c=document.createElement('canvas');c.width=70;c.height=56;
   makeRenderer(c)(i,1.1,0,8,false);modeIcons.set(i,c);
  }
  b.title=liveModes[i].instructions;
  b.append(modeIcons.get(i),document.createTextNode(name));b.onclick=()=>chooseMode(i);$('modes').append(b);
 });
 if(refocus)$('modes').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 $('modePage').textContent=modePage+1+' / '+liveBanks.length;
}
const clipThumbnails=[];
function clearRail(){
 $('clipRail').replaceChildren();
 for(const url of clipThumbnails)URL.revokeObjectURL(url);
 clipThumbnails.length=0;
}
function drawClipRail(frames){
 const rail=$('clipRail');clearRail();
 const counts=[];
 let closing=0;
 for(const frame of frames){
  if(frame.returning)closing++;
  else counts[frame.clip]=(counts[frame.clip]||0)+1;
 }
 const clipCount=counts.length;
 if(closing)counts.push(closing);
 let offset=0;
 counts.forEach((count,index)=>{
  const segment=document.createElement('span');
  segment.className='clip-segment';segment.style.flexGrow=count;
  const samples=Math.min(count,Math.max(1,Math.round(12*count/frames.length)));
  for(let j=0;j<samples;j++){
   const frame=frames[offset+Math.floor((j+.5)*count/samples)];
   const url=URL.createObjectURL(frame.a);clipThumbnails.push(url);
   const img=document.createElement('img');img.alt='';img.src=url;segment.append(img);
  }
  offset+=count;
  const returning=index===clipCount;
  if(returning)segment.classList.add('loop-return');
  segment.title=(returning?'Return to opening':'Clip '+(index+1))+' · '+(count/FPS).toFixed(1)+' s';
  rail.append(segment);
 });
 rail.title=closing?'Return to opening · '+(closing/FPS).toFixed(1)+' s':'';
 $('mixHint').textContent=clipCount+' '+(clipCount===1?'clip':'clips')+' · '+(frames.length/FPS).toFixed(1)+' s'+(closing?' · ↻ '+(closing/FPS).toFixed(1)+' s':'');
}
function populateBlends(){
 const host=$('blends');
 blends.forEach(([name,description],i)=>{
  const b=document.createElement('button');b.className='blend';b.title=description;
  b.textContent=name;b.setAttribute('aria-pressed',i===blend);
  b.onclick=()=>{
   blend=i;
   [...host.children].forEach((button,index)=>button.setAttribute('aria-pressed',index===i));
   if(timeline.length&&state!=='recording'&&state!=='processing')startPlayback();
  };
  host.append(b);
 });
}
$('matNext').onclick=()=>{matPage=(matPage+1)%materialPages;materialShelf();};$('matPrev').onclick=()=>{matPage=(matPage+materialPages-1)%materialPages;materialShelf();};
$('modeNext').onclick=()=>{modePage=(modePage+1)%liveBanks.length;modeShelf();};$('modePrev').onclick=()=>{modePage=(modePage+liveBanks.length-1)%liveBanks.length;modeShelf();};
function position(e){
 const box=screen.getBoundingClientRect();return {x:(e.clientX-box.left)/box.width*240,y:(e.clientY-box.top)/box.height*240};
}
const inside=p=>Math.hypot(p.x-120,p.y-120)<=120;
let lastBrushTime=-Infinity,brushDistance=0;
const colours=setupMaterialColour();
let materialSize=100,settleUntil=-Infinity;
function addMaterial(x,y,pressure,motion){
 seed=(seed+1)>>>0;
 const p=isEye(mode)?irisInput(x,y,geometry(),mode):{x,y};
 // The compound lenses shrink the full dish to a 10px-wide annulus.
 // Give fine particles enough projected area to survive the downsample.
 if(mode===17||mode===19||mode===15){
  const fine=[4,7,9,10,13,14,15,16,17].includes(mat);
  const magnification=mode===17?(fine?2.1:1.45):fine?1.45:1.12;
  motion={...motion,scale:Math.min(2.5,motion.scale*magnification)};
 }
 if(mat===5)inkPainted=true;
 let deposit=physics.emit(mat,p.x,p.y,pressure,seed,motion);
 if(mode===4)deposit=bloom.brush?.emit(mat,p.x,p.y,pressure,seed,motion);
 if(deposit?.form&&!isParticleEye(mode)){
  const hint=deposit.form.name+' · Tap the centre to draw it in. Sweep past to bend the tips.';
  if($('materialNote').textContent!==hint)$('materialNote').textContent=hint;
 }
 if(mode===9)pixelMelt.deposit(p.x,p.y,Math.max(25,45*motion.scale),performance.now());
 irisParticles.add(mat,p.x,p.y,seed,motion,isParticleEye(mode));
}
function setBrushSize(next){
 brushDistance*=next/materialSize;
 materialSize=next;
 $('matSize').value=next;
 $('matSizeValue').value=next+'%';
}
// Only change future brush inputs. The recording already serializes the
// chosen percentage on the next stroke, including during mode fades.
function fitBrush(){
 if($('fitBrush').checked)setBrushSize(brushForDisplay(mat,mode,fold,gesture.grid));
}
$('fitBrush').onchange=fitBrush;
$('matSize').oninput=()=>{
 $('fitBrush').checked=false;
 setBrushSize($('matSize').valueAsNumber);
};
$('mirrorGrid').onchange=()=>{
 const n=Number($('mirrorGrid').value);
 if(mode!==7||state==='playback'||state==='processing'||n===gesture.grid)return;
 activity();
 gesture.grid=n;fitBrush();
 eachTrace(take=>take.add('grid',n));
 if(hasPaint){
  if(state==='recording')recording.freezeDraw();
  liveFade.freeze();
  transitionStart=performance.now();
  settleUntil=Math.max(settleUntil,transitionStart+TRANSITION_MS);
 }
 drawLive();
};
$('folds').onchange=()=>{
 const count=Number($('folds').value);
 if(state==='playback'){playbackFolds=count;return;}
 fold=count;fitBrush();activity(true);
 eachTrace(take=>take.add('fold',count));
 drawLive();
};
function place(p,pressure=.5,previous=null,rim=false,fresh=!previous){
 if(!inside(p))return;
 if(mode===15){
  // Apply the same fractional input that the procedural loop will replay.
  const sample=value=>Math.round(value*65536)/65536;
  p={x:sample(p.x),y:sample(p.y)};
  if(previous)previous={x:sample(previous.x),y:sample(previous.y)};
  pressure=sample(pressure*255)/255;
 }
 if(!hasPaint&&!paintHistory){
  paintHistory=newRecording(performance.now(),true);
  paintHistory.irisCheckpoint=exportCheckpoint(paintHistory,true);
  if(!paintHistory.irisCheckpoint)paintHistory=null;
 }
 gesture.dx=previous?Math.max(-14,Math.min(14,p.x-previous.x)):0;
 gesture.dy=previous?Math.max(-14,Math.min(14,p.y-previous.y)):0;
 gesture.x=p.x;gesture.y=p.y;hasPaint=true;
 if(isEye(mode))eye.direct(p,mode);
 activity();
 const now=performance.now(),dx=previous?p.x-previous.x:0,dy=previous?p.y-previous.y:0;
 if(mode===2){
  const wakes=gesture.wakes??=[];
  if(!wakes.length||now-wakes.at(-1).born>95){
   wakes.push({x:p.x,y:p.y,born:now});
   if(wakes.length>15)wakes.shift();
  }
 }
 const scale=materialSize/100;
 if(mode===2||mode===3)water.touch(p,previous,pressure,scale,fresh);
 const distance=Math.hypot(dx,dy),gap=brushSpacing[mat]*scale;
 const tint=colours.begin(distance);
 if(mode===4){
  bloom.stroke(fresh);
  eachTrace(take=>take.bloomStroke());
 }
 eachTrace(take=>{
  const palette=tint?.palette??null;
  if(palette!==take.palette){
   if(palette){
    take.add('palette',palette.colours.length,Math.round(secondsPerStop*100));
    for(const rgb of palette.colours)take.add('swatch',rgb>>16&255,rgb>>8&255,rgb&255);
   }else take.add('naturalTint');
   take.palette=palette;
  }
  if(tint){
   const n=palette.colours.length;
   const phase=Math.round(((tint.offset+palette.elapsed)%n+n)%n*65536);
   take.add('phase',phase&255,phase>>8&255,phase>>16&255);
  }
  take.brush(p,pressure,previous,rim,materialSize,mode===3&&!previous&&!fresh);
 });
 const motion={dx,dy,scale,tint,speed:distance*1000/Math.max(6,now-lastBrushTime),held:!previous||distance<.15};
 if(mode===4&&previous)bloom.brush?.stir(p.x,p.y,dx,dy,scale);
 if(previous)(isEye(mode)?eyeStir:physics.stir)(p.x,p.y,dx,dy,mode===1?scale*1.5:scale);
 settleUntil=Math.max(settleUntil,now+Math.max(colours.cycleMs,mat===18?Math.max(4500,240000/bpm):mat===19||mat===20||mat===10||mat===13?4200:mat===6?5600:0,mode===9?meltDuration:mode===2?2550:mode===3?2100:mat===15?650:1400));
 if(!previous){
  brushDistance=0;addMaterial(p.x,p.y,pressure,motion);
 }else if(distance>0){
  for(let offset=gap-brushDistance;offset<=distance;offset+=gap){
   const u=offset/distance;
   if(tint)motion.tint={palette:tint.palette,offset:tint.offset+offset/80};
   addMaterial(previous.x+dx*u,previous.y+dy*u,pressure,motion);
  }
  brushDistance=(brushDistance+distance)%gap;
 }
 lastBrushTime=now;
 phase+=distance*.0016+.006;
}
function movePlayback(p,now){
 if(!playbackContact)return;
 // Continue captured drags around the rim if the finger leaves the circle.
 const radius=Math.hypot(p.x-120,p.y-120);
 if(radius>120)p={x:120+(p.x-120)*120/radius,y:120+(p.y-120)*120/radius};
 const last=playbackContact.current;
 if(p.x===last.x&&p.y===last.y)return;
 if(playbackContact.film){
  const {origin,since}=playbackContact;
  if(Math.hypot(p.x-origin.x,p.y-origin.y)<=6)return;
  playbackContact.film=null;
  if(!playbackContact.freeze)playbackTouch.start(origin,since);
 }
 playbackContact.current=p;
 playbackTouch.move(p,now);
 if(previousFrame)previousTouch.move(p,now);
}
screen.onpointerdown=e=>{
 const p=position(e);
 if(e.button!==0||activePointer!==null||state==='processing'||!inside(p))return;
 e.preventDefault();screen.focus();screen.setPointerCapture(e.pointerId);activePointer=e.pointerId;
 if(state==='playback'){
  const since=performance.now();
  previousFrame=null;
  // The preview holds the exact decoded and interpolated exposure on
  // screen. Keep it intact rather than resampling a neighbouring frame.
  const film=replayFilm(p);
  playbackContact={origin:p,current:p,since,film,freeze:flatMirror(activeMode)};
  if(!film||flatMirror(activeMode))playbackTouch.start(p,since);
  return;
 }
 if(mode===9&&tilt.aiming){tilt.aim(p);return;}
 const film=bubbleAt(p);
 if(film){pendingPop={...film,p,start:e.timeStamp,pressure:e.pressure||.5};return;}
 tapCandidate=isEye(mode)?{...p,start:e.timeStamp}:null;
 targetPoint=p;penPressure=e.pressure||.5;point=strokeFilter.start(p,e.timeStamp);place(point,penPressure);strokeTick=performance.now();
};
function resumeBrush(){
 const {p,start,pressure}=pendingPop;pendingPop=null;
 targetPoint=p;penPressure=pressure;point=strokeFilter.start(p,start);
 place(p,pressure);strokeTick=performance.now();
}
function traceTip(p,finish=false){
 if(!point){point=p;place(p,penPressure);return;}
 if(Math.hypot(p.x-point.x,p.y-point.y)<(finish?.001:.22))return;
 const rim=mode===0&&Math.hypot(p.x-120,p.y-120)>97;
 if(rim){
  const turn=Math.atan2(p.y-120,p.x-120)-Math.atan2(point.y-120,point.x-120);
  phase+=Math.atan2(Math.sin(turn),Math.cos(turn))*.8;
 }
 place(p,penPressure,point,rim);point=p;strokeTick=performance.now();
}
// The ruler is UI only. It never touches the captured display.
const dimensions='240 × 240 px';
screen.addEventListener('pointermove',event=>{
 if(event.pointerType!=='mouse'||event.buttons)return;
 const p=position(event);
 const px=n=>Math.max(0,Math.min(239,Math.floor(n)));
 $('pixelPosition').textContent=inside(p)?'X '+px(p.x)+'  Y '+px(p.y):dimensions;
});
for(const event of ['pointerleave','pointerdown'])screen.addEventListener(event,()=>$('pixelPosition').textContent=dimensions);
screen.onpointermove=e=>{
 if(e.pointerId!==activePointer)return;
 const p=position(e);
 const samples=e.getCoalescedEvents?.();
 if(state==='playback'){
  const now=performance.now();
  if(samples)for(const sample of samples)movePlayback(position(sample),now);
  movePlayback(p,now);
  return;
 }
 if(mode===9&&tilt.aiming){tilt.aim(p);return;}
 for(const sample of samples?.length?samples:[e]){
  const target=position(sample);
  if(pendingPop){
   if(Math.hypot(target.x-pendingPop.p.x,target.y-pendingPop.p.y)<4)continue;
   resumeBrush();
  }
  if(tapCandidate&&Math.hypot(target.x-tapCandidate.x,target.y-tapCandidate.y)>6)tapCandidate=null;
  if(!inside(target)){targetPoint=point=null;continue;}
  targetPoint=target;penPressure=sample.pressure||.5;
  traceTip(point?strokeFilter.sample(target,sample.timeStamp,Number($('stability').value)):strokeFilter.start(target,sample.timeStamp));
 }
};
screen.onlostpointercapture=screen.onpointercancel=screen.onpointerup=releaseContact;
function releaseContact(e){
 if(activePointer===null||(e&&e.pointerId!==activePointer))return;
 const cancelled=e?.type!=='pointerup';
 if(state==='playback'){
  const now=performance.now();
  if(!cancelled)movePlayback(position(e),now);
  if(playbackContact?.freeze)playStart=now-(displayedPosition??0)*1000/FPS;
  if(!cancelled)pops.pop(playbackContact?.film);
  if(!playbackContact?.film||playbackContact.freeze)playbackTouch.end(now,cancelled||!!playbackContact?.film);
  if(previousFrame)previousTouch.end(now,cancelled);
  lastRelease=cancelled?-Infinity:now;
 }
 else if(!cancelled&&mode===9&&tilt.aiming)tilt.aim(position(e));
 else if(!cancelled&&pendingPop&&inside(position(e)))popFilm(pendingPop,position(e));
 else if(!cancelled&&point&&inside(position(e))){
  const p=position(e);traceTip(p,true);
  if(tapCandidate&&e.timeStamp-tapCandidate.start<310&&Math.hypot(p.x-tapCandidate.x,p.y-tapCandidate.y)<=6)winceAt(p);
 }
 clearContact();
}
window.addEventListener('blur',()=>releaseContact());
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseContact();});
screen.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-wook-material'))e.preventDefault();};
screen.ondrop=e=>{e.preventDefault();let raw=e.dataTransfer.getData('application/x-wook-material'),i=Number(raw);if(!raw||!Number.isInteger(i)||!shelfIds.includes(i)||!inside(position(e)))return;chooseMaterial(i);releasePaint(1);place(position(e),1);winceAt(position(e));releasePaint(1);};
screen.onkeydown=e=>{
 let vectors={ArrowLeft:[-9,0],ArrowRight:[9,0],ArrowUp:[0,-9],ArrowDown:[0,9]};
 if(vectors[e.key]&&mode===9&&tilt.aiming&&state!=='playback'){
  e.preventDefault();const [x,y]=vectors[e.key];tilt.aim({x:120+x*10,y:120+y*10});return;
 }
 if(vectors[e.key]){
  e.preventDefault();const [dx,dy]=vectors[e.key],p={x:keyboard.x+dx,y:keyboard.y+dy};
  if(inside(p)){keyboard=p;if(state!=='playback')place(p);}
 }
 if([' ','Enter'].includes(e.key)){
  e.preventDefault();
  if(state!=='playback'){
   const film=bubbleAt(keyboard);
   if(film&&!e.repeat){popFilm(film,keyboard);return;}
   releasePaint(1);place(keyboard);if(!e.repeat)winceAt(keyboard);releasePaint(1);return;}
  if(activePointer===null&&!e.repeat){
   const now=performance.now();
   previousFrame=null;lastRelease=now;
   const film=replayFilm(keyboard);
   if(film){pops.pop(film);return;}
   playbackTouch.start(keyboard,now);playbackTouch.end(now);
  }
 }
};
function updateTime(s){$('timer').innerHTML=String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s)%60).padStart(2,'0')+'<span>.'+Math.floor((s%1)*10)+'</span>';}
function drawMaterial(){
 if(mode===4 && bloom.current?.sealed){
  bloom.draw(ctx,null);
  return;
 }
 if(mode===4){
  if(!bloom.current)bloom.advance(0,false,null);
  gesture.bloom=bloom.current;
 }
 const source=isParticleEye(mode)?irisParticles.live()??physics:bloom.brush??physics;
 const beat=beatAt(gesture.now);
 if(source.bodies.some(b=>b.mat===18)){
  eachTrace(take=>take.jellyGlow(beat));
  if(state==='live'&&(mode===FREE_PLAY||mode===3)&&source===physics&&!inkPainted&&
     paintFreeSchool(ctx,source,gesture,beat))return;
 }
 const properties=state==='recording'||mode===9||mode===4 ? pigment : null;
 // Reuse each grain's sampled colour until more paint enters the dish.
 const sample=mode!==9||pixelMelt.needsLayer;
 const layer=sample?pigment.shade(studioLight,flowTime+phase,source,fold,mode,!!properties,gesture):null;
 const raw=sample?liquidOptics(layer,source,studioLight,beat,properties,gesture):null;
 if(mode===4){
  const petals=warpMaterials(raw,4,flowTime+phase,fold,gesture);
  eachTrace(take=>take.bloomDraw(warpMaterials.bloomFootprint));
  bloom.current.films=captureFilms(pigment,mode,warpMaterials);
  bloom.draw(ctx,petals);
 }
 else if(mode===FREE_PLAY||mode===3)ctx.drawImage(raw,0,0);
 else if(mode===9){
  pixelMelt.draw(ctx,raw,gesture.now,pigment.ids,tilt.gravity,pigment.filmIds,gesture);
  if(pixelMelt.full&&!pixelMelt.held&&$('grainHint').textContent!==fullHint)$('grainHint').textContent=fullHint;
 }
 else if(isEye(mode))irisView(ctx,raw,mode,geometry(),false,gesture);
 else ctx.drawImage(warpMaterials(raw,mode,mode===2?flowTime:flowTime+phase,fold,gesture),0,0);
}
function drawLive(){
 ctx.fillStyle='#000';ctx.fillRect(0,0,240,240);
 if(!hasPaint){
  if(state==='recording')recording.draw(1,false);
  return;
 }
 const since=(performance.now()-lastActivity)/1000;
 gesture.held=activePointer!==null||exampleDown;gesture.pulse=Math.exp(-since*2);
 gesture.now=performance.now();
 if(mode===5){
  gesture.scatter=$('irisScatter').valueAsNumber/100;
  if(state==='recording')recording.irisScatter('irisGlow',eye.pose.scatter*gesture.scatter);
 }
 drawMaterial();
 if(gesture.illumination)illumination(ctx,mode,flowTime+phase,gesture,mat,fold);
 grade(ctx,canvasGrade);
 const progress=Math.min(1,(performance.now()-transitionStart)/TRANSITION_MS);
 const eased=progress*progress*(3-2*progress);
 if(progress<1&&!gesture.illumination)liveFade.composite(ctx,eased,!reduced);
 else if(progress<1){
  ctx.save();ctx.globalAlpha=1-eased;
  const inset=reduced?0:-2.4*eased;ctx.drawImage(outgoing,inset,inset,240-2*inset,240-2*inset);ctx.restore();
 }
 if(state==='recording'){
  if(mode===13){
   recording.focus(gesture.focusX,gesture.focusY);
   if(warpMaterials.pose?.footprint)recording.footprint(warpMaterials.pose.footprint);
  }
  recording.draw(eased,!reduced);
 }
}
function startPlayback(){
 if(!timeline.length)return;
 clearContact();playbackTouch.reset();tilt.off();
 pops.reset();
 state='playback';epoch++;playStart=performance.now();displayedPosition=null;
 activeMode=null;
 lastRelease=-Infinity;
 followFrame(timeline[0].a,playStart);
 status(timeline.some(frame=>frame.b)?'Clip blend · '+blends[blend][0]:'Looping');controls();
}
function newRecording(meltOrigin=performance.now(),traceOnly=false){
 const take=makeLoopRecording({mode,material:mat,materialSize,fold,seed,phase,flowTime,sampledIris:samplesIrisClip(),
  colour:{...canvasGrade},meltOrigin},{timed:true,traceOnly});
 take.palette=null;
 take.illumination=gesture.illumination;
 return take;
}
$('play').onclick=()=>{
 clearContact();playbackTouch.reset();
 epoch++;state='recording';opening=ending=null;clips=[];settleUntil=-Infinity;transitionStart=-Infinity;
 const retainEffect=hasPaint&&(mode===4&&bloom.current);
 const history=inkPainted?paintHistory:retainEffect?effectHistory:null;
 recording=newRecording(history?.initial.meltOrigin);
 frameTotal=0;lastActivity=-Infinity;lastRecorded=-Infinity;nextSample=-Infinity;forceClip=true;
 if(history){
  const bytes=history.pending();
  if(bytes?.length&&(inkPainted?history.irisCheckpoint:history.armedCheckpoint)){
   recording.prelude={initial:history.initial,checkpoint:history.armedCheckpoint,iris:history.irisCheckpoint,ink:inkPainted,bytes};
   recording.palette=history.palette;
   recording.armedCheckpoint=history.armedCheckpoint;
  }
 }else if(!retainEffect&&!inkPainted){
  recording.armedCheckpoint=exportCheckpoint();
  recording.irisCheckpoint=exportCheckpoint(recording,true);
 }
 if(mode===7&&gesture.grid!==defaultGrid)recording.add('grid',gesture.grid);
 if(mode===9&&hasPaint)grainActivity();
 if(hasPaint&&isEye(mode))eye.snapshot();
 $('mixHint').textContent='Recording take';clearRail();
 updateTime(0);status('Armed · touch the display');controls();drawLive();
};
async function stop(){
 if(state==='playback'){live();return;}
 if(state!=='recording')return;
 if(lastActivity>lastRecorded){drawLive();record(performance.now());}
 if(mode===4){
  bloom.stop();
  effectHistory?.bloomSeal();
  paintHistory?.bloomSeal();
 }
 state='processing';controls();
 try{
  if(!frameTotal){state='live';if(timeline.length)drawClipRail(timeline);else $('mixHint').textContent='No take recorded';status('No interaction captured');controls();return;}
  status('Closing loop…');
  const ready=await Promise.all(clips.map(c=>Promise.all(c)));
  timeline=await closeTake(makeTimeline(ready,glowPhase),ending,opening,studioLight,(blob,info)=>{
   const {mode,fold,pose,profile,pupil,particles,beat}=info;
   frameModes.set(blob,{mode,fold,pose,films:info.films,grid:info.grid,scatter:info.scatter??info.hand?.scatter});
   if(profile)responses.set(blob,profile);
   if(particles)irisFrames.set(blob,particles);
   if(pupil)pupilPoses.set(blob,pupil);
   if(beat!==undefined)glowPhase.set(blob,beat);
  });
  captureMotion(timeline,frameModes,responses);
  recordedLoop=recording;loopGrade=naturalColour();playbackFolds=null;
  drawClipRail(timeline);startPlayback();
 }catch(error){
  console.error('Loop finalization failed',error);
  state='live';status('Capture failed. Try another take.');controls();
 }finally{opening=ending=null;}
}
$('stop').onclick=stop;
$('replay').onclick=()=>state==='playback'?live():startPlayback();
$('clearLoop').onclick=()=>{
 recording=recordedLoop=null;
 clips=[];timeline=[];frameTotal=0;
 playbackFolds=null;
 loopGrade=naturalColour();
 activeMode=previousFrame=displayedFrame=null;
 previewFrames.clear();previousTouch.reset();
 clearRail();updateTime(0);
 $('mixHint').textContent='No take recorded';$('clipRail').title='';
 if(state==='playback')live();
 else controls();
 status('Loop cleared');
};
function exportCheckpoint(take=recording,includeIris=false){
 return captureCheckpoint(physics.checkpoint(),{
  mode,material:mat,size:materialSize,fold,grid:gesture.grid,colour:canvasGrade,
  origin:take.origin,seed,phase,flowTime,brushDistance,palette:take.palette,jellyGlow:beatAt(gesture.now??performance.now())%1,
  vortex:mode===3?water.vortexState():null,eye:mode===5||mode===15||mode===16?eye.pose:null,
  iris:includeIris?irisParticles.checkpoint()??false:undefined
 });
}
function record(now){
 nextSample=now-nextSample>1000/FPS?now+1000/FPS:nextSample+1000/FPS;
 const newClip=forceClip;
 if(newClip)recording.add('tempo',bpm,Math.round(beatAt(now)%1*255));
 if(!frameTotal)recording.checkpoint=exportCheckpoint();
 if(forceClip||!clips.length){clips.push([]);forceClip=false;}
 const glowing=physics.bodies.some(b=>b.mat===18)||isParticleEye(mode)&&irisParticles.live()?.bodies.some(b=>b.mat===18);
 const phaseNow=beatAt(now)%1;
 const frame=captureFrame(screen,gesture.illumination);
 const pose=mode===9?pixelMelt.pose:mode===0?{fold}:mode===7?{grid:gesture.grid}:mode===4?{rings:bloom.pose()}:mode===13 ? warpMaterials.pose : null;
 const recordedMode={mode,fold,pose,grid:gesture.grid,scatter:gesture.scatter};
 if(hasPaint)recordedMode.films=mode===4?bloomFilms(bloom.rings):mode===9?grainFilms(pose):
  captureFilms(pigment,mode,warpMaterials,isEye(mode)&&geometry());
 const response=!hasPaint||mode===9?null:captureResponse(pigment,(target,layer)=>{
  if(mode===4){
   const map=bloom.current.sealed?null:warpMaterials(layer,4,flowTime+phase,fold,gesture,true);
   if(map)eachTrace(take=>take.bloomDraw(warpMaterials.bloomFootprint,true));
   bloom.draw(target,map,true);
  }
  else if(mode===FREE_PLAY||mode===3)target.drawImage(layer,0,0);
  else if(isEye(mode))irisView(target,layer,mode,geometry(),true);
  else target.drawImage(warpMaterials(layer,mode,mode===2?flowTime:flowTime+phase,fold,gesture,true),0,0);
 },mode===4);
 recording.capture(newClip,glowing?phaseNow:undefined);
 const source=isParticleEye(mode)?irisParticles.live()??physics:bloom.brush??physics;
 ending=bookmark(source,mode,fold,flowTime+phase,phaseNow,gesture,canvasGrade,response,now-transitionStart<TRANSITION_MS);
 ending.films=recordedMode.films;ending.pose=pose;ending.bpm=bpm;
 opening??=ending;
 const particles=mode===5?irisParticles.snapshot(geometry()):null;
 const pupil=mode===16||mode===15?{x:eye.pose.x,y:eye.pose.y}:null;
 clips.at(-1).push(frame.then(blob=>{
  if(glowing)glowPhase.set(blob,phaseNow);
  frameModes.set(blob,recordedMode);
  if(response)responses.set(blob,response);
  if(pupil)pupilPoses.set(blob,pupil);
  if(particles)irisFrames.set(blob,particles);
  return blob;
 }));lastRecorded=now;frameTotal++;status(isEye(mode)?'Recording eye motion':colours.cycleMs&&now-lastActivity>350?'Recording colour cycle':'Recording active gestures');updateTime(frameTotal/FPS);
}
let lastDraw=-Infinity,lastPlaybackDraw=-Infinity,lastFrame=-1,previewEpoch=-1;
// Keep simulating off the edge of a phone's view. Skip raster work only
// when it cannot change a capture, grain field or bloom footprint.
let inView=true;
if('IntersectionObserver' in window){
 const lensObserver=new IntersectionObserver(entries=>{
  inView=entries[entries.length-1].isIntersecting;
 },{rootMargin:'96px'});
 lensObserver.observe(screen);
}
const previewFrames=new Map();
function getPreviewFrame(index){
 if(previewFrames.has(index))return previewFrames.get(index);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
 const frame={canvas,ready:false};
 const token=epoch;
 previewFrames.set(index,frame);
 showFrame(canvas.getContext('2d'),timeline[index],blend).then(()=>{
  frame.ready=true;
 }).catch(()=>{
  if(epoch===token){live();status('Playback frame unavailable');}
 });
 return frame;
}
function blendPupil(a,b,t){
 if(!a&&!b)return null;
 const weight=(a?.weight??0)*(1-t)+(b?.weight??0)*t;
 if(weight<=0)return null;
 const fraction=(b?.weight??0)*t/weight;
 return {weight,x:(a??b).x+((b??a).x-(a??b).x)*fraction,y:(a??b).y+((b??a).y-(a??b).y)*fraction};
}
function pupilAt(frame){
 const a=pupilPoses.get(frame.a),b=pupilPoses.get(frame.b);
 return blendPupil(a&&{...a,weight:1},b&&{...b,weight:1},frame.t);
}
function tick(now){
 requestAnimationFrame(tick);
 if(document.hidden){lastDraw=now;return;}
 if(state==='playback'){
  if(previewEpoch!==epoch){
   previewEpoch=epoch;previewFrames.clear();lastFrame=-1;lastPlaybackDraw=now;
   previewCtx.drawImage(screen,0,0);
  }
  const frozen=playbackContact?.freeze;
  const position=frozen?displayedPosition??0:Math.max(0,now-playStart)*FPS/1000;
  const i=Math.floor(position)%timeline.length;
  const next=(i+1)%timeline.length, ahead=(i+2)%timeline.length;
  const first=getPreviewFrame(i), second=getPreviewFrame(next);
  getPreviewFrame(ahead);
  for(const index of previewFrames.keys()){
   if(index!==i&&index!==next&&index!==ahead)previewFrames.delete(index);
  }
  if(first.ready&&(!frozen||displayedPosition===null)){
   displayedPosition=position;
   if(pops.advance(Math.floor(position/timeline.length))&&playbackContact)playbackContact.film=null;
   previewCtx.drawImage(pops.draw(first.canvas,timeline[i].films),0,0);
   if(second.ready&&i!==next&&next!==0){
    previewCtx.globalAlpha=position%1;
    previewCtx.drawImage(pops.draw(second.canvas,timeline[next].films),0,0);
    previewCtx.globalAlpha=1;
   }
   const nearest=timeline[second.ready&&next!==0&&position%1>=.5?next:i];
   followFrame(nearest.t>.5?nearest.b:nearest.a,now);
  }
  const mix=Math.min(1,Math.max(0,(now-handoffStart)/180));
  if(mix>=1)previousFrame=null;
  if(previousFrame){
   const old=frameModes.get(previousFrame);
   previousTouch.draw(previewCtx,now,now-lastPlaybackDraw,old.fold,false,
    pupilPoses.get(previousFrame),irisFrames.get(previousFrame),responses.get(previousFrame),old.pose);
   touchLayerCtx.drawImage(screen,0,0);
  }
  const recorded=frameModes.get(displayedFrame);
  const pupil=activeMode===16||activeMode===15 ? blendPupil(pupilAt(timeline[i]),pupilAt(timeline[next]),second.ready&&next!==0?position%1:0) : null;
  const particles=activeMode===5 ? irisFrames.get(displayedFrame) : null;
  playbackTouch.draw(previewCtx,now,now-lastPlaybackDraw,playbackFolds??recorded?.fold??fold,
   activeMode===0&&playbackFolds!==null,pupil,particles,responses.get(displayedFrame),recorded?.pose,tilt.sensor,pops.removed);
  if(previousFrame){
   ctx.globalAlpha=1-mix*mix*(3-2*mix);
   ctx.drawImage(touchLayer,0,0);
   ctx.globalAlpha=1;
  }
  grade(ctx,loopGrade);
  lastPlaybackDraw=now;
  if(i!==lastFrame){lastFrame=i;updateTime(i/FPS);}
  $('playhead').style.left=(100*(position%timeline.length)/timeline.length)+'%';
  return;
 }
 // Follow presentation while painting. Keep the independent clip sampling
 // clock and avoid simulating an invisible empty desk under the aquarium.
 if(state==='live'&&$('petTank').open){lastDraw=now;return;}
 // The WOOK clock cue must contain at least one complete simulation step.
 // Borrow up to 1 ms from the next frame to absorb 16.6/16.7 ms rounding.
 // On faster displays, wait for a whole step instead of emitting a zero.
 const stepSeconds=1/60;
 const available=Math.min(.16,(now-lastDraw)/1000);
 if(available<stepSeconds-.001)return;
 const elapsed=Math.max(stepSeconds,available);
 lastDraw=now+(elapsed-available)*1000;
 // Match the time increment recorded by the WOOK Glass Eye cues.
 const dt=mode===15?Math.round(elapsed*1e8)/1e8:elapsed;
 if(state==='processing')return;
 if(!$('jellyTempo').hidden)$('jellyLamp').style.opacity=.17+.83*(.5+.5*Math.cos(2*Math.PI*beatAt(now)))**1.75;
 // Keep the tempo and palette clocks alive even on a blank work surface.
 if(state==='live'&&!hasPaint&&activePointer===null&&!pendingPop&&!paintHistory&&!effectHistory){
  colours.advance(dt);
  if(!reduced||now-lastActivity<350)flowTime+=dt;
  return;
 }
 if(studyPlayer)studyPlayer.step(dt);
 eachTrace(take=>take.clock(dt));
 colours.advance(dt);
 if(pendingPop&&now-pendingPop.start>280)resumeBrush();
 if(point&&targetPoint)traceTip(strokeFilter.sample(targetPoint,now,Number($('stability').value)));
 if(point&&now-strokeTick>95){place(point,.75,null,false,false);strokeTick=now;}
 const follow=1-Math.exp(-dt*14), held=activePointer!==null||exampleDown;
 gesture.engagement+=((held?1:0)-gesture.engagement)*(1-Math.exp(-dt*(held?12:3.5)));
 gesture.focusX+=((held?gesture.x:120)-gesture.focusX)*follow;
 gesture.focusY+=((held?gesture.y:120)-gesture.focusY)*follow;
 if(isEye(mode)&&hasPaint){
  eye.step(dt,held,reduced,eyeStir,mode);
  if(mode===5||mode===15||mode===16)eachTrace(take=>{
   take.eyeState(eye.pose);
   if(mode===5)take.irisScatter('irisKick',eye.pose.scatter*(gesture.scatter??1));
  });
 }
 gesture.held=held;
 const current=mode===2||mode===3?water:mode===FREE_PLAY?null:modeFlow.set(mode,flowTime,fold,gesture);
 if(hasPaint&&isParticleEye(mode)){
  const steps=irisParticles.advance(dt,current);
  if((mode===5||mode===16)&&steps!==undefined)eachTrace(take=>take.irisStep(steps));
 }
 const steps=physics.advance(dt,current);
 if(mode===4&&hasPaint){
  const shrink=state==='recording',bloomSteps=bloom.advance(dt,shrink,current);
  eachTrace(take=>take.bloomTick(bloomSteps,shrink,bloom.current.sealed));
 }
 const advanceFlow=!reduced||now-lastActivity<350;
 if(advanceFlow)flowTime+=dt;
 eachTrace(take=>{
  if(mode===6&&gesture.held)take.grip(gesture);
  take.physics(steps,advanceFlow);
 });
 if(!inView&&state==='live'&&mode!==4&&mode!==9&&activePointer===null&&!pendingPop)return;
 drawLive();
 if(state==='recording'){
  if((mode===4&&hasPaint)||physics.bubbles.length||physics.bursts.length||(hasPaint&&isEye(mode))||now<=settleUntil||now-lastActivity<=320||(frameTotal>0&&now-transitionStart<=TRANSITION_MS)){if(now>=nextSample-1)record(now);}else if(frameTotal)status('Idle · trimming time');
 }
}
$('view').onclick=()=>{const front=!$('device').classList.toggle('angled');$('shell').src='assets/medusa-'+(front?'front':'angled')+'.webp';$('view').querySelector('span').textContent=front?'Front view':'Angled view';};
$('reset').onclick=()=>{activity(true);if(state==='recording'){recording.add('reset');recording.add('mode',FREE_PLAY);}physics.clear();bloom.reset();pixelMelt.reset();tilt.reset();irisParticles.clear();colours.reset();effectHistory=paintHistory=null;inkPainted=false;water.enter(FREE_PLAY);settleUntil=-Infinity;transitionStart=-Infinity;hasPaint=false;phase=.65;flowTime=0;seed=10;gesture.grid=defaultGrid;fold=defaultFolds;$('folds').value=defaultFolds;mode=FREE_PLAY;modePage=0;fitBrush();modeShelf();drawLive();};
function expand(){const s=document.querySelector('.sim'),on=s.classList.toggle('expanded');document.body.classList.toggle('expanded-sim',on);$('expand').setAttribute('aria-label',on?'Collapse simulator':'Expand simulator');}
new ResizeObserver(()=>{document.body.style.setProperty('--mixer-height',$('mixer').offsetHeight+'px');}).observe($('mixer'));
$('expand').onclick=expand;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&document.querySelector('.sim.expanded'))expand();});
function modal(title,html){
 $('windowTitle').textContent=title;
 $('dialogBody').innerHTML=html;
 $('dialog').showModal();
 $('dialogBody').scrollTop=0;
}
$('close').onclick=()=>$('dialog').close();$('dialog').onclick=e=>{if(e.target===$('dialog'))$('dialog').close();};
$('guide').onclick=()=>modal('Quick guide',`
 <details open><summary>Paint on the pendant</summary>
 <p>Canvas gives you room to draw. Materials, Effects and Palette each keep the display beside the tools you chose. Select All tools to see the full desk.</p>
 <p>Pick a material, then draw on the black display. On a computer, you can also drag a tile straight onto the display.</p>
 <p>Tap bubbles to pop them. In a new recording, each popped bubble stays gone until the loop repeats. Dragging past a bubble keeps it intact. Drag to lead koi. Sweep past anemones to bend their tips. Use Tap tempo or Glow BPM to pulse the moon jellies.</p>
 <p>Auto size for pendant fits new strokes to the material and effect. Move Material size to keep a fixed width, or check Auto size again. Existing strokes keep their size.</p>
 <p>Raise stabilization to smooth out a shaky line. With the display focused, use the arrow keys to paint and Enter to stamp.</p></details>
 <details><summary>Change colours</summary>
 <p>Light is on when Studio opens. Tap Light or press L before recording to switch between the new highlights and classic shading. Pendant .bin and Animation preserve the finished light. To record for the procedural firmware simulator, turn Light off first.</p>
 <p>Natural gives each koi its own coat and lets glitter shift as it turns. Choose a palette for your next strokes. Rainbow and Custom keep cycling after you lift the brush. Edit the swatches to make your own.</p>
 <p>Colour adjusts the whole canvas as you work or the finished loop during replay.</p></details>
 <details><summary>Play with effects</summary>
 <p>Use the arrows to browse. Switch effects to reshape paint already on the display. Free play unfolds it again.</p>
 <p>Drag around the rim to twist Kaleidoscope. Change Folds for Kaleidoscope and Crystal cave, or Mirrors for Mirror tiles. During replay, touch a mirror to pause the picture. Drag inward to fold it, outward to open it, or around the centre to turn the folds. Lift to resume at the same spot. You can still change Kaleidoscope Folds.</p>
 <p>During Lava lamp, Vortex and Free play replays, enable Phone tilt to slide the mix toward the low edge. Swipe through Lava lamp to pull a plume along.</p>
 <p>In Pixel melt, paint first. Choose Tilt and drag toward the low side, or enable Phone tilt. Flip reverses gravity. Re-form gathers the grains back into your art. Melt again releases them.</p>
 <p>Tap Particle iris to scatter grains and hold to gather them. Hold Glass eye to focus or Feline gaze to open the slit. Tap to make an eye wince, drag to guide it and release to let it wander.</p>
 <p><a href="show.html" target="_blank" rel="noopener">Showcase</a> lets you try a scene, material or effect. Play tour advances every 16 seconds. Touch to take over. Use [ and ] to move, F for full screen and R to start again. In the <a href="show.html?booth=1" target="_blank" rel="noopener">booth tour</a>, the next scene starts 45 seconds after you let go. Pause the tour to stay on one scene.</p>
 <p>In <a href="encore.html?scene=nightshift" target="_blank" rel="noopener">Night Shift</a> steer toward an edge to take a turn. Lift to boost. In Paper Sun, tap the sun for night. In Quicksilver, hold still to raise a crown.</p>
 <p>Open Navi in the title bar. Tap to change her glow, hold to let her circle your finger or drag to guide her. In Ouroboros, tap the serpent’s head and steer toward fruit. <a href="touchback.html#scenes" target="_blank" rel="noopener">Scene gestures</a></p></details>
 <details><summary>Capture and replay</summary>
 <p>Choose Play &amp; capture when you’re ready to record. The opening preview includes paint already on the display. Use Reset first to start on black.</p>
 <p>Stop keeps the settling motion and up to one palette cycle, then trims idle time. Studio builds a return to the opening as it finishes the take. Blend affects only cuts between clips. Press Replay to check the join. Tap, hold or drag to try each recorded effect’s <a href="touchback.html" target="_blank" rel="noopener">automatic touchback</a>.</p>
 <p>Choose Export → Pendant .bin for the finished frames and motion, including changes of material and effect. Open Send .bin in desktop Chrome to send that file by USB to a compatible pendant. You can do this later on another computer. Send loop uses the current take instead.</p>
 <p>Name on pendant starts with the Studio name or the selected filename. You can edit it just for this send. A compatible pendant shows up to 48 characters. Older receivers keep their usual slot labels.</p>
 <p>Commands (.bin) saves the original gestures. Save for firmware keeps this take in this browser. Clear loop keeps your painting. Reset clears the live canvas.</p></details>
`);
import {prepareLoop,downloadPendant} from './loop-usb.js';
const hasGrainFrames=()=>timeline.some(({a,b})=>frameModes.get(a)?.mode===9||frameModes.get(b)?.mode===9);
// The light pass is part of recorded pixels. The existing command format
// has no such flag, so keep the portable take on the finished-frame path.
const needsFrames=()=>recordedLoop?.illumination||hasGrainFrames();
const proceduralExport=()=>needsFrames()?null:encodeCheckpointLoop(recordedLoop,blend,loopGrade);
$('sendLoop').onclick=()=>prepareLoop(timeline,blend,{...loopGrade},
 needsFrames()?null:proceduralExport()??encodeLoop(recordedLoop,blend,loopGrade),
 namedTake===recordedLoop?loopStem(loopName.value):'');
import {downloadLoop,saveLoop,simulatorLink,loopStem,loopFilename} from './loop-files.js';
import {downloadAnimation} from './loop-png.js';
const exportDialog=$('exportLoop');
let exportJob=0,namedTake;
const loopName=$('loopName');
loopName.onkeydown=e=>{
 e.stopPropagation();
 if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('downloadLoop').click();}
};
loopName.oninput=()=>{namedTake=recordedLoop;};
$('export').onclick=()=>{
 const job=++exportJob;
 if(namedTake!==recordedLoop)loopName.value='';
 loopName.disabled=false;
 const bytes=encodeLoop(recordedLoop,blend,loopGrade);
 const playback={timeline,blend,colour:{...loopGrade},needsFrames:needsFrames()};
 const procedural=proceduralExport();
 $('downloadProceduralLoop').hidden=!procedural;
 const preview=$('previewProceduralLoop');
 preview.hidden=!procedural;
 preview.onclick=procedural?()=>{preview.href=simulatorLink(procedural);}:null;
 $('downloadProceduralLoop').onclick=procedural?()=>{
  downloadLoop(procedural,'wook_procedural.bin');
  exportDialog.close();
 }:null;
 $('fileInfo').textContent=(timeline.length/FPS).toFixed(1)+' s · '+FPS+' fps';
 const note='Pendant .bin includes the finished frames and live motion for compatible firmware. '+
  (hasGrainFrames()?'Commands (.bin) omits tilt, grain positions and re-forming.':'Commands (.bin) stores gestures only.')+
  (recordedLoop?.illumination?' Studio light is saved in Pendant and Animation. Commands play with classic lighting.':'')+
  (timeline.length>720?' This loop exceeds the 60 s USB limit.':'');
 const pendant=$('downloadPendant');
 pendant.disabled=timeline.length>720;
 pendant.onclick=async()=>{
  pendant.disabled=true;
  const current=()=>exportDialog.open&&job===exportJob&&!$('cacheLoop').disabled;
  try{
   await downloadPendant(playback,{name:loopName.value},percent=>{
    if(!current())return false;
    $('exportNote').textContent='Preparing Pendant .bin · '+percent+'%';
    return true;
   });
   if(current())exportDialog.close();
  }catch(error){if(current())$('exportNote').textContent=error.message;}
  finally{if(job===exportJob)pendant.disabled=false;}
 };
 $('exportNote').textContent=note;
 const animation=$('downloadAnimation');
 animation.disabled=false;
 animation.onclick=async()=>{
  animation.disabled=true;
  try{
   await downloadAnimation(playback,progress=>{
    if(!exportDialog.open||job!==exportJob||$('cacheLoop').disabled)return false;
    $('exportNote').textContent='Preparing animation · '+progress+'%';
    return true;
   });
   if(job===exportJob)$('exportNote').textContent=note;
  }catch{
   if(job===exportJob)$('exportNote').textContent='Couldn’t create the animation. Your take is still here.';
  }finally{if(job===exportJob)animation.disabled=false;}
 };
 $('exportChoices').hidden=false;
 $('exportSaved').hidden=true;
 $('downloadLoop').onclick=()=>{
  downloadLoop(bytes,loopFilename({name:loopName.value}));
  exportDialog.close();
 };
 $('cacheLoop').onclick=async()=>{
  const save=$('cacheLoop');
  save.disabled=true;
  $('exportNote').textContent='Saving…';
  try{
   loopName.disabled=true;
   const name=loopStem(loopName.value);
   const id=await saveLoop(bytes,playback,procedural,name);
   try{localStorage.setItem('wook-loops-changed',String(Date.now()));}catch{}
   if(!exportDialog.open||job!==exportJob)return;
   $('exportChoices').hidden=true;
   $('exportSaved').hidden=false;
   $('exportNote').textContent=(name||'Loop '+id)+' saved in this browser.';
   $('exportDone').focus();
  }catch{
   if(job!==exportJob)return;
    loopName.disabled=false;
   $('exportNote').textContent='Couldn’t save in this browser. Download a copy or free up space and try again.';
  }finally{save.disabled=false;}
 };
 exportDialog.showModal();
};
$('exportSaved').querySelector('a').onclick=$('exportDone').onclick=()=>exportDialog.close();
exportDialog.onclose=()=>{
 if(exportDialog.open)return;
 exportJob++;$('downloadPendant').onclick=$('downloadAnimation').onclick=$('downloadLoop').onclick=$('downloadProceduralLoop').onclick=$('previewProceduralLoop').onclick=$('cacheLoop').onclick=null;
};
// The same display stays mounted between work areas, including while recording.
const colourTools=document.querySelector('.mat-colour');
const viewLinks=[...document.querySelectorAll('.menu-bar nav a')];
let deskView='';
const aliases={audio:'studio',audioTitle:'studio','audio-preview':'studio',paintPalette:'palette',effectShelf:'effects',materialShelf:'materials'};
function changeView(next,push=true){
 if(document.querySelector('.sim.expanded'))expand();
 if(next==='palette'&&deskView!=='palette')$('paintPalette').append(colourTools);
 else if(deskView==='palette')$('materialShelf').insertBefore(colourTools,$('materialShelf').querySelector('.brush-adjust'));
 deskView=next;
 document.body.dataset.view=next;
 $('allTools').hidden=!next;
 for(const link of viewLinks){
  const current=link.hash==='#'+next;
  link.classList.toggle('nav-active',current);
  if(current)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 }
 const hash='#'+(next||'studio');
 if(push&&location.hash!==hash)history.pushState(null,'',hash);
 window.scrollTo(0,0);
}
function restoreView(){
 const key=location.hash.slice(1);
 const target=Object.hasOwn(aliases,key)?aliases[key]:key;
 if(target!==key)history.replaceState(null,'','#'+target);
 if(viewLinks.some(a=>a.hash==='#'+target))changeView(target,false);
 else if(!target||target==='studio')changeView('',false);
}
for(const link of viewLinks)link.onclick=e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 e.preventDefault();
 changeView(link.hash.slice(1));
};
$('allTools').onclick=()=>changeView('');
document.querySelector('.title-bar .brand').onclick=e=>{e.preventDefault();changeView('');};
window.addEventListener('hashchange',restoreView);
window.addEventListener('load',()=>{
 if(deskView||location.hash==='#studio')requestAnimationFrame(()=>window.scrollTo(0,0));
},{once:true});
fitBrush();materialShelf();modeShelf();populateBlends();controls();
const launch = new URLSearchParams(location.search);
const inStage=launch.get('stage')==='1';
setLight(launch.get('light')!=='0');
let visitor=false;
if(inStage){
 const takeOver=event=>{
  visitor=true;
  studyPlayer?.cancel();studyPlayer=null;
  if(event.type==='pointerdown'&&parent!==window)parent.postMessage({type:'wook-input'},location.origin);
 };
 for(const name of ['pointerdown','keydown'])addEventListener(name,takeOver,{capture:true,passive:true});
 $('petTank').addEventListener('cancel',e=>e.preventDefault());
}
if((inStage || launch.get('study')==='1')&&launch.has('material')&&launch.has('mode')){
 const material=Number(launch.get('material')),effect=Number(launch.get('mode'));
 if(shelfIds.includes(material)&&visibleModes.includes(effect)){
  const {compose}=await import('./studies.js');
  seed=9238489;
  modePage=Math.max(0,liveBanks.findIndex(bank=>bank.ids.includes(effect)));
  chooseMaterial(material);chooseMode(effect);
  const inputs={
   stroke(points,pressure){
    let previous=null;
    for(const [x,y] of points){
     const p={x,y};
     place(p,pressure,previous);
     previous=p;
    }
    releasePaint(3);
   },
   dot(x,y,pressure){place({x,y},pressure);releasePaint(3);}
  };
  if(launch.get('reef')==='1'&&mode===FREE_PLAY&&mat===18){
   chooseMaterial(20);
   for(const [x,y,p] of [[44,165,.64],[87,182,.87],[131,202,.99],[183,187,.71]])inputs.dot(x,y,p);
   chooseMaterial(19);
   inputs.stroke([[32,120],[73,94],[129,86],[183,108],[212,148]],.64);
   chooseMaterial(18);
   inputs.dot(86,65,.86);inputs.dot(149,111,.74);
  }else compose(mat,mode,inputs);
  if(inStage&&!reduced&&launch.get('demo')==='1'){
   const {demonstration}=await import('./live-study.js');
   studyPlayer=demonstration(mat,mode,{
    draw({x,y,pressure}){
     exampleDown=true;penPressure=pressure;
     if(!point)strokeTick=performance.now();
     traceTip({x,y});
    },
    end(tapped){
     if(tapped&&point&&isEye(mode))winceAt(point);
     exampleDown=false;point=null;
     releasePaint(3);
    },
    tilt:p=>tilt.aim(p),
    gather(on){pixelMelt.reform(on,performance.now());grainActivity();}
   });
   if(visitor)studyPlayer=null;
  }
  gesture.x=gesture.y=120;
 }
}
drawLive();
restoreView();
if(inStage)document.body.dataset.paintReady='yes';
requestAnimationFrame(tick);
