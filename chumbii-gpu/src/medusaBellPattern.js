import {
    Fn, varying, vec3, smoothstep, uv, float, mix, triNoise3D,
    sin, cos, atan, pow, fwidth
} from "three/tsl";
import {Medusa} from "./medusa";

export class MedusaBellPattern {
    static createColorNode() {
        MedusaBellPattern.density = float(0).toVar("medusaDensity")
        MedusaBellPattern.emissiveness = vec3(0).toVar("medusaEmissiveness")

        const vEmissive = varying(float(0), "v_MedusaEmissive");

        MedusaBellPattern.colorNode = Fn(() => {
            const {crown, rim, fold, pearl, phase} = Medusa.uniforms;
            const radius = uv().length();
            const angle = atan(uv().x, uv().y.add(.00001));
            // The tissue carries its own fine structure through the turn.
            // Fix noise to the material so detail never slides over the bell.
            const cloud = triNoise3D(vec3(uv()*1.6,1.34),0,0);
            const grain = triNoise3D(vec3(uv()*8.3,3.1),0,0);
            const ribs = angle * 16.0 + .22 * sin(3.0*angle + phase);
            const margin = smoothstep(.53,1.23,radius);
            const groove = pow(.5 - .5 * cos(ribs), 3.0) * margin;

            // Narrow radial canals fork just above the margin. Filter their
            // width in screen space as the far side turns away from the eye.
            const winding = angle*8.0 + .16*sin(9.0*radius + angle*3.0) + .35*cloud;
            const fork = smoothstep(.46,.94,radius)*(.94 + .16*sin(5.0*angle));
            const lineDist = (sin(winding*.5).abs() - fork*.5).abs()*radius;
            const aa = fwidth(lineDist).max(.002);
            const canal = smoothstep(.002, .010+aa, lineDist).oneMinus()
                * (.009 / (.009 + aa)) * smoothstep(.09,.32,radius)
                * (1.0 - smoothstep(.91,1.29,radius));
            const ray = pow(.5 + .5 * cos(ribs + .64*sin(4.0*radius + 5.0*angle) + grain), 19.0)
                * smoothstep(.18,.58,radius) * (1.0 - smoothstep(.93,1.29,radius));
            const density = .62*groove + .48*canal + .79*ray;
            MedusaBellPattern.density.assign(density);
            const pigment = mix(crown,rim,.16 + .72 * margin);
            const color = mix(pigment,fold,density)
                .mul(1.15 - .35*groove - .32*ray - .52*cloud - .51*grain);
            const pulse = pow(.5 + .5 * sin(phase - radius*1.6), 5);
            // A diffuse gastric glow sinks into shadow at grazing angles.
            // Light moves outward in little concentrations along the canals.
            // Contraction concentrates a warm core, while scalloped seams
            // stay dark enough to read through both moving walls.
            const core = vEmissive * (1.0 - .76*margin);
            const contraction = .5 - .5 * cos(phase-.8);
            const film = smoothstep(.22,.58,radius)*(1.0-smoothstep(.78,1.21,radius));
            const lace = pow(.5 + .5*sin(48.0*angle + 2.4*sin(13.0*radius + 5.0*angle) + cloud*4.0), 9.0);
            const silk = film*lace*(1.0 - smoothstep(.35,1.55,fwidth(angle)*48.0));
            const hem = smoothstep(1.045,1.26,radius)*(.21 + .79*pow(.5+.5*cos(ribs), 3.0));
            const fleck = pow(.5 + .5*cos(radius*82.0 + 28.0*grain - phase*3.0), 6);
            const opal = mix(crown,pearl,.41);
            const glimmer = canal * (.26 + .62*pulse + .51*fleck);
            MedusaBellPattern.emissiveness.assign(
                rim * core * (1.55 + .77*pulse + .48*contraction) + color * pulse * .21 + opal * glimmer * .86
                + fold * ray * (.25 + 1.55*pulse) + color * .14
                + rim * margin * (.068 + .32 * fleck * groove)
                + opal * silk * (.09 + .25*pulse)
                + mix(rim,pearl,.22) * hem * (.30 + .72*pulse));

            // One sweep of neighboring canals lights up as Chumbii rolls.
            // The bright front winds out to the margin. A softer arc on
            // the far side keeps the sweep visible as the bell pitches.
            const progress = Medusa.uniforms.spinProgress;
            const sweep = angle.sub(Medusa.uniforms.spinPhase.mul(.72)).add(radius.mul(2.15));
            const lane = sweep.cos().mul(.5).add(.5);
            const arc = lane.pow(4).add(lane.oneMinus().pow(7).mul(.46));
            const canals = canal.mul(1.6).add(.17);
            const crest = smoothstep(0,.50,radius.sub(progress.mul(2.6)).abs()).oneMinus();
            const lip = smoothstep(.86,1.21,radius).mul(.53);
            const light = arc.mul(canals.add(lip).add(crest.mul(.65)))
                .mul(smoothstep(.10,.34,radius)).mul(Medusa.uniforms.spinLight);
            const glowColor = mix(Medusa.uniforms.rim, Medusa.uniforms.pearl, .37);
            MedusaBellPattern.emissiveness.addAssign(glowColor.mul(light).mul(1.9));
            const burstBand = smoothstep(0,.55,radius.sub(Medusa.uniforms.burstTravel.mul(1.32)).abs()).oneMinus();
            MedusaBellPattern.emissiveness.addAssign(Medusa.uniforms.burstColor.mul(Medusa.uniforms.burstPower)
                .mul(burstBand).mul(canals.add(.52)).mul(2.6));
            return color;
        })();

        MedusaBellPattern.emissiveNode = MedusaBellPattern.emissiveness;
    }
}