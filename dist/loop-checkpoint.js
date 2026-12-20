import {packColour} from './colour.js';
import {chooseOverlaps,encodeLoop} from './loops.js';
import {secondsPerStop} from './material-colour.js';

const supportedMode=value=>[0,3,4,5,6,7,9,13,14,15,16,20].includes(value);
const supportedMaterial=value=>value===2||value===4||value===5||value===6||value===10||value===13||value===17||value===18||value===19||value===20;

const filmFields=['x','y','r','vx','vy','age','phase','rate','life','rimTime','rimLife','squash','axis'];
const burstFields=['x','y','r','phase','age','vx','vy','duration'];
const flakeFields=['x','y','r','vx','vy','angle','spin','phase','age'];
const lavaFields=['x','y','r','vx','vy','phase','warmth','travelX','travelY'];
const foamFields=['x','y','r','vx','vy','phase','age','warmth','angle','aspect'];
const plasmaFields=['x','y','r','vx','vy','phase','ax','ay','age','size','power','focusX','focusY','density','warmth'];
const jellyFields=['x','y','r','vx','vy','phase','age','size','angle','turn','spin','swim','period','pitch','hue'];
const anemoneFields=['x','y','r','vx','vy','phase','ax','ay','age','size','beat','rotation','tilt','recoil','flash'];
const jointFields=['swing','speed','tip','tipSpeed','drawIn','impact'];
const koiFields=['x','y','r','vx','vy','phase','ax','ay','age','angle','size','beat','speed','turn','schoolX','schoolY'];
const mossFields=['x','y','r','vx','vy','phase','ax','ay','age','size','reach','lean','press','squash','rate','charge'];

export function captureCheckpoint(state,{mode,material,size,fold,grid,colour,origin,seed,
                                         phase,flowTime,brushDistance,palette,vortex,eye,iris,jellyGlow=0}) {
 if(!state||iris===false||!supportedMode(mode)||!supportedMaterial(material)||
    (mode===3&&!vortex)||((mode===5||mode===15||mode===16)&&!eye))return null;
 const {bubbles,bursts,particles,wake,time}=state;
 const includes=id=>particles.some(body=>body.mat===id)||iris?.sites.some(({deposit})=>deposit.mat===id)||
  iris?.surface?.particles.some(body=>body.mat===id);
 const foam=includes(17),moss=includes(10),plasma=includes(13),koi=includes(19)||state.koi?.last<255;
 const anemone=includes(20)||state.anemone?.last<255;
 const jelly=includes(18);
 const tagged=Boolean(jelly)||Boolean(anemone)||Boolean(iris)||Boolean(foam)||Boolean(moss)||Boolean(plasma)||Boolean(koi)||particles.some(body=>body.mat===6);
 const tracks=new Map();
 function collect(body){
  const track=body.tint?.palette;
  if(track&&!tracks.has(track))tracks.set(track,tracks.size+1);
 }
 for(const group of [bubbles,bursts,particles])group.forEach(collect);
 if(iris){
  if(iris.sites.some(({deposit})=>deposit.mat===5||!supportedMaterial(deposit.mat)))return null;
  for(const site of iris.sites)collect(site.deposit);
  if(iris.surface){
   const layer=iris.surface;
   if(layer.particles.some(body=>!supportedMaterial(body.mat)))return null;
   for(const group of [layer.bubbles,layer.bursts,layer.particles])group.forEach(collect);
  }
 }
 if(palette&&!tracks.has(palette))tracks.set(palette,tracks.size+1);
 if(tracks.size>(tagged?302:155)||bubbles.length>56||bursts.length>24||particles.length>440)return null;

 const irisParticles=iris?.surface?.particles??[];
 const armBytes=[particles,irisParticles].reduce((sum,group)=>
  group.reduce((bytes,b)=>bytes+(b.mat===20?24*b.arms.length:b.mat===18?224*b.arms.length:0),sum),0);
 const jetBytes=40*((state.jelly?.jets.length??0)+(iris?.surface?.jelly?.jets.length??0));
 if(armBytes+jetBytes+145*(particles.length+irisParticles.length)+32768>256*1024)return null;
 const data=new Uint8Array((anemone||jelly?256:iris||moss||koi?128:64)*1024);
 const view=new DataView(data.buffer);
 let offset=0;
 const byte=value=>{view.setUint8(offset++,value);};
 const word=value=>{view.setUint16(offset,value,true);offset+=2;};
 const trackIndex=tagged?word:byte;
 const integer=value=>{view.setUint32(offset,value,true);offset+=4;};
 const number=value=>{view.setFloat64(offset,value,true);offset+=8;};
 const scalar=value=>{view.setFloat32(offset,value,true);offset+=4;};

 for(const value of [mode,material,size,fold,grid,...packColour(colour),...(origin??[0,0])])byte(value);
 integer(seed);
 for(const value of [phase,flowTime,brushDistance,time])number(value);
 trackIndex(tracks.size);trackIndex(tracks.get(palette)??0);byte(bubbles.length);byte(bursts.length);
 word(particles.length);
 byte(wake?1:0);

 for(const track of tracks.keys()){
  byte(track.colours.length);byte(Math.round(secondsPerStop*100));
  for(const rgb of track.colours){byte(rgb>>16);byte(rgb>>8);byte(rgb);}
 }
 function tintState(tint) {
  const track=tracks.get(tint?.palette)??0;
  trackIndex(track);
  if(track){
   const n=tint.palette.colours.length;
   const at=(tint.offset+tint.palette.elapsed)%n;
   number(at<0?at+n:at);
  }else integer(tint??0);
 }
 function bodyState(body,fields){
  for(const key of fields)number(body[key]);
  tintState(body.tint);
 }
 function population(bubbles,bursts,particles,wake){
  const poles=particles.filter(body=>body.mat===13);
  for(const body of bubbles)bodyState(body,filmFields);
  for(const body of bursts)bodyState(body,burstFields);
  for(const body of particles){
   if(tagged)byte(body.mat);
   if(body.mat===13){
    for(const key of plasmaFields)number(body[key]);
    number(body.arc?.target.x??0);number(body.arc?.target.y??0);
    const previous=poles.indexOf(body.previous);
    word(previous<0?65535:previous);byte(Number(Boolean(body.arc))|Number(body.alive===false)<<1);
    tintState(body.tint);
   }else if(body.mat===18){
    for(const key of jellyFields)number(body[key]);
    byte(body.arms.length);byte(Number(body.alive===false));
    for(const arm of body.arms){
     number(arm.phase);number(arm.step);
     for(const node of arm.nodes){scalar(node.x);scalar(node.y);scalar(node.px);scalar(node.py);}
    }
    tintState(body.tint);
   }else if(body.mat===20){
    for(const key of anemoneFields)number(body[key]);
    integer(body.arrangement);byte(body.formIndex);byte(body.colourway);byte(body.arms.length);
    byte(Number(body.alive===false));
    for(const arm of body.arms)for(const key of jointFields)scalar(arm[key]);
    tintState(body.tint);
   }else if(body.mat===19){
    for(const key of koiFields)number(body[key]);
    integer(body.markings);byte(body.coatIndex);
    byte(Number(Boolean(body.coat.wrap))|Number(body.alive===false)<<1);
    tintState(body.tint);
   }else if(body.mat===10){
    for(const key of mossFields)number(body[key]);
    byte(Number(body.capsule));
    tintState(body.tint);
   }else bodyState(body,body.mat===17?foamFields:body.mat===6?lavaFields:flakeFields);
  }
  if(wake)for(const value of wake){view.setFloat32(offset,value,true);offset+=4;}
 }
 population(bubbles,bursts,particles,wake);
 if(mode===3){
  for(const value of vortex.slice(0,5))number(value);
  byte(vortex[5]);
 }
 if(mode===5||mode===15||mode===16)for(const value of [eye.x,eye.y,eye.blink,eye.pressure])number(value);
 if(iris){
  byte(iris.surface?2:iris.sites.length?1:0);
  if(iris.sites.length){
   number(iris.clock);number(iris.refreshTime);byte(iris.cursor);
   for(const {deposit,last} of iris.sites){
    byte(deposit.mat);integer(deposit.seed);number(deposit.scale);tintState(deposit.tint);number(last);
   }
   if(iris.surface){
    const layer=iris.surface;
    number(layer.time);byte(layer.bubbles.length);byte(layer.bursts.length);word(layer.particles.length);byte(layer.wake?1:0);
    population(layer.bubbles,layer.bursts,layer.particles,layer.wake);
    [...layer.bubbles,...layer.particles].forEach((body,i)=>{
     const root=layer.roots[i];
     byte(body.site.index);number(root.x);number(root.y);
    });
   }
  }
 }
 const end=offset;
 function reefStroke(stroke){
  const {deck,last,tip}=stroke??{deck:[],last:255,tip:-1};
  byte(deck.length);byte(last);
  for(const coat of deck)byte(coat);
  word(tip<0?65535:tip);
 }
 reefStroke(state.koi);
 if(iris?.surface)reefStroke(iris.surface.koi);
 const koiStroke=data.slice(end,offset);
 offset=end;
 const layers=iris?.surface?[state,iris.surface]:[state];
 for(const layer of layers){reefStroke(layer.koi);reefStroke(layer.anemone);}
 const reefStrokes=data.slice(end,offset);
 offset=end;
 for(const layer of layers){
  reefStroke(layer.koi);reefStroke(layer.anemone);
  const {tip,jets}=layer.jelly??{tip:-1,jets:[]};
  word(tip<0?65535:tip);word(jets.length);
  for(const jet of jets)for(const value of jet)number(value);
 }
 number((jellyGlow+1)%1);
 return {bytes:data.slice(0,end),koiStroke,reefStrokes,jellyStrokes:data.slice(end,offset),tagged,foam,moss,plasma,koi,anemone,jelly};
}

export function encodeCheckpointLoop({initial,clips,checkpoint,armedCheckpoint,irisCheckpoint,timedClips,prelude},style,finish) {
 if(timedClips===null)return null;
 const usedMode=mode=>initial.mode===mode||timedClips?.some(({bytes})=>
  bytes.some((op,i)=>i%4===0&&op===5&&bytes[i+1]===mode));
 const vortex=usedMode(3),melt=usedMode(9),glass=usedMode(15),particleIris=usedMode(5);
 const iris=particleIris||usedMode(16),bloom=usedMode(4);
 const eyeMode=id=>id===5||id===15||id===16;
 const preludeEye=prelude&&(eyeMode(prelude.initial.mode)||prelude.bytes.some((op,i)=>
  i%4===0&&op===5&&eyeMode(prelude.bytes[i+1])));
 const sampledIris=initial.sampledIris&&(iris||glass||preludeEye)&&Boolean(prelude?prelude.iris:irisCheckpoint);
 const usedMaterial=material=>material===initial.material||material===prelude?.initial.material||
  [...(prelude?[prelude]:[]),...(timedClips??[])].some(({bytes})=>
   bytes.some((op,i)=>i%4===0&&op===4&&bytes[i+1]===material));
 const ink=prelude?.ink||usedMaterial(5);
 const checkpoints=[checkpoint,armedCheckpoint,irisCheckpoint,prelude?.iris];
 const foam=usedMaterial(17)||checkpoints.some(state=>state?.foam);
 const moss=usedMaterial(10)||checkpoints.some(state=>state?.moss);
 const plasma=usedMaterial(13)||checkpoints.some(state=>state?.plasma);
 const koi=usedMaterial(19)||checkpoints.some(state=>state?.koi);
 const anemone=usedMaterial(20)||checkpoints.some(state=>state?.anemone);
 const jelly=usedMaterial(18)||checkpoints.some(state=>state?.jelly);
 let fades=false;
 if(timedClips){
  fades=timedClips.some(({bytes})=>bytes.some((op,i)=>i%4===0&&op===35&&(bytes[i+3]&1)));
  clips=timedClips.map(clip=>({...clip,bytes:clip.bytes.filter((_,i)=>{
   const at=i-i%4;
   return clip.bytes[at]!==20&&(jelly||clip.bytes[at]!==56)&&(jelly||anemone||koi||plasma||clip.bytes[at]!==55)&&(clip.bytes[at]!==35||((fades||vortex||melt||glass||iris||bloom||ink||foam||moss||plasma||koi||anemone||jelly)&&(clip.bytes[at+3]&3)));
  })}));
 }
 if(sampledIris||iris||bloom||ink||foam||moss||plasma||koi||anemone||jelly){
  checkpoint=prelude?prelude.iris:irisCheckpoint;
  if(!checkpoint)return null;
 }else if((melt||glass)&&!armedCheckpoint)return null;
 else if((fades||melt||glass)&&armedCheckpoint)checkpoint=armedCheckpoint;
 else if(fades){
  // A pending stir can prevent the arming checkpoint. The first captured
  // state still works if its visible frame has no earlier fade to replay.
  const first=clips[0].bytes;
  for(let i=0;i<first.length&&first[i]!==0;i+=4){
   if(first[i]===35&&(first[i+1]!==255||first[i+2]!==255||!(first[i+3]&2)))return null;
  }
 }
 if(!checkpoint||!supportedMode(initial.mode)||!supportedMaterial(initial.material))return null;
 let ticks=0,lava=checkpoint.tagged||initial.material===6;
 const stream=prelude?[{ticks:0,bytes:prelude.bytes},...clips]:clips;
 for(const clip of stream){
  ticks+=clip.ticks;
  for(let i=0;i<clip.bytes.length;i+=4){
   const op=clip.bytes[i],value=clip.bytes[i+1];
   if(op===4&&value===6)lava=true;
   if(op===4&&!supportedMaterial(value)||op===5&&!supportedMode(value)||op>=11&&op<=13)
    return null;
  }
 }
 if((lava||vortex||melt||glass||iris||bloom||ink||foam||moss||plasma||koi||anemone||jelly)&&!timedClips)return null;
 if(jelly||sampledIris){
  const seams=chooseOverlaps(clips.map(clip=>clip.ticks),(i,n)=>clips[i].glow?.[n]);
  clips=clips.map((clip,i)=>({...clip,bytes:[57,seams[i],0,0,...clip.bytes]}));
 }
 if(prelude){
  initial=prelude.initial;
  if(!sampledIris&&!iris&&!bloom&&!ink&&!foam&&!moss&&!plasma&&!koi&&!anemone&&!jelly)checkpoint=prelude.checkpoint;
  const bytes=prelude.bytes.filter((_,i)=>{
   const op=prelude.bytes[i-i%4];
   return op!==20&&(jelly||op!==56)&&(jelly||anemone||koi||plasma||op!==55);
  });
  clips=[{ticks:1,bytes},...clips];
 }
 const legacy=encodeLoop({initial,clips},style,finish);
 const gradeBytes=legacy[4]===1?6:0;
 const strokes=jelly||sampledIris?checkpoint.jellyStrokes:anemone?checkpoint.reefStrokes:koi?checkpoint.koiStroke:null;
 const payload=checkpoint.bytes.length+(strokes?.length??0);
 const size=legacy.length+gradeBytes+payload+8;
 if(!ticks||ticks>720||size>256*1024)return null;
 const data=new Uint8Array(size);
 data.set(legacy);
 if(gradeBytes)data.set([0,100,100,0,100,100],legacy.length);
 if(legacy[4]<3)data[10]=100;
 data[4]=jelly?(sampledIris?30:29):sampledIris?28:anemone?26:koi?25:plasma?24:moss?23:foam?22:ink?21:bloom?20:particleIris?19:iris?18:glass?17:melt?16:vortex?15:fades?14:lava?13:timedClips?12:11;
 if(prelude)data[11]=2;
 else if(!melt&&!glass&&!iris&&!bloom&&!ink&&!foam&&!moss&&!plasma&&!koi&&!anemone&&!jelly&&(vortex||fades)&&!(fades&&armedCheckpoint))data[11]=1;
 data.set(checkpoint.bytes,legacy.length+gradeBytes);
 if(strokes)data.set(strokes,legacy.length+gradeBytes+checkpoint.bytes.length);
 new DataView(data.buffer).setUint32(size-8,payload,true);
 data.set([83,78,80,checkpoint.tagged?50:49],size-4); // SNP2 or SNP1
 return data;
}
