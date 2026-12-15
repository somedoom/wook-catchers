import {pigments,rotatePigment} from './chumbii-palette.js';

// Each pair is an OKLab hue and chroma/lightness ratio. The slider rotates
// the whole arrangement. The home angle also gives CHUM1 a useful base hue.
export const colours = [
  {id:'aurelia', name:'Aurelia', angle:0},
  {id:'coral', name:'Coral', angle:337, crown:[69,.21], rim:[42,.25], fold:[9,.38], pearl:[84,.075], underside:[344,.32]},
  {id:'sakura', name:'Sakura', angle:280, crown:[338,.14], rim:[350,.22], fold:[12,.27], pearl:[324,.042], underside:[296,.27]},
  {id:'iris', name:'Iris', angle:224, crown:[303,.19], rim:[284,.29], fold:[337,.37], pearl:[312,.055], underside:[254,.38]},
  {id:'lagoon', name:'Lagoon', angle:177, crown:[211,.18], rim:[240,.26], fold:[270,.35], pearl:[183,.065], underside:[292,.36]},
  {id:'aurora', name:'Aurora', angle:122, crown:[155,.21], rim:[174,.21], fold:[322,.34], pearl:[305,.052], underside:[277,.35]},
  {id:'kelp', name:'Kelp', angle:79, crown:[103,.22], rim:[144,.25], fold:[182,.18], pearl:[87,.06], underside:[204,.19]},
  {id:'opal', name:'Opal', angle:151, crown:[203,.035], rim:[228,.07], fold:[301,.12], pearl:[80,.037], underside:[254,.13]}
];
export const luminance=([r,g,b])=>.2126*r+.7152*g+.0722*b;

// Work in linear light. Scaling all channels equally changes OKLab
// lightness without bending the hue. At a gamut boundary back off chroma
// instead of clipping the rim, darkening the pearl or adding opacity.
function tint([hue,chroma],turn,brightness){
  const angle=(hue+turn)*Math.PI/180;
  const a=Math.cos(angle), b=Math.sin(angle);
  function sample(c){
    const l=(1+c*(.3963377774*a+.2158037573*b))**3;
    const m=(1-c*(.1055613458*a+.0638541728*b))**3;
    const s=(1-c*(.0894841775*a+1.291485548*b))**3;
    const rgb=[4.0767416621*l-3.3077115913*m+.2309699292*s,
      -1.2684380046*l+2.6097574011*m-.3413193965*s,
      -.0041960863*l-.7034186147*m+1.707614701*s];
    const scale=brightness/luminance(rgb);
    return rgb.map(v=>v*scale);
  }
  const fits=rgb=>rgb.every(v=>v>=0 && v<=1);
  const full=sample(chroma);
  if(fits(full))return full;
  let lo=0,hi=chroma;
  for(let i=0;i<16;i++){
    const mid=(lo+hi)/2;
    if(fits(sample(mid)))lo=mid;else hi=mid;
  }
  return sample(lo);
}

export function tissueColours(style,angle){
  const result={};
  for(const [key,base] of Object.entries(pigments)){
    const original=rotatePigment(base,angle,key);
    result[key]=style[key]?tint(style[key],angle-style.angle,luminance(original)):original;
  }
  return result;
}

// Source colours repeat deliberately. They used to be shared by different
// surfaces. The original appearance survives until a part is edited.
export const parts=[
  {id:'bell', name:'Bell', sample:'crown'},
  {id:'rim', name:'Rim', sample:'rim'},
  {id:'underside', name:'Underside', sample:'underside'},
  {id:'curls', name:'Curls', sample:'curl'},
  {id:'threads', name:'Tentacles', sample:'thread'}
];

// Three.js starts the thin filaments at sRGB #ddddff.
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const pale=linear(221/255);

export function partColours(style,angle,edits={}){
  const base=tissueColours(style,angle);
  const filament=rotatePigment([pale,pale,1],angle);
  // Preserve depth within a section. Shadows lean cooler, highlights
  // have less pigment, and every layer keeps its base luminance.
  function paint(source,part,offset=0,strength=.28){
    const ink=edits[part];
    if(!ink)return source;
    return tint([ink.hue+offset,strength*ink.saturation],0,luminance(source));
  }
  return {
    crown:paint(base.crown,'bell'),
    fold:paint(base.fold,'bell',-18,.32),
    pearl:paint(base.pearl,'bell',12,.06),
    rim:paint(base.rim,'rim'),
    underside:paint(base.underside,'underside',0,.34),
    curl:paint(base.fold,'curls',0,.32),
    curlShade:paint(base.underside,'curls',-28,.25),
    curlEdge:paint(base.rim,'curls',11,.23),
    curlPearl:paint(base.pearl,'curls',22,.07),
    thread:paint(filament,'threads'),
    threadEdge:paint(base.rim,'threads'),
    threadPearl:paint(base.pearl,'threads',9,.07)
  };
}

export function inkFromRGB([r,g,b]){
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const a=1.9779984951*l-2.428592205*m+.4505937099*s;
  const y=.0259040371*l+.7827717662*m-.808675766*s;
  const max=Math.max(r,g,b);
  return {hue:Math.round(Math.atan2(y,a)*180/Math.PI+360)%360,
    saturation:max?1-Math.min(r,g,b)/max:0};
}

export function inkFromHex(hex){
  return inkFromRGB(hex.slice(1).match(/../g).map(pair=>linear(parseInt(pair,16)/255)));
}

export function hexFromRGB(rgb){
  return '#'+rgb.map(v=>Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))
    .toString(16).padStart(2,'0')).join('');
}
