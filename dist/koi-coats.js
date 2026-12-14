import {colourAt} from './material-colour.js';

// Ground, pattern and secondary pigment. Dark-ground Utsuri and Showa wrap
// across the flanks. Sanke and Bekko have smaller sumi marks along the back.
const ivory='#fff9e9', red='#f33d19', ink='#161728', gold='#ffc02c';
const varieties=[
  {name:'Kohaku', ground:ivory, patch:red},
  {name:'Sanke', ground:ivory, patch:red, flecks:ink},
  {name:'Showa', ground:ink, patch:ivory, overlay:red, wrap:true},
  {name:'Tancho', ground:ivory, crown:red},
  {name:'Shiro Utsuri', ground:ink, patch:ivory, wrap:true},
  {name:'Ki Utsuri', ground:ink, patch:gold, wrap:true},
  {name:'Hi Utsuri', ground:ink, patch:'#ff5424', wrap:true},
  {name:'Shiro Bekko', ground:ivory, flecks:ink},
  {name:'Asagi', ground:'#9fc7e5', net:'#294364', edge:'#fb6333'},
  {name:'Shusui', ground:'#c2deef', dorsal:'#21345e', edge:red},
  {name:'Ochiba', ground:'#819bb2', patch:'#bd6b2e', net:'#394456'},
  {name:'Kujaku', ground:'#f6f2ea', patch:'#ff6620', net:'#3b3547', metallic:true},
  {name:'Aka Matsuba', ground:'#ff592c', net:'#712229'},
  {name:'Yamabuki Ogon', ground:'#ffcb30', metallic:true},
  {name:'Hariwake', ground:'#fffcf1', patch:gold, metallic:true},
  {name:'Tancho Sanke', ground:ivory, crown:red, flecks:ink}
];

// A shuffled deck belongs to one simulation, including its recorded brush
// seed. A new school covers the full range before repeating a variety.
export function makeCoats(){
  let deck=[],last;
  return {
    choose(random){
      if(!deck.length){
        deck=varieties.slice();
        for(let i=deck.length-1;i>0;i--){
          const j=Math.floor(random()*(i+1));
          [deck[i],deck[j]]=[deck[j],deck[i]];
        }
        if(deck.at(-1)===last)deck.unshift(deck.pop());
      }
      last=deck.pop();
      return last;
    },
    reset(){deck=[];last=null;}
  };
}

// Generate stable, asymmetric scalloped boundaries in fish-local coordinates.
// The renderer positions each patch on the moving spine as the tail turns.
function blotch(random,u,y,w,h,pigment){
  const path=new Path2D();
  const angle=(random()-.5)*1.15;
  const tilt=Math.sin(angle), forward=Math.cos(angle);
  const points=[];
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8, r=.66+random()*.58;
    const x=w*r*Math.cos(a), v=h*r*Math.sin(a);
    points.push([x*forward-v*tilt,x*tilt+v*forward]);
  }
  const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  path.moveTo(...mid(points.at(-1),points[0]));
  points.forEach((p,i)=>path.quadraticCurveTo(...p,...mid(p,points[(i+1)%16])));
  path.closePath();
  return {path,u,y,pigment};
}

export function markKoi(b,random,coats){
  const custom=!!b.tint;
  const coat=custom?{patch:true,wrap:random()<.4}:coats.choose(random);
  b.coat=coat;
  b.marks=[];
  if(coat.patch){
    const count=2+Math.floor(random()*3);
    for(let i=0;i<count;i++){
      const u=.13+i*.68/(count-1)+(random()-.5)*.09;
      const side=(random()-.5)*(coat.wrap?2:5);
      const w=(8.7/count+.55)*(.86+.32*random());
      b.marks.push(blotch(random,u,side,w,coat.wrap?7:3+random()*2.7,1));
    }
  }
  if(custom||coat.flecks||coat.overlay){
    const n=coat.flecks?5:3;
    for(let i=0;i<n;i++){
      const u=(coat.flecks ? .3 : .11)+i*.58/n+random()*.12;
      const r=(coat.flecks?1.25:2.55)*(.8+random()*.58);
      b.marks.push(blotch(random,u,(random()-.5)*5,r,r*1.25,2));
    }
  }
  b.crownSize=2.4+random()*.9;
  b.gleam=random()*Math.PI*2;
}

function hex(value){
  return '#'+(value&0xffffff).toString(16).padStart(6,'0');
}
export function koiColours(b){
  const {tint,coat}=b;
  if(!tint)return [coat.ground,coat.patch,coat.overlay||coat.flecks];
  if(typeof tint==='number')return [hex(tint),hex(tint),hex(tint)];
  const {palette,offset}=tint;
  const stops=palette.colours.length;
  const swatch=i=>hex(colourAt(palette,offset+i));
  return [swatch(0),swatch(Math.round(stops/3)),swatch(Math.round(stops*2/3))];
}

export function drawCoat(ctx,b,bend,colours){
  const coat=b.coat;
  ctx.fillStyle=colours[0];
  ctx.fillRect(-14,-25,29,50);
  if(coat.edge){
    ctx.fillStyle=coat.edge;
    for(const side of [-1,1]){
      ctx.beginPath();ctx.ellipse(4,side*5.1,7.5,1.55,0,0,Math.PI*2);ctx.fill();
    }
  }
  for(const mark of b.marks){
    ctx.save();
    ctx.translate(13-mark.u*25,bend(mark.u)+mark.y);
    ctx.fillStyle=colours[mark.pigment];
    ctx.fill(mark.path);
    if(b.tint){
      ctx.strokeStyle='#00000038';ctx.lineWidth=.44;ctx.stroke(mark.path);
    }
    ctx.restore();
  }
  if(coat.crown){
    ctx.fillStyle=coat.crown;
    ctx.beginPath();ctx.arc(7.7,0,b.crownSize,0,Math.PI*2);ctx.fill();
  }
  // A clear forehead gives way to staggered rows of scales behind the gills.
  const shusui=!!coat.dorsal;
  const rows=shusui?2:3;
  ctx.lineWidth=coat.net ? .57 : .36;
  for(let row=0;row<rows;row++){
    ctx.beginPath();
    for(let j=0;j<8;j++){
      const u=.33+j*.072+(row%2)*.035;
      const x=13-25*u,y=bend(u)+(row-(rows-1)*.5)*2.12;
      if(shusui){
        ctx.moveTo(x+1,y);ctx.ellipse(x,y,1,.85,0,0,Math.PI*2);
      }else{
        ctx.moveTo(x,y-1.16);ctx.quadraticCurveTo(x-2.18,y,x,y+1.16);
      }
    }
    if(shusui){ctx.fillStyle=coat.dorsal;ctx.fill();}
    else {ctx.strokeStyle=coat.net||'#ffffff42';ctx.stroke();}
  }
  const shine=ctx.createLinearGradient(0,-6,0,6);
  const ridge=.4+.095*Math.sin(b.gleam+b.beat*.37);
  shine.addColorStop(0,'#00000066');
  shine.addColorStop(ridge,coat.metallic?'#ffffffbb':'#ffffff26');
  shine.addColorStop(.68,'#ffffff00');
  shine.addColorStop(1,'#00000070');
  ctx.fillStyle=shine;ctx.fillRect(-14,-25,29,50);
}
