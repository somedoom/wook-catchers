// Bell surface adapted from Holtsetio's Aurelia (MIT), src/medusaBellFormula.js.
// Each arm is swept along its own moving chain in screen space.
import {strokePhase, bellMeridian, marginLength} from './chumbii-wake.js';
const tau = Math.PI * 2;
const {sin, cos, max, min} = Math;
const clamp = x => max(0, min(1, x));

function smooth(a,b,t){
  const x=clamp((t-a)/(b-a));
  return x*x*(3-2*x);
}
export function bellProfile(swim,z,bank=0) {
  return bellMeridian(strokePhase(swim),z,bank);
}

export function bellVertex(pet,u,a) {
  const z=u*(1+marginLength);
  const phase=strokePhase(pet.swim);
  const ripple=.08*sin(2*a+phase)+.045*sin(3*a-phase);
  const lag=.13*sin(a+phase)+.055*sin(5*a-phase);
  const profile=bellMeridian(phase,z,(pet.bellBank ?? 0)*cos(a),ripple,lag);
  const radial=pet.r*profile.radius*(1+.018*u*u*cos(16*a+.22*sin(3*a+phase)));
  return [radial*cos(a),-pet.r*profile.height+pet.pitch*radial*sin(a)];
}

export function frontRimDepth(pet) {
  let depth=-pet.r;
  for(let i=0;i<48;i++) depth=max(depth,bellVertex(pet,1,tau*i/48)[1]);
  return depth+.02*pet.r;
}

function veil(ctx, pet, arm, index, light) {
  const nodes = arm.nodes;
  const ribbon = arm.frond!==undefined;
  // Ribbons and threads keep their own pigment even when the rim changes.
  const edgeTone = ribbon ? 'curlEdge' : 'threadEdge';
  const pearlTone = ribbon ? 'curlPearl' : 'threadPearl';
  const strips = ribbon ? 5 : 1;
  const last = nodes.length - 1;
  const steps = last * (ribbon ? 5 : 2);
  const downX=-sin(pet.angle), downY=cos(pet.angle);
  const depthOf=(x,y)=>(x-pet.x)*downX+(y-pet.y)*downY;
  const rootDepth=depthOf(nodes[0].x,nodes[0].y);
  function outsideSkirt(x,y,minDepth) {
    const push=max(0,minDepth-depthOf(x,y));
    return [x+push*downX,y+push*downY];
  }
  const edges = Array.from({length: strips + 1}, () => []);
  for (let i = 0; i <= steps; i++) {
    const f = i / steps, j = min(last - 1, Math.floor(f * last));
    const t = f * last - j;
    const a = nodes[max(0,j-1)], b = nodes[j], c = nodes[j+1], d = nodes[min(last,j+2)];
    const pos = key => .5*((2*b[key])+(-a[key]+c[key])*t+
      (2*a[key]-5*b[key]+4*c[key]-d[key])*t*t+
      (-a[key]+3*b[key]-3*c[key]+d[key])*t*t*t);
    const x = pos('x'), y = pos('y');
    const length = Math.hypot(c.x-b.x,c.y-b.y) || 1;
    const nx = -(c.y-b.y)/length, ny = (c.x-b.x)/length;
    const tip = clamp((f-.64)/.36);
    const twist = index + pet.roll + f*7.8 - .65*pet.age + .32*f*sin(f*9-pet.age*.94+index) + tip*tip*(3.4+2.6*(arm.frond?.bend ?? 0));
    const ruffle = sin(58*f + index - pet.age*1.5);
    const width = pet.r * (ribbon ? .19 : arm.outer ? .014 : .018) * (ribbon ? 1-.67*tip : 1-.93*f) * (.86 + .14*ruffle);
    for(let k=0;k<=strips;k++){
      const across = 2*k/strips-1;
      const offset = width * (across*(.47+.5*cos(twist)) + .4*sin(twist+across*2.8) + .32*ruffle*across*across);
      const px=x+nx*offset, py=y+ny*offset;
      const minDepth=rootDepth+(pet.rimDepth-rootDepth)*smooth(0,.23,f);
      const clearance = ribbon ? minDepth : rootDepth+(pet.rimDepth-rootDepth)*smooth(0,.10,f);
      const acrossBell=Math.abs((px-pet.x)*downY-(py-pet.y)*downX);
      const outside=max(0,acrossBell-pet.span*1.06);
      const drop=3*outside*outside/(outside+.32*pet.r);
      edges[k].push(outsideSkirt(px,py,clearance-drop));
    }
  }
  if (pet.spinLight>.001) {
    const path=edges[strips];
    const wave=pet.spinProgress*(ribbon?2.19:1.83)-(ribbon?.66:.68)+.06*sin(index*2.39);
    ctx.save();ctx.globalCompositeOperation='screen';
    ctx.strokeStyle=pet.tintShade(.52,.83,edgeTone);
    ctx.lineWidth=ribbon?1.1:.48;
    for(let j=1;j<path.length;j++){
      ctx.globalAlpha=pet.spinLight*(1-smooth(0,.21,Math.abs(j/steps-wave)));
      ctx.beginPath();ctx.moveTo(...path[j-1]);ctx.lineTo(...path[j]);ctx.stroke();
    }
    ctx.restore();
  }
  for(let k=0;k<strips;k++){
    const edge=edges[k],other=edges[k+1];
    const gradient=ctx.createLinearGradient(nodes[0].x,nodes[0].y,nodes[last].x+.01,nodes[last].y+.01);
    gradient.addColorStop(0,pet.tintShade(arm.outer?.62:.41,arm.outer?.38:.52,ribbon ? pearlTone : edgeTone));
    const midTone = ribbon ? (k<2 ? "curlShade" : "curl") : edgeTone;
    gradient.addColorStop(.46,pet.tintShade(arm.outer?.48:.12+k*.04,arm.outer?.32:.43+.15*light,midTone));
    gradient.addColorStop(1,pet.tintShade(.28,.22,pearlTone));
    ctx.beginPath();ctx.moveTo(...edge[0]);
    for(const p of edge)ctx.lineTo(...p);
    for(let i=other.length-1;i>=0;i--)ctx.lineTo(...other[i]);
    ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
    ctx.beginPath();ctx.moveTo(...edge[0]);for(const p of edge)ctx.lineTo(...p);
    ctx.lineWidth=ribbon?.24:arm.outer?.23:.32;ctx.strokeStyle=gradient;ctx.stroke();
    if (ribbon && k===strips-1) {
      ctx.beginPath();ctx.moveTo(...other[0]);
      for (const p of other) ctx.lineTo(...p);
      ctx.lineWidth=.46;ctx.strokeStyle=pet.tintShade(.34,.52,edgeTone);ctx.stroke();
    }
  }
  if (ribbon) {
    // Short, cupped lips share an edge with the moving oral ribbon.
    const hem = edges[strips];
    for (let lobe=0; lobe<3; lobe++) {
      const start = Math.ceil(.24*steps) + lobe*5;
      const length = 9 + (lobe+Math.round(index))%4;
      const lip = [], ridge = [], seam = hem.slice(start,start+length+1);
      for (let j=0; j<=length; j++) {
        const f=j/length, h=hem[start+j], next=hem[start+j+1];
        const dx=next[0]-h[0], dy=next[1]-h[1], len=Math.hypot(dx,dy)||1;
        const gap=(depthOf(...h)-pet.rimDepth)/pet.r;
        const along=smooth(.24,.88,(start+j)/steps);
        const held=arm.frond.fold+(arm.frond.tipFold-arm.frond.fold)*along;
        const pressure=.82*held+.18*clamp(pet.wake.at(gap)*.65);
        const wave=sin(f*16+index+lobe);
        const swell=sin(Math.PI*f)**.8*smooth(0,.3,gap);
        const direction=cos(index+pet.roll+.9*lobe+.5*wave);
        const width=pet.r*(.18+.08*cos(index+lobe))*swell;
        const span=width*(1-.75*pressure);
        const sweep=width*.62*pressure;
        lip.push(outsideSkirt(h[0]+(-dy*direction*span+dx*.30*wave*width)/len+downX*sweep,
          h[1]+(dx*direction*span+dy*.30*wave*width)/len+downY*sweep,pet.rimDepth));
        ridge.push(outsideSkirt(h[0]-dy*span*(.26*direction+.13)/len,
          h[1]+dx*span*(.26*direction+.13)/len,pet.rimDepth));
      }
      for (let j=0;j<length;j++) {
        const angle=j/length*16+index+lobe;
        const face=cos(angle)*.5+.5;
        for (const [inside,outside,pigment] of [[seam,ridge,'curlShade'],[ridge,lip,'curl']]) {
          ctx.beginPath();ctx.moveTo(...inside[j]);ctx.lineTo(...inside[j+1]);
          ctx.lineTo(...outside[j+1]);ctx.lineTo(...outside[j]);ctx.closePath();
          ctx.fillStyle=pet.tintShade(.19+.24*face,.48,pigment);ctx.fill();
        }
      }
      ctx.beginPath();ctx.moveTo(...lip[0]);for(const p of lip)ctx.lineTo(...p);
      ctx.lineWidth=.42;ctx.strokeStyle=pet.tintShade(.4,.77,edgeTone);ctx.stroke();
      if (pet.burst) {
        ctx.save();ctx.globalAlpha=pet.burst.power*smooth(.45,.88,pet.burst.travel);
        ctx.lineWidth=.9;ctx.strokeStyle=pet.burst.css;ctx.stroke();ctx.restore();
      }
    }
  }
}

export function drawTissue(ctx, pet) {
  const phase=pet.swim*tau, time=pet.age;
  const light=.5+.5*cos(phase);
  for (const [i,arm] of pet.arms.entries())
    if (arm.mouthAzimuth===undefined) veil(ctx,pet,arm,i,light);
  ctx.save();ctx.translate(pet.x,pet.y);ctx.rotate(pet.angle);
  const r=pet.r;
  const vertex=(u,a)=>bellVertex(pet,u,a);
  function curved(start,end,steps,point) {
    for(let i=0;i<=steps;i++){
      const p=point(start+(end-start)*i/steps);
      if(i===0)ctx.moveTo(...p);else ctx.lineTo(...p);
    }
  }
  // Paint the two walls separately. The far wall stays visible through
  // the front, including the four folded gonads inside the bell.
  function wall(front) {
    const start=front?0:Math.PI;
    for(let row=0;row<30;row++){
      const u=row/30, v=(row+1)/30;
      ctx.beginPath();curved(start,start+Math.PI,64,a=>vertex(u,a));
      for(let i=64;i>=0;i--)ctx.lineTo(...vertex(v,start+i*Math.PI/64));
      ctx.closePath();
      const edge=Math.pow(v,4), crown=(1-u)**4;
      const colour=ctx.createLinearGradient(-1.55*r,0,1.55*r,0);
      const alpha=(front?.43:.22)+edge*.2;
      colour.addColorStop(0,pet.tintShade(.21,alpha));
      colour.addColorStop(.22,pet.tintShade(.31,.32+crown*.29));
      colour.addColorStop(.54,pet.tintShade(0,.18+edge*.22,front?"bell":"underside"));
      colour.addColorStop(.79,pet.tintShade(.16,.31));
      colour.addColorStop(1,pet.tintShade(.36,.55));
      ctx.fillStyle=colour;ctx.fill();
      if (front && pet.burst) {
        const band=1-smooth(0,.55,Math.abs(v-1.32*pet.burst.travel));
        ctx.save();ctx.globalCompositeOperation='screen';
        ctx.globalAlpha=.88*pet.burst.power*band;ctx.fillStyle=pet.burst.css;ctx.fill();ctx.restore();
      }
    }
    ctx.beginPath();curved(start,start+Math.PI,100,a=>vertex(1,a));
    ctx.lineWidth=front?.9:.53;ctx.strokeStyle=pet.tintShade(front?.28:.16,.9,"rim");ctx.stroke();
  }
  wall(false);
  // Place the mouth roots between the transparent walls of the bell.
  ctx.save();ctx.rotate(-pet.angle);ctx.translate(-pet.x,-pet.y);
  const arms = pet.arms.filter(arm=>arm.mouthAzimuth!==undefined)
    .sort((a,b)=>sin(a.mouthAzimuth+pet.roll)-sin(b.mouthAzimuth+pet.roll));
  for (const arm of arms) veil(ctx,pet,arm,arm.mouthAzimuth,light);
  ctx.restore();
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2+time*.13+pet.roll;
    ctx.save();ctx.translate(r*.34*cos(a),r*(-.32+.17*sin(a)));
    ctx.rotate(.33*sin(a));ctx.scale(1,.55);
    ctx.beginPath();ctx.ellipse(0,0,r*.22,r*.23,a,.65,tau-.65);
    ctx.strokeStyle=pet.tintShade(.21,.79,"fold");ctx.lineWidth=r*.089;ctx.stroke();ctx.restore();
  }
  wall(true);
  // A luminous band travels into the rim with the contraction.
  ctx.beginPath();curved(0,Math.PI,96,a=>vertex(.97,a));
  ctx.lineWidth=r*.062;
  ctx.strokeStyle=pet.tintShade(.68,.57*Math.pow(.5+.5*cos(phase-1.5),5),"rim");
  ctx.stroke();
  for(let k=0;k<48;k++){
    const a=(k+.5)*Math.PI/48;
    ctx.beginPath();curved(.07,1,20,u=>vertex(u,a+.032*sin(7*u+2*a)+.014*sin(18*u+k)));
    ctx.lineWidth=k%3===0?.42:.19;ctx.strokeStyle='rgba(209,247,255,'+(.09+.13*sin(a)**2)+')';ctx.stroke();
  }
  if (pet.spinLight > .001) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let k=0; k<32; k++) {
      const angle = k*tau/32;
      const front = .32+.68*max(0,sin(angle));
      const sweep = (Math.PI/2-angle)-2*pet.roll;
      for (let j=0; j<5; j++) {
        const u = .24+j*.15;
        const crest = (.5+.5*cos(sweep+1.65*u))**5;
        ctx.strokeStyle = pet.tintShade(.32, .94*front*crest*pet.spinLight, 'rim');
        ctx.lineWidth = r*(.032+.017*u);
        ctx.beginPath(); curved(u,u+.15,5,v=>vertex(v,angle)); ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}
