import {computeRange} from './computeRange';
import * as THREE from "three/webgpu";
import {If, Loop, select, uint, instanceIndex, uniform, instancedArray, distance, smoothstep, vec4} from "three/tsl";

export class VerletPhysics {
    renderer = null;

    isBaked = false;

    vertices = [];

    springs = [];

    uniforms = {};

    objects = [];

    time = 0;

    timeSinceLastStep = 0;

    constructor(renderer){
        this.renderer = renderer;
    }

    addObject(object) {
        this.objects.push(object);
    }

    addVertex(position, fixed = false) {
        if (this.isBaked) {
            console.error("Can't add any more vertices!");
        }
        const { x,y,z } = position;
        const id = this.vertices.length;
        const value = { x, y, z, w: fixed ? 0 : 1 };
        const springs = [];
        const vertex = { id, value, springs, fixed };
        this.vertices.push(vertex);
        return vertex;
    }

    addSpring(vertex0, vertex1, stiffness, restLengthFactor = 1.0) {
        if (this.isBaked) {
            console.error("Can't add any more springs!");
        }
        const id = this.springs.length;
        vertex0.springs.push({ id, sign: 1 });
        vertex1.springs.push({ id, sign: -1 });
        this.springs.push({ id, vertex0, vertex1, stiffness, restLengthFactor });
        return id;
    }

    async bake() {
        this.vertexCount = this.vertices.length;
        this.springCount = this.springs.length;
        console.log(this.vertexCount + " vertices");
        console.log(this.springCount + " springs");

        const damping = instancedArray(Float32Array.from(this.vertices,v=>1-(v.waterDrag ?? .002)), "float");
        this.uniforms.bodyCenter = uniform(new THREE.Vector3());
        this.uniforms.bodyTurn = uniform(new THREE.Vector4(0,0,0,1));
        this.uniforms.camPos = uniform(new THREE.Vector3());
        this.uniforms.mouseRay = uniform(new THREE.Vector3());

        const positionArray = new Float32Array(this.vertexCount * 4);
        const influencerPtrArray = new Uint32Array(this.vertexCount * 2);
        const influencerArray = new Int32Array(this.springCount * 2);
        let influencerPtr = 0;
        this.vertices.forEach((v)=> {
            const {id, value, springs, fixed} = v;
            positionArray[id * 4 + 0] = value.x;
            positionArray[id * 4 + 1] = value.y;
            positionArray[id * 4 + 2] = value.z;
            positionArray[id * 4 + 3] = value.w;
            influencerPtrArray[id * 2 + 0] = influencerPtr;
            if (!fixed) {
                influencerPtrArray[id * 2 + 1] = springs.length;
                springs.forEach(s => {
                    influencerArray[influencerPtr] = (s.id+1) * s.sign;
                    influencerPtr++;
                });
            }
        });
        this.positionData = instancedArray(positionArray, "vec4");
        const turnCoupling = instancedArray(Float32Array.from(this.vertices,v=>v.turnCoupling ?? 1),'float');
        this.forceData = instancedArray(this.vertexCount, "vec3");
        this.influencerPtrData = instancedArray(influencerPtrArray, "uvec2");
        this.influencerData = instancedArray(influencerArray, "int");

        const springVertexArray = new Uint32Array(this.springCount * 2);
        const springParamsArray = new Float32Array(this.springCount * 3);
        this.springs.forEach((spring)=>{
            const { id, vertex0, vertex1, stiffness, restLengthFactor } = spring;
            springVertexArray[id * 2 + 0] = vertex0.id;
            springVertexArray[id * 2 + 1] = vertex1.id;
            springParamsArray[id * 3 + 0] = stiffness;
            springParamsArray[id * 3 + 1] = 0;
            springParamsArray[id * 3 + 2] = restLengthFactor;
        });
        this.springVertexData = instancedArray(springVertexArray, "uvec2");
        this.springParamsData = instancedArray(springParamsArray, "vec3");
        this.springForceData = instancedArray(this.springCount, 'vec3');

        for (let i=0; i<this.objects.length; i++){
            await this.objects[i].bake();
        }

        const initSpringLengths = computeRange(this.springCount, () => {
            const vertices = this.springVertexData.element(instanceIndex);
            const v0 = this.positionData.element(vertices.x).xyz;
            const v1 = this.positionData.element(vertices.y).xyz;
            const params = this.springParamsData.element(instanceIndex);
            const restLengthFactor = params.z;
            const restLength = params.y;
            restLength.assign(distance(v0, v1).mul(restLengthFactor));
        });
        await this.renderer.computeAsync(initSpringLengths);

        this.computeSpringForces = computeRange(this.springCount, () => {
            const vertices = this.springVertexData.element(instanceIndex);
            const v0 = this.positionData.element(vertices.x).toVec3();
            const v1 = this.positionData.element(vertices.y).toVec3();
            const params = this.springParamsData.element(instanceIndex);
            const stiffness = params.x;
            const restLength = params.y;
            const delta = v1.sub(v0).toVar();
            const dist = delta.length().max(0.000001).toVar();
            const force = dist.sub(restLength).mul(stiffness).mul(delta).mul(.5).div(dist);
            this.springForceData.element(instanceIndex).assign(force);
        });

        this.computeVertexForces = computeRange(this.vertexCount, () => {
            const influencerPtr = this.influencerPtrData.element(instanceIndex).toVar();
            const ptrStart = influencerPtr.x.toVar();
            const ptrEnd = ptrStart.add(influencerPtr.y).toVar();
            const force = this.forceData.element(instanceIndex).toVar();
            force.mulAssign(damping.element(instanceIndex));
            Loop({ start: ptrStart, end: ptrEnd,  type: 'uint', condition: '<' }, ({ i })=>{
                const springPtr = this.influencerData.element(i);
                const springForce = this.springForceData.element(uint(springPtr.abs()).sub(uint(1)));
                const factor = select(springPtr.greaterThan(0), 1.0, -1.0);
                force.addAssign(springForce.mul(factor));
            });

            const position = this.positionData.element(instanceIndex).toVar();
            const projectedMousePos = this.uniforms.camPos.add(this.uniforms.mouseRay.mul(distance(this.uniforms.camPos, position.xyz)));
            const delta = position.xyz.sub(projectedMousePos).toVar();
            const deltaLength = delta.length().max(.000001);
            const mouseForce = deltaLength.mul(.7).oneMinus().max(0).mul(delta.div(deltaLength)).mul(.00002);
            force.addAssign(mouseForce);

            this.forceData.element(instanceIndex).assign(force);

            If(position.w.greaterThan(0.5), ()=>{
                //const force = this.forceData.buffer.element(instanceIndex);
                // Water near the turning bell carries the attached tissue.
                // Long filaments farther down the wake keep more of their lag.
                const relative = position.xyz.sub(this.uniforms.bodyCenter);
                const q = this.uniforms.bodyTurn;
                const cross = q.xyz.cross(relative).mul(2);
                const rotated = cross.mul(q.w).add(q.xyz.cross(cross));
                const carry = smoothstep(.55,4.1,relative.length()).mul(-.45).add(.90);
                this.positionData.element(instanceIndex).addAssign(vec4(force.add(rotated.mul(carry).mul(turnCoupling.element(instanceIndex))),0));
            });
        });

        this.solve = [this.computeSpringForces, this.computeVertexForces];
        this.isBaked = true;
    }
    setBodyTurn(center, rotation) {
        if (!this.isBaked) return;
        this.uniforms.bodyCenter.value.copy(center);
        this.uniforms.bodyTurn.value.set(rotation.x,rotation.y,rotation.z,rotation.w);
    }

    setMouseRay(origin, direction) {
        this.uniforms.camPos.value.copy(origin);
        this.uniforms.mouseRay.value.copy(direction);
    }

    async update(interval, elapsed) {
        if (!this.isBaked) {
            console.error("Verlet system not yet baked!");
        }

        const stepsPerSecond = 360;
        const timePerStep = 1 / stepsPerSecond;
        interval = Math.max(Math.min(interval, 1/60), 0.0001);
        this.timeSinceLastStep += interval;

        while (this.timeSinceLastStep >= timePerStep) {
            this.time += timePerStep;
            this.timeSinceLastStep -= timePerStep;
            for (let i=0; i<this.objects.length; i++){
                await this.objects[i].update(timePerStep, this.time);
            }
            // Forces are consumed by the next dispatch on this same step.
            this.renderer.compute(this.solve);
        }
    }
}
