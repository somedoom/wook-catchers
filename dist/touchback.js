import {FREE_PLAY, foldCounts, liveBanks, liveModes, visibleModes, playbackModes, touchTuning} from './touch-controls.js';
import {materials, materialNotes, shelfIds} from './visuals.js';

function element(tag, text) {
 const node = document.createElement(tag);
 if (text) node.textContent = text;
 return node;
}

function definition(list, term, description) {
 const entry = element('div');
 entry.append(element('dt', term), element('dd', description));
 list.append(entry);
}

const playback = document.getElementById('playbackModes');
for (const id of visibleModes) {
 const {name, playback: key} = liveModes[id];
 const {tap, drag, hold} = playbackModes[key];
 const card = element('article');
 const title = element('h3', name);
 const image = document.createElement('img');
 image.alt = '';
 image.src = id === FREE_PLAY ? 'assets/paint-desk/palette.png' : 'assets/effects/'+id+'.webp';
 title.prepend(image);
 card.append(title);
 if (drag && hold) {
  const gestures = element('dl');
  definition(gestures, 'Tap', tap);
  definition(gestures, 'Drag', drag);
  definition(gestures, 'Hold and release', hold);
  card.append(gestures);
 } else {
  card.append(element('p', tap));
 }
 playback.append(card);
}

const live = document.getElementById('liveModes');
live.append(element('h3', liveModes[FREE_PLAY].name), element('p', liveModes[FREE_PLAY].instructions));
liveBanks.forEach(({name:bank, ids}) => {
 const list = element('dl');
 list.className = 'touch-list';
 for (const id of ids) {
  const {name, instructions} = liveModes[id];
  definition(list, name, instructions);
 }
 live.append(element('h3', bank), list);
});

const tuning = document.getElementById('tuningControls');
for (const {name, min, max, initial, instructions} of touchTuning) {
 definition(tuning, name, `${instructions} Range ${min}–${max}%, with a default of ${initial}%.`);
}
const foldedModes = liveModes.filter(mode => mode.folds).map(mode => mode.name);
definition(tuning, 'Folds', `Set symmetry to ${foldCounts.join(', ')} repeats. Available in live ${foldedModes.join(' and ')} and in Kaleidoscope playback.`);

const materialGestures = document.getElementById('materialGestures');
shelfIds.forEach(id => definition(materialGestures, materials[id][0], materialNotes[id]));

document.getElementById('findMode').addEventListener('input', event => {
 const term = event.target.value.toLowerCase().trim();
 let count = 0;
 for (const card of playback.children) {
  card.hidden = !card.querySelector('h3').textContent.toLowerCase().includes(term);
  if (!card.hidden) count++;
 }
 document.getElementById('noMode').hidden = count > 0;
});
