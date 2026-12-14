import * as T from '../vendor/three.module.min.js';
import {Surface,V,shade,tau} from './form.js';

const ember=0xc43023, dark=0x4a1323, gold=0xf5a243, cream=0xffdc98;
const towardsTips=(u,v)=>shade(0x9a2920,0xffc559,Math.pow(u,.7)*(.79+.2*Math.sin(v*tau)));
const horn=(u,v)=>shade(0x99542d,0xffedc2,Math.min(1,.16+u*1.52)*(.87+.1*Math.cos(7*v*tau)));
export function face(material) {
  const head=new T.Group(), skull=new Surface(), jaw=new Surface(), eyes=new Surface(), sparks=new Surface();
  const whiskers=[];
  skull.oval([0,.01,0],[.54,.52,.67],ember);
  skull.oval([0,.03,.39],[.424,.365,.49],0xe04926);
  skull.oval([0,-.066,.78],[.365,.24,.47],ember);
  skull.oval([0,.018,1.074],[.39,.22,.258],0x812335);
  skull.oval([0,-.212,.762],[.396,.076,.55],0x3a1222);
  jaw.oval([0,-.284,.663],[.372,.125,.56],0xf4ad66);
  jaw.oval([0,-.255,.99],[.349,.107,.257],cream);
  for(let s of [-1,1]){
    // Antlers branch backwards from a raised crown.
    skull.stroke([[s*.3,.33,-.22],[s*.49,.711,-.42],[s*.54,.90,-.78],[s*.74,1.04,-1.1],[s*.79,1.45,-1.24]],
      [.109,.075,.058,.036,.002],horn,1,12,23);
    skull.stroke([[s*.52,.79,-.62],[s*.72,.84,-.68],[s*.99,1.21,-.68]], [.061,.047,.001],horn);
    skull.stroke([[s*.57,.94,-.85],[s*.51,1.13,-.93],[s*.52,1.34,-1.02]],[.052,.035,.001],horn);
    skull.stroke([[s*.39,.18,-.16],[s*.72,.36,-.49],[s*.82,.53,-.81]],[.089,.15,.002],ember,.57);
    skull.stroke([[s*.46,.2,-.14],[s*.72,.36,-.47],[s*.81,.49,-.72]],[.04,.075,.002],gold,.36);
    // Temple and cheek plates merge into a swept mane.
    skull.oval([s*.34,-.082,.16],[.226,.326,.374],0xaf2227,0,-.18);
    for(let i=0;i<6;i++){
      const h=.30-i*.119;
      skull.stroke([[s*.38,h,.32],[s*.53,h+.03,.08],[s*(.68+.03*Math.sin(i)),h+.04,-.21],
        [s*(.79+.06*Math.cos(i)),h+.21-i*.085,-.55]],
        [.088,.107,.079,.002],i%2?towardsTips:ember,.84,9);
    }
    // An inset socket, a lid line and a separate blinking iris.
    skull.oval([s*.38,.143,.405],[.174,.151,.188],dark,-s*.17);
    eyes.oval([s*.427,.148,.475],[.124,.105,.128],0xffb52e);
    eyes.oval([s*.473,.146,.552],[.055,.084,.051],0x210d22);
    sparks.oval([s*.456,.183,.598],[.024,.026,.018],0xfffbee);
    skull.stroke([[s*.16,.235,.64],[s*.34,.307,.51],[s*.53,.399,.25],[s*.67,.55,-.16]],
      [.038,.121,.086,.002],towardsTips,.75);
    skull.stroke([[s*.23,.206,.629],[s*.385,.282,.55],[s*.59,.365,.27]],
      [.029,.043,.002],cream);
    skull.stroke([[s*.32,.061,.61],[s*.49,.033,.43],[s*.555,.13,.24]],
      [.018,.032,.003],gold);
    // Upper lip curls upward at the corners. The nostril slopes forward.
    skull.oval([s*.205,.107,1.163],[.157,.106,.146],0xe36932);
    skull.oval([s*.201,.159,1.235],[.077,.047,.081],0x311524,0,.4);
    skull.stroke([[0,-.147,1.255],[s*.30,-.15,1.157],[s*.38,-.147,.867],
      [s*.376,-.12,.59],[s*.50,-.085,.315]], [.036,.053,.045,.031,.009],cream);
    skull.stroke([[s*.32,-.15,.968],[s*.328,-.245,.937],[s*.289,-.338,.872]],
      [.055,.041,.002],0xfff3d1);
    jaw.stroke([[s*.286,-.25,.76],[s*.31,-.14,.824]],[.046,.001],cream);
    for(let k=0;k<5;k++){
      jaw.stroke([[s*.046*k,-.308,.941],[s*(.1+.048*k),-.49,.975-.08*k],
        [s*(.2+.046*k),-.694+.032*k,.6-.089*k],[s*.36,-.802+.024*k,.4-.1*k]],
        [.038,.059,.042,.001],towardsTips);
    }
    for(let k=0;k<2;k++){
      const strand=new Surface();
      strand.stroke([[.32*s,-.099,.997],[.69*s,-.057-k*.064,1.01],[1.04*s,.146-k*.224,.795],
        [s*1.18,.174-k*.289,.27],[s*1.29,-.15-k*.36,-.36],[s*(1.56-.20*k),-.119-k*.34,-.98],
        [s*1.63,.028-k*.28,-1.245]],[.029,.026,.022,.018,.014,.011,.002],
        k?0xf49139:0xffdf8a,1,7,44);
      const mesh=strand.mesh(material);
      whiskers.push(mesh);head.add(mesh);
    }
  }
  // Combed crest with separately curved gold guard hairs.
  for(let j=0;j<39;j++){
    const a=(j/38-.5)*4.25,s=Math.sin(a),c=Math.cos(a),k=.5+.5*Math.sin(j*19.23);
    const r=.5+.134*k;
    skull.stroke([[.336*s,.399*c,-.03],[r*s,r*c,-.33],[(r+.143)*s,(r+.125)*c,-.605],
      [(.752+.12*k)*s+.06*Math.cos(j),(.627+.152*k)*c,-1.07],
      [.74*s,.54*c+.14*Math.sin(3*j),-1.35-.33*k]],
      [.042,.107,.094,.062,.001],j%4?towardsTips:gold,.62,7,18);
  }
  for(let j=0;j<4;j++){
    skull.oval([0,.484-j*.052,.04+j*.131],[.133-j*.02,.054,.148],j===0?gold:0xf06d28,0,.33);
  }
  const lower=jaw.mesh(material),iris=eyes.mesh(material);
  const sparkle=sparks.mesh(new T.MeshBasicMaterial({vertexColors:true}));
  head.add(skull.mesh(material),lower,iris,sparkle);
  head.userData.animate=(t,pleasure,call,turn)=>{
    const blink=Math.max(pleasure*.87,Math.pow(Math.max(0,Math.sin(t*1.36+.4)),175));
    for(const m of [iris,sparkle]){
      m.scale.y=1-blink*.98;
      m.position.y=.144*blink;
    }
    lower.rotation.x=.029+.019*Math.sin(t*2.8)+call*.174;
    whiskers.forEach((w,i)=>{
      w.rotation.x=.075*Math.sin(2.55*t+i*2)-turn*.065;
      w.rotation.z=.097*Math.sin(t*2.03+i*.39)+pleasure*(i<2?-.17:.17);
    });
  };
  return head;
}

export function foot(material,side,rear){
  const p=new Surface(),s=side;
  const z=rear?-.02:.19;
  p.oval([.31*s,-.175,0],[.221,.226,.319],ember);
  p.stroke([[.31*s,-.103,0],[.565*s,-.247,-.11],[.774*s,-.27,-.43],[.762*s,-.474,-.149],
    [.732*s,-.593,z]],[.195,.174,.122,.118,.099],ember,1,12,20);
  p.stroke([[.597*s,-.25,-.195],[.788*s,-.22,-.412],[.882*s,-.187,-.778]],
    [.048,.11,.002],towardsTips);
  for(let j=0;j<3;j++){
    p.stroke([[s*.682,-.29,-.35],[s*(.83+j*.027),-.33-.035*j,-.50],
      [s*(.88+j*.052),-.24-.074*j,-.83+j*.059]],[.044,.065,.002],towardsTips,.78);
  }
  p.oval([.724*s,-.602,z],[.173,.106,.136],0xe67229);
  for(let i=-1;i<=1;i++){
    const x=(.731+.109*i)*s;
    p.stroke([[x,-.593,z],[x+s*.034*i,-.659,z+.126],[x+.06*i*s,-.736,z+.155]],
      [.052,.049,.022],gold);
    p.stroke([[x+s*.054*i,-.699,z+.154],[x+.07*i*s,-.789,z+.145],[x+.059*i*s,-.849,z+.076]],
      [.036,.023,.001],cream);
  }
  return p.mesh(material);
}
