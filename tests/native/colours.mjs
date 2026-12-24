// Use the pinned Studio module unchanged, even when Node treats .js as CJS.
import {readFileSync} from 'node:fs';
const moduleText=name=>readFileSync(new URL('../../dist/'+name+'.js',import.meta.url),'utf8');
const uri=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const {partColours,parts,hexFromRGB,colours}=await import(uri(
  moduleText('chumbii-colours').replace('./chumbii-palette.js',uri(moduleText('chumbii-palette')))));
for(let angle=0;angle<360;angle++){
  const tissue=partColours(colours[0],angle);
  console.log(parts.map(p=>hexFromRGB(tissue[p.sample]).slice(1)).join(' '));
}

const {rainbowBurst}=await import(uri(moduleText('chumbii-palette')));
for(let i=0;i<7;i++){
  for(const travel of [.05,.25,.5,.75,.95]){
    const time=(i+travel)*.64;
    const burst=rainbowBurst(time);
    console.log(time,burst.color.toString(16),burst.travel,burst.power);
  }
}
