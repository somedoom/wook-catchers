import * as T from '../vendor/three.module.min.js';
import {Surface,V,shade,tau,clamp,smooth} from './form.js';

const {sin,cos,pow,abs,sqrt,PI}=Math;
const ember=0xa4251a, dark=0x32131b, gold=0xd48a39, cream=0xffe1ac;
const towardsTips=(u,v)=>shade(0x501124,0xfbaa43,pow(u,1.42)*(.76+.21*cos(v*tau)));
const horn=(u,v)=>shade(0x351324,0xffe5b0,pow(u,.86)*(.78+.17*cos(9*v*tau+3*u)+.04*sin(u*61))+.055);
const signed=(x,e)=>Math.sign(x)*pow(abs(x),e);
const bell=x=>Math.exp(-x*x);

// Longitudinal sections, from nape to nose. Width, roof, lip, chin.
// The cheekbones recess behind the orbit and the bridge narrows before
// the nares. Both jaws follow the same seam, including the turned-up lip.
const sections=[
  [-.64,.32,.31,-.18,-.34],[-.37,.49,.516,-.13,-.424],
  [-.09,.561,.559,-.099,-.46],[.15,.566,.495,-.083,-.45],
  [.34,.503,.377,-.12,-.418],[.51,.408,.305,-.17,-.38],
  [.665,.33,.209,-.182,-.35],[.87,.293,.152,-.185,-.338],
  [1.075,.314,.177,-.166,-.355],[1.24,.335,.192,-.158,-.325],
  [1.36,.278,.14,-.151,-.279],[1.43,.179,.058,-.154,-.226],
  [1.46,.005,-.131,-.159,-.165]
];
function section(u){
  const f=u*(sections.length-1), i=Math.min(sections.length-2,Math.floor(f)), t=f-i;
  const a=sections[Math.max(0,i-1)], b=sections[i], c=sections[i+1], d=sections[Math.min(sections.length-1,i+2)];
  return b.map((v,j)=>v+.5*t*((c[j]-a[j])+t*((2*a[j]-5*v+4*c[j]-d[j])+t*(3*(v-c[j])+d[j]-a[j]))));
}

function muzzle(skin,jaw){
  for(const lower of [true,false]){
    const shell=lower?jaw:skin;
    shell.finish=6;
    shell.grid(96,72,(u,v)=>{
      const [z,w,top,lip,bottom]=section(u),a=v*tau;
      const edge=lower?lip-.022:lip, roof=lower?edge:top,base=lower?bottom:edge;
      const c=signed(cos(a),.72),side=signed(sin(a),.78);
      const cheek=bell((z-.32)/.29),ridge=bell((z-.82)/.57);
      let x=w*side*(lower?.93:1-.088*c),y=base+(roof-base)*(.5+.5*c);
      if(!lower){
        y+=ridge*.038*bell(x/.095)*Math.max(0,c);
        x*=1-.15*bell((z-.436)/.188)*bell((y-.14)/.157);
        x*=1+.13*cheek*bell((y-.008)/.065);
        const nares=bell((z-1.245)/.113)*bell((abs(x)-.188)/.106);
        const well=bell((z-1.267)/.068)*bell((abs(x)-.186)/.053);
        y+=(.062*nares-.094*well)*Math.max(0,c);
      }
      let color=lower?shade(0x65332a,0xf2b360,.63+.18*cos(9*a)+.08*sin(z*54)):
        shade(0x721821,0xd63a1d,.49+.24*c+.11*sin(z*28+side*3));
      if(!lower){
        color.lerp(new T.Color(0x250f19),.8*bell((z-.45)/.225)*bell((y-.15)/.167));
        color.lerp(new T.Color(0x512128),.8*smooth(1.08,1.43,z));
        color.lerp(new T.Color(0xe19a51),smooth(-.44,-.8,c)*.87);
      }
      if(lower?c>.55:c<-.87) color.lerp(new T.Color(dark),.94);
      shell.vertex(V(x,y,z-(lower?.049*u:0)),color);
    });
  }
  skin.finish=jaw.finish=0;
  skin.oval([0,-.198,.738],[.299,.067,.692],0x210913);
  // Rows of raised protective plates on the forehead, nose and cheeks.
  skin.finish=3;
  for(let i=2;i<10;i++){
    const [z,w,roof]=section(i/12);
    for(let k=-1;k<=1;k++){
      const x=k*w*.37;
      const y=roof+(k?-.018:.026);
      const run=i<5?.16:.136;
      skin.stroke([[x*.83,y-.081,z+run*.58],[x,y,z],[x*1.08,y+.008,z-run*.69],[x*1.11,y+.013,z-run]],
        [.015,w*(k?.174:.224),w*.115,.002],(u,v)=>shade(0x681522,i%3?0xf0521f:0xea912d,.21+u*.68+.07*sin(v*tau)),.47,10,11);
    }
  }
  skin.finish=0;
}

function socket(head,skin,s){
  const at=V(.413*s,.148,.445), lateral=V(.69*s,.055,-.724), normal=V(.724*s,0,.69);
  const pt=(x,y,z)=>at.clone().addScaledVector(lateral,x).addScaledVector(normal,z).add(V(0,y+x*.21,0));
  // A rounded cornea cropped by a pair of closing eyelids. Iris rays and
  // the pupil sit under a separate wet highlight and stay put during a blink.
  const eye=new Surface();
  const arch=(x,k)=>pow(Math.max(0,1-x*x),.69)*(k>0?.089:-.078);
  const lens=(x,y)=>.118*sqrt(Math.max(0,1-.88*x*x-74*y*y));
  eye.grid(40,24,(u,v)=>{
    const x=2*u-1,y=(1-v)*arch(x,-1)+v*arch(x,1);
    const r=Math.hypot(x*.15+.022,y);
    const line=sin(29*Math.atan2(y,x*.15+.022)+9*r);
    const amber=shade(0x722000,0xffdf6b,.63+.29*line-.31*y/.09);
    amber.lerp(new T.Color(0x160b12),Math.max(smooth(.069,.083,r),1-smooth(.93,1.01,Math.hypot((x*.15+.021)/.032,y/.075))));
    eye.vertex(pt(x*.15,y,lens(x,y)),amber);

  });
  const glass=eye.mesh(new T.MeshStandardMaterial({vertexColors:true,roughness:.18,side:T.DoubleSide,emissive:0x371001}));
  glass.castShadow=false;glass.frustumCulled=false;
  const spot=new Surface();
  spot.oval(pt(-.038,.029,.112).toArray(),[.013,.014,.015],0xfffae0);
  spot.oval(pt(-.006,.041,.112).toArray(),[.005,.005,.006],0xfffae0);
  const catchlight=spot.mesh(new T.MeshBasicMaterial({vertexColors:true}));
  head.add(glass,catchlight);
  const lids=new Surface();
  for(const side of [-1,1]){
    lids.grid(40,10,(u,v)=>{
      lids.vertex(V(),shade(0x260f16,side>0?0x9d2a18:0xd5742d,smooth(.09,.64,v)));
    });
  }
  const lid=lids.mesh(new T.MeshStandardMaterial({vertexColors:true,roughness:.68,side:T.DoubleSide}));
  lid.frustumCulled=false;head.add(lid);
  let previous=-1;
  return blink=>{
    if(Math.abs(previous-blink)<.001)return;
    previous=blink;
    const edge=(x,side)=>arch(x,side)*(1-blink)-.014*blink*(1-x*x);
    // The eyelids slide over a fixed cornea. Keep the iris round as the
    // opening narrows, including during a long stroke.
    const lp=lid.geometry.attributes.position;
    let index=0;
    for(const side of [-1,1])for(let ix=0;ix<=40;ix++)for(let j=0;j<=10;j++){
      const x=ix/20-1,v=j/10;
      const y=edge(x,side)*(1-v)+side*.141*v;
      const depth=lens(x,y)+.009+.018*sin(PI*v)-.079*v*v;
      const q=pt(x*(.15+.037*v),y,depth);
      lp.setXYZ(index++,q.x,q.y,q.z);
    }
    lp.needsUpdate=true;lid.geometry.computeVertexNormals();
    catchlight.visible=blink<.47;
  };
}

function ornaments(skull,jaw,s){
  const curve=(points,...rest)=>skull.stroke(points.map(([x,y,z])=>[s*x,y,z]),...rest);
  skull.finish=1;
  // A fluted beam with branching tines, an annular burr and ivory tips.
  curve([[.299,.312,-.15],[.435,.656,-.253],[.552,.867,-.57],[.604,.978,-.87],[.775,1.11,-1.17],[.879,1.414,-1.334]],
    [.149,.104,.078,.063,.041,.002],horn,1,18,40);
  curve([[.515,.81,-.485],[.731,.885,-.49],[.896,1.057,-.56],[.93,1.235,-.49]],[.074,.056,.036,.002],horn,1,13,19);
  curve([[.625,1,-.93],[.57,1.11,-.958],[.54,1.344,-1.069]],[.058,.042,.002],horn);
  curve([[.377,.514,-.201],[.403,.72,-.079],[.378,.85,-.041]],[.057,.038,.002],horn);
  for(let j=0;j<5;j++){
    const d=.031*j;
    skull.oval([s*(.371+d*.39),.498+d,-.208-d*.36],[.134-.18*d,.027,.137-d*.2],j%2?0x733324:0xaf612c,-s*.31,-.39);
  }
  // Thick folded ears and narrow inner cartilage.
  curve([[.4,.152,-.079],[.676,.259,-.319],[.897,.44,-.662],[.913,.499,-.832]],[.109,.168,.106,.002],towardsTips,.5);
  curve([[.499,.182,-.116],[.711,.316,-.35],[.876,.441,-.675]],[.025,.077,.003],0x4c1220,.5);
  curve([[.437,.209,-.088],[.619,.397,-.367],[.833,.506,-.598],[.911,.501,-.81]],[.033,.063,.031,.001],horn);
  // Brow, lower orbit, folded tear duct and ridged zygomatic arch.
  curve([[.104,.237,.657],[.269,.283,.593],[.413,.323,.444],[.566,.409,.183],[.653,.492,-.182]],
    [.009,.095,.115,.095,.001],(u,v)=>shade(0x601321,0xe15822,.37+.39*u+.19*cos(3*v*tau)),.82,13,24);
  curve([[.218,.177,.587],[.367,.236,.541],[.516,.299,.379],[.623,.347,.09],[.745,.471,-.254]],
    [.012,.039,.045,.029,.001],(u,v)=>shade(0x922e13,0xffcc62,.47+.31*u+.14*cos(tau*v)));
  curve([[.234,.101,.622],[.339,.05,.583],[.495,.042,.412],[.566,.148,.212],[.644,.168,-.039]],
    [.01,.032,.046,.052,.002],towardsTips);
  curve([[.323,.049,.559],[.429,.01,.479],[.583,.063,.25],[.732,.142,-.185]],
    [.012,.035,.072,.002],horn);
  skull.finish=3;
  for(let j=0;j<5;j++)for(let k=0;k<4;k++){
    const z=.31-.112*k+.022*j, y=.26-j*.109, w=.532-.018*(j-2)**2+.036*sin(k*.81);
    curve([[w-.107,y,z+.146],[w+.012,y,z],[w+.062,y+.015,z-.093],[w+.112,y+.05-j*.027,z-.235]],
      [.008,.087,.06,.001],(u,v)=>shade(0x72131c,k%3?0xeb4521:0xe78426,.19+.81*u*u),.74,8,10);
  }
  skull.finish=0;
  // Nostril funnel with a shadowed well and a lifted outer rim.
  skull.grid(12,40,(u,v)=>{
    const a=v*tau,r=.55+.95*u;
    const x=.186+.08*r*cos(a),z=1.267+.092*r*sin(a)-.029*r*cos(a);
    const y=.178+.081*sin(PI*u)-.088*u*u-.53*(z-1.267)-.49*(x-.186);
    skull.vertex(V(x*s,y,z),shade(0x140c13,0xcd6335,smooth(.22,.69,u)*(.78+.21*cos(a))));
  });
  // Close the well on the same tilted plane as the raised inner rim.
  skull.grid(4,40,(u,v)=>{
    const a=v*tau, x=.186+.049*u*cos(a),z=1.267+.057*u*sin(a)-.018*u*cos(a);
    const y=.209-.53*(z-1.267)-.49*(x-.186);
    skull.vertex(V(x*s,y,z),shade(0x08040a,0x261018,u*u));
  });
  for(let j=0;j<6;j++){
    const z=.697+.082*j,w=.302+.014*cos(j*1.15);
    curve([[w-.075,.013,z+.052],[w,.018,z],[w+.008,-.04,z-.041],[w-.02,-.094,z-.082]],
      [.001,.041,.038,.002],(u,v)=>shade(0x922a1e,0xfab65b,.15+.68*u*u),.74,8,10);
  }
  curve([[.0,-.136,1.45],[.222,-.114,1.363],[.302,-.118,1.235],[.283,-.141,.889],[.325,-.14,.641],[.456,-.081,.423],[.566,-.037,.162]],
    [.028,.046,.046,.043,.034,.031,.001],(u,v)=>shade(0x8a3524,0xe6a762,.55+.22*cos(tau*v)),1,10,32);
  for(let k=0;k<6;k++){
    const z=1.207-k*.113,x=.271+.01*cos(k)+.033*(k>3);
    const size=k===1?1.08:.49+.16*sin(k);
    curve([[x,-.125,z],[x+.017,-.176-.072*size,z-.018],[x+.008,-.175-.16*size,z-.067*size]],
      [.055*size,.036*size,.001],(u,v)=>shade(0x925231,0xffebc5,smooth(0,.7,u)),1,9,10);
  }
  jaw.stroke([[s*.284,-.3,.913],[s*.312,-.193,.945],[s*.31,-.132,.923]],[.039,.024,.001],cream);
}

// Coarse locks give the mane volume at a distance. Fine guard hairs
// silhouette against the moon, each following its parent lock's wake.
function groom(mesh,points,radii,seed,width,amount=6){
  mesh.finish=2;mesh.flow=.2+seed%8;
  const tip=shade(0xda531b,0xffce6f,.5+.49*sin(seed*31));
  const root=shade(0x320c1a,0x8c2512,.54+.4*sin(seed*17.2));
  mesh.stroke(points,radii,(u,v)=>shade(root,tip,pow(u,1.23)*(.65+.25*sin(16*v+seed))),width,8,19);
  for(let k=0;k<amount;k++){
    const a=k*2.4+seed,phase=cos(seed*7+k*9.1),spread=.8+.52*sin(a*5);
    const strand=points.map(([x,y,z],j)=>{
      const u=j/(points.length-1),r=radii[j]*spread+.088*u*u;
      return [x+r*cos(a+u*.76),y+r*sin(a+.77*u)+.1*phase*u*u,z-(.155+.156*phase)*u*u];
    });
    mesh.stroke(strand,radii.map((r,j)=>j===radii.length-1?.0002:.004+.004*cos(a)**2),
      (u,v)=>shade(root,tip,(.24+.69*u)*(.7+.28*sin(a*2.91))),.92,3,13);
  }
  mesh.flow=0;
}

export function face(material){
  const head=new T.Group(),skull=new Surface(),jaw=new Surface(),mane=new Surface(),blinkers=[];
  muzzle(skull,jaw);
  for(const s of [-1,1]){
    blinkers.push(socket(head,skull,s));
    ornaments(skull,jaw,s);
    for(let j=0;j<6;j++){
      const d=j/5;
      groom(jaw,[[s*.108*d,-.269,1.166-.19*d],[s*(.054+.16*d),-.473,1.13-.25*d],
       [s*(.094+.192*d),-.657,.921-.3*d],[s*(.145+.215*d),-.745,.72-.39*d],
       [s*(.145+.258*d),-.766-.184*sin(j*4),.415-.56*d]],[.028,.062,.054,.029,.001],j*1.231+20,.61,4);
    }
    for(let k=0;k<2;k++){
      mane.finish=1;mane.flow=10+k*.92+.22*s;
      mane.stroke([[.286*s,-.069,1.177],[.477*s,-.048,1.224],[.835*s,-.071-k*.134,1.208],
        [s*1.23,.07-k*.33,.932],[s*1.378,.08-k*.489,.396],[s*1.428,-.064-k*.467,-.244],
        [s*1.535,-.32-k*.24,-.825],[s*1.708,-.31-k*.367,-1.48+k*.574],[s*1.89,.018-k*.69,-1.881+k*.63]],
        [.046,.029,.02,.016,.014,.011,.009,.007,.001].map(r=>r*(k?.62:1)),(u,v)=>shade(0x93381c,0xffdf8b,.38+.58*sin(u*PI*.78)),1,7,45);
    }
  }
  for(let j=0;j<53;j++){
    const a=(j/52-.5)*5.13, s=sin(a),c=cos(a),k=.5+.5*sin(j*19.23),w=sin(j*73.71);
    const r=.54+.111*k, base=.09+.109*w;
    groom(mane,[[.41*s,.433*c,base],[r*s,r*c,-.275+.073*w],[(r+.181)*s,(r+.142)*c,-.578],
      [(.78+.145*k)*s+.049*w,(.675+.15*k)*c,-.963],
      [(.66+.157*k)*s+.061*w,(.582+.184*k)*c,-1.386-.23*k],
      [(.594+.284*k)*s+.086*w,(.507+.152*k)*c+.17*w,-1.728-.465*k-.16*w]],
      [.036,.089,.108,.088,.047,.001],1+j*.857,.62,7);
  }
  const lower=jaw.mesh(material);
  head.add(skull.mesh(material),mane.mesh(material),lower);
  head.userData.animate=(t,pleasure,call,turn)=>{
    const blink=Math.max(pleasure*.96,pow(Math.max(0,sin(t*1.36+.4)),175));
    blinkers.forEach(update=>update(blink));
    lower.rotation.x=.017+.015*sin(t*2.83)+call*.139;
  };
  return head;
}
export function foot(material,side,rear){
  const p=new Surface(),s=side;
  const z=rear?-.02:.19;
  p.finish=7;
  p.oval([.31*s,-.175,0],[.221,.226,.319],ember);
  p.stroke([[.31*s,-.103,0],[.565*s,-.247,-.11],[.774*s,-.27,-.43],[.762*s,-.474,-.149],
    [.732*s,-.593,z]],[.195,.18,.108,.142,.081],(u,v)=>shade(0x561229,0xd84316,.33+.23*sin(13*u)+.27*cos(tau*v)),1,18,32);
  p.finish=3;
  p.stroke([[.597*s,-.25,-.195],[.788*s,-.22,-.412],[.882*s,-.187,-.778]],
    [.048,.11,.002],towardsTips);
  for(let j=0;j<3;j++){
    p.stroke([[s*.682,-.29,-.35],[s*(.83+j*.027),-.33-.035*j,-.50],
      [s*(.88+j*.052),-.24-.074*j,-.83+j*.059]],[.044,.065,.002],towardsTips,.78);
  }
  p.finish=7;
  p.oval([.724*s,-.602,z],[.173,.106,.136],0xb7401c);
  // Splayed digits flex independently around a raised central knuckle.
  for(let i=-1;i<=1;i++){
    const x=(.731+.096*i)*s, spread=i*s, reach=z+.217-.052*abs(i);
    const bend=-.725+.032*i+.029*Number(rear);
    p.finish=3;
    p.stroke([[x,-.59,z],[x+.037*spread,-.624,reach-.103],
      [x+.067*spread,bend+.036,reach],[x+.078*spread,bend-.016,reach+.012]],
      [.059,.053,.044,.031],(u,v)=>shade(0x722016,0xffad49,.23+.37*u+.23*cos(18*u)+.12*sin(v*tau)),1,10,19);
    p.finish=1;
    p.stroke([[x+.067*spread,bend+.018,reach],[x+.083*spread,bend-.059,reach+.034],
      [x+.092*spread,bend-.139,reach-.003],[x+.081*spread,bend-.174,reach-.084]],
      [.041,.034,.019,.001],(u,v)=>shade(0x381921,cream,.08+.84*u+.12*cos(tau*v)),.78,10,16);
  }
  return p.mesh(material);
}
