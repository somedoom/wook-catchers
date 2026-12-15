import {makeIrisView,irisGeometry,lidOpening} from './iris.js';
// Illustrative scenes use the same 240 px coordinate system as touch and export.
const {sin,cos,abs,sqrt,min,max,PI,floor,hypot}=Math,TAU=2*PI;
const centers=Array.from({length:800},(_,i)=>{
 const hash=k=>{const n=sin(i*123.47+k*27.1)*43758.5453;return n-floor(n);};
 return [hash(1),hash(2),hash(3),hash(4)];
});
function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,max(.01,r),0,TAU);c.fill();}
function gradient(c,x,y,r,colors){
 const g=c.createRadialGradient(x-r*.13,y-r*.17,0,x,y,r);colors.forEach(([s,k])=>g.addColorStop(s,k));return g;
}
function fill(c,color){c.fillStyle=color;c.fillRect(0,0,240,240);}
function almond(c,width,height){
 c.beginPath();c.moveTo(-width,0);c.bezierCurveTo(-width*.45,-height*1.32,width*.48,-height*1.32,width,0);
 c.bezierCurveTo(width*.48,height*1.32,-width*.45,height*1.32,-width,0);c.closePath();
}
// Use one frozen material sample per shelf icon and the live eye projection.
const eyeIcons=new Map();
function eyeIcon(ctx,mode){
 if(!eyeIcons.has(mode)){
  const layer=document.createElement('canvas'),icon=document.createElement('canvas');
  layer.width=layer.height=icon.width=icon.height=240;
  const c=layer.getContext('2d'),out=icon.getContext('2d');
  const palette=mode===5?['#fb88db','#92ffeb','#9178ff']:
   mode===15?['#55c6ea','#e5fcff','#407bcc']:['#eb7024','#ffde43','#ec4788'];
  for(const [u,v,k,w] of centers.slice(0,mode===5?450:130)){
   const a=u*TAU,r=112*sqrt(v);
   circle(c,120+r*cos(a),120+r*sin(a),mode===5?1+k*4:3+k*11,palette[floor(3*w)]);
  }
  const pose={x:120,y:120,blink:0,pressure:0,scatter:0};
  fill(out,'#090712');
  makeIrisView()(out,layer,mode,irisGeometry(mode,pose,0,false));
  eyeIcons.set(mode,icon);
 }
 ctx.drawImage(eyeIcons.get(mode),0,0);
}
function compoundEye(c,t,g){
 fill(c,'#07141b');const span=46;
 for(let row=-1;row<12;row++)for(let col=-1;col<10;col++){
  const x=(col+abs(row%2)*.5)*span,y=row*span*.866,r=span*.545,angle=Math.atan2(120+((g.eye?.y??120)-120)*3-y,120+((g.eye?.x??120)-120)*3-x),hue=166+36*sin(col*.55+row*.38+t*.32);
  c.beginPath();for(let k=0;k<6;k++){const a=k*TAU/6+PI/6;c.lineTo(x+r*cos(a),y+r*sin(a));}c.closePath();
  c.fillStyle=gradient(c,x,y,r,[[0,'hsl('+hue+' 70% 67%)'],[.75,'hsl('+hue+' 53% 38%)'],[1,'#132e3d']]);c.fill();
  const open=lidOpening(g.eye);
  c.save();c.translate(x,y);c.scale(1,open);
  circle(c,6*cos(angle),6*sin(angle),15.3,gradient(c,6*cos(angle),6*sin(angle),15.3,[[0,'#0e2435'],[.84,'#142935'],[1,'#539299']]));
  circle(c,6*cos(angle),6*sin(angle),5.6,'#06161f');circle(c,-4.3,-5.7,2,'#c4f4d6');c.restore();
  if(open<.99){
   c.beginPath();c.ellipse(x,y,r*.77,r*.7*(1-open),0,0,TAU);
   c.fillStyle='rgba(8,29,36,'+(.88*(1-open))+')';c.fill();
  }
 }
}
function dustEye(c,t,g){
 fill(c,'#0c1020');const cx=g.eye?.x??120,cy=g.eye?.y??120,open=lidOpening(g.eye);
 for(let i=g.eye?520:0;i<770;i++){
  const [u,v,k,l]=centers[i],a=v*TAU+t*.035,r=24+sqrt(u)*49;
  let x,y;
  if(i<520){x=cx+r*cos(a);y=cy+r*sin(a);}
  else{const xx=(u-.5)*240;x=120+xx;y=120+(i%2?1:-1)*(1-(xx/120)**2)*(47+7*v)*open+(k-.5)*6;}
  const dx=x-g.x,dy=y-g.y,d=hypot(dx,dy),push=(g.pulse||0)*42*Math.exp(-d/58);
  x+=dx/max(1,d)*push;y+=dy/max(1,d)*push;
  if(abs(y-120)>max(4,62*open*(1-((x-120)/124)**2))+5)continue;
  circle(c,x,y,.5+1.05*l,i%7?'rgba(202,222,245,'+(.38+k*.61)+')':'#b395ff');
 }
 if(!g.eye&&open>.45)circle(c,cx-7,cy-8,3*open,'#d9dffd');
}
function oracleEye(c,t,g){
 fill(c,'#201527');c.save();c.translate(120,120);
 for(let band=0;band<4;band++){
  c.save();c.rotate(t*.07*(band%2?1:-1));const radius=58+band*15,count=16+band*4;
  for(let i=0;i<count;i++){const a=TAU*i/count;c.save();c.rotate(a);c.strokeStyle=band%2?'#c28867':'#97729b';c.lineWidth=.8;
   c.beginPath();c.moveTo(radius,-3);c.lineTo(radius+8,0);c.lineTo(radius,3);c.closePath();c.stroke();c.restore();}
  c.beginPath();c.arc(0,0,radius+3,0,TAU);c.stroke();c.restore();
 }
 const open=lidOpening(g.eye);
 almond(c,92,56*open);c.fillStyle='#f1c99c';c.fill();c.strokeStyle='#d3946d';c.lineWidth=3;c.stroke();
 c.clip();const x=((g.eye?.x??120)-120)*.70,y=((g.eye?.y??120)-120)*.63;circle(c,x,y,55,'#373052');circle(c,x,y,35,'#806495');circle(c,x,y,15,'#271c35');
 for(let i=0;i<12;i++){const a=i*TAU/12+t*.24;circle(c,x+46*cos(a),y+46*sin(a),1.5,'#f5d5a0');}
 circle(c,x-5,y-6,4,'#ffdfad');c.restore();
}
function lava(c,t){
 fill(c,gradient(c,120,125,175,[[0,'#53134a'],[1,'#160b30']]));
 for(let i=0;i<10;i++){
  const [p,q,k]=centers[i],x=22+p*196+16*sin(t*.24+i),y=290-((t*(7+7*k)+q*340)%340),r=12+k*35;
  c.save();c.translate(x,y);c.scale(.88,1.2);circle(c,0,0,r,gradient(c,0,0,r,[[0,'#ffca64'],[.37,'#ff9044'],[.86,'#fa4a61'],[1,'#ae2755']]));c.restore();
 }
}
function weave(c,t){
 fill(c,'#101421');
 for(let d=0;d<2;d++){
  c.save();if(d){c.translate(240,0);c.rotate(PI/2);}
  for(let j=-1;j<14;j++){
   const y=j*20;c.strokeStyle=d?'#ff827c':'#52d9c5';c.lineWidth=6;
   for(let k=-1;k<14;k++){if(d&&(j+k)%2===0)continue;
    const x=k*20;c.beginPath();c.moveTo(x,y+3*sin(k*.56+t*.5));c.quadraticCurveTo(x+10,y-3,x+20,y+3*sin((k+1)*.56+t*.5));c.stroke();
   }
  }c.restore();
 }
}
function melt(c,t){
 fill(c,'#191334');const colors=['#a56efe','#6536ac','#ffcba1','#ff6c8b','#7358de'];
 for(let x=0;x<30;x++){
  const [p,q]=centers[x],top=floor((sin(x*.30+t*.3)*27+q*51+30)/8)*8,length=floor((p*90+30)/8)*8;
  c.fillStyle=colors[x%5];c.fillRect(x*8,top,8,length);c.fillStyle='#fbd1ee';c.fillRect(x*8,top,8,3);
  c.fillStyle=colors[(x+2)%5];c.fillRect(x*8,(top+length+floor(t*(4+q*7))*8)%242,8,8);
 }
}
const oilPalette=['#392e47','#66516d','#917d99','#8fa4a6','#bdd0bd','#d8bca3','#ce9589','#956776'];
let oilImage;
function oil(c,t){
 if(!oilImage){oilImage=document.createElement('canvas');oilImage.width=oilImage.height=144;}
 const oc=oilImage.getContext('2d'),image=oc.createImageData(144,144),data=image.data;
 const colors=oilPalette.map(hex=>[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16)));
 for(let y=0;y<144;y++)for(let x=0;x<144;x++){
  const u=x/30,v=y/30,w=u+.87*sin(v*1.7+t*.13)+.39*cos(u*1.6-v*.3);
  const stream=v+.95*sin(w*1.75)+.27*cos(w*3.2+v+t*.09);
  const f=(.5+.49*cos(2.1*stream+.61*w))*(colors.length-1),k=floor(f),mix=f-k;
  const groove=1+.055*sin(stream*178+.6*cos(w*12))+.04*cos(stream*54);
  const j=(y*144+x)*4;for(let ch=0;ch<3;ch++)data[j+ch]=(colors[k][ch]*(1-mix)+colors[k+1][ch]*mix)*groove;
  data[j+3]=255;
 }
 oc.putImageData(image,0,0);c.drawImage(oilImage,0,0,240,240);
}
export function drawScene(ctx,mode,time,gesture){
 if(mode===0)return false;
 const g=gesture||{x:120,y:120};ctx.save();ctx.scale(ctx.canvas.width/240,ctx.canvas.height/240);
 switch(mode){
 case 1:oil(ctx,time);break;
 case 2:g.water?g.water.draw(ctx):ripples(ctx,time,g);break;
 case 3:g.water?g.water.draw(ctx):vortex(ctx,time,g);break;
 case 4:petals(ctx,time,g);break;
 case 7:tiles(ctx,time,false);break;
 case 10:aurora(ctx,time,g);break;
 case 11:shellSpiral(ctx,time,g);break;
 case 12:silk(ctx,time);break;
 case 13:crystalCave(ctx,time,g);break;
 case 14:sun(ctx,time,g);break;
 case 5:case 15:case 16:eyeIcon(ctx,mode);break;
 case 18:dustEye(ctx,time,g);break;
 case 6:lava(ctx,time);break;
 case 8:weave(ctx,time);break;
 case 9:melt(ctx,time);break;
 case 17:compoundEye(ctx,time,g);break;
 case 19:oracleEye(ctx,time,g);break;
 }
 ctx.restore();return true;
}

function ripples(c,t,g){
 fill(c,gradient(c,94,84,197,[[0,'#24707a'],[.66,'#183b53'],[1,'#10192e']]));
 for(const wave of g.wakes||[]){
  const age=(g.now-wave.born)/1000;
  if(age<0||age>1.45)continue;
  for(let n=0;n<3;n++){
   const radius=age*96-n*8;
   if(radius<1)continue;
   c.globalAlpha=(1-age/1.45)**1.4/(1+n*.6);
   c.beginPath();c.arc(wave.x,wave.y,radius,0,TAU);c.strokeStyle='#a8f0e1';c.lineWidth=1.2;c.stroke();
  }
 }
 c.globalAlpha=1;
 const centers=[[46,190,.22],[190,36,.16]];
 for(const [x,y,strength] of centers){
  for(let ring=0;ring<9;ring++){
   const r=(ring*30+t*21)%260;if(r<2)continue;
   const alpha=strength*(1-r/280)*.82;
   c.save();c.translate(x,y);c.scale(1,.91);c.beginPath();c.arc(0,0,r,0,TAU);c.strokeStyle='rgba(5,18,37,'+alpha+')';c.lineWidth=3.2;c.stroke();
   c.beginPath();c.arc(0,0,r+2,.35,4.5);c.strokeStyle='rgba(152,244,221,'+alpha+')';c.lineWidth=1.7;c.stroke();c.restore();
  }
 }
}
function vortex(c,t,g){
 const pull=g.engagement||0, x=120+((g.focusX??120)-120)*.48, y=120+((g.focusY??120)-120)*.48;
 fill(c,gradient(c,x,y,165,[[0,'#03040c'],[.48,'#17132c'],[1,'#08131c']]));
 const handed=((g.focusX??120)-120)/120;
 for(let arm=0;arm<7;arm++){
  for(let filament=0;filament<6;filament++){
   c.beginPath();
   for(let step=0;step<86;step++){
    const r=7+step*2;
    const twist=2.4*Math.log1p(r/20)+pull*handed*2.1*Math.exp(-r/78);
    const angle=arm*TAU/7+twist+t*.3+filament*.031+.07*sin(r*.046-t+arm);
    c.lineTo(x+r*cos(angle),y+r*sin(angle));
   }
   c.strokeStyle=['#23516c','#4395aa','#a9e9de','#826cb4','#d2a6d2','#382951'][filament];
   c.lineWidth=filament===2?1.2:2;c.stroke();
  }
 }
}
function petals(c,t,g){
 fill(c,gradient(c,120,120,133,[[0,'#56295e'],[.54,'#201541'],[1,'#060819']]));
 const x=(g.focusX??120)-120,y=(g.focusY??120)-120;
 const reach=hypot(x,y)/120,turn=x*.005;
 c.save();c.translate(120,120);
 for(let band=0;band<4;band++){
  const n=band<2?12:8, radius=(112-band*23)*(.88+.055*sin(t*.9+band)+reach*.18);
  const width=radius*(.18+.05*cos(t*.7+band)+reach*.08);
  const tint=255+band*33+29*sin(t*.3+band)+y*.36;
  const glass=c.createLinearGradient(-width,0,width,0);
  for(const [at,h,l] of [[0,-55,42],[.22,-30,25],[.48,0,69],[.52,25,38],[.87,58,24],[1,82,72]])
   glass.addColorStop(at,'hsla('+(tint+h)+' 84% '+l+'% / .83)');
  for(let i=0;i<n;i++){
   c.save();c.rotate(TAU*i/n+band*.36+turn*(band%2?1:-1)+.12*sin(t*.5+band));
   c.beginPath();c.moveTo(0,-radius);
   c.bezierCurveTo(width*1.65,-radius*.54,width*.75,-radius*.31,0,-radius*.13);
   c.bezierCurveTo(-width*.75,-radius*.31,-width*1.65,-radius*.54,0,-radius);
   c.fillStyle=glass;c.fill();c.strokeStyle='#c6eaffbf';c.lineWidth=.78;c.stroke();
   c.beginPath();c.moveTo(0,-radius);c.lineTo(width*.63,-radius*.58);c.lineTo(0,-radius*.23);
   c.lineTo(-width*.63,-radius*.58);c.closePath();c.strokeStyle='#fff5df83';c.stroke();c.restore();
  }
 }
 circle(c,0,0,9,gradient(c,0,0,9,[[0,'#fffdee'],[.4,'#ffdb92'],[1,'#d763a1']]));
 c.restore();
}
function crystalCave(c,t,g){
 fill(c,'#06091b');c.save();c.translate(120,120);
 const count=g.folds||10,light=(g.focusX??120)*.025+t*.32;
 const depth=((g.focusY??120)-120)*.15;
 for(let layer=0;layer<3;layer++){
  for(let i=0;i<count;i++){
   const a=TAU*i/count+layer*.31+.035*sin(t*.47+layer);
   const length=28+layer*29+depth+8*sin(i*2.4+layer+t*.35);
   const width=225/count, base=152-layer*8;
   const brightness=cos(a-light);
   c.save();c.rotate(a);
   const corners=[[-width,-base],[-width*.66,-length-21],[0,-length],[width*.7,-length-20],[width,-base]];
   for(let face=0;face<4;face++){
    const l=23+layer*6+19*cos(a-light+face*1.4)+12*brightness;
    c.beginPath();c.moveTo(0,-base-4);c.lineTo(...corners[face]);c.lineTo(...corners[face+1]);c.closePath();
    c.fillStyle='hsl('+(184+layer*30+face*10+12*sin(a))+' 76% '+max(8,l)+'%)';c.fill();
    c.strokeStyle='rgba(186,237,255,'+(.2+.19*brightness)+')';c.lineWidth=.75;c.stroke();
   }
   if(brightness>.72)circle(c,0,-length,1.6,'#ebffff');
   c.restore();
  }
 }
 c.restore();
}
function tiles(c,t,crystal){
 fill(c,'#1d1931');const span=crystal?31:49,colors=['#356c83','#66b9b6','#d6aa96','#af76a7','#715791','#393c6b'];
 for(let j=-1;j<10;j++)for(let i=-1;i<10;i++){
  const x=i*span+(crystal?(abs(j)%2)*span/2:0),y=j*span;
  const n=(i+2)*13+(j+2)*31,h=colors[abs(n)%6],h2=colors[(abs(n)+2)%6];
  c.save();c.translate(x+span/2,y+span/2);if((i+j)%2)c.scale(-1,1);
  if(crystal){
   const off=5*sin(n*.6+t*.33);c.beginPath();c.moveTo(-span/2,-span/2);c.lineTo(span/2,-span/2);c.lineTo(off,span/2);c.closePath();c.fillStyle=h;c.fill();
   c.beginPath();c.moveTo(span/2,-span/2);c.lineTo(span*1.5+off,span/2);c.lineTo(off,span/2);c.closePath();c.fillStyle=h2;c.fill();c.strokeStyle='#acbbbb';c.lineWidth=.5;c.stroke();
  }else{
   c.fillStyle=h;c.fillRect(-span/2,-span/2,span,span);
   for(let b=0;b<3;b++){c.beginPath();c.arc(-span*.45,span*.45,8+b*11+3*sin(t*.5),-PI/2,0);c.strokeStyle=b%2?h2:'#29293c';c.lineWidth=5;c.stroke();}
  }c.restore();
 }
}
function aurora(c,t,g){
 fill(c,gradient(c,98,171,190,[[0,'#162f54'],[.66,'#07152c'],[1,'#030612']]));
 for(let i=0;i<145;i++){
  const [x,y,k]=centers[i];circle(c,x*240,y*240,.23+k*.62,'#b1cee5');
 }
 c.save();c.globalCompositeOperation='lighter';
 const fx=g.focusX??120,fy=g.focusY??120;
 for(let layer=0;layer<3;layer++){
  const hue=[159,201,269][layer];
  const curtain=c.createLinearGradient(0,-1,0,0);
  for(const [at,alpha] of [[0,0],[.52,.18],[.91,.48],[.982,.86],[1,0]])
   curtain.addColorStop(at,'hsla('+(hue+sin(t*.35)*12)+' 87% 57% / '+alpha+')');
  for(let x=-30;x<270;x++){
   const phase=x*.031+t*.42+layer*1.5,near=Math.exp(-((x-fx)**2)/2450);
   const y=115+layer*27+25*sin(phase)+13*cos(x*.065-t*.65+layer)+near*(fy-120)*.69;
   const h=52+30*cos(phase*.8)**2+18*sin(x*.19+t+layer)**2+near*24;
   const tilt=13*cos(phase)+(fx-120)*near*.26;
   c.save();c.transform(1,0,tilt,h,x,y);c.globalAlpha=.58+.31*sin(x*2.36+layer+t*.6)**2;
   c.fillStyle=curtain;c.fillRect(0,-1,1.22,1);c.restore();
  }
 }
 c.restore();
}
function shellSpiral(c,t,g){
 fill(c,'#051324');c.save();c.translate(120,120);
 const pitch=.174+((g.focusX??120)-120)*.00035;
 const lift=((g.focusY??120)-120)/120;
 c.rotate(t*.17+lift*.65);
 const radius=a=>155*Math.exp(pitch*(a-TAU*3.5));
 const point=(a,r)=>[cos(a)*r,sin(a)*r];
 for(let i=0;i<105;i++){
  const a=i*TAU/30,b=a+TAU/30,r=radius(a),end=radius(b),inner=radius(a-TAU),next=radius(b-TAU);
  const hue=174+33*sin(a*.6+t*.33)+lift*42;
  const shell=c.createRadialGradient(0,0,inner*.85,0,0,end);
  for(const [at,shade] of [[0,12],[.18,24],[.67,49],[.86,65],[1,24]])
   shell.addColorStop(at,'hsl('+hue+' 55% '+shade+'%)');
  c.beginPath();c.moveTo(...point(a,inner));
  c.quadraticCurveTo(...point(a+.24+lift*.08,r*.73),...point(a,r));
  for(let j=1;j<=5;j++){
   const theta=a+(b-a)*j/5;c.lineTo(...point(theta,radius(theta)));
  }
  c.quadraticCurveTo(...point(b+.24+lift*.08,end*.73),...point(b,next));
  c.closePath();c.fillStyle=shell;c.fill();c.lineWidth=.7;c.strokeStyle='#e3cb9ba3';c.stroke();
 }
 c.restore();
}
function silk(c,t){
 fill(c,'#171326');
 for(let set=0;set<2;set++)for(let j=-20;j<85;j++){
  c.beginPath();for(let x=-4;x<=244;x+=4){const y=j*4+21*sin(x*.019+j*.055+t*.28)+set*(15*cos(x*.025+t*.32)-x*.28);c.lineTo(x,y);}
  c.strokeStyle=set?'#c4a7d6':'#64b7bc';c.lineWidth=.85;c.stroke();
 }
}
function sun(c,t,g){
 fill(c,'#190e23');const x=110+(g.x-120)*.16,y=122+(g.y-120)*.16;
 for(let j=0;j<114;j++){
  const [u,v,k]=centers[j],a=TAU*u+t*.06,base=53+4*sin(a*7+t*.54),len=14+38*v+11*sin(t*.8+j);
  c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.moveTo(base,0);c.bezierCurveTo(base+len,-12-k*13,base+len*.86,4,base+2,13);
  c.strokeStyle=j%3?'#e16a54':'#ffbd75';c.lineWidth=.65+v;c.stroke();c.restore();
 }
 circle(c,x,y,56,gradient(c,x,y,56,[[0,'#762842'],[.60,'#a53842'],[.92,'#ef794c'],[1,'#ffcd83']]));
 for(let j=0;j<100;j++){const [u,v,k]=centers[j],a=TAU*u+t*.04,r=sqrt(v)*50;circle(c,x+r*cos(a),y+r*sin(a),.5+k,'#d45c4c');}
}
