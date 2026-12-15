import {drawScene} from './scenes.js';
// The shelf is curated. The full array order defines the binary material IDs.
export const shelfIds=[2,19,20,4,5,6,10,13,17,18];
// Original tool sprite locations are independent of shelf order.
export const spriteIndex = {2:2,4:4,5:5,6:6,10:8,13:9,17:10,18:11};
export const materials = [
  ['Slime bucket','slime','#e9f2d9','#91e52c'],['Honey spoon','honey','#fbedd8','#ffb025'],['Soap bubbles','bubbles','#e6eef9','#9ee8ff'],
  ['Liquid chrome','chrome','#e9eaee','#b9bfd5'],['Glitter','glitter','#f6e5f2','#ff85df'],['Ink drop','ink','#eee6fa','#9c56f5'],
  ['Lava','lava','#ffe7dc','#ff5b33'],['Ice shards','ice','#e2f1fc','#8ee5fc'],['Ferrofluid','ferrofluid','#c6caff','#778fff'],
  ['Stardust','sand','#fff2cd','#ffd779'],['Moss gel','moss','#dbf2e7','#41cca0'],['Candle wax','wax','#ffe2e2','#f26968'],
  ['Pearls','pearls','#ece8fb','#cec1fa'],['Plasma','plasma','#deecff','#24c4ff'],['Pollen','pollen','#fff1d6','#ffc569'],
  ['Velvet','velvet','#e2e4fc','#7e7af4'],['Confetti','confetti','#ffe5f1','#ff68b3'],['Sea foam','foam','#e3f5ef','#98ebe4'],
  ['Moon jellies','moon-jellies','#dcecff','#78e8ff'],
  ['Koi','koi','#ffebe0','#ff5a32'],['Anemones','anemones','#e8dffa','#c56aff']
];
export const materialNotes=[
 'Pull a strand of slime. Let it sag and gather.','Hold to pour honey. Drag to stretch the thread.',
 'Tap a bubble to pop it. Drag to blow a trail or stir the cluster.','Pour a mirror pool. Flick to split it, or bring another colour close to reflect it.',
 'Scatter foil and catch its flashes as it tumbles.','Drop ink into water. Drag across the sinking plume to curl its wisps.',
 'Pour a molten trail. Drag through the cooling crust to open glowing seams.','Flick shards against the rim to spin and ricochet.',
 'Drag a magnetic field through the fluid. Chrome and plasma draw out long spikes.','Scatter a constellation and sweep its grains into orbit.',
 'Plant a cushion of moss. Press again to flatten its shoots, then let go.','Let warm wax run and set. Rub it to soften it again.',
 'Roll pearls down the glass and knock them together.','Tap for a plasma bloom. Hold to charge it or drag to connect new arcs.',
 'Blow a cloud of pollen and disturb its drifting grains.','Brush across the pile to turn the nap and catch the light.',
 'Toss scraps and watch them flutter edge-on.','Build a raft of foam. Pull it apart as its films drain.',
 'Tap to release a jelly. Drag to guide the current. Tap tempo to pulse their glow to music.',
 'Drag to release a school. Natural varies each koi. A palette colours its markings.',
 'Plant eight different forms. Tap an anemone again to make it curl inward.'
];
export const brushSpacing=[5.5,4.8,14,8,10,8,9,13,6,10,14,7,15,37,9,5.5,11,10,56,42,32];
const {sin,cos,abs,hypot,floor,atan2,PI,min,max}=Math, TAU=PI*2;
const stops=['110e36','482588','e83e92','ff7641','ffe291','78f6d1','159cb9','293d91','160e34'];
const palette=Array.from({length:256},(_,i)=>{
 const s=i/255*(stops.length-1),k=floor(s),t=s-k;
 return [0,2,4].map(j=>Math.round(parseInt(stops[k].slice(j,j+2),16)*(1-t)+parseInt(stops[min(k+1,stops.length-1)].slice(j,j+2),16)*t));
});
function kaleidoscope(r,a,t,fold){
 const theta=fold*a+.66*sin(r*6-t*.44)+t*.15,k=cos(theta),w=Math.acos(k)/fold;
 const u=r*cos(w),v=r*sin(w);
 return sin(16*r-2.2*k+1.45*sin(8*r+2.8*k-t*.5)+.76*cos(22*u-29*v+t*.41)+t*.43);
}
export function makeRenderer(canvas){
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),size=canvas.width,h=canvas.height,bits=ctx.createImageData(size,h),pixels=bits.data;
 const coord=[];
 for(let i=0;i<size*h;i++){let x=(i%size+.5-size/2)/(h/2),y=(floor(i/size)+.5-h/2)/(h/2);coord.push([x,y,hypot(x,y),atan2(y,x)]);}
 return function render(mode,t,phase=0,fold=10,disc=true,gesture){
  if(drawScene(ctx,mode,t+phase,gesture))return;
  t+=phase;
  for(let i=0;i<coord.length;i++){
   const [x,y,r,a]=coord[i],j=i*4;
   if(disc&&r>1){pixels[j]=pixels[j+1]=pixels[j+2]=0;pixels[j+3]=255;continue;}
   let f=kaleidoscope(r,a,t,fold),w=(f+1)*.5;
   let color=palette[min(255,max(0,floor(w*255)))];
   // Fine contour bands outline the folded glass and catch light at the crests.
   const edge=abs(sin(w*PI*4+.5)),light=(1-min(1,edge*13))*.29;
   const shadow=.71+.29*min(1,edge*6),fade=disc?1-.13*r*r:1;
   for(let c=0;c<3;c++)pixels[j+c]=min(255,color[c]*shadow*fade+light*[255,222,173][c]);
   pixels[j+3]=255;
  }
  ctx.putImageData(bits,0,0);
  ctx.save();ctx.translate(size/2,h/2);ctx.scale(h/240,h/240);
  // Mirrored cabochons sit at two focal depths inside the rotating optical field.
  for(let ring=0;ring<2;ring++){
   const reach=(ring?89:51)+3*sin(t*.5+ring),len=ring?16:12;
   for(let j=0;j<fold;j++){
    ctx.save();ctx.rotate(j*TAU/fold+ring*PI/fold-.075*sin(reach*.05-t*.42));ctx.translate(0,-reach);
    const grad=ctx.createLinearGradient(-7,-len,8,len);
    const colors=ring?['#17324b','#427b88','#9adbd2','#32566a']:['#48294f','#9e4c7b','#f6a982','#6b3d77'];
    colors.forEach((c,i)=>grad.addColorStop(i/3,c));
    ctx.globalAlpha=.85;ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(0,-len);
    ctx.bezierCurveTo(11,-3,8,7,0,len);ctx.bezierCurveTo(-9,7,-10,-3,0,-len);ctx.fill();
    ctx.strokeStyle='#f5cb9d';ctx.lineWidth=.8;ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,-len+2);ctx.quadraticCurveTo(-5,-2,0,len-2);ctx.strokeStyle='#ffe5c0a8';ctx.stroke();
    ctx.restore();
   }
  }
  ctx.restore();
 }
}
