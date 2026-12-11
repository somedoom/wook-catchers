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

import {createBellWake, createFrond, wakeCells, wakeSpacing} from '../../dist/chumbii-wake.js';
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
            const jet = MedusaOralArms.waterAt(gap).mul(.65).clamp(0,1);
            const hem = frill.x.abs();
            // The seam stays attached. Water turns the loose lip inward
            // and downstream, reducing its span while deepening the cup.
            const lipOffset = span.mul(frill.x.mul(jet.mul(-.6).add(1)))
                .add(flow.normalize().mul(frill.y))
                .add(sheetNormal.mul(frill.z).mul(jet.mul(.28).add(1)))
                .add(down.mul(hem).mul(jet).mul(.62)).mul(smoothstep(.02,.26,gap));
            const tissueU = attribute('sheetCoordinates').z;
            const margin = smoothstep(.26,.50,tissueU);
            const ripple = sin(uv().y.mul(59).add(tissueU.mul(6))).mul(.032)
                .add(sin(uv().y.mul(33).sub(tissueU.mul(7))).mul(.047));
            pos.addAssign(sheetNormal.mul(margin).mul(ripple).mul(smoothstep(.02,.35,gap)));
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
            position.subAssign(lateral.mul(excess.div(lateral.length().max(.001))).mul(free.oneMinus()));
            const minimum = mix(rawDepth,rim.add(.045),neck);
            position.addAssign(down.mul(minimum.sub(rawDepth).max(0)));

            vNormal.assign(transformNormalToView(normal));
            return position;
        })();
        //MedusaOralArms.material.normalNode = normalMap(texture(Medusa.normalMap), Medusa.uniforms.normalMapScale); //transformNormalToView(vNormal);
        MedusaOralArms.material.opacityNode = Fn(() => {
            const fog = Background.getFog;
            const lip = smoothstep(.26,.49,uv().x);
            return float(.46).sub(lip.mul(.13)).mul(fog);
        })();

        // Dye the recessed face itself. Blue transmitted through a clear
        // material would otherwise dominate it at every slider setting.
        const recess = smoothstep(.13,.33,uv().x).oneMinus();
        MedusaOralArms.material.transmissionNode = recess.mul(-.38).add(.58);
        const emissive = float().toVar("medusaOralArmsEmission");
        MedusaOralArms.material.colorNode = Fn(() => {
            const noise = triNoise3D(vec3(uv().mul(2.0), 1.34), 0.0, time).toVar(); //mx_perlin_noise_float(vUv.mul(6));
            const white = Medusa.uniforms.pearl.sub(noise);
            const orange = Medusa.uniforms.rim.sub(noise);

            const a = uv().x.add(noise.mul(0.3));
            const limit = sin(uv().y.mul(100)).mul(0.03).add(0.3);
            const value = smoothstep(limit,0.6,a).oneMinus();
            emissive.assign(value.oneMinus());
            emissive.addAssign(Medusa.uniforms.charge.mul(0.5));
            const color = vec3().toVar("fragmentColor");
            const face = mix(mix(orange, white, value), Medusa.uniforms.underside, recess.mul(.72));
            color.assign(mix(face,Medusa.uniforms.pearl,.14));

            return color;
        })();

        MedusaOralArms.material.emissiveNode = Fn(() => {
            const red = Medusa.uniforms.fold;
            // A thin lit lip borders the darker, transparent ribbon face.
            // Its width follows the folded mesh in perspective.
            const lip = smoothstep(.365, .47, uv().x);
            const glancing = vNormal.normalize().z.abs().oneMinus();
            const edgeColor = mix(Medusa.uniforms.rim, Medusa.uniforms.pearl, .35);
            const shadow = Medusa.uniforms.underside.mul(recess).mul(.66);
            return red.mul(emissive.mul(.5)).add(shadow)
                .add(edgeColor.mul(lip).mul(glancing.mul(.48).add(.18)))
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

    static waterAt(depth) {
        const cell = depth.div(wakeSpacing).clamp(0,wakeCells-1);
        const i = uint(cell);
        return mix(this.flowSpeed.element(i),this.flowSpeed.element(i.add(1).min(uint(wakeCells-1))),cell.fract());
    }

    async updateFlow(renderer,dt) {
        const {phase,transformationObject} = this.medusa;
        // Same muscle radius and phase delay used by getBellPosition.
        this.wake.advance(1.3+.3*Math.cos(phase-.8),dt);
        for (const [i,frond] of this.fronds.entries()) {
            frond.advance(this.wake,dt);
            this.motion.array[i].set(frond.stretch,frond.bend);
        }
        Medusa.uniforms.matrix.value.copy(transformationObject.matrix);
        this.drag.value = 1-Math.exp(-dt*6);
        await renderer.computeAsync(this.measureRim);
        await renderer.computeAsync(this.settleTissue);
    }

    createGeometry() {
        const { physics, medusaId, bridge } = this.medusa;

        /* ##################################
        tentacles
        #################################### */
        const armsNum = 4;
        const armsLength = 35;
        const armsWidth = 5;
        const arms = [];
        for (let i = 0; i < armsNum; i++) {
            const arm = [];
            const springStrength = 0.005;

            const azimuth = (i / armsNum) * Math.PI * 2;
            // The four sheets grow out of the inner bell surface. The first
            // two rows follow that surface through the whole pulse and roll.
            const axis = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
            const span = 3.55 + .30*Math.sin(2.3*i);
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
                    const taper = 1-.84*tip*tip*(3-2*tip);
                    const collar = Math.min(1, y/10);
                    const zenith = .11 + hem*(.06+.28*collar+.13*fullness)*taper;
                    // The lip is longer than its seam. Give it real pleats
                    // in the rest mesh so the springs can open and bunch them.
                    const offset = axis.clone().multiplyScalar(.29*frill*Math.sin(pleat));
                    offset.y = -.012 - span*f + .105*frill*Math.cos(pleat);
                    const fixed = y < 2;
                    const vertex = physics.addVertex(new THREE.Vector3(), fixed);
                    bridge.registerVertex(medusaId, vertex, zenith, azimuth, true, offset, 0, fixed);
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
                        const lengthFactor = .76 - .25*innerLip - .20*tip;
                        physics.addSpring(v0, v2, springStrength*0.2, lengthFactor);
                    }
                }
            }
        }

        /* ##################################
        create geometry
        #################################### */

        const firstId = arms[0][0][0].id;
        const armCount = armsNum*armsLength*armsWidth;
        const rimIds = this.medusa.bell.margin.bellMarginRows.flatMap(row=>row.slice(0,-1).map(v=>v.id));
        const rimVertices = instancedArray(new Uint32Array(rimIds), 'uint');
        this.wake = createBellWake();
        this.fronds = arms.map((_,i)=>createFrond(i));
        this.motion = uniformArray(arms.map(()=>new THREE.Vector2(1,0)), 'vec2');
        MedusaOralArms.flowSpeed = uniformArray(this.wake.speed, 'float');
        MedusaOralArms.rimDepth = instancedArray(1, 'float');
        this.measureRim = Fn(() => {
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const deepest = float(-2).toVar();
            Loop(rimIds.length, ({i}) => {
                const pos = physics.positionData.element(rimVertices.element(i)).xyz;
                deepest.assign(deepest.max(pos.sub(center).dot(down)));
            });
            MedusaOralArms.rimDepth.element(0).assign(deepest.add(.035));
        })().compute(1);
        this.drag = uniform(0);
        this.settleTissue = Fn(() => {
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
                const motion = this.motion.element(arm);
                const f = float(row).div(armsLength-1);
                // A flexible sheet can furl at the tip. Its proximal folds still
                // have length and cannot all stack onto the rim plane.
                const freeLength = f.sub(.24).max(0).mul(2.30).mul(motion.x);
                const minimum = mix(rootDepth,rim.add(.12),smoothstep(0,8,float(row))).add(freeLength);
                const penetration = minimum.sub(depth).max(0);
                pos.addAssign(down.mul(penetration));
                // Keep the upper stalk near its own attachment while it is
                // inside the skirt. Leave the released ribbon free to trail.
                const lateral = pos.sub(root).sub(down.mul(pos.sub(root).dot(down)));
                const excess = lateral.length().sub(float(row).mul(.038)).max(0);
                pos.subAssign(lateral.mul(excess.div(lateral.length().max(.001)))
                    .mul(smoothstep(.02,.38,depth.sub(rim)).oneMinus()));
                const radial = pos.sub(center).sub(down.mul(pos.sub(center).dot(down)));
                const speed = MedusaOralArms.waterAt(depth.sub(rim));
                const weight = smoothstep(.68,1.6,radial.length()).oneMinus();
                const velocity = physics.forceData.element(id).xyz.toVar();
                // Verlet velocity is displacement per 1/360-second substep.
                const azimuth = float(arm).mul(Math.PI/2);
                const outward = Medusa.uniforms.matrix.mul(vec4(sin(azimuth),0,cos(azimuth),0)).xyz;
                const tangent = outward.cross(down);
                const tip = smoothstep(.46,1,f);
                const span = sin(float(arm).mul(2.3)).mul(.30).add(3.55);
                const relaxed = rootDepth.add(span.mul(f).mul(motion.x));
                // Fold the free end across its own sheet and let it rise as
                // slack collects. The current still carries the whole ribbon.
                const turn = motion.y.mul(2.5).mul(tip);
                const desiredDepth = relaxed.sub(tip.mul(turn.cos().oneMinus()).mul(.36)).max(minimum);
                const column = float(instanceIndex.mod(uint(armsWidth))).div(armsWidth-1);
                const spread = column.mul(.70).add(.12).mul(speed.mul(-.19).add(1)).add(tip.mul(.13));
                const sweep = sin(f.mul(5.4).add(azimuth)).mul(f).mul(.23);
                const desiredSide = outward.mul(spread)
                    .add(tangent.mul(sweep.add(turn.sin().mul(tip).mul(.75))));
                const restoring = down.mul(desiredDepth.sub(depth).mul(8))
                    .add(desiredSide.sub(radial).mul(4.8));
                const waterVelocity = down.mul(.55).sub(radial.sub(outward.mul(.22)).mul(1.2)).mul(speed).mul(weight);
                velocity.addAssign(waterVelocity.add(restoring).div(360).sub(velocity).mul(this.drag));
                If(penetration.greaterThan(0), () => {
                    velocity.subAssign(down.mul(velocity.dot(down).min(0)));
                });
                physics.positionData.element(id).assign(vec4(pos,1));
                physics.forceData.element(id).assign(velocity);
            });
        })().compute(armCount);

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
                const reach = .18+.08*(1+Math.sin(phase+.4));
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
                        const cup = radius*(1-Math.cos(theta)) + .13*fullness*lip*Math.sin(scallop);
                        const drop = .17*fullness*u + .055*lip*Math.cos(scallop);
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