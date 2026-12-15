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

// A miniature bell and three trailing arms, sampled from the actual
// palette. The buttons keep their home colours while the slider turns.
export function swatch(style){
  const pixels=[
    '     cccc     ',
    '   cppccccr   ',
    '  cppcccccrr  ',
    ' ccpcccccrrrr ',
    ' ccccrcrcrrfr ',
    'rcrcrrrcrrrrfr',
    'rrfrfrfrfrfrff',
    ' uufuffufufuu ',
    '  r  pfrf  r  ',
    ' r  fp rf   r ',
    ' r  fr pf   r ',
    '  r  rf pr r  ',
    '  r  rp rf r  ',
    ' r  rpf  r  r ',
    '    r f     r ',
    '   r    f     '
  ];
  const {crown:c,rim:r,fold:f,pearl:p,underside:u}=tissueColours(style,style.angle);
  const canvas=document.createElement('canvas');
  canvas.width=14;canvas.height=16;
  const ctx=canvas.getContext('2d');
  for(const [symbol,rgb] of Object.entries({c,r,f,p,u})){
    ctx.fillStyle='color(srgb-linear '+rgb.join(' ')+')';
    pixels.forEach((line,y)=>{
      for(let x=0;x<line.length;x++)if(line[x]===symbol)ctx.fillRect(x,y,1,1);
    });
  }
  return canvas;
}
