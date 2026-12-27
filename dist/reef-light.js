import {mix,shade,clamp,makeBrush} from './lit-brush.js';
import {touchLight} from './illumination.js';
import {beginBrush} from './light-raster.js';
import {tintNow,colourAt} from './material-colour.js';
const {sin,cos,abs,exp,hypot,min,max,PI}=Math,tau=2*PI;
const colour=(b,offset,dflt)=>{
  const palette=b.tint?.palette;
  return palette?colourAt(palette,b.tint.offset+offset):tintNow(b.tint)||dflt;
};

// A thin side light travels from the anchored base into the crown. Each
// leaf shares its joint with the spring-driven stem, including on release.
function moss(p,b,hand){
  const t=b.age,a=b.phase;
  const base=colour(b,0,0x0fc399),vein=colour(b,1,b.capsule?0xff9d48:sin(a)>.1?0xd7fb4e:0x62ffe3);
  const foot=shade(base,.25),heart=mix(base,vein,.45);
  const k=touchLight(hand,b.x,b.y);
  const s=b.size*(.35+.65*(1-exp(-t*4)));
  const dx=b.x-b.ax,dy=b.y-b.ay,length=hypot(dx,dy);
  const x=length?dx/length:0,y=length?dy/length:-1;
  const bend=(sin(t*1.9+a)*1.5+b.vx*.045+sin(a)*2.5)*s;
  const tip=length*(b.capsule?1.26:1);
  const lift=b.charge*.85+k*.65;
  const gleam=shade(vein,1.17,14+lift*67);
  let cx=b.ax,cy=b.ay;
  const count=b.capsule?3:7;
  for(let i=0;i<=count;i++){
    const u=i===count?1:.14+i*.12,curl=4*bend*u*(1-u);
    const px=b.ax+x*tip*u-y*curl,py=b.ay+y*tip*u+x*curl;
    p.stroke(cx,cy,px,py,s*(1.2-u*.56),s*(1-u*.57),mix(foot,heart,u),1,.91);
    cx=px;cy=py;
    if(i===count)break;
    const side=i%2?1:-1;
    const size=s*(.38+.62*min(1,t*3-u))*(1.07+.18*cos(a+3*i));
    if(size<.03)continue;
    const width=side*size*(5.6-2.9*u);
    const reach=size*(3.4+3*u+sin(t*2+a+i))*(1-.55*b.squash);
    const ex=px-y*width+x*reach,ey=py+x*width+y*reach;
    const leaf=shade(mix(base,vein,u*u),.57+.6*u+.14*sin(i+a),lift*32);
    const w=size*(1.7-u*.55);
    p.leaf(px,py,ex,ey,w,leaf,gleam);
  }
  const flash=.5+.5*sin(b.age*2.8+a);
  const r=s*(b.capsule?2.28:1.7+b.charge*1.2+k*.74);
  if(b.capsule){
    p.stroke(cx,cy,cx+x*3*s,cy+y*3*s,2.2*s,1.3*s,shade(vein,.91),1,1);
    cx+=x*2*s;cy+=y*2*s;
  }
  if(b.capsule||sin(a)>.23||lift>.17){
    p.halo(cx,cy,r*(3.4+lift),vein,(.19+.18*flash+.4*lift));
    p.pearl(cx,cy,r,gleam);
    p.dot(cx-r*.26,cy-r*.38,r*.25,0xffffff,.8,true);
  }
}

function anemone(p,b,hand){
  const f=b.form,az=b.rotation;
  const step=(b.tint?.palette?.colours.length||3)/3;
  const root=colour(b,0,parseInt(b.colours[0].slice(1),16));
  const body=colour(b,step,parseInt(b.colours[1].slice(1),16));
  const tip=colour(b,step*2,parseInt(b.colours[2].slice(1),16));
  const flash=clamp(.74*b.flash+.48*touchLight(hand,b.x,b.y));
  const edge=shade(tip,1.16,12+flash*110);
  const shadeSide=mix(root,body,.38);
  const s=b.size*(.17+.83*(1-exp(-b.age*3.9)))*(1+.048*sin(b.beat)-.26*b.recoil);
  const sy=s*b.tilt,x=b.x,y=b.y,r=f.disc;
  p.halo(x,y,s*32,body,.19+.42*flash);
  p.dot(x,y,r*s*b.tilt,shade(root,.67),.98);
  const rays=f.spokes?36:24;
  for(let i=0;i<rays;i++){
    const a=tau*i/rays+az,rad=r*(1+.09*sin(5*a+b.phase)+.05*cos(3*a-b.phase));
    const c=cos(a),d=sin(a);
    p.stroke(x+2*s*c,y+2*sy*d,x+c*rad*s,y+d*rad*sy,.38*s,(f.spokes?.9:1.1)*s,
             i%2?shadeSide:body,.98,.9);
    if(f.spokes&&i%2)p.dot(x+c*rad*.76*s,y+d*rad*.76*sy,.72*s,edge,.86,true);
  }
  // Draw each moving joint from its live pose, never from a sprite sheet.
  // Width tapers outward and catches a travelling fluorescent knot on touch.
  for(const arm of b.arms){
    const {width,a,swing,phase,row}=arm,w=width*s;
    const len=arm.reach*(1-.68*arm.drawIn)*(.94+.08*cos(phase+b.beat));
    const curl=f.curl?1.28*sin(phase+b.beat*.65):arm.curve;
    const mid=a+swing+curl*.79,end=mid+arm.tip*.8-curl*.72;
    const sx=x+s*arm.x,by=y+sy*arm.y;
    const mx=sx+len*.54*s*cos(mid),my=by+len*.54*sy*sin(mid);
    const tx=mx+len*.46*s*cos(end),ty=my+len*.46*sy*sin(end);
    const current=sin(b.beat*1.77+phase+5*a);
    const tipTone=mix(body,edge,clamp(.62+.28*current+flash));
    const contact=clamp(arm.drawIn+flash*.45);
    if(f.carpet){
      p.dot(tx,ty,w*1.24,root,.88);
      p.pearl(tx,ty,w*.98,sin(5*a+b.phase)>0?body:tipTone);
      if(contact>.15)p.halo(tx,ty,w*2.9,edge,.48*contact);
      continue;
    }
    const depth=clamp(.25+row*.66+arm.drawIn*.28);
    const lit=mix(shadeSide,body,depth);
    const n=f.bands||f.beads?6:min(f.plume?6:4,max(2,Math.ceil(len*s/4)));
    let qx=sx,qy=by;
    const hx=sx+len*.26*s*cos(a-curl),hy=by+len*.26*sy*sin(a-curl);
    const kx=mx+len*.21*s*cos(mid),ky=my+len*.21*sy*sin(mid);
    for(let j=1;j<=n;j++){
      const u=j/n,v=1-u;
      const px=v*v*(sx*v+3*hx*u)+u*u*(3*kx*v+tx*u);
      const py=v*v*(by*v+3*hy*u)+u*u*(3*ky*v+ty*u);
      const glow=clamp(.11+(.59+.27*current)*u*u+contact*.46);
      const fill=f.bands&&j%2===0?shadeSide:mix(lit,edge,glow);
      const rad=w*(.68-.27*u);
      p.stroke(qx,qy,px,py,rad+w*.1,rad,fill,.99,1);
      if(j<n&&f.beads)p.pearl(px,py,w*(.91-.32*u),tipTone);
      if(j<n&&f.plume){
        const angle=a*v+end*u,across=w*(1.48-u*.48);
        const ex=px+cos(angle)*3.1*s,ey=py+sin(angle)*3.1*s;
        const dx=sin(angle)*across,dy=cos(angle)*across;
        p.stroke(px,py,ex-dx,ey+dy,.56*s,.25*s,tipTone,.86);
        p.stroke(px,py,ex+dx,ey-dy,.56*s,.25*s,tipTone,.86);
      }
      qx=px;qy=py;
    }
    if(f.curl){
      const side=arm.curve>0?1:-1,start=end-side*PI*.5;
      const radius=(2.62+.81*sin(phase+b.beat))*s;
      const cx=tx-radius*cos(start),cy=ty-radius*sin(start);
      const turn=side*PI*(1.34+.45*cos(phase+b.beat));
      for(let j=1;j<=8;j++){
        const a=start+turn*j/8;
        const ex=cx+radius*cos(a),ey=cy+radius*sin(a);
        p.stroke(qx,qy,ex,ey,w*.33,w*.29,tipTone,.95,.62);
        qx=ex;qy=ey;
      }
    }
    const size=w*(f.bulb?1.09:f.plume?.65:f.green?.79:f.curl?.44:.51);
    p.pearl(qx,qy,size*(1+.36*arm.drawIn),tipTone);
    if(contact>.02||current>.74)p.halo(qx,qy,2.8*size,tipTone,.39*contact+.21*max(0,current));
  }
  const dx=cos(az)*s,dy=sin(az)*sy;
  p.dot(x,y,3.88*s,root);p.pearl(x,y,3.15*s,tip);p.dot(x,y,2.23*s,body);
  p.stroke(x-dx,y-dy,x+dx,y+dy,s,s,0x100f24);
  if(flash>.05)p.halo(x,y,14*s,edge,.46*flash);
}

export function makeReefLight(){
  const fallback=makeBrush();
  return (pixels,ids,names,bodies,hand,plasma)=>{
    let brush;
    for(const b of bodies)if(b.mat===10){
      brush??=beginBrush(fallback,pixels,ids,10,null);
      moss(brush,b,hand);
    }
    brush?.commit?.();brush=null;
    if(bodies.some(b=>b.mat===13))plasma(pixels,ids,bodies.filter(b=>b.mat===13));
    let capture;
    for(const b of bodies)if(b.mat===20){
      if(names)capture??=names.direct(pixels);
      brush??=beginBrush(fallback,pixels,ids,20,capture);
      capture?.start(b);
      anemone(brush,b,hand);
      capture?.finish();
    }
    brush?.commit?.();
  };
}
