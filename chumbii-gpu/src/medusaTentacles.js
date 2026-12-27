import {computeRange} from './physics/computeRange';
import * as THREE from "three/webgpu";
import {
    Fn, uniform,
    attribute,
    varying,
    vec3,
    transformNormalToView,
    If, mix, select, smoothstep, Loop, instancedArray, instanceIndex, uint, cos, sin, float, mrt, vec4
} from "three/tsl";

import {filamentCount,centralFilamentCount,filamentLength,filamentWake} from '../../dist/chumbii-wake.js';
import {conf} from "./conf";
import {Medusa} from "./medusa";
import {MedusaOralArms} from "./medusaOralArms";
import {Background} from "./background";


export class MedusaTentacles {
    object = null;

    constructor(medusa) {
        this.medusa = medusa;
    }

    static createMaterial(physics) {
        const { roughness, metalness, transmission, color, iridescence, iridescenceIOR, clearcoat, clearcoatRoughness } = conf;
        MedusaTentacles.material = new THREE.MeshPhysicalNodeMaterial({
            //side: THREE.Single,
            roughness, metalness, iridescence, iridescenceIOR,
            color: 0xddddff,
            opacity: 0.2,
            transparent: true,
        });

        const vNormal = varying(vec3(0), "v_normalView");
        MedusaTentacles.material.positionNode = Fn(() => {
            const vertexIds = attribute('vertexIds');
            const angle = attribute('angle');
            const width = attribute('width');
            const rootIds = attribute('rimQuad');
            const point = id => physics.positionData.element(id).xyz;
            const upper = point(rootIds.x).add(point(rootIds.y)).mul(.5);
            const lower = point(rootIds.z).add(point(rootIds.w)).mul(.5);
            // The last skirt quad has a rolled hem .014 thick in its
            // own tangent direction. Sew the filament to its outer edge.
            const seam = lower.sub(upper);
            const hemTangent = seam.div(seam.length().max(.00001));
            const root = upper.add(lower).mul(.5).add(hemTangent.mul(.017));
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const rawDepth = root.sub(center).dot(down);
            const strand = attribute('strand');
            const inner = strand.greaterThanEqual(uint(filamentCount));
            const rimDepth = MedusaOralArms.rimDepth.element(0);
            const exit = MedusaTentacles.exitDepth.element(strand.min(uint(filamentCount).sub(uint(1))));
            // Keep the sewn end within one thread width of the visible lip.
            // Clear the neighbouring scallops over the first span.
            const depth = mix(exit.min(rawDepth.add(.012)),rimDepth.add(.055),float(inner)).max(rawDepth);
            const attachment = root.add(down.mul(depth.sub(rawDepth)));
            const reach = MedusaOralArms.rimDepth.element(0).sub(depth).max(0);
            const segment = attribute('segment');
            const u = attribute('interpolation');
            function guide(id, step) {
                const raw = point(id);
                const offset = raw.sub(attachment);
                const axial = offset.dot(down);
                const free = smoothstep(.55,3.1,step);
                const side = offset.sub(down.mul(axial)).mul(free);
                const neck = reach.add(.045).mul(step.clamp(0,1));
                const drop = MedusaOralArms.outsideDrop(attachment.add(side).sub(center),down);
                const floor = neck.add(step.sub(1).max(0).min(3).mul(.06)).sub(drop.mul(free))
                    .sub(depth.sub(rimDepth).max(0).mul(float(inner)).mul(free));
                return attachment.add(side).add(down.mul(mix(floor,axial.max(floor),free)));
            }
            const a=guide(vertexIds.x,segment.sub(1)), b=guide(vertexIds.y,segment);
            const c=guide(vertexIds.z,segment.add(1)), d=guide(vertexIds.w,segment.add(2));
            // A uniform cubic B-spline spreads a bend across three spans.
            // Extrapolate the missing neighbours so the seam and tip stay exact.
            const prev = select(vertexIds.x.equal(vertexIds.y), b.mul(2).sub(c), a);
            const next = select(vertexIds.z.equal(vertexIds.w), c.mul(2).sub(b), d);
            const start = prev.add(b.mul(4)).add(c).div(6);
            const slope = c.sub(prev).mul(.5);
            const quadratic = prev.sub(b.mul(2)).add(c).mul(.5);
            const cubic = next.sub(prev).add(b.sub(c).mul(3)).div(6);
            const centerline = start.add(slope.add(quadratic.add(cubic.mul(u)).mul(u)).mul(u));
            const tangent = slope.add(quadratic.mul(2).add(cubic.mul(u).mul(3)).mul(u)).normalize();
            const across=tangent.cross(vec3(.17,.96,.21)).normalize();
            const normal=across.mul(sin(angle)).add(tangent.cross(across).mul(cos(angle)));
            // Let the tip fade in opacity instead of breaking into dots
            // below one pixel. Preserve physical width at the attachment.
            const minWidth=Medusa.uniforms.threadRadius.mul(smoothstep(0,2,segment.add(u)));
            const position=centerline.add(normal.mul(width.max(minWidth))).toVar();
            const along=segment.add(u);
            // Travel down the sewn end until safely past the hem. A cubic
            // between safe nodes can overshoot, so also check the tube wall.
            const minDepth=depth.add(reach.add(.035).mul(along.clamp(0,1)))
                .sub(depth.sub(rimDepth).max(0).mul(float(inner)).mul(smoothstep(0,2,along)))
                .sub(MedusaOralArms.outsideDrop(position.sub(center),down).mul(smoothstep(1,4,along)));
            position.addAssign(down.mul(minDepth.sub(position.sub(center).dot(down)).max(0)));
            vNormal.assign(transformNormalToView(normal));
            return position;
        })();
        //Medusa.tentacleMaterial.normalNode = normalMap(texture(Medusa.normalMap), vec2(0.8,-0.8)); //transformNormalToView(vNormal);
        MedusaTentacles.material.normalNode = vNormal.normalize();
        MedusaTentacles.material.emissiveNode = Fn(() => {
            const strand = float(attribute('strand'));
            const span = attribute('segment').add(attribute('interpolation'));
            const front = Medusa.uniforms.spinProgress.mul(57).sub(21);
            const offset = sin(strand.mul(2.39)).mul(2.8);
            const band = smoothstep(0,5.5,span.add(offset).sub(front).abs()).oneMinus();
            const glint = mix(Medusa.uniforms.threadEdge,Medusa.uniforms.threadPearl,.56);
            const silk = span.mul(.66).sub(Medusa.uniforms.phase.mul(1.7)).add(offset)
                .cos().mul(.5).add(.5).pow(6);
            return glint.mul(band).mul(Medusa.uniforms.spinLight).mul(1.36)
                .add(glint.mul(silk.mul(.24).add(.09))).add(Medusa.uniforms.charge.mul(.46));
        })();
        const pigment = uniform(MedusaTentacles.material.color);
        const outer = float(attribute('strand').lessThan(uint(filamentCount)));
        MedusaTentacles.material.colorNode = mix(pigment,vec3(1),outer.mul(.32));
        MedusaTentacles.material.opacityNode = Fn(() => {
            const fog = Background.getFog;
            const strand = float(attribute('strand'));
            const density = sin(strand.mul(2.17)).mul(.12).add(.52);
            const taper = smoothstep(.002,.011,attribute('width')).mul(.54).add(.46);
            return density.mul(taper).mul(fog).mul(outer.mul(-.24).add(1.08));
        })();
        MedusaTentacles.material.mrtNode = mrt( {
            bloomIntensity: Fn(() => {
                const glowIntensity = Background.getFog * (1.0 + Medusa.uniforms.charge * 2);
                const charge = Medusa.uniforms.charge;
                return vec4(glowIntensity, charge, 0, 1);
            })()
        } );

    }

    createGeometry() {
        const { bell, physics, medusaId, bridge } = this.medusa;
        const { bellMarginRows, bellMarginWidth } = bell.margin;
        /* ##################################
        tentacles
        #################################### */
        const tentacleNum = filamentCount+centralFilamentCount;
        const tentacles = [], attachmentQuads = [], proxyIds = [];
        const wakeParams = [];
        const rows = this.medusa.arms.wakeRows;
        const seams = instancedArray(new Uint32Array(rows.flat()), 'uvec4');
        for (let x=0; x<tentacleNum; x++) {
            const col = Math.floor(x*bellMarginWidth/filamentCount);
            const inner = x>=filamentCount;
            let tentacle, zenith, azimuth, offset;
            if (inner) {
                const seam = this.medusa.arms.filamentSeams[x-filamentCount];
                const rest = bridge.vertices.find(v=>v.id===seam.id);
                zenith = rest.zenith;
                azimuth = rest.azimuth;
                offset=rest.offset.clone();
                const proxy=physics.addVertex(new THREE.Vector3(),true);
                bridge.registerVertex(medusaId,proxy,zenith,azimuth,true,offset.clone(),0,false);
                tentacle=[proxy,proxy,proxy];
                proxyIds.push(seam.id,proxy.id);
                attachmentQuads.push([seam.id,seam.id,seam.id,seam.id]);
            } else {
                tentacle=bellMarginRows.slice(-3).map(row=>row[col]);
                const pivot=tentacle[2];
                zenith = pivot.zenith;
                azimuth = pivot.azimuth;
                offset=pivot.offset.clone();
                attachmentQuads.push(bellMarginRows.slice(-2).flatMap(row=>[row[col].id,row[col+1].id]));
            }
            const springStrength=.0046+.0008*Math.cos(x*2.37);
            const length = filamentLength(x);
            const spans = Math.round(length/.26);
            const tentacleLength = spans+3;
            const segmentLength = length/spans;
            for (let y = 3; y < tentacleLength; y++) {
                const vertex = physics.addVertex(new THREE.Vector3(), false);
                // The rim carries the sewn end around a turn. Distal
                // nodes retain the water's frame until tension reaches them.
                const f = (y-2)/spans;
                const flow = filamentWake(length*f, f, x);
                vertex.turnCoupling = inner ? .045+.955*Math.exp(-4.8*f) : flow.carry;
                const drag = inner ? .51 : .52 + .14*Math.sin(x*1.43) + .20*f*f;
                wakeParams.push(flow.row*(rows.length-1), inner ? 0 : flow.gather, drag, f);
                offset.y -= segmentLength;
                const drift = .13*segmentLength*Math.sin(f*5.2+x*1.7);
                offset.x += drift*Math.cos(azimuth);
                offset.z -= drift*Math.sin(azimuth);
                bridge.registerVertex(medusaId, vertex, zenith, azimuth, inner, offset.clone(), 0, false);
                physics.addSpring(tentacle[y-1], vertex, springStrength, 1);
                if (tentacle[y-2]!==tentacle[y-1]) {
                    physics.addSpring(tentacle[y-2], vertex, inner ? springStrength : springStrength*.52, 1);
                }
                tentacle.push(vertex);
            }
            tentacles.push(tentacle);
        }
        this.tentacles = tentacles;
        const proxies=instancedArray(new Uint32Array(proxyIds),'uvec2');
        this.followSeams = computeRange(centralFilamentCount, () => {
            const ids=proxies.element(instanceIndex);
            physics.positionData.element(ids.y).assign(vec4(physics.positionData.element(ids.x).xyz,0));
        });
        // A turned scallop can tuck behind its neighbours. Use the lowest
        // nearby skirt patch as the exit for that strand before it can bend.
        const sectors = [];
        for (let i=0;i<filamentCount;i++) {
            const col = Math.floor(i*bellMarginWidth/filamentCount);
            for (const row of bellMarginRows)
                for (let dx=-2;dx<=2;dx++) sectors.push(row[(col+dx+bellMarginWidth)%bellMarginWidth].id);
        }
        const perSector = sectors.length/filamentCount;
        const samples = instancedArray(new Uint32Array(sectors),'uint');
        MedusaTentacles.exitDepth = instancedArray(filamentCount,'float');
        this.measureExits = computeRange(filamentCount, () => {
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const depth = float(-2).toVar();
            Loop(perSector,({i})=>{
                const id = samples.element(instanceIndex.mul(uint(perSector)).add(uint(i)));
                depth.assign(depth.max(physics.positionData.element(id).xyz.sub(center).dot(down)));
            });
            MedusaTentacles.exitDepth.element(instanceIndex).assign(depth.add(.028));
        });

        // Move the spring nodes as well as the rendered tube at contact, so
        // tension can pull the next span around the skirt on the next step.
        const freeIds = tentacles.flatMap(chain=>chain.slice(3).map(v=>v.id));
        const freeNodes = instancedArray(new Uint32Array(freeIds),'uint');
        const wakeSamples = instancedArray(new Float32Array(wakeParams), 'vec4');
        const wakeCenter = row => {
            const ids = seams.element(row);
            const point = id => physics.positionData.element(id).xyz;
            return point(ids.x).add(point(ids.y)).add(point(ids.z)).add(point(ids.w)).mul(.25);
        };
        // Sample the *previous* curve of the long strands before moving
        // any of them. A late tip should trail that curve, even when the
        // bell and short oral arms have already changed direction.
        const guides = tentacles.slice(filamentCount);
        const stations = Math.floor((Math.min(...guides.map(g=>g.length))-3)/2)+1;
        const pathIds = Array.from({length:stations},(_,j)=>guides.map(g=>g[2+2*j].id));
        const guideIds = instancedArray(new Uint32Array(pathIds.flat()),'uint');
        const path = instancedArray(stations,'vec3');
        this.sampleTrail = computeRange(stations, () => {
            const sum = vec3(0).toVar();
            Loop(guides.length,({i})=>{
                const node = guideIds.element(instanceIndex.mul(uint(guides.length)).add(uint(i)));
                sum.addAssign(physics.positionData.element(node).xyz);
            });
            path.element(instanceIndex).assign(sum.div(guides.length));
        });
        const patches = this.medusa.arms.contactStrips;
        const patchNodes = instancedArray(new Uint32Array(patches.flat()), 'uvec4');
        this.settleFilaments = computeRange(freeIds.length, () => {
            const id = freeNodes.element(instanceIndex);
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const pos = physics.positionData.element(id).xyz.toVar();
            const offset = pos.sub(center);
            const floor = MedusaOralArms.rimDepth.element(0).add(.055)
                .sub(MedusaOralArms.outsideDrop(offset,down));
            const push = floor.sub(offset.dot(down)).max(0);
            // Local water velocity varies across the spread of threads. The
            // travelling jet draws nearby strands with it as a bend passes.
            const t=this.medusa.arms.flowTime, depth=offset.dot(down);
            const radial=offset.sub(down.mul(depth));
            const ambient=vec3(
                sin(pos.y.mul(.91).add(pos.z.mul(.58)).sub(t.mul(.65))).mul(.72),
                cos(pos.z.mul(.78).sub(pos.x.mul(.57)).add(t.mul(.52))).mul(.32),
                sin(pos.x.mul(.95).sub(pos.y.mul(.53)).add(t.mul(.59))).mul(.78)
            );
            const jet=MedusaOralArms.waterAt(depth.sub(MedusaOralArms.rimDepth.element(0)))
                .mul(smoothstep(.35,2.4,radial.length()).oneMinus());
            const water=ambient.add(down.mul(jet.mul(.92))).sub(radial.mul(jet).mul(.42));
            // Pull across the local wake, never along it. The four ribbon
            // seams preserve the previous heading through a reversal.
            const sample = wakeSamples.element(instanceIndex);
            const row = uint(sample.x);
            const a = wakeCenter(row);
            const b = wakeCenter(row.add(1).min(uint(rows.length).sub(uint(1))));
            // Use a longer tangent than a single pleat so free strands
            // cannot snap sideways when two neighbouring folds meet.
            const axis = wakeCenter(row.add(3).min(uint(rows.length).sub(uint(1))))
                .sub(wakeCenter(row.max(uint(2)).sub(uint(2))));
            const toward = mix(a,b,sample.x.fract()).sub(pos);
            const across = toward.sub(axis.mul(toward.dot(axis).div(axis.dot(axis).max(.00001))));
            const distance = across.length().max(.001);
            const inflow = distance.sub(.38).max(0).mul(jet.mul(.6).add(2.65)).min(3.4);
            const draw = across.mul(inflow.div(distance)).mul(sample.y);
            const velocity=physics.forceData.element(id).xyz.toVar();
            const eddy = vec3(
                sin(pos.z.mul(1.7).sub(t.mul(.68)).add(pos.y.mul(.89))),
                cos(pos.x.mul(1.3).add(t.mul(.81)).sub(pos.z.mul(.89))),
                sin(pos.y.mul(1.4).sub(pos.x.mul(.91)).add(t.mul(.73)))
            ).mul(smoothstep(.32,1,sample.w)).mul(.36);
            // Only entrain a thread which has peeled away from the group.
            // Project onto the nearest span, extending the last tangent so
            // that the longest ends are never pulled short.
            const near = vec3(0).toVar();
            const best = float(1e6).toVar();
            Loop(stations-1,({i})=>{
                const start = path.element(i);
                const delta = path.element(i.add(1)).sub(start);
                const u = pos.sub(start).dot(delta).div(delta.dot(delta).max(.0001));
                const end = select(i.equal(stations-2),8.0,1.0);
                const gap = start.add(delta.mul(u.clamp(0,end))).sub(pos);
                const d2 = gap.dot(gap);
                If(d2.lessThan(best),()=>{ best.assign(d2); near.assign(gap); });
            });
            const spread = best.sqrt().max(.001);
            const clearance = smoothstep(.48,1,sample.w).mul(.32).add(.76);
            const catchUp = spread.sub(clearance).max(0).mul(3.6).min(3.1)
                .mul(smoothstep(.09,.40,sample.w));
            const flow = water.add(draw).add(eddy).add(near.mul(catchUp.div(spread)));
            velocity.addAssign(flow.div(360).sub(velocity).mul(this.medusa.arms.drag).mul(sample.z));
            // Sample the settled fronds, never another live filament. The
            // surrounding springs pass the local bend on to the loose end.
            // A broad phase skips spans already clear of all four arms.
            const gap = vec3(0).toVar();
            const carrier = vec3(0).toVar();
            const closest = float(.26 * .26).toVar();
            If(spread.lessThan(1.75).and(sample.w.greaterThan(.025)), () => {
                Loop(patches.length, ({i}) => {
                    const ids = patchNodes.element(i);
                    const p = id => physics.positionData.element(id).xyz;
                    const a = p(ids.x), b = p(ids.y), c = p(ids.z), d = p(ids.w);
                    const from = pos.sub(a);
                    If(from.dot(from).lessThan(.64), () => {
                        // Project onto the length of this moving strip,
                        // then interpolate the two edges across its width.
                        const along = c.sub(a).add(d.sub(b)).mul(.5);
                        const u = pos.sub(a.add(b).mul(.5)).dot(along)
                            .div(along.dot(along).max(.00001)).clamp(0,1);
                        const left = mix(a,c,u);
                        const width = mix(b,d,u).sub(left);
                        const v = pos.sub(left).dot(width).div(width.dot(width).max(.00001)).clamp(0,1);
                        const delta = pos.sub(left).sub(width.mul(v));
                        const d2 = delta.dot(delta);
                        If(d2.lessThan(closest), () => {
                            const speed = id => physics.forceData.element(id).xyz;
                            closest.assign(d2);
                            gap.assign(delta);
                            carrier.assign(mix(mix(speed(ids.x),speed(ids.z),u),
                                mix(speed(ids.y),speed(ids.w),u),v));
                        });
                    });
                });
            });
            const r = closest.sqrt().max(.0001);
            const normal = gap.div(r);
            const slip = velocity.sub(carrier);
            const vn = slip.dot(normal);
            // Resist approach, allow separation. Friction acts only while
            // close and fades with slip speed, so a taut strand peels off.
            const fade = smoothstep(.04,.18,sample.w).mul(smoothstep(.045,.25,r).oneMinus());
            const drag = this.medusa.arms.drag;
            const friction = fade.mul(drag).mul(3.8).div(slip.length().mul(125).add(1)).min(.46);
            const deflect = vn.min(0).mul(fade).mul(drag.mul(9).min(.94));
            const lift = float(.059).sub(r).max(0).mul(fade).mul(drag).mul(.072);
            velocity.subAssign(slip.sub(normal.mul(vn)).mul(friction)
                .add(normal.mul(deflect.sub(lift))).clamp(-.004,.004));
            // Apply the bell constraint last, even when brushing a fold.
            If(push.greaterThan(0),()=>{
                physics.positionData.element(id).assign(vec4(pos.add(down.mul(push)),1));
                velocity.subAssign(down.mul(velocity.dot(down).min(0)));
            });
            physics.forceData.element(id).assign(velocity);
        });

        const tentaclePositionArray = [];
        const tentacleVertexIdArray = [];
        const tentacleWidthArray = [];
        const tentacleAngleArray = [];
        const rimQuads = [], segments = [], strandIds = [], interpolations = [];
        const tentacleIndices = [];
        let tentacleVertexCount = 0;
        const addTentacleVertex = (ids, angle, width) => {
            const ptr=tentacleVertexCount++;
            tentaclePositionArray.push(0,0,0);
            tentacleVertexIdArray.push(...ids);
            tentacleWidthArray.push(width);
            tentacleAngleArray.push(angle);
            return ptr;
        };

        const tentacleRadialSegments = 6;
        const tentacleRadius = 0.015;
        for (let i = 0; i < tentacleNum; i++) {
            const tentacleVerticeRows = [];
            const rimQuad=attachmentQuads[i];
            const spans = tentacles[i].length-3, samples = spans*3;
            for (let j=0;j<=samples;j++) {
                const t=j*spans/samples, step=Math.min(spans-1,Math.floor(t));
                const ids=[-1,0,1,2].map(k=>tentacles[i][2+Math.min(spans,Math.max(0,step+k))].id);
                const row=[];
                const caliber=(i<filamentCount ? .76 : .94)*(.94+.10*Math.cos(i*1.93));
                const width=tentacleRadius*caliber*(1-.66*Math.pow(j/samples,1.1))*Math.min(1,.35+t);
                for (let x=0;x<tentacleRadialSegments;x++) {
                    const angle=x*Math.PI*2/tentacleRadialSegments;
                    row.push(addTentacleVertex(ids,angle,width));
                    strandIds.push(i); rimQuads.push(...rimQuad);
                    segments.push(step); interpolations.push(t-step);
                }
                row.push(row[0]);
                tentacleVerticeRows.push(row);
            }
            for (let y = 1; y < tentacleVerticeRows.length; y++) {
                for (let x = 0; x < tentacleRadialSegments; x++) {
                    const v0 = tentacleVerticeRows[y - 1][x];
                    const v1 = tentacleVerticeRows[y - 1][x + 1];
                    const v2 = tentacleVerticeRows[y][x];
                    const v3 = tentacleVerticeRows[y][x + 1];
                    tentacleIndices.push(v2, v1, v0);
                    tentacleIndices.push(v1, v2, v3);
                }
            }
        }

        const tentaclePositionBuffer =  new THREE.BufferAttribute(new Float32Array(tentaclePositionArray), 3, false);
        const tentacleVertexIdBuffer =  new THREE.BufferAttribute(new Uint32Array(tentacleVertexIdArray), 4, false);
        const tentacleWidthBuffer =  new THREE.BufferAttribute(new Float32Array(tentacleWidthArray), 1, false);
        const tentacleAngleBuffer =  new THREE.BufferAttribute(new Float32Array(tentacleAngleArray), 1, false);
        const tentacleGeometry = new THREE.BufferGeometry();
        tentacleGeometry.setAttribute('position', tentaclePositionBuffer);
        tentacleGeometry.setAttribute('vertexIds', tentacleVertexIdBuffer);
        tentacleGeometry.setAttribute('width', tentacleWidthBuffer);
        tentacleGeometry.setAttribute('angle', tentacleAngleBuffer);
        tentacleGeometry.setAttribute('rimQuad',new THREE.Uint32BufferAttribute(rimQuads,4));
        tentacleGeometry.setAttribute('strand',new THREE.Uint32BufferAttribute(strandIds,1));
        tentacleGeometry.setAttribute('interpolation',new THREE.Float32BufferAttribute(interpolations,1));
        tentacleGeometry.setAttribute('segment',new THREE.Float32BufferAttribute(segments,1));
        tentacleGeometry.setIndex(tentacleIndices);

        this.object = new THREE.Mesh(tentacleGeometry, MedusaTentacles.material);
        this.object.frustumCulled = false;

        this.object.renderOrder = 22;
        this.object.onBeforeRender = () => {
            Medusa.uniforms.charge.value = this.medusa.charge;
        }

    }
}