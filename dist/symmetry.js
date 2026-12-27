// Four folds give the clearest view. Above twelve, keep the full twist.
export const foldDetail=count=>Math.min(1,Math.max(0,(count-4)/8));

export const flatMirror=mode=>mode===0||mode===7||mode===13;

// Keep the WT02 carry and spring pair in sync with touch playback.
export const mirrorForces={kaleidoscope:[108,15],crystal:[88,23],tiles:[151,18]};

// Map each grid cell into the same source space, reversing alternate cells.
// Live pigment, material response and touchback share the same reflection.
export function mirrorAxis(position, side){
 const cell=position/side;
 return 1-Math.abs(cell%2-1);
}
