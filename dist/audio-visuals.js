const TAU = 2 * Math.PI;
const SIZE = 240;
const HALF = SIZE / 2;
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;

export const audioModes = {
  ripple: {name: 'Bass Ripple', hint: 'Tap the liquid to send a second wave through it.'},
  kaleidoscope: {turn:true, name: 'Beat Kaleidoscope', hint: 'Drag around the glass to turn its facets.'},
  equalizer: {name: 'Radial Equalizer', turn:true, hint:'Turn the bars around the dial · bass starts at the bottom'},
  vortex: {name: 'Feedback Vortex', hint: 'Tap the spiral to release a trail of embers.'},
  scope: {name: 'Orbital Oscilloscope', turn:true, hint:'Drag around the rim to twist the waveform'},
  history: {name: 'Music History Rings', turn:true, hint:'Spin the last eight seconds · bass runs along the inner rings'},
};

function surface(width = SIZE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = width;
  return canvas.getContext('2d');
}
function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}
function stroke(ctx, path, width, colour) {
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.stroke(path);
}
function radial(ctx, x, y, radius, stops) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, colour] of stops) fill.addColorStop(at, colour);
  return fill;
}
function rgb(hex) {
  return [16, 8, 0].map(shift => (parseInt(hex.slice(1), 16) >> shift) & 255);
}
function interpolate(a, b, t) {
  return a.map((v, i) => Math.round(mix(v, b[i], t)));
}
function arcCell(inner, outer, start, end) {
  const p = new Path2D();
  p.arc(0, 0, outer, start, end);
  p.arc(0, 0, inner, end, start, true);
  p.closePath();
  return p;
}

// Sample a studio reflection with the normal of a moving height field. Each impact
// contributes its own expanding packet, so touching beside the source causes interference.
function liquidSurface() {
  const resolution = 200, n = resolution ** 2, lookupSize = 192;
  const buffer = surface(resolution), image = buffer.createImageData(resolution, resolution);
  const pixels = new Uint32Array(image.data.buffer);
  const reflection = new Uint32Array(lookupSize ** 2);
  const stops = [
    [-2.2,'#070d2a','#180929'],[-.84,'#111944','#291045'],[-.59,'#164779','#49337e'],
    [-.44,'#55cbe2','#b999e6'],[-.34,'#e7ffff','#ffe2e0'],[-.22,'#529fc5','#957aae'],
    [-.12,'#122d5b','#50245f'],[.035,'#0c1435','#211033'],[.12,'#263d68','#652f72'],
    [.25,'#78aaca','#e698b6'],[.34,'#f4f4dd','#ffe4af'],[.43,'#7298ba','#f588a5'],
    [.61,'#243d6e','#793d82'],[.89,'#132345','#35163e'],[2.2,'#092445','#180d33'],
  ].map(([v,a,b]) => [v,rgb(a),rgb(b)]);
  for (let y = 0; y < lookupSize; y++) {
    for (let x = 0; x < lookupSize; x++) {
      const u = (x / (lookupSize - 1) - .5) * 3.3;
      const v = (y / (lookupSize - 1) - .5) * 3.3;
      const level = clamp(v + .28 * u + .19 * Math.sin(u * 2.6 + v * .8), -2.19, 2.19);
      let i = 1;
      while (level > stops[i][0]) i++;
      const t = (level - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      const warm = clamp(.48 + .78 * u - .32 * v);
      const c = interpolate(interpolate(stops[i-1][1], stops[i][1], t), interpolate(stops[i-1][2], stops[i][2], t), warm);
      reflection[y * lookupSize + x] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    }
  }
  const baseX = new Float32Array(n), baseY = new Float32Array(n);
  const ct = Math.cos(-.26), st = Math.sin(-.26);
  function geometry(cx, cy) {
    const radius = new Uint16Array(n), dx = new Float32Array(n), dy = new Float32Array(n);
    for (let j = 0; j < resolution; j++) {
      for (let i = 0; i < resolution; i++) {
        const k = j * resolution + i, x = (i + .5) * SIZE / resolution, y = (j + .5) * SIZE / resolution;
        const ax = (x - cx) * ct + (y - cy) * st, ay = (-(x - cx) * st + (y - cy) * ct) / .65;
        const r = Math.hypot(ax, ay);
        radius[k] = Math.min(447, Math.round(r));
        dx[k] = (ax * ct - ay * st) / Math.max(1, r);
        dy[k] = (ax * st + ay * ct) / Math.max(1, r);
      }
    }
    return {radius, dx, dy};
  }
  for (let j = 0; j < resolution; j++) {
    for (let i = 0; i < resolution; i++) {
      const k = j * resolution + i, u = i / resolution - .5, v = j / resolution - .5;
      baseX[k] = .88*u + .18 * Math.sin(v * 5 + u * 7);
      baseY[k] = .43*v + .13 * Math.cos(u * 6 - v * 4);
    }
  }
  const center = geometry(108, 101), slopes = new Float32Array(448);
  const touchSlopes = new Float32Array(448);
  const packets = [];
  let secondary;
  function reset() {packets.length = 0; secondary = null;}
  function touch(point) {secondary = {...geometry(point.x, point.y), age: 0};}
  function draw(ctx, levels, state) {
    const {time, dt, playing, pulse, motion} = state;
    if (levels.hit && playing) packets.push({age: 0, power: .62 + .36 * levels.bass});
    for (const p of packets) p.age += dt * motion;
    while (packets.length && packets[0].age > 1.85) packets.shift();
    if (secondary) {
      secondary.age += state.touchDt * motion;
      if (secondary.age > 1.65) secondary = null;
    }
    for (let r = 0; r < slopes.length; r++) {
      const bend = .0010 * r * r + .125 * r;
      let slope = (.42 + .23 * levels.bass) * Math.sin(bend - time * 3.0) * Math.exp(-r / 260);
      slope += .15 * Math.sin(.067 * r + time * 1.5) + .10 * Math.sin(.093*r - time*.8);
      // A rounded meniscus catches the white strip light at the sound source.
      slope += 1.34 * r / 8 * Math.exp(-r*r/(135 + pulse*73));
      for (const packet of packets) {
        const d = r - 157 * packet.age;
        slope += packet.power * Math.cos(d * .14) * Math.exp(-d*d/340) * Math.exp(-packet.age*.7);
      }
      slopes[r] = slope;
      if (secondary) {
        const d = r - secondary.age * 145;
        touchSlopes[r] = 1.12 * Math.cos(d * .14) * Math.exp(-d*d/545 - secondary.age*.8);
      }
    }
    const halfLut = (lookupSize - 1) / 2, scale = (lookupSize - 1) / 3.3;
    for (let i = 0; i < n; i++) {
      const slope = slopes[center.radius[i]];
      let nx = baseX[i] + center.dx[i] * slope, ny = baseY[i] + center.dy[i] * slope;
      if (secondary) {
        const s = touchSlopes[secondary.radius[i]];
        nx += secondary.dx[i] * s; ny += secondary.dy[i] * s;
      }
      const x = clamp(Math.round(halfLut + nx * scale), 0, lookupSize - 1);
      const y = clamp(Math.round(halfLut + ny * scale), 0, lookupSize - 1);
      pixels[i] = reflection[y * lookupSize + x];
    }
    buffer.putImageData(image, 0, 0);
    ctx.drawImage(buffer.canvas, -HALF, -HALF, SIZE, SIZE);
  }
  return {draw, touch, reset};
}

const GEM_ROWS = [
  ['#ffcb89','#f37ca1','#6b245a','#ffd9ad'],
  ['#fd826f','#801e52','#ed4c8b','#542552'],
  ['#251853','#5d41a3','#f7a2c5','#a64283'],
  ['#fff0bb','#ce6ab2','#5a2480','#ffa486'],
  ['#256482','#6cdeec','#263d76','#9481d6'],
  ['#f86c86','#8a3388','#ffc193','#4b285f'],
  ['#4f306f','#a88bcc','#2795a9','#15254d'],
];
function crystalScope(ctx, levels, state) {
  const {time, turn, pulse} = state, arms = 7, half = Math.PI / arms;
  ctx.fillStyle = '#1b1031'; ctx.fillRect(-HALF, -HALF, SIZE, SIZE);
  ctx.rotate(turn + .12 + time * .13);
  const axis = [0, 12, 27 + levels.bass*12, 46 + pulse*10, 78 + levels.mid*11, 103 + levels.bass*13, 141, 203];
  const centre = [0, 9, 17, 50 + levels.mid*13, 47 + levels.high*12, 98 + pulse*14, 110, 201];
  const seam = [0, 7, 28, 29 + levels.bass*10, 73 + pulse*12, 73 + levels.mid*15, 132, 200];
  // Triangulate a single irregular slice, then reflect it in seven mirror planes.
  const points = axis.map((r, j) => {
    const midAngle = half * (.48 + .20 * Math.sin(time*.65 + j*1.3) + .10*(levels.mid-.5));
    return [[0,-r], [Math.sin(midAngle)*centre[j], -Math.cos(midAngle)*centre[j]], [Math.sin(half)*seam[j], -Math.cos(half)*seam[j]]];
  });
  const faces = [];
  for (let j = 0; j < points.length - 1; j++) {
    const a = points[j], b = points[j + 1];
    for (const [k, corners] of [[0,[a[0],b[0],b[1]]], [1,[a[0],b[1],a[1]]], [2,[a[1],b[1],a[2]]], [3,[a[2],b[1],b[2]]]]) {
      const p = new Path2D();
      p.moveTo(...corners[0]); p.lineTo(...corners[1]); p.lineTo(...corners[2]); p.closePath();
      faces.push({p, j, k});
    }
  }
  // Bake the slice once at double resolution to avoid seams in the mirror joins.
  const tile = crystalTile ??= surface(416);
  tile.setTransform(1,0,0,1,0,0); tile.clearRect(0,0,416,416);
  tile.translate(5,410); tile.scale(2,2);
  for (const {p,j,k} of faces) {
    const c = GEM_ROWS[j][k];
    const g = tile.createLinearGradient(0,-Math.max(5,axis[j]),25,-axis[j+1]-3);
    g.addColorStop(0,c); g.addColorStop(1,GEM_ROWS[j][(k + (j%2 ? 3 : 1)) % 4]);
    tile.fillStyle = g; tile.fill(p); stroke(tile,p,.48,c);
    if (j === 3 && k === 0 || j === 4 && k === 1) {
      tile.globalAlpha = .30 + levels.high*.34;
      stroke(tile,p,.85,'#fff2d4'); tile.globalAlpha = 1;
    }
  }
  for (let i = 0; i < arms; i++) {
    ctx.save();
    ctx.rotate(i * TAU / arms);
    ctx.drawImage(tile.canvas, -2.5,-205,208,208);
    ctx.scale(-1,1);
    ctx.drawImage(tile.canvas, -2.5,-205,208,208);
    ctx.restore();
  }
}
let crystalTile;

function spectrumMeter() {
  const spokes = 52, steps = 12, inner = 38, pitch = 6.3;
  const face = surface(), cells = [];
  face.translate(HALF, HALF);
  face.fillStyle = radial(face, 0,-8,132,[[0,'#123539'],[.50,'#0c252a'],[1,'#061319']]);
  face.fillRect(-HALF,-HALF,SIZE,SIZE);
  const colours = ['#40d3b9','#48dbad','#65e997','#83e985','#b1ec77','#d2ea75',
    '#e3e970','#f1d66b','#ffc264','#ffab62','#ff825d','#ff6658'];
  const muted = colours.map(c => 'rgb('+interpolate([6,18,25],rgb(c),.14).join(',')+')');
  for (let i = 0; i < spokes; i++) {
    const angle = -Math.PI / 2 + i * TAU / spokes, gap = TAU / spokes * .36;
    const column = [];
    for (let j = 0; j < steps; j++) {
      const r = inner + j*pitch, cell = arcCell(r,r+4.65,angle-gap,angle+gap);
      face.fillStyle = muted[j]; face.fill(cell); column.push(cell);
    }
    cells.push(column);
  }
  const rangeStart = .78*Math.PI, rangeEnd = Math.PI*2.22;
  for(let i=0;i<=18;i++) {
    const a=mix(rangeStart,rangeEnd,i/18);
    const r=i%3 ? 26.5 : 24;
    face.beginPath();face.moveTo(Math.cos(a)*r,Math.sin(a)*r);
    face.lineTo(Math.cos(a)*29.5,Math.sin(a)*29.5);
    face.lineWidth=i%3 ? .75 : 1.65;face.strokeStyle=i>=15?'#f7a76b':'#8fc4b6';face.stroke();
  }
  const gauge = new Path2D(); gauge.arc(0,0,33.6,0,TAU);
  stroke(face,gauge,1,'#4c726c');
  let deflection;
  function draw(ctx, levels, state) {
    ctx.drawImage(face.canvas,-HALF,-HALF);
    ctx.save();ctx.rotate(state.turn);
    // Mirror the logarithmic frequency axis. The bass channels meet at the bottom.
    for (let i = 0; i < spokes; i++) {
      const f = Math.abs(i-spokes/2)/(spokes/2)*(levels.bands.length-1);
      const k=Math.floor(f), next=Math.min(k+1,levels.bands.length-1);
      const height = Math.round(mix(levels.bands[k],levels.bands[next],f-k)*steps);
      for (let j=0; j<height; j++) {ctx.fillStyle=colours[j];ctx.fill(cells[i][j]);}
      const peak = clamp(Math.ceil(mix(levels.peaks[k], levels.peaks[next], f-k)*steps)-1, 0, steps-1);
      if (height && peak >= height) {ctx.fillStyle='#f5e7a9';ctx.fill(cells[i][peak]);}
    }
    ctx.restore();
    const drive=clamp(Math.sqrt(levels.rms ?? 0)*1.64 + levels.bass*.13);
    deflection = deflection === undefined ? drive : mix(deflection,drive,1-Math.exp(-state.dt*17));
    const angle=mix(rangeStart,rangeEnd,deflection);
    ctx.save();ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(-6,-1.5);ctx.lineTo(27.6,0);ctx.lineTo(-6,1.5);ctx.closePath();
    ctx.fillStyle='#ff9b65';ctx.fill();ctx.restore();
    circle(ctx,0,0,4.4,'#07181b');circle(ctx,0,0,2.5,'#e4d5a4');
  }
  return {draw,reset:()=>{deflection=undefined;}};
}

// Shade an accretion flow in polar coordinates. A periodic noise texture perturbs
// the spiral, then a narrow crest and several strands give its folds thickness.
function accretionField() {
  const width=200, n=width*width, noiseSize=128, mask=noiseSize-1;
  const buffer=surface(width), image=buffer.createImageData(width,width);
  const pixels=new Uint32Array(image.data.buffer);
  const logR=new Float32Array(n), angle=new Float32Array(n);
  const bend=new Float32Array(n), lighting=new Float32Array(n), fade=new Float32Array(n);
  const corona=new Float32Array(n), filament=new Float32Array(2048), glint=new Float32Array(2048);
  for(let i=0;i<filament.length;i++){
    filament[i]=.5+.5*Math.cos(TAU*i/filament.length);
    glint[i]=filament[i]**7;
  }
  let seed=670;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const noise=new Float32Array(noiseSize*noiseSize);
  for(const [scale,amount] of [[8,.52],[16,.26],[32,.14],[64,.08]]) {
    const values=Float32Array.from({length:scale*scale},random);
    for(let j=0;j<noiseSize;j++)for(let i=0;i<noiseSize;i++) {
      const u=i*scale/noiseSize,v=j*scale/noiseSize, x=u|0, y=v|0;
      const tx=u-x,ty=v-y,s=tx*tx*(3-2*tx),t=ty*ty*(3-2*ty), nextX=(x+1)%scale,nextY=(y+1)%scale;
      noise[j*noiseSize+i]+=amount*mix(mix(values[y*scale+x],values[y*scale+nextX],s),mix(values[nextY*scale+x],values[nextY*scale+nextX],s),t);
    }
  }
  const palette=[
    [0,'#0e0a22'],[.16,'#241030'],[.29,'#441836'],[.41,'#762039'],[.52,'#aa3242'],
    [.64,'#dd584b'],[.76,'#f48e5c'],[.87,'#ffc081'],[.95,'#ffdda6'],[1,'#fff2cd'],
  ].map(([at,c])=>[at,rgb(c)]);
  const colour=new Uint32Array(256);
  for(let i=0;i<colour.length;i++){
    const v=i/255;let j=1;while(v>palette[j][0])j++;
    const c=interpolate(palette[j-1][1],palette[j][1],(v-palette[j-1][0])/(palette[j][0]-palette[j-1][0]));
    colour[i]=(255<<24)|(c[2]<<16)|(c[1]<<8)|c[0];
  }
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
    const k=j*width+i, dx=(i+.5)*SIZE/width-HALF-13, dy=(j+.5)*SIZE/width-HALF+12;
    const x=dx-.105*dy,y=(dy+.12*dx)/.80,r=Math.hypot(x,y),a=Math.atan2(y,x);
    logR[k]=Math.log((r+4)/109);angle[k]=a;
    bend[k]=.25*Math.sin(a*2+.85)+.09*Math.sin(a*4-r*.019);
    lighting[k]=.64+.26*Math.cos(a+1.9)+.11*Math.sin(a*3-r*.022);
    fade[k]=clamp((r-4)/9)*clamp((240-r)/100,.35,1);
    corona[k]=.11*Math.exp(-Math.abs(r-15)*.10);
  }
  function sample(x,y) {return noise[((y|0)&mask)*noiseSize+((x|0)&mask)];}
  return (ctx,levels,state) => {
    const t=state.time, drift=t*.27, twist=2.48+.24*levels.bass+.10*state.pulse;
    for(let k=0;k<n;k++) {
      const a=angle[k], log=logR[k];
      const swirl=a-twist*log+bend[k]-drift;
      const u=swirl*noiseSize/TAU, v=log*28+t*2.0;
      const clouds=sample(u+4,v), streak=sample(u*3.0-clouds*9,v*.85+44);
      const phase=swirl*4.0+(clouds-.5)*1.65+(streak-.5)*.64;
      const d=phase/TAU-Math.floor(phase/TAU+.5);
      // The long ramp is a gaseous face; its sharp edge folds over into shadow.
      const face=clamp((d+.43)/.73)*clamp((.37-d)/.13);
      const ridge=clamp(1-Math.abs(d-.205-(streak-.5)*.13)*10);
      const strand=(Math.round((d+streak*.065)*(101*2048/TAU))) & 2047;
      const lit=(.16+face*(.38+.20*clouds)+ridge*(.21+.16*filament[strand])
        +streak*.16+glint[strand]*face*.08)*lighting[k];
      const intensity=clamp((lit+corona[k])*fade[k]+.055);
      pixels[k]=colour[Math.round(intensity*255)];
    }
    buffer.putImageData(image,0,0);ctx.drawImage(buffer.canvas,-HALF,-HALF,SIZE,SIZE);
  };
}

// A rotating, contracting feedback buffer transports sparks through a separately
// shaded spiral. The aperture can stay dark while the ribbons retain crisp edges.
function emberTunnel() {
  const layers = [surface(),surface()];
  let front = 0, spark;
  const centre = {x:13,y:-12};
  function touch(point) {spark={x:point.x-HALF,y:point.y-HALF};}
  function reset() {
    spark = null;
    for (const layer of layers) layer.clearRect(0,0,SIZE,SIZE);
  }
  const field=accretionField(), arms=4;
  function draw(ctx, levels, state) {
    const {time, dt, pulse, motion, playing, touchDt} = state;
    const phase = time*.27;
    const twist = 2.48 + .24*levels.bass + .10*pulse;
    function position(r,arm,offset) {
      const u=r/170, a=phase + arm*TAU/arms + twist*Math.log((r+4)/109)
        + .17*Math.sin(r*.030-time*.70+arm*1.4) + offset;
      const x = r*Math.cos(a), y = r*Math.sin(a);
      return [centre.x + x + .09*y, centre.y + y*.82 - x*.12 + 9*u*u];
    }
    field(ctx,levels,state);
    if(playing || spark || state.touchActive) {
      const target=layers[1-front], prev=layers[front], step=(playing ? dt : touchDt)*motion*30;
      target.clearRect(0,0,SIZE,SIZE);
      target.save();target.translate(HALF+centre.x,HALF+centre.y);
      target.rotate(-.049*step);
      const scale=.962**step;
      target.scale(scale,scale);target.globalAlpha=.962**step;
      target.drawImage(prev.canvas,-HALF-centre.x,-HALF-centre.y);
      target.restore();
      target.save();target.translate(HALF,HALF);
      if(playing) {
        for(let i=0;i<arms;i++) {
          const r=78+29*Math.sin(time*1.8+i*2.56)+levels.high*9;
          const q=position(r,i,.17), tail=position(r-3-levels.high*6,i,.17);
          target.beginPath();target.moveTo(...tail);target.lineTo(...q);target.lineCap='round';
          target.lineWidth=1+levels.high*1.5;
          target.strokeStyle=i%2?'#fd8f87':'#ffdc99';target.stroke();
        }
      }
      if(spark) {
        for(let i=0;i<15;i++) {
          const a=i*TAU/15,r=4+(i%4)*2;
          circle(target,spark.x+Math.cos(a)*r,spark.y+Math.sin(a)*r,1.5,'#fff5b9');
        }
        spark=null;
      }
      target.restore();front=1-front;
    }
    ctx.globalCompositeOperation='screen';ctx.drawImage(layers[front].canvas,-HALF,-HALF);ctx.globalCompositeOperation='source-over';
    ctx.save();ctx.translate(centre.x,centre.y);ctx.rotate(-.28);
    ctx.beginPath();ctx.ellipse(0,0,6+levels.bass*1.5,4.7,0,0,TAU);
    ctx.fillStyle='#170b23';ctx.fill();ctx.restore();
  }
  return {draw,touch,reset};
}

function phosphorScope() {
  const plate=surface(), ghosts=[];
  plate.translate(HALF,HALF);
  plate.fillStyle=radial(plate,-15,-9,157,[[0,'#16332c'],[.68,'#102720'],[1,'#071611']]);
  plate.fillRect(-HALF,-HALF,SIZE,SIZE);
  plate.strokeStyle='#345241';plate.lineWidth=.62;
  for(let i=-5;i<=5;i++) {
    const d=i*21;
    plate.beginPath();plate.moveTo(d,-HALF);plate.lineTo(d,HALF);plate.moveTo(-HALF,d);plate.lineTo(HALF,d);plate.stroke();
  }
  plate.strokeStyle='#61765a';plate.lineWidth=.85;plate.beginPath();
  for(let i=-14;i<=14;i++) {
    const d=i*7,h=i%3?1.4:3.1;
    plate.moveTo(d,-h);plate.lineTo(d,h);plate.moveTo(-h,d);plate.lineTo(h,d);
  }
  plate.stroke();
  function draw(ctx, levels, state) {
    ctx.drawImage(plate.canvas,-HALF,-HALF);
    const wave=levels.wave, spin=state.turn+.18*Math.sin(state.time*.31)+.31;
    const amp=clamp(9 + 44*Math.sqrt(levels.rms ?? 0),9,35);
    let max=.08;
    for (const v of wave) max=Math.max(max,Math.abs(v));
    const points=300;
    function trace(layer) {
      const p=new Path2D();
      for(let i=0;i<=points;i++) {
        const t=i/points, a=t*TAU;
        const f=t*(wave.length-1), k=Math.floor(f), k2=Math.min(k+1,wave.length-1);
        const s=mix(wave[k],wave[k2],f-k)/max;
        const delayed=wave[(k+16)%wave.length]/max;
        // Taper the samples at the trigger so the closed sweep has no join artifact.
        const window=Math.min(1,t*12,(1-t)*12);
        const b=3*a+.65+spin+layer*.25, orbit=65+23*Math.cos(b)+s*amp*.65*window;
        const angle=2*a+.12+layer*.055;
        const x=orbit*Math.cos(angle), y=orbit*Math.sin(angle);
        const z=32*Math.sin(b)+delayed*amp*.60*window+7*layer*Math.cos(b+.5);
        const yy=y*.65+z*.82;
        const px=x*Math.cos(-.31)-yy*Math.sin(-.31), py=x*Math.sin(-.31)+yy*Math.cos(-.31);
        if(!i)p.moveTo(px,py);else p.lineTo(px,py);
      }
      p.closePath();return p;
    }
    const p=trace(0);
    ctx.lineJoin=ctx.lineCap='round';
    for(let i=0;i<ghosts.length;i++) stroke(ctx,ghosts[i],1.5,'rgba(112,212,101,'+(.035+i*.025)+')');
    stroke(ctx,p,10,'#9de77712');stroke(ctx,p,5.6,'#a6ff6f39');
    stroke(ctx,trace(-1),1.1,'#60ad8a');stroke(ctx,trace(-.5),.85,'#5b9e76');
    stroke(ctx,trace(.5),.9,'#9ac473');stroke(ctx,trace(1),1.3,'#a0df8d');stroke(ctx,p,2.6,'#9bff81');stroke(ctx,p,1.10,'#f0ffb6');
    if(state.playing && state.motion===1) {
      ghosts.push(p);if(ghosts.length>4)ghosts.shift();
    }
  }
  return {draw,reset:()=>{ghosts.length=0;}};
}

function spectralRecord() {
  const record=surface(), bandCount=16, start=-Math.PI*.62, inner=22, pitch=5.42;
  let lastRevision=-1, localTime=0, localHistory;
  record.translate(HALF,HALF);
  // Each lane is a frequency, each column a moment. Use a separate tonal ramp
  // for each lane to reveal the relative timing of the kick, melody and hats.
  const colours=Array.from({length:bandCount},(_,i)=>{
    const low=i/15;
    const first=interpolate([41,20,60],[17,37,63],low);
    const middle=interpolate([192,53,123],[38,147,164],low);
    const bright=interpolate([255,184,131],[131,244,222],low);
    return Array.from({length:32},(_,j)=>{
      const t=j/31;
      const c=t<.5?interpolate(first,middle,t*2):interpolate(middle,bright,(t-.5)*2);
      return 'rgb('+c.join(',')+')';
    });
  });
  function engrave(slot, history) {
    const a=start+TAU*slot/history.columns,b=a+TAU/history.columns;
    for(let i=0;i<bandCount;i++) {
      const value=history.values[slot*bandCount+i]/255;
      const r=inner+i*pitch;
      record.beginPath();record.arc(0,0,r+(pitch-1.05)/2,a-.003,b+.003);
      record.lineWidth=pitch-1.05;
      record.strokeStyle=colours[i][Math.round(value*31)];record.stroke();
    }
  }
  return (ctx, levels, state) => {
    // A caller that supplies just the current band measurements can still build
    // the record locally. The studio supplies a shared archive across mode changes.
    let history=levels.history;
    if(!history) {
      localHistory??={values:new Uint8Array(96*bandCount),columns:96,cursor:0,revision:0};
      localTime+=state.dt;
      if(localTime>=1/12 || !localHistory.revision) {
        const slot=localHistory.cursor*bandCount;
        for(let i=0;i<bandCount;i++) localHistory.values[slot+i]=Math.round(clamp(levels.bands[i] ?? 0)*255);
        localHistory.cursor=(localHistory.cursor+1)%localHistory.columns;
        localHistory.revision++;
        localTime%=1/12;
      }
      history=localHistory;
    }
    const rebuild=lastRevision < (history.resetRevision??0) || lastRevision<0 || history.revision<lastRevision || history.revision-lastRevision>=history.columns;
    if(rebuild) {
      record.fillStyle=radial(record,0,-6,137,[[0,'#271933'],[.82,'#14142b'],[1,'#0a101b']]);
      record.fillRect(-HALF,-HALF,SIZE,SIZE);
      for(let k=0;k<history.columns;k++) engrave(k,history);
    } else if(history.revision!==lastRevision) {
      for(let i=history.revision-lastRevision;i>0;i--)
        engrave((history.cursor-i+history.columns)%history.columns,history);
    }
    lastRevision=history.revision;
    ctx.rotate(state.turn);
    ctx.drawImage(record.canvas,-HALF,-HALF);
    const head=start+TAU*history.cursor/history.columns;
    // The illuminated cutting head marks the boundary between newest and oldest.
    ctx.save();ctx.rotate(head);
    for(let n=0;n<8;n++) {
      ctx.fillStyle='rgba(223,207,244,'+(.009*(8-n))+')';
      ctx.fill(arcCell(inner-1,109,-(n+1)*.035,-n*.035));
    }
    ctx.fillStyle='#f8d6ac';ctx.fillRect(inner-1,-.65,88,1.3);
    ctx.beginPath();ctx.moveTo(109,0);ctx.lineTo(116,-3.3);ctx.lineTo(116,3.3);ctx.closePath();ctx.fill();
    ctx.restore();
    for(let i=0;i<64;i++) {
      const a=start+TAU*i/64;
      const r=i%8 ? 112 : 110.5, end=i%8 ? 113.7 : 115.6;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a)*end,Math.sin(a)*end);
      ctx.lineWidth=i%8?.8:1.5;ctx.strokeStyle=i%8?'#555570':'#baabb6';ctx.stroke();
    }
    circle(ctx,0,0,19.6,radial(ctx,-5,-9,33,[[0,'#b6708a'],[.45,'#67394f'],[.86,'#432c43'],[1,'#272136']]));
    ctx.save();ctx.rotate(head);ctx.beginPath();ctx.arc(0,0,14.4,-1.24,1.08);
    ctx.strokeStyle='#ddad9e';ctx.lineWidth=1.3;ctx.stroke();ctx.restore();
    circle(ctx,0,0,4.1,'#dec5af');circle(ctx,0,0,2.3,'#21192b');
  };
}

export function createAudioVisuals(ctx, reducedMotion) {
  const renderers={};
  let time=0, turn=0, pulse=0, touchLife=0, dirty=true, wasPlaying=false, lastMode=null;
  function reset() {
    for(const renderer of Object.values(renderers)) renderer.reset?.();
    time=turn=pulse=touchLife=0;
    dirty=true;lastMode=null;
  }
  function setup(mode) {
    switch(mode) {
      case 'ripple': return liquidSurface();
      case 'kaleidoscope': return {draw:crystalScope};
      case 'equalizer': return spectrumMeter();
      case 'vortex': return emberTunnel();
      case 'scope': return phosphorScope();
      case 'history': return {draw:spectralRecord()};
    }
  }
  function draw(mode,levels,dt,playing) {
    if(!dirty && mode===lastMode && !playing && !wasPlaying && touchLife<=0)return;
    const renderer=renderers[mode]??=setup(mode);
    const reduce=typeof reducedMotion==='boolean' ? reducedMotion : !!reducedMotion?.matches;
    const motion=reduce ? .22 : 1, elapsed=clamp(dt,0,.16);
    if(playing) {
      time+=elapsed*motion;
      pulse=levels.hit ? 1 : pulse*Math.exp(-elapsed/.22);
    }
    const touchActive=touchLife>0;
    touchLife=Math.max(0,touchLife-elapsed*motion);
    ctx.save();ctx.translate(HALF,HALF);
    renderer.draw(ctx,levels,{time,turn,pulse:pulse*(reduce ? .30 : 1),motion,dt:playing?elapsed:0,touchDt:elapsed,touchActive,playing});
    ctx.restore();
    lastMode=mode;wasPlaying=playing;dirty=false;
  }
  function touch(point) {
    renderers[lastMode]?.touch?.(point);
    touchLife=1.8;dirty=true;
  }
  function rotate(delta) {turn=(turn+delta)%TAU;dirty=true;}
  return {draw,reset,touch,rotate};
}
