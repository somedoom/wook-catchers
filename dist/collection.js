import {encore} from './encore-scenes.js';
import {materials,materialNotes,shelfIds} from './visuals.js';
import {liveModes,visibleModes,FREE_PLAY} from './touch-controls.js';

// Use stable IDs for sharing a lens. The shelf remains the single source of
// what can be painted. Each effect has a suggested starting brush.
const pair={0:20,4:4,13:5,14:13,3:5,6:6,7:19,9:6,5:4,15:10,16:13,20:18};
const tips={
 0:'Draw near the rim to turn the mirrors.',
 4:'Paint the outer petals. Add a stroke near the centre.',
 13:'Sweep sideways to light the facets. Drag up to change their depth.',
 14:'Circle the rim to send a flare through the rays.',
 3:'Stir off centre and let go to watch the ink curl back.',
 6:'Hold to lift a molten plume. Drag through it to split the flow.',
 7:'Drag through one tile to paint its reflections.',
 9:'Draw across the top. Watch the paint break into falling grains.',
 5:'Tap to scatter the iris. Drag to guide its gaze.',
 15:'Hold to focus the lens. Drag to tilt the glass.',
 16:'Touch to open the pupil. Lift to narrow it again.',
 20:'Draw to release moon jellies. Pull a current through their arms.'
};
function materialHint(id){
 // The showcase has no tempo or palette controls. Keep these hints playable
 // in the circle and leave the extra controls on the full paint desk.
 if(id===18)return 'Tap to release a jelly. Drag to guide the current through its arms.';
 if(id===19)return 'Drag to release a school. Sweep back through the fish to scatter them.';
 return materialNotes[id];
}
function painting(key,title,hint,material,mode){
 const params='material='+material+'&mode='+mode+(key==='free'?'&reef=1':'');
 return {key,title,hint,material,mode,src:'./?stage=1&demo=1&'+params,link:'./?study=1&'+params};
}
const scenes=[
 ...encore,
 {key:'chumbii',title:'Chumbii',hint:'Tap the water to call him. Circle to roll. Double-tap his bell for a rainbow.',src:'./?stage=1#chumbii',link:'./#chumbii'},
 {key:'orbit',title:'Orbit Explorer',hint:'Catch a planet and release it into orbit. Draw a circle in open space.',src:'orbit.html?stage=1',link:'orbit.html'},
 {key:'navi',title:'Navi',hint:'Hold to draw her close. Double-tap either side to see her roll.',src:'lights.html?stage=1',link:'lights.html'},
 {key:'ouroboros',title:'Ouroboros',hint:'Tap the serpent’s head to play. Steer toward the fruit.',src:'ouroboros.html?stage=1',link:'ouroboros.html'}
];
const extra=document.getElementById('local-scenes');
if(extra){
 for(const scene of JSON.parse(extra.textContent)){
  const i=scenes.findIndex(item=>item.key===scene.key);
  if(i<0)scenes.push(scene);else scenes[i]=scene;
 }
}
export const shelves=[
 {name:'Scenes',items:scenes},
 {name:'Materials',items:shelfIds.map(i=>painting(materials[i][1],materials[i][0],materialHint(i),i,FREE_PLAY))},
 {name:'Effects',items:visibleModes.map(i=>painting(i===6?'lamp':liveModes[i].playback,liveModes[i].name,tips[i],pair[i],i))}
];
export const collection=shelves.flatMap(s=>s.items);
