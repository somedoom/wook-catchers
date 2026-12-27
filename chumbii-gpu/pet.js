import * as THREE from 'three/webgpu';
import {pass, mrt, output, float, Fn, vec3, vec4} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {strokePhase} from '../dist/chumbii-wake.js';
import {rotatePigment} from '../dist/chumbii-palette.js';
import {Lights} from './src/lights';
import {Background} from './src/background';
import {Plankton} from './src/plankton';
import {Godrays} from './src/godrays';
import {Medusa} from './src/medusa';
import {bellBend} from './src/medusaBellFormula';
import {MedusaVerletBridge} from './src/medusaVerletBridge';
import {VerletPhysics} from './src/physics/verletPhysics';

export async function createTank(canvas, pose) {
  const renderer = new THREE.WebGPURenderer({canvas,antialias:true});
  await renderer.init();
  if(!renderer.backend.isWebGPUBackend) {renderer.dispose();throw Error('WebGPU unavailable');}
  const camera=new THREE.PerspectiveCamera(48,1,.05,35);
  const tangent=Math.tan(24*Math.PI/180);
  renderer.setSize(pose().previewPixels,pose().previewPixels,false);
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
  let steering=0, turnRate=0, bank=0;
  jelly.swim=state.swim ?? 0;
  jelly.phase=strokePhase(jelly.swim);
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
    const targetRate = 1.65 * Math.tanh(error * 1.95);
    turnRate += (targetRate-turnRate) * (1-Math.exp(-delta*7));
    steering += turnRate*delta;
    model.position.applyAxisAngle(axis,steering);
    world.add(model.position);
    model.position.copy(world);
    // Pitch the swim axis before rolling around it. The skirt, fronds
    // and filaments inherit the same change of basis at every substep.
    model.rotateX(state.spinPitch ?? 0);
    model.rotateY(state.roll);
    model.rotateOnWorldAxis(axis,steering);
    model.updateMatrix();
    // Project the turn into the bell plane after roll. The leading flank
    // cups first and relaxes over the next part of the glide.
    bank += (turnRate/1.65-bank)*(1-Math.exp(-delta*4.8));
    const m = model.matrix.elements;
    bellBend.value.set((m[1]*m[4]-m[0]*m[5])*bank, (m[9]*m[4]-m[8]*m[5])*bank);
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
  const halo=bloom(vec4(color.rgb.mul(mask.r).mul(vec3(1,charge.mul(-.56).add(1),charge.mul(.36).add(.85))),1),.37,.72,.004);
  const post=new THREE.PostProcessing(renderer);
  post.outputColorTransform=false;
  post.outputNode=Fn(()=>{
    const amount=mask.r.clamp(0,1).oneMinus().add(charge.mul(.58)).clamp(0,1);
    return vec4(color.rgb.add(halo.rgb.mul(amount)),1).renderOutput();
  })();
  const filament=jelly.tentacles.object.material.color;
  const underlight=lights.ambientLight.groundColor;
  const originalUnderlight=underlight.toArray();
  let lastPalette;
  // Dispatch adjacent dependent kernels in order on the same queue.
  // A new frame's body transform never shares a bind group with the last.
  const threads = [jelly.tentacles.measureExits,jelly.tentacles.sampleTrail,jelly.tentacles.settleFilaments];
  async function draw(dt){
    state=pose();
    jelly.targetSwim=state.swim;
    jelly.period=state.period ?? 3;
    if (canvas.width!==state.previewPixels) renderer.setSize(state.previewPixels,state.previewPixels,false);
    // Both renderers consume the same immutable pigment table.
    const {colours, paletteAngle}=state;
    if(lastPalette!==colours){
      lastPalette=colours;
      for(const [key,rgb] of Object.entries(colours)){
        if(key==='thread')filament.fromArray(rgb);
        else Medusa.uniforms[key].value.fromArray(rgb);
      }
      underlight.fromArray(rotatePigment(originalUnderlight,paletteAngle,"underside"));
    }
    Medusa.uniforms.burstPower.value=state.burst?.power ?? 0;
    if (state.burst) {
      Medusa.uniforms.burstTravel.value=state.burst.travel;
      Medusa.uniforms.burstColor.value.setHex(state.burst.color);
    }
    Medusa.uniforms.spinLight.value=state.spinLight ?? 0;
    Medusa.uniforms.spinPhase.value=state.roll;
    Medusa.uniforms.spinProgress.value=state.spinProgress ?? 0;
    const wave=state.wave;
    Background.wave.value.set((wave?.x??-480)/240,(wave?.y??-480)/240,
      wave ? Math.max(0,state.age-wave.time) : 5, state.finger ? 1 : 0);
    Background.swimmer.value.set(state.x/240,state.y/240,state.glow,state.age);
    const distance=10.8-(state.depth-.5)*3.4;
    const extent=distance*tangent;
    Medusa.uniforms.threadRadius.value=Math.min(.012,1.5*extent/state.previewPixels);
    camera.position.set(world.x-(state.x-120)/120*extent,
      world.y-(120-state.y)/120*extent-.48,world.z+distance);
    camera.updateMatrixWorld();
    pointer.set(state.finger?(state.finger.x-120)/120:5,state.finger?(120-state.finger.y)/120:5);
    ray.setFromCamera(pointer,camera);
    physics.setMouseRay(ray.ray.origin,ray.ray.direction);
    jelly.updatePointerInteraction(ray.ray);
    jelly.charge=Math.max(jelly.charge,state.glow*.7);
    const startTime=physics.time;
    renderer.compute(jelly.tentacles.followSeams);
    await physics.update(dt,state.age);
    await jelly.arms.updateFlow(renderer,physics.time-startTime);
    renderer.compute(threads);
    await post.renderAsync();
  }
  // Test the visible bell in its current pitch and roll.
  const bellSpace=new THREE.Matrix4(), inverse=new THREE.Matrix4();
  const bellCenter=new THREE.Vector3(0,.38/.91,0);
  draw.hitsBell=({x,y})=>{
    pointer.set((x-120)/120,(120-y)/120);
    ray.setFromCamera(pointer,camera);
    bellSpace.makeScale(1/1.50,1/.91,1/1.50).multiply(inverse.copy(model.matrix).invert());
    return ray.ray.applyMatrix4(bellSpace).distanceToPoint(bellCenter)<=1;
  };
  return draw;
}
