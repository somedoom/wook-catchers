import {colours,parts,partColours,inkFromRGB,inkFromHex,hexFromRGB} from './chumbii-colours.js';

export function mountColours(apply){
  const byId=id=>document.getElementById(id);
  const panel=byId('petEditor'), toggle=byId('petEdit'), tank=byId('petTank');
  const base=byId('petBase'), angle=byId('petColour');
  const rows=[];
  let edits={};
  for(const style of colours)base.add(new Option(style.name,style.id));
  try{
    const id=localStorage.getItem('chumbii-colour');
    if(colours.some(c=>c.id===id))base.value=id;
    const saved=localStorage.getItem('chumbii-palette-angle');
    if(saved!==null && Number.isFinite(Number(saved)))angle.value=saved;
    const stored=JSON.parse(localStorage.getItem('chumbii-parts') || '{}');
    for(const {id} of parts){
      const ink=stored?.[id];
      if(ink && Number.isFinite(ink.hue) && ink.hue>=0 && ink.hue<=360 &&
          Number.isFinite(ink.saturation) && ink.saturation>=0 && ink.saturation<=1)edits[id]=ink;
    }
  }catch{}

  function save(){
    try{
      localStorage.setItem('chumbii-palette-angle',angle.value);
      localStorage.setItem('chumbii-colour',base.value);
      localStorage.setItem('chumbii-parts',JSON.stringify(edits));
    }catch{}
  }
  function update(source){
    const style=colours[base.selectedIndex],degrees=angle.valueAsNumber%360;
    const channels=partColours(style,degrees,edits);
    const label=style===colours[0] && !degrees?'Original Aurelia palette':style.name+', '+degrees+'°';
    angle.setAttribute('aria-valuetext',label);
    angle.title=label;
    panel.dataset.custom=String(Object.keys(edits).length>0);
    for(const {id,sample,range,picker,reset,dot} of rows){
      const rgb=channels[sample],hex=hexFromRGB(rgb);
      dot.style.backgroundColor=hex;
      // Don't feed the gamut-mapped result back into a live OS picker.
      if(source!==picker)picker.value=hex;
      if(source!==range)range.value=edits[id]?.hue ?? inkFromRGB(rgb).hue;
      range.style.setProperty('--pigment',hex);
      range.setAttribute('aria-valuetext',hex);
      reset.disabled=!edits[id];
    }
    apply(degrees,channels);
  }
  function setOpen(open){
    panel.hidden=!open;
    tank.classList.toggle('editing-colours',open);
    toggle.setAttribute('aria-expanded',String(open));
    byId('petEditLabel').textContent=open?'Done':'Edit colours';
  }
  toggle.onclick=()=>setOpen(panel.hidden);
  tank.addEventListener('cancel',event=>{
    if(!panel.hidden){
      event.preventDefault();
      setOpen(false);
      toggle.focus();
    }
  });
  for(const {id,name,sample} of parts){
    const row=byId('petRow').content.firstElementChild.cloneNode(true);
    const label=row.querySelector('label'),picker=row.querySelector('[type=color]');
    const range=row.querySelector('[type=range]'),reset=row.querySelector('button');
    label.textContent=name;
    label.htmlFor=range.id='pet-'+id;
    picker.title='Choose '+name.toLowerCase()+' colour';
    picker.setAttribute('aria-label',picker.title);
    reset.title='Reset '+name.toLowerCase();
    reset.setAttribute('aria-label',reset.title);
    const dot=document.createElement('i');
    byId('petDots').append(dot);
    rows.push({id,sample,range,picker,reset,dot});
    byId('petParts').append(row);
    range.oninput=()=>{
      edits[id]={hue:range.valueAsNumber,saturation:1};
      update(range);
    };
    picker.oninput=()=>{
      edits[id]=inkFromHex(picker.value);
      update(picker);
    };
    range.onchange=picker.onchange=()=>{update();save();};
    reset.onclick=()=>{delete edits[id];update();save();range.focus();};
  }
  angle.oninput=()=>update();
  angle.onchange=()=>{update();save();};
  base.onchange=()=>{
    angle.value=colours[base.selectedIndex].angle;
    update();save();
  };
  byId('petReset').onclick=()=>{
    base.selectedIndex=0;
    angle.value=0;
    edits={};
    update();save();
  };
  setOpen(location.hash==='#chumbii-colours');
  update();
}
