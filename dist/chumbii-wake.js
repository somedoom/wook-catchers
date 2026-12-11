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
  return {
    get stretch() {return stretch;},
    get bend() {return bend;},
    advance(wake,dt) {
      time+=dt;
      const pressure=Math.min(1,wake.at(.15+.28*index)*.85);
      const drift=Math.sin(time*(.77+.12*index))+.36*Math.sin(time*1.83+index);
      const rest=1+.075*drift-.27*pressure;
      velocity+=((rest-stretch)*22/length-velocity*6)*dt;
      stretch+=velocity*dt;
      const target=hand*(.28+.60*drift+.7*pressure)-velocity*.6;
      angularVelocity+=((target-bend)*7/length-angularVelocity*(2.9+.35*index))*dt;
      bend+=angularVelocity*dt;
    }
  };
}
