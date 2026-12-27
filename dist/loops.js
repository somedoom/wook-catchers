import {neutralColour,packColour,naturalColour} from './colour.js';
const meltTick=now=>Math.round(now*100);
export const FPS=12;
export const blends=[
 ['Crossfade','Feather one clip into the next.','crossfade'],
 ['Vortex wipe','Twist through the next scene.','vortex'],
 ['Echo trails','Layer fading motion echoes.','echo']
];
export function captureFrame(canvas,illuminated=false){
 // Lit cuts and filaments need their original chroma for both the stop
 // transition and final export. Keep the classic recording path unchanged.
 const format=illuminated?'image/png':'image/webp';
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Capture frame was unavailable.')),format,.94));
}
export function chooseOverlaps(lengths,phase,wrap=true){
 return lengths.map((length,i)=>{
  if(!wrap&&i===lengths.length-1)return 0;
  const next=(i+1)%lengths.length,limit=Math.min(16,Math.floor(length/3),Math.floor(lengths[next]/3));
  let best=Math.min(6,limit),score=Infinity;
  // Line up the light pulses across a cut, including the wrap.
  const start=phase(next,0);
  if(start!==undefined)for(let n=1;n<=limit;n++){
   const end=phase(i,length-n);
   if(end===undefined)continue;
   const delta=Math.abs(end-start),error=Math.min(delta,1-delta)+.012*Math.abs(n-6);
   if(error<score){best=n;score=error;}
  }
  return best;
 });
}
export function makeTimeline(clips,glowPhase,{wrap=false}={}){
 const valid=clips.filter(c=>c.length);
 const overlap=chooseOverlaps(valid.map(clip=>clip.length),(i,n)=>glowPhase?.get(valid[i][n]),wrap);
 const list=[];
 valid.forEach((clip,i)=>{
  const incoming=overlap[(i+valid.length-1)%valid.length],out=overlap[i],next=valid[(i+1)%valid.length];
  for(let n=incoming;n<clip.length;n++){
   const k=n-(clip.length-out);
   list.push({a:clip[n],b:k>=0?next[k]:null,t:k>=0?(k+1)/(out+1):0,clip:i});
  }
 });
 return list;
}
const decoded=new Map();
async function decode(blob){
 if(decoded.has(blob))return decoded.get(blob);
 const pending=createImageBitmap(blob);decoded.set(blob,pending);
 if(decoded.size>36){const key=decoded.keys().next().value;decoded.delete(key);}
 return pending;
}
// A feathered angular threshold, with a radial phase offset for the vortex.
// Cache the geometry so decoding another frame only updates the reveal amount.
let wipe=null;
function wipeFrame(image,size,t){
 if(!wipe||wipe.size!==size){
  const layer=document.createElement('canvas'),mask=document.createElement('canvas');
  layer.width=layer.height=mask.width=mask.height=size;
  const mc=mask.getContext('2d'),pixels=mc.createImageData(size,size),angles=new Float32Array(size*size);
  for(let i=0;i<angles.length;i++){
   const x=(i%size+.5)/size-.5,y=((i/size|0)+.5)/size-.5;
   const r=Math.min(1,2*Math.hypot(x,y));
   angles[i]=(1.25+Math.atan2(y,x)/(2*Math.PI)+.28*(1-r)**2)%1;
  }
  wipe={size,layer,mask,mc,pixels,angles,lc:layer.getContext('2d')};
 }
 const {lc,mc,pixels,angles,mask,layer}=wipe;
 for(let i=0;i<angles.length;i++){
  const u=Math.max(0,Math.min(1,(1.09*t-angles[i])/.09));
  pixels.data[i*4+3]=255*u*u*(3-2*u);
 }
 mc.putImageData(pixels,0,0);
 lc.globalCompositeOperation='copy';lc.drawImage(image,0,0,size,size);
 lc.globalCompositeOperation='destination-in';lc.drawImage(mask,0,0);
 return layer;
}
export async function showFrame(ctx,frame,style){
 const [a,b]=await Promise.all([decode(frame.a),frame.b?decode(frame.b):null]);
 const size=ctx.canvas.width,t=frame.t;
 ctx.save();ctx.clearRect(0,0,size,size);ctx.drawImage(a,0,0,size,size);
 if(b){
  if(style===0){ctx.globalAlpha=t;ctx.drawImage(b,0,0,size,size);}
  if(style===1)ctx.drawImage(wipeFrame(b,size,t),0,0);
  if(style===2){
   ctx.globalAlpha=t;ctx.drawImage(b,0,0,size,size);ctx.globalCompositeOperation='screen';
   for(let j=1;j<=3;j++){
    ctx.globalAlpha=Math.sin(Math.PI*t)*(.20/j);const pad=size*j*.032;
    ctx.drawImage(a,-pad,-pad,size+pad*2,size+pad*2);
   }
  }
 }
 ctx.restore();
}
// Version 1 commands occupy four bytes, including their opcode.
const command = { wait: 0, stamp: 1, line: 2, origin: 3, material: 4, mode: 5, reset: 6, rim: 7, fold: 8, colour: 9, size: 10, gaze: 11, blink: 12, eyePose: 13, tint: 14, naturalTint: 15, palette: 16, swatch: 17, phase: 18, pop: 19, tempo: 20, grid: 21, clock: 22, physics: 23, brushDetail: 24, brushFine: 25, gripX: 26, gripY: 27, gripDx: 28, gripDy: 29, focusX: 30, focusY: 31, footprintX: 32, footprintY: 33, footprintArea: 34, display: 35, vortexHold: 36, meltDraw: 37, meltTiles: 38, meltBirth: 39, eyeX: 40, eyeY: 41, eyeBlink: 42, eyeFocus: 43, irisStart: 44, irisStep: 45, irisPop: 46, irisKick: 47, irisGlow: 48, bloomOpen: 49, bloomStroke: 50, bloomTick: 51, bloomDraw: 52, bloomSeal: 53, bloomPop: 54, releasePaint: 55, jellyGlow: 56 };

function makeClipCapture() {
 const clips=[];
 let pending=[];
 return {clips,
  add(type,a,b,c){pending.push(command[type],a,b,c);},
  mark(){return {bytes:pending,offset:pending.length};},
  pending(){return pending.slice();},
  capture(newClip,draw,glow){
   if(newClip||!clips.length)clips.push({ticks:0,nextTick:0,bytes:[]});
   const clip=clips.at(-1);
   if(glow!==undefined)(clip.glow??=[])[clip.ticks]=glow;
   if(pending.length){
    const delay=clip.ticks-clip.nextTick;
    if(delay>0xffffff)throw new RangeError('Loop clip is too long.');
    if(delay)clip.bytes.push(command.wait,delay&255,(delay>>>8)&255,delay>>>16);
    if(draw?.bytes===pending){
     draw.bytes=clip.bytes;
     draw.offset+=clip.bytes.length;
    }
    for(const byte of pending)clip.bytes.push(byte);
    clip.nextTick=clip.ticks;
    pending=[];
   }
   clip.ticks++;
  }
 };
}

export function makeLoopRecording(initial,{timed=false,traceOnly=false}={}) {
 const legacy=traceOnly?null:makeClipCapture();
 let trace=timed?makeClipCapture():null, traceCues=0, captured=0, previous=null, tracePrevious=null;
 let brushSize=initial.materialSize??100,lastDraw=null;
 function traceCue(type,a=0,b=0,c=0) {
  if(!trace)return;
  if(++traceCues>65536){trace=null;return;}
  trace.add(type,a,b,c);
 }
 function add(type,a=0,b=0,c=0) {
  legacy?.add(type,a,b,c);
  if(type!=='tempo'&&type!=='gaze'&&type!=='blink'&&type!=='eyePose')traceCue(type,a,b,c);
 }
 function meltTime(type,now) {
  // Subtract quantized absolute ticks so draw and birth agree with the
  // live tile clock even when the recording straddles a rounding boundary.
  const units=meltTick(now)-meltTick(initial.meltOrigin);
  if(!Number.isInteger(units)||units<0||units>0xffffff){trace=null;return;}
  traceCue(type,units&255,units>>>8&255,units>>>16);
 }
 function meltSample(left,top,right,bottom,now) {
  if(left>=right||top>=bottom)return;
  const bounds=left|top<<6|right<<12|bottom<<18;
  traceCue('meltTiles',bounds&255,bounds>>>8&255,bounds>>>16);
  meltTime('meltBirth',now);
 }
 function clock(dt) {
  const units=Math.round(dt*1e8);
  traceCue('clock',units&255,(units>>>8)&255,units>>>16);
 }
 function physics(steps,advanceFlow) {
  traceCue('physics',steps,Number(advanceFlow));
 }
 function scalar(type,value) {
  const units=Math.round(value*65536);
  traceCue(type,units&255,(units>>>8)&255,units>>>16);
 }
 function irisStart(){traceCue('irisStart');}
 function irisStep(steps){traceCue('irisStep',steps);}
 function irisPop(x,y,r,site) {
  legacy?.add('pop',x,y,r);
  traceCue('irisPop',site);
 }
 function eyeState({x,y,blink,pressure}) {
  scalar('eyeX',x);scalar('eyeY',y);
  scalar('eyeBlink',blink*16);scalar('eyeFocus',pressure*16);
 }
 function irisScatter(type,amount) { scalar(type,amount*16); }
 function grip({x,y,dx,dy}) {
  scalar('gripX',x);scalar('gripY',y);
  scalar('gripDx',dx+14);scalar('gripDy',dy+14);
 }
 function focus(x,y) {
  scalar('focusX',x);scalar('focusY',y);
 }
 function footprint({left,right,top,bottom,coverage}) {
  traceCue('footprintX',left,right<0?240:right);
  traceCue('footprintY',top,bottom<0?240:bottom);
  traceCue('footprintArea',coverage&255,(coverage>>>8)&255,coverage>>>16);
 }
 function position(point) {
  return [point.x, point.y].map(value => Math.max(0, Math.min(239, Math.round(value))));
 }
 function tracePosition(type,point,pressure=0) {
  const x=Math.round(point.x),y=Math.round(point.y),p=Math.round(pressure*255);
  const detail=value=>Math.max(-32768,Math.min(32767,Math.round(value*65536)))+32768;
  const dx=detail(point.x-x),dy=detail(point.y-y),dp=detail(pressure*255-p);
  traceCue('brushDetail',dx>>>8,dy>>>8,dp>>>8);
  if((dx|dy|dp)&255)traceCue('brushFine',dx&255,dy&255,dp&255);
  traceCue(type,x,y,p);
 }
 function brush(point,pressure,from,rim,size=brushSize,vortexHold=false) {
  if(size!==brushSize){add('size',size);brushSize=size;}
  pressure=Math.max(0,Math.min(1,pressure));
  const [x,y]=position(point);
  if(from){
   const [fromX,fromY]=position(from);
   if(previous?.[0]!==fromX||previous?.[1]!==fromY)legacy?.add('origin',fromX,fromY,0);
   if(trace&&(tracePrevious?.x!==from.x||tracePrevious?.y!==from.y))
    tracePosition('origin',from);
  }
  if(rim)add('rim');
  const type=from?'line':'stamp';
  legacy?.add(type,x,y,Math.round(255*pressure));
  if(trace){
   if(vortexHold)traceCue('vortexHold');
   tracePosition(type,point,pressure);
   tracePrevious={x:point.x,y:point.y};
  }
  previous=[x,y];
 }
 function bloomOpen(inner){scalar('bloomOpen',inner);}
 function bloomStroke(){traceCue('bloomStroke');}
 function bloomTick(steps,shrink,sealed){traceCue('bloomTick',steps,Number(shrink)|Number(sealed)<<1);}
 function bloomDraw(shape,properties=false){
  if(!trace)return;
  const point=trace.mark(),before=properties&&!traceOnly;
  let display;
  if(before){
   if(lastDraw?.bytes!==point.bytes||lastDraw.offset!==point.offset-4){trace=null;return;}
   display=point.bytes.splice(lastDraw.offset,4);
  }
  footprint(shape);
  traceCue('bloomDraw',Number(properties));
  if(display&&trace){
   lastDraw=trace.mark();
   lastDraw.bytes.push(...display);
  }
 }
 function releasePaint(mask){traceCue('releasePaint',mask);}
 function jellyGlow(beat){
  const units=Math.round((beat%1+1)%1*16777216)&0xffffff;
  traceCue('jellyGlow',units&255,(units>>>8)&255,units>>>16);
 }
 function bloomSeal(){traceCue('bloomSeal');}
 function soapPop(x,y,r,index,count,bloom){
  legacy?.add('pop',x,y,r);
  traceCue(bloom?'bloomPop':'pop',index,count,0);
 }
 function draw(progress,expand) {
  if(!trace)return;
  lastDraw=trace.mark();
  const eased=Math.round(progress*65535);
  traceCue('display',eased&255,eased>>>8,expand?4:0);
  if(!trace)lastDraw=null;
 }
 function freezeDraw() {
  if(lastDraw)lastDraw.bytes[lastDraw.offset+3]|=1;
 }
 function capture(newClip,glow) {
  legacy?.capture(newClip);
  if(trace){
   if(lastDraw)lastDraw.bytes[lastDraw.offset+3]|=2;
   trace.capture(newClip,lastDraw,glow);
   if(++captured===1)tracePrevious=null;
   if(captured>720)trace=null;
  }
 }
 return {initial,clips:legacy?.clips,add,brush,capture,clock,physics,grip,focus,footprint,draw,freezeDraw,meltTime,meltSample,eyeState,irisStart,irisStep,irisPop,irisScatter,
  bloomOpen,bloomStroke,bloomTick,bloomDraw,bloomSeal,soapPop,releasePaint,jellyGlow,
  pending(){return trace?.pending()??null;},
  get origin(){return previous;},
  get timedClips(){return timed?(trace?.clips??null):undefined;}
 };
}

export function encodeLoop({ initial, clips }, style, finish=naturalColour()) {
 const initialSize=initial.materialSize??100;
 const hasEye=clips.some(clip=>clip.bytes.some((v,i)=>i%4===0&&(v===command.gaze||v===command.blink||v===command.eyePose)));
 const cycling=clips.some(clip=>clip.bytes.some((v,i)=>i%4===0&&v===command.palette));
 const reef=initial.material===19||initial.material===20||clips.some(clip=>clip.bytes.some((v,i)=>
   i%4===0&&v===command.material&&(clip.bytes[i+1]===19||clip.bytes[i+1]===20)));
 const ferrofluid=initial.material===8||clips.some(clip=>clip.bytes.some((v,i)=>i%4===0&&v===command.material&&clip.bytes[i+1]===8));
 const jellies=initial.material===18||clips.some(clip=>clip.bytes.some((v,i)=>i%4===0&&v===command.material&&clip.bytes[i+1]===18));
 if(!jellies)clips=clips.map(clip=>({...clip,bytes:clip.bytes.filter((v,i)=>clip.bytes[i-i%4]!==command.tempo)}));
 const hasGrid=clips.some(clip=>clip.bytes.some((v,i)=>i%4===0&&v===command.grid));
 const hasPop=clips.some(clip=>clip.bytes.some((v,i)=>i%4===0&&v===command.pop));
 const versionSix=reef||cycling||ferrofluid||hasPop||jellies||hasGrid;
 const hasTint=clips.some(clip=>clip.bytes.some((v,i)=>i%4===0&&(v===command.tint||v===command.naturalTint)));
 const hasSize=versionSix||hasTint||hasEye||initialSize!==100||clips.some(clip=>clip.bytes.some((value,i)=>i%4===0&&value===command.size));
 const hasColour=hasSize||!neutralColour(initial.colour)||!neutralColour(finish)||clips.some(clip=>clip.bytes.some((value,i)=>i%4===0&&value===command.colour));
 const headerSize = 28;
 const size = headerSize + (hasColour?6:0) + clips.reduce((total, clip) => total + 8 + clip.bytes.length, 0);
 const data = new Uint8Array(size);
 const view = new DataView(data.buffer);
 data.set([87, 79, 79, 75, reef?10:hasGrid?9:jellies?8:hasPop?7:versionSix?6:hasTint?5:hasEye?4:hasSize?3:hasColour?2:1, FPS, style, initial.mode, initial.material, initial.fold]);
 if(hasSize)data[10]=initialSize;
 view.setUint32(12, initial.seed, true);
 view.setFloat32(16, initial.phase, true);
 view.setFloat32(20, initial.flowTime, true);
 view.setUint32(24, clips.length, true);
 let offset = headerSize;
 for (const { ticks, bytes } of clips) {
  view.setUint32(offset, ticks, true);
  view.setUint32(offset + 4, bytes.length / 4, true);
  data.set(bytes, offset + 8);
  offset += 8 + bytes.length;
 }
 if(hasColour)data.set([...packColour(initial.colour||naturalColour()),...packColour(finish)],offset);
 return data;
}
