// Shared by Studio's controls and the Touchback guide. Keep live modes in .bin ID order.
export const foldCounts = [4, 6, 8, 10, 12, 16];
export const defaultFolds = 10;
export const eyeGesture = 'Tap to wince · drag to guide gaze';
export const FREE_PLAY = 20;
export const modesPerBank = 5;
export const liveBanks = ['Studio', 'Motion', 'Light', 'Eyes'];
export const liveModes = [
 {name:'Kaleidoscope', folds:true, instructions:'Draw a stroke to repeat it around the center. Sweep along the rim to twist the pattern. Change Folds to vary the repeats.'},
 {name:'Oil paint', hint:'Drag to smear', instructions:'Drag through existing paint to pull and smear it in the direction of the stroke.'},
 {name:'Ripple pool', hint:'Tap for ripples', instructions:'Tap to send rings outward. Drag to launch a trail of ripples as you paint.'},
 {name:'Vortex', hint:'Stir to swirl', instructions:'Press or drag off-center to pull the swirl toward your touch. Release and the center drifts back.'},
 {name:'Prism bloom', hint:'Paint petals', instructions:'Paint to reveal repeating petals. Hold farther from the center to open the bloom wider.'},
 {name:'Particle iris', playback:'iris', instructions:'Tap to scatter nearby grains and make the eye wince. Drag to steer its gaze. Adjust Iris scatter in Touch tuning.'},
 {name:'Lava lamp', hint:'Float wax', instructions:'Tap or brush to reveal rising lobes and make the painted layer undulate. Try Lava to add rising droplets.'},
 {name:'Mirror tiles', hint:'Mirror a stroke', instructions:'Draw in one part of the screen to see reflected copies of the stroke in the tiles.'},
 {name:'Neon weave', hint:'Weave threads', instructions:'Drag across the woven field to reveal bright threads. The pattern bends the deposited paint along alternating directions.'},
 {name:'Pixel melt', hint:'Melt pixels', instructions:'Place a material or switch here with paint on the screen. Its texture breaks into coloured blocks that drip down and pool along the rim.'},
 {name:'Aurora', hint:'Lift a ribbon', instructions:'Drag up or down to lift the curtains near your finger. Move sideways to bend their light.'},
 {name:'Spiral shell', hint:'Curl a spiral', instructions:'Drag sideways to wind the shell tighter or looser. Drag vertically to turn the chambers and shift their colour.'},
 {name:'Moire silk', hint:'Comb the silk', instructions:'Draw across the field to reveal overlapping strands and moving interference bands.'},
 {name:'Crystal cave', folds:true, instructions:'Drag sideways to sweep light across the facets. Drag vertically to change crystal depth. Folds sets the number of repeats.'},
 {name:'Solar flare', hint:'Fan the flare', instructions:'Start off-center and drag around the disc to steer the hot spots as you paint.'},
 {name:'Glass eye', playback:'glass', instructions:'Tap to make the eye wince. Drag to steer the lens. The round pupil opens slightly while pressed.'},
 {name:'Feline gaze', playback:'feline', instructions:'Tap to make the eye wince. Drag to guide its gaze. Hold to widen the slit pupil and lift to relax it.'},
 {name:'Compound eye', playback:'compound', instructions:'Tap to blink the whole array. Drag to aim the little lenses together.'},
 {name:'Stardust eye', playback:'stardust', instructions:'Tap to scatter nearby dust and make the eye wince. Drag to steer its gaze.'},
 {name:'Oracle eye', playback:'oracle', instructions:'Tap to make the center eye wince. Drag to guide its gaze while the surrounding rings rotate.'},
 {name:'Free play', instructions:'Tap, drag, or hold to work the selected material in the unfolded canvas. Try holding Honey spoon to pour a thread, or sweep through Soap bubbles to push them.'}
];

export const rippleHoldDelay = 300;
export const irisHoldDelay = 250;
export const touchTuning = [
 {id:'waveStrength', name:'Ripple strength', min:25, max:200, initial:100, instructions:'Changes the intensity of Playback touch → Ripple, including rings, wakes, and swells.'},
 {id:'irisScatter', name:'Iris scatter', min:0, max:200, initial:100, instructions:'Changes how far the grains scatter in live Particle iris.'}
];

export const playbackModes = {
 ripple: {
  name:'Ripple',
  hint:'Tap for a sharp ring. Double-tap for a splash, drag for a wake, or hold to build a swell and lift to release it.',
  tap:'Lift quickly for a sharp ring. Double-tap nearby for a larger splash followed by a second ring.',
  drag:'Drag in any direction to leave a wake.',
  hold:`Hold still to build a swell and send out drips. Lift after at least ${rippleHoldDelay} ms to launch a broader wave.`
 },
 kaleidoscope: {
  name:'Kaleidoscope',
  hint:'Tap to bloom. Drag toward or away from the center to shape it. Circle the rim to spin and flip it.',
  tap:'Tap to open the pattern briefly. Double-tap for a stronger bloom.',
  drag:'Start inside the rim and drag out to open the petals or in to gather them. Start near the rim and circle to rotate and flip the mirrors.',
  hold:'Hold still to sustain the bloom. Lift to let the motion settle. Changing Folds keeps the new symmetry applied between touches.'
 },
 color: {
  name:'Color flow',
  hint:'Tap to send out color, drag to steer the hue, or hold to spread it.',
  tap:'Tap to send out a band of colour. Double-tap for a stronger band.',
  drag:'Drag to leave a colour wake. Move left or right to steer the hue.',
  hold:'Pause in place to send out more colour. Lift and the wake fades into the loop.'
 },
 iris: {
  name:'Particle Iris',
  hint:'Tap to scatter the grains. Hold to draw them toward your finger, then lift to let them settle.',
  tap:`Lift within ${irisHoldDelay} ms to scatter the bright grains near your touch.`,
  drag:'Keep pressing as you move to steer the pull.',
  hold:`After ${irisHoldDelay} ms, nearby bright grains start moving toward your touch. Lift to let them spring back toward their places in the moving loop.`
 },
 glass: {
  name:'Glass eye',hint:'Tap to wince, hold to magnify the iris, or drag to guide its gaze.',
  tap:'The lids close briefly and the eye glances toward the contact.',hold:'Hold to magnify the central lens.',drag:'Guide the gaze across the glass.'
 },
 feline: {
  name:'Feline gaze',hint:'Tap to flinch, hold to dilate the slit, or drag to track your finger.',
  tap:'The lids flinch at contact.',hold:'Hold to widen the slit pupil. Lift to let it narrow.',drag:'Steer the gaze while the recording plays.'
 },
 compound: {
  name:'Compound eye',hint:'Tap to flash the facets, hold to magnify, or drag to aim the lenses.',
  tap:'A flash travels outward from the tapped facet.',hold:'Each small lens magnifies its contents.',drag:'Move the view inside each facet in the direction of the drag.'
 },
 stardust: {
  name:'Stardust eye',hint:'Tap for a twinkle, hold to swirl the dust, or drag to stream it.',
  tap:'A wave of light catches grains around the contact.',hold:'Dust swirls around the held point.',drag:'Pull a stream of grains along your stroke.'
 },
 oracle: {
  name:'Oracle eye',hint:'Tap to pulse the seals, hold to rock the rings, or drag to turn them.',
  tap:'A pulse of light and motion travels over the seals.',hold:'The concentric bands rock in opposing directions.',drag:'Turn the outer rings while the central eye stays in place.'
 },
 eye: {
  name:'Eye reaction',
  hint:'Tap to wince and glance toward the touch. Drag to guide the gaze. Hold on a feline eye to widen its pupil, then lift to relax it.',
  tap:'Touch down to make the eye wince and glance toward your touch.',
  drag:'Drag to guide its gaze.',
  hold:'While a recorded Feline gaze eye is on screen, hold to widen its slit. After lifting, the gaze lingers briefly and the eye relaxes.'
 },
 glass: {
  name:'Glass eye',
  hint:'Tap to blink. Drag to aim the gaze. Hold to magnify the center of the eye.',
  tap:'Touch down for a blink and a glance toward the touch.',
  drag:'Drag to guide where the eye looks.',
  hold:'Hold to magnify the center of the eye. Lift to let the lens relax.'
 },
 feline: {
  name:'Feline gaze',
  hint:'Tap to wince. Drag to guide the gaze. Hold to widen the slit.',
  tap:'Touch down to make the eye wince and look toward your touch.',
  drag:'Drag to guide the gaze.',
  hold:'Hold to widen the slit pupil. Lift and it eases back while the gaze lingers briefly.'
 },
 compound: {
  name:'Compound eye',
  hint:'Tap for a wave of lens glints. Drag to aim the lenses. Hold to expand them.',
  tap:'Lift quickly to send a wave of glints through the lenses from the touch point.',
  drag:'Drag to aim the individual lenses together.',
  hold:'Hold still to expand the lenses. Lift to let them settle.'
 },
 stardust: {
  name:'Stardust eye',
  hint:'Tap for a pulse of starlight. Drag to stream the dust. Hold to make it orbit your touch.',
  tap:'Lift quickly to send a ring of starlight outward from the touch point.',
  drag:'Drag to stream nearby dust in the direction of your stroke.',
  hold:'Hold still to make dust orbit your touch. Lift to let it settle.'
 },
 oracle: {
  name:'Oracle eye',
  hint:'Tap to pulse the rings. Drag to spin them. Hold to rock them back and forth.',
  tap:'Lift quickly to send a bright pulse through the rings and twist them briefly.',
  drag:'Drag to spin the rings around the eye.',
  hold:'Hold still to rock the rings back and forth. Lift to let them settle.'
 },
 ambient: {
  name:'Ambient',
  hint:'Play the loop as recorded.',
  tap:'The loop keeps playing through taps, drags and holds.'
 }
};
