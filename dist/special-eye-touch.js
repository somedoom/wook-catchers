// Transforms sample the playing frame, including its material and recorded motion.
export function createSpecialEyeTouch(output,sample){
 const size=output.canvas.width,result=output.createImageData(size,size);
 let point,origin,dragging=false,down=0,tapped=-Infinity,hold=0,dragX=0,dragY=0;
 function reset(){point=origin=null;dragging=false;tapped=-Infinity;hold=dragX=dragY=0;}
 function start(p,now){origin=point=p;down=now;dragging=false;}
 function move(p){
  if(!point)return;
  point=p;
  if(Math.hypot(p.x-origin.x,p.y-origin.y)>5)dragging=true;
 }
 function end(now,cancelled){
  if(point&&!cancelled&&!dragging&&now-down<280)tapped=now;
  point=null;
 }
 function draw(src,now,dt,mode){
  const follow=1-Math.exp(-dt/(point?65:185));
  hold+=((point&&!dragging?Math.max(0,Math.min(1,(now-down-240)/460)):0)-hold)*follow;
  dragX+=((dragging&&point?(point.x-origin.x)/80:0)-dragX)*follow;
  dragY+=((dragging&&point?(point.y-origin.y)/80:0)-dragY)*follow;
  const age=Math.max(0,(now-tapped)/1000);
  const tap=age<.65?Math.sin(Math.min(1,age/.085)*Math.PI/2)*(1-age/.65)**2:0;
  if(Math.abs(dragX)+Math.abs(dragY)+hold+tap<.003){output.drawImage(src.canvas,0,0);return;}
  const data=src.getImageData(0,0,size,size).data,dest=result.data;
  const aim=point||origin;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const u=x-120,v=y-120,r=Math.sqrt(u*u+v*v);
   let sx=x,sy=y,shine=0;
   if(mode==='compound'){
    const row=Math.round(y/39.836),shift=Math.abs(row%2)*23;
    const lx=x-(Math.round((x-shift)/46)*46+shift),ly=y-row*39.836;
    const lens=Math.max(0,1-(lx*lx+ly*ly)/440);
    const d=Math.hypot(x-aim.x,y-aim.y);
    const wave=tap*Math.exp(-((d-age*215)**2)/280);
    sx-=lens*(dragX*7+(hold*.56+wave*.72)*lx);sy-=lens*(dragY*7+(hold*.56+wave*.72)*ly);
    shine=85*wave*lens;
   }else if(mode==='oracle'){
    const ring=Math.min(1,Math.max(0,(r-34)/19));
    const direction=Math.cos(r*.17);
    const spin=(.3+.7*ring)*(tap*.45+hold*Math.sin(now*.0018)*.50+dragX*1.3+dragY*.45)*direction;
    sx=120+u*Math.cos(spin)-v*Math.sin(spin);sy=120+u*Math.sin(spin)+v*Math.cos(spin);
    shine=38*tap*Math.exp(-((r-age*165)**2)/110);
   }else{
    // Stardust orbits the contact, then streams along the drag direction.
    const dx=x-aim.x,dy=y-aim.y,d=Math.hypot(dx,dy);
    const near=Math.exp(-(d*d)/4400);
    const spin=hold*near*(.8+.3*Math.sin(now*.003));
    sx=aim.x+dx*Math.cos(spin)-dy*Math.sin(spin)-dragX*near*23;
    sy=aim.y+dx*Math.sin(spin)+dy*Math.cos(spin)-dragY*near*23;
    const burst=tap*Math.exp(-((d-age*155)**2)/390);
    sx-=dx*burst*.58;sy-=dy*burst*.58;
    shine=95*burst;
   }
   const i=(y*size+x)*4;
   sample(data,dest,i,sx,sy,1);
   if(shine){
    const grain=mode==='stardust'?Math.min(1,dest[i+2]/140):1;
    for(let c=0;c<3;c++)dest[i+c]*=1+shine*grain/200;
   }
  }
  output.putImageData(result,0,0);
 }
 return {reset,start,move,end,draw};
}
