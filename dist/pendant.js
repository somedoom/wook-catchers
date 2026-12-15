import {parts} from './chumbii-colours.js';

const byId = id => document.getElementById(id);
const panel = byId('presetPanel'), status = byId('sendStatus'), usb = byId('sendUSB');
const supported = !!navigator.serial;
const initial = supported ? 'Connect the pendant and select its USB port.' : 'USB unavailable here. Use desktop Chrome or download the preset.';
usb.disabled = !supported;

function swimSeed() {
  const key = 'wook-pendant-seed';
  const seed = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0');
  try {
    const saved = localStorage.getItem(key);
    if (/^[0-9a-f]{8}$/.test(saved)) return saved;
    localStorage.setItem(key, seed);
  } catch { /* Keep a session seed when storage is disabled. */ }
  return seed;
}

const seed = swimSeed();
// CRC-16/CCITT-FALSE over the ASCII record up to the last colour.
function checksum(text){
  let crc=0xffff;
  for(const c of text){
    crc^=c.charCodeAt(0)<<8;
    for(let b=0;b<8;b++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;
  }
  return crc.toString(16).padStart(4,'0');
}

let preset, legacy;
const fallback=byId('sendLegacy');
byId('sendPet').onclick = () => {
  const editor = byId('petEditor');
  const angle = editor.dataset.hue.padStart(3,'0');
  legacy = 'CHUM1 '+angle+' '+seed;
  const palette = byId('presetPalette');
  palette.replaceChildren();
  const fields=parts.map(({id,name})=>{
    // Read the final rendered colours, including unsaved edits and presets.
    const hex=byId('pet-'+id).getAttribute('aria-valuetext');
    const chip=document.createElement('span'), ink=document.createElement('i');
    chip.title=name+' '+hex;
    ink.style.backgroundColor=hex;
    chip.append(ink,name);
    palette.append(chip);
    return hex.slice(1);
  });
  const record='CHUM2 '+angle+' '+seed+' '+fields.join(' ');
  preset=record+' '+checksum(record);
  fallback.hidden=true;
  status.textContent = initial;
  panel.showModal();
};

byId('savePet').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([preset+'\n'], {type:'application/octet-stream'}));
  a.download = 'chumbii.preset';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  status.textContent = 'Download requested. The pendant has not been updated.';
};

// Listen first. An unrelated serial device must never receive a preset.
async function readLine(reader) {
  const timer = setTimeout(() => reader.cancel().catch(() => {}), 5000);
  try {
    let line = '';
    while (true) {
      const {value, done} = await reader.read();
      if (done || value.length + line.length > 80) return false;
      line += new TextDecoder().decode(value);
      if (line.includes('\n')) return /^[ -~]+\r?\n$/.test(line) ? line.trimEnd() : null;
    }
  } finally { clearTimeout(timer); }
}

usb.onclick=()=>transfer(false);
fallback.onclick=()=>transfer(true);
async function transfer(singleHue) {
  const controls = panel.querySelectorAll('button');
  controls.forEach(b => b.disabled = true);
  panel.oncancel = event => event.preventDefault();
  let port, reader, writer;
  try {
    port = await navigator.serial.requestPort();
    status.textContent = 'Waiting for the Chumbii receiver…';
    await port.open({baudRate:115200});
    reader = port.readable.getReader();
    const hello=await readLine(reader);
    if(hello==='READY CHUM1' && !singleHue){
      fallback.textContent='Send base hue only ('+Number(legacy.slice(6,9))+'°)';
      fallback.hidden=false;
      status.textContent='This firmware only supports one hue. Update with Chumbii selected to send all five colours. Nothing sent.';
      return;
    }
    fallback.hidden=true;
    if(hello==='READY LOOP1'){
      status.textContent='This kit has no Chumbii. Select Chumbii in Download firmware and update the pendant. Nothing sent.';
      return;
    }
    if(hello!==(singleHue?'READY CHUM1':'READY CHUM2')) {
      status.textContent = 'No compatible receiver detected. Nothing sent.';
      return;
    }
    const record=singleHue?legacy:preset;
    writer = port.writable.getWriter();
    status.textContent = 'Sending preset…';
    const timeout = setTimeout(() => writer.abort().catch(() => {}), 5000);
    try { await writer.write(new TextEncoder().encode(record+'\n')); }
    finally { clearTimeout(timeout); }
    status.textContent = (await readLine(reader))==='SAVED '+record
      ? (singleHue?'Base hue saved. The five part colours were not sent.':'Pendant confirmed all five colours.') : 'Save unconfirmed. Check the pendant and retry.';
  } catch (error) {
    status.textContent = error.name === 'NotFoundError' ? 'No port selected.' : 'USB transfer incomplete. Check the connection and try again.';
  } finally {
    reader?.releaseLock();
    writer?.releaseLock();
    if (port) await port.close().catch(() => {});
    panel.oncancel = null;
    controls.forEach(b => b.disabled = false);
  }
};
