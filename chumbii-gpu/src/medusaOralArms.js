import {computeRange} from './physics/computeRange';
import * as THREE from "three/webgpu";
import {
    Fn,
    attribute,
    varying,
    vec3,
    vec4,
    transformNormalToView, positionView, dFdx, dFdy,
    normalMap,
    texture,
    vec2,
    If,
    instancedArray, uint, Loop, instanceIndex, uniform, uniformArray,
    cos, sin, uv, smoothstep, float, positionLocal, mix, triNoise3D, time, mrt
} from "three/tsl";

import {bellMeridian, marginLength, createBellWake, createFrond, oralArmLengths, wakeCells, wakeSpacing} from '../../dist/chumbii-wake.js';
import {conf} from "./conf";
import {Background} from "./background";
import {Medusa} from "./medusa";


export class MedusaOralArms {
    object = null;

    constructor(medusa) {
        this.medusa = medusa;
    }

    static createMaterial(physics) {
        const { roughness, metalness, transmission, color, iridescence, iridescenceIOR, clearcoat, clearcoatRoughness } = conf;
        MedusaOralArms.material = new THREE.MeshPhysicalNodeMaterial({
            side: THREE.FrontSide,
            roughness, metalness, transmission, color, iridescence, iridescenceIOR,
            opacity: 0.1,
            transparent: true,
        });

        const vNormal = varying(vec3(0), "v_normalView");
        MedusaOralArms.material.positionNode = Fn(() => {
            const tangent = vec3().toVar();
            const bitangent = vec3().toVar();
            const position = vec3().toVar();
            const normal = vec3().toVar();
            const side = attribute('sideData');

            const vertexIds = attribute('vertexIds');
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const point = id => physics.positionData.element(id).xyz;
            const p0 = point(vertexIds.x), p1 = point(vertexIds.y);
            const p2 = point(vertexIds.z), p3 = point(vertexIds.w);
            const across = attribute('sheetCoordinates').x;
            const frill = attribute('frill');
            const along = attribute('sheetCoordinates').y;
            const neighbors = attribute('seamNeighbors');
            const previous = mix(point(neighbors.x),point(neighbors.y),across);
            const start = mix(p0,p1,across), end = mix(p2,p3,across);
            const next = mix(point(neighbors.z),point(neighbors.w),across);
            const chord = end.sub(start);
            const m0 = end.sub(previous).mul(.5), m1 = next.sub(start).mul(.5);
            const qa = chord.mul(3).sub(m0.mul(2)).sub(m1);
            const qb = m0.add(m1).sub(chord.mul(2));
            const pos = start.add(m0.add(qa.add(qb.mul(along)).mul(along)).mul(along)).toVar();
            tangent.assign(m0.add(qa.mul(2).add(qb.mul(along).mul(3)).mul(along)));
            bitangent.assign(mix(p1.sub(p0),p3.sub(p2),along));
            const span = bitangent.normalize();
            const flow = tangent;
            const sheetNormal = flow.cross(span).normalize();
            // Each short frill shares its seam with a moving spring quad.
            // Only the outer hem flutters; the recess moves with the sheet.
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const belowBell = pos.sub(center).dot(down);
            const rim = MedusaOralArms.rimDepth.element(0);
            const gap = belowBell.sub(rim);
            const arm = vertexIds.x.sub(uint(MedusaOralArms.firstId)).div(uint(MedusaOralArms.nodesPerArm));
            const response = MedusaOralArms.motion.element(arm);
            const fold = mix(response.z,response.w,smoothstep(.40,1.55,uv().y));
            const jet = mix(fold,MedusaOralArms.waterAt(gap).mul(.65).clamp(0,1),.18);
            const hem = frill.x.abs();
            // The seam stays attached. Water turns the loose lip inward
            // and downstream, reducing its span while deepening the cup.
            const lipOffset = span.mul(frill.x.mul(jet.mul(-.75).add(1)))
                .add(flow.normalize().mul(frill.y))
                .add(sheetNormal.mul(frill.z).mul(jet.mul(.78).add(1)))
                .add(down.mul(hem).mul(jet).mul(.62)).mul(smoothstep(.02,.26,gap));
            const tissueU = attribute('sheetCoordinates').z;
            const margin = smoothstep(.26,.50,tissueU);
            const ripple = sin(uv().y.mul(59).add(tissueU.mul(6))).mul(.032)
                .add(sin(uv().y.mul(33).sub(tissueU.mul(7))).mul(.047));
            const pleat = sin(uv().y.mul(22).add(float(arm).mul(1.7))).mul(.095).mul(fold);
            pos.addAssign(sheetNormal.mul(margin).mul(ripple.add(pleat)).mul(smoothstep(.02,.35,gap)));
            pos.addAssign(lipOffset);
            position.assign(pos);

            normal.assign(tangent.cross(bitangent).normalize().mul(side.z));
            normal.addAssign(tangent.normalize().mul(side.y));
            normal.addAssign(bitangent.normalize().mul(side.x));
            position.addAssign(normal.mul(side.w));
            // Apply the envelope to the finished surface, after thickness
            // and pleats. The narrow, attached stalk stays inside the mouth.
            const row = uv().y.div(.05);
            const rawDepth = position.sub(center).dot(down);
            const lateral = position.sub(center).sub(down.mul(rawDepth));
            const neck = smoothstep(4,9,row);
            const free = smoothstep(.03,.26,rawDepth.sub(rim));
            const excess = lateral.length().sub(.32).max(0);
            position.subAssign(lateral.mul(excess.div(lateral.length().max(.001))).mul(free.oneMinus()).mul(neck.oneMinus()));
            const minimum = mix(rawDepth,rim.add(.045).sub(MedusaOralArms.outsideDrop(position.sub(center),down)),neck);
            position.addAssign(down.mul(minimum.sub(rawDepth).max(0)));

            vNormal.assign(transformNormalToView(normal));
            return position;
        })();
        //MedusaOralArms.material.normalNode = normalMap(texture(Medusa.normalMap), Medusa.uniforms.normalMapScale); //transformNormalToView(vNormal);
        MedusaOralArms.material.opacityNode = Fn(() => {
            const fog = Background.getFog;
            const lip = smoothstep(.26,.49,uv().x);
            return float(.52).sub(lip.mul(.11)).mul(fog);
        })();

        // Dye the recessed face itself. Blue transmitted through a clear
        // material would otherwise dominate it at every slider setting.
        const recess = smoothstep(.13,.33,uv().x).oneMinus();
        MedusaOralArms.material.transmissionNode = recess.mul(-.38).add(.58);
        const emissive = float().toVar("medusaOralArmsEmission");
        MedusaOralArms.material.colorNode = Fn(() => {
            const noise = triNoise3D(vec3(uv().mul(2.0), 1.34), 0.0, time).toVar(); //mx_perlin_noise_float(vUv.mul(6));
            const white = Medusa.uniforms.curlPearl.sub(noise);
            const orange = Medusa.uniforms.curlEdge.sub(noise);

            const a = uv().x.add(noise.mul(0.3));
            const limit = sin(uv().y.mul(100)).mul(0.03).add(0.3);
            const value = smoothstep(limit,0.6,a).oneMinus();
            emissive.assign(value.oneMinus());
            emissive.addAssign(Medusa.uniforms.charge.mul(0.5));
            const color = vec3().toVar("fragmentColor");
            const face = mix(mix(orange, white, value), Medusa.uniforms.curlShade, recess.mul(.72));
            color.assign(mix(face,Medusa.uniforms.curlPearl,.14));

            return color;
        })();

        MedusaOralArms.material.emissiveNode = Fn(() => {
            const red = Medusa.uniforms.curl;
            // A thin lit lip borders the darker, transparent ribbon face.
            // Its width follows the folded mesh in perspective.
            const lip = smoothstep(.365, .47, uv().x);
            const glancing = vNormal.normalize().z.abs().oneMinus();
            const edgeColor = mix(Medusa.uniforms.curlEdge, Medusa.uniforms.curlPearl, .35);
            const shadow = Medusa.uniforms.curlShade.mul(recess).mul(.68);
            const sheen = sin(uv().y.mul(13).sub(Medusa.uniforms.phase.mul(2)))
                .mul(.5).add(.5).pow(4).mul(.24);
            // Carry the rim light down the free folds after the turn peaks.
            const front = Medusa.uniforms.spinProgress.mul(4.6).sub(1.38);
            const trail = smoothstep(0,.55,uv().y.sub(front).abs()).oneMinus();
            const afterglow = edgeColor.mul(lip).mul(trail).mul(Medusa.uniforms.spinLight);
            // A tight crease stays saturated. Refilling tissue catches
            // light on the free edge after the seam has already opened.
            const rib = sin(uv().y.mul(76).add(uv().x.mul(9)).sub(Medusa.uniforms.phase))
                .mul(.5).add(.5).pow(6);
            const transmitted = red.mul(rib.mul(.22).add(.16)).mul(recess.oneMinus());
            return red.mul(emissive.mul(.63)).add(transmitted).add(shadow).add(afterglow.mul(1.65))
                .add(edgeColor.mul(lip).mul(glancing.mul(.66).add(.32).add(sheen)))
                .add(Medusa.uniforms.burstColor.mul(lip).mul(Medusa.uniforms.burstPower)
                    .mul(smoothstep(.45,.88,Medusa.uniforms.burstTravel)));
        })();

        MedusaOralArms.material.mrtNode = mrt( {
            bloomIntensity: Fn(() => {
                const glowIntensity = Background.getFog * (1.0 + Medusa.uniforms.charge * 2);
                const charge = Medusa.uniforms.charge;
                return vec4(glowIntensity, charge, 0, 1);
            })()
        } );

        MedusaOralArms.material.normalNode = Fn(() => {
            const geometric = dFdx(positionView).cross(dFdy(positionView)).normalize();
            return mix(vNormal.normalize(), geometric, smoothstep(.0001,.02,attribute('frill').x)).normalize();
        })();
    }

    // Beyond the bell's measured radius the current can carry a free end
    // back alongside the body. Roll off the guard smoothly at the shoulder.
    static outsideDrop(offset,down) {
        const radial = offset.sub(down.mul(offset.dot(down))).length();
        const outside = radial.sub(MedusaOralArms.rimDepth.element(1)).max(0);
        return outside.mul(outside).mul(3).div(outside.add(.32));
    }

    static waterAt(depth) {
        const cell = depth.div(wakeSpacing).clamp(0,wakeCells-1);
        const i = uint(cell);
        return mix(this.flowSpeed.element(i),this.flowSpeed.element(i.add(1).min(uint(wakeCells-1))),cell.fract());
    }

    async updateFlow(renderer,dt) {
        const {phase,transformationObject} = this.medusa;
        // Circumferential mean of the muscle wave, excluding local bank.
        this.wake.advance(bellMeridian(phase,1+marginLength).radius,dt);
        for (const [i,frond] of this.fronds.entries()) {
            frond.advance(this.wake,dt);
            MedusaOralArms.motion.array[i].set(frond.stretch,frond.bend,frond.fold,frond.tipFold);
        }
        Medusa.uniforms.matrix.value.copy(transformationObject.matrix);
        this.flowTime.value+=dt;
        this.drag.value = 1-Math.exp(-dt*3.6);
        if (!this.flowPass) {
            renderer.compute([this.measureRim, this.cacheRestLengths, this.adjustSeams,
                              this.sampleNormals, this.settleTissue]);
            this.flowPass=[this.measureRim,this.adjustSeams,this.sampleNormals,this.settleTissue];
        } else renderer.compute(this.flowPass);
    }

    createGeometry() {
        const { physics, medusaId, bridge } = this.medusa;

        /* ##################################
        tentacles
        #################################### */
        const armsNum = 4;
        const armsLength = 43;
        const armsWidth = 5;
        const arms = [];
        const firstSpring = physics.springs.length;
        for (let i = 0; i < armsNum; i++) {
            const arm = [];
            const springStrength = 0.005;

            const azimuth = (i / armsNum) * Math.PI * 2;
            // The four sheets grow out of the inner bell surface. The first
            // two rows follow that surface through the whole pulse and roll.
            const axis = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
            const span = oralArmLengths[i];
            for (let y = 0; y < armsLength; y++) {
                const armRow = [];
                const f = y/(armsLength-1);
                const fullness = Math.sin(Math.PI*Math.pow(f,.76));
                // Ruffles run along each ribbon as it grows. A longer edge
                // folds more closely near the tip than at the mouth.
                const pleat = (17+1.8*i)*f+(12-1.2*i)*f*f+1.2*Math.sin(6*f+i)+i*1.9;
                for (let x = 0; x < armsWidth; x++) {
                    const hem = x/(armsWidth-1);
                    const frill = fullness*hem*hem;
                    const tip = Math.max(0,(f-.69)/.31);
                    const taper = 1-.78*tip*tip*(3-2*tip);
                    const collar = Math.min(1, y/10);
                    const zenith = .11 + hem*(.06+.18*collar+.105*fullness)*taper;
                    // The lip is longer than its seam. Give it real pleats
                    // in the rest mesh so the springs can open and bunch them.
                    const offset = axis.clone().multiplyScalar(.17*frill*Math.sin(pleat)
                        +.28*f*Math.sin(4.4*f+i*1.8));
                    offset.x+=Math.sin(azimuth)*.28*f*f;
                    offset.z+=Math.cos(azimuth)*.28*f*f;
                    offset.y = -.028 - span*f + .095*frill*Math.cos(pleat);
                    const fixed = y < 2;
                    const vertex = physics.addVertex(new THREE.Vector3(), fixed);
                    bridge.registerVertex(medusaId, vertex, zenith, azimuth, true, offset, 0, fixed);
                    vertex.turnCoupling=.09+.91*Math.exp(-3.9*f);
                    armRow.push(vertex);
                }
                arm.push(armRow);
            }
            arms.push(arm);

            for (let y = 1; y < armsLength; y++) {
                for (let x = 0; x < armsWidth; x++) {
                    const v0 = arm[y][x];
                    const v1 = arm[y-1][x];
                    // Give one lip a little less rest length near the tip.
                    const tip = Math.max(0, (y / (armsLength - 1) - .65) / .35);
                    const innerLip = x / (armsWidth - 1);
                    physics.addSpring(v0, v1, springStrength, 1 - .14 * tip * tip * innerLip);
                    if (x > 0) {
                        const v2 = arm[y][x-1];
                        physics.addSpring(v0, v2, springStrength, 1);
                        physics.addSpring(v0, arm[y-1][x-1], springStrength*.48, 1);
                    }
                    if (x > 1) {
                        const v2 = arm[y][x-2];
                        physics.addSpring(v0, v2, springStrength, 1);
                    }
                    if (y > 1) {
                        const v2 = arm[y-2][x];
                        physics.addSpring(v0, v2, springStrength, 1);
                    }

                    if (y > 5 && (y-3) % 5 === 0) {
                        const v2 = arm[y-5][x];
                        const lengthFactor = .92 - .13*innerLip - .12*tip;
                        physics.addSpring(v0, v2, springStrength*.13, lengthFactor);
                    }
                }
            }
        }

        /* ##################################
        create geometry
        #################################### */

        // Two fine threads take their attachments from each ribbon. Their
        // solver reads these positions without applying force to the sheet.
        // Two strips per frond cover the seam and the more mobile,
        // pleated hem. Skip the sewn collar inside the bell.
        this.contactStrips = arms.flatMap(arm => arm.slice(8,-1).flatMap((row,i) =>
            [0,2].map(col => [row[col].id, row[col+2].id, arm[i+9][col].id, arm[i+9][col+2].id])));
        this.wakeRows = arms[0].map((_,row)=>arms.map(arm=>arm[row][1].id));
        this.filamentSeams = arms.flatMap((arm,i)=>[arm[11+i%2][0],arm[14+i%2][3]]);
        const firstId = arms[0][0][0].id;
        const armCount = armsNum*armsLength*armsWidth;
        const rimIds = this.medusa.bell.margin.bellMarginRows.flatMap(row=>row.slice(0,-1).map(v=>v.id));
        const rimVertices = instancedArray(new Uint32Array(rimIds), 'uint');
        this.wake = createBellWake();
        this.fronds = arms.map((_,i)=>createFrond(i));
        MedusaOralArms.motion = uniformArray(arms.map(()=>new THREE.Vector4(1,0,0,0)), 'vec4');
        MedusaOralArms.firstId = firstId;
        MedusaOralArms.nodesPerArm = armsLength*armsWidth;
        MedusaOralArms.flowSpeed = uniformArray(this.wake.speed, 'float');
        MedusaOralArms.rimDepth = instancedArray(2, 'float');
        this.measureRim = computeRange(1, () => {
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const deepest = float(-2).toVar();
            const radius2 = float(1.7*1.7).toVar();
            Loop(rimIds.length, ({i}) => {
                const pos = physics.positionData.element(rimVertices.element(i)).xyz;
                const offset = pos.sub(center);
                const depth = offset.dot(down);
                deepest.assign(deepest.max(depth));
                radius2.assign(radius2.max(offset.dot(offset).sub(depth.mul(depth))));
            });
            MedusaOralArms.rimDepth.element(0).assign(deepest.add(.035));
            MedusaOralArms.rimDepth.element(1).assign(radius2.sqrt().add(.09));
        });
        // Change distances between neighbouring spring nodes. The inner seam
        // takes up more slack than the free hem, so the sheet buckles locally.
        const springCount=physics.springs.length-firstSpring;
        const resting=instancedArray(springCount,'float');
        this.cacheRestLengths = computeRange(springCount, () => {
            resting.element(instanceIndex).assign(physics.springParamsData.element(instanceIndex.add(firstSpring)).y);
        });
        this.adjustSeams = computeRange(springCount, () => {
            const id=instanceIndex.add(firstSpring);
            const ends=physics.springVertexData.element(id).sub(uint(firstId));
            const arm=ends.x.div(uint(armsLength*armsWidth));
            const row=ends.x.div(uint(armsWidth)).mod(uint(armsLength));
            const f=float(row).div(armsLength-1);
            const across=float(ends.x.mod(uint(armsWidth))).div(armsWidth-1);
            const response=MedusaOralArms.motion.element(arm);
            const fold=mix(response.z,response.w,smoothstep(.26,.86,f));
            const otherRow=ends.y.div(uint(armsWidth)).mod(uint(armsLength));
            const longitudinal=float(row.notEqual(otherRow));
            const uptake=mix(.11,mix(.30,.065,across),longitudinal);
            const rest=resting.element(instanceIndex);
            const tail=smoothstep(.55,.94,f).mul(longitudinal);
            const edgeBias=across.sub(.5).mul(tail).mul(response.y).mul(.13);
            const extension=response.x.sub(1).mul(longitudinal).mul(.23);
            physics.springParamsData.element(id).y.assign(rest.mul(fold.mul(uptake).oneMinus().add(extension).add(edgeBias)));
        });
        this.flowTime=uniform(0);
        this.drag = uniform(0);
        // Snapshot normals before any contact corrections update the lattice.
        // A ribbon moving edge-on slips through water while a broad face cups it.
        const normals=instancedArray(armCount,'vec3');
        this.sampleNormals = computeRange(armCount, () => {
            const id=instanceIndex.add(uint(firstId));
            const col=instanceIndex.mod(uint(armsWidth));
            const row=instanceIndex.div(uint(armsWidth)).mod(uint(armsLength));
            const point=i=>physics.positionData.element(i).xyz;
            const across=point(id.add(uint(col.lessThan(armsWidth-1)))).sub(point(id.sub(uint(col.greaterThan(0)))));
            const along=point(id.add(uint(row.lessThan(armsLength-1)).mul(armsWidth)))
                .sub(point(id.sub(uint(row.greaterThan(0)).mul(armsWidth))));
            const n=across.cross(along);
            normals.element(instanceIndex).assign(n.div(n.length().max(.00001)));
        });
        this.settleTissue = computeRange(armCount, () => {
            const id = instanceIndex.add(uint(firstId));
            const row = instanceIndex.div(uint(armsWidth)).mod(uint(armsLength));
            If(row.greaterThanEqual(uint(2)), () => {
                const root = physics.positionData.element(id.sub(row.mul(uint(armsWidth)))).xyz;
                const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
                const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
                const pos = physics.positionData.element(id).xyz.toVar();
                const rim = MedusaOralArms.rimDepth.element(0);
                const rootDepth = root.sub(center).dot(down);
                const depth = pos.sub(center).dot(down);
                const arm = instanceIndex.div(uint(armsWidth*armsLength));
                const motion = MedusaOralArms.motion.element(arm);
                const f = float(row).div(armsLength-1);
                const minimum = mix(rootDepth,rim.add(.11).sub(MedusaOralArms.outsideDrop(pos.sub(center),down)),smoothstep(0,8,float(row)));
                const penetration = minimum.sub(depth).max(0);
                pos.addAssign(down.mul(penetration));
                // Keep the upper stalk near its own attachment while it is
                // inside the skirt. Leave the released ribbon free to trail.
                const lateral = pos.sub(root).sub(down.mul(pos.sub(root).dot(down)));
                const excess = lateral.length().sub(float(row).mul(.038)).max(0);
                pos.subAssign(lateral.mul(excess.div(lateral.length().max(.001)))
                    .mul(smoothstep(.02,.38,depth.sub(rim)).oneMinus()).mul(smoothstep(6,12,float(row)).oneMinus()));
                const radial = pos.sub(center).sub(down.mul(pos.sub(center).dot(down)));
                const speed = MedusaOralArms.waterAt(depth.sub(rim));
                const weight = smoothstep(.68,1.6,radial.length()).oneMinus();
                const velocity = physics.forceData.element(id).xyz.toVar();
                // Verlet velocity is displacement per 1/360-second substep.
                const azimuth = float(arm).mul(Math.PI/2);
                const outward = Medusa.uniforms.matrix.mul(vec4(sin(azimuth),0,cos(azimuth),0)).xyz;
                const column = float(instanceIndex.mod(uint(armsWidth))).div(armsWidth-1);
                const collar = smoothstep(.16,.46,f).oneMinus();
                const fold = mix(motion.z,motion.w,smoothstep(.26,.86,f));
                const opening = column.mul(.52).add(.15).mul(fold.mul(-.25).add(1));
                const neck = outward.mul(opening).sub(radial).mul(collar).mul(4);
                // World-space crossflow passes through neighbouring sheets.
                // Free tissue takes its direction from local water velocity,
                // tension and its own inertia as the bell changes heading.
                const t=this.flowTime;
                const current = vec3(
                    sin(pos.y.mul(.86).add(pos.z.mul(.48)).sub(t.mul(.71))),
                    sin(pos.x.mul(.63).sub(pos.z.mul(.51)).add(t.mul(.42))).mul(.40),
                    cos(pos.y.mul(.68).add(pos.x.mul(.73)).sub(t.mul(.56)))
                ).mul(.63);
                const entrain = radial.sub(outward.mul(.20)).mul(.94);
                const jet = down.mul(1.12).sub(entrain).mul(speed).mul(weight);
                const relativeFlow = current.add(jet).div(360).sub(velocity);
                const normal = normals.element(instanceIndex);
                const faceLoad = normal.mul(relativeFlow.dot(normal));
                const lipDrag = column.mul(.85).add(.70);
                velocity.addAssign(relativeFlow.mul(.32).add(faceLoad.mul(lipDrag))
                    .add(neck.div(360)).mul(this.drag));
                If(penetration.greaterThan(0), () => {
                    velocity.subAssign(down.mul(velocity.dot(down).min(0)));
                });
                physics.positionData.element(id).assign(vec4(pos,1));
                physics.forceData.element(id).assign(velocity);
            });
        });

        const armsPositionArray = [];
        const armsVertexIdArray = [];
        const armsSideArray = [];
        const frills = [];
        const sheetCoordinates = [];
        const seamNeighbors = [];
        const armsUvArray = [];
        const armsIndices = [];

        let armsVertexCount = 0;
        const addArmsVertex = (v0, v1, v2, v3, side, width, uvx, uvy, frill = [0,0,0,0], rowBlend = 0, neighbors = [0,0,0,0], across=.5, tissueU=uvx) => {
            const ptr = armsVertexCount;

            frills.push(...frill);
            sheetCoordinates.push(across,rowBlend+.5,tissueU);
            seamNeighbors.push(...neighbors);
            armsPositionArray[ptr * 3 + 0] = 0;
            armsPositionArray[ptr * 3 + 1] = 0;
            armsPositionArray[ptr * 3 + 2] = 0;
            armsVertexIdArray[ptr * 4 + 0] = v0 ? v0.id : 0;
            armsVertexIdArray[ptr * 4 + 1] = v1 ? v1.id : 0;
            armsVertexIdArray[ptr * 4 + 2] = v2 ? v2.id : 0;
            armsVertexIdArray[ptr * 4 + 3] = v3 ? v3.id : 0;
            armsUvArray[ptr * 2 + 0] = uvx;
            armsUvArray[ptr * 2 + 1] = uvy;

            armsSideArray[ptr*4+0] = side.x;
            armsSideArray[ptr*4+1] = side.y;
            armsSideArray[ptr*4+2] = side.z;
            armsSideArray[ptr*4+3] = width;

            armsVertexCount++;
            return ptr;
        };

        const outerSide = new THREE.Vector3(0,0,1);
        const innerSide = new THREE.Vector3(0,0,-1);
        // Interpolate the spring lattice before shading. The continuous
        // membrane and its scalloped flounces use the same moving seam.
        for (const arm of arms) {
            const rows = (armsLength-1)*3, cols = (armsWidth-1)*2;
            for (const side of [outerSide,innerSide]) {
                const first = armsVertexCount;
                for (let j=0;j<=rows;j++) {
                    const row=j/3, y=Math.min(armsLength-2,Math.floor(row));
                    const prev=arm[Math.max(0,y-1)], next=arm[Math.min(armsLength-1,y+2)];
                    for (let k=0;k<=cols;k++) {
                        const col=k/2, x=Math.min(armsWidth-2,Math.floor(col));
                        const width=.013*(1-.65*j/rows)*Math.sin(Math.PI*k/cols);
                        addArmsVertex(arm[y][x],arm[y][x+1],arm[y+1][x],arm[y+1][x+1],
                            side,width,.10+.40*k/cols,row*.05,[0,0,0,0],row-y-.5,
                            [prev[x].id,prev[x+1].id,next[x].id,next[x+1].id],col-x);
                    }
                }
                for (let j=0;j<rows;j++) for (let k=0;k<cols;k++) {
                    const a=first+j*(cols+1)+k, b=a+cols+1;
                    if (side===outerSide) armsIndices.push(a,b,a+1,a+1,b,b+1);
                    else armsIndices.push(a+1,b,a,b+1,b,a+1);
                }
            }
        }

        // Build open, cupped flounces along the upper third. Two lobes can
        // overlap in projection while their hems occupy different depths.
        for (const [i,arm] of arms.entries()) {
            for (let lobe=0; lobe<3+(i%2); lobe++) {
                const start = 8 + lobe*4 + (i%2);
                const rows = Math.min(armsLength-4-start,8 + (i+2*lobe)%4);
                const phase = i*1.71+lobe*2.43;
                const reach = .115+.055*(1+Math.sin(phase+.4));
                const segments = 36, strips = 6;
                const first = armsVertexCount;
                for (let j=0; j<=segments; j++) {
                    const along = j/segments;
                    const row = start+along*rows;
                    const y = Math.floor(row);
                    const x = armsWidth-2-(lobe%2);
                    const fullness = .12+.88*Math.sin(Math.PI*along)**.8;
                    const scallop = along*(17+3*lobe)+phase;
                    for (let k=0; k<=strips; k++) {
                        const u = k/strips;
                        const lip = u*u;
                        const theta = u*(1.1+.54*Math.sin(scallop));
                        const radius = reach*fullness;
                        const breadth = radius*Math.sin(theta)*(1+.15*lip*Math.sin(2.4*scallop));
                        const cup = radius*(1-Math.cos(theta)) + .072*fullness*lip*Math.sin(scallop);
                        const drop = .12*fullness*u + .035*lip*Math.cos(scallop);
                        const handed = (i+lobe)%2 ? -1 : 1;
                        addArmsVertex(arm[y][x], arm[y][x+1], arm[y+1][x], arm[y+1][x+1],
                            outerSide, .009, .10+.40*u, row*.05,
                            [breadth,drop,handed*cup,scallop-u], row-y-.5,
                            [arm[y-1][x].id,arm[y-1][x+1].id,arm[y+2][x].id,arm[y+2][x+1].id],.5,.10+.40*(x+.5)/(armsWidth-1));
                    }
                }
                for (let j=0; j<segments; j++) {
                    for (let k=0; k<strips; k++) {
                        const a=first+j*(strips+1)+k, b=a+strips+1;
                        armsIndices.push(a,b,a+1,a+1,b,b+1, a+1,b,a,b+1,b,a+1);
                    }
                }
            }
        }

        const armsPositionBuffer =  new THREE.BufferAttribute(new Float32Array(armsPositionArray), 3, false);
        const armsVertexIdBuffer =  new THREE.BufferAttribute(new Uint32Array(armsVertexIdArray), 4, false);
        const armsSideBuffer =  new THREE.BufferAttribute(new Float32Array(armsSideArray), 4, false);
        const armsUvBuffer =  new THREE.BufferAttribute(new Float32Array(armsUvArray), 2, false);
        const armsGeometry = new THREE.BufferGeometry();
        armsGeometry.setAttribute('sheetCoordinates',new THREE.Float32BufferAttribute(sheetCoordinates,3));
        armsGeometry.setAttribute('seamNeighbors', new THREE.Uint32BufferAttribute(seamNeighbors, 4));
        armsGeometry.setAttribute('frill', new THREE.Float32BufferAttribute(frills, 4));
        armsGeometry.setAttribute('position', armsPositionBuffer);
        armsGeometry.setAttribute('vertexIds', armsVertexIdBuffer);
        armsGeometry.setAttribute('sideData', armsSideBuffer);
        armsGeometry.setAttribute('uv', armsUvBuffer);
        armsGeometry.setIndex(armsIndices);

        this.object = new THREE.Mesh(armsGeometry, MedusaOralArms.material);
        this.object.frustumCulled = false;
        this.object.renderOrder = 21;
        this.object.onBeforeRender = () => {
            Medusa.uniforms.matrix.value.copy(this.medusa.transformationObject.matrix);
            Medusa.uniforms.charge.value = this.medusa.charge;
        }
    }
}