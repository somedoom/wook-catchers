import * as THREE from 'three/webgpu';
import {pass, mrt, output, float, Fn, vec3, vec4, uniform, fract, mx_rgbtohsv, mx_hsvtorgb, If} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {Lights} from './src/lights';
import {Background} from './src/background';
import {Plankton} from './src/plankton';
import {Godrays} from './src/godrays';
import {Medusa} from './src/medusa';
import {MedusaVerletBridge} from './src/medusaVerletBridge';
import {VerletPhysics} from './src/physics/verletPhysics';

export async function createTank(canvas, pose) {
  const renderer = new THREE.WebGPURenderer({canvas,antialias:true});
  const pixels=Math.min(1100,Math.ceil(canvas.parentElement.clientWidth*devicePixelRatio));
  renderer.setSize(pixels,pixels,false);
  await renderer.init();
  if(!renderer.backend.isWebGPUBackend) {renderer.dispose();throw Error('WebGPU unavailable');}
  const camera=new THREE.PerspectiveCamera(48,1,.05,35);
  camera.position.z=10.8;
  camera.updateMatrixWorld();
  const scene=new THREE.Scene();
  new Background(renderer);
  scene.environmentNode=Background.envFunction;
  scene.backgroundNode=Background.fogFunction;
  scene.environmentIntensity=.3;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const lights=new Lights();
  scene.add(lights.object);
  const physics=new VerletPhysics(renderer);
  await Medusa.initStatic(physics);
  const bridge=new MedusaVerletBridge(physics);
  const jelly=new Medusa(renderer,physics,bridge);
  scene.add(jelly.object);
  const ray=new THREE.Raycaster();
  const pointer=new THREE.Vector2();
  let state=pose();
  const model=jelly.transformationObject;
  const world=new THREE.Vector3();
  const swim=jelly.updatePosition.bind(jelly);
  // Keep Aurelia's native swimming displacement and orientation. Track this
  // one animal with the tank camera instead of recycling it through a school.
  jelly.updatePosition=(delta,elapsed)=>{
    model.position.set(0,0,0);
    swim(delta,elapsed);
    world.add(model.position);
    model.position.copy(world);
    model.rotation.z-=state.lean;
    model.rotation.y+=state.roll;
    model.updateMatrix();
  };
  jelly.updatePosition(0,0);
  physics.addObject(jelly);
  physics.addObject(bridge);
  await physics.bake();
  scene.add(new Plankton().object,new Godrays(bridge).object);
  jelly.bell.geometryInside.object.renderOrder=10;
  jelly.arms.object.renderOrder=11;
  jelly.tentacles.object.renderOrder=12;
  jelly.bell.geometryOutside.object.renderOrder=13;
  const scenePass=pass(scene,camera);
  scenePass.setMRT(mrt({output,bloomIntensity:float(0)}));
  const color=scenePass.getTextureNode();
  const mask=scenePass.getTextureNode('bloomIntensity');
  const charge=mask.g;
  const halo=bloom(vec4(color.rgb.mul(mask.r).mul(vec3(charge.mul(-.5).add(1),charge.oneMinus(),1)),1),.4,.8,.001);
  const post=new THREE.PostProcessing(renderer);
  const palette=uniform(0);
  post.outputColorTransform=false;
  post.outputNode=Fn(()=>{
    const amount=mask.r.clamp(0,1).oneMinus().add(charge).clamp(0,1);
    const original=vec4(color.rgb.add(halo.rgb.mul(amount)),1).renderOutput().toVar();
    If(palette.notEqual(0),()=>{
      const hsv=mx_rgbtohsv(original.rgb);
      original.rgb.assign(mx_hsvtorgb(vec3(fract(hsv.x.add(palette)),hsv.y,hsv.z)));
    });
    return original;
  })();
  return async function draw(dt){
    state=pose();
    palette.value=state.paletteAngle/360;
    const distance=10.8-(state.depth-.5)*3.4;
    const extent=distance*Math.tan(Math.PI*camera.fov/360);
    camera.position.set(world.x-(state.x-120)/120*extent,
      world.y-(120-state.y)/120*extent-.48,world.z+distance);
    camera.updateMatrixWorld();
    pointer.set(state.finger?(state.finger.x-120)/120:5,state.finger?(120-state.finger.y)/120:5);
    ray.setFromCamera(pointer,camera);
    physics.setMouseRay(ray.ray.origin,ray.ray.direction);
    jelly.updatePointerInteraction(ray.ray);
    jelly.charge=Math.max(jelly.charge,state.glow*.7);
    await physics.update(dt,state.age);
    await post.renderAsync();
  };
}
