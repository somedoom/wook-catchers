import {paletteLibrary} from './palette-library.js';
const rainbow=['#ff415f','#ff9d32','#ffe354','#57df80','#27cee9','#6178ff','#b65cff','#ff58ba'];
const custom=['#814fff','#ff428e','#ffac42'];
const rgb=hex=>parseInt(hex.slice(1),16);
// A track holds its own immutable swatches and phase. One stop takes the
// same time regardless of palette length or pointer event frequency.
export const secondsPerStop=1.25;
const steps=256;
export function colourAt(palette,offset){
  const i=Math.round((offset+palette.elapsed)*steps),n=palette.ramp.length;
  return palette.ramp[(i%n+n)%n];
}
export function tintNow(tint){
  if(!tint||typeof tint==='number')return tint||0;
  return colourAt(tint.palette,tint.offset);
}
export function blendTint(a,b,mix){
  if(!a||!b)return a||b;
  let result=0x1000000;
  for(let shift=0;shift<=16;shift+=8){
    const x=a>>shift&255,y=b>>shift&255;
    result|=Math.round(x+(y-x)*mix)<<shift;
  }
  return result;
}
export function setupMaterialColour(){
  const select=document.getElementById('materialColour'),editor=document.getElementById('customPalette');
  const swatches=document.getElementById('paletteSwatches'),add=document.getElementById('addColour');
  const sample=document.getElementById('paletteSample');
  let path=0,clock=0,palette=null,duration=0;
  const ramp=document.createElement('canvas');ramp.width=256;ramp.height=1;
  const paint=ramp.getContext('2d',{willReadFrequently:true});
  const perceptual=CSS.supports('color','color-mix(in oklch shorter hue, red, blue)');

  function swatchList(focus=-1){
    swatches.replaceChildren();
    custom.forEach((hex,i)=>{
      const wrap=document.createElement('span'),input=document.createElement('input'),remove=document.createElement('button');
      input.type='color';input.value=hex;input.setAttribute('aria-label','Palette colour '+(i+1));
      input.oninput=()=>{custom[i]=input.value;preview();};
      remove.type='button';remove.textContent='×';remove.disabled=custom.length<=2;remove.setAttribute('aria-label','Remove colour '+(i+1));
      remove.onclick=()=>{custom.splice(i,1);swatchList(Math.min(i,custom.length-1));preview();};
      wrap.append(input,remove);swatches.append(wrap);if(focus===i)input.focus();
    });
    add.disabled=custom.length>=8;
  }
  function preview(){
    const colours=select.value==='custom'?custom:rainbow;
    const space=perceptual?' in oklch shorter hue':'';
    sample.style.background='linear-gradient(90deg'+space+','+[...colours,colours[0]].join(',')+')';
    palette=null;path=0;
    for(const [i,button] of Array.from(tray.children).entries()){
      button.setAttribute('aria-pressed',select.value==='custom' && String(custom)===String(presets[i][1]));
    }
    sample.hidden=select.value==='natural';editor.hidden=select.value!=='custom';
  }
  function makePalette(){
    const colours=[...(select.value==='custom'?custom:rainbow)];
    const coloursAtStart=clock,values=new Uint32Array(steps*colours.length);
    ramp.width=values.length;
    for(let i=0;i<values.length;i++){
      const at=i/steps,j=Math.floor(at),k=at-j,a=colours[j],b=colours[(j+1)%colours.length];
      if(perceptual)paint.fillStyle='color-mix(in oklch shorter hue,'+a+' '+((1-k)*100)+'%,'+b+')';
      else{
        const x=rgb(a),y=rgb(b);
        paint.fillStyle='rgb('+[16,8,0].map(s=>Math.round((x>>s&255)*(1-k)+(y>>s&255)*k)).join(',')+')';
      }
      paint.fillRect(i,0,1,1);
    }
    const pixels=paint.getImageData(0,0,values.length,1).data;
    for(let i=0;i<values.length;i++){
      const j=i*4;
      values[i]=0x1000000|pixels[j]<<16|pixels[j+1]<<8|pixels[j+2];
    }
    return {colours:colours.map(rgb),ramp:values,get elapsed(){return (clock-coloursAtStart)/secondsPerStop;}};
  }
  add.onclick=()=>{if(custom.length<8){custom.push(rainbow[(custom.length*3)%rainbow.length]);swatchList(custom.length-1);preview();}};
  function usePalette(colours){
    custom.splice(0,custom.length,...colours);
    select.value='custom';swatchList();preview();
  }
  paletteLibrary(editor,custom,usePalette);
  const presets=[
    ['Candy',['#ff5586','#ffa08d','#ffda68']],
    ['Lagoon',['#005772','#35c7ad','#a2eed1']],
    ['Ultraviolet',['#4e36a9','#a778e6','#ff86ce']],
    ['Citrus',['#538744','#b5e244','#ffe680']],
    ['Flare',['#ad2350','#ff713a','#ffce56']],
    ['Cosmos',['#384189','#6e8fdc','#e6c8f7']]
  ];
  const tray=document.getElementById('palettePresets');
  for(const [name,colours] of presets){
    const button=document.createElement('button');
    button.type='button';
    button.title='Use '+name+' for new strokes';
    button.setAttribute('aria-label',button.title);
    const strip=document.createElement('i');
    strip.style.background='linear-gradient(90deg,'+colours.map((c,i)=>c+' '+i*100/3+'% '+(i+1)*100/3+'%').join(',')+')';
    button.append(strip,name);
    button.onclick=()=>usePalette(colours);
    tray.append(button);
  }
  select.onchange=preview;
  swatchList();preview();
  return {
    advance(dt){clock+=dt;},
    reset(){path=clock=duration=0;palette=null;},
    get cycleMs(){return duration;},
    begin(distance){
      if(select.value==='natural')return 0;
      palette??=makePalette();
      duration=Math.max(duration,1000*secondsPerStop*palette.colours.length);
      const offset=path-.35*palette.elapsed;
      path+=distance/80;
      return {palette,offset};
    }
  };
}
