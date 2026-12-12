// Axial water speed beneath the bell, in bell radii per second. Loss of
// cross-sectional area feeds the jet. Upwind transport carries each pulse
// downstream, where surrounding water slows and widens it.
export const wakeCells = 16;
export const wakeSpacing = .25;
export function createBellWake() {
  const speed = new Float32Array(wakeCells);
  let previousArea;
  function advance(radius,dt) {
    const area=radius*radius;
    const discharge=previousArea===undefined || dt<=0 ? 0 : Math.max(0,(previousArea-area)/dt);
    previousArea=area;
    if (dt<=0) return;
    const source=Math.min(2.2,discharge*2.5);
    for(let i=speed.length-1;i>0;i--) {
      const upstream=speed[i-1];
      const transport=Math.min(1,(1.5+upstream)*dt/wakeSpacing);
      speed[i]=(speed[i]+transport*(upstream-speed[i]))*Math.exp(-dt*.53);
    }
    speed[0]+=(source-speed[0])*(1-Math.exp(-dt*14));
  }
  function at(depth) {
    const cell=Math.max(0,Math.min(wakeCells-1,depth/wakeSpacing));
    const i=Math.floor(cell);
    return speed[i]+(speed[Math.min(i+1,wakeCells-1)]-speed[i])*(cell-i);
  }
  return {speed,advance,at};
}

// Each sheet has a different length, drag and handedness. Extension follows
// local water pressure. Bending lags extension, especially in the long hems.
export function createFrond(index) {
  const length=[1.02,.86,1.12,.95][index], hand=index%2 ? -1 : 1;
  let time=index*2.17, stretch=1, velocity=0, bend=0, angularVelocity=0;
  let fold=0, tipFold=0;
  const release=[2.2,1.4,3.3,1.8][index];
  return {
    get fold() {return fold;},
    get tipFold() {return tipFold;},
    get stretch() {return stretch;},
    get bend() {return bend;},
    advance(wake,dt) {
      time+=dt;
      const pressure=Math.min(1,wake.at(.15+.28*index)*.85);
      const drift=Math.sin(time*(.77+.12*index))+.36*Math.sin(time*1.83+index);
      // A broad wet fold takes longer to open than to take up slack.
      // The loose lip responds to water that has travelled farther downstream.
      fold+=(pressure-fold)*(1-Math.exp(-dt*(pressure>fold ? 9 : release)));
      const downstream=Math.min(1,wake.at(1.1+.26*index)*1.2);
      tipFold+=(downstream-tipFold)*(1-Math.exp(-dt*(downstream>tipFold ? 5.5 : release*.68)));
      const rest=1+.065*drift-.22*fold-.075*tipFold;
      velocity+=((rest-stretch)*22/length-velocity*6)*dt;
      stretch+=velocity*dt;
      const target=hand*(.28+.60*drift+.85*tipFold)-velocity*.6;
      angularVelocity+=((target-bend)*7/length-angularVelocity*(2.9+.35*index))*dt;
      bend+=angularVelocity*dt;
    }
  };
}

// The muscle shortens quickly, then the bell coasts as it fills. The
// continuous phase also drives the displaced water and the glow.
export function strokePhase(swim) {
  const angle = swim * Math.PI * 2;
  return .8 + angle + .58 * (1 - Math.cos(angle)) + .20 * Math.sin(angle);
}

// The wake curves with the mouth-arms. Sample farther down their seams as
// distance from the rim increases, then release the fishing ends to the water.
export function filamentWake(distance, fraction, strand) {
  const start = .32 + .10 * Math.sin(strand * 1.87);
  const release = Math.max(0, Math.min(1, (fraction - start) / (.98 - start)));
  const loose = release * release * (3 - 2 * release);
  return {
    row: Math.min(.99, (distance + .95) / 5.65),
    gather: (1 - loose) * (1 - Math.exp(-distance * 2)) * (.92 + .18 * Math.cos(strand * 2.39)),
    carry: Math.exp(-distance * (1.36 + .24 * Math.sin(strand * 1.81)))
  };
}

// Interleave long fishing tentacles with shorter threads around the rim.
// Length is expressed in the same body-space units as the GPU bell.
export const filamentCount=36;
export const centralFilamentCount=8;
export function filamentLength(i) {
  if (i>=filamentCount) return 5.85+1.35*Math.sin((i-filamentCount)*2.18+.45);
  return [8.1,4.1,6.7][i%3]+.8*Math.sin(i*2.39+.4)+.38*Math.sin(i*.91);
}

export const oralArmLengths = [5.7,4.75,6.45,5.25];
