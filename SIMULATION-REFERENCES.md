# Doom Studio simulation review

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

In Eric Polk’s Monterey Bay Aquarium clip, the large Pacific sea nettle crosses to the right. Between 1.5 and 9 s the orange mouth-arms gather just behind the bell, while their folded ends and the long separate tentacles are still sweeping left. The quarter-speed comparison uses that interval. Chumbii’s four fronds retain pressure near the mouth and free lip for different durations. His 36 marginal filaments alternate in length, with less turning force reaching the distant tips. [Original footage by Eric Polk](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_swimming.webm) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

Two details informed the follow-through. From 6–13 s the fine threads beside the sea nettle curve freely outside its bell. In a purple-striped jelly close-up at 0–5 s, a continuous, translucent mouth-arm sweeps into a broad arc. Small ruffles move at its edge as the root changes direction. Chumbii’s unequal sheets now take up slack along their inner seams and feel more drag broadside than edge-on. [Sea nettle turn by Sgerbic](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm) · [Purple-striped jelly close-up](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm)

At 5–10.5 s in Grendelkhan’s descending black sea nettle clip, the marginal threads bend close to the rim while their far ends keep broad curves. Chumbii’s fine strands now sample water motion along their whole length. The eight fine threads among his mouth-arms are a character detail. [Black sea nettle footage](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm)

### Turns and bell recovery

- From 3–10.5 s in Gh5046’s Pacific sea nettle clip, the rim moves left while a long thread on the right keeps a sweeping bend. From 1–3.75 s in Eric Polk’s recording, the shoulder rounds and the thin skirt follows through on refill. Chumbii’s outer threads now sample the curved wake of the four oral arms and release at different distances. [Gh5046, Monterey Bay Aquarium](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens-Sea_nettle_(jellyfish).ogv) · [Eric Polk, Monterey Bay Aquarium](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_swimming.webm)
- At 17–20.5 s the filaments bend across the mouth-arms at different heights while the edge rolls inward. A smooth spline follows each spring chain through these bends. [Sea nettle by Sgerbic](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm)
- From 6–11 s the black sea nettle’s left and right edges fold and flare at slightly different times. The simulator uses the turn rate to bias the stroke on the leading side. The muscle, rendered walls and attachment points share one continuous phase. [Descending black sea nettle by Grendelkhan](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm)

### Rolling lip, filaments and light

- In [Sgerbic’s Sea Nettle](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm) at 1.15–6.75 s, the dome starts to widen while the thin lip still faces inward. The quarter-speed comparison uses that interval, rotated 180 degrees. The simulated lip now finishes the stroke after the shoulder. At 21–31 s, nearby threads bow together but their tips slide past one another.
- In [Eric Polk’s Pacific nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_swimming.webm) at 1.15–4.45 s, the cupped lower wall stays rounded. At 7–12 s, long filaments share a broad bend. The simulator follows a curved wake through the middle of the strands while the ends keep their own momentum.
- At 4.5–8.3 s in [Grendelkhan’s descending black sea nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm), neighboring lobes release at different times. In [a Pacific nettle swimming](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_(Pacific_sea_nettle)_swimming.webm) at 2–6.75 s, the folds stay visible as the edge turns out. The simulated skirt rolls through several curved rows, with the timing offset around the bell.
- At 3.45–6.16 s in [Guillaume Paumier’s Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm), folds run continuously to their tips. At 6.2–10.2 s the amber center glows through the tissue while the thin silhouette darkens. This informed the diffuse walls and the deeper colors along the folds.
- At 16–22.3 and 27–34.5 s in [Gh5046’s recording](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens-Sea_nettle_(jellyfish).ogv), the fine threads follow the bend of the pale arms. The longest central threads and shorter, lighter outer fringe are an artistic choice for the small viewport.
- The [purple-striped jelly](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm) at 0–5.33 s rolls its open side toward the viewer while the arms sweep behind. The bank and trailing arms informed the spin. The complete revolution, luminous sweep and moving glints are fantasy details.

### Transmission and contact

- At 38–43 s in [Gh5046’s Pacific nettles](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens-Sea_nettle_(jellyfish).ogv), darker radial lines and overlapping tissue remain legible through the bell. At 12–15 s in [Grendelkhan’s black nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm), the lit rim turns while the inner structures stay visible. Comparing the same six simulator hues before and after restoring transmission exposed how much of the inner wall the previous opaque-looking shader hid. The new material reduces reflection separately from transmission.
- In [Eric Polk’s Pacific nettles](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_swimming.webm) at 12.3–14.0 s, a fine line curves with the upper animal’s frill while its far end still stretches left. The footage shows overlapping silhouettes. The simulator interprets this as momentary contact, using relative velocity at a moving strip of tissue. During a 14-second reversal the eight long strands each approached and moved away from the arm seams.

## December 15, 2026 · Paint desk surround

- [Guillaume Paumier’s Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm), 1.00–7.75 s. The amber rim narrows and reopens while the thin trailing lines remain legible against clear blue water. The simulated bell and long filaments were checked in motion after a touch. The added pixel reef and bubbles stay outside the lens.
- [Purple-striped jelly](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm), 0.05–5.15 s. The near rim curls in as the long translucent ribbon sweeps out across the blue. Kept the patterned divider clear of the brass rim at desktop and phone widths. The palette swatches and decorative backdrop are artistic choices. No changes to jellyfish animation, body colours or physics.

### Chumbii colour study, December 14

- From 0.25 to 7.75 seconds in [Guillaume Paumier’s Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm), the pale folded arm stays visible through the turning rim as the bell gathers and opens. This informed the decision to match the original linear luminance separately for the crown, rim, folds, pearl and underside at every slider angle.
- From 0.17 to 5.17 seconds in [the purple-striped jelly close-up](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm), a dark band of markings turns with the pale translucent rim while the folded arm arcs behind. This informed the warm rim and deeper fold colours in Coral. The palettes are artistic choices. Two paused poses in each browser renderer were used to compare all eight colour schemes without moving the animal between selections.

### Independent colours

In [the Pacific sea nettle recording](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_(Pacific_sea_nettle)_swimming.webm) from 2.17 to 7.17 seconds, dark thin tentacles cross pale ruffled arms as the gold rim opens and gathers. The broad white fold on the left stays distinct from the reddish threads through the turn. This prompted separate pigments for the rim, curls and tentacles, including the highlights along their edges.

From 4.75 to 10.75 seconds in [Guillaume Paumier’s clip](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm), the glowing centre remains visible inside a darker rotating margin. The editor keeps the bell and underside at their original relative brightness. The individual hues are artistic choices. Two frozen poses in each renderer were compared with one section changed at a time, all five changed together and the original colours restored.

The [purple-striped jelly close-up](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm) from 0.17 to 3.83 seconds shows dark rim markings and pale tissue through a full pulse. The preset buttons sample the current tissue palette, including its rim and underside.

### Pixel colour pickers, December 15

At 0.90–7.35 s in the [Pacific sea nettle clip](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_(Pacific_sea_nettle)_swimming.webm), the fine dark trailing lines bow across a pale fold as the gold rim closes, then stretch away on refill. This is why the controls keep Curls and Tentacles separate and leave the porthole visible. In Chrome the pale threads remained distinguishable from the pink curls during the turn with Aurora and a custom curl hue. The stepped colour strip and pixel pointer are interface choices. Swimming and tissue shading use the prior colour editor build.

### Five-colour firmware and window frame

At 4.5–11.85 s in [Grendelkhan’s black sea nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm), the edge curls around the pale folded tissue while thin threads continue upward. The firmware shades each tissue independently. In the six native RGB565 frames after importing a Studio preset, cyan filaments remained distinct from magenta folds, the pink rim and blue underside through the turn.

At 20–27.5 s in [Gh5046’s Pacific nettles](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens-Sea_nettle_(jellyfish).ogv), the central bell spreads and contracts against plain blue while the pale folds above it trail. The Studio window keeps the colour controls outside the brass rim. In the phone and desktop views the porthole stays clear as the bell tilts and the arms follow. The swimmer and simulation remain unchanged.

### Pendant drawing at 240 × 240

In [Eric Polk’s Pacific sea nettles](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_swimming.webm) at 8–13.5 s, the lower bell turns, thin dark threads bend after the rim, and the lit canals recede over the dome. In the first firmware comparison the new curved lip and translucent tissue exposed the far rim and trailing filaments. The arm folds still repeated too evenly.

At 1–5 s in the [purple-striped jelly](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm), the right fold widens as it trails the turning bell, then a narrow strip of the edge remains visible. The neighbouring fine strand straightens much later. Staggering the four fold twists in the pendant drawing separated the highlights through the turn. Compared ten seconds each of the default palette and the same five-colour Studio test record at 30 simulated frames per second. The native renderer uses an open half ellipsoid and RGB565 blending. The browser uses its existing bell model and movement. Physical screen brightness and timing remain unmeasured.

## December 15 · Medusa frame

- [Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm), 1–7.67 s. The rim folds inward while the trailing arms continue their turn. Leave the entire circle available for the refill and the trailing filaments.
- [Swimming Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_(Pacific_sea_nettle)_swimming.webm), 2–7 s. A near rim strand follows the yellow bell as the hanging fold bends later. Keep the display circular when scaling the simulator.
- [Purple-striped jelly](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm), 0.1–5.1 s. A thin filament runs diagonally from the curling lip while the broad fold sweeps behind. In Studio the bell and the narrower trailing strands remain visible during the turn. The rim sits outside both canvases.
- [Black sea nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm), 3–8 s. Two long folded arms trail as the rim tightens. The top edge fix keeps the cord inside the scenery while preserving the full circular swimming area.

The simulator shell and rainbow cord are artwork. Chumbii’s locked animation and renderer files are unchanged. The orbit check sampled 100 poses with no bell surface intersections. Four phases were viewed at 30° intervals at three elevations and from the poles. No physical device was used.

## December 27 · Tank light and swimming

The user unlocked Chumbii for this pass. The earlier files remain at the original lock in Git. In [Guillaume Paumier's Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm), sampled at three frames per second, the left lip gathers at 3.33–4.66 s. The right root stays in shadow while the middle of the arm lifts. The crown opens at 5–6.33 s as the edge keeps curling. At 7.33–9.66 s the folds are visible through the lit centre.

In the rendered comparison the amber ridges stay legible over moving shafts of blue light. The outer hem can continue to curl after the crown opens. In a turn, the creases near the mouth move first and the thin ends follow through. Both renderers keep the same gestures. A circle at the end of a long drag now works in both directions. The tank suspends the unused 2D filaments during 3D playback and moves their saved points with the bell before restarting them if a submission fails.

The geometry check covered 200 animated poses without finding a bell intersection. A second review used the default colours in four phases and 38 camera positions per phase, including the poles. The headless 3D test exercises two touches on the bell, a roll, a rejected submission, a roll in the opposite direction in Canvas and re-entry. Run `python -B tests/tank_controls.py --gpu` on a host with WebGPU. The shared suite exercises Canvas separately.
