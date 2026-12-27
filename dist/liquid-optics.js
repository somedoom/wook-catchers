import {makeMoonLight} from './moon-light.js';
import {drawThinFilm} from './film-light.js';
import {layerPixels} from './illumination.js';
import {filmId} from './loop-bubbles.js';
import {drawJelly,JELLY} from './moon-jelly.js';
import {tintNow,blendTint} from './material-colour.js';
// Draw one continuous amber surface from particle density, then lens it through the films.
const S = 240, TAU = Math.PI * 2, {min, max, sin, cos, sqrt, abs, floor} = Math;
const unit = v => min(1, max(0, v));
const wavelengths=[630,532,465];
const clampThickness=v=>max(45,min(650,v));
const pixel = (x, y) => 4 * (min(239, max(0, y | 0)) * S + min(239, max(0, x | 0)));

export function makeLiquidOptics() {
  let films,moon;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  const field = new Float32Array(S * S);
  const under = new Uint8ClampedArray(S * S * 4);
  const dye=Array.from({length:4},()=>new Float32Array(S*S));
  function kernel(x, y, r, strength,tint) {
    const rr = r * r;
    for (let iy = max(0, floor(y - r)); iy <= min(239, y + r); iy++) {
      const yy = (iy + .5 - y) ** 2;
      for (let ix = max(0, floor(x - r)); ix <= min(239, x + r); ix++) {
        const k = 1 - ((ix + .5 - x) ** 2 + yy) / rr;
        if(k<=0)continue;
        const i=iy*S+ix,w=strength*k*k;field[i]+=w;
        if(tint){
          dye[0][i]+=w;dye[1][i]+=w*(tint>>16&255);
          dye[2][i]+=w*(tint>>8&255);dye[3][i]+=w*(tint&255);
        }
      }
    }
  }
  function drawHoney(sim, out, env, properties) {
    field.fill(0);const coloured=sim.honey.some(b=>b.tint);
    if(coloured)for(const c of dye)c.fill(0);
    for (const b of sim.honey){
      b.colour=tintNow(b.tint);kernel(b.x,b.y,b.r*1.48,1,b.colour);
    }
    for (const {a, b, rest} of sim.threads) {
      const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
      const neck = max(1.25, min(a.r, b.r) * min(1, rest / max(1, length)) * 1.25);
      const samples = Math.ceil(length / neck);
      for (let j = 1; j < samples; j++) kernel(a.x + dx * j / samples, a.y + dy * j / samples, neck * 1.35, .72,blendTint(a.colour,b.colour,j/samples));
    }
    for (let i = S; i < field.length - S; i++) {
      const density = field[i];
      if (density < .145) continue;
      const slope = 4.5 / (1 + .72 * density * density);
      const dx = (field[i - 1] - field[i + 1]) * slope, dy = (field[i - S] - field[i + S]) * slope;
      const nz = 1 / sqrt(1 + dx * dx + dy * dy), nx = dx * nz, ny = dy * nz;
      const light = unit(.58 * nz - .52 * nx - .63 * ny);
      const window = max(0, .83 * nz - .41 * nx - .38 * ny) ** 26;
      const glint = max(0, .53 * nz + .52 * nx + .67 * ny) ** 31;
      const deep = 1 - Math.exp(-density * .86);
      const ref = pixel(i % S - nx * 8, floor(i / S) - ny * 8);
      // Let caught particles show through the syrup at their actual position.
      const alpha=unit((density-.145)*11)*(1-.44*under[i*4+3]/255);
      const idx = i * 4;
      const gold = .22 + .66 * light + .19 * (1 - nz);
      const back = under[ref + 3] / 255, dest = under[idx + 3] / 255;
      const total = alpha + dest * (1 - alpha);
      const caustic = max(0, nx * .63 + ny * .70 + nz * .3) ** 4;
      const red = (217 + 23 * deep) * gold + env[ref] * .17 + window * 163 + glint * 141 + caustic * 47 + under[ref] * back * .44;
      const green = (142 - 74 * deep) * gold + env[ref + 1] * .11 + window * 149 + glint * 115 + caustic * 36 + under[ref + 1] * back * .23;
      const blue = (30 - 19 * deep) * gold + env[ref + 2] * .07 + window * 105 + glint * 68 + under[ref + 2] * back * .11;
      const below = dest * (1 - alpha);
      out[idx] = (red * alpha + under[idx] * below) / total;
      out[idx + 1] = (green * alpha + under[idx + 1] * below) / total;
      out[idx + 2] = (blue * alpha + under[idx + 2] * below) / total;
      if(coloured&&dye[0][i]){
        const weight=dye[0][i]/density;
        for(let k=0;k<3;k++){
          const tinted=dye[k+1][i]/dye[0][i]*gold+window*149+glint*108+env[ref+k]*.095;
          out[idx+k]=out[idx+k]*(1-weight)+weight*(tinted*alpha+under[idx+k]*below)/total;
        }
      }
      out[idx + 3] = total * 255;
      if(properties){
        if(alpha>below)properties.ids[i]=1;
        properties.rgba[idx+3]=out[idx+3];
      }
    }
  }
  function drawFilm(b, out, env, properties) {
    const id=properties?filmId(b):0;
    const tint=tintNow(b.tint);
    const stretch = b.squash + .012 * sin(b.phase + b.age * 2.7);
    const rx = b.r * (1 - stretch), ry = b.r / (1 - stretch);
    const c = cos(b.axis), s = sin(b.axis), reach = max(rx, ry) + 1;
    const phase = b.phase + b.age * (.42 + b.rate * .24);
    for (let y = max(0, floor(b.y - reach)); y <= min(239, b.y + reach); y++) {
      for (let x = max(0, floor(b.x - reach)); x <= min(239, b.x + reach); x++) {
        const ox = x + .5 - b.x, oy = y + .5 - b.y;
        const u = (ox * c + oy * s) / rx, v = (oy * c - ox * s) / ry;
        const rad = sqrt(u * u + v * v);
        const edge = unit((1 - rad) * b.r + .5);
        if (!edge) continue;
        const nx = u * c - v * s, ny = u * s + v * c, nz = sqrt(max(0, 1 - rad * rad));
        const fresnel = (1 - nz) * sqrt(1 - nz);
        // Two-interface thin film, sampled at three wavelengths. Gravity
        // drains the top first; refraction changes path length at grazing angles.
        const thickness=clampThickness(365+128*ny+59*sin(3*nx-2*ny+phase*.6)
          +25*cos(6*ny+phase)-Math.min(99,b.age*4.7));
        const cosFilm=sqrt(1-(1-nz*nz)/(1.33*1.33));
        const path=2*1.33*thickness*cosFilm;
        const film = .2 + .64 * fresnel + .19 * (1 - nz) + .12 * sin(phase+ny*2) ** 2;
        // A long softbox and its smaller reflection describe the curved membrane.
        const streak = (ny + .62 + .40 * nx * nx - .18 * nx) / .071;
        const windowSq = ((nx + .27) / .43) ** 2;
        const gloss = Math.exp(-streak * streak - windowSq * windowSq);
        const dot = Math.exp(-(((nx + .53) / .13) ** 2 + ((ny + .48) / .12) ** 2));
        const idx = (y * S + x) * 4, ref = pixel(x - nx * b.r * .34, y - ny * b.r * .34);
        const back = under[ref + 3] / 255, rim = unit((rad - .84) * 7);
        const alpha = unit(edge * (.24 + film * .64 + rim * .23 + gloss * .70 + dot * .8 + back * .62));
        const dest = out[idx + 3] / 255, total = alpha + dest * (1 - alpha);
        if (!total) continue;
        for (let k = 0; k < 3; k++) {
          const spectrum = .5 - .5 * cos(TAU*path/wavelengths[k]);
          const light = 16 + (40 + 149 * spectrum) * film + (19 + 97 * spectrum) * rim
            + env[ref + k] * (.09 + .12 * fresnel) + gloss * 186 + dot * 174;
          const coating=tint ? light*.32+(tint>>(16-k*8)&255)*(.30+.62*film)+gloss*105+dot*90 : light;
          const colour = coating + under[ref + k] * back * .72;
          out[idx + k] = (colour * alpha + out[idx + k] * dest * (1 - alpha)) / total;
        }
        out[idx + 3] = total * 255;
        if(properties){
          films[idx/4]=id;
          if(alpha>dest*(1-alpha))properties.ids[idx/4]=2;
          properties.rgba[idx+3]=out[idx+3];
        }
      }
    }
  }
  return (layer, sim, environment,beat=0,properties=null,hand) => {
    const lit=!!hand?.illumination,jellies=sim.bodies.some(b=>b.mat===JELLY);
    if(jellies&&!lit){
      // Shade into the live material layer before honey and soap refract it.
      if(properties)properties.pieces.trace(layer.getContext('2d'),sim.bodies.filter(body=>body.mat===JELLY),body=>4.6*body.r,
        (ctx,body)=>drawJelly(ctx,body,beat),true);
      for(const body of sim.bodies)if(body.mat===JELLY)drawJelly(layer.getContext('2d'),body,beat);
      // Track visible bell and tentacle pixels before the optical layers overlap.
      if(properties){
        const pixels=layer.getContext('2d').getImageData(0,0,S,S).data;
        for(let i=3;i<pixels.length;i+=4){
          if(pixels[i]<=properties.rgba[i])continue;
          properties.ids[i>>2]=JELLY;
          properties.rgba[i]=pixels[i];
        }
      }
    }
    if(properties)properties.filmUnder=properties.filmIds=null;
    if (!(lit&&jellies) && !sim.honey.length && !sim.bubbles.length && !sim.bursts.length) return layer;
    let image=lit&&layer[layerPixels];
    if(!image){
      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(layer, 0, 0);
      image=ctx.getImageData(0, 0, S, S);
    }
    const out=image.data;
    if(lit&&jellies){
      moon??=makeMoonLight();
      moon(out,properties,sim.bodies,hand,beat);
    }
    if (sim.honey.length) { under.set(out); drawHoney(sim, out, environment.data, properties); }
    if (sim.bubbles.length) {
      under.set(out);
      if(properties){
        films??=new Uint16Array(S*S);films.fill(0);
        properties.filmIds=films;properties.filmUnder=under;
      }
      for (const bubble of sim.bubbles){
        if(lit)drawThinFilm(bubble,hand,out,under,properties,films,properties?filmId(bubble):0);
        else drawFilm(bubble, out, environment.data, properties);
      }
    }
    // With no spent films the source layer is still the final target.
    // Avoid a second CPU-backed canvas and a GPU upload on every preview.
    if(lit&&layer[layerPixels]===image&&!sim.bursts.length){
      layer.getContext('2d').putImageData(image,0,0);
      return layer;
    }
    ctx.putImageData(image, 0, 0);
    canvas[layerPixels]=lit&&!sim.bursts.length?image:null;
    for (const p of sim.bursts) {
      const t=unit(p.age/p.duration),fade=1-t,travel=1-fade**3;
      const tint=tintNow(p.tint),count=9+min(10,floor(p.r*.55));
      ctx.save();ctx.translate(p.x+p.vx*p.age,p.y+p.vy*p.age);
      ctx.lineCap='round';
      for(let i=0;i<count;i++){
        const wobble=sin(i*37+p.phase),a=p.phase+TAU*(i+.23*wobble)/count;
        const speed=.68+.32*sin(i*17+p.phase);
        const r=p.r+travel*(12+p.r*.96)*speed;
        const colour=tint?'#'+(tint&0xffffff).toString(16).padStart(6,'0'):['#91edff','#ffb8ed','#fff5c3','#b0baff'][i%4];
        // A torn rim retracts into separate arcs, then breaks into spray.
        if(t<.35){
          ctx.globalAlpha=1-t/.35;ctx.strokeStyle=i%2?colour:'#ffffff';
          ctx.lineWidth=1.2+fade;ctx.beginPath();
          ctx.arc(0,0,p.r*(1+t*.58),a,a+TAU/count*(1-t/.35));ctx.stroke();
        }
        const x=cos(a)*r,y=sin(a)*r+13*t*t;
        ctx.globalAlpha=fade**1.25;ctx.strokeStyle=colour;
        ctx.lineWidth=max(.6,(1.8+p.r*.055)*fade*speed+.6);
        const tail=(2+p.r*.35)*speed*fade**3;
        ctx.beginPath();ctx.moveTo(x-cos(a)*tail,y-sin(a)*tail);ctx.lineTo(x,y);ctx.stroke();
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,max(.32,fade*.93),0,TAU);ctx.fill();
      }
      ctx.restore();
    }
    return canvas;
  };
}
