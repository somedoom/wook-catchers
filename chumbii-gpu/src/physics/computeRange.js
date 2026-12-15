import {Fn, If, instanceIndex, uint} from 'three/tsl';

// WebGPU dispatches whole workgroups. In this Three version the final
// group has no automatic bounds check. Indices past the end of a ribbon
// can still address valid nodes of the first tentacle in the shared pool.
export function computeRange(count, body) {
    return Fn(() => {
        If(instanceIndex.lessThan(uint(count)), body);
    })().compute(count);
}
