// A form defines the disc, number of tentacles, reach, thickness and stiffness.
// The two natural colourways run from the foot through the arms to their tips.
import {colourAt} from './material-colour.js';

const {sin,cos,exp,hypot,min,max,PI}=Math;
const TAU=2*PI;
const clamp=(x,lo,hi)=>max(lo,min(hi,x));
export const forms=[
  {name:'Bubble tip',disc:8,count:35,reach:16,width:2.9,spring:42,bulb:true,
    colours:[['#5e164a','#ff4762','#ffba63'],['#17484f','#3ddc9d','#fff694']]},
  {name:'Rock flower',disc:16,count:36,reach:8,width:3.1,spring:85,spokes:true,
    colours:[['#59123d','#ff4254','#bcff53'],['#14336a','#16c8bc','#fff672']]},
  {name:'Corkscrew',disc:7,count:15,reach:26,width:2.1,spring:23,curl:true,
    colours:[['#302251','#ab75ef','#ffdbfa'],['#17294f','#698df1','#81fff0']]},
  {name:'Tiger',disc:9,count:18,reach:18,width:4.2,spring:45,bands:true,
    colours:[['#5c1832','#ff7439','#ffe3a8'],['#432046','#c05790','#fff3dc']]},
  {name:'Carpet',disc:20,count:108,reach:4.6,width:2.2,spring:106,carpet:true,
    colours:[['#063a3b','#49c67a','#ceff65'],['#201650','#545fff','#78efff']]},
  {name:'Plumose',disc:11,count:72,reach:13,width:1.5,spring:32,plume:true,
    colours:[['#813b5c','#f8a289','#fff4db'],['#4a527b','#c0cfff','#f4fffc']]},
  {name:'Beaded',disc:7,count:17,reach:21,width:2.4,spring:35,beads:true,
    colours:[['#31355d','#5cb9b4','#ffefae'],['#5a2552','#ec79b1','#97fff7']]},
  {name:'Giant green',disc:12,count:39,reach:12,width:3.5,spring:53,green:true,
    colours:[['#144548','#37b79c','#c0ffc1'],['#214834','#7fca42','#fffca1']]}
];

export function growPolyp(b,random,deck){
  const f=b.form=deck.choose(random);
  b.formIndex=forms.indexOf(f);
  b.colourway=random()<.5?0:1;
  b.colours=f.colours[b.colourway];
  b.rotation=random()*TAU;
  b.tilt=.72+.26*random();
  b.r=b.size*max(8,f.disc*.69);
  b.recoil=b.flash=0;
  const count=Math.round(f.count*(.93+.14*random())*(b.site ? .58 : 1));
  b.arrangement=random.state();
  b.arms=Array.from({length:count},(_,i)=>{
    // An outer frill leaves a bare face on rock flowers. The carpet and
    // plumose forms instead fill a ruffled, lobed crown from centre to edge.
    const a=b.rotation+i*2.39996323+(random()-.5)*(f.plume ? .27 : .085);
    const row=f.spokes||f.bands?1:Math.sqrt((count-i)/count);
    const fold=sin(5*a+b.phase)*.14+.07*cos(3*a-b.phase);
    const base=f.disc*(.21+.78*row)*(f.carpet||f.plume?1+fold:1);
    const reach=f.reach*(.72+random()*.47)*(.71+.29*row);
    return {a,x:base*cos(a),y:base*sin(a),reach,width:f.width*(.79+.36*random()),
      phase:random()*TAU,curve:(random()-.5)*.92,row,
      swing:0,speed:0,tip:0,tipSpeed:0,drawIn:0,impact:0};
  });
}

export function disturbPolyp(b,x,y,dx,dy,radius){
  const u=(x-b.x)/b.size,v=(y-b.y)/b.size;
  const near=max(0,1-hypot(u,v)/(b.form.disc+radius));
  b.recoil=max(b.recoil,near);
  for(const arm of b.arms){
    const ca=cos(arm.a),sa=sin(arm.a);
    const distance=hypot(u-arm.x-ca*arm.reach*.61,v-arm.y-sa*arm.reach*.61);
    const hit=max(near*.64,1-distance/(radius+arm.reach*.38));
    if(hit<=0)continue;
    arm.impact=max(arm.impact,hit);
    arm.tipSpeed=clamp(arm.tipSpeed+(dy*ca-dx*sa)*hit*.56,-9,9);
  }
}

export function bendPolyp(b,dt,flow,current){
  const f=b.form;
  b.recoil*=exp(-dt*2.7);
  b.beat+=dt*(1.42+.35*sin(b.phase));
  b.flash=max(b.flash*exp(-dt*2.25),b.recoil);
  for(const arm of b.arms){
    const {a,reach,phase}=arm;
    const ca=cos(a),sa=sin(a);
    const px=b.x+(arm.x+reach*ca)*b.size,py=b.y+(arm.y+reach*sa)*b.size;
    const wake=current?.sample(px,py);
    const mode=flow?.sample(px,py);
    const vx=(wake?.x??0)+(mode?.x??0)*.57+b.vx*.48;
    const vy=(wake?.y??0)+(mode?.y??0)*.57+b.vy*.48;
    const cross=clamp((vy*ca-vx*sa)*.023,-1.25,1.25);
    const wave=.35*sin(b.beat+2*a)+.27*sin(1.56*b.beat+phase);
    const flexibility=min(1,reach/14);
    const target=flexibility*(wave+cross);
    // Two damped angular joints per arm. The tip continues moving after
    // the root reverses, while an impact shortens only the brushed sector.
    arm.speed+=dt*(f.spring*(target-arm.swing)-9*arm.speed);
    arm.swing+=arm.speed*dt;
    const tipTarget=arm.swing+.34*sin(b.beat*1.9+phase)+.5*cross;
    arm.tipSpeed+=dt*(.65*f.spring*(tipTarget-arm.tip)-5.2*arm.tipSpeed);
    arm.tip+=dt*arm.tipSpeed;
    arm.impact*=exp(-dt*2);
    arm.drawIn+=(max(b.recoil,arm.impact)-arm.drawIn)*(1-exp(-dt*12));
  }
}

function colours(b){
  if(!b.tint)return b.colours;
  const hex=value=>'#'+(value&0xffffff).toString(16).padStart(6,'0');
  if(typeof b.tint==='number')return Array(3).fill(hex(b.tint));
  const {palette,offset}=b.tint;
  const n=palette.colours.length;
  return [0,1,2].map(i=>hex(colourAt(palette,offset+Math.floor(i*n/3))));
}

function dot(ctx,x,y,r,colour,scale){
  // Recover the shortfall of tiny Canvas circles against the native
  // 16-sample ellipse. The correction never exceeds 1/24 of a pixel.
  if(scale<.5)r+=min(.25*r,1/(24*scale))*min(1,(.5-scale)*5);
  ctx.fillStyle=colour;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
}

function disc(ctx,b,root,body,tip,scale){
  const f=b.form,r=f.disc;
  const shade=ctx.createRadialGradient(0,0,0,0,0,r*1.12);
  shade.addColorStop(0,root);shade.addColorStop(.43,body);shade.addColorStop(1,root);
  ctx.fillStyle=shade;ctx.beginPath();
  for(let i=0;i<64;i++){
    const a=TAU*i/64;
    const edge=r*(1+(f.carpet||f.plume ? .14 : .04)*sin(5*a+b.phase)+.04*cos(3*a-b.phase));
    ctx.lineTo(edge*cos(a),edge*sin(a));
  }
  ctx.closePath();ctx.fill();
  ctx.save();ctx.clip();
  // The mesenteries appear as radiating stripes through the oral disc.
  const rays=f.spokes?36:24;
  for(let i=0;i<rays;i++){
    const a=TAU*i/rays+b.rotation;
    const reach=r*(i%3===0?1.15:.8);
    ctx.beginPath();ctx.moveTo(cos(a)*2,sin(a)*2);
    ctx.quadraticCurveTo(.56*r*cos(a+.12),.56*r*sin(a+.12),reach*cos(a),reach*sin(a));
    ctx.lineWidth=f.spokes&&i%3===0?1.9:.72;
    ctx.strokeStyle=i%2?root+'c8':tip+'cc';detailStroke(ctx,scale);
    if(f.spokes)dot(ctx,cos(a)*r*.79,sin(a)*r*.79,.68,tip,scale);
  }
  ctx.restore();
}

export function drawPolyp(ctx,b){
  const f=b.form;
  const open=.17+.83*(1-exp(-b.age*3.9));
  const pulse=open*(1+.048*sin(b.beat)-.26*b.recoil);

  // Geometric mean of the two crown scales, matching PathRaster.
  const scale=pulse*b.size*Math.sqrt(b.tilt),paint=colours(b);
  const [root,body,tip]=scale<.4?paint.map(hex=>edgeColour(hex,scale)):paint;
  ctx.scale(pulse,pulse*b.tilt);
  ctx.lineCap='round';
  const halo=ctx.createRadialGradient(0,0,3,0,0,30);
  halo.addColorStop(0,b.flash>.45?tip+'c0':body+'99');
  halo.addColorStop(.56,body+'48');halo.addColorStop(1,body+'00');
  ctx.fillStyle=halo;ctx.fillRect(-30,-30,60,60);
  disc(ctx,b,root,body,tip,scale);
  for(const arm of b.arms){
    const {x,y,width:w,a,swing,phase,row}=arm;
    const length=arm.reach*(1-.68*arm.drawIn)*(.94+.08*cos(phase+b.beat));
    const curl=f.curl?1.28*sin(phase+b.beat*.65):arm.curve;
    const mid=a+swing+curl*.79;
    const end=mid+arm.tip*.8-curl*.72;
    const mx=x+length*.54*cos(mid),my=y+length*.54*sin(mid);
    const tx=mx+length*.46*cos(end),ty=my+length*.46*sin(end);
    if(arm.drawIn>.06){
      ctx.globalAlpha=min(.65,.72*arm.drawIn);
      dot(ctx,tx,ty,w*1.85,tip,scale);
      ctx.globalAlpha=1;
    }
    if(f.carpet){
      dot(ctx,tx,ty,w*1.12,root,scale);
      dot(ctx,tx,ty,w*.87,sin(5*a+b.phase)>0?body:tip,scale);
      dot(ctx,tx-.43,ty-.6,w*.4,'#ffffff77',scale);
      continue;
    }
    const c1x=x+length*.26*cos(a-curl),c1y=y+length*.26*sin(a-curl);
    const c2x=mx+length*.21*cos(mid),c2y=my+length*.21*sin(mid);
    ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(c1x,c1y,c2x,c2y,tx,ty);
    ctx.lineWidth=w*1.23;ctx.strokeStyle=root+'cb';detailStroke(ctx,scale);
    ctx.lineWidth=w*.92;ctx.strokeStyle=row<.42?tip:body;detailStroke(ctx,scale);
    ctx.lineWidth=w*.29;ctx.strokeStyle='#ffffff66';detailStroke(ctx,scale);
    if(f.bands||f.beads||f.plume){
      const count=f.plume?4:5;
      for(let j=1;j<=count;j++){
        const u=j/(count+1),v=1-u;
        const px=x*v**3+3*c1x*v*v*u+3*c2x*v*u*u+tx*u**3;
        const py=y*v**3+3*c1y*v*v*u+3*c2y*v*u*u+ty*u**3;
        if(f.beads){
          dot(ctx,px,py,w*(.99-.43*u),body,scale);
          dot(ctx,px-.4,py-.48,w*.44,tip,scale);
        }else{
          const tangent=a*(1-u)+end*u;
          const across=f.bands?w*.41:w*(1.35-u*.57);
          const dx=sin(tangent)*across,dy=cos(tangent)*across;
          ctx.lineWidth=f.bands?1.35:.78;ctx.strokeStyle=j%2&&f.bands?root:tip;
          const forward=f.plume?3.5:.75;
          ctx.beginPath();
          ctx.moveTo(px-dx+forward*cos(tangent),py+dy+forward*sin(tangent));
          ctx.quadraticCurveTo(px,py,px+dx+forward*cos(tangent),py-dy+forward*sin(tangent));
          detailStroke(ctx,scale);
        }
      }
    }
    if(f.curl){
      const side=arm.curve>0?1:-1;
      const angle=end-side*PI*.5;
      const radius=2.6+.79*sin(phase+b.beat);
      const cx=tx-radius*cos(angle),cy=ty-radius*sin(angle);
      ctx.beginPath();ctx.arc(cx,cy,radius,angle,angle+side*PI*(1.34+.45*cos(phase+b.beat)),side<0);
      ctx.lineWidth=w*.61;ctx.strokeStyle=tip;detailStroke(ctx,scale);
    }else{
      const radius=w*(f.bulb?1.03:f.plume ? .68 : f.green ? .53 : .39);
      dot(ctx,tx,ty,radius*(1+.36*arm.drawIn),tip,scale);
      dot(ctx,tx-.21*radius,ty-.28*radius,radius*.42,'#ffffffbe',scale);
    }
  }
  ctx.rotate(b.rotation);
  ctx.scale(1,.61+.13*sin(b.beat));
  dot(ctx,0,0,3.6,root,scale);dot(ctx,0,0,2.92,tip,scale);
  dot(ctx,0,0,2.45,body,scale);dot(ctx,0,0,1.84,'#140e26',scale);
}

// A newly planted crown can be only six pixels across. At that size
// Canvas loses part of each fine tentacle to coverage rounding. Spread
// its ink over one pixel as the native replay does. The extra 1/16 px
// and 1/48 opacity were calibrated on all eight forms. Ease back to the
// original stroke as the crown opens, keeping width × opacity continuous.
function detailStroke(ctx,scale){
  if(scale>=.5)return ctx.stroke();
  const w=ctx.lineWidth*scale;
  if(w>=Math.SQRT1_2)return ctx.stroke();
  const amount=min(1,(.5-scale)*5),footprint=1+1/16;
  const width=w+(footprint-w)*amount,alpha=ctx.globalAlpha;
  const ink=w+(footprint*(w+1/48)-w)*amount;
  ctx.globalAlpha=alpha*ink/width;
  ctx.lineWidth=width/scale;
  ctx.stroke();
  ctx.globalAlpha=alpha;
}

// Many overlapping subpixel strokes darken as Canvas repeatedly rounds
// premultiplied channels. Restore up to nine levels in the midtones. Zero
// and full channels, the palette itself and the grown crown stay intact.
function edgeColour(hex,scale){
  const k=min(1,(.4-scale)*4);
  const colour=parseInt(hex.slice(1),16);
  let out=0;
  for(const shift of [16,8,0]){
    const c=colour>>shift&255;
    out=out<<8|Math.round(c+k*c*(255-c)/1800);
  }
  return '#'+out.toString(16).padStart(6,'0');
}
