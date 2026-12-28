# Doom Studio request backlog

## Shared release checks

Follow [the release rules](AGENTS.md) for each change. The shelf has 10 materials and 12 modes including Free play. All original material and mode IDs retain their positions. Bubble pops use version 7. Moon jellies and glow tempo use version 8.

## CES collection · December 27, 2026

- **Mirror touches.** Set Kaleidoscope to 16 folds with Light on. Compare a tap at the centre with a tap halfway to the left rim. Drag from an empty gap into a reflection. In Mirror tiles, repeat across a tile boundary. The painted mark should stay under the finger and leave no stale reflection when it fades.
- **Handing over the controls.** Hold a planet, the snake’s head, a brush or a paused preview. Change apps before lifting, then use a fresh finger. Check hidden and visible tabs, a frozen mirror, and a press just as the showcase switches scenes. On a slow connection confirm that a late canvas stays covered until its player is ready. Interrupt the first load during a tour and check that the next piece plays.

- **Dragon flight.** [Turn left](dist/encore.html?scene=nightshift&circuit=left) or [turn right](dist/encore.html?scene=nightshift&circuit=right). Take over on the last approach. Countersteer after the turn locks, hold high, then release while the pearl is visible. Watch the jaw enter, the pearl reach the cockpit and the last feather clear the glass. Go straight or reverse on a different lap to break the sequence.
- **Night Shift.** Start [a guided flight](dist/encore.html?scene=nightshift&demo=1). Look for a clock, a furnace and a firebird on different blocks. Take a turn during the demonstration. Hold low on the outside of a steep bend with both wings out. Check the entire wingtip stays visible on a physical lens.
- **Fast touches.** Flick the metal, sweep the crane or choose a street, then re-grip before the next frame. A quick gesture keeps both endpoints. Check interrupted touches and keyboard takeover in the browser and the touch controller separately.
- **Prism.** Hold a Glitter curl, then lift and let it settle. Record once after choosing Prism bloom and once with an empty opening before choosing it. Drag through both returns. Watch dense paint for fine arcs and sparse highlights for interruptions. In a mixed take check the last packet against the 32 KiB payload limit.

- **Koi and Anemones.** Check the one-finger hints in the showcase. Compare the fins, scales, individual crown tips and tight plume curves against transparent Canvas strokes. Check dense overlap with software graphics and a slow capture. Preserve older recording formats.
- **Glass eye replay.** Mix Moon jellies and Glitter, blink, then drag through their wakes. Check the previous pulse before each new touch at both regular and uneven frame intervals. Recheck the exported simulator offline. Physical feel remains unverified.

- **Orbit on shared and software graphics.** Test the touch guide and a portal landing on both CPU and GPU after changing the shader. Keep the software render at pendant resolution while preserving the full visible canvas, gameplay and projection.

- **Classic fades.** Switch quickly from Glitter in Free play to Kaleidoscope, then Mirror tiles and another grid. Compare the unfinished fades and the return to Free play against the native replay on software and accelerated browsers. Test with reduced motion too.
- **Showcase** opens live scenes, paint and effects at bookmarkable URLs. [Night Shift, Paper Sun and Quicksilver](firmware/encore/README.md) share their rendering code between native and WebAssembly targets. Try repeated turns, an interrupted flight, changes of light and a ring drawn in each direction. The optional booth tour returns after 45 seconds of quiet.
- **Studio light** adds highlights and gesture reactions on every shelf pair. Keep testing light and classic takes separately. The lit export uses finished frames, including the motion map and available piece IDs. [Performance and reproduction](LIGHTING.md) include the Prism colour study. The original ID slots, automatic touchback, pitch of the grain grid, saved loops and black empty canvas remain in place.
- Chumbii's new reference is locked at `90b78ef6dd`. Test his bell during a reversal, the free ends during both roll exits and recovery if the 3D renderer loses the device. [Reference footage and tests](SIMULATION-REFERENCES.md) cover the approved change.
- Orbit Explorer and Ouroboros retain touch and keyboard play. Check the arrival side of a portal, a fast slingshot and the fruit collision during a turn. Navi responds to a hold, a roll and the local mic.
- **Physical checks remain open.** Test elapsed input and panel times, audio and tilt on the target pendant. Check foreground picking and loop joins on a new mixed recording. Browser and host timings cannot establish device FPS. Existing board kits have their own version and checks.

## Soap bubble playback · local candidate

New takes assign IDs to visible soap films and their reflected copies. A tap hides the selected film for this pass. Movement beyond six display pixels defers to the active gesture. Restart or automatic wrap restores it. Studio retains the map with each recorded frame. Pendant JPEGs carry a bounded WBP1 span map in APP15, inside the existing WT02 size and checksum. Players that skip the marker show the original image. Existing recordings without the map need a fresh take for playback pops. Test mixed-material backgrounds and small projected copies on hardware. Background restoration is an approximation on dense or translucent layers.

## Named fish, jellies, anemones and foam · local candidate

New takes also name each koi, jelly, anemone and foam bubble in the WBP1 spans, so a pendant can move or close one whole piece and fill the hole behind it. These IDs have the top bit set, then five bits of material and ten of serial number. Foam on a flat canvas and anemone crowns add boxes at least 9 px tall. In Studio replay a tap also bursts one foam bubble. Older recordings need a fresh take. The pendant side is in firmware branch `loop-pieces`. Next device test: tap a koi, an anemone and a foam bubble, then stir ink for 30 s and read the frame time.

## Fluid playback · local candidate

- Hold to lift a plume in Lava lamp, then drag and reverse. During replay, **Phone tilt** moves the whole mix toward the low side in Lava lamp, Vortex and Free play. A level phone lets the mix settle.
- Chrome checks cover both axes, fast reversals, mixed materials, picking through displaced pixels and return to rest. Check the throw and physical direction on a pendant before release.

## Folding mirrors · local candidate

- Kaleidoscope keeps its flowing lace and Crystal cave keeps its lit facets. The original look carries through recording and export. During replay a press on a mirror freezes the displayed picture, including a partially blended frame. Drag toward the centre or trace a circle to fold paired mirrors. Drag outward to open them and lift to return to the recording. The centre stays put. Holding still keeps the exact pose. Lifting resumes at the held point. Adjacent Mirror tiles slide in opposite directions.
- Chrome checks compare the original colours and touch maps at six fold counts, 12 JPEG exports and all six tile grids. A coordinate pattern verifies every pixel through taps, holds, inward drags, reversals and release. A previously recorded frame retains its baked artwork.
- On a compatible pendant, compare the two effects at rest, then hold near the rim, sweep inward, reverse a circle and release. Check the centre, clear edges and the first touch across a mode change.

## Portable motion · local candidate

- **Name on pendant** starts with the Studio name or the selected filename. Edit it just for this send, or leave it blank for a slot label. A receiver advertising NAME1 gets the name and 128 × 24 text mask before the usual frames. The optional packet takes 584 bytes of storage. Downloaded files stay unchanged.
- **Checked with mock serial** — direct, saved and imported names, 48 Unicode characters, accents, emoji, packet checksums, rejection before sending any frames, and fallback to older receivers. On a physical pendant, check readability, persistence after restart and a near-full named transfer.
- **Export → Pendant .bin** carries the finished 12 fps frames, mode, fold and grid settings, force parameters and projected material response. **Send .bin** opens a copy in a fresh browser. Direct and browser-saved sends negotiate receiver support. Commands, procedural checkpoints, legacy JPEG playback and existing ZIP contents remain available.
- **Checked in Chrome with mock serial** — mixed Soap bubbles and Koi, Free play into Mirror tiles, generated return, byte-identical direct, saved and imported transfers, rejection of damaged files and older receiver fallback. The software checks cover all 21 mode programs. They do not establish identical motion on hardware.
- **Next on a compatible pendant** — replay a mixed recording through a mirrored cut and the return. Try a tap, sustained drag, lift, tilt and sound. Check repeated sends near the storage limit and confirm old slots survive a rejected file.

## Public paint desk

The public build has four work areas. Old audio links return to the full desk. Keep track selection, audio analysis and visualizers in the separate local prototype. Check the four phone navigation buttons and preserve active takes when switching views.

## Round display and ready-made scenes · local candidate

- **Painting speed** — reuse mirror angles until the fold count changes, skip interpolation of empty paint and precompute the three response channels for each material. Check that switching folds and erasing paint leave no stale colour or touch response.
- **Paint** now chooses stroke size and spacing for the selected brush and projection. Moving Material size switches to manual control. Check Auto size for pendant to resume. Earlier strokes keep their size. The same recording commands carry the percentages. Clear the distance from the previous stroke on release so a large Moon jelly drag cannot leave an out-of-range opening checkpoint.
- **Display** pairs the material lighting in Studio and the portable loop renderer. Kaleidoscope reuses symmetric projections while leaving touch in screen space. Live painting skips a material mask readback except where the grain simulation needs it. Recording retains the touch mask. The browser check covers all 120 shelf combinations, black starts and visible RGB565 strokes.
- **Eyes** use the painted colours for layered iris fibres, a wavy inner ring and softly lit whites. A small reflection trails the gaze. Check sparse strokes, changing focus and blinking in all three eyes. Keep the pupil centre clear and reflections out of touch masks.
- **Navi** opens in a separate window. Studio draws the wings, glow and woodland directly at 720 × 720 RGBA. Both render sizes use the same 240 × 240 motion and touch coordinates. The pendant path draws RGB565 at 240 × 240. Six eight-beat dances alternate strong strokes and glides. The far wing folds behind the glow. She rolls on alternating sides during free flight. Double-tap either half to cue a roll, tap once for colour or hold to guide her. Optional microphone input adds immediate pulses and adjusts the dance to the beat. Check both sizes across clock rollover, pointer alignment on small screens and microphone shutdown on pause, cancellation and hidden tabs. Keep the downloadable firmware kits separate.
- **Ouroboros** carries a single travelling bend around the coil and keeps the same joints when play begins. Inner mandala layers fade in at the centre. Check rapid bites, a held start, release and the return to the rim.
- **Orbit Explorer** distinguishes parking from a flick, accounts for moving stars and shows where a throw crosses a well. Check gold charge, the outward transfer, free flybys, and nested views during linked and onward travel.
- **Next on hardware** compare short and long drags, first response after a tap, frame pacing through successive bites and dense mixed loops. Confirm colour and fine detail at actual size. Browser and host comparisons alone cannot establish physical touch latency.

## December 21, 2026 · Local audio mixer

Three audio visualizers share one analyser and one 240 × 240 display. The mixer supports bounded drift, shuffle with locks, undo and a mobile preview. Test long loops on a physical phone for heat and dropped frames. Preserve the existing canvas and loop formats. Audio remains a browser preview.

## December 20, 2026

Pixel melt now uses a persistent grain bed, manual and optional device tilt, reversible gravity, re-forming and interactive replay. The browser tests use simulated orientation events. Next compare left, right, level and inverted poses on a real phone and verify the saved timing on authorized hardware. Keep command-only and rendered playback distinct.

Studio closes a new take at Stop. Keep clip blends internal, preserve both endpoints and reuse the generated motion in replay, browser saves, animated PNG and rendered USB frames. Large projection changes use spatial transport and may still show a change of shape. Existing saves and WOOK command formats remain unchanged. Next compare a new saved loop with a prepainted opening across several wraps on a physical pendant. Check timing and the USB size limit separately from procedural command playback.

Export accepts a file name for downloads and browser saves. Firmware kit ZIPs keep the name and number duplicates. Existing unnamed saves retain their numbered labels. Binary formats and pendant navigation are unchanged.

## Pendant flash safety

The [firmware checks](firmware/README.md) validate the downloadable kits and exercise installer failure paths offline. Pending physical verification includes clean install, app-only update and interrupted-write recovery for each affected board profile. Record the exact binaries and board revisions tested before promoting a firmware change.

## Native procedural loop playback

New Pixel Melt takes record the public grain bed in rendered frames, including tilt and re-forming. Keep procedural export hidden for these takes until the receiver can reproduce the grain bed. Existing tile-based files still play in the simulator.

The [portable loop prototype](firmware/procedural/README.md) generates Soap Bubbles, Glitter, Ink Drop, Lava, Moss Gel, Plasma, Sea Foam, Koi, Anemones and Moon Jellies from WOOK in Free Play, Mirror Tiles, Kaleidoscope, Vortex, Prism Bloom, Pixel Melt, Lava Lamp, Crystal Cave, Solar Flare, Glass Eye, Feline Gaze and Particle Iris. The materials exchange motion, refract together and respond independently to touches. Hot Lava can burst soap films. Native comparisons cover these materials and mixed playback across clip seams and wrap, animated palettes, touchback handoff and the three clip blends. Continue with exact Studio raster parity, broader mixed-scene comparisons, and physical display timing and verification. Ink Drop reconstructs wet paint from the brush and timing history before capture. The WOOK file can carry that history into an effect change and rebuild it during a backward seek. Sea Foam retains its opening raft, animated colour, drainage, and the small pulse from a collapsing film. Moss Gel restores its growing clumps and rebuilds their stems, leaves and dew as pressure changes. Plasma restores pole positions and brush links, regenerates live arcs, and exchanges force with conductive Glitter and growing Moss Gel. Koi restore their active school and coat deck and redraw their seeded markings, fins and scales as they swim. Anemones restore their form deck and joint motion and redraw all eight crown forms, including retraction from touch and bending from passing Koi and Lava. Very fine Koi markings and Anemone strokes preserve their ink weight as they cross display pixels. Moon Jellies restore their opening bell, arms and wake, follow Studio’s glow tempo and use the same phase-aligned clip seams. The portable stroke renderer rounds their bends and keeps overlapping turns filled. Mixed contacts transfer spin back to the bell, so later tentacle motion and Glitter coverage follow the Studio take. Particle Iris uses round dashes spaced along the curved eyelids. The three eye modes retain the sampled lens clipping used by accelerated Studio captures. Glass Eye and Feline Gaze draw both solid lids and their corneal reflections from the saved pose, including overlapping lid strokes during a blink. The sampled rendering path blends the soft arcs and tessellated glints over the iris, including partial image coverage along the lens rim. The browser simulator reproduces live mode and mirror-grid fades, including overlapping fades and reduced motion. Pixel Melt records the tile sampling geometry and rebuilds the visible paint from the procedural lead-in when capture starts with existing blocks. The browser firmware simulator opens supported WOOK files and accepts a Studio export directly. The simulator download stores the existing supported paint at the first captured frame, the Studio physics schedule and fractional brush inputs. Eligible saved loop exports now ship alongside the legacy command files in preset packs, with a self-contained offline simulator. Glass Eye captures the moving pose and rebuilds the painted lens and eyelids. Feline Gaze reconstructs its separate anchored particle simulation from procedural seeds and the opening paint state. Particle Iris shares that particle simulation and adds procedural grain lighting, scatter cues and playback touchback. Prism Bloom rebuilds layered petals from the paint that formed them, including rings retained from before capture. This covers all 12 selectable effects for all ten shelf materials. Physical pendant checks remain separate.

Procedural exports retain the specific soap film Studio popped when two films overlap. Older exports still use their recorded position and radius. The installed pendant loop transfer remains a separate path.

Pixel Melt retains the quantized alpha and premultiplied colour of the source texture as its tiles fade into falling drops. Browser comparisons still track differences in the live material that supplies those tiles.

Plasma's thin channels and forks use the same directional ink coverage as Studio's hairlines. Crossing segments retain their additive light.

Moss Gel rebuilds thin curved stems and leaf veins with the shared hairline coverage, using ordinary paint blending at their joins. The broader stems, leaf silhouettes and dew continue to come from the saved growth state.

Eye playback touch uses a shared response for a single material and a projected response for mixed paint. During a recorded mode fade, touch follows the dominant clip and carries the outgoing material response through the handoff.

Particle Iris now uses one edge per quadrant for its smallest grains in sampled captures. The highlights retain the same motion and lens clipping.

Particle Iris places its sampled eyelid dots using the short chord lengths and rounded caps used in live Studio. The two dashed strokes stay separate through a blink.

Live mode and mirror-grid fades now match Canvas opacity rounding and use subpixel interpolation through the final blend.

Pixel Melt records and renders tile ages using the same hundredth-of-a-millisecond clock, including tiles carried in from before recording.

Pixel Melt now records the tile ranges that Studio actually replaced. The renderer reconstructs the color and texture in those ranges from procedural paint.

Koi coat, Anemone disc and Moon Jelly bell details now apply clipping to each paint operation, matching the order used by Studio.

Moon Jelly keeps the gradient precision through screen blending and draws its bell rim and diameter as one path. Narrow stroke differences still vary with the Studio Canvas backend.

Moon Jelly stores each tentacle coordinate at uniform subpixel precision in the same four bytes. This keeps more of the small changes in motion that move the glowing tips and nearby Glitter.

Crowded Moon Jelly scenes now keep six bytes per tentacle coordinate and use Studio’s order of operations for each step. The 120-frame regression checks a crowded school through the original cut and loop wrap.

The procedural path rasterizer now reuses the edges that cross each display row. This speeds up dense reef scenes while keeping their coverage and colors.

Studio and new Moon Jelly exports now round each completed physics step to the same fine grid. The crowded full-minute regression stays aligned without adding saved poses. Versions 29 and 30 retain the existing command and checkpoint layout.

Glass Eye replay now uses Studio’s fine-brush magnification for Moss Gel, Plasma and Sea Foam. The iris renderer shades only texture rows that the moving lids can reveal. Glass Eye replay also preserves paint along the edge of the rotated source copies that colour the iris. The sampled renderer reconstructs the solid Glass Eye and Feline Gaze lid strokes from their cubic curves and quantized outline vertices. Studio now applies Glass Eye brush inputs, gaze and timing at the precision already stored in WOOK. A live mixed-scene regression compares the tentacles and Glitter through taps, drags, holds and releases on phone and desktop.

## December 15, 2026

Orbit and Ouroboros now reuse drawing and movement calculations in the native firmware. Browser Orbit limits crowded transfers per spiral, checks the complete arrival system and regenerates galaxy particles on demand. Ouroboros reuses its rim segments and paths. Compare native touch response, frame pacing, memory headroom and power on each board before claiming hardware gains.

Medusa replaces the round48 frame and the brass porthole on the paint desk and Chumbii. Both standalone presets share the new front. The wider opening, four separate tentacles and pixel cord are for Studio. Removed the Device info menu button and its popup. Keep clear of the artwork at the smallest width. The 240 × 240 drawing buffer and all export formats stay unchanged. The authorized frame change updates only the two tank fingerprints. Physical testing remains separate.

### Version 40

Studio's Export dialog offers a direct .bin download or a saved loop on the firmware page. The page can include selected loops alongside the kit, send saved frames over USB and return to Studio. The WOOK and LOOP1 formats and firmware builds stay unchanged.

### Version 39

Five-colour transfer from GitHub 64c399ed and Sites 5ba23f62. Updated the approved tank exterior CSS only. The porthole, browser movement, renderers and editor remain pinned. The firmware now reads CHUM2, keeps CHUM1 support and offers eight preset combinations across seven board profiles. Chumbii, Orbit Explorer and Ouroboros are selectable independently. Studio also links to the interactive browser versions. Firmware renders a translucent bell and folded arms on the 240 × 240 canvas. Hardware verification is outstanding.

### Version 38

The Download firmware tab replaces Compare detail. The requested Colour by part controls use the saved 4cee953 editor and its matching renderers with five pixel sliders and square swatches. Independent colours stay in Studio. Physical board checks remain open.

Earlier local preview based on GitHub 42598c79 and Sites aad50db9 with the paint desk details pass. Five menu views share the existing pendant. Audio protects active capture. The transfer windows use the desk theme. A user-approved background and palette slider style change updates only the tank CSS fingerprint. Both renderers, the swimmer and tank markup stay pinned.

Local follow-up to v37. Added the brush and mode readout, pixel pencil, coordinates and illustrated audio buttons. Kept keyboard focus on selected tools. Fixed the Canvas link opening an audio preview after a reload. Audio controls now accept dropped tracks and put the file picker beside the visualizer controls on phones. Help and Device info use paint desk windows.

Polished the paint desk menus and tool labels while keeping the Silkscreen headings and pixel art. Restored lavender selection feedback, paired Export and Clear loop on small phones and aligned shelf links below the mixer.

Restored the original pixel paint desk, simulator and gesture guide. Retained the strangedream footer and local file playback. The release checks use a silent WAV from the browser file picker.

## December 14, 2026

Studio redesign based on v33. Audio uses local files only. The visualizer picker uses static graphics and the release test selects a silent WAV. The illustrated stage can switch to a plain background. Mix it up uses normal brush commands and preserves existing paint. Save image captures the round display as a PNG. Expanded view includes a stop control, and the Touchback guide has mode search.

Local refinement after v30. Effect icons come from the painted 240 × 240 display. The canvas shows the current gesture and follows automatic touchback across cuts. An empty mode change no longer creates a take. Earlier paint is flagged as preview only. Replay eases the blend between adjacent samples while keeping the same command format and rate.

All six audio previews respond to touch. A seek or track change clears the prior ring history. Physical pendant testing remains separate.

Added Send loop for standalone Chumbii firmware. Check transfer, playback timing, power-cycle retention, switch and interruption recovery on physical hardware. Browser tests use simulated serial streams.

Glitter in Natural colours uses a blue and teal foil mix with angle-dependent rainbow reflections, a second blue-green flash as pieces turn and stronger scarlet and orange flashes on narrow cuts. Check the hexagons, strips and fine flecks in Free play, then replay a stroke and check palette overrides. Physical pendant appearance remains unverified.

Added a brass diving porthole, pixel palette slider and pendant preset panel. The approved exception updates only the tank markup and CSS fingerprints. The December 11 motion, both renderers and their dependencies remain locked. Next, implement the CHUM1 receiver and native swimmer in firmware, then test saving, reboot persistence, gestures, frame time and touch latency on the pendant.

Eyes now offers Particle iris, Glass eye and Feline gaze. Compound eye, Stardust eye and Oracle eye have left the shelf. IDs 17–19 remain reserved for prior loops. Material colour lights the eye only when paint is visible. The scatter control drives the live particle response. Glass focus and feline dilation now ease in and out around the recorded gaze. The 240 × 240 browser preview and the loop command format are unchanged in size.

Restored Chumbii from the December 11 preview at `68bec65`, including the rolling bell and long threads between the fronds. The user locked this version. The shared release checks compare the WebGPU sources and bundle, Canvas renderer, motion dependencies and tank markup and styles with the saved snapshot. See [the lock instructions](AGENTS.md#chumbii-edits).

## December 13, 2026

Kaleidoscope folds every material through the moving mirrors. Koi markings remain visible at four folds with no separate foreground. Mirrored touches share a source, and playback reshapes a recorded wedge when Folds changes. The recording format stays the same.

Plasma (13) grows branching streamers, links charges along a drag and excites nearby Moss gel (10). The gel supports rooted spring shoots with leaves, droplets and capsules. Both tools retain their palette tracks and touch masks.

Anemones rotate through eight seeded forms and react to brushing, passing Koi and hot Lava. Lava uses a continuous heat and density field. Free play forms cooling crust and Lava lamp circulates molten lobes. Material IDs 6 and 20 retain their recorded meanings.

Prism Bloom contracts during capture. Fresh strokes fill the outer ring after 1.5 seconds. A continuous stroke starts another ring after 3.2 seconds. Stop holds the last arrangement for editing, and replay follows the captured sequence.

The Studio, Motion and Eyes banks omit Oil paint, Ripple pool, Neon weave, Spiral shell, Aurora and Moire silk. Soap bubbles is the default. Slime bucket, Honey spoon, Ferrofluid and Liquid chrome have left the shelf. The legacy IDs stay reserved.

Koi and Anemones use the shared flow and contact simulation. Natural cycles through a shuffled set of 16 koi varieties. Rainbow and Custom colour individual fish with moving palette tracks and persistent blotch shapes. A take selecting either new tool uses loop version 10.

## Studio design rule

Every mode starts black. Deposited material supplies the visible shape, colour and texture. Apply the mode to the material and leave unoccupied pixels black.

## December 10, 2026

The paint desk has a top loop mixer and Chumbii launcher, two material shelves, four effect banks and a colour palette beneath the pendant. On phones, the bottom toolbar jumps between the canvas, materials, effects, palette and audio.

## December 6, 2026

| Request | Status | Acceptance check |
| --- | --- | --- |
| Loop mixer Clear loop | Browser tested | Clear a stopped or playing take and reset the timeline while keeping the live paint, mode and effects available for further touches. |
| Collapsible Audio visualizers | Browser tested | Hide and show audio controls during playback while retaining the selected visualizer, track and A/B points. |
| Playback touch continuity | Browser tested | Preserve fast swipes between frames, track drags past the rim, mirror the material response in every tile and blend gestures across recorded modes. |
| Mirror tiles | Browser tested | Set a 1 × 1 through 6 × 6 grid before or during recording. Preserve the grid across mode changes and follow it during touchback. Export grid changes in version 9. |
| Material movement during loop playback | Browser tested | One adaptive touchback follows the recorded mode in all 21 modes. Each has its own tap, hold and drag response. Preserve differences in weight, lift and drift across mixed materials. |
| Particle Iris material playback | Browser tested | Bubble rims and glitter flakes stay together on tap, follow a hold and return to the moving iris on release. |
| Feline Gaze | Browser tested | Material colours drive the iris. Preserve the slit, fine radial texture, reflected light and dilation. |
| Prism Bloom | Browser and simulator tested | Recorded and pre-existing rings preserve their paint, contraction, phase and touch response. |
| Spiral Shell | Browser tested | A growing spiral with visible chambers responds to horizontal and vertical movement. |
| Aurora | Browser tested | Flowing curtains of light follow a touch and relax after release. |
| Crystal Cave | Browser tested | Faceted crystals respond to moving light and fold count. |
| Pixel Melt | Browser tested | Break the painted texture into grains. Tip, settle, re-form and release them. |
| Black canvas and material-driven modes | Browser tested | Empty displays stay black. Live shapes sample deposited colour, texture and coverage. Scene illustrations are confined to the mode picker. |

The device has two buttons. Playback automatically uses the gestures for the dominant recorded frame, including across clip blends and loop wraps. A held finger carries through mode changes.

## Verification notes

- Checked all 21 empty canvases. Each stayed black. Verified initial deposits with all 18 materials in Pixel Melt, captured and replayed slime, glitter and bubbles, and switched existing Free play material into Pixel Melt.

- Recorded Soap bubbles and Glitter separately in Particle Iris. Checked tap, hold and release during playback. Shapes come from the nearest recorded preview frame, so fast-moving edges can soften during blends.
- Compared Ink drop and Slime bucket on Feline Gaze. The recorded iris took on violet and green respectively.
- Checked the four scenes at fixed time with horizontal and vertical input, then restored the neutral position. Checked Crystal Cave at 6 and 10 folds.

## Earlier simulator work

Implemented in the browser — loop capture and export, playback blends, Ripple tap and hold responses, Kaleidoscope, adaptive gestures for each recorded mode, material placement inside moving irises and the Touchback guide. Physical pendant playback needs verification against firmware and hardware.

## Chumbii

The Interaction modes shelf opens a round pendant preview. One moon jelly swims autonomously. Tap to call, hold to draw him closer, drag to stir the tentacles and flick to impart momentum. The tank uses its own clock and canvas, outside the recorded mode bank. Physical pendant behavior is unverified.

Chumbii pauses to inspect a tap, leans toward a slow stroke near his bell, and rolls once in the direction of a circle around him. During the roll, light follows the swirl around the bell’s radial canals. The 240 × 240 circular display shows a window into open water. His bell and frills can pass beyond the rim as he swims, then drift back into view. The browser samples the lens at display resolution up to 1536 pixels across. The four mouth fronds shorten in the wake and unwind at different rates. Water drag carries the last part of a twirl after the glow fades. Open the touch guide inside the tank for the gestures.

The WebGPU tank opens with Aurelia’s original palette, bell, arms and swimming cycle. Drag Palette to shift the crown, inner bell, shaded faces of the center ribbons and glow together against the blue water. Out-of-range colors soften automatically. Two quick taps on his bell send seven colored pulses across his bell and frills before his usual palette returns. He turns bell-first toward a touch, and the rim brightens on the swim pulse. Both ends of the slider restore the original colors. The browser remembers the setting.

Four translucent oral arms attach to the inner bell. Short, cupped frills gather above the longer folds and move with their seams. A shorter seam near each free end encourages a curl. Contraction feeds a traveling water jet. The upper folds cup inward first and the lower lips follow, then loosen during refill. The free frills clear the moving skirt through turns.

### Local procedural USB transfer

Send loop now negotiates WOOK1 on the procedural receiver. It sends the saved state-bearing WOOK recording when available and keeps the original command file readable. The existing LOOP1 devices receive the compatible frame path and show its touch limitation. The local Loop 4 receiver acknowledges a session load after checking the complete payload. The preview remains separate from the installed library.
