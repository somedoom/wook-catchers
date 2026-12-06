import {tintNow} from './material-colour.js';
import {makeMaterialPhysics} from './material-physics.js';

// The first deposit supplies the whole iris. Subsequent deposits replace local
// groups. Each site emits the same physical material used on the main display.
export function makeIrisParticles(){
  const sites=Array.from({length:51},(_,i)=>{
    const a=i*2.3999632297, r=110*Math.sqrt((i+.5)/51);
    return {x:120+r*Math.cos(a),y:120+r*Math.sin(a),index:i,deposit:null,last:-1};
  });
  let sim=null,clock=0,cursor=0;
  function spawn(site){
    const {mat,seed,scale,tint}=site.deposit;
    site.last=clock;
    sim.replaceSite(site);
    sim.release();
    sim.emit(mat,site.x,site.y,.72,(seed+site.index*2654435761)>>>0,
      {site,held:false,dx:0,dy:0,speed:0,scale:scale*(mat===5?.45:mat===1?1.85:mat===4||mat===9?1.65:1.12),tint});
  }
  function add(mat,x,y,seed,motion,active){
    const deposit={mat,seed,scale:motion.scale,tint:motion.tint};
    if(!sites[0].deposit){for(const site of sites)site.deposit=deposit;return;}
    const range=20+11*motion.scale;
    let nearest=null,best=Infinity,found=false;
    function refresh(site){
      // A long stroke crosses the same site many times. Let its existing
      // particles keep their momentum until the brush leaves or changes.
      if(active&&sim&&site.deposit.mat===mat&&clock-site.last<.32)return;
      site.deposit=deposit;
      if(active&&sim)spawn(site);
    }
    for(const site of sites){
      const d=(site.x-x)**2+(site.y-y)**2;
      if(d<best){nearest=site;best=d;}
      if(d<range*range){refresh(site);found=true;}
    }
    if(!found)refresh(nearest);
    if(!active)sim=null;
  }
  function live(){
    if(!sim&&sites[0].deposit){
      sim=makeMaterialPhysics({iris:true});
      for(const site of sites)spawn(site);
    }
    return sim;
  }
  function advance(dt,flow){
    if(!live())return;
    sim.advance(dt,flow);clock+=dt;
    if(clock>.12){
      clock-=.12;cursor=(cursor+19)%sites.length;
      const site=sites[cursor];
      // A new film or wisp replaces evaporated material in the same sector.
      if(clock-site.last>1&&[1,2,5,17].includes(site.deposit.mat))spawn(site);
    }
  }
  function snapshot(eye){
    if(!sim)return null;
    const shapes=[];
    for(const group of [sim.bubbles,sim.bodies]){
      for(const body of group){
        if(body.mat!==2&&body.mat!==4)continue;
        const x=body.x-120,y=body.y-120,d=Math.max(1,Math.hypot(x,y));
        const scale=(eye.r-eye.hole)/120, radius=eye.hole+d*scale;
        const px=eye.x+x*radius/d,py=eye.y+y*radius/d;
        const extent=body.r*scale;
        if(Math.abs(py-120)>eye.height+extent)continue;
        shapes.push(px,py,extent+1.4,Math.min(13,body.r*radius/d+1.4),body.mat);
      }
    }
    return shapes.length?{eye,shapes:new Float32Array(shapes)}:null;
  }
  function palette(materials){
    return sites.filter(site=>site.deposit).map(({deposit})=>{
      const tint=tintNow(deposit.tint);
      return tint?'#'+(tint&0xffffff).toString(16).padStart(6,'0'):materials[deposit.mat][3];
    });
  }
  return {add,live,advance,snapshot,palette,clear(){sim=null;clock=cursor=0;for(const s of sites)s.deposit=null;}};
}
