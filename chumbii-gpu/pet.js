import * as THREE from 'three/webgpu';
import {pass, mrt, output, float} from 'three/tsl';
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
  scene.environmentIntensity=.45;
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
  function position(){
    const model=jelly.transformationObject;
    Medusa.uniforms.tint.value.set(state.colour);
    const z=(state.depth-.5)*3.4;
    const extent=(camera.position.z-z)*Math.tan(Math.PI*camera.fov/360);
    model.position.set((state.x-120)/120*extent,(120-state.y)/120*extent+.48,z);
    model.rotation.set(.15+.28*Math.sin(state.age*.48),state.age*.08+state.roll,-state.angle,'ZXY');
    model.updateMatrix();
    if(physics.bodyMatrix){
      physics.bodyMatrix.value.copy(model.matrix);
      physics.bodyInverse.value.copy(model.matrix).invert();
    }
    jelly.phase=state.swim*Math.PI*2;
    jelly.charge=state.glow*.8;
  }
  jelly.updatePosition=position;
  position();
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
  const halo=bloom(color.mul(scenePass.getTextureNode('bloomIntensity').r),.27,.55,.12);
  const post=new THREE.PostProcessing(renderer);
  post.outputNode=color.add(halo);
  return async function draw(dt){
    state=pose();
    pointer.set(state.finger?(state.finger.x-120)/120:5,state.finger?(120-state.finger.y)/120:5);
    ray.setFromCamera(pointer,camera);
    physics.setMouseRay(ray.ray.origin,ray.ray.direction);
    await physics.update(dt,state.age);
    await post.renderAsync();
  };
}
