import {visualizerIcon} from './desk-icons.js';
import {makePrismBloom} from './prism-bloom.js';
import {makePixelMelt,meltDuration} from './pixel-melt.js';
import {createAudioFeatures} from './audio-features.js?v=6';
import {audioModes,createAudioVisuals} from './audio-visuals.js?v=desk';
import {makeModeFlow} from './mode-flow.js';
import {makeWater} from './water.js';
import {setupMaterialColour,secondsPerStop} from './material-colour.js?v=paint1';
import {makeIrisView,irisGeometry,irisInput,isParticleEye,samplesIrisClip} from './iris.js';
import {makeIrisParticles} from './iris-particles.js';
import {makeEyeMotion,isEye} from './eye-motion.js';
import {makeStrokeFilter} from './brush.js';
import {naturalColour,packColour,grade} from './colour.js';
import {makeMaterialPhysics} from './material-physics.js';
import {makeLiquidOptics} from './liquid-optics.js';
import {makeResponseRecorder} from './material-touch.js';
const captureResponse=makeResponseRecorder(),responses=new WeakMap();
import {makePigment} from './pigment.js';
import {createMaterialEffects} from './material-effects.js';
import {materials,materialNotes,brushSpacing,makeRenderer,shelfIds,spriteIndex} from './visuals.js';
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
let recording, recordedLoop;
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
const outgoingCtx=outgoing.getContext('2d');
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
const frameModes = new WeakMap();
let activeMode = null;
let playbackContact = null;
let displayedFrame = null;

function followFrame(key, now) {
 const prior=displayedFrame;
 displayedFrame=key;
 const recorded = frameModes.get(key);
 const nextMode = recorded?.mode ?? recordedLoop?.initial.mode ?? FREE_PLAY;
 if (nextMode === activeMode) return;
 // Blend both responses on the same moving footage. Never freeze the last
 // picture or treat a finger held across the boundary as a second tap.
 previousFrame=null;
 if(activeMode!==null && (playbackContact || now-lastRelease<900)){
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
 if (playbackContact) {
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
const pixelMelt=makePixelMelt(),propertyMelt=makePixelMelt();
let meltDirty=false,effectHistory=null,paintHistory=null,inkPainted=false;
function eachTrace(apply){
 if(state==='recording')apply(recording);
 if(effectHistory)apply(effectHistory);
 if(paintHistory)apply(paintHistory);
}
function meltDeposit(...args){
 pixelMelt.deposit(...args);propertyMelt.deposit(...args);meltDirty=true;
}
function meltResponse(){
 meltDirty=false;
 return captureResponse(pigment,(target,layer)=>propertyMelt.draw(target,layer,gesture.now),true);
}
const gesture={grid:defaultGrid,x:120,y:120,dx:0,dy:0,focusX:120,focusY:120,engagement:0};
const eye=makeEyeMotion((...cue)=>{if(state==='recording')recording.add(...cue);});
gesture.eye=eye.pose;
const modeFlow=makeModeFlow();
const water=makeWater();gesture.water=water;
const irisView=makeIrisView(),irisParticles=makeIrisParticles(()=>{
 if(mode===5||mode===16)eachTrace(take=>take.irisStart());
});
function geometry(){return irisGeometry(mode,eye.pose,flowTime+phase,activePointer!==null);}
function eyeStir(x,y,dx,dy,size){
 const shape=geometry(),p=irisInput(x,y,shape,mode);
 physics.stir(p.x,p.y,dx,dy,size);
 if(isParticleEye(mode))irisParticles.live()?.stir(p.x,p.y,dx,dy,size);
}
let tapCandidate=null,hasPaint=false,pendingPop=null;
function bubbleAt(p){
 if(mode===4){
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
 if(mode===9)return;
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
function popFilm({sim,b},p){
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
const audioTrack=$('audioTrack'),audioFeatures=createAudioFeatures(audioTrack);
const audioFile=$('audioFile'),audioDrop=$('audioDrop');
const audioScrub=$('audioScrub'),audioElapsed=$('audioElapsed'),audioDuration=$('audioDuration');
const audioSetA=$('audioSetA'),audioSetB=$('audioSetB'),audioLoopToggle=$('audioLoopToggle');
const audioLoopClear=$('audioLoopClear'),audioLoopStatus=$('audioLoopStatus'),audioLoopMarks=$('audioLoopMarks');
const audioLoopCycle=$('audioLoopCycle');
const audioVisuals=createAudioVisuals(ctx,reduced);
const audioButtons=new Map();
const audioModeOrder=Object.keys(audioModes);
let audioMode=null,audioTurn=null,audioRequest=0,audioPending=false,audioError='';
let localTrackUrl=null,scrubPointer=null;
let loopA=null,loopB=null,audioLoopEnabled=false;
const MIN_AUDIO_LOOP=.1;

for(const value of audioModeOrder){
 const button=document.createElement('button');
 button.type='button';button.append(visualizerIcon(value),audioModes[value].name);
 button.onclick=()=>openAudioPreview(value);
 $('audioModes').append(button);audioButtons.set(value,button);
}

function audioUnavailable(){return state==='recording'||state==='processing';}

function trackDuration(){
 return !audioTrack.error&&Number.isFinite(audioTrack.duration)&&audioTrack.duration>0?audioTrack.duration:0;
}

function trackTime(seconds,precise=false){
 const total=Math.floor(seconds);
 const clock=`${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;
 return precise?`${clock}.${String(Math.floor(seconds*100)%100).padStart(2,'0')}`:clock;
}

function syncAudioLoop(message){
 const duration=trackDuration(),available=!!duration&&!audioUnavailable();
 audioSetA.disabled=!available;
 audioSetB.disabled=!available||loopA===null;
 audioLoopToggle.disabled=!available||loopB===null;
 audioLoopToggle.setAttribute('aria-pressed',String(audioLoopEnabled));
 audioLoopClear.disabled=!available||loopA===null;
 audioLoopCycle.disabled=!available||!audioLoopEnabled;
 const marks=loopA===null?'':`A ${trackTime(loopA,true)}${loopB===null?' · Set B':` · B ${trackTime(loopB,true)}`}`;
 const text=message??marks;
 if(audioLoopStatus.textContent!==text)audioLoopStatus.textContent=text;
 audioLoopMarks.hidden=!duration||loopA===null;
 if(!audioLoopMarks.hidden){
  audioLoopMarks.classList.toggle('active',audioLoopEnabled);
  audioLoopMarks.classList.toggle('start-only',loopB===null);
  audioLoopMarks.style.setProperty('--a',`${100*loopA/duration}%`);
  audioLoopMarks.style.setProperty('--b',`${100*(loopB??loopA)/duration}%`);
 }
}

function setAudioLoopEnabled(enabled){
 audioLoopEnabled=enabled;
 syncAudioLoop();
}

function outsideAudioLoop(time){return time<loopA||time>=loopB;}

audioSetA.onclick=()=>{
 loopA=Math.min(trackDuration(),audioTrack.currentTime);
 if(loopB!==null&&loopB-loopA<MIN_AUDIO_LOOP){
  loopB=null;
  setAudioLoopEnabled(false);
 }else syncAudioLoop();
};
audioSetB.onclick=()=>{
 const end=Math.min(trackDuration(),audioTrack.currentTime);
 if(end-loopA<MIN_AUDIO_LOOP){syncAudioLoop('Set B at least 0.1 s after A.');return;}
 loopB=end;
 setAudioLoopEnabled(true);
 seekAudio(loopA);
};
audioLoopToggle.onclick=()=>{
 setAudioLoopEnabled(!audioLoopEnabled);
 if(audioLoopEnabled&&outsideAudioLoop(audioTrack.currentTime))seekAudio(loopA);
};
audioLoopClear.onclick=()=>{
 loopA=loopB=null;
 setAudioLoopEnabled(false);
};

function restartAudioLoop(){
 audioTrack.currentTime=loopA;
 if(audioLoopCycle.checked&&audioMode!==null){
  const next=(audioModeOrder.indexOf(audioMode)+1)%audioModeOrder.length;
  openAudioPreview(audioModeOrder[next]);
 }
}

function wrapAudioLoop(){
 if(audioLoopEnabled&&!audioTrack.paused&&!audioTrack.seeking&&!audioTrack.ended&&audioTrack.currentTime>=loopB){
  restartAudioLoop();
 }
}

function showTrackPosition(position){
 const elapsed=trackTime(position);
 audioElapsed.textContent=elapsed;
 audioScrub.setAttribute('aria-valuetext',`${elapsed} of ${audioDuration.textContent}`);
}

function syncAudioScrubber(){
 const duration=trackDuration();
 audioScrub.disabled=!duration||audioUnavailable();
 audioScrub.max=String(duration);
 audioDuration.textContent=duration?trackTime(duration):'–:––';
 if(scrubPointer!==null&&!audioScrub.disabled)return;
 audioScrub.value=String(duration?audioTrack.currentTime:0);
 showTrackPosition(Number(audioScrub.value));
}

function seekAudio(position){
 if(audioScrub.disabled)return;
 const target=Math.max(0,Math.min(trackDuration(),position));
 if(audioLoopEnabled&&outsideAudioLoop(target))setAudioLoopEnabled(false);
 audioScrub.value=String(target);
 showTrackPosition(Number(audioScrub.value));
 if(target===audioTrack.currentTime)return;
 audioTrack.currentTime=target;
 audioFeatures.reset();
 audioVisuals.reset();
}

audioScrub.onpointerdown=event=>{if(event.button===0)scrubPointer=event.pointerId;};
for(const name of ['pointerup','pointercancel'])window.addEventListener(name,event=>{
 if(event.pointerId!==scrubPointer)return;
 scrubPointer=null;
 if(event.type==='pointercancel')syncAudioScrubber();
});
audioScrub.oninput=()=>showTrackPosition(Number(audioScrub.value));
audioScrub.onchange=()=>seekAudio(Number(audioScrub.value));
audioScrub.onkeydown=event=>{
 const direction=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0;
 if(!direction)return;
 event.preventDefault();
 seekAudio(audioTrack.currentTime+direction*5);
};

function syncAudioPreview(){
 const active=audioMode!==null,playing=!audioTrack.paused&&!audioTrack.ended;
 const unavailable=audioUnavailable();
 for(const [value,button] of audioButtons){
  button.setAttribute('aria-pressed',String(value===audioMode));
  button.disabled=unavailable;
 }
 $('audioBack').hidden=!active;
 audioDrop.disabled=unavailable;
 $('audioControls').toggleAttribute('data-empty',!localTrackUrl);
 $('soundWelcome').hidden=deskView!=='audio'||!!localTrackUrl;
 $('drawLoop').hidden=!!timeline.length;
 $('soundInvitation').textContent=timeline.length
  ? 'Your canvas loop is still in Studio. Choose a track, then set A and B to repeat a favourite part.'
  : 'Try making a loop, then choose a track to explore the visualizers. You can start with just a track, too.';
 syncAudioScrubber();
 syncAudioLoop();
 $('audioPlay').disabled=unavailable||audioPending;
 $('audioPlay').querySelector('span').textContent=!localTrackUrl?'Choose track':audioPending?'Loading…':playing?'Pause track':'Play track';
 $('audioPlay').querySelector('i').innerHTML=icon(!localTrackUrl?'folder':playing?'pause':'play');
 const trackStatus=!localTrackUrl?'Choose a local file':audioTrack.ended?'Track ended':playing?'Playing':audioTrack.currentTime?'Paused':'Ready to play';
 const message=audioError||(unavailable?'Available after loop capture.':!localTrackUrl
  ? 'Drop an audio file here. It stays on your device.'
  :active
  ? trackStatus+' · '+audioModes[audioMode].name
  : 'Choose a visualizer or resume your track.');
 if($('audioStatus').textContent!==message)$('audioStatus').textContent=message;
 if(active){
  const hint=audioModes[audioMode].hint;
  screen.setAttribute('aria-label','Round display. '+audioModes[audioMode].name+'.'+(hint?' '+hint:''));
  $('live').innerHTML='<b></b>AUDIO PREVIEW';
 }
}

let deskView='';
const smallDesk=matchMedia('(max-width: 720px)');
const audioPanel=document.querySelector('.audio-preview');
function positionAudioControls(){
 const simulator=$('audio-preview');
 const besideScreen=simulator.classList.contains('expanded') || (smallDesk.matches && audioMode && deskView!=='audio');
 const host=besideScreen ? simulator : $('audioDock');
 if(audioPanel.parentElement!==host){
  const hadFocus=audioPanel.contains(document.activeElement)?document.activeElement:null;
  host.insertBefore(audioPanel,besideScreen?$('paintPalette'):null);
  hadFocus?.focus({preventScroll:true});
 }
}
smallDesk.addEventListener('change',positionAudioControls);

function openAudioPreview(value){
 if(audioUnavailable()||value===audioMode)return;
 const entering=audioMode===null;
 live();
 clearContact();
 audioTurn=null;
 audioMode=value;
 positionAudioControls();
 audioVisuals.reset();
 controls();
 drawAudioPreview(performance.now(),.033);
 if(entering&&deskView!=='audio'&&smallDesk.matches&&!document.body.classList.contains('expanded-sim')){
  $('audio-preview').scrollIntoView({block:'start'});
 }
}

function closeAudioPreview(){
 if(!audioMode)return;
 audioRequest++;
 audioPending=false;
 audioTrack.pause();
 clearContact();
 audioMode=audioTurn=null;
 positionAudioControls();
 audioError='';
 audioVisuals.reset();
 controls();
 drawLive();
}

function drawAudioPreview(now,dt){
 audioVisuals.draw(audioMode,audioFeatures.read(now,dt),dt,!audioTrack.paused&&!audioTrack.ended);
}

$('audioToggle').onclick=()=>{
 const expanded=$('audioControls').hidden;
 $('audioControls').hidden=!expanded;
 $('audioToggle').setAttribute('aria-expanded',expanded);
 $('audioToggle').textContent=expanded?'Hide controls':'Show controls';
};
$('audioBack').onclick=()=>{
 const wasFocused=deskView==='audio';
 if(wasFocused)changeView('');
 else closeAudioPreview();
 screen.focus({preventScroll:true});
 if(!wasFocused&&!$('audio-preview').classList.contains('expanded'))$('audio-preview').scrollIntoView({block:'start'});
};
async function playAudioPreview(){
 if(audioUnavailable())return;
 if(!audioMode)openAudioPreview('ripple');
 audioError='';
 const request=++audioRequest;
 audioPending=true;
 syncAudioPreview();
 try{
  await audioFeatures.play();
 }catch{
  if(request===audioRequest){
   audioTrack.pause();
   audioError=audioTrack.error?audioPlaybackError():'Press Play track to start playback.';
  }
 }finally{
  if(request===audioRequest){audioPending=false;syncAudioPreview();}
 }
}

function audioPlaybackError(){
 return 'This file couldn’t play in this browser. Try a different audio file.';
}

function changeAudioTrack(file){
 if(audioUnavailable())return;
 if(file&&(!file.size||(!file.type.startsWith('audio/')&&!/\.(aac|aiff?|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/i.test(file.name)))){
  audioError='Choose an audio file, such as an MP3, M4A or WAV.';
  syncAudioPreview();
  return;
 }
 const previousUrl=localTrackUrl;
 scrubPointer=null;
 localTrackUrl=URL.createObjectURL(file);
 audioTrack.pause();
 audioTrack.src=localTrackUrl;
 loopA=loopB=null;
 setAudioLoopEnabled(false);
 if(previousUrl)URL.revokeObjectURL(previousUrl);
 const title=$('audioTrackName');
 title.textContent=file.name;
 audioFeatures.reset();
 audioVisuals.reset();
 audioError='';
 void playAudioPreview();
}

$('audioPlay').onclick=()=>{
 if(!localTrackUrl){audioFile.click();return;}
 if(!audioTrack.paused&&!audioTrack.ended)audioTrack.pause();
 else void playAudioPreview();
};
audioDrop.onclick=()=>audioFile.click();
audioFile.onchange=()=>{
 if(audioFile.files[0])changeAudioTrack(audioFile.files[0]);
 audioFile.value='';
};
const fileTarget=$('audioControls');
fileTarget.ondragover=event=>{
 if(!event.dataTransfer.types.includes('Files'))return;
 event.preventDefault();
 event.dataTransfer.dropEffect=audioUnavailable()?'none':'copy';
 fileTarget.classList.toggle('is-dragging',!audioUnavailable());
};
fileTarget.ondragleave=event=>{
 if(!fileTarget.contains(event.relatedTarget))fileTarget.classList.remove('is-dragging');
};
fileTarget.ondrop=event=>{
 if(!event.dataTransfer.types.includes('Files'))return;
 event.preventDefault();
 fileTarget.classList.remove('is-dragging');
 const [file]=event.dataTransfer.files;
 if(file)changeAudioTrack(file);
};
for(const event of ['playing','pause','ended'])audioTrack.addEventListener(event,syncAudioPreview);
for(const event of ['emptied','loadedmetadata','durationchange'])audioTrack.addEventListener(event,()=>{
 syncAudioScrubber();
 syncAudioLoop();
});
for(const event of ['timeupdate','seeked']){
 audioTrack.addEventListener(event,syncAudioScrubber);
}
audioTrack.addEventListener('timeupdate',wrapAudioLoop);
audioTrack.addEventListener('ended',()=>{
 if(audioLoopEnabled&&audioTrack.ended){
  restartAudioLoop();
  void playAudioPreview();
 }
});
audioTrack.addEventListener('error',()=>{
 if(audioTrack.error){audioError=audioPlaybackError();syncAudioPreview();}
});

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
 if(!audioUnavailable())$('deskNotice').hidden=true;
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
 syncAudioPreview();
}
function releasePaint(mask){
 if(mask&1)physics.release();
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
 if(state!=='playback')return;
 clearContact();playbackTouch.reset();
 state='live';epoch++;status('Ready to record');controls();
}
function activity(newClip=false){
 live();const now=performance.now();forceClip=forceClip||newClip||(now-lastActivity>450&&now-lastRecorded>450);lastActivity=now;
}
// Shelf positions are separate from the stable physics and loop file IDs.
const pageSize=6,materialPages=Math.ceil(shelfIds.length/pageSize);
function chooseMaterial(i){
 if(mat!==i)eachTrace(take=>take.add('material',i));
 if(i!==mat){physics.release();bloom.brush?.release();}
 mat=i;matPage=Math.floor(shelfIds.indexOf(i)/pageSize);brushDistance=0;materialShelf();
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
 picture.hidden=playing||!!audioMode;
 if(!picture.hidden)toolPicture(status,mat);
 $('toolName').textContent=audioMode ? audioModes[audioMode].name :
  playing ? 'Touchback · '+liveModes[activeMode??mode].name :
  materials[mat][0]+' · '+liveModes[mode].name;
 screen.classList.toggle('drawing',!playing&&!audioMode);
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
  b.onclick=()=>{closeAudioPreview();live();chooseMaterial(i);};b.ondragstart=e=>{e.dataTransfer.setData('application/x-wook-material',String(i));e.dataTransfer.effectAllowed='copy';};host.append(b);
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
 const hint=audioMode ? audioModes[audioMode].hint : playing ? (activeMode===0 ? '' : liveModes[activeMode]?.name)
                    : liveModes[mode].hint;
 $('gesture').hidden=!hint;
 $('gesture').textContent=hint??'';
 $('mirrorLabel').hidden=!!audioMode||playing||mode!==7;
 $('mirrorGrid').value=String(gesture.grid);
 $('foldLabel').hidden=!!audioMode||(playing?activeMode!==0:!liveModes[mode].folds);
 $('folds').value=String(playing?(playbackFolds??frameModes.get(displayedFrame)?.fold??fold):fold);
}
function chooseMode(i){
 closeAudioPreview();
 activity(mode!==i);
 if(mode!==i){
  if(hasPaint&&state==='recording')recording.freezeDraw();
  outgoingCtx.drawImage(screen,0,0);transitionStart=hasPaint?performance.now():-Infinity;
  // Earlier paint replays through the effects it actually encountered.
  paintHistory?.add('mode',i);
  if(state==='recording')recording.add('mode',i);
  if(i===7&&gesture.grid!==defaultGrid){
   paintHistory?.add('grid',gesture.grid);
   if(state==='recording')recording.add('grid',gesture.grid);
  }
  bloom.reset();
  mode=i;water.enter(mode);
  pixelMelt.reset();propertyMelt.reset();
  effectHistory=mode===9||mode===4?newRecording(performance.now(),true):null;
  if(effectHistory){
   effectHistory.armedCheckpoint=exportCheckpoint(effectHistory);
   effectHistory.irisCheckpoint=exportCheckpoint(effectHistory,true);
  }
  if(mode===9&&hasPaint){
   const now=performance.now();
   meltDeposit(120,120,120,now);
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
function modeShelf(){
 $('freeMode').setAttribute('aria-pressed',mode===FREE_PLAY);
 bankButtons.forEach((b,i)=>b.setAttribute('aria-pressed',i===modePage));
 syncFoldControl();

 const refocus=$('modes').contains(document.activeElement);
 $('modes').replaceChildren();
 liveBanks[modePage].ids.forEach(i=>{
  const {name}=liveModes[i];
  const b=document.createElement('button');b.className='mode';b.setAttribute('aria-pressed',mode===i);
  const c=document.createElement('canvas');c.width=70;c.height=56;makeRenderer(c)(i,1.1,0,8,false);
  b.title=liveModes[i].instructions;
  b.append(c,document.createTextNode(name));b.onclick=()=>chooseMode(i);$('modes').append(b);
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
 for(const frame of frames)counts[frame.clip]=(counts[frame.clip]||0)+1;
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
  segment.title='Clip '+(index+1)+' · '+(count/FPS).toFixed(1)+' s';
  rail.append(segment);
 });
 $('mixHint').textContent=counts.length+' '+(counts.length===1?'clip':'clips')+' · '+(frames.length/FPS).toFixed(1)+' s';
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
 if(mode===9)meltDeposit(p.x,p.y,Math.max(25,45*motion.scale),performance.now());
 irisParticles.add(mat,p.x,p.y,seed,motion,isParticleEye(mode));
}
$('matSize').oninput=()=>{
 const next=$('matSize').valueAsNumber;
 brushDistance*=next/materialSize;
 materialSize=next;
 $('matSizeValue').value=next+'%';
};
$('mirrorGrid').onchange=()=>{
 const n=Number($('mirrorGrid').value);
 if(mode!==7||state==='playback'||state==='processing'||n===gesture.grid)return;
 activity();
 gesture.grid=n;
 eachTrace(take=>take.add('grid',n));
 if(hasPaint){
  if(state==='recording')recording.freezeDraw();
  outgoingCtx.drawImage(screen,0,0);
  transitionStart=performance.now();
  settleUntil=Math.max(settleUntil,transitionStart+TRANSITION_MS);
 }
 drawLive();
};
$('folds').onchange=()=>{
 const count=Number($('folds').value);
 if(state==='playback'){playbackFolds=count;return;}
 fold=count;activity(true);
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
 playbackContact.current=p;
 playbackTouch.move(p,now);
 if(previousFrame)previousTouch.move(p,now);
}
screen.onpointerdown=e=>{
 const p=position(e);
 if(e.button!==0||activePointer!==null||state==='processing'||!inside(p))return;
 e.preventDefault();screen.focus();screen.setPointerCapture(e.pointerId);activePointer=e.pointerId;
 if(audioMode){
  if(audioMode==='ripple'||audioMode==='vortex')audioVisuals.touch(p);
  if(audioMode==='kaleidoscope')audioTurn=Math.atan2(p.y-120,p.x-120);
  return;
 }
 if(state==='playback'){
  const since=performance.now();
  previousFrame=null;
  playbackContact={origin:p,current:p,since};
  playbackTouch.start(p,since);
  return;
 }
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
 if(audioMode){
  if(audioTurn!==null&&inside(p)&&Math.hypot(p.x-120,p.y-120)>15){
   const next=Math.atan2(p.y-120,p.x-120);
   const delta=next-audioTurn;
   audioVisuals.rotate(Math.atan2(Math.sin(delta),Math.cos(delta)));audioTurn=next;
  }
  return;
 }
 const samples=e.getCoalescedEvents?.();
 if(state==='playback'){
  const now=performance.now();
  if(samples)for(const sample of samples)movePlayback(position(sample),now);
  movePlayback(p,now);
  return;
 }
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
screen.onlostpointercapture=screen.onpointercancel=screen.onpointerup=e=>{
 if(e.pointerId!==activePointer)return;
 audioTurn=null;
 if(state==='playback'){
  const now=performance.now(),cancelled=e.type!=='pointerup';
  if(!cancelled)movePlayback(position(e),now);
  playbackTouch.end(now,cancelled);
  if(previousFrame)previousTouch.end(now,cancelled);
  lastRelease=cancelled?-Infinity:now;
 }
 else if(e.type==='pointerup'&&pendingPop&&inside(position(e)))popFilm(pendingPop,position(e));
 else if(e.type==='pointerup'&&point&&inside(position(e))){
  const p=position(e);traceTip(p,true);
  if(tapCandidate&&e.timeStamp-tapCandidate.start<310&&Math.hypot(p.x-tapCandidate.x,p.y-tapCandidate.y)<=6)winceAt(p);
 }
 clearContact();
};
screen.ondragover=e=>{if(!audioMode&&e.dataTransfer.types.includes('application/x-wook-material'))e.preventDefault();};
screen.ondrop=e=>{e.preventDefault();if(audioMode)return;let raw=e.dataTransfer.getData('application/x-wook-material'),i=Number(raw);if(!raw||!Number.isInteger(i)||!shelfIds.includes(i)||!inside(position(e)))return;chooseMaterial(i);releasePaint(1);place(position(e),1);winceAt(position(e));releasePaint(1);};
screen.onkeydown=e=>{
 let vectors={ArrowLeft:[-9,0],ArrowRight:[9,0],ArrowUp:[0,-9],ArrowDown:[0,9]};
 if(vectors[e.key]){
  e.preventDefault();const [dx,dy]=vectors[e.key],p={x:keyboard.x+dx,y:keyboard.y+dy};
  if(inside(p)){keyboard=p;if(!audioMode&&state!=='playback')place(p);}
 }
 if([' ','Enter'].includes(e.key)){
  e.preventDefault();
  if(audioMode){
   if(!e.repeat&&(audioMode==='ripple'||audioMode==='vortex'))audioVisuals.touch(keyboard);
   return;
  }
  if(state!=='playback'){
   const film=bubbleAt(keyboard);
   if(film&&!e.repeat){popFilm(film,keyboard);return;}
   releasePaint(1);place(keyboard);if(!e.repeat)winceAt(keyboard);releasePaint(1);return;}
  if(activePointer===null&&!e.repeat){
   const now=performance.now();
   previousFrame=null;lastRelease=now;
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
 const layer=pigment.shade(studioLight,flowTime+phase,source,fold,mode);
 const properties=state==='recording'||mode===9 ? pigment : null;
 const beat=beatAt(gesture.now);
 if(source.bodies.some(b=>b.mat===18))eachTrace(take=>take.jellyGlow(beat));
 const raw=liquidOptics(layer,source,studioLight,beat,properties);
 if(mode===4){
  const petals=warpMaterials(raw,4,flowTime+phase,fold,gesture);
  eachTrace(take=>take.bloomDraw(warpMaterials.bloomFootprint));
  bloom.draw(ctx,petals);
 }
 else if(mode===FREE_PLAY||mode===3)ctx.drawImage(raw,0,0);
 else if(mode===9){
  eachTrace(take=>take.meltTime('meltDraw',gesture.now));
  pixelMelt.draw(ctx,raw,gesture.now,(...sample)=>eachTrace(take=>take.meltSample(...sample)));
  if(meltDirty)meltResponse();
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
 gesture.held=activePointer!==null;gesture.pulse=Math.exp(-since*2);
 gesture.now=performance.now();
 if(mode===5){
  gesture.scatter=$('irisScatter').valueAsNumber/100;
  if(state==='recording')recording.irisScatter('irisGlow',eye.pose.scatter*gesture.scatter);
 }
 drawMaterial();
 grade(ctx,canvasGrade);
 const progress=Math.min(1,(performance.now()-transitionStart)/TRANSITION_MS);
 const eased=progress*progress*(3-2*progress);
 if(progress<1){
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
 closeAudioPreview();
 clearContact();playbackTouch.reset();
 state='playback';epoch++;playStart=performance.now();
 activeMode=null;
 lastRelease=-Infinity;
 followFrame(timeline[0].a,playStart);
 status('Looping · '+blends[blend][0]);controls();
}
function newRecording(meltOrigin=performance.now(),traceOnly=false){
 const take=makeLoopRecording({mode,material:mat,materialSize,fold,seed,phase,flowTime,sampledIris:samplesIrisClip(),
  colour:{...canvasGrade},meltOrigin},{timed:true,traceOnly});
 take.palette=null;
 return take;
}
$('play').onclick=()=>{
 closeAudioPreview();
 clearContact();playbackTouch.reset();
 epoch++;state='recording';clips=[];settleUntil=-Infinity;transitionStart=-Infinity;
 const retainEffect=hasPaint&&(mode===9||mode===4&&bloom.current);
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
  const ready=await Promise.all(clips.map(c=>Promise.all(c)));timeline=makeTimeline(ready,glowPhase);recordedLoop=recording;loopGrade=naturalColour();playbackFolds=null;
  drawClipRail(timeline);startPlayback();
 }catch{state='live';status('Capture failed. Try another take.');controls();}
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
 $('mixHint').textContent='No take recorded';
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
 const frame=captureFrame(screen);
 const pose=mode===0?{fold}:mode===7?{grid:gesture.grid}:mode===4?{rings:bloom.pose()}:mode===13 ? warpMaterials.pose : null;
 const recordedMode={mode,fold,pose};
 const response=!hasPaint?null:mode===9?meltResponse():captureResponse(pigment,(target,layer)=>{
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
 requestAnimationFrame(tick);if(document.hidden)return;
 wrapAudioLoop();
 if(state==='playback'){
  if(previewEpoch!==epoch){
   previewEpoch=epoch;previewFrames.clear();lastFrame=-1;lastPlaybackDraw=now;
   previewCtx.drawImage(screen,0,0);
  }
  const position=Math.max(0,now-playStart)*FPS/1000;
  const i=Math.floor(position)%timeline.length;
  const next=(i+1)%timeline.length, ahead=(i+2)%timeline.length;
  const first=getPreviewFrame(i), second=getPreviewFrame(next);
  getPreviewFrame(ahead);
  for(const index of previewFrames.keys()){
   if(index!==i&&index!==next&&index!==ahead)previewFrames.delete(index);
  }
  if(first.ready){
   previewCtx.drawImage(first.canvas,0,0);
   if(second.ready&&i!==next){
    previewCtx.globalAlpha=position%1;
    previewCtx.drawImage(second.canvas,0,0);
    previewCtx.globalAlpha=1;
   }
   const nearest=timeline[second.ready&&position%1>=.5?next:i];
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
  const pupil=activeMode===16||activeMode===15 ? blendPupil(pupilAt(timeline[i]),pupilAt(timeline[next]),second.ready?position%1:0) : null;
  const particles=activeMode===5 ? irisFrames.get(displayedFrame) : null;
  playbackTouch.draw(previewCtx,now,now-lastPlaybackDraw,playbackFolds??recorded?.fold??fold,
   activeMode===0&&playbackFolds!==null,pupil,particles,responses.get(displayedFrame),recorded?.pose);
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
 if(now-lastDraw<1000/30-1)return;
 const elapsed=Math.min(.16,(now-lastDraw)/1000);lastDraw=now;
 // Match the time increment recorded by the WOOK Glass Eye cues.
 const dt=mode===15?Math.round(elapsed*1e8)/1e8:elapsed;
 if(state==='processing')return;
 if(audioMode){drawAudioPreview(now,dt);return;}
 if(!$('jellyTempo').hidden)$('jellyLamp').style.opacity=.17+.83*(.5+.5*Math.cos(2*Math.PI*beatAt(now)))**1.75;
 eachTrace(take=>take.clock(dt));
 colours.advance(dt);
 if(pendingPop&&now-pendingPop.start>280)resumeBrush();
 if(point&&targetPoint)traceTip(strokeFilter.sample(targetPoint,now,Number($('stability').value)));
 if(point&&now-strokeTick>95){place(point,.75,null,false,false);strokeTick=now;}
 const follow=1-Math.exp(-dt*14), held=activePointer!==null;
 gesture.engagement+=((held?1:0)-gesture.engagement)*(1-Math.exp(-dt*(held?12:3.5)));
 gesture.focusX+=((held?gesture.x:120)-gesture.focusX)*follow;
 gesture.focusY+=((held?gesture.y:120)-gesture.focusY)*follow;
 if(isEye(mode)&&hasPaint){
  eye.step(dt,activePointer!==null,reduced,eyeStir,mode);
  if(mode===5||mode===15||mode===16)eachTrace(take=>{
   take.eyeState(eye.pose);
   if(mode===5)take.irisScatter('irisKick',eye.pose.scatter*(gesture.scatter??1));
  });
 }
 gesture.held=activePointer!==null;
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
 drawLive();
 if(state==='recording'){
  if((mode===4&&hasPaint)||physics.bubbles.length||physics.bursts.length||(hasPaint&&isEye(mode))||now<=settleUntil||now-lastActivity<=320||(frameTotal>0&&now-transitionStart<=TRANSITION_MS)){if(now>=nextSample-1)record(now);}else if(frameTotal)status('Idle · trimming time');
 }
}
$('view').onclick=()=>{const front=!$('device').classList.toggle('angled');$('shell').src='assets/medusa-'+(front?'front':'angled')+'.webp';$('view').querySelector('span').textContent=front?'Front view':'Angled view';};
$('reset').onclick=()=>{if(audioMode){audioVisuals.reset();return;}activity(true);if(state==='recording'){recording.add('reset');recording.add('mode',FREE_PLAY);}physics.clear();bloom.reset();pixelMelt.reset();propertyMelt.reset();irisParticles.clear();colours.reset();effectHistory=paintHistory=null;inkPainted=false;water.enter(FREE_PLAY);settleUntil=-Infinity;transitionStart=-Infinity;hasPaint=false;phase=.65;flowTime=0;seed=10;gesture.grid=defaultGrid;fold=defaultFolds;$('folds').value=defaultFolds;mode=FREE_PLAY;modePage=0;modeShelf();drawLive();};
function expand(){const s=document.querySelector('.sim'),on=s.classList.toggle('expanded');document.body.classList.toggle('expanded-sim',on);positionAudioControls();$('expand').setAttribute('aria-label',on?'Collapse simulator':'Expand simulator');}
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
 <p>Tap bubbles to pop them. Drag to lead koi. Sweep past anemones to bend their tips. Use Tap tempo or Glow BPM to pulse the moon jellies.</p>
 <p>Material size changes the next stroke. Raise stabilization to smooth out a shaky line. With the display focused, use the arrow keys to paint and Enter to stamp.</p></details>
 <details><summary>Change colours</summary>
 <p>Natural gives each koi its own coat and lets glitter shift as it turns. Choose a palette for your next strokes. Rainbow and Custom keep cycling after you lift the brush. Edit the swatches to make your own.</p>
 <p>Colour adjusts the whole canvas as you work or the finished loop during replay.</p></details>
 <details><summary>Play with effects</summary>
 <p>Use the arrows to browse. Switch effects to reshape paint already on the display. Free play unfolds it again.</p>
 <p>Drag around the rim to twist Kaleidoscope. Change Folds for Kaleidoscope and Crystal cave, or Mirrors for Mirror tiles. You can also change Folds during Kaleidoscope replay.</p>
 <p>Tap Particle iris to scatter grains and hold to gather them. Hold Glass eye to focus or Feline gaze to open the slit. Tap to make an eye wince, drag to guide it and release to let it wander.</p></details>
 <details><summary>Capture and replay</summary>
 <p>Choose Play &amp; capture before drawing. Paint already on the display stays in your preview and is left out of the take.</p>
 <p>Stop keeps the settling motion and up to one palette cycle, then trims idle time. Choose a blend and press Replay. Tap, hold or drag to try each recorded effect’s <a href="touchback.html" target="_blank" rel="noopener">automatic touchback</a>.</p>
 <p>Stop playback to edit. Export downloads a .bin file or saves the loop in this browser for Download firmware. Clear loop keeps your painting. Reset clears the live canvas.</p></details>
 <details><summary>Use a local track</summary>
 <p>Open Audio to focus on sound. Make a loop takes you to Play &amp; capture. A canvas loop is optional and stays separate from your track. Choose a visualizer and open a file from your device. Tap Bass Ripple or Feedback Vortex, or drag to turn Beat Kaleidoscope.</p>
 <p>Set A and B to repeat a section. Turn on Next visualizer each loop to cycle through all six views. Return to studio pauses your track and brings back your drawing.</p></details>`);
import {prepareLoop} from './loop-usb.js';
$('sendLoop').onclick=()=>prepareLoop(timeline,blend,{...loopGrade},
 encodeCheckpointLoop(recordedLoop,blend,loopGrade)??encodeLoop(recordedLoop,blend,loopGrade));
import {downloadLoop,saveLoop,simulatorLink} from './loop-files.js';
const exportDialog=$('exportLoop');
let exportJob=0;
$('export').onclick=()=>{
 const job=++exportJob;
 const bytes=encodeLoop(recordedLoop,blend,loopGrade);
 const playback={timeline,blend,colour:{...loopGrade}};
 const procedural=encodeCheckpointLoop(recordedLoop,blend,loopGrade);
 $('downloadProceduralLoop').hidden=!procedural;
 const preview=$('previewProceduralLoop');
 preview.hidden=!procedural;
 preview.onclick=procedural?()=>{preview.href=simulatorLink(procedural);}:null;
 $('downloadProceduralLoop').onclick=procedural?()=>{
  downloadLoop(procedural,'wook_procedural.bin');
  exportDialog.close();
 }:null;
 $('fileInfo').textContent=(timeline.length/FPS).toFixed(1)+' s · '+bytes.length.toLocaleString()+' bytes';
 $('exportNote').textContent='Loops saved for firmware stay in this browser.';
 $('exportChoices').hidden=false;
 $('exportSaved').hidden=true;
 $('downloadLoop').onclick=()=>{
  downloadLoop(bytes);
  exportDialog.close();
 };
 $('cacheLoop').onclick=async()=>{
  const save=$('cacheLoop');
  save.disabled=true;
  $('exportNote').textContent='Saving…';
  try{
   const id=await saveLoop(bytes,playback,procedural);
   try{localStorage.setItem('wook-loops-changed',String(Date.now()));}catch{}
   if(!exportDialog.open||job!==exportJob)return;
   $('exportChoices').hidden=true;
   $('exportSaved').hidden=false;
   $('exportNote').textContent='Loop '+id+' saved in this browser.';
   $('exportDone').focus();
  }catch{
   if(job!==exportJob)return;
   $('exportNote').textContent='Couldn’t save in this browser. Download now or free up space and try again.';
  }finally{save.disabled=false;}
 };
 exportDialog.showModal();
};
$('exportSaved').querySelector('a').onclick=$('exportDone').onclick=()=>exportDialog.close();
exportDialog.onclose=()=>{
 if(exportDialog.open)return;
 $('downloadLoop').onclick=$('downloadProceduralLoop').onclick=$('previewProceduralLoop').onclick=$('cacheLoop').onclick=null;
};
// The same display stays mounted between work areas, including while recording.
const colourTools=document.querySelector('.mat-colour');
const viewLinks=[...document.querySelectorAll('.menu-bar nav a')];
const aliases={audioTitle:'audio','audio-preview':'audio',paintPalette:'palette',effectShelf:'effects',materialShelf:'materials'};
function changeView(next,push=true){
 if(next==='audio'&&audioUnavailable()){
  $('deskNotice').textContent='Please finish your capture before opening Audio. Your drawing will stay here.';
  $('deskNotice').hidden=false;
  $('stop').focus({preventScroll:true});
  window.scrollTo(0,0);
  if(!push)history.replaceState(null,'','#'+(deskView||'studio'));
  return;
 }
 if(document.querySelector('.sim.expanded'))expand();
 if(audioMode&&next!=='audio')closeAudioPreview();
 if(next==='palette'&&deskView!=='palette')$('paintPalette').append(colourTools);
 else if(deskView==='palette')$('materialShelf').insertBefore(colourTools,$('materialShelf').querySelector('.brush-adjust'));
 deskView=next;
 document.body.dataset.view=next;
 $('allTools').hidden=!next||next==='audio';
 $('deskNotice').hidden=true;
 for(const link of viewLinks){
  const current=link.hash==='#'+next;
  link.classList.toggle('nav-active',current);
  if(current)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 }
 if(next==='audio'){
  if($('audioControls').hidden)$('audioToggle').click();
  if(!audioMode)openAudioPreview('ripple');
  syncAudioPreview();
 }
 positionAudioControls();
 const hash='#'+(next||'studio');
 if(push&&location.hash!==hash)history.pushState(null,'',hash);
 window.scrollTo(0,0);
}
function restoreView(){
 const key=location.hash.slice(1);
 const target=Object.hasOwn(aliases,key)?aliases[key]:key;
 if(target!==key)history.replaceState(null,'','#'+target);
 if(viewLinks.some(a=>a.hash==='#'+target))changeView(target,false);
 else if(!key||key==='studio')changeView('',false);
}
for(const link of viewLinks)link.onclick=e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 e.preventDefault();
 changeView(link.hash.slice(1));
};
$('allTools').onclick=()=>changeView('');
document.querySelector('.title-bar .brand').onclick=e=>{e.preventDefault();changeView('');};
$('drawLoop').onclick=()=>{
 changeView('');
 $('play').focus({preventScroll:true});
 $('deskNotice').textContent='Press Play & capture, draw on the display, then press Stop. Open Audio whenever you’re ready.';
 $('deskNotice').hidden=false;
};
window.addEventListener('hashchange',restoreView);
window.addEventListener('load',()=>{
 if(deskView)requestAnimationFrame(()=>window.scrollTo(0,0));
},{once:true});
materialShelf();modeShelf();populateBlends();controls();
drawLive();
restoreView();
requestAnimationFrame(tick);
