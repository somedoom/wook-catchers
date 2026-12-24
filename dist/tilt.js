// Direction of gravity projected into the display plane. Keep its magnitude
// so a level phone slows the grains instead of inventing a direction.
export function tiltVector(beta,gamma,rotation){
 const rad=Math.PI/180;
 const x=Math.sin(gamma*rad)*Math.cos(beta*rad),y=Math.sin(beta*rad);
 const a=rotation*rad,c=Math.cos(a),s=Math.sin(a);
 const gain=Math.min(1.6,1/(Math.hypot(x,y)||1));
 return {x:(x*c+y*s)*gain,y:(y*c-x*s)*gain};
}
export function makeTilt(change,reform){
 const $=id=>document.getElementById(id),strip=$('grainControls');
 const phone=$('phoneTilt'),tip=$('tipScreen'),paint=$('paintGrains');
 let fluid=false,aiming=false,sensing=false,received=false,timeout,request=0,playing=false;
 let gravity={x:0,y:1},last=gravity;
 function direction(x,y){
  gravity={x,y};
  $('gravityArrow').style.transform='rotate('+Math.atan2(-x,y)+'rad)';
  $('gravityArrow').textContent=Math.hypot(x,y)<.06?'•':'↓';
  if(!playing&&Math.hypot(x-last.x,y-last.y)>.035){
   change();last=gravity;
  }
 }
 function manual(on){
  aiming=on;
  tip.setAttribute('aria-pressed',on);
  paint.setAttribute('aria-pressed',!on);
 }
 function off(){
  request++;clearTimeout(timeout);
  removeEventListener('deviceorientation',orient);
  sensing=received=false;
  $('gravityArrow').hidden=playing;
  phone.setAttribute('aria-pressed','false');phone.textContent='Phone tilt';
 }
 function orient(e){
  if(!sensing||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
  const g=tiltVector(e.beta,e.gamma,window.screen.orientation?.angle??window.orientation??0);
  const f=received ? .27 : 1;
  received=true;
  direction(gravity.x+(g.x-gravity.x)*f,gravity.y+(g.y-gravity.y)*f);
 }
 function unavailable(){
  off();phone.textContent='No sensor';
  if(!playing)manual(true);
  $('grainHint').textContent=fluid?'Phone tilt unavailable. Drag to move the paint.':'Phone tilt unavailable. Drag the display to tip the grains.';
 }
 phone.onclick=async()=>{
  if(sensing){off();return;}
  const id=++request;
  try{
   const api=window.DeviceOrientationEvent;
   const allowed=api&&(!api.requestPermission||await api.requestPermission()==='granted');
   if(id!==request)return;
   if(!allowed)return unavailable();
   sensing=true;received=false;manual(false);$('gravityArrow').hidden=false;
   phone.setAttribute('aria-pressed','true');
   addEventListener('deviceorientation',orient);
   timeout=setTimeout(()=>{if(!received)unavailable();},2000);
  }catch{if(id===request)unavailable();}
 };
 paint.onclick=()=>{manual(false);if(!sensing)off();};
 tip.onclick=()=>{off();manual(true);};
 $('flipGrains').onclick=()=>{
  off();
  if(Math.hypot(gravity.x,gravity.y)<.08)direction(0,-1);
  else direction(-gravity.x,-gravity.y);
 };
 $('reformGrains').onclick=reform;
 function show(visible,replay,held,liquid=false){
  fluid=liquid;
  playing=replay;
  strip.hidden=!visible;
  if(!visible){off();manual(false);return;}
  $('grainTools').hidden=playing;
  $('gravityArrow').hidden=playing&&!sensing;
  $('reformGrains').textContent=held?'Melt again':'Re-form';
  $('reformGrains').setAttribute('aria-pressed',held);
  $('grainHint').textContent=fluid?'Use Phone tilt to send the whole mix toward the low side.':playing?'Hold or drag to tip the grains. Release to rejoin the loop.':
    held?'Artwork held together. Melt again to release the grains.':
    'Choose Tilt, then drag the display toward the low side.';
 }
 function aim(p){
  const x=p.x-120,y=p.y-120,m=Math.max(85,Math.hypot(x,y));
  direction(x/m,y/m);
 }
 return {show,aim,manual,off,get aiming(){return aiming;},get gravity(){return gravity;},
  get sensor(){return sensing&&received?gravity:null;},
  reset(){off();manual(false);gravity=last={x:0,y:1};direction(0,1);}};
}
