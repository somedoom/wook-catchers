// A single pass of brush and gravity input in the Showcase iframe.
// No synthetic DOM events. The desk never starts a gesture on its own.
const TAU=Math.PI*2;
const {sin,cos}=Math;
function hand(material,mode,t){
 const p=(x,y,pressure=.56)=>({x,y,pressure});
 const turn=(a,r,w=0)=>p(120+r*cos(a),120+(r-w)*sin(a));
 if(mode===15||mode===16||mode===5){
  if(t>=1.05&&t<1.17)return p(128,106);
  if(t>=3.5&&t<6.2)return turn(2*t,54,25);
  if(t>=9.3&&t<11.4)return p(162,105);
  if(t>=12.6&&t<12.74)return p(96,124);
  return;
 }
 // Loose foil settles. Lift the next spray through the open side of the dish
 // and give the curl time to unfurl between passes.
 if(material===4&&mode===20){
  const wave=Math.floor((t-1.23)/2.53);
  if(wave<0||wave>5)return;
  const f=(t-1.23-2.53*wave)/.82;
  if(f>1)return;
  const a=3.53+1.55*f+(wave===5?-.42:(wave%2)*.78);
  return p(120+85*cos(a),128+63*sin(a),.37+.28*sin(Math.PI*f));
 }
 // A ribbon of new films rises through the gaps left by the last pop.
 if(material===2){
  if(t<1.2)return;
  const wave=Math.floor((t-1.2)/1.68),f=(t-1.2)/1.68-wave;
  if(f>.68)return;
  const a=f*Math.PI/.68;
  return p(120+(wave%2?-1:1)*72*cos(a),150+20*sin(2*a+.82*wave),.56+.09*sin(a));
 }
 // Leave quiet intervals so both the stroke and the material's recovery
 // can be seen. The second and third strokes start at different angles.
 const j=Math.floor((t-1.2)/4.6);
 if(j<0||j>2)return;
 const f=(t-1.2-4.6*j)/2.25;
 if(f<0||f>1)return;
 const ease=f*f*(3-2*f),a=TAU*(ease+.34*j);
 switch(mode){
  case 0: return turn(a*.52+1,105);
  case 3: return turn(a*(j===1?-1:1),62-34*sin(f*Math.PI));
  case 4: return turn(.25+.28*sin(a),98+9*cos(2*a));
  case 6: return p(80+j*39+15*sin(a),185-119*ease);
  case 7: return p(45+138*ease,118+43*sin(a));
  case 13:return p(60+120*ease,110+41*cos(a));
  case 14:return turn(a,43+29*ease);
 }
 switch(material){
  case 4:return turn(a,49+31*sin(2*a),5);
  case 5:return p(120+66*cos(a),120+49*sin(2*a),.51);
  case 6:return p(59+123*ease,112+54*sin(a));
  case 10:return p(45+150*ease,121-52*sin(a+.45));
  case 13:return f<.52?p(112+42*cos(j*1.8),117+50*sin(j*1.8)):turn(a,76);
  case 17:return turn(a,63+18*sin(4*a),20);
  case 18:return f<.32?p(60+59*j,131-48*sin(a),.63):null;
  case 19:return f<.42?turn(a,74,25):null;
  case 20:return f<.28?turn(a*.7,52):null;
 }
}

export function demonstration(material,mode,actions){
 let elapsed=0,down=false,from=0,held=false;
 const release=()=>{
  if(!down)return;
  down=false;
  actions.end(elapsed-from<.29);
 };
 function step(dt){
  elapsed+=dt;
  if(elapsed>15)return cancel();
  if(mode===9){
   if(elapsed>1.6){
    const a=(elapsed-1.6)*1.33;
    actions.tilt({x:120+90*sin(a),y:120+90*cos(a)});
   }
   const gather=elapsed>6.8&&elapsed<10.8;
   if(gather!==held)actions.gather(held=gather);
   return;
  }
  const sample=hand(material,mode,elapsed);
  if(!sample)return release();
  if(!down){down=true;from=elapsed;}
  actions.draw(sample);
 }
 function cancel(){
  if(elapsed===Infinity)return;
  release();
  if(mode===9){
   if(held)actions.gather(false);
   actions.tilt({x:120,y:210});
  }
  elapsed=Infinity;
 }
 return {step,cancel};
}
