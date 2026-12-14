# Wook Studio simulation review

The pendant preview has a 240 × 240 pixel canvas. A material retains its own state when the artist switches modes. The table records which reference informed each design decision and where the studio uses an approximation.

## Plasma and Moss gel

The [Institute for Plasma Research demonstration](https://www.ipr.res.in/outreach/documents/Science%20kit%20english%20booklet.pdf#page=7) informed the violet channels and pink tips. This is a stylised brush with moving, branching curves between simulated charges. The [University of Auckland moss photographs](https://www.nzplants.auckland.ac.nz/en/about/mosses/reproduction/the-sporophyte.html) informed the low leafy cushion and taller capsule stalks. The gel, spring recoil and glow on contact are artistic choices.

## Anemones and lava

The eight stylised forms adapt the disc, tentacle density and markings from the [Singapore shore comparison](https://www.wildsingapore.com/wildfacts/cnidaria/actiniaria/cfbiglong.htm), [tiger](https://www.wildsingapore.com/wildfacts/cnidaria/actiniaria/tiger.htm), [corkscrew](https://wildsingapore.com/wildfacts/cnidaria/actiniaria/doreensis.htm), [carpet](https://www.wildsingapore.com/wildfacts/cnidaria/actiniaria/haddoni.htm), [rock flower](https://sta.uwi.edu/fst/lifesciences/sites/default/files/lifesciences/documents/ogatt/Phymanthus_crucifer%20-%20Red%20Beaded%20Anemone.pdf), [giant green](https://www.aquariumofpacific.org/onlinelearningcenter/species/green_sea_anemone), [plumose](https://publications.gc.ca/collections/collection_2025/mpo-dfo/fs97-6/Fs97-6-3740-eng.pdf#page=122) and [Red Sea identification photographs](https://link.springer.com/article/10.1186/s41200-021-00216-6). Local spring motion and contact glow exaggerate touch at pendant scale.

The [Kīlauea field guide](https://www.soest.hawaii.edu/earthsciences_archive/resources/docs/Field_Guide_2025_chapman.pdf#page=20) informed the incandescent seams in the cooling surface. Lava lamp uses a separate wax treatment and a recirculating flow.

## Koi coats

The [ZNA Northwest identification guide](https://nwkg.org/koi-identification/) and [Japan Koi Malaysia variety guide](https://japankoimalaysia.com/varieties/) informed the placement of head marks, dark saddles, dorsal scales and reticulation. The simulator draws each fish procedurally at pendant scale.

| Studio feature | Decision and behaviour | Reference |
| --- | --- | --- |
| Ripple pool and Vortex | Propagate taps through a damped height field with a reflecting circular boundary. Use its slope to push material. Stirring sets the direction of a Lamb–Oseen vortex, whose angular speed varies across the dish. | [Evan Wallace’s water solver](https://github.com/evanw/webgl-water/blob/master/water.js) · [Vortex velocity profiles](https://doi.org/10.1007/s00348-012-1435-9) |
| Slime | Let stretched bonds acquire a longer resting length above their yield strain. This adapts the spring model to a small particle budget. | [Clavet, Beaudoin and Poulin](https://diglib.eg.org/server/api/core/bitstreams/fbe12062-dca1-427c-ba8a-ec78222cec40/content) |
| Ink and honey | Ink transports dye and its RGB components through a projected velocity field. Honey retains cohesive particles and a continuous density surface so a pour can neck and pool. | [GPU Gems fluid transport](https://developer.nvidia.com/gpugems/gpugems/part-vi-beyond-triangles/chapter-38-fast-fluid-dynamics-simulation-gpu) · [Viscoelastic particles](https://diglib.eg.org/server/api/core/bitstreams/fbe12062-dca1-427c-ba8a-ec78222cec40/content) |
| Soap bubbles and sea foam | Soap film uses a three-wavelength interference approximation with angle, film thickness and drainage. Foam retains its interacting raft of cells. | [Khronos thin-film iridescence](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_iridescence/README.md) |
| Liquid chrome | Overlapping density kernels form a reflective pool. Separate parcels let a fast drag pinch it apart. Light and dark bands follow the surface normal, with cool sky, warm ground, white highlights and bent reflections of nearby colours. | [Matouš Němec on painting metal](https://www.mesour.com/en/courses/still-life/metal/) · [Hall Groat II on warm and cool reflections](https://www.youtube.com/watch?v=zZL0Y5LF3ow) |
| Ferrofluid | Directional attraction and lateral repulsion arrange particles into chains. The brush and nearby chrome and plasma act as field sources. The forces are an artistic approximation. | [Material solver](dist/material-bodies.js) · [Mixed contacts](dist/contact.js) |
| Ice shards and pearls | Bound tangential friction by the normal impulse, with a low-speed threshold for bounce. Collision shapes use circles at pendant resolution. | [Box2D contact simulation](https://box2d.org/documentation/md_simulation.html) |
| Remaining materials | Glitter and confetti tumble, pollen drifts, and stardust orbits. Lava and candle wax cool. Moss has spring anchors, velvet stores a local nap direction, and plasma links nearby charges. These are stylised procedural responses tuned per material. | [Material forces and drawing](dist/material-bodies.js) |
| Kaleidoscope, mirror tiles, prism bloom and crystal cave | Retain mirrored rotations for true fold symmetry and preserve paint added in every sector. Tiled and faceted modes transform the painted image in local coordinates. | [Three.js KaleidoShader](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/shaders/KaleidoShader.js) · [The Book of Shaders on tiling](https://thebookofshaders.com/09/) |
| Oil paint | Estimate the tangent to local luminance contours. Orient bristles along that tangent and use drag direction across flat pigment. | [Hertzmann’s painterly rendering paper](https://www.cs.princeton.edu/courses/archive/fall00/cs597b/papers/hertzmann98.pdf) |
| Free play, lava lamp, neon weave, pixel melt, aurora, spiral shell, moire silk and solar flare | Free play exposes the material response directly. The other modes retain their distinct coordinate, lighting and sampling effects. Their appearance is artistic. | [Mode transforms](dist/material-effects.js) · [Scene rendering](dist/scenes.js) |
| Six eyes | Lids follow vertical gaze and blinks. Materials stay between the pupil and the visible iris edge. Particle Iris and Stardust Eye render particles from the selected material. Autonomous gaze and blink cues are recorded in active eye clips. | [Adafruit Uncanny Eyes](https://github.com/adafruit/Uncanny_Eyes/blob/master/uncannyEyes/uncannyEyes.ino) · [Iris mapping](dist/iris.js) |
| Brush and colour | Use the authors’ 1€ Filter implementation on both axes at every stability setting. Rainbow and custom palettes use perceptual hue interpolation where the browser supports it. Each deposit retains its palette and phase. Ink transports the phase with its dye mass. | [1€ Filter](https://gery.casiez.net/1euro/) · [MDN colour interpolation](https://developer.mozilla.org/en-US/blog/color-palettes-css-color-mix/) |
| Loop mixer | Keep crossfade and fading echoes. Vortex wipe uses a feathered angular mask with a radial phase offset. Clip overlaps wrap around the loop boundary. | [FFmpeg xfade transitions](https://github.com/FFmpeg/FFmpeg/blob/master/libavfilter/vf_xfade.c) · [Studio timeline and export](dist/loops.js) |

The water adaptation and the bundled filter carry their upstream licence notices. The remaining external references informed the design. Browser capture and export are testable here. Device playback depends on the firmware decoder described in [the loop format](STRANGELIGHT-LOOPS.md).

## Chumbii

- [Aurelia live](https://holtsetio.com/lab/aurelia/) and [source at the integrated revision](https://github.com/holtsetio/aurelia/tree/724aba263459d1b11a49b72bfc7ce8baac840ca8). Studio reuses the MIT-licensed mesh, shaders and GPU spring solver. The bell, thin tentacles and folded oral arms have different shapes and follow-through. Chumbii adds a round boundary, a depth-dependent camera projection and touch-driven swimming.
- [Medusae](https://milcktoast.com/medusae/) is a second visual reference for a soft hood and touch forces. Its [repository](https://github.com/milcktoast/particulate-medusae) separates the point repulsor and interpolated physics rendering.
- [Carino's moon jelly](https://github.com/MiguelCarino/Jellyfish) is a reference for subsurface depth, the four internal horseshoes and a margin that opens after the crown. Its code is AGPL-licensed. Chumbii's GPU asset comes from Aurelia.
- [Wavefield](https://github.com/niko-dellic/wavefield) suggests a future touch experiment: two successive taps could leave intersecting ripples in the water behind the animal. Keep their contrast low enough to see the tentacle tips.

### Real animals used to refine Chumbii

[Monterey Bay Aquarium’s moon jelly](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/moon-jelly) is the reference for a translucent bell and short marginal fringe. [The sea nettle camera](https://www.montereybayaquarium.org/cams-videos/live-cams/jelly-cam) shows a different silhouette, with long tentacles and folded mouth-arms. The longer strands in the WebGPU tank follow the original Aurelia artwork. His selectable colors and response to petting are character choices.

[Gemmell et al., bell-margin kinematics](https://pmc.ncbi.nlm.nih.gov/articles/PMC4203578/) shows how the flexible lip bends during contraction and refill. The WebGPU tank uses Aurelia’s original pulse and spring-chain solver.

### Mouth-arms and outer tentacles

Three recordings informed the frond and filament pass.

- At 3.35–5.15 s the Pacific sea nettle’s ruffled tissue stays continuous as the rim draws in. The thin filaments bend around it. Chumbii’s upper flounces now start closer to the mouth and follow the sheet downstream. [California Academy of Sciences footage](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm)
- At 2.00–6.95 s a descending black sea nettle has several thick arms trailing on different arcs. The fine threads retain long curves as the bell changes shape. The simulator interpolates each filament along its own spring chain and gives each mouth-arm its own bend and recovery. [Black sea nettle at Monterey Bay Aquarium](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm)
- At 3.80–6.50 s the pale mouth-arm keeps a broad bend while the free edges fold and the bell pulses beneath it. The center membranes now interpolate between spring rows, with smaller scallops along the free edge. [Pacific sea nettle swimming](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_(Pacific_sea_nettle)_swimming.webm)
