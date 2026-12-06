// Upstream implementation and BSD notice are bundled in vendor/OneEuroFilter.js.
import {OneEuroFilter} from './vendor/OneEuroFilter.js';

export function makeStrokeFilter(){
  const axes=[new OneEuroFilter(60),new OneEuroFilter(60)];
  let lastTime=-Infinity,tip=null;
  function start(p,time){
    axes.forEach((filter,i)=>{filter.reset();filter.filter(i?p.y:p.x,time/1000);});
    tip={...p};lastTime=time;return tip;
  }
  function sample(p,time,strength=35){
    if(!tip)return start(p,time);
    if(time<=lastTime)return tip;
    const level=(Math.max(35,Math.min(100,Number.isFinite(strength)?strength:35))-35)/65;
    for(const filter of axes){
      filter.setMinCutoff(2.2-1.3*level);
      filter.setBeta(.041-.027*level);
    }
    lastTime=time;
    tip={x:axes[0].filter(p.x,time/1000),y:axes[1].filter(p.y,time/1000)};
    return tip;
  }
  return {start,sample};
}
