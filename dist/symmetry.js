// Four folds give the clearest view. Above twelve, keep the full twist.
export const foldDetail=count=>Math.min(1,Math.max(0,(count-4)/8));

// Make a dihedral image from every painted sector. Folding the finished layer
// keeps asymmetric brush marks and local distortions inside the chosen symmetry.
export function drawFolded(ctx, image, count){
 const radius=ctx.canvas.width/2;
 ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
 ctx.save();
 ctx.translate(radius,radius);
 ctx.globalCompositeOperation='lighten';
 for(let i=0;i<count;i++){
  ctx.save();
  ctx.rotate(i*2*Math.PI/count);
  ctx.drawImage(image,-radius,-radius);
  ctx.scale(1,-1);
  ctx.drawImage(image,-radius,-radius);
  ctx.restore();
 }
 ctx.restore();
}

// Map each grid cell into the same source space, reversing alternate cells.
// Live pigment, material response and touchback share the same reflection.
export function mirrorAxis(position, side){
 const cell=position/side;
 return 1-Math.abs(cell%2-1);
}
