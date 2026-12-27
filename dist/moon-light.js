// Optical treatment for the painted school. Positions come from the
// school simulation, including all free ends of the trailing chains.
import {makeBrush,clamp,mix,shade} from './lit-brush.js';
import {touchLight} from './illumination.js';
import {beginBrush,beginSchool} from './light-raster.js';
import {tintNow,colourAt} from './material-colour.js';

const {sin,cos,abs,sqrt,min,max,floor,PI}=Math,T=PI*2;
const hues=[0x23ffff,0x37b6ff,0x445aff,0xa061ff,0xec64ff,0xff529b,0xff9673,0xffd233];
function pigment(angle){
  const k=(angle-145)/34,j=floor(k);
  return mix(hues[j],hues[j+1],k-j);
}
const pulse=t=>{const f=.5+.5*cos(t*T);return f*f;};

function trailing(p,b,beat,main,tip,white,charge){
  const r=b.r,flash=pulse(beat);
  for(const {nodes,phase,side} of b.arms){
    const thick=abs(side)<.34;
    const count=nodes.length-1;
    const speed=.71+.18*cos(phase);
    const offset=beat+.085*sin(phase);
    let x=nodes[0].x,y=nodes[0].y;
    for(let j=1;j<=count;j++){
      const u=j/count,node=nodes[j];
      const wave=pulse(offset-speed*u);
      const flick=sin(j*2.18+phase-b.age*3.05);
      const ribbon=max(.19,r*(1-.55*u)*(thick?.065+.032*flick:.019));
      const colour=mix(main,tip,min(1,u*1.12));
      const strength=clamp((.48+.21*wave+.24*flash+.38*charge)*(1-.41*u));
      if(thick){
        const fold=r*(.099-.062*u)*flick;
        const dx=node.x-x,dy=node.y-y;
        const len=sqrt(dx*dx+dy*dy)||1;
        const px=node.x-dy*fold/len,py=node.y+dx*fold/len;
        p.cord(x,y,px,py,1.54*ribbon,colour,colour,.42*strength,strength);
        p.stroke(px,py,node.x,node.y,ribbon*.55,.23,white,strength*.71,0,true);
      }else if(j<7){
        p.stroke(x,y,node.x,node.y,ribbon*2.4,ribbon*1.6,colour,.24*strength,0,true);
      }
      p.stroke(x,y,node.x,node.y,ribbon*.94,ribbon*.78,thick?white:colour,strength,0,true);
      if(wave>.4&&sin(j*17+phase)>0){
        p.dot(node.x,node.y,max(.41,r*.049)*wave,white,wave*.94,true);
        if(wave>.82)p.halo(node.x,node.y,r*.24,tip,.48*wave);
      }
      x=node.x;y=node.y;
    }
  }
}

function bell(p,b,beat,main,accent,ice,charge){
  const c=cos(b.angle),s=sin(b.angle),w=b.span,h=b.height;
  const depth=w*(b.pitch+.055*sin(b.age*1.4+b.phase));
  const x=b.x-b.lip*s,y=b.y+b.lip*c,r=b.r;
  const reach=max(h,w)+2;
  const light=pulse(beat),strength=.69+.21*light+.28*charge;
  const l=max(0,floor(x-reach)),end=min(239,floor(x+reach));
  const top=max(0,floor(y-reach)),bot=min(239,floor(y+reach));
  const glow=shade(main,1.13,14+37*light);
  const mR=main>>16&255,mG=main>>8&255,mB=main&255;
  const aR=accent>>16&255,aG=accent>>8&255,aB=accent&255;
  const roll=sin(b.age*.71+b.phase)*.24;
  if(p.dome)p.dome(x,y,w,h,c,s,depth,roll,strength,charge,main,accent);
  else for(let py=top;py<=bot;py++){
    const dy=py+.5-y;
    for(let px=l;px<=end;px++){
      const dx=px+.5-x;
      const u=(dx*c+dy*s)/w,v=(dy*c-dx*s);
      const z=v/(v>0?depth:h);
      const d2=u*u+z*z;
      if(d2>1.35)continue;
      const d=sqrt(d2),cover=clamp(.5+(1-d)*(v>0?depth:w));
      if(cover<.01)continue;
      const edge=max(0,1-abs(d-.946)*17);
      const soft=max(0,1-abs(d-.81)*7.4);
      const skirt=sqrt(max(0,1-u*u))*depth;
      const rim=max(0,1-abs(v+skirt)*.65);
      const glint=max(0,1-abs((u+.4+roll)*.8)*1.86)*
                  max(0,1-abs(z+.73-(u+.42)**2*.77)*8);
      const warm=clamp(.51+.4*u+.17*z+.31*rim);
      const k=clamp((.19+.25*d2+.18*soft+.29*rim+.69*edge+.19*charge)*strength);
      const white=191*edge+86*rim+211*glint+31*soft;
      p.light(py*240+px,mR+(aR-mR)*warm+white,mG+(aG-mG)*warm+white,
              mB+(aB-mB)*warm+white,cover*k);
    }
  }
  // Fine radial canals cross the dome between the four raised horseshoes.
  for(let j=0;j<11;j++){
    const a=PI*(j+.5)/11,u=cos(a),v=sin(a);
    const ex=w*u,ey=depth*v;
    const mx=.69*ex,my=-h*(.84-.51*v)+.35*ey;
    const sx=.19*ex,sy=-h*(.58+.06*v);
    let ax=sx,ay=sy;
    for(let q=1;q<=4;q++){
      const t=q*.25,k=1-t;
      const px=sx*k*k+2*mx*t*k+ex*t*t;
      const py=sy*k*k+2*my*t*k+ey*t*t;
      p.stroke(x+c*ax-s*ay,y+s*ax+c*ay,x+c*px-s*py,y+s*px+c*py,
               .31,.28,j%3?glow:ice,.47*strength,0,true);
      ax=px;ay=py;
    }
  }
  for(let petal=0;petal<4;petal++){
    const a=petal*PI*.5+roll+.54,ca=cos(a),sa=sin(a);
    const ox=w*.21*ca,oy=h*(-.32+.177*sa);
    let ax,ay;
    for(let j=0;j<=11;j++){
      const rad=a-2.31+j*.42;
      const u=ox+.162*w*cos(rad),v=oy+.127*h*sin(rad);
      const px=x+c*u-s*v,py=y+s*u+c*v;
      if(j){
        const line=max(.30,.039*r);
        p.cord(ax,ay,px,py,line*1.9,accent,ice,.47,.57);
      }
      ax=px;ay=py;
    }
  }
  let ax,ay;
  const count=r<12?25:45;
  for(let j=0;j<=count;j++){
    const a=PI*j/count;
    const wave=sin(j*1.57+b.age*3);
    const u=w*cos(a),v=sin(a)*(depth+b.curl*r*.39)+.022*r*wave;
    const px=x+c*u-s*v,py=y+s*u+c*v;
    if(j){
      const w=max(.32,.047*r);
      p.cord(ax,ay,px,py,w*2,glow,ice,.42,.73);
    }
    if(j%2)p.dot(px,py,max(.46,.054*r),j%4===1?accent:ice,.84,true);
    ax=px;ay=py;
  }
}

function school(brush,names,bodies,hand,beat){
  for(const b of bodies)if(b.mat===18){
    const charge=touchLight(hand,b.x,b.y),light=pulse(beat);
    const angle=b.hue+10*sin(b.age*.65+b.phase);
    const main=tintNow(b.tint)||pigment(angle);
    const accent=b.tint?.palette?colourAt(b.tint.palette,b.tint.offset+1):
                 b.tint?shade(main,1.06,44):pigment(angle+53);
    const ice=mix(main,0xffffff,.84);
    names?.start(b);
    brush.halo(b.x,b.y,b.r*2.28,main,.14+.35*light+.29*charge);
    trailing(brush,b,beat,main,accent,ice,charge);
    bell(brush,b,beat,main,accent,ice,charge);
    names?.finish();
  }
}

// Only the live school in a bare dish can composite directly onto black.
// The caller excludes wet ink and takes that need per-piece coverage.
export function paintFreeSchool(ctx,sim,hand,beat){
  if(!hand.illumination||sim.honey.length||sim.bubbles.length||sim.bursts.length||
     !sim.bodies.length||sim.bodies.some(b=>b.mat!==18))return false;
  const brush=beginSchool();
  if(!brush)return false;
  school(brush,null,sim.bodies,hand,beat);
  brush.display(ctx);
  return true;
}

export function makeMoonLight(){
  const fallback=makeBrush(),plainIds=new Uint8Array(240*240);
  return (pixels,properties,bodies,hand,beat)=>{
    const names=properties?.pieces.direct(pixels,true);
    const brush=beginBrush(fallback,pixels,properties?.ids||plainIds,18,names);
    school(brush,names,bodies,hand,beat);
    brush.commit?.();
    if(properties)properties.rgba.set(pixels);
  };
}
