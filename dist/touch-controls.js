// Shared by Studio's controls and the Touchback guide. Keep live modes in .bin ID order.
export const foldCounts = [4, 6, 8, 10, 12, 16];
export const defaultFolds = 10;
export const mirrorGrids = [1, 2, 3, 4, 5, 6];
export const defaultGrid = 2;
export const FREE_PLAY = 20;
// Only the shelves are curated. Array positions below remain the recorded IDs.
export const liveBanks = [
 {name:'Studio', ids:[0,4,13,14]},
 {name:'Motion', ids:[3,6,7,9]},
 {name:'Eyes', ids:[5,15,16]}
];
export const visibleModes = [...liveBanks.flatMap(bank=>bank.ids), FREE_PLAY];
export const liveModes = [
 {name:'Kaleidoscope', playback:'kaleidoscope', hint:'Sweep the rim to twist the mirrors', folds:true, instructions:'Every stroke moves through the mirrors. Choose 4 folds to see more of each shape, or raise Folds for a tighter pattern. Sweep the rim to twist it.'},
 {name:'Oil paint', playback:'oil', hint:'Drag to smear', instructions:'Drag through existing paint to pull and smear it in the direction of the stroke.'},
 {name:'Ripple pool', playback:'ripple', hint:'Tap for ripples', instructions:'Tap to send rings outward. Drag to launch a trail of ripples as you paint.'},
 {name:'Vortex', playback:'vortex', hint:'Hold off centre · drag to steer the swirl', instructions:'Press or drag off-center to pull the swirl toward your touch. Release and the center drifts back.'},
 {name:'Prism bloom', playback:'bloom', hint:'Paint petals · capture to build rings', instructions:'During capture, petals shrink toward the centre. Paint again as space opens to add a fresh ring, or keep drawing to build several layers. Stop locks the final arrangement. Replay repeats the recorded growth.'},
 {name:'Particle iris', playback:'iris', hint:'Tap to scatter · drag to steer', instructions:'Tap to scatter nearby grains and make the eye wince. Drag to steer its gaze. Adjust Iris scatter in Touch tuning.'},
 {name:'Lava lamp', playback:'lava', hint:'Hold to lift a plume · drag to stretch', instructions:'Heat lifts the centre and cooler lobes sink at the sides. Hold to pull a plume upward or drag to stretch it. Try Lava for soft, glowing wax.'},
 {name:'Mirror tiles', playback:'tiles', hint:'Draw in one tile to fill the grid', instructions:'Choose Mirrors below the display before or during capture. Each tile reflects its neighbours. Changing the grid keeps your paint and records the new layout.'},
 {name:'Neon weave', playback:'weave', hint:'Weave threads', instructions:'Drag to weave the material into crossing threads.'},
 {name:'Pixel melt', playback:'melt', hint:'Paint a trail and watch the blocks fall', instructions:'Place a material or switch here with paint on the screen. Its texture breaks into coloured blocks that drip down and pool along the rim.'},
 {name:'Aurora', playback:'aurora', hint:'Lift a ribbon', instructions:'Drag up or down to lift the curtains near your finger. Move sideways to bend their light.'},
 {name:'Spiral shell', playback:'shell', hint:'Curl a spiral', instructions:'Drag sideways to wind the shell tighter or looser. Drag vertically to turn the chambers and bend the stroke.'},
 {name:'Moire silk', playback:'silk', hint:'Comb the silk', instructions:'Draw to ripple the material into overlapping strands.'},
 {name:'Crystal cave', playback:'crystal', hint:'Sweep for light · drag up or down for depth', folds:true, instructions:'Drag sideways to sweep light across the facets. Drag vertically to change crystal depth. Folds sets the number of repeats.'},
 {name:'Solar flare', playback:'solar', hint:'Circle the rim to steer the flare', instructions:'Start off-center and drag around the disc to steer the hot spots as you paint.'},
 {name:'Glass eye', playback:'glass', hint:'Drag to tilt · hold to focus', instructions:'Tap to make the eye wince. Drag to steer the lens. Hold to magnify the paint under the curved glass. Release to ease back into focus.'},
 {name:'Feline gaze', playback:'feline', hint:'Tap to flinch · hold to dilate', instructions:'Tap to make the eye wince. Drag to guide its gaze. Hold to widen the slit pupil and lift to relax it.'},
 {name:'Compound eye', playback:'compound', instructions:'Tap to blink the whole array. Drag to aim the little lenses together.'},
 {name:'Stardust eye', playback:'stardust', instructions:'Tap to scatter nearby dust and make the eye wince. Drag to steer its gaze.'},
 {name:'Oracle eye', playback:'oracle', instructions:'Tap to make the center eye wince. Drag to guide its gaze while the surrounding rings rotate.'},
 {name:'Free play', playback:'free', instructions:'Tap, drag, or hold to work the selected material in the unfolded canvas. Draw a school of Koi through Anemones to watch their arms bend in the wake.'}
];

export const rippleHoldDelay = 300;
export const irisHoldDelay = 250;
export const touchTuning = [
 {id:'irisScatter', name:'Iris scatter', min:0, max:200, initial:100, instructions:'Changes how far the grains scatter in live Particle iris.'}
];

export const playbackModes = {
 ripple: {
  tap:'Lift quickly for a sharp ring. Double-tap nearby for a larger splash followed by a second ring.',
  drag:'Drag in any direction to leave a wake.',
  hold:`Hold still to build a swell and send out drips. Lift after at least ${rippleHoldDelay} ms to launch a broader wave.`
 },
 kaleidoscope: {
  tap:'Tap to open the pattern briefly. Double-tap for a stronger bloom.',
  drag:'Start inside the rim and drag out to open the petals or in to gather them. Start near the rim and circle to rotate and flip the mirrors.',
  hold:'Hold still to sustain the bloom. Lift to let the motion settle. Changing Folds keeps the new symmetry applied between touches.'
 },
 iris: {
  tap:`Lift within ${irisHoldDelay} ms to scatter the bright grains near your touch.`,
  drag:'Keep pressing as you move to steer the pull.',
  hold:`After ${irisHoldDelay} ms, nearby bright grains start moving toward your touch. Lift to let them spring back toward their places in the moving loop.`
 },
 glass: {
  tap:'Touch down for a blink and a glance toward the touch.',
  drag:'Drag to guide where the eye looks.',
  hold:'Hold to magnify the center of the eye. Lift to let the lens relax.'
 },
 feline: {
  tap:'Trigger a quick flinch and a sharp glance toward your touch.',
  drag:'Move to make the slit track your finger closely.',
  hold:'Hold to widen the slit pupil. Lift and it eases back while the gaze lingers briefly.'
 },
 compound: {
  tap:'Lift quickly to expand and release each lens in a wave.',
  drag:'Drag to aim the individual lenses together.',
  hold:'Hold still to expand the lenses. Lift to let them settle.'
 },
 stardust: {
  tap:'Lift quickly to push the grains outward in a ring.',
  drag:'Drag to stream nearby dust in the direction of your stroke.',
  hold:'Hold still to make dust orbit your touch. Lift to let it settle.'
 },
 oracle: {
  tap:'Lift quickly to send a bright pulse through the rings and twist them briefly.',
  drag:'Drag to spin the rings around the eye.',
  hold:'Hold still to rock the rings back and forth. Lift to let them settle.'
 },
 oil: {
  tap:'Press a dab into a short brush mark.',
  hold:'Spread the paint under your finger.',
  drag:'Pull bristled streaks along your stroke.'
 },
 vortex: {
  tap:'Spin a small eddy.',
  hold:'Wind the material around your finger.',
  drag:'Steer the whirlpool and reverse its spin.'
 },
 bloom: {
  tap:'Open a fan of petals.',
  hold:'Unfurl the nested petals.',
  drag:'Circle to turn the bloom or pull vertically to twist the rings.'
 },
 lava: {
  tap:'Pop a lobe upward.',
  hold:'Lift a swaying bubble of material.',
  drag:'Guide the rising lobe.'
 },
 tiles: {
  tap:'Bounce matching reflections across the recorded grid.',
  hold:'Magnify the matching patch in each tile.',
  drag:'Move a patch under your finger. Its neighbours follow in mirrored directions, even when you cross a tile edge.'
 },
 weave: {
  tap:'Pluck the crossing threads.',
  hold:'Part alternating strands.',
  drag:'Pull the horizontal and vertical threads.'
 },
 melt: {
  tap:'Knock a few blocks down.',
  hold:'Melt a column into staggered drops.',
  drag:'Sweep the falling blocks across the grid.'
 },
 aurora: {
  tap:'Send two waves along the curtain.',
  hold:'Raise a swaying arch.',
  drag:'Sweep sideways or pull the ribbons up and down.'
 },
 shell: {
  tap:'Send a pulse inward.',
  hold:'Tighten the coil.',
  drag:'Circle to wind the shell or pull down to expand it.'
 },
 silk: {
  tap:'Shake a diagonal fold.',
  hold:'Set the pleats flowing.',
  drag:'Comb the folds along your stroke.'
 },
 crystal: {
  tap:'Send a strike between facets.',
  hold:'Grow nearby tips inward.',
  drag:'Turn the facets or drag vertically to change their depth.'
 },
 solar: {
  tap:'Launch a fan of rays.',
  hold:'Sustain a flare toward your finger.',
  drag:'Arc around the rim to sweep the rays.'
 },
 free: {
  tap:'Nudge the material outward.',
  hold:'Gather material around your finger.',
  drag:'Push and stretch the material directly.'
 },
};
