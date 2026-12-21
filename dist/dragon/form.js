import * as T from '../vendor/three.module.min.js';

export const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
export const tau = Math.PI*2;
export const clamp = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
export const smooth = (a,b,x) => { const u=clamp((x-a)/(b-a)); return u*u*(3-2*u); };
const axis = V(0,1,0);
const colors = new Map();
function rgb(c) {
  if (c.isColor) return c;
  if (!colors.has(c)) colors.set(c,new T.Color(c));
  return colors.get(c);
}

// All distances along the spine are arc lengths. Each surface vertex blends
// two consecutive cross sections. The scales and the membrane share the rig.
export const length = 17.6, steps = 128;
export class Surface {
  constructor(flexible=false, finish=0) {
    this.pos=[]; this.col=[]; this.indices=[]; this.joints=[]; this.weights=[];
    this.flexible=flexible;
    this.finish=finish;
    this.detail=[];
    this.flow=0;
  }
  vertex(p,c,d) {
    this.pos.push(p.x,p.y,p.z);
    const shade=rgb(c);
    this.col.push(shade.r,shade.g,shade.b);
    if (this.flexible) {
      const j=clamp(d/length)*steps, a=Math.floor(j);
      this.joints.push(a,Math.min(steps,a+1),0,0);
      this.weights.push(1-j+a,j-a,0,0);
    }
  }
  grid(n,m,fn,reverse=false) {
    const start=this.pos.length/3;
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      fn(i/n,j/m,i,j);
      this.detail.push(i/n,j/m,this.finish,this.flow);
      if(i && j){
        const a=start+(i-1)*(m+1)+j-1, b=a+m+1;
        if(reverse) this.indices.push(a,a+1,b,a+1,b+1,b);
        else this.indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  // Swept sections may be flattened to form eyelids, lips, and tufts.
  stroke(points,radii,c,aspect=1,radial=9,segments=16) {
    const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)));
    const frame=curve.computeFrenetFrames(segments,false);
    this.grid(segments,radial,(u,v,i)=>{
      const a=v*tau,f=u*(radii.length-1),k=Math.min(radii.length-2,Math.floor(f));
      const r=T.MathUtils.lerp(radii[k],radii[k+1],f-k);
      const pt=curve.getPointAt(u).addScaledVector(frame.normals[i],Math.cos(a)*r)
        .addScaledVector(frame.binormals[i],Math.sin(a)*r*aspect);
      this.vertex(pt,typeof c==='function'?c(u,v):c);
    },true);
  }
  oval(p,s,c,rz=0,rx=0,ry=0) {
    const rotation=new T.Euler(rx,ry,rz);
    this.grid(16,24,(u,v)=>{
      const a=v*tau,b=(u-.5)*Math.PI;
      const pt=V(s[0]*Math.cos(b)*Math.cos(a),s[1]*Math.sin(b),s[2]*Math.cos(b)*Math.sin(a))
        .applyEuler(rotation).add(V(...p));
      this.vertex(pt,typeof c==='function'?c(u,v):c);
    });
  }
  mesh(material){
    const g=new T.BufferGeometry();
    for (const [name,data] of [['position',this.pos],['color',this.col]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,3));
    g.setIndex(this.indices);
    g.setAttribute('detail',new T.Float32BufferAttribute(this.detail,4));
    if(this.flexible){
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.joints,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4));
    }
    // Compute relief in the unbent bind pose. The shader subsequently
    // supplies longitudinal displacement via the transported bone frames.
    if(this.flexible){
      const xyz=g.attributes.position, index=g.attributes.skinIndex, w=g.attributes.skinWeight;
      for(let i=0;i<xyz.count;i++)xyz.setZ(i,xyz.getZ(i)-(index.getX(i)+w.getY(i))*length/steps);
      g.computeVertexNormals();
      xyz.array.set(this.pos);
    }else g.computeVertexNormals();
    const mesh=this.flexible?new T.SkinnedMesh(g,material):new T.Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=!this.flexible;
    return mesh;
  }
}
const {sin,cos,pow,PI}=Math;
export function shade(a,b,k){return rgb(a).clone().lerp(rgb(b),clamp(k))}
export const radius = u => .372*(1+.18*Math.exp(-((u-.36)**2)/.036)+.19*Math.exp(-u*15))
  *pow(Math.max(0,1-pow(u,2.55)),.86)+.027;

export function body(material){
  const skin=new Surface(true);
  function put(d,a,offset,c) {
    const r=radius(d/length)+offset;
    skin.vertex(V(r*sin(a),r*cos(a),0),c,d);
  }
  skin.grid(steps,32,(u,v)=>put(length*u,tau*v,0,cos(v*tau)<-.6?0x994632:0x57172b),true);
  // Shingled flanks. Thin brass edging on the trailing lip catches light
  // independently from the garnet center of each raised scale.
  let row=0;
  for(let d=0;d<length-.06;row++) {
    const r=radius(d/length),pitch=.085+.181*r;
    for(let j=-6;j<=6;j++){
      const az=(j+.26*(row%2?1:-1))*.36;
      skin.finish=5;
      const hue=.44+.14*sin(j*59.13+row*34.1)+.18*cos(row*.41+j*.68)+.12*sin(row*.17-j*.51);
      const red=shade(0x601025,0xf73b13,hue);
      skin.grid(6,6,(u,v)=>{
        const x=v*2-1;
        const dist=d+pitch*(.03+u*(1.36-.45*x*x));
        const bump=r*(.022+.047*sin(u*2.25)*(1-x*x)+.022*u+.009*sin(u*PI)*pow(1-x*x,6));
        const pigment=shade(0x6c1928,red,.18+.82*sin(PI*u*.83)*(1-.53*x*x));
        put(dist,az+x*.19,bump,shade(pigment,0xffae44,smooth(.76,1,u)*(.22+.35*hue+.16*cos(az*3))));
      },true);
    }
    skin.finish=4;
    skin.grid(6,14,(u,v)=>{
      const x=2*v-1;
      put(d+pitch*(u+.35*(1-x*x)),PI+.87*x,r*(.052+.061*sin(u*PI)),
        shade(0xb3653b,0xffdaa0,(.3+.7*sin(u*PI))*(1-.38*x*x)));
    },true);
    if(row%2===0 && d<length-1) {
      skin.finish=1;
      skin.grid(8,8,(u,v)=>{
        const dist=d+.47*u+.12*u*u, a=v*tau;
        skin.vertex(V(.067*cos(a)*(1-u),r*(.96+(.56+.13*sin(row*.53))*u)+.029*sin(a),
          .15*sin(a)*(1-u)),shade(0xa53019,0xffc465,u),dist);
      });
    }
    d+=pitch;
  }
  // Flame-shaped tail plumes fan out from slightly different rows.
  skin.finish=2;
  for(let j=0;j<64;j++){
    const a=j*2.4, spread=.18+.39*(j%17)/17, root=length-2.9+.53*sin(j*8);
    const end=length-.49*(1+sin(j*17.1));
    const size=j<17?.066:.017;
    skin.grid(21,6,(u,v)=>{
      const d=root+(end-root)*u, b=a+.46*sin(5*u+j)+.32*u;
      const r=radius(d/length)+spread*sin(u*PI*.72)*u*1.64;
      const w=size*(.39+.72*sin(u*PI))*(1-u*u);
      skin.vertex(V(r*cos(b)+cos(v*tau)*w,r*sin(b)+sin(v*tau)*w,0),
        shade(j%3?0x731125:0xce421b,j%4?0xff9c39:0xffe8af,u*u*(.8+.2*cos(v*tau))),d);
    });
  }
  const mesh=skin.mesh(material);
  const bones=Array.from({length:steps+1},()=>new T.Bone());
  mesh.add(...bones); mesh.bind(new T.Skeleton(bones));
  return mesh;
}

// Each transform maps local +Z to the direction of flight. Transport up
// between stations instead of recomputing a bank at every vertical tangent.
export const forward=V(0,0,1);
export function basis(dir,up){
  const right=up.clone().cross(dir);
  if(right.lengthSq()<.00001)right.copy(Math.abs(dir.y)>.98?V(0,0,1):axis).cross(dir);
  right.normalize();
  const top=dir.clone().cross(right);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,top,dir));
}
