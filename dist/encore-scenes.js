// Shared by the show and the single-scene player.
export const encore=[
 {key:'nightshift',title:'Night Shift',
  hint:'Steer left or right to turn at the next junction. Hold to charge. Lift to launch.',
  tip:'Climb or dive with a drag or the arrow keys. Catch two gates in a row to open the wings. A third spreads them fully.',
  accent:'#71f8ed',shade:'#12383f'},
 {key:'papersun',title:'Paper Sun',
  hint:'Drag to lead the crane and scatter blossoms. Tap the sun to change the hour.',
  tip:'Tilt to shift the layers of paper or add a beat to lift the wings.',
  accent:'#ffb083',shade:'#4c2631'},
 {key:'quicksilver',title:'Quicksilver',
  hint:'Pull a drop away. Flick to split the pool. Hold still to grow a crown.',
  tip:'Draw a wide circle to spin a ring of silver. Tap open ground for a wave. Tilt or add a beat to move the drops.',
  accent:'#b2bdff',shade:'#382348'}
].map(piece=>({...piece,src:'encore.html?stage=1&demo=1&scene='+piece.key,link:'encore.html?scene='+piece.key}));
