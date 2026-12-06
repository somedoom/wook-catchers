// Only the ordered swatches are saved. Each stroke retains its own colour clock.
const key='wook.studio.palettes.v1';
export function paletteLibrary(editor,custom,load){
  const form=document.createElement('form'),library=document.createElement('details');
  form.className='save-palette';
  form.innerHTML='<input aria-label="Palette name" placeholder="Palette name" maxlength="40" required><button>Save palette</button>';
  editor.append(form);
  library.className='saved-palettes';
  library.innerHTML='<summary></summary><div></div>';
  const status=document.createElement('span');
  status.className='palette-status';status.setAttribute('role','status');
  editor.after(library,status);
  const name=form.querySelector('input'),list=library.lastElementChild;
  function read(){
    const entries=JSON.parse(localStorage.getItem(key)||'[]');
    return entries.filter(p=>typeof p?.name==='string'&&Array.isArray(p.colours)&&
      p.colours.length>=2&&p.colours.length<=8&&p.colours.every(c=>/^#[0-9a-f]{6}$/i.test(c)));
  }
  function refresh(){
    try{
      const entries=read();list.replaceChildren();
      library.hidden=!entries.length;
      library.firstElementChild.textContent='Saved palettes ('+entries.length+')';
      for(const p of entries){
        const row=document.createElement('div'),use=document.createElement('button'),remove=document.createElement('button');
        const strip=document.createElement('span');
        for(const c of p.colours){
          const chip=document.createElement('i');chip.style.background=c;strip.append(chip);
        }
        use.append(strip,p.name);use.title='Load '+p.name;
        use.onclick=()=>{load(p.colours);name.value=p.name;status.textContent='Loaded '+p.name;};
        remove.textContent='×';remove.setAttribute('aria-label','Delete palette '+p.name);
        remove.onclick=()=>change(p.name,true);
        row.append(use,remove);list.append(row);
      }
    }catch{
      library.hidden=true;status.textContent='Saved palettes are unavailable in this browser.';
    }
  }
  function change(label,deleting){
    try{
      const entries=read(),index=entries.findIndex(p=>p.name.toLowerCase()===label.toLowerCase());
      if(index>=0&&!confirm((deleting?'Delete':'Replace')+' “'+entries[index].name+'” in this browser?'))return;
      if(index>=0)entries.splice(index,1);
      if(!deleting)entries.unshift({name:label,colours:[...custom]});
      localStorage.setItem(key,JSON.stringify(entries));
      name.value='';refresh();library.open=true;
      status.textContent=deleting?'Palette deleted.':'Saved in this browser.';
    }catch{status.textContent='Couldn’t update palettes. Check browser storage permissions or space.';}
  }
  form.onsubmit=e=>{e.preventDefault();if(name.value.trim())change(name.value.trim(),false);else name.focus();};
  window.addEventListener('storage',e=>{if(!e.key||e.key===key)refresh();});
  refresh();
}
