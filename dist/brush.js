// Upstream implementation and BSD notice are bundled in vendor/OneEuroFilter.js.
import {OneEuroFilter} from './vendor/OneEuroFilter.js';

// At 240 px a foil sliver has far less room to shrink than a lava lobe.
// The scale also controls spacing, so a larger school member uses fewer
// bodies along the same drag. All values use the existing 5% size steps.
const pendantSize = {
  2:120, 4:135, 5:115, 6:110, 10:110, 13:100, 17:130, 18:115, 19:120, 20:100
};
export function brushForDisplay(material,mode,folds,grid){
  const base=pendantSize[material]??100;
  const fine=material===4||material===17;
  switch(mode){
    // Wider strokes would close the gaps between repeats.
    case 0: return Math.max(100,base-(folds>=10?15:5));
    case 4: case 13: return fine?base:Math.max(100,base-10);
    // Do not magnify a six-tile grid sixfold. Preserve gaps at the rim.
    case 7: return base+Math.min(40,15*(grid-1))+(material===19&&grid>1?15:0);
    case 9: return fine?base+15:base;
    // These two eyes already fill the iris with 51 seeded deposits.
    case 5: case 16: return fine?110:material===2?105:95;
    // Glass eye separately magnifies fine grains during deposition.
    case 15: return fine?105:Math.min(base,115);
    default: return base;
  }
}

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
