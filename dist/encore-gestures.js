// A short input trace for the live renderer. Coordinates are shared with
// the pendant. Returning null releases at the previous contact position.
export function exampleTouch(scene,t){
 if(scene==='nightshift'){
  if(t>.4&&t<1.66)return [61,151-60*(t-.4)];
  if(t>1.85&&t<2.26)return [209,134];
  if(t>3.85&&t<5.19)return [213,143+37*Math.sin(t*2)];
  if(t>7.2&&t<8.41)return [42,76];
  if(t>9.8&&t<11.25)return [49,114];
  if(t>12.5&&t<13.9)return [138,164];
 }else if(scene==='papersun'){
  if(t>.53&&t<2.5){
   const f=(t-.53)/1.97;
   return [54+127*f,161-96*Math.sin(Math.PI*f)];
  }
  if(t>3.03&&t<3.24||t>10.14&&t<10.34)return [146,76];
  if(t>4.97&&t<8.61){
   const a=(t-4.97)*1.78;
   return [120+81*Math.cos(a),133+49*Math.sin(2*a)];
  }
  if(t>11.9&&t<14.4)return [184-53*(t-11.9),166+20*Math.cos(6*t)];
 }else{
  if(t>.53&&t<2.51)return [120,120];
  if(t>2.51&&t<2.82){
   const f=(t-2.51)/.31;
   return [120+81*f*f,120-55*f*f];
  }
  if(t>3.8&&t<3.98)return [58,152];
  if(t>4.71&&t<6.64){
   const a=(t-4.71)*3.3;
   return [120+90*Math.cos(a),120+44*Math.sin(2*a)];
  }
  if(t>7.36&&t<8.91)return [104,103];
  if(t>9.86&&t<11.95){
   const a=(t-9.86)*3.45;
   return [120+72*Math.sin(a),120+81*Math.cos(a)];
  }
  if(t>12.4&&t<14.54)return [120,120];
 }
 return null;
}
