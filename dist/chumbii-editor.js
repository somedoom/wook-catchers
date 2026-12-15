import {colours,parts,partColours,inkFromRGB,inkFromHex,hexFromRGB} from './chumbii-colours.js';

export function mountColours(apply){
  const byId=id=>document.getElementById(id);
  const panel=byId('petEditor'), toggle=byId('petEdit'), tank=byId('petTank');
  const presets=byId('petPresets'), load=byId('petLoad'), saveCustom=byId('petSave');
  const status=byId('petSaveStatus');
  const rows=[], presetButtons=[];
  let style=colours[0], degrees=0, edits={}, savedCustom=null;
  function readLook(data){
    const preset=colours.find(c=>c.id===data?.id) ?? colours[0];
    const angle=Number(data?.degrees);
    const inks={};
    const stored=data?.edits;
    for(const {id} of parts){
      const ink=stored?.[id];
      if(ink && Number.isFinite(ink.hue) && ink.hue>=0 && ink.hue<=360 &&
          Number.isFinite(ink.saturation) && ink.saturation>=0 && ink.saturation<=1)inks[id]=ink;
    }
    return {style:preset,degrees:Number.isInteger(angle) && angle>=0 && angle<360 ? angle : preset.angle,edits:inks};
  }
  try{
    const angle=localStorage.getItem('chumbii-palette-angle');
    ({style,degrees,edits}=readLook({
      id:localStorage.getItem('chumbii-colour'),
      degrees:angle===null ? undefined : Number(angle)%360,
      edits:JSON.parse(localStorage.getItem('chumbii-parts') || '{}')
    }));
    const stored=localStorage.getItem('chumbii-custom-look');
    if(stored)savedCustom=readLook(JSON.parse(stored));
  }catch{}

  function saveDraft(){
    try{
      localStorage.setItem('chumbii-palette-angle',degrees);
      localStorage.setItem('chumbii-colour',style.id);
      localStorage.setItem('chumbii-parts',JSON.stringify(edits));
    }catch{}
  }
  function update(source){
    status.textContent="";
    const channels=partColours(style,degrees,edits);
    const isPreset=Object.keys(edits).length===0 && degrees===style.angle;
    for(const [preset,button] of presetButtons){
      button.setAttribute('aria-pressed',String(isPreset && style===preset));
    }
    load.disabled=!savedCustom;
    panel.dataset.preset=style.id;
    panel.dataset.hue=String(degrees);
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
    range.onchange=picker.onchange=()=>{update();saveDraft();};
    reset.onclick=()=>{delete edits[id];update();saveDraft();range.focus();};
  }
  function selectPreset(preset){
    style=preset;
    degrees=preset.angle;
    edits={};
    update();
    saveDraft();
  }
  for(const preset of colours){
    const button=document.createElement('button');
    button.type='button';
    button.value=preset.id;
    const chips=document.createElement('span');
    chips.className='tank-chips';
    chips.setAttribute('aria-hidden','true');
    const channels=partColours(preset,preset.angle);
    for(const key of ['crown','rim','curl','underside']){
      const dot=document.createElement('i');
      dot.style.backgroundColor=hexFromRGB(channels[key]);
      chips.append(dot);
    }
    button.append(chips,preset.name);
    button.onclick=()=>selectPreset(preset);
    presetButtons.push([preset,button]);
    presets.append(button);
  }
  saveCustom.onclick=()=>{
    try{
      const look={id:style.id,degrees,edits};
      localStorage.setItem('chumbii-custom-look',JSON.stringify(look));
      savedCustom=readLook(look);
      load.disabled=false;
      status.textContent='Saved to My colours.';
    }catch{
      status.textContent='This browser could not save your colours.';
    }
  };
  load.onclick=()=>{
    ({style,degrees}=savedCustom);
    edits={...savedCustom.edits};
    update();
    saveDraft();
    status.textContent='My colours restored.';
  };
  byId('petReset').onclick=()=>selectPreset(colours[0]);
  setOpen(location.hash==='#chumbii-colours');
  update();
}
