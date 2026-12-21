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

## Pendant renderer review, December 15, 2026

The browser tank and its original references remain unchanged. These observations informed the separate pendant renderer. The touch-triggered rotation, rainbow and glow are artistic controls.

- [Guillaume Paumier’s Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Pacific_sea_nettle_jellyfish_(Chrysaora_fuscescens).webm), 2–7 and 4–9.5 seconds. During downward propulsion the bell leads the centre fold. The lower part of the fold continues to bend after its base changes course. This informed the separate timing of the bell and pleat. The local files named chumbii-ref and Pacific_sea_nettle_jellyfish have identical hashes. A later timing correction revisited this same footage at 1–8.7 seconds.
- [Swimming Pacific sea nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_(Pacific_sea_nettle)_swimming.webm), 1–6 seconds. The upper folds retain their breadth on contraction. The filament root follows the rim before its middle and tip. The second pass increased the width of the folded tissue and kept the free ends flexible.
- [Purple-striped jelly](https://commons.wikimedia.org/wiki/File:Purple-striped_Jelly_(Chrysaora_colorata).webm), 0–5.5 seconds. The spotted margin changes heading first while the long diagonal filament stays curved and the fold trails. Separate axial rotation from heading, and move each attachment with the opening.
- [Descending black sea nettle](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm), 0–7.7 seconds. Long arcs remain continuous as the bell alternately narrows and spreads. Initialise strand velocities without a jump.
- [Pacific nettles](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens-Sea_nettle_(jellyfish).ogv), 34–41.7 seconds and [Eric Polk’s Pacific sea nettles](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens_swimming.webm), 1–8.7 seconds. In the side view, the shoulder stays round as the outer band turns in. The long dark strands follow the moving hem while their middle sections trail the mouth arms. The two walls share their attachment vertices, with drag and a gathering force that fades out toward the free tips.
- [Moon jellyfish at the National Aquarium](https://commons.wikimedia.org/wiki/File:Moon_jellyfish_at_National_Aquarium.webm), 2–9.25 seconds. The side-on animal near the centre narrows and expands the free margin while the crown stays rounded. A fold sweeps after the pulse. Project the actual shoulder and margin separately, including camera pitch and perspective.
- [Aurelia labiata at Monterey Bay Aquarium](https://commons.wikimedia.org/wiki/File:Aurelia_labiata_swimming.webm), 6–13.25 seconds. In the right-hand animal the edge bends back on itself during the squeeze and releases later while the central folds move independently. The final pass retains a delayed margin and softens the projected lighting across the dome.

For each motion comparison, step through the identical input sequence and inspect the shoulder, the near edge, each attachment and the free trailing ends. At stroke phases 0, .33, .58 and .90 the final target radii averaged across 72 azimuths are respectively 1.437/1.669, 1.272/1.056, 1.400/1.253 and 1.441/1.628 (shoulder/lip, in body units). These are muscle targets. The simulated fringe follows with a delay.

The separate browser GPU audit sampled 100 animation poses and found no intersecting poses. Inspected open, closing, squeeze and refill from 30° yaw increments at 0° and ±45° pitch, plus both poles. The pendant checks cover attachment continuity, the four oral centrelines and finite coordinates. They cannot certify every projected pleat or every physical viewing angle.

### Repeated turns and trailing folds

[Chrysaora quinquecirrha](https://commons.wikimedia.org/wiki/File:Chrysaora_quinquecirrha-Sea_nettle_(jellyfish).ogv), 1–8.25 seconds. The right animal pulls the root to the right. The middle retains an arch and the free end stays to the left through the next pulse. During the matched circle, the pendant’s four folds had been pulled into a column. The revised steering lets the bases follow the jet while the middle and ends retain different bearings. Using angular velocity for lag avoids winding a permanent extra twist into the arms after each circle.

[Compass jellyfish](https://commons.wikimedia.org/wiki/File:Chrysaora_hysoscella-Compass_jellyfish.ogv), 1–8.25 seconds. On each contraction, the thread roots follow the inward lip while the strands below keep their paths. The central folds emerge below the opening before bending away. A test of the new bow found that projecting along its normal could move the centreline after the clearance calculation. The final renderer measures depth again after that displacement, then applies clearance against the moving rim. Checked the same circle through contraction and release in both directions.

### Pendant flow study · 15 December 2026

These Monterey Bay Aquarium recordings guided the local renderer. The source titles do not specify species.

- [Recording 8](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_8_2024-01-11.webm), 1–6.5 seconds. The pale animal on the left moves down and right. The attached fold follows first while the long end still bends left. The first preview kept the folds apart but straightened them too quickly.
- [Recording 4](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_4_2024-01-11.webm), 0–3.8 seconds. The near edge lifts and spreads while the right thread still arcs down and right. Delayed the margin response and used Studio’s four independent stretch and bend springs. The fine threads still separated from the main flow on a turn.
- [Recording 5](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_5_2024-01-11.webm), 1–5.7 seconds. During the squeeze the small central curl gathers while the long right strands keep their downward sweep. Shared the wake across the folds and threads. The first shared path still pulled the ends straight during the roll.
- [Recording 7](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_7_2024-01-11.webm), 1–5.7 seconds. The dark jelly near centre moves left. Its roots move with the bell while the middle bows right and the tips stay by the group above it. Use earlier swim directions and differences in past roll along the strand. Blend direction vectors across turns.

Compared the same clockwise gesture after each change, then captured the reverse. These are qualitative timing references. The native projection has fewer dimensions than Studio’s GPU simulation. The measured spring comparison supplies the same fold inputs to both implementations and does not test hardware speed or optical fidelity.

### Downward turn

- [Monterey Bay recording 6](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_6_2024-01-11.webm), 1–7.3 seconds. The descending bell pulls the central folds from above. The middle stays in an arch and the far ends sweep back to the left. The first dive test bowed the strands upward but still allowed the folds to double back near the opening.
- [Brown jellyfish at Tokyo Sea Life Park](https://commons.wikimedia.org/wiki/File:Brown_jellyfish_-_Tokyosealifepark_-_2019_1_8.webm), 1–7.3 seconds. The right edge spreads, curls and rises. The attached strands turn first while the lower strands keep their earlier bearing. The revised solver carries a continuous angle through the turn and limits how far the water trail can lag behind it. The half-length regression check applies only to the seeded test gestures. It is not a rule for real animals.

### Turn recovery and capture timing

- [Chrysaora melanaster](https://commons.wikimedia.org/wiki/File:Chrysaora_melanaster.webm), 1–7.3 seconds. The upper animal’s root moves with the opening while the broad fold remains offset to the right through the next stroke. Tried bending the entire trailing arc from the current axis. This bunched the central folds during a dive, so that variant was rejected.
- [Sea nettle](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm), 1–7.3 seconds. During the dive the near threads close with the rim. The pale upper ends keep a smaller inclination while the bell pulses beneath them. The final bend samples a progressively older bearing along the plume. This keeps the root and middle from reversing together. The result still has a wider arc than Studio on release.

At 30 Hz the GPU reference previously advanced only half of each recorded interval because verletPhysics.js limits a single update to 1/60 second. For each new recording the harness advances the browser clock twice at 60 Hz for each saved 30 Hz frame. The pointer samples repeat at the same coordinates and cadence in both simulations. The GPU can still miss a draw. The initial orientation noise and later random destination choices are independent. The desktop captures are visual comparisons rather than a guarantee of frame synchronisation.

### Longer wake through the dive, 15 December 2026

- [Jellyfish in a aquarium](https://commons.wikimedia.org/wiki/File:Jellyfish_in_a_aquarium.webm), 1–7.3 seconds. As the near animal tips, the attached fold sweeps with the rim before the trailing lobe catches up. The first longer history improved the sweep but the middle and tip could bend twice in the same direction. In the downward drag, one arm fell below half its projected length on 17 frames.
- [Pacific sea nettles at Monterey Bay Aquarium](https://commons.wikimedia.org/wiki/File:Sea_Nettle_(%22Chrysaora_Fuscescens%22),_Monterey_Bay_Aquarium.ogv), 7–11.3 seconds. As the left animal contracts, the near thread rises at its root while the middle keeps its long outward bow and the tip still trails below. The new solver eases the combined bend, with a longer delay for water direction than for the spin highlight. Sampled the same three 60 Hz reference takes after the change. No short-arm observations remained in the seeded test window.

The pigment change is an artistic match to Studio. Studio's default Aurelia rotation is stored at every integer angle so the colour button can retain five distinct tissue colours. A custom five-colour upload keeps its exact pigments at its saved angle and restores them after eight button steps. The CHUM2 data does not encode a complete edited browser style for other angles. The lookup table applies to the base colour inputs, before illumination, compositing and RGB565 conversion. Hardware appearance remains unverified.

## Chumbii pendant bell light

Studio supplies the pattern and palette. These six observations informed how much light to let through the dome. Each pass compared the new simulation against the recording. The moving glow is an artistic choice.

1. [Aurelia at Monterey Bay](https://commons.wikimedia.org/wiki/File:Aurelia_sp._swimming_-_MBA.webm), 1–7.3 s. Blue water shows through the centre as pale scallops curl. Separating the two walls kept that opening clear, though the first pass looked pale.
2. [Moon jellyfish](https://commons.wikimedia.org/wiki/File:Aurelia_aurita-Moon_jellyfish.ogv), 1–7.3 s. The nearer lip stays visible across overlapping tissue. Water colour scattered through the dome brought back depth.
3. [Sydney Aquarium](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Sydney_Aquarium.ogv), 1–7.3 s. Warm internal folds remain visible behind the right dome. A translucent film joined the simulated fold edges while retaining the fine lines.
4. [Moon Jellies Swimming](https://commons.wikimedia.org/wiki/File:Moon_Jellies_Swimming.ogv), 1–7.3 s. Gaps between lit areas stay blue in overlapping animals. Shading the incident light kept the gaps darker during turns.
5. [Drifters of the deep 52](https://commons.wikimedia.org/wiki/File:Drifters_of_the_deep_52.webm), 7–11.7 s. Local warm highlights move with the dome. Eight branching lines followed the simulated bell through a pulse but faded too much at rest.
6. [Strunjan Bay](https://commons.wikimedia.org/wiki/File:Jellyfish_in_Strunjan_bay.webm), 1–7.3 s. Flecks stay distinct as the dome tilts. A low resting glow and small travelling highlights kept the pattern readable through the simulated roll.

## Chumbii pendant arms and outer strands

Studio is the target for shape and colour. The following recordings informed the movement. The projection, spring weights and colour choices are approximations.

1. [Pacific sea nettles at Monterey Bay](https://commons.wikimedia.org/wiki/File:Sea_Nettle_(%22Chrysaora_Fuscescens%22),_Monterey_Bay_Aquarium.ogv), 5–12 s. A narrow fold near the bell opens farther down. The thin strand at the right moves at the lip first and the free length trails. Anchoring the simulated sheets to the inner profile grouped the roots, but the first moving hems looked too angular.
2. [Chrysaora melanaster](https://commons.wikimedia.org/wiki/File:Chrysaora_melanaster.webm), 1–9 s. The folded tissue beneath the narrow stalk keeps its volume as the bell banks. Giving the simulated central sheets a continuous body preserved their outline. The outer ends still spread too far apart.
3. [Sea nettle](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm), 1–9 s. The central folds stay bright through a squeeze while fine lateral strands bow toward them. The third comparison showed fuller coral folds and a tighter middle, with tips that turned back outwards during release.
4. [Brown jellyfish at Tokyo Sea Life Park](https://commons.wikimedia.org/wiki/File:Brown_jellyfish_-_Tokyosealifepark_-_2019_1_8.webm), 1–9 s. The lip swings outward while a thread below it carries a bend toward its free end. Releasing the simulated tips toward their existing path reduced the abrupt outward fan. During the reverse turn the simulated tips still spread more than in Studio.
5. [Monterey Bay Aquarium, recording 8](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_8_2024-01-11.webm), 1–9 s. At the left, the light fold lags above the animal as its rim banks. The lower length continues along the previous path. Reviewing late frames against Studio revealed that the signed roll term in the projection was sending the folds across the wake. Correcting this term kept the groups on the same trailing side through both seeded turns. Exact tip curves remain different.

## Chumbii pendant ruffles and free ends

Studio remains the visual target. The recordings below informed movement and silhouette. The coefficients, projected curves and highlights are artistic approximations. Each interval was reviewed in sequence before refining the simulation.

1. [Monterey Bay Aquarium 6](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_6_2024-01-11.webm), 1–9 s. Small bright folds on the outer edge stay distinct while the larger sheet lifts and refills. The first simulated scallops kept their detail, but the tail still ran straight through the dive.
2. [Chrysaora melanaster](https://commons.wikimedia.org/wiki/File:Chrysaora_melanaster.webm), 12–16 s. The bright lower fold trails the bank as the free thread curves away. The first attempt to carry that bend downstream turned the central tips too far back on themselves.
3. [Monterey Bay Aquarium 7](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_7_2024-01-11.webm), 1–7 s. On the lower centre animal, the upper strands follow first and the trailing ends keep their previous direction. Moving the simulated bend farther from the collar improved the outline. A long arm still folded back during the dive.
4. [Jellyfish in an aquarium](https://commons.wikimedia.org/wiki/File:Jellyfish_in_a_aquarium.webm), 1–9 s. The shorter and longer folds keep different radii under the same pulsing dome. Distributing the turn by fractional arm length kept the long arms apart but left too little reach in the tightest turn.
5. [Sea nettle](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm), 5–13 s. The fine tips stay behind the rising folds through the change in direction. A shallower bend and a slower return for the fine lengths restored the simulated reach through the dive.
6. [Pacific sea nettles, Monterey Bay](https://commons.wikimedia.org/wiki/File:Sea_Nettle_(%22Chrysaora_Fuscescens%22),_Monterey_Bay_Aquarium.ogv), 29–37 s. A free tip beside the central folds curls away as the broader sheet turns. Adding a small travelling bend kept the simulated tips distinct. Some faded too early beside the rim.
7. [Monterey Bay Aquarium 4](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_4_2024-01-11.webm), 0–4.8 s. The right thread leaves the lip, bows and stays visible outside the opening. Using the projected skirt width restored these tips. They still uncurled too early on exit.
8. [Sydney Aquarium](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Sydney_Aquarium.ogv), 2–10 s. A lower fold keeps turning after the bell starts to level out. Retaining the earlier bank helped the simulated release. A longer replay exposed excessive motion in the eight thin inner threads.
9. [Marianas exploration](https://commons.wikimedia.org/wiki/File:Jellyfish-_2016_Deepwater_Exploration_of_the_Marianas.webm), 13–21 s. The thin lengths bend progressively, with no abrupt tip reversal when their bases change direction. Easing the inherited arm movement removed the late flick in the 420-frame replays.

### Chumbii • lower ruffle twist, pendant preview

Studio is the comparison target. These observations informed motion only. No footage is in the preview.

1. [Monterey Bay sea nettles](https://commons.wikimedia.org/wiki/File:Sea_Nettle_(%22Chrysaora_Fuscescens%22),_Monterey_Bay_Aquarium.ogv), 41–49 s. The bright fold turns as the portion below bends behind it. Thin strands lag. Giving each free section a damped rotation let the hems cross, but the simulated tips spread too far.
2. [Monterey Bay Aquarium 6](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_6_2024-01-11.webm), 10–14 s. One bright fold crosses a trailing sheet while the bases rise together. Sharing lateral motion brought the four tips together through the reverse turn. The hem looked too thin in the clockwise turn.
3. [Tokyo Sea Life Park](https://commons.wikimedia.org/wiki/File:Brown_jellyfish_-_Tokyosealifepark_-_2019_1_8.webm), 3–11 s. The bell tips over a compact pale bundle. The bundle keeps visible width as it turns. Preserving more width through the edge transition reduced the loss of colour. The clockwise ends still trailed low.
4. [Sea nettle](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm), 16–24 s. The ruffles trail on a diagonal through a pulse, with gaps between individual folds. Easing lateral coupling as the spin slows and increasing the clockwise sweep brought that turn closer than the third pass. Its average warm silhouette gap remains 0.17 px behind the Ruffles preview. The reverse turn and dive improved over Ruffles.

### Chumbii • four central arms, pendant preview

The browser builds four radial sheets at quarter turns in medusaOralArms.js. The earlier pendant projection gave all the upper hems positive width in the local cross direction. The new projection carries each sheet's own azimuth through the broad portion and projects the curl separately. The browser stays pinned.

1. [Chrysaora melanaster](https://commons.wikimedia.org/wiki/File:Chrysaora_melanaster.webm), 1–7 s. As the bell refills, the pale base widens into diverging edges. One faces outward while the other turns under. The first projected version separated the hems near the collar but the trailing paths still converged.
2. [Monterey Bay Aquarium 6](https://commons.wikimedia.org/wiki/File:Jellyfish_at_Monterey_Bay_Aquarium_6_2024-01-11.webm), 7–13 s. As the bell dips, the pale fold above it bends sideways and its broad end lags behind. Adding independent radial drift to the seams opened the fan. It spread too far during the simulated roll.
3. [Sea nettle](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm), 30–33 s. The folds draw together near the bell as it contracts, with visible spacing farther back. Reducing the drift during fast turns and dives kept the four hems facing outward while reducing the excess width. In the clockwise sample the average tip distance from the group centre fell from 18.0 to 15.4 pixels. The earlier Twist preview measured 13.9 pixels. These are simulator measurements. The reference footage informed motion only.

### Chumbii • quiet arms and thread tension, local pendant

1. [Pacific sea nettles at Monterey Bay](https://commons.wikimedia.org/wiki/File:Sea_Nettle_(%22Chrysaora_Fuscescens%22),_Monterey_Bay_Aquarium.ogv), 30–36 s. Follow the hanging animal at the lower centre. As the rim contracts and opens, the broad pale arms trail together and the outside edges curl. The fine lines change direction after the root. Reducing transmission of the fold pulse to the entire arm held the centre length steadier. The first contact trial still let some points cross their edge.
2. [Sea nettle](https://commons.wikimedia.org/wiki/File:Sea_Nettle.webm), 1–7 s. The bright bundle keeps its length despite the stroke. One dark strand follows the side as the bell turns and curves away farther back. Preserving the incoming side on contact fixed crossings of the sampled locked points during quiet swimming. A long inner tip still jerked late in the simulated reverse turn.
3. [Chrysaora melanaster](https://commons.wikimedia.org/wiki/File:Chrysaora_melanaster.webm), 4–10 s. The upper rim moves first. The fine loop to the right bows away while the white folds roll together. Give a caught free end room to slip when pulled taut. The updated simulation kept the late tip within the same travel test as before the change.

These observations guide the feel of the motion. The contact radii, tension and damping are artistic choices for a 240 px projection. The renderer approximates each thick arm as a chain of contact segments. It does not simulate a knotted 3D mesh or detect every possible intersection between depth layers.

## Chumbii • Water and release, browser comparison

December 16, 2026. Local pendant simulation. Studio is the sole motion and visual reference for this pass.

In Studio, chumbii-gpu/src/medusaOralArms.js applies water pressure to the faces and gives the free lip more travel than the sewn edge. The shoulder loosens gradually with row and depth. In medusaTentacles.js the threads meet moving strips on all four arms and slip as contact fades. The wake history in dist/chumbii-wake.js and the browser's Verlet motion informed the delay through the turn.

The pendant now tapers restraint through the shoulder, pushes the folds and free edges with local flow and carries the previous water direction into a reversal. Threads test interpolated moving edges on all four arms, drag their neighbours and release as they separate. A 7,200-byte coverage mask gives drawn folds priority whenever the projected depth is ambiguous. This can hide a thread that should cross in front. The 2D solver can still miss contact between samples or between threads.

Compared four 247-frame WebGPU captures from Studio with matching simulated gestures at 30 frames per second from a 60 Hz clock, seed 0x7148. The right-to-left reversal at frame 95 now preserves the trailing arc. Later in that gesture the folds still separate from Studio's path. On both circular turns the warm outline error increased by about a quarter pixel. On the dive it fell by 0.87 pixels. The browser renderer was unchanged. Device timing and appearance remain unverified.


## Chumbii • Spring Motion

December 16, 2026. Studio WebGPU supplies the motion and visual reference. The local pendant adjusts all 44 strands as spring pairs in world space. It applies water drag after the spring substeps and transfers motion from nearby moving ruffles in depth. The ruffle hems travel farther in a phase test with their opposite edges held. The new fabric width follows the existing hem and tapers toward the attachment and tip.

The three-dimensional strand paths improve in each matched replay. The projected ruffle centerline and late wake still differ, particularly after rapid changes in direction. The firmware and Studio share the tested touch and roll timing in software. Physical display and input timing remain open.

## Chumbii • Ruffle Anchors

December 16, 2026. The four pendant ruffle roots now follow the camera-facing projection of Studio’s XZY swim rotation, local pitch, local roll and world steering. Studio’s live WebGPU collar vertices supply the reference. Tests check all four anchors and the range of projected extension through the turn and dive.

The mean collar error during quiet swimming fell from 8.39 to 0.84 px. In a measured reversal, the late visible centerline error fell from 32.48 to 19.01 px. The late counterclockwise roll and repeated-touch outer wake still drift. Device timing and appearance require a physical check.

## Chumbii • Turn Detail

December 16, 2026. The crop came from the pendant comparison during the reversing drag at approximately 1.83 seconds. The updated renderer keeps the four upper ruffles attached to their own seams and limits overlapping highlights. The short rim strands clear the physical skirt in the same moving frame as the bell. Studio WebGPU supplies the visual and motion reference. The long inner strands and the full ruffle contour still differ in recovery.

## Chumbii • Water Carry

December 16, 2026. Studio WebGPU replays show that the eight long inner strands need distinct spring counts and a delayed turn through the wake. The pendant uses Studio’s chain spacing, samples the moved chains before applying drag and removes camera motion from fold contact velocity. Its reduced water model carries the jet’s direction down the wake. The reversing release tracks Studio more closely, while the single-dive tip path and repeated-touch delay still differ. Physical touch latency and panel frame pacing remain open.

## Chumbii • Dive Release

December 16, 2026. The pendant places the long strands on the current ruffle surfaces, settles their skirt clearance after the spring step, and allows a fully hidden spline span to follow its physical path outside the display. Studio WebGPU supplied three seeded dive replays of 14 seconds each. The visible inner tips track closer on the single dive and two additional arcs. The reversing-drag tip error increased slightly even though its full visible path improved. Hardware verification remains open.

## Chumbii ribbon and water replay

December 16, 2026. Studio WebGPU supplied ten seeded geometry traces. The pendant follows its longitudinal, diagonal and cross-ribbon springs with two substeps. Each finished ribbon uses the live lattice, a free hem ripple and the bell’s moving clearance. The strands sample the moving ribbon velocity on contact. In the single dive, mean visible ruffle-end error during recovery fell from 26.94 to 1.95 pixels and the fine inner tips moved from 17.24 to 9.76 pixels. Residual tip error is wider during the reversing drag and both extended arcs. The native simulation does not include physical panel transfer or touch-controller timing.

## Chumbii filament wake

December 16, 2026. The 36 rim strands follow Studio’s spring spacing, secondary hem attachment and four-ribbon wake. Matching the live browser replay’s press, move and release samples and idle route brings the bell centers within 0.0005 pixels in the reversing drag and repeated touch. Across ten captures, mean visible outer tip error during recovery moves from 10.61 to 8.76 pixels. Clockwise tip recovery remains farther off in this revision. The hardware frame budget still needs measurement.

## Chumbii inner wake

December 16, 2026. A temporary probe captured Studio’s spring, sheet and water stages separately. A reconstructed step agreed with the recorded GPU position and velocity, which isolated the stitched second span and the moving skirt depth as sources of error in the pendant. The firmware applies fabric contact before clearing the skirt and uses the live stroke phase for the inner wake depth. See the local trajectories for the four matched turns and two extra gestures.

## Chumbii ruffle recovery

December 16, 2026. A pose-matched Studio trace corrected the earlier contact comparison, which had used a different orientation seed. The pendant applies the previous pressure sample to the next spring tick and uses six cloth substeps and the moving skirt for water drag and clearance. Twelve seeded Studio replays validate the motion change at 240 × 240. The browser source stays pinned. Physical board timing and touch latency are pending.

## Chumbii filament light

December 16, 2026. A temporary instrument evaluated both sides of each Studio filament tube with the production vertex shader and projected their midpoint through the live camera. Three pose-matched gestures compared the rendered curves and contrast at 240 × 240. The pendant uses tube coverage, fog, taper and the travelling highlight in its RGB565 line rasterizer. It reduces the lighting spread around the threads. The motion solver stays at the last verified ruffle update.
