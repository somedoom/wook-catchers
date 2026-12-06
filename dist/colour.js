export const naturalColour=()=>({hue:0,saturation:100,brightness:100});
export const packColour=c=>[Math.round(((c.hue%360+360)%360)*256/360)%256,c.saturation,c.brightness];
export const neutralColour=c=>!c||(c.hue===0&&c.saturation===100&&c.brightness===100);

// One linear transformation per frame. Zero remains zero for every setting.
export function grade(ctx,c){
 if(neutralColour(c))return;
 const theta=c.hue*Math.PI/180,s=c.saturation/100,light=c.brightness/100;
 const u=Math.cos(theta)*s,v=Math.sin(theta)*s;
 const matrix=[
 .213+.787*u-.213*v,.715-.715*u-.715*v,.072-.072*u+.928*v,
 .213-.213*u+.143*v,.715+.285*u+.14*v,.072-.072*u-.283*v,
 .213-.213*u-.787*v,.715-.715*u+.715*v,.072+.928*u+.072*v
 ].map(n=>n*light);
 const image=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height),p=image.data;
 for(let i=0;i<p.length;i+=4){
  const r=p[i],g=p[i+1],b=p[i+2];
  p[i]=matrix[0]*r+matrix[1]*g+matrix[2]*b;
  p[i+1]=matrix[3]*r+matrix[4]*g+matrix[5]*b;
  p[i+2]=matrix[6]*r+matrix[7]*g+matrix[8]*b;
 }
 ctx.putImageData(image,0,0);
}
