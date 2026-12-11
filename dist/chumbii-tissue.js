// Bell surface adapted from Holtsetio's Aurelia (MIT), src/medusaBellFormula.js.
// Each arm is swept along its own moving chain in screen space.
const tau = Math.PI * 2;
const {sin, cos, max, min} = Math;
const clamp = x => max(0, min(1, x));

function smooth(a,b,t){
  const x=clamp((t-a)/(b-a));
  return x*x*(3-2*x);
}
export function bellProfile(swim,z) {
  const cycle=(swim+1-z*.055)%1;
  const squeeze=smooth(0,.24,cycle)*(1-smooth(.27,.83,cycle));
  const polar=z*Math.PI*(.48+.072*squeeze);
  return {radius:sin(polar)*(1.36-squeeze*(.13+.24*smooth(.18,1,z))),
    height:cos(polar)*(.93+.16*squeeze)};
}

function veil(ctx, pet, arm, index, light) {
  const nodes = arm.nodes;
  const ribbon = Math.abs(arm.side) < .39;
  const strips = ribbon ? 5 : 1;
  const last = nodes.length - 1;
  const steps = last * 5;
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
    const twist = index + pet.roll + f*7.8 - .65*pet.age + .32*f*sin(f*9-pet.age*.94+index) + tip*tip*(3.4+1.7*sin(pet.age*.81+index));
    const ruffle = sin(58*f + index - pet.age*1.5);
    const width = pet.r * (ribbon ? .25 : .019) * (ribbon ? 1-.67*tip : 1-.93*f) * (.86 + .14*ruffle);
    for(let k=0;k<=strips;k++){
      const across = 2*k/strips-1;
      const offset = width * (across*(.47+.5*cos(twist)) + .4*sin(twist+across*2.8) + .32*ruffle*across*across);
      edges[k].push([x+nx*offset,y+ny*offset]);
    }
  }
  for(let k=0;k<strips;k++){
    const edge=edges[k],other=edges[k+1];
    const gradient=ctx.createLinearGradient(nodes[0].x,nodes[0].y,nodes[last].x+.01,nodes[last].y+.01);
    gradient.addColorStop(0,pet.tintShade(.41,.52,ribbon?"fold":"rim"));
    const midTone = ribbon ? (k<2 ? "underside" : "arms") : "rim";
    gradient.addColorStop(.46,pet.tintShade(.12+k*.04,.43+.15*light,midTone));
    gradient.addColorStop(1,pet.tintShade(.28,.22,"fold"));
    ctx.beginPath();ctx.moveTo(...edge[0]);
    for(const p of edge)ctx.lineTo(...p);
    for(let i=other.length-1;i>=0;i--)ctx.lineTo(...other[i]);
    ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
    ctx.beginPath();ctx.moveTo(...edge[0]);for(const p of edge)ctx.lineTo(...p);
    ctx.lineWidth=ribbon?.24:.32;ctx.strokeStyle=gradient;ctx.stroke();
    if (ribbon && k===strips-1) {
      ctx.beginPath();ctx.moveTo(...other[0]);
      for (const p of other) ctx.lineTo(...p);
      ctx.lineWidth=.46;ctx.strokeStyle=pet.tintShade(.34,.52,'rim');ctx.stroke();
    }
  }
  if (ribbon) {
    // Short, cupped lips share an edge with the moving oral ribbon.
    const hem = edges[strips];
    for (let lobe=0; lobe<3; lobe++) {
      const start = 3 + lobe*5;
      const length = 9 + (lobe+Math.round(index))%4;
      const lip = [], ridge = [], seam = hem.slice(start,start+length+1);
      for (let j=0; j<=length; j++) {
        const f=j/length, h=hem[start+j], next=hem[start+j+1];
        const dx=next[0]-h[0], dy=next[1]-h[1], len=Math.hypot(dx,dy)||1;
        const phase = f*16 + index + lobe;
        const wave = sin(phase-.62*pet.age);
        const below = ((h[1]-pet.y)*cos(pet.angle)-(h[0]-pet.x)*sin(pet.angle))/pet.r;
        const swell = sin(Math.PI*f)**.8*smooth(.08,.39,below);
        const direction = cos(index+pet.roll+.9*lobe+.5*wave);
        const width = pet.r*(.18+.08*cos(index+lobe))*swell;
        lip.push([h[0]+width*(-dy*direction+dx*.30*wave)/len,
          h[1]+width*(dx*direction+dy*.30*wave)/len]);
        ridge.push([h[0]-dy*width*(.26*direction+.13)/len,h[1]+dx*width*(.26*direction+.13)/len]);
      }
      for (let j=0;j<length;j++) {
        const angle=j/length*16+index+lobe-.62*pet.age;
        const face=cos(angle)*.5+.5;
        for (const [inside,outside,pigment] of [[seam,ridge,'underside'],[ridge,lip,'arms']]) {
          ctx.beginPath();ctx.moveTo(...inside[j]);ctx.lineTo(...inside[j+1]);
          ctx.lineTo(...outside[j+1]);ctx.lineTo(...outside[j]);ctx.closePath();
          ctx.fillStyle=pet.tintShade(.19+.24*face,.48,pigment);ctx.fill();
        }
      }
      ctx.beginPath();ctx.moveTo(...lip[0]);for(const p of lip)ctx.lineTo(...p);
      ctx.lineWidth=.42;ctx.strokeStyle=pet.tintShade(.4,.77,'rim');ctx.stroke();
    }
  }
}

export function drawTissue(ctx, pet, depth, touch) {
  const phase=pet.swim*tau, time=pet.age;
  const light=.5+.5*cos(phase);
  for (const [i,arm] of pet.arms.entries())
    if (arm.mouthAzimuth===undefined) veil(ctx,pet,arm,i,light);
  ctx.save();ctx.translate(pet.x,pet.y);ctx.rotate(pet.angle);
  const r=pet.r, tilt=.32+.20*sin(time*.37);
  // Aurelia's phase delay increases towards the margin. It gives the skirt
  // time to flare out while the crown has already begun the next stroke.
  function vertex(u,a) {
    const z=u*(.93+.018*sin(3*a+time*.3));
    const profile=bellProfile(pet.swim,z);
    const radial=r*profile.radius*(1+.018*z*z*sin(16*a+time*.31));
    return [radial*cos(a),-r*profile.height+tilt*radial*sin(a)];
  }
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
      colour.addColorStop(.22,pet.tintShade(.54,.34+crown*.37));
      colour.addColorStop(.54,pet.tintShade(0,.18+edge*.22,front?"bell":"underside"));
      colour.addColorStop(.79,pet.tintShade(.16,.31));
      colour.addColorStop(1,pet.tintShade(.68,.69));
      ctx.fillStyle=colour;ctx.fill();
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
  // Specular crescent follows the contracting crown.
  ctx.beginPath();curved(.15,.65,30,u=>vertex(u,2.99-.35*u));
  ctx.lineWidth=.7+depth*.4;ctx.strokeStyle='rgba(229,255,255,'+(.5+.35*touch)+')';ctx.stroke();
  ctx.restore();
}
