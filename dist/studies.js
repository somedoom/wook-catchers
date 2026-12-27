// An opening gesture for each lens. Run the normal brush, never a recording,
// so each surface stays editable, touchable and exportable in the paint desk.
const TAU=Math.PI*2;
const {sin,cos}=Math;
export function compose(material,mode,{stroke,dot}) {
 const petal=(cx,cy,rx,ry,turn,r=0)=>[cx+rx*cos(turn)+r*sin(3*turn),cy+ry*sin(turn)+r*cos(2*turn)];
 const curve=(n,point,p=.67)=>stroke(Array.from({length:n},(_,i)=>point(i/(n-1))),p);
 const swirl=(rings,inside,outside,offset=0,pressure=.64)=>curve(45,t=>{
   const a=t*rings*TAU+offset,r=inside+(outside-inside)*t;
   return petal(120,120,r,r,a);
 },pressure);
 if(mode===5||mode===16){
  dot(120,120,.72);
  return;
 }
 if(mode===15){
  swirl(1.85,12,102,.32,.68);
  return;
 }
 if(mode===4||mode===0||mode===13){
  // Draw across the wedge, leaving a dark centre and air between layers.
  curve(24,t=>[137+81*t,121+17*sin(t*6.2)+t*8],.71);
  curve(16,t=>[155+45*t,145+14*cos(t*4)],.45);
  if(mode===4)dot(151,122,.82);
  return;
 }
 if(mode===14){
  curve(50,t=>petal(120,120,58,56,t*TAU,14),.76);
  return;
 }
 if(mode===3){swirl(1.72,20,94,-1,.84);return;}
 if(mode===7){
  curve(30,t=>petal(120,120,79,55,t*TAU,10));
  dot(112,115,.7);
  return;
 }
 if(mode===9){
  curve(36,t=>[54+132*t,76+23*cos(t*8)],.8);
  curve(24,t=>[65+110*t,111+14*sin(6*t)],.7);
  return;
 }
 switch(material) {
  case 2:
   for(let j=0;j<3;j++)curve(14,t=>[49+138*t,80+j*36+18*sin(t*5+j*2)],.48+j*.16);
   break;
  case 4:
   if(mode===20){
    // Curl the first stroke inwards so its large facets have room to turn.
    curve(42,t=>petal(120,135,97-56*t,79-47*t,2.19+t*6.04,11),.71);
    break;
   }
   curve(48,t=>petal(120,120,72,65,t*TAU,13),.76);
   curve(33,t=>[59+118*t,127+26*cos(6*t+.4)],.63);
   break;
  case 5:
   swirl(1.4,15,89,1.8,.86);
   break;
  case 6:
   for(const [x,y,p] of [[70,96,.93],[139,60,.68],[167,149,.9],[108,132,.45],[95,180,.9]])dot(x,y,p);
   curve(12,t=>[83+72*t,120+27*sin(t*6)],.55);
   break;
  case 10:
   curve(30,t=>[46+143*t,120+49*sin(5.4*t+.24)],.88);
   for(const [x,y] of [[89,75],[143,166],[166,146]])dot(x,y,.48);
   break;
  case 13:
   curve(24,t=>petal(120,120,62,64,t*TAU,11),.73);
   dot(120,125,.98);
   break;
  case 17:
   swirl(1.65,24,87,1,.67);
   break;
  case 18:
   for(const [x,y,p] of [[70,83,.88],[163,103,1],[117,156,.58],[78,140,.42]])dot(x,y,p);
   break;
  case 19:
   curve(25,t=>petal(120,120,77,69,t*TAU+.13),.81);
   dot(123,119,.88);
   break;
  case 20:
   for(let j=0;j<7;j++){const [x,y]=petal(120,120,78,72,TAU*j/7+.15);dot(x,y,.54+.24*sin(j));}
   dot(120,120,1);
   break;
 }
}
