import * as T from '../vendor/three.module.min.js';

// Local coordinates travel with each scale, hair lock or horn. Bake grain
// once so material detail stays still as the skeleton rolls through light.
function grain(){
  const n=256, pixels=new Uint8Array(n*n*4);
  let seed=15751;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const noise=Float32Array.from({length:n*n},random);
  function value(x,y) {
    const i=Math.floor(x),j=Math.floor(y);
    const at=(u,v)=>noise[(u&255)+256*(v&255)];
    const blend=t=>t*t*(3-2*t);
    const a=blend(x-i),b=blend(y-j);
    return ((1-a)*at(i,j)+a*at(i+1,j))*(1-b)+((1-a)*at(i,j+1)+a*at(i+1,j+1))*b;
  }
  // A tile of irregular, rounded scutes. Store relief in the unused
  // alpha channel so the minified texture also filters distant scales.
  function scute(x,y){
    let first=5,second=5;
    for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
      for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++){
        const k=(i&15)+16*(j&15);
        const dx=x-i-.25-.5*noise[k],dy=y-j-.25-.5*noise[k+256];
        const d=dx*dx+dy*dy;
        if(d<first){second=first;first=d;}
        else if(d<second)second=d;
      }
    }
    return Math.min(1,(second-first)*5)*Math.max(0,1-.8*first);
  }
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n),u=x/n,v=y/n;
    pixels[i*4]=255*noise[i];
    pixels[i*4+1]=255*(.48*value(x*.25,y*.25)+.33*value(x*.5,y*.5)+.19*noise[i]);
    pixels[i*4+2]=255*(.55*value(4*u,142*v)+.3*value(11*u,74*v)+.15*noise[i]);
    pixels[i*4+3]=255*scute(x/16,y/16);
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;map.anisotropy=4;
  return map;
}

// The root stays planted. Each tuft carries a delayed copy of the bank.
// The depth pass uses the same offsets to keep cast shadows on the hair.
const attributes=`
attribute vec4 detail;
varying vec3 vGrain;
varying vec3 vRest;
uniform vec3 wind;
`;
const groom=`
  vGrain=detail.xyz;
  vRest=position;
  if(detail.w>0.){
    float u=detail.x;
    float phase=wind.x*2.36+detail.w*1.8-4.9*u;
    float w=detail.w>9.?1.64:1.;
    transformed.xy+=u*u*w*(vec2(.096*sin(phase),.086*cos(phase*.9))+
      (detail.w>9.?.18:1.)*vec2(.047*sin(1.54*phase+u),.052*sin(1.71*phase))+
      vec2(wind.y,wind.z));
  }
`;
// 0 skin, 1 keratin, 2 coat, 3 armoured scales, 4 belly, 5 flank, 6 face, 7 limbs.
const relief=`
  vec2 local=vGrain.xy;
  float family=vGrain.z;
  float fur=1.-step(.25,abs(family-2.));
  float plate=1.-step(.25,abs(family-3.));
  float horn=1.-step(.25,abs(family-1.));
  float flank=1.-step(.25,abs(family-5.));
  float hide=step(5.5,family);
  plate+=flank;
  vec2 p=vRest.xy+vRest.z*vec2(.57,.87);
  vec2 uvG=mix(p*1.12,local*vec2(.28,.22),plate);
  vec3 pores=texture2D(grainMap,uvG).rgb;
  vec2 stria=vec2(local.x,local.y+.022*sin(6.283*local.x+local.y*3.));
  float fibres=texture2D(grainMap,stria*vec2(.42,.6)).b;
  float grooves=texture2D(grainMap,local.yx*vec2(.28,.52)).b;
  float textureValue=pores.g*.62+pores.r*.38-.5;
  float cuticle=mix(textureValue,fibres-.5,fur);
  cuticle=mix(cuticle,grooves*.52+textureValue*.52-.26,plate);
  cuticle+=horn*((fibres-.5)*.54+.13*sin(96.*local.x+pores.g*1.3));
  vec2 cells=local*mix(vec2(2.1,2.),vec2(1.5,1.),step(6.5,family));
  float relief=texture2D(grainMap,cells).a-.53;
  cuticle+=hide*relief*.91;
  // A translucent lip over a dark centre, with a narrow polished ridge.
  float edge=smoothstep(.76,.96,local.x+.038*pores.g);
  float ridge=exp(-40.*pow(abs(local.y-.5),2.));
  cuticle+=flank*(.14*ridge+.23*edge-.15);
  diffuseColor.rgb*=max(.22,1.+cuticle*(.86+fur*.81+horn*.32));
  float sheen=clamp(.5+cuticle*1.9,0.,1.);
`;
const bump=`
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,normal),b=cross(normal,dx);
  float det=dot(dx,a);
  float h=cuticle*mix(.004,.0016,fur)+.009*hide*relief+.005*flank*ridge;
  vec3 gradient=(a*dFdx(h)+b*dFdy(h))*sign(det);
  normal=normalize(normal-gradient/max(abs(det),.0000001));
`;
export function coat(){
  const wind={value:new T.Vector3()},grainMap={value:grain()};
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.12,side:T.DoubleSide});
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  function bend(shader){
    shader.uniforms.wind=wind;
    shader.vertexShader=attributes+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+groom);
  }
  depth.onBeforeCompile=bend;
  material.onBeforeCompile=shader=>{
    bend(shader);shader.uniforms.grainMap=grainMap;
    shader.fragmentShader=('varying vec3 vGrain; varying vec3 vRest; uniform sampler2D grainMap;\n'+shader.fragmentShader)
      .replace('#include <color_fragment>','#include <color_fragment>\n'+relief)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(.62-.21*sheen-.09*plate-.048*horn-.115*flank*edge,.21,.78);')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+bump)
      .replace('#include <opaque_fragment>',`
        float halo=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight+=halo*(.08+.22*fur+.07*plate)*mix(vec3(.32,.57,1.),vec3(1.,.59,.24),smoothstep(-.5,.45,normal.y-normal.x));
        #include <opaque_fragment>`);
  };
  return {material,depth,wind:wind.value};
}
