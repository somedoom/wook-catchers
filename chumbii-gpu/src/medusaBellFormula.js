import {marginLength} from '../../dist/chumbii-wake.js';
import {Vector2} from "three/webgpu";
import {cos, exp, float, mix, sin, vec3, time, smoothstep, triNoise3D, Fn, uniform} from "three/tsl";

// Body-local steering load shared by the two surfaces and their anchors.
export const bellBend = uniform(new Vector2());

export const getBellPosition = Fn(([ phase, zenith, azimuth, bottomFactor = 0 ]) => {
    const sinAzimuth = sin(azimuth).toVar();
    const cosAzimuth = cos(azimuth).toVar();
    // The thick upper bell changes breadth only slightly. Keep the shoulder
    // rounded while the much thinner free margin bends under it.
    const edge = smoothstep(.28,1.0,zenith);
    const bank = sinAzimuth * bellBend.x + cosAzimuth * bellBend.y;
    const ripple = .08 * sin(azimuth*2.0+phase) + .045 * sin(azimuth*3.0-phase);
    const local = phase + edge * (.23 * bank - ripple);
    const opening = cos(local - .23);
    const lobe = cos(azimuth * 16.0 + .22 * sin(azimuth*3.0 + phase));
    const riffles = 1.0 + edge * edge * lobe * (.021 - .006 * opening);
    const xr = (1.38 + .125 * opening - .04 * edge * bank) * riffles;
    const yr = .82 - .092 * cos(phase+.42);
    const polarAngle = zenith * (1.43 - .14 * cos(local-.47) + .06 * sin(local-.47)
        + edge * .024 * sin(3.0*azimuth+phase));
    const result = vec3(0).toVar();
    result.x.assign(sin(polarAngle) * xr);
    result.y.assign(cos(polarAngle) * yr + edge * bank * .055);
    result.z.assign(cosAzimuth * result.x);
    result.x.assign(sinAzimuth * result.x);

    const bumpNoise = triNoise3D(vec3(sinAzimuth * zenith * 0.02, cosAzimuth * zenith * 0.02, 42.69), 0.2, time) * 6.0;
    result.addAssign(bumpNoise * 0.012);

    const mixFactor = smoothstep(0, 0.95, 1.0 - zenith) * 0.1 * bottomFactor;
    result.y.assign(mix(result.y, 0.0, mixFactor));

    return result;
});

// Each muscle follows an arc of fixed length. The angle at the base
// follows the shoulder. Curvature travels down the lip later in the
// stroke, so the mouth stays tucked as the dome starts to broaden.
export const marginOffset = Fn(([phase, azimuth, distance]) => {
    const bank = sin(azimuth) * bellBend.x + cos(azimuth) * bellBend.y;
    const local = phase + .23 * bank - .08 * sin(azimuth*2.0+phase)
        - .045 * sin(azimuth*3.0-phase);
    const fraction = distance / marginLength;
    const start = .20 + .22 * cos(local-.47) - .08 * sin(local-.47);
    // A small difference in load around the rim lets one side unroll
    // before its neighbour. Keep both phase and slope periodic.
    const lag = .13 * sin(azimuth + phase) + .055 * sin(5.0 * azimuth - phase);
    const roll = 2.0 / (1.0 + exp(-3.8 * cos(local - 1.04 - (.26 + lag) * fraction))) - 1.0;
    const sweep = fraction * (1.52 * roll - .22 - start);
    // Midpoint and half-chord of a circular arc. A polynomial sinc
    // stays continuous where the lip passes through vertical.
    const mid = start + .5 * sweep;
    const chord = distance * (1.0 - sweep*sweep/24.0 + sweep*sweep*sweep*sweep/1920.0);
    // Adjacent lappets curl to slightly different depths. Carry the
    // shoulder folds down to the moving hem as it gathers.
    const fold = cos(azimuth * 16.0 + .22 * sin(azimuth*3.0 + phase));
    const radial = chord * sin(mid) + fraction * .012 * fold;
    return vec3(radial * sin(azimuth), -chord * cos(mid) - fraction * .020 * fold, radial * cos(azimuth));
});
