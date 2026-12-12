import {Vector2} from "three/webgpu";
import {cos, float, mix, sin, vec3, time, smoothstep, triNoise3D, Fn, uniform} from "three/tsl";

// Body-local steering load shared by the two surfaces and their anchors.
export const bellBend = uniform(new Vector2());

export const getBellPosition = Fn(([ phase, zenith, azimuth, bottomFactor = 0 ]) => {
    const sinAzimuth = sin(azimuth).toVar();
    const cosAzimuth = cos(azimuth).toVar();
    const zenithNoise = triNoise3D(vec3(sinAzimuth * 0.02, cosAzimuth * 0.02, 12.69), 0.2, time) * 6.0;
    const modifiedZenith = (zenith * (zenithNoise * 0.03 + 0.9)).toVar();

    // The shoulder rounds first. The thin edge follows the muscle and
    // flares briefly on refill. Both walls and the spring anchors use this wave.
    const edge = smoothstep(.30,1.0,zenith);
    const bank = sinAzimuth * bellBend.x + cosAzimuth * bellBend.y;
    const delay = modifiedZenith * modifiedZenith * .95;
    const ripple = .08 * sin(azimuth*2.0+phase) + .045 * sin(azimuth*3.0-phase);
    const wave = phase - delay + edge * (.23 * bank - ripple);
    const opening = cos(wave);
    const rim = sin(wave) * edge;
    const riffles = 1.0 + edge * cos(azimuth * 16.0) * (.019 - .006 * opening);
    const xr = (1.3 + opening * (.19 + .11 * edge) - .036 * rim - .045 * edge * bank) * riffles;
    const yr = 1.0 - .075 * cos(phase-.20) + .024 * sin(phase);
    const polarAngle = (.515 - .106 * opening - .035 * rim) * modifiedZenith * Math.PI;
    const result = vec3(0).toVar();
    result.x.assign(sin(polarAngle) * xr);
    result.y.assign(cos(polarAngle) * yr + edge * bank * .055);
    result.z.assign(cosAzimuth * result.x);
    result.x.assign(sinAzimuth * result.x);

    const bumpNoise = triNoise3D(vec3(sinAzimuth * modifiedZenith * 0.02, cosAzimuth * modifiedZenith * 0.02, 42.69), 0.2, time) * 6.0;
    result.addAssign(bumpNoise * 0.02);

    const mixFactor = smoothstep(0, 0.95, 1.0 - zenith) * 0.1 * bottomFactor;
    result.y.assign(mix(result.y, 0.0, mixFactor));

    return result;
});