// A display-space lens for the three shelf eyes. Compute only the span
// exposed by the lids. The same inverse pupil map is used for picking.
import {unit,nearestIndex as round} from './illumination.js';
import {fastLens} from './light-raster.js';

const {min,max,abs,cos,sin,sqrt,ceil,floor,atan2,PI}=Math;
const turn=2*PI,S=240,C=120,N=4096;
const wrap=i=>i&(N-1);
const curve=Float32Array.from({length:N},(_,i)=>sin(i*turn/N));

export function makeLens(innerRadius,sourceRadius,sectors,mean){
  const muscle=new Float32Array(N),crypt=new Float32Array(N),fibre=new Float32Array(N);
  const slit=new Float32Array(N),edge=new Float32Array(S);
  // Cache the exact directions used by the moving slit. Reflected
  // trigonometric samples can round to a different Float32 boundary.
  const dirX=new Float64Array(N),dirY=new Float64Array(N);
  const bands=sectors.length/4;
  const creases=new Float32Array(S);
  const profiles={wave:curve,muscle,crypt,fibre,slit,edge,crease:creases,mean,sectors};
  for(let i=0;i<N;i++){
    const a=i*turn/N,lobe=sin(9*a+.96*sin(a*5));
    dirX[i]=-cos(a);dirY[i]=-sin(a);
    muscle[i]=.34+.063*lobe+.032*sin(18*a-.78*lobe)+.028*sin(36*a);
    crypt[i]=.64*sin(a*24+.49*lobe)+.36*sin(a*42+.791*lobe);
    fibre[i]=.53*sin(88*a+2*crypt[i])+.31*sin(158*a+lobe)+.16*cos(214*a);
  }
  let lastWidth=0;
  function exposed(width){
    if(lastWidth===width)return;
    lastWidth=width;
    // Invert each column of the same cubic path as clipLids.
    for(let x=0;x<240;x++){
      const p=(x+.5-120)/width;
      if(abs(p)>=1){edge[x]=0;continue;}
      let t=(p+1)*.5;
      for(let n=0;n<3;n++)
        t-=(t*(1.65+t*(1.14-.79*t))-1-p)/(1.65+t*(2.28-2.37*t));
      edge[x]=3.96*t*(1-t);
      creases[x]=.09*sin(p*21)+.07*sin(p*12+1.8);
    }
  }

  function scatter(out,eye,hand){
    const {r,hole,x,y,time}=eye,kick=(hand.eye?.scatter??0)*(hand.scatter??1);
    // Six opposing orbits, weighted by the pigment beneath each bead.
    // Their position and width follow the same scatter pulse as the solver.
    for(let band=0;band<6;band++){
      const count=52+band*13,phase=time*(band%2?-.14:.19)+band*1.43;
      const angleStep=turn/count;
      for(let i=0;i<count;i++){
        const a=phase+i*angleStep,seed=sin(i*78.31+band*11.41);
        const wave=sin(a*7+band+time*1.6);
        const d=hole+3+(r-hole-7)*band/5+2*wave+seed*2+kick*seed*23;
        if(d<hole+1||d>r-1)continue;
        const b=(floor((a/turn+.5)*bands)%bands+bands)%bands*4;
        const x0=x+d*cos(a),y0=y+d*sin(a);
        const size=.53+.36*seed+.22*kick;
        const light=unit(.68+.43*seed+.19*wave);
        const white=max(0,seed+.36*wave-.66)*112;
        for(let px=max(0,floor(x0-1.5));px<=min(239,x0+1.5);px++){
          const h=edge[px]*eye.height;
          for(let py=max(0,floor(y0-1.5));py<=min(239,y0+1.5);py++){
            if(abs(py+.5-C)>=h)continue;
            const offset=sqrt((px+.5-x0)**2+(py+.5-y0)**2);
            const gain=light*unit(size+.5-offset);
            if(gain<.01)continue;
            const j=(py*240+px)*4;
            out[j]+=(white+sectors[b])*gain;
            out[j+1]+=(white+sectors[b+1])*gain;
            out[j+2]+=(white+sectors[b+2])*gain;
          }
        }
      }
    }
  }

  return (out,src,eye,mode,hand)=>{
    const {x,y,r,hole,width,height,focus}=eye;
    const glass=mode===15,cat=mode===16,particles=mode===5;
    const pressure=hand.eye?.pressure??hand.engagement??0;
    const flash=hand.pulse||0;
    const glint=cat?min(5,hole*.44):hole*.21;
    const gx=x-.36*hole+(120-x)*(cat?.028:.081);
    const gy=y-(cat?25:hole*.46)+(120-y)*.078;
    const offsetX=(120-x)*.47/r,offsetY=(120-y)*.47/r;
    const red=68+.48*mean[0],green=68+.48*mean[1],blue=72+.48*mean[2];
    exposed(width);
    if(cat)for(let i=0;i<N;i++)slit[i]=innerRadius(eye,dirX[i],dirY[i]);
    if(fastLens(out,src,eye,mode,pressure,flash,profiles)){
      if(particles)scatter(out,eye,hand);
      return;
    }
    out.fill(0);
    const inner=hole/r;
    for(let px=0;px<240;px++){
      const h=height*edge[px];
      if(h<.1)continue;
      const start=max(0,ceil(119.5-h)),end=min(240,ceil(119.5+h));
      const u=px+.5-C,p=u/width,dx=(px+.5-x)/r,tx=dx-offsetX;
      const shadow=max(.01,.96-.67*p*p);
      const crease=creases[px];
      const left=px+.5-gx;
      for(let py=start;py<end;py++){
        const v=py+.5-C,dy=(py+.5-y)/r,ty=dy-offsetY;
        const q2=dx*dx+dy*dy,j=(py*240+px)*4,top=h+v,bottom=h-v;
        const lower=unit(bottom*.32),upper=unit(top*.19);
        const depth=upper*lower;
        if(q2>=1){
          // Colour bounce in the sclera follows the actual paint. A
          // concave shadow and a thin wet line anchor it to the lid.
          const rim=unit((q2-1)*r*.046);
          const globe=shadow*max(.09,.91-.43*v*v/14400);
          const dim=(.44+.56*rim)*unit(top*.063)*unit(bottom*.19)*globe;
          const edge=max(0,1-abs(bottom-3.3)*.77)*globe*upper;
          const line=unit(1-abs(rim-.36)*5)*globe;
          const vein=max(0,1-abs(v-h*(.32+crease+abs(p)*.29))*.93)*rim;
          const lowerVein=max(0,1-abs(v+h*(.29+crease-.49*abs(p)))*.76)*rim;
          out[j]=(red+13*vein+9*lowerVein)*dim+59*edge+9*line;
          out[j+1]=(green-11*vein-7*lowerVein)*dim+67*edge+15*line;
          out[j+2]=blue*dim+80*edge+23*line;
          out[j+3]=255;continue;
        }
        const az=(atan2(dy,dx)+PI)*N/turn;
        const a=wrap(az|0),pupil=cat?slit[a]:inner;
        const q=sqrt(q2);
        out[j+3]=255;
        if(q<=pupil){
          const ty=py+.5-gy;
          if(abs(left)>glint*2.7||abs(ty)>glint*1.7)continue;
          const dx=(left+.37*ty)/glint,dy=ty/(glint*.73);
          const d=dx*dx+dy*dy;
          const bead=max(0,1-5*((dx-1.58)**2+(dy+.52)**2));
          const halo=max(0,1-d*.19);
          const spot=unit(max(0,2.31-1.83*d)+.32*halo*halo+bead)*depth;
          out[j]=223*spot;out[j+1]=248*spot;out[j+2]=255*spot;continue;
        }
        const along=(q-pupil)/(1-pupil);
        const stretch=119*sourceRadius(q,pupil,focus)/q;
        const address=4*((C+dy*stretch|0)*S+(C+dx*stretch|0));
        const film=src[address+3]/255;
        const orient=az*bands/N;
        const sector=orient|0,k=(sector%bands)*4,next=(k+4)%sectors.length,frac=orient-sector;
        const arc=curve[wrap(7*a+q*2810)];
        const hair=wrap(a+round(q*(cat?11:17)*crypt[a]+4.6*arc));
        const grain=.66*fibre[hair]+.24*crypt[a]+.27*fibre[wrap(hair+9+along*24)];
        const fold=along-muscle[a];
        const ridge=max(0,1-abs(fold)*23);
        const cleft=max(0,1-abs(fold-.061)*14);
        const flare=max(0,1-abs(along-.059-.018*grain)*42);
        const ring=max(0,1-abs(q-.879-.024*grain)*51);
        const wave=flash*max(0,1-abs(along-(1-flash))*11);
        const edgeLight=unit((1-q)*7.1);
        const limb=.059+.941*edgeLight*edgeLight*(3-2*edgeLight);
        const cut=.14+.86*min(1,along*32);
        const lip=(.24+.76*depth)*(.74+.26*unit(top*.071));
        const key=limb*cut*lip*(.97+.19*dy+.068*dx)*(1-.5*cleft);
        const warmth=cat?.24*(1-along)+.12*grain:.16*grain+.062*arc;
        const scatter=particles?.68:glass?.41:.96;
        const base=particles?.17:glass?.28:.48;
        const fibres=base+scatter*(.58*grain+.18*grain*grain+.81*ridge+.83*flare)+.11*ring;
        const pigment=max(.044,fibres+.28*wave)*(1-.61*film);
        const paint=film*((particles?1.06:glass?.92:.85)+grain*(particles?.11:.26));
        // Curved reflections travel only partway with the gaze. This
        // parallax keeps them on the outer lens as the pupil follows touch.
        const front=tx*tx+ty*ty;
        const arcLight=max(0,1-abs(front-.847)*23);
        const line=max(0,1-abs(front-.924)*39);
        const face=max(0,1-2.25*((tx+.32)**2+(ty+.46)**2));
        const reflection=glass?(arcLight*max(0,-ty-.31*tx)*108+
                           line*max(0,ty+.19*tx)*78+face*face*38):face*face*(cat?26:17);
        const spark=key*(12*ring+18*flare+29*wave+18*ridge*pressure)+reflection*lip;
        const tintR=sectors[k]+frac*(sectors[next]-sectors[k]);
        const tintG=sectors[k+1]+frac*(sectors[next+1]-sectors[k+1]);
        const tintB=sectors[k+2]+frac*(sectors[next+2]-sectors[k+2]);
        out[j]=key*(tintR*pigment*(1+warmth)+src[address]*paint)+.94*spark;
        out[j+1]=key*(tintG*pigment+src[address+1]*paint)+spark;
        out[j+2]=key*(tintB*pigment*(1-warmth)+src[address+2]*paint)+1.08*spark;
      }
    }
    if(particles)scatter(out,eye,hand);
  };
}
