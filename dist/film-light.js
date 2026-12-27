import {tintNow} from './material-colour.js';
import {touchLight,unit} from './illumination.js';

const {sin,cos,sqrt,abs,min,max,floor}=Math;
const wave=Float32Array.from({length:2048},(_,i)=>sin(i*Math.PI/1024));
const wobble=t=>wave[Math.round(t*325.9493235)&2047];
// Optical path (nm) through both interfaces and back. Integrate the same
// three wavelengths as the classic film once for all bubbles.
const spectrum=[630,532,465].map(lambda=>Float32Array.from({length:1800},
  (_,nm)=>.5-.5*cos(Math.PI*2*nm/lambda)));
const [red,green,blue]=spectrum;

export function drawThinFilm(b,hand,out,under,properties,films,id){
  const tint=tintNow(b.tint);
  const stretch=b.squash+.012*sin(b.phase+b.age*2.7);
  const rx=b.r*(1-stretch),ry=b.r/(1-stretch);
  const c=cos(b.axis),s=sin(b.axis),reach=max(rx,ry)+1;
  const phase=b.phase+b.age*(.42+b.rate*.24);
  const drain=365-min(99,b.age*4.7);
  const l=max(0,floor(b.x-reach)),r=min(239,floor(b.x+reach));
  const top=max(0,floor(b.y-reach)),bottom=min(239,floor(b.y+reach));
  const charge=touchLight(hand,b.x,b.y);
  const lobex=.16*charge*max(-1,min(1,(hand.x-b.x)/36))+.082*sin(phase);
  const lobey=.13*charge*max(-1,min(1,(hand.y-b.y)/36));
  for(let y=top;y<=bottom;y++){
    const oy=y+.5-b.y;
    for(let x=l;x<=r;x++){
      const ox=x+.5-b.x;
      const u=(ox*c+oy*s)/rx,v=(oy*c-ox*s)/ry;
      const radius=u*u+v*v;
      if(radius>1.42)continue;
      const rad=sqrt(radius),edge=unit((1-rad)*b.r+.5);
      if(!edge)continue;
      const nx=u*c-v*s,ny=u*s+v*c,nz=sqrt(max(0,1-radius));
      const slope=1-nz;
      const glaze=slope*sqrt(slope);
      const swirl=wobble(3*nx-2*ny+phase*.6+.34*wobble(8*ny-3*nx+phase));
      const thickness=drain+131*ny+75*swirl+29*wobble(6*ny+phase+1.57)+charge*34;
      const path=2.66*max(45,min(650,thickness))*sqrt(1-min(1,radius)*.5653231)|0;
      const film=.23+.74*glaze+.22*slope+.15*charge;
      const rxh=nx-lobex,ryh=ny-lobey;
      const arc=unit(1-abs(ryh+.61+.43*rxh*rxh-.20*rxh)*8.6);
      const length=unit(1.4-abs(rxh+.23)*2.77);
      const spark=max(0,1-(rxh+.51)**2*48-(ryh+.45)**2*50);
      const dot=max(0,1-(rxh+.07)**2*160-(ryh+.52)**2*136);
      const caustic=unit(1-abs(ryh-.69+.51*rxh*rxh-.27*rxh)*10.2)*unit(.35+rxh*1.3);
      const gloss=arc*length+spark+.68*dot+.53*caustic;
      const rim=unit((rad-.812)*5.7);
      const fringe=max(0,1-abs(rad-.925)*20.8);
      const idx=(y*240+x)*4;
      const ref=4*(min(239,max(0,y-ny*b.r*.34|0))*240+min(239,max(0,x-nx*b.r*.34|0)));
      const back=under[ref+3]/255;
      const alpha=unit(edge*(.22+film*.67+rim*.25+gloss*.92+back*.68));
      const behind=out[idx+3]/255*(1-alpha),total=alpha+behind;
      if(!total)continue;
      const p=alpha/total,q=behind/total;
      const white=13+31*film+gloss*211+47*fringe+9*charge;
      const gain=181*film+92*rim+21*fringe;
      let rr=white+gain*red[path],gg=white+gain*green[path],bb=white+gain*blue[path];
      if(tint){
        const weight=.22+.69*film;
        rr=white+(rr-white)*.23+(tint>>16&255)*weight;
        gg=white+(gg-white)*.23+(tint>>8&255)*weight;
        bb=white+(bb-white)*.23+(tint&255)*weight;
      }
      out[idx]=(rr+under[ref]*back*.74)*p+out[idx]*q;
      out[idx+1]=(gg+under[ref+1]*back*.74)*p+out[idx+1]*q;
      out[idx+2]=(bb+under[ref+2]*back*.74)*p+out[idx+2]*q;
      out[idx+3]=total*255;
      if(properties){
        films[idx>>2]=id;
        if(alpha>behind)properties.ids[idx>>2]=2;
        properties.rgba[idx+3]=out[idx+3];
      }
    }
  }
}
