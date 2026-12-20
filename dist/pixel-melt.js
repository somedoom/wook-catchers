// Each occupied tile keeps its original texture until its own melt front arrives.
const size=240, tile=4, columns=size/tile;
export const meltDuration=2850;
export const meltTick=now=>Math.round(now*100);

// Combine adjacent updates with the same birth into rectangles. Only the
// final update to a tile in this draw matters because they share one source.
function recordSamples(updates,onSample){
 const rectangles=new Map();
 const emit=({left,top,right,bottom,born})=>onSample(left,top,right,bottom,born/100);
 for(let row=0;row<columns;row++)for(let col=0;col<columns;){
  const left=col++,born=updates.get(row*columns+left);
  if(born===undefined)continue;
  while(col<columns&&updates.get(row*columns+col)===born)col++;
  const key=left*(columns+1)+col,prior=rectangles.get(key);
  if(prior?.bottom===row&&prior.born===born)prior.bottom++;
  else{
   if(prior)emit(prior);
   rectangles.set(key,{left,top:row,right:col,bottom:row+1,born});
  }
 }
 for(const rectangle of rectangles.values())emit(rectangle);
}

export function makePixelMelt(){
 const texture=document.createElement('canvas');
 texture.width=texture.height=size;
 const paint=texture.getContext('2d',{willReadFrequently:true});
 const cells=new Map();
 const pending=[];
 function reset(){
  cells.clear();
  pending.length=0;
  paint.clearRect(0,0,size,size);
 }
 function deposit(x,y,radius,now){
  pending.push({x,y,radius,born:meltTick(now)});
 }
 function sample(layer,onSample){
  const pixels=layer.getContext('2d').getImageData(0,0,size,size).data;
  const updates=onSample?new Map():null;
  for(const {x,y,radius,born} of pending){
   const left=Math.max(0,Math.floor((x-radius)/tile));
   const top=Math.max(0,Math.floor((y-radius)/tile));
   const right=Math.min(columns,Math.ceil((x+radius)/tile));
   const bottom=Math.min(columns,Math.ceil((y+radius)/tile));
   for(let col=left;col<right;col++)for(let row=top;row<bottom;row++){
    const key=row*columns+col, px=col*tile, py=row*tile;
    if(cells.get(key)?.born===born)continue;
    let mass=0,red=0,green=0,blue=0;
    for(let v=py;v<py+tile;v++)for(let u=px;u<px+tile;u++){
     const j=(v*size+u)*4, alpha=pixels[j+3];
     mass+=alpha;
     red+=pixels[j]*alpha;green+=pixels[j+1]*alpha;blue+=pixels[j+2]*alpha;
    }
    if(!mass)continue;
    paint.clearRect(px,py,tile,tile);
    paint.drawImage(layer,px,py,tile,tile,px,py,tile,tile);
    const color='rgb('+Math.round(red/mass)+' '+Math.round(green/mass)+' '+Math.round(blue/mass)+')';
    const rate=.5+.5*Math.sin(col*27.21+Math.sin(col*4.25));
    const delay=310+rate*410+(size-py)*.85;
    cells.set(key,{px,py,born,delay,color,opacity:Math.sqrt(mass/(tile*tile*255))});
    updates?.set(key,born);
   }
  }
  pending.length=0;
  if(updates?.size)recordSamples(updates,onSample);
 }
 function draw(ctx,layer,now,onSample){
  if(pending.length)sample(layer,onSample);
  const tick=meltTick(now);
  ctx.save();
  for(let col=0;col<columns;col++){
   const x=col*tile,dx=x+tile/2-size/2;
   let floor=size/2+Math.sqrt((size/2)**2-dx*dx)-tile;
   for(let row=columns-1;row>=0;row--){
    const cell=cells.get(row*columns+col);
    if(!cell)continue;
    const age=(tick-cell.born)/100-cell.delay;
    const progress=Math.max(0,Math.min(1,age/220));
    if(progress<1){
     ctx.globalAlpha=1-progress;
     ctx.drawImage(texture,x,cell.py,tile,tile,x,cell.py,tile,tile);
    }
    const landing=Math.max(cell.py,Math.floor(floor/tile)*tile);
    floor-=tile*cell.opacity*.53;
    if(!progress)continue;
    const fall=Math.max(0,age-175)/1000;
    const y=Math.min(landing,cell.py+tile*Math.floor(34*fall*fall));
    ctx.fillStyle=cell.color;
    const trail=Math.min(y-cell.py,24,Math.max(0,landing-y));
    for(let d=tile;d<=trail;d+=tile){
     ctx.globalAlpha=cell.opacity*.46*(1-d/(trail+tile));
     ctx.fillRect(x,y-d,tile,tile);
    }
    ctx.globalAlpha=cell.opacity*progress;
    ctx.fillRect(x,y,tile,tile);
   }
  }
  ctx.restore();
 }
 return {reset,deposit,draw};
}
