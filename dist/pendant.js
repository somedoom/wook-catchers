import {pigments, rotatePigment} from './chumbii-palette.js';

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
let preset;
byId('sendPet').onclick = () => {
  const editor = byId('petEditor');
  const angle = Number(editor.dataset.hue);
  preset = 'CHUM1 ' + String(angle).padStart(3,'0') + ' ' + seed;
  const palette = byId('presetPalette');
  palette.textContent = angle ? 'Palette · ' + angle + '°' : 'Original palette';
  for (const tissue of ['crown','rim','fold','underside']) {
    const swatch = document.createElement('i');
    swatch.style.background = 'color(srgb-linear ' + rotatePigment(pigments[tissue], angle, tissue).join(' ') + ')';
    palette.append(swatch);
  }
  const selection = byId('petPresets').querySelector('[value='+editor.dataset.preset+']');
  const custom = byId('petEditor').dataset.custom === 'true';
  const note = byId('presetHueNote');
  note.hidden = selection.value === 'aurelia' && !custom;
  note.textContent = custom
    ? 'Part colours stay in Studio. The pendant uses the single base hue shown above.'
    : selection.textContent + ' is a Studio palette. The pendant uses the single hue previewed here.';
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
async function expectLine(reader, expected) {
  const timer = setTimeout(() => reader.cancel().catch(() => {}), 5000);
  try {
    let line = '';
    while (true) {
      const {value, done} = await reader.read();
      if (done || value.length + line.length > 64) return false;
      line += new TextDecoder().decode(value);
      if (line.includes('\n')) return line === expected+'\n' || line === expected+'\r\n';
    }
  } finally { clearTimeout(timer); }
}

usb.onclick = async () => {
  const controls = panel.querySelectorAll('button');
  controls.forEach(b => b.disabled = true);
  panel.oncancel = event => event.preventDefault();
  let port, reader, writer;
  try {
    port = await navigator.serial.requestPort();
    status.textContent = 'Waiting for the Chumbii receiver…';
    await port.open({baudRate:115200});
    reader = port.readable.getReader();
    if (!await expectLine(reader, 'READY CHUM1')) {
      status.textContent = 'No compatible receiver detected. Nothing sent.';
      return;
    }
    writer = port.writable.getWriter();
    status.textContent = 'Sending preset…';
    const timeout = setTimeout(() => writer.abort().catch(() => {}), 5000);
    try { await writer.write(new TextEncoder().encode(preset+'\n')); }
    finally { clearTimeout(timeout); }
    status.textContent = await expectLine(reader, 'SAVED '+preset)
      ? 'Pendant confirmed the saved preset.' : 'Save unconfirmed. Check the pendant and retry.';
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
