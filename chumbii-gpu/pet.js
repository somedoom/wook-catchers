import * as THREE from 'three/webgpu';
import {pass, mrt, output, float, Fn, vec3, vec4} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {pigments, rotatePigment} from '../dist/chumbii-palette.js';
import {Lights} from './src/lights';
import {Background} from './src/background';
import {Plankton} from './src/plankton';
import {Godrays} from './src/godrays';
import {Medusa} from './src/medusa';
import {MedusaVerletBridge} from './src/medusaVerletBridge';
import {VerletPhysics} from './src/physics/verletPhysics';

export async function createTank(canvas, pose) {
  const renderer = new THREE.WebGPURenderer({canvas,antialias:true});
  await renderer.init();
  if(!renderer.backend.isWebGPUBackend) {renderer.dispose();throw Error('WebGPU unavailable');}
  const camera=new THREE.PerspectiveCamera(48,1,.05,35);
  const tangent=Math.tan(24*Math.PI/180);
  let halfWidth=120, halfHeight=120, lastWidth=0, lastHeight=0;
  function resize() {
    const width=canvas.parentElement.clientWidth, height=canvas.parentElement.clientHeight;
    if (!width || !height || (width===lastWidth && height===lastHeight)) return;
    lastWidth=width;lastHeight=height;
    const short=Math.min(width,height);
    halfWidth=120*width/short;halfHeight=120*height/short;
    const scale=Math.min(devicePixelRatio,1700/Math.max(width,height));
    renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
    camera.aspect=width/height;
    camera.fov=2*Math.atan(tangent*height/short)*180/Math.PI;
    camera.updateProjectionMatrix();
  }
  resize();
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
  const up=new THREE.Vector3(), axis=new THREE.Vector3(0,0,1);
  let steering=0;
  const previous = new THREE.Quaternion();
  const rotationStep = new THREE.Quaternion();
  // Keep Aurelia's native swimming displacement and orientation. Track this
  // one animal with the tank camera instead of recycling it through a school.
  jelly.updatePosition=(delta,elapsed)=>{
    previous.copy(model.quaternion);
    model.position.set(0,0,0);
    swim(delta,elapsed);
    up.set(0,1,0).applyQuaternion(model.quaternion);
    // Follow the same persistent swim heading as the touch simulation.
    // Keep that heading while rolling and coasting out of a follow.
    const desired=-(state.angle ?? 0)-Math.atan2(-up.x,up.y);
    const error=Math.atan2(Math.sin(desired-steering),Math.cos(desired-steering));
    steering+=Math.max(-1.65,Math.min(1.65,error*3))*delta;
    model.position.applyAxisAngle(axis,steering);
    world.add(model.position);
    model.position.copy(world);
    model.rotation.y+=state.roll;
    model.rotateOnWorldAxis(axis,steering);
    model.updateMatrix();
    rotationStep.copy(model.quaternion).multiply(previous.invert());
    physics.setBodyTurn(model.position, rotationStep);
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
  post.outputColorTransform=false;
  post.outputNode=Fn(()=>{
    const amount=mask.r.clamp(0,1).oneMinus().add(charge.mul(.58)).clamp(0,1);
    return vec4(color.rgb.add(halo.rgb.mul(amount)),1).renderOutput();
  })();
  const filament=jelly.tentacles.object.material.color;
  const originalFilament=filament.toArray();
  const underlight=lights.ambientLight.groundColor;
  const originalUnderlight=underlight.toArray();
  let lastAngle;
  return async function draw(dt){
    resize();
    state=pose();
    if(lastAngle!==state.paletteAngle){
      lastAngle=state.paletteAngle;
      for(const [key,rgb] of Object.entries(pigments))
        Medusa.uniforms[key].value.fromArray(rotatePigment(rgb,lastAngle,key));
      underlight.fromArray(rotatePigment(originalUnderlight,lastAngle,"underside"));
      filament.fromArray(rotatePigment(originalFilament,lastAngle));
    }
    Medusa.uniforms.spinLight.value=state.spinLight ?? 0;
    Medusa.uniforms.spinPhase.value=state.roll;
    const distance=10.8-(state.depth-.5)*3.4;
    const extent=distance*tangent;
    camera.position.set(world.x-(state.x-120)/120*extent,
      world.y-(120-state.y)/120*extent-.48,world.z+distance);
    camera.updateMatrixWorld();
    pointer.set(state.finger?(state.finger.x-120)/halfWidth:5,state.finger?(120-state.finger.y)/halfHeight:5);
    ray.setFromCamera(pointer,camera);
    physics.setMouseRay(ray.ray.origin,ray.ray.direction);
    jelly.updatePointerInteraction(ray.ray);
    jelly.charge=Math.max(jelly.charge,state.glow*.7);
    await physics.update(dt,state.age);
    await post.renderAsync();
  };
}
