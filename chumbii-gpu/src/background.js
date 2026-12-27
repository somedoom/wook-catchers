import {
    Fn,
    vec3,
    screenUV,
    positionWorld,
    cameraPosition,
    float,
    normalWorld,
    time,
    sin,
    dot,
    positionView,
    min,
    smoothstep,
    vec2,
    mod,
    mat3,
    If,
    uniform,
    mix
} from "three/tsl";
import {Vector4} from "three/webgpu";
import {Lights} from "./lights";

const hash23 = /*@__PURE__*/ Fn( ( [ uv ] ) => {
    const a = 12.9898, b = 78.233, c = vec3(43758.5453, 43758.1947, 43758.42037);
    const dt = dot(uv.xy, vec2(a, b));
    const sinsn = sin(mod( dt, Math.PI )).toVar();
    return c.mul(sinsn).fract();
} );

export class Background {
    static lightDir = uniform(Lights.lightDir);

    // Pointer and swimmer are in lens UV. The soft wave continues after
    // lift. Sample a projected moving surface once per pixel, instead of
    // five volumetric noise fields behind every transparent wall.
    static wave = uniform(new Vector4(-2,-2,5,0));
    static swimmer = uniform(new Vector4(.5,.43,0,0));
    static fogFunction = Fn(() => {
        const p = screenUV.toVar();
        const light = Background.swimmer;
        const wave = Background.wave;
        const distance = p.sub(wave.xy).length().toVar();
        const crest = distance.sub(wave.z.mul(.24)).toVar();
        const fall = smoothstep(0,1.65,wave.z).oneMinus();
        const ripple = smoothstep(0,.045,crest.abs()).oneMinus().mul(fall);
        const ring = smoothstep(0,.006,crest.abs()).oneMinus().mul(fall);
        const hand = smoothstep(0,.16,distance).oneMinus().mul(wave.w);
        const t = light.w;
        const h = p.y.oneMinus().toVar();
        const r = p.sub(vec2(.5,.48)).length();
        // Perspective fans out the sunlit cracks, which travel in two
        // currents. The water moves slowly even while the finger is still.
        const u = p.x.sub(.28).div(p.y.add(.70)).add(cameraPosition.x.mul(.009))
            .add(ripple.mul(.018)).toVar();
        const a = u.mul(24).add(t.mul(.48)).toVar();
        const b = u.mul(43).sub(t.mul(.36)).toVar();
        const warp = sin(b.add(sin(a).mul(.76)));
        const peaks = sin(a.add(warp.mul(1.44))).mul(.5).add(.5).toVar();
        const flutes = sin(b.mul(1.93).add(warp).add(sin(a.mul(.54))))
            .mul(.5).add(.5).toVar();
        const shaft = peaks.pow(3).mul(.62).add(flutes.pow(6).mul(.23))
            .add(sin(a.mul(.45)).mul(.18).add(.22));
        const water = vec3(.0038,.008,.048).add(vec3(.001,.101,.19).mul(h.pow(1.7)))
            .add(vec3(.013,.165,.21).mul(shaft).mul(h.pow(1.48)))
            .mul(smoothstep(.04,.63,r).mul(-.52).add(1));
        const pool = smoothstep(0,.34,p.sub(light.xy).length()).oneMinus();
        const aureole = vec3(.078,.026,.107).mul(pool.pow(2).mul(light.z.mul(.62).add(.35)));
        const refraction = ring.mul(.29).add(ripple.mul(.10)).add(hand.mul(.16));
        const dither = hash23(screenUV).sub(.5).mul(.00175);
        return water.add(aureole).add(vec3(.26,.87,1).mul(refraction)).add(dither);
    })();

    static getFog = Fn(() => {
        const projectedZ = positionView.z.mul(-1);
        const fog = smoothstep(Background.fogNear, Background.fogFar, projectedZ).oneMinus();
        return fog;
    })().toVar("fog");

    static envFunction = Fn(() => {
        const up = normalWorld.y.max(0.0);
        const lightIntensity = float(0.0).toVar();
        If(up.greaterThan(0.0), () => {
            const matrix = mat3(-2/3,-1/3,2/3, 3/3,-2/3,1/3, 1/3,2/3,2/3);
            const water = vec3(positionWorld.xz.mul(1.5), time.mul(0.5)).toVar();
            //water.x.sub(positionWorld.y);
            //water.addAssign(sin(time.mul(0.2)));
            water.assign(matrix.mul(water));
            const a = vec3(0.5).sub(water.fract()).length().toVar();
            water.assign(matrix.mul(water));
            a.assign(min(a,vec3(0.5).sub(water.fract()).length()));
            //water.assign(matrix.mul(water));
            //a.assign(min(a,vec3(0.5).sub(water.fract()).length()));

            lightIntensity.assign(up.mul(a.add(0.4).pow(8.0).mul(4.0).max(0.0)));
        });

        return vec3(1).mul(lightIntensity);
    })().toVar("waterEnvironment");

    static fogNear = 12;
    static fogFar = 30;

    constructor(renderer) {

    }

    update(elapsed) {

    }
}

