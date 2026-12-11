import * as THREE from "three/webgpu";
import {
    Fn,
    attribute,
    varying,
    vec3,
    transformNormalToView,
    If, mix, smoothstep, Loop, instancedArray, instanceIndex, uint, cos, sin, float, mrt, vec4
} from "three/tsl";

import {filamentCount,centralFilamentCount,filamentLength} from '../../dist/chumbii-wake.js';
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
            // The last skirt quad has a rolled hem .025 thick in its
            // own tangent direction. Sew the filament to its outer edge.
            const seam = lower.sub(upper);
            const hemTangent = seam.div(seam.length().max(.00001));
            const root = upper.add(lower).mul(.5).add(hemTangent.mul(.028));
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const rawDepth = root.sub(center).dot(down);
            const strand = attribute('strand');
            const inner = strand.greaterThanEqual(uint(filamentCount));
            const rimDepth = MedusaOralArms.rimDepth.element(0);
            const exit = MedusaTentacles.exitDepth.element(strand.min(uint(filamentCount).sub(uint(1))));
            const depth = mix(exit,rimDepth.add(.055),float(inner)).max(rawDepth);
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
            const chord=c.sub(b);
            const m0=c.sub(a).mul(.5), m1=d.sub(b).mul(.5);
            const qa=chord.mul(3).sub(m0.mul(2)).sub(m1);
            const qb=m0.add(m1).sub(chord.mul(2));
            const centerline=b.add(m0.add(qa.add(qb.mul(u)).mul(u)).mul(u));
            const tangent=m0.add(qa.mul(2).add(qb.mul(u).mul(3)).mul(u)).normalize();
            const across=tangent.cross(vec3(.17,.96,.21)).normalize();
            const normal=across.mul(sin(angle)).add(tangent.cross(across).mul(cos(angle)));
            const position=centerline.add(normal.mul(width)).toVar();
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
            return Medusa.uniforms.charge.mul(0.5);
        })();
        MedusaTentacles.material.opacityNode = Fn(() => {
            const fog = Background.getFog;
            const strand = float(attribute('strand'));
            const density = sin(strand.mul(2.17)).mul(.10).add(.44);
            return density.mul(fog);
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
                vertex.turnCoupling = .045+.955*Math.exp(-4.8*f);
                offset.y -= segmentLength;
                const drift = .13*segmentLength*Math.sin(f*5.2+x*1.7);
                offset.x += drift*Math.cos(azimuth);
                offset.z -= drift*Math.sin(azimuth);
                bridge.registerVertex(medusaId, vertex, zenith, azimuth, inner, offset.clone(), 0, false);
                physics.addSpring(tentacle[y-1], vertex, springStrength, 1);
                if (tentacle[y-2]!==tentacle[y-1]) {
                    physics.addSpring(tentacle[y-2], vertex, springStrength, 1);
                }
                tentacle.push(vertex);
            }
            tentacles.push(tentacle);
        }
        this.tentacles = tentacles;
        const proxies=instancedArray(new Uint32Array(proxyIds),'uvec2');
        this.followSeams=Fn(()=>{
            const ids=proxies.element(instanceIndex);
            physics.positionData.element(ids.y).assign(vec4(physics.positionData.element(ids.x).xyz,0));
        })().compute(centralFilamentCount);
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
        this.measureExits = Fn(()=>{
            const center = Medusa.uniforms.matrix.mul(vec4(0,0,0,1)).xyz;
            const down = Medusa.uniforms.matrix.mul(vec4(0,-1,0,0)).xyz;
            const depth = float(-2).toVar();
            Loop(perSector,({i})=>{
                const id = samples.element(instanceIndex.mul(uint(perSector)).add(uint(i)));
                depth.assign(depth.max(physics.positionData.element(id).xyz.sub(center).dot(down)));
            });
            MedusaTentacles.exitDepth.element(instanceIndex).assign(depth.add(.028));
        })().compute(filamentCount);

        // Move the spring nodes as well as the rendered tube at contact, so
        // tension can pull the next span around the skirt on the next step.
        const freeIds = tentacles.flatMap(chain=>chain.slice(3).map(v=>v.id));
        const freeNodes = instancedArray(new Uint32Array(freeIds),'uint');
        this.settleFilaments = Fn(()=>{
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
            const velocity=physics.forceData.element(id).xyz.toVar();
            velocity.addAssign(water.div(360).sub(velocity).mul(this.medusa.arms.drag).mul(.51));
            If(push.greaterThan(0),()=>{
                physics.positionData.element(id).assign(vec4(pos.add(down.mul(push)),1));
                velocity.subAssign(down.mul(velocity.dot(down).min(0)));
            });
            physics.forceData.element(id).assign(velocity);
        })().compute(freeIds.length);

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
                const caliber=(i<filamentCount ? 1 : .82)*(.91+.14*Math.cos(i*1.93));
                const width=tentacleRadius*caliber*(1-.80*Math.pow(j/samples,1.1))*Math.min(1,.35+t);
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