// Local velocities in display pixels per second. The solver applies them before
// contact resolution, so a rigid bead collides while dye curls around a current.
const {sin,cos,hypot,atan2,abs,exp,round,min,max}=Math;
export function makeModeFlow(){
  const velocity={x:0,y:0};
  let mode,time,fold,gesture;
  function set(id,t,count,input){
    mode=id;time=t;fold=count;gesture=input;
    return api;
  }
  function sample(x,y){
    const u=x-120,v=y-120,t=time;
    let vx=0,vy=0;
    switch(mode){
      case 0:{ // Alternating rings roll past one another.
        const r=hypot(u,v),w=.92*cos(r*.065-t*.8);
        const swell=.32*sin(atan2(v,u)*fold+t*1.4);
        vx=u*swell-v*w;vy=v*swell+u*w;break;
      }
      case 1:{ // The brush carries wet material along its path.
        const d=((x-gesture.x)**2+(y-gesture.y)**2)/1050;
        const grip=gesture.held?10/(1+d*d):0;
        vx=grip*gesture.dx;vy=grip*gesture.dy;break;
      }
      case 4:{
        const a=atan2(v,u),petal=cos(5*a-t*.29);
        const lift=(48+24*petal-hypot(u,v))*.92+20*sin(t*2);
        const curl=-25*sin(5*a-t*.29);
        vx=lift*cos(a)-curl*sin(a);vy=lift*sin(a)+curl*cos(a);break;
      }
      case 5:{
        // Tap sends a wave out through the grain bed. Pressure draws it back.
        const eye=gesture.eye,r=hypot(u,v);
        const kick=eye.scatter*(gesture.scatter??1);
        const pulse=.25*sin(3*t+r*.05)+kick*5-1.05*eye.pressure;
        const spin=.58*cos(.041*r+t*.65);
        vx=u*pulse-v*spin;vy=v*pulse+u*spin;break;
      }
      case 6:{ // Two convection cells meet in a rising central column.
        // The rising column fans out at the top. Returning cells carry
        // cooler material down both sides and converge near the floor.
        const a=u*.043+.56*sin(t*.67),b=v*.014;
        vx=-55*sin(a)*sin(b);vy=-73*cos(a)*cos(b);
        if(gesture.held){
          const dx=gesture.x-x,dy=gesture.y-y;
          const grip=exp(-(dx*dx+dy*dy)/1350);
          vx+=grip*(dx*1.3+gesture.dx*4);
          vy+=grip*(dy*1.3+gesture.dy*4-45);
        }
        break;
      }
      case 7: // The reflected panes share a rocking gravity vector.
        vx=51*cos(t*1.6);vy=39*sin(t*1.6);break;
      case 8: // Opposing lanes run along the warp and weft.
        vx=56*sin(y*Math.PI/20);vy=56*cos(x*Math.PI/20);break;
      case 9:{
        const column=round(x/10);
        vx=(10*column-x)*8;
        vy=9+88*max(0,sin(column*2.18+t*3))**3;break;
      }
      case 10:
        vx=49*cos(y*.038-t*1.7);vy=-34-23*sin(x*.073+t);break;
      case 11:{
        const r=hypot(u,v),w=95/(35+r);
        vx=v*w-u*.37;vy=-u*w-v*.37;break;
      }
      case 12:
        vx=56*cos(y*.095+t*3.1);vy=42*sin(x*.095-t*3.1);break;
      case 13:{ // Capture particles on a staggered crystal lattice.
        const row=round(y/17),shift=(row%2)*9;
        vx=(round((x-shift)/18)*18+shift-x)*7;vy=(row*17-y)*7;break;
      }
      case 14:{
        const r=hypot(u,v),ray=cos(9*atan2(v,u)+t*.4);
        const jet=(110*max(0,ray)**3+24)*max(0,sin(t*3.2-r*.026))-19;
        vx=jet*u/max(8,r);vy=jet*v/max(8,r);break;
      }
      case 15:{
        // Suspended material rolls across the lens as its axis tilts.
        const tilt=gesture.eye,spin=.36*sin(.73*t)+.014*(tilt.x-120);
        vx=(tilt.x-120)*.7-v*spin;vy=(tilt.y-120)*.85+u*spin;break;
      }
      case 16:{
        // Two bands hug the opening slit and separate as it widens.
        const eye=gesture.eye,edge=32+eye.pressure*28;
        vx=(edge-abs(u))*Math.sign(u)*1.5;
        vy=-.43*v+32*sin(t*2+u*.07)-eye.blink*v*2;break;
      }
      case 17:
        vx=41*sin(v*.065+t);vy=-41*sin(u*.065-t);break;
      case 18:{
        const w=100/(35+hypot(u,v));vx=-v*w;vy=u*w;break;
      }
      case 19:{
        const w=hypot(u,v)>60?.85:-1.1;vx=-v*w;vy=u*w;break;
      }
    }
    velocity.x=vx;velocity.y=vy;return velocity;
  }
  function push(b,dt,response){
    const f=sample(b.x,b.y);
    // Partial coupling preserves gravity, buoyancy, and stored elastic energy.
    const gain=1-exp(-dt*response*(mode===1?1.25:.66));
    if(mode===1&&!gesture.held)return;
    b.vx+=(f.x-b.vx*.62)*gain;
    b.vy+=(f.y-b.vy*.62)*gain;
  }
  const api={set,sample,push,get mode(){return mode;}};
  return api;
}
