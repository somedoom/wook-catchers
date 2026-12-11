// Rotate the original linear-light tissue colors in OKLab. At the display
// boundary, trade some lightness for pigment before reducing chroma.
export function rotatePigment(rgb, degrees, tissue) {
  if (degrees % 360 === 0) return rgb;
  const [r,g,b]=rgb;
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const originalLight=.2104542553*l+.793617785*m-.0040720468*s;
  const a=1.9779984951*l-2.428592205*m+.4505937099*s;
  const y=.0259040371*l+.7827717662*m-.808675766*s;
  // Pale blues and violets have very little available chroma at the
  // original crown lightness. Give the shaded tissues room below the pearl.
  const rotation=degrees*Math.PI/180;
  const weight=Math.sin(rotation/2)**2;
  const depth={crown:.10, rim:.155, fold:.215}[tissue] ?? 0;
  const hueOffset={crown:8, rim:-2, fold:-27, underside:8}[tissue] ?? 0;
  const light=originalLight-depth*weight;
  const rad=rotation+hueOffset*weight*Math.PI/180;
  const u=a*Math.cos(rad)-y*Math.sin(rad), v=a*Math.sin(rad)+y*Math.cos(rad);
  function toRGB(scale){
    const ll=(light+scale*(.3963377774*u+.2158037573*v))**3;
    const mm=(light-scale*(.1055613458*u+.0638541728*v))**3;
    const ss=(light-scale*(.0894841775*u+1.291485548*v))**3;
    return [4.0767416621*ll-3.3077115913*mm+.2309699292*ss,
      -1.2684380046*ll+2.6097574011*mm-.3413193965*ss,
      -.0041960863*ll-.7034186147*mm+1.707614701*ss];
  }
  const fits=c=>c.every(n=>n>=0&&n<=1);
  const target=1+depth*weight*3;
  const vivid=toRGB(target);
  if(fits(vivid))return vivid;
  let low=0,high=target;
  for(let i=0;i<14;i++){
    const mid=(low+high)/2;
    if(fits(toRGB(mid)))low=mid;else high=mid;
  }
  return toRGB(low);
}
export const pigments={crown:[1,.7,.3],rim:[1,.5,.1],fold:[1,.2,.1],pearl:[.85,.85,1],underside:[.050,.135,.32]};

const rainbow = [0xff526b,0xff963e,0xffdc63,0x51ed9d,0x3de7ee,0x589bff,0xc28aff];
export function rainbowBurst(elapsed) {
  const cycle=elapsed/.64, index=Math.floor(cycle);
  if (index<0 || index>=rainbow.length) return null;
  const travel=cycle-index, color=rainbow[index];
  return {color,css:'#'+color.toString(16).padStart(6,'0'),travel,power:Math.sin(Math.PI*travel)**2};
}
