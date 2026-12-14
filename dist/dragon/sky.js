import * as T from '../vendor/three.module.min.js';

// A painted sky in camera space. Three ridges fade to different depths of
// mist. Keep the atmosphere independent of the dragon's pigment slider.
const sky = `
uniform float time;
varying vec2 st;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
            mix(hash(i+vec2(0,1)),hash(i+vec2(1)),u.x),u.y);
}
float wisps(vec2 p){
 float n=0., a=.52;
 for(int i=0;i<6;i++){
   n+=a*noise(p);p=mat2(1.76,-1.04,1.04,1.76)*p+7.4;a*=.49;
 }
 return n;
}
float ridge(vec2 p, float offset, float height) {
 float w=wisps(vec2(p.x*5.+offset,offset*.14));
 float h=height+pow(w,1.9)*.85+.036*noise(p*85.);
 return 1.-smoothstep(h-.004,h+.004,p.y);
}
void main(){
 vec2 p=st;
 float t=time*.009;
 vec2 moon=p-vec2(.295,.738);
 float d=length(moon);
 vec3 c=mix(vec3(.61,.346,.34),vec3(.036,.096,.199),smoothstep(.10,.83,p.y));
 c+=vec3(.4,.31,.17)*exp(-d*5.);
 c+=vec3(.4,.255,.13)*exp(-abs(d-.131)*32.);
 float fleck=wisps(35.*moon);
 c=mix(c,vec3(1.,.889,.704)+.18*(fleck-.45),1.-smoothstep(.129,.131,d));
 float haze=wisps(vec2(p.x*3.+t,p.y*7.1)+2.6);
 c=mix(c,vec3(.83,.66,.54),smoothstep(.5,.8,haze)*.34);
 c=mix(c,vec3(.23,.244,.32),ridge(p,51.,.065)*.71);
 c=mix(c,vec3(.097,.164,.236),ridge(p,7.3,-.072));
 c=mix(c,vec3(.048,.078,.14),ridge(p,14.6,-.215));
 vec2 q=vec2(p.x*2.9-t*2.,p.y*11.);
 float vapor=wisps(q+wisps(q*.6)*1.83);
 float veil=exp(-pow(abs(p.y-.19)*5.,2.));
 c=mix(c,vec3(.79,.609,.526),smoothstep(.23,.77,vapor)*veil*.66);
 c+=.075*smoothstep(.54,.73,vapor);
 c*=1.-smoothstep(.29,.55,length(p-.5))*.37;
 c+=(hash(gl_FragCoord.xy)-.5)*.027;
 gl_FragColor=vec4(c,1.);
}`;
export function horizon(scene){
  const mat=new T.ShaderMaterial({
    uniforms:{time:{value:0}},depthTest:false,depthWrite:false,fragmentShader:sky,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}'
  });
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  plane.frustumCulled=false;plane.renderOrder=-100;
  scene.add(plane);
  return mat.uniforms.time;
}

export function motes(scene){
  const geo=new T.BufferGeometry();
  const positions=new Float32Array(390*3);
  geo.setAttribute('position',new T.BufferAttribute(positions,3));
  const points=new T.Points(geo,new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`
      varying float intensity;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        intensity=.5+.44*sin(position.y*4.+position.x*17.);
        gl_PointSize=clamp((.25+intensity*intensity)*125./-p.z,1.,18.);
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.63,.24,(exp(-d*9.)+.55*exp(-d*d*80.))*intensity);
      }`
  }));
  points.frustumCulled=false;scene.add(points);
  return (t,flight)=>{
    for(let i=0;i<390;i++){
      const n=i*3, f=(i*.3713+t*(.074+.009*Math.sin(i)))%1;
      if(i<215){
        positions[n]=Math.sin(i*194.61)*5+.6*Math.sin(t*.36+i);
        positions[n+1]=12*((i*.2743+t*.021)%1)-6;
        positions[n+2]=5*Math.sin(i*329.33);
      }else{
        const p=flight.samples[106+Math.floor(f*22)].p;
        positions[n]=p.x+Math.cos(i+t)*(.21+f*.47);
        positions[n+1]=p.y+Math.sin(i*1.42+t)*(.19+f*.54);
        positions[n+2]=p.z+Math.cos(i*3.3)*.26;
      }
    }
    geo.attributes.position.needsUpdate=true;
  };
}
