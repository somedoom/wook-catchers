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
    const twist = f * 12 - pet.age * 1.4 + index + pet.roll;
    const ruffle = sin(58*f + index - pet.age*1.5);
    const width = pet.r * (ribbon ? .18 : .019) * (1 - .93*f) * (.86 + .14*ruffle);
    for(let k=0;k<=strips;k++){
      const across = 2*k/strips-1;
      const offset = width * (across*(.47+.5*cos(twist)) + .4*sin(twist+across*2.8) + .32*ruffle*across*across);
      edges[k].push([x+nx*offset,y+ny*offset]);
    }
  }
  for(let k=0;k<strips;k++){
    const edge=edges[k],other=edges[k+1];
    const gradient=ctx.createLinearGradient(nodes[0].x,nodes[0].y,nodes[last].x+.01,nodes[last].y+.01);
    gradient.addColorStop(0,pet.tintShade(.35,.81,ribbon?"fold":"rim"));
    gradient.addColorStop(.46,pet.tintShade(.07+k*.05,.52+.24*light,ribbon?"arms":"rim"));
    gradient.addColorStop(1,pet.tintShade(.28,.22,"fold"));
    ctx.beginPath();ctx.moveTo(...edge[0]);
    for(const p of edge)ctx.lineTo(...p);
    for(let i=other.length-1;i>=0;i--)ctx.lineTo(...other[i]);
    ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
    ctx.beginPath();ctx.moveTo(...edge[0]);for(const p of edge)ctx.lineTo(...p);
    ctx.lineWidth=ribbon?.24:.32;ctx.strokeStyle=gradient;ctx.stroke();
  }
}

export function drawTissue(ctx, pet, depth, touch) {
  const phase=pet.swim*tau, time=pet.age;
  const light=.5+.5*cos(phase);
  for(let i=0;i<pet.arms.length;i++)veil(ctx,pet,pet.arms[i],i,light);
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
      colour.addColorStop(.54,pet.tintShade(0,.18+edge*.15));
      colour.addColorStop(.79,pet.tintShade(.16,.31));
      colour.addColorStop(1,pet.tintShade(.68,.69));
      ctx.fillStyle=colour;ctx.fill();
    }
    ctx.beginPath();curved(start,start+Math.PI,100,a=>vertex(1,a));
    ctx.lineWidth=front?.9:.53;ctx.strokeStyle=pet.tintShade(front?.28:.16,.9,"rim");ctx.stroke();
  }
  wall(false);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2+time*.13+pet.roll;
    ctx.save();ctx.translate(r*.34*cos(a),r*(-.32+.17*sin(a)));
    ctx.rotate(.33*sin(a));ctx.scale(1,.55);
    ctx.beginPath();ctx.ellipse(0,0,r*.22,r*.23,a,.65,tau-.65);
    ctx.strokeStyle=pet.tintShade(.21,.79,"fold");ctx.lineWidth=r*.089;ctx.stroke();ctx.restore();
  }
  wall(true);
  for(let k=0;k<48;k++){
    const a=(k+.5)*Math.PI/48;
    ctx.beginPath();curved(.07,1,20,u=>vertex(u,a+.032*sin(7*u+2*a)+.014*sin(18*u+k)));
    ctx.lineWidth=k%3===0?.42:.19;ctx.strokeStyle='rgba(209,247,255,'+(.09+.13*sin(a)**2)+')';ctx.stroke();
  }
  // Specular crescent follows the contracting crown.
  ctx.beginPath();curved(.15,.65,30,u=>vertex(u,2.99-.35*u));
  ctx.lineWidth=.7+depth*.4;ctx.strokeStyle='rgba(229,255,255,'+(.5+.35*touch)+')';ctx.stroke();
  ctx.restore();
}
