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

// A finger circle loads the turn, then a stronger stroke releases it.
// Integrated torque divided by drag gives one full revolution including
// the coast. Opposite directions share the same timing and light path.
export const rollDecay = 1.55;
export function spinStroke(seconds,sign) {
  const f=Math.max(0,Math.min(1,seconds/4.4));
  const pulse=(start,width)=>Math.sin(Math.PI*Math.max(0,Math.min(1,(seconds-start)/width)))**2;
  const load=pulse(0,.72), drive=pulse(.32,1.85), glide=pulse(1.30,3.10);
  const torque=sign*4*Math.PI/rollDecay*(1.045*drive/1.85-.045*load/.72);
  return {
    torque, progress:f, light:Math.sin(Math.PI*f)**2,
    bank:sign*(.57*drive-.39*glide-.13*load),
    pitch:.19*load-.44*drive+.34*glide,
    lift:.19*pulse(.48,3.45),
    sway:sign*(drive-glide*.64)
  };
}

// Mean meridian of the bell in body units. The shoulder ends at z=1.
// The margin continues along a bending arc, with its length measured
// along the tissue. Mirror the GPU muscle targets for Canvas and the jet.
export const marginLength = .336;
export function bellMeridian(phase,z,bank=0,ripple=0,lag=0) {
  const u=Math.min(z,1), t=Math.max(0,(u-.28)/.72);
  const edge=t*t*(3-2*t), local=phase+edge*(.23*bank-ripple);
  const c=Math.cos(local-.47), s=Math.sin(local-.47);
  const polar=u*(1.43-.14*c+.06*s);
  let radius=Math.sin(polar)*(1.38+.125*Math.cos(local-.23)-.04*edge*bank);
  let height=Math.cos(polar)*(.82-.092*Math.cos(phase+.42))+.055*edge*bank;
  if (z>1) {
    const f=(z-1)/marginLength;
    const start=.20+.22*c-.08*s;
    const roll=Math.tanh(1.9*Math.cos(local-1.04-(.26+lag)*f));
    const sweep=f*(1.52*roll-.22-start);
    const mid=start+.5*sweep;
    const chord=(z-1)*(1-sweep*sweep/24+sweep**4/1920);
    radius+=chord*Math.sin(mid);
    height-=chord*Math.cos(mid);
  }
  return {radius,height};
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

// One long thread on the inside seam of each mouth-arm, one shorter
// thread on its outer fold. Even the longest rim thread ends before them.
export const filamentCount=36;
export const centralFilamentCount=8;
export function filamentLength(i) {
  if (i>=filamentCount) return [9.7,7.05,8.25,6.45,9.05,7.35,8.6,6.75][i-filamentCount];
  return [5.25,3.5,4.42][i%3]+.48*Math.sin(i*2.39+.4)+.24*Math.sin(i*.91);
}

export const oralArmLengths = [5.7,4.75,6.45,5.25];
