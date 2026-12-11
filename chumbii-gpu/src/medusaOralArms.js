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

import {createBellWake, wakeCells, wakeSpacing} from '../../dist/chumbii-wake.js';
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
            const top = p0.add(p1).mul(0.5);
            const bottom = p2.add(p3).mul(0.5);
            const left = p0.add(p2).mul(0.5);
            const right = p1.add(p3).mul(0.5);
            bitangent.assign(right.sub(left));
            tangent.assign(bottom.sub(top));
            const pos = top.add(bottom).mul(0.5).toVar();
            const frill = attribute('frill');
            const blend = attribute('rowBlend');
            pos.addAssign(tangent.mul(blend));
            const span = mix(p1.sub(p0),p3.sub(p2),blend.add(.5)).normalize();
            const flow = tangent.toVar();
            const neighbors = attribute('seamNeighbors');
            If(neighbors.w.greaterThan(uint(0)), () => {
                const t0 = point(neighbors.y).sub(point(neighbors.x));
                const t1 = point(neighbors.w).sub(point(neighbors.z));
                flow.assign(mix(t0,t1,blend.add(.5)));
            });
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
            pos.addAssign(lipOffset);
            position.assign(pos);

            normal.assign(tangent.cross(bitangent).normalize().mul(side.z));
            normal.addAssign(tangent.normalize().mul(side.y));
            normal.addAssign(bitangent.normalize().mul(side.x));
            position.addAssign(normal.mul(side.w));
            If(neighbors.w.greaterThan(uint(0)), () => {
                const depth = position.sub(center).dot(down);
                position.addAssign(down.mul(rim.add(.04).sub(depth).max(0)));
            });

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
                const pleat = 27*f + .95*Math.sin(7*f+i) + i*1.9;
                for (let x = 0; x < armsWidth; x++) {
                    const hem = x/(armsWidth-1);
                    const frill = fullness*hem*hem;
                    const tip = Math.max(0,(f-.69)/.31);
                    const taper = 1-.84*tip*tip*(3-2*tip);
                    const zenith = .035 + hem*(.27+.17*fullness)*taper;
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
                const minimum = mix(rootDepth,rim.add(.10),smoothstep(0,9,float(row)));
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
                const waterVelocity = down.mul(.85).sub(radial.mul(1.6)).mul(speed).div(360);
                velocity.addAssign(waterVelocity.sub(velocity).mul(weight).mul(this.drag).mul(speed.min(1)));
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
        const rowBlends = [];
        const seamNeighbors = [];
        const armsUvArray = [];
        const armsIndices = [];

        let armsVertexCount = 0;
        const addArmsVertex = (v0, v1, v2, v3, side, width, uvx, uvy, frill = [0,0,0,0], rowBlend = 0, neighbors = [0,0,0,0]) => {
            const ptr = armsVertexCount;

            frills.push(...frill);
            rowBlends.push(rowBlend);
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
        const rightSide = new THREE.Vector3(1,0,0);
        const leftSide = new THREE.Vector3(-1,0,0);

        for (let i = 0; i < armsNum; i++) {
            const arm = arms[i];
            const armVertexRows = [];


            for (let y = 1; y < armsLength; y++) {
                const armVertexRow = [];
                const backSideRow = [];
                for (let x = 0; x < armsWidth - 1; x++) {
                    const width = y === armsLength - 1 ? 0 : (0.02 + (1.0 - y/armsLength) * 0.02);
                    const v0 = arm[y - 1][x];
                    const v1 = arm[y - 1][x + 1];
                    const v2 = arm[y][x];
                    const v3 = arm[y][x + 1];
                    if (x === 0) {
                        const vertex = addArmsVertex(v0, v1, v2, v3, leftSide, width, 0, y * 0.05);
                        armVertexRow.push(vertex);
                    }
                    {
                        const vertex = addArmsVertex(v0, v1, v2, v3, outerSide, width, 0.1 + x * 0.1, y * 0.05);
                        armVertexRow.push(vertex);
                        const backVertex = addArmsVertex(v0, v1, v2, v3, innerSide, width, 0.1 + x * 0.1, y * 0.05);
                        backSideRow.push(backVertex);
                    }
                    if (x === armsWidth - 2) {
                        const vertex = addArmsVertex(v0, v1, v2, v3, rightSide, width, 0.2 + x * 0.1, y * 0.05);
                        armVertexRow.push(vertex);
                    }
                }
                armVertexRow.push(...backSideRow.reverse());
                armVertexRow.push(armVertexRow[0]);
                armVertexRows.push(armVertexRow);
            }

            for (let y = 1; y < armsLength - 1; y++) {
                for (let x = 0; x < armVertexRows[y].length - 1; x++) {
                    const v0 = armVertexRows[y - 1][x];
                    const v1 = armVertexRows[y - 1][x + 1];
                    const v2 = armVertexRows[y][x];
                    const v3 = armVertexRows[y][x + 1];
                    armsIndices.push(v2, v1, v0);
                    armsIndices.push(v1, v2, v3);
                }
            }
        }

        // Build open, cupped flounces along the upper third. Two lobes can
        // overlap in projection while their hems occupy different depths.
        for (const [i,arm] of arms.entries()) {
            for (let lobe=0; lobe<3+(i%2); lobe++) {
                const start = 10 + lobe*3 + (i%2);
                const rows = 6 + (i+2*lobe)%5;
                const phase = i*1.71+lobe*2.43;
                const reach = .22+.12*(1+Math.sin(phase+.4));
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
                        const drop = -.13*fullness*u + .075*lip*Math.cos(scallop);
                        const handed = (i+lobe)%2 ? -1 : 1;
                        addArmsVertex(arm[y][x], arm[y][x+1], arm[y+1][x], arm[y+1][x+1],
                            outerSide, .009, .10+.40*u, row*.05,
                            [breadth,drop,handed*cup,scallop-u], row-y-.5,
                            [arm[y-2][x].id,arm[y+2][x].id,arm[y-1][x].id,arm[y+3][x].id]);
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
        armsGeometry.setAttribute('rowBlend', new THREE.Float32BufferAttribute(rowBlends, 1));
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