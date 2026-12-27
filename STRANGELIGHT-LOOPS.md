# Wook Studio loops on Strangelight

Wook Studio downloads `wook_loop.bin` from **Export → Commands (.bin)**. It contains the starting settings and the actions taken during capture. Captures retain active clips and their settling tails. They start with an empty paint layer on the device. Coordinates and pressure are quantized, and the renderer determines the final pixels.

## Lighting and transport

Studio starts with **Light** on. A lit take uses rendered frames for pendant transfer, with colour-preserving JPEG sampling when it fits the existing WT02 budget. Its automatic touchback, available WBP1 spans and timing stay with the frames. **Animation** preserves the rendered look as well. **Commands (.bin)** remains available as a gesture file. A command player renders it with classic optics. To use the procedural simulator or a command-only receiver, turn **Light** off before capturing a supported mode. Pixel Melt tilt and moving grain positions also need rendered frames.

See [Studio light](LIGHTING.md) for capture limits and checks. The stored mode and material numbers are unchanged.

## Sampled iris clipping, version 28

A capture using Particle Iris, Glass Eye or Feline Gaze uses version 28 when Studio detects sampled clipping for the transformed iris image. The file keeps the version 27 checkpoint and clip command layout. The version selects four rotated subpixel samples for the lid and iris paths at replay. The sample locations within a display pixel are (0.375, 0.125), (0.875, 0.375), (0.125, 0.625) and (0.625, 0.875). The lens image remains procedural. Software-clipped captures continue to use the same version they used before this change, and their edges are rendered with the existing analytic approximation.

## Moon Jellies, version 27

Moon Jellies use material ID 18. The tagged `SNP2` particle record contains position X and Y, radius, X and Y velocity, phase, age, size, angle, turn, spin, swim phase, period, pitch and hue as fifteen binary64 values. Append the arm count (nine for a dish, five at an iris site) and pending retirement flag. Each arm has its phase and resting segment length in binary64, then thirteen nodes. Each node stores X and Y and the previous X and Y in binary32. End the body with its tagged tint. All fields are little-endian.

After each population's Koi and Anemone deck records, append the jelly stroke tip ordinal or 65,535, followed by the count of pending jets, both unsigned 16-bit integers. Each jet has X, Y, X and Y velocity and radius in binary64. After the last population, write the opening glow phase as a binary64 fraction of a beat. Opcode 55 releases the Moon Jelly brush stroke. Opcode 56 carries the drawn glow phase as an unsigned 24-bit beat fraction in units of 1/16,777,216. It is applied in render order, including before mode-specific sampling and at retained effect layers.

The first cue of every authored clip is opcode 57. Its first byte gives the overlap with the next clip, including wrap. The other bytes are zero. The overlap is 0–16 and at most a third of either adjacent clip. Studio uses the same circular glow-phase distance and length penalty for its preview and the exported overlap. A hidden procedural lead-in carries drawing state but has no overlap cue.

## Anemones, version 26

Anemones use material ID 20. The tagged `SNP2` particle record stores X, Y, radius, X velocity, Y velocity, phase, anchor X and Y, age, size, beat, rotation, tilt, recoil and flash as fifteen little-endian binary64 values. Append the 32-bit generator state for the arm arrangement, the form index (0–7 in Studio's ordering), its natural colourway (0 or 1), the arm count and the pending retirement flag. Then write six little-endian binary32 values per arm in order: swing, swing velocity, tip angle, tip velocity, retraction and impact. End with the standard tagged tint. Playback generates the arm lengths, widths, curvature and spacing from the seed and renders the disc, arms and highlights from the live joints.

For each saved population, write the Koi deck record described for v25, followed by the Anemone deck and tip with the same layout and form indices 0–7. The main dish comes first, followed by the iris if its surface is present. Opcode 55 also releases the Anemone brush tip. Tapping a crown retracts it, dragging applies brush forces, and Koi or Lava contacts bend nearby arms. The dish keeps 24 live crowns. Particle Iris can keep one per site.

## Koi, version 25

Koi use material ID 19. The tagged `SNP2` particle record stores X, Y, radius, X velocity, Y velocity, phase, anchor X and Y, age, angle, size, tail beat, cruise speed, bank rate and the two components of the schooling impulse in that order as sixteen little-endian binary64 values. Append the 32-bit generator state at the start of the markings, an eight-bit coat index (0–15 in Studio’s natural ordering or 255 for a tinted fish), and a flag byte. Bit 0 records a tinted fish’s wrap pattern and bit 1 marks pending retirement. Then write the standard tagged tint. Particle Iris sites accept one koi per site and use the same position records as other anchored materials.

At the end of the checkpoint, append the main dish’s coat deck followed by the iris deck if its live surface was saved. Each deck starts with the eight-bit count of remaining coats and the last dealt coat, or 255 if none was dealt. Write each remaining coat as one byte in deck order, with the next coat at the end. End with the two-byte ordinal of the current koi brush tip in the population, or 65,535 after release. Opcode 55 releases the Koi stroke in the same way it releases a Plasma stroke. The replay generates each fish’s fins, scalloped markings, scales and reflected light from its state and live palette.

## Plasma, version 24

Plasma uses material ID 13. Its tagged `SNP2` particle record stores position X and Y, radius, velocity X and Y, phase, anchor X and Y, age, size, power, focus X and Y, local density, warmth and the last discharge endpoint X and Y as seventeen little-endian binary64 values. Append the earlier linked pole’s zero-based 16-bit index among the Plasma poles in the same population. Use 65,535 for an unlinked pole. In the following byte, bit 0 marks a present discharge and bit 1 marks a pole awaiting retirement. Then write the standard tagged tint.

Opcode 55 ends the current paint stroke for a Plasma brush link. Bit 0 in its first byte releases the main dish, and bit 1 releases Prism Bloom’s separate brush. At least one bit is set and the remaining two bytes are zero. Each iris site starts its own stroke. The playback solver reconnects live poles, exchanges momentum with other material, and generates the bright channels, forks and sparks from their state. The checkpoint and event stream share the 256 KiB file limit.

## Moss Gel, version 23

Moss Gel uses material ID 10. Its tagged `SNP2` particle record stores X, Y, radius, X velocity, Y velocity, phase, root X, root Y, age, size, reach, lean, press, squash, compression rate and charge as sixteen little-endian binary64 values. Write a byte for the dew capsule, zero or one, followed by the standard tagged tint. An iris site can also use ID 10. Its attachment uses the same position record as the other anchored materials.

Version 23 restores the planted clumps at arming and applies the recorded brush contacts and physics steps. Replay grows the stems from their roots and renders the leaves and dew from the plant’s state. A take with existing moss uses version 23 when another brush is selected at arming. The opening state and event stream share the 256 KiB file limit.

## Sea Foam, version 22

Sea Foam uses material ID 17 in brush cues, iris site recipes and tagged `SNP2` particle records. Each existing foam film stores its X and Y position, radius, X and Y velocity, phase, age, warmth, angle and aspect as ten little-endian binary64 values, followed by the tagged tint. The fields describe the live raft at arming. The simulator advances its drainage, soft contacts and flow using the recorded physics cues. The height field and lighting are rendered during playback.

A take with Sea Foam in the opening checkpoint uses version 22 even if a different brush is selected at arming. Capture with an existing Prism Bloom or Pixel Melt history can use the hidden first clip from version 21.

## Ink Drop, version 21

Ink Drop uses material ID 5 and the tagged `SNP2` checkpoint. When recording begins with no prior ink, the checkpoint captures the scene at arming. Replay generates the water velocity, pressure, dye, palette phases and wisps from the brush commands and recorded physics steps. Existing ink uses a checkpoint taken before the paint began and a hidden first clip that rebuilds the opening scene from its brush history. This includes material and mode changes and the existing drawing cues for retained Prism Bloom rings and Pixel Melt tiles.

Header byte 11 is zero for an armed checkpoint and two for a take with a hidden first clip. The hidden clip still has length one and carries no display opcode. Version 21 accepts a hidden first clip starting in any supported mode and allows mode changes inside it. The visible timeline starts immediately after the hidden clip and still uses the version 14 display cues. The same hidden commands run again when the replay starts over. The simulation commands and opening checkpoint share the 256 KiB ceiling.

## Prism Bloom, version 20

Takes that use Prism Bloom (mode 4) use the version 19 tagged checkpoint. Header byte 11 can mark a hidden first clip as in Pixel Melt. For a take that starts with existing rings, the opening checkpoint stores the dish from when Prism Bloom began. The hidden clip replays the paint, timing, and hidden draw cues that formed those rings, including a seal when a previous recording stopped. The same ring state is reconstructed when seeking back or wrapping the loop.

| Opcode | Arguments | Action |
| ---: | --- | --- |
| 49 | Unsigned little-endian 24-bit inner radius at 65,536 units per pixel | Open the first ring at zero using the main paint dish. A positive inner radius opens a fresh outer paint dish and offsets its phase by half a petal. |
| 50 | Three zero bytes | Unseal the active ring on a brush stroke. |
| 51 | Substeps, flags, reserved zero | Advance the active ring using zero through ten independent physics substeps. Bit 0 enables contraction over the current clock interval. Bit 1 marks a sealed ring, which has zero substeps. Write this cue immediately before the main physics cue. |
| 52 | Plane followed by two zero bytes | Rebuild the active layer on plane 0 for color or plane 1 for touch response. Write the ring's footprint as opcodes 32 through 34 immediately before this cue. |
| 53 | Three zero bytes | Seal the active ring as capture stops. |
| 54 | X, Y and radius | Pop a film in the outer paint dish using the same coordinate bounds as the main dish pop. |

The simulator renders each layer from the live pigments and ring geometry. The file carries no rendered layer, frame, or material response image.

## Particle Iris, version 19

Takes that use Particle Iris (mode 5) use the tagged iris checkpoint and site commands from version 18. An opening Particle Iris pose uses the four eye fields from version 17. Opcode 47 follows the eye-focus cue inside a physics batch. It stores the live scatter strength after applying the selected scatter setting. Opcode 48 carries the same quantity at draw time, so a change to the setting can affect the rendered grains without shifting a prior simulation step. Both fields are unsigned little-endian 24-bit values at 1,048,576 units per whole value and may range from zero to two.

The renderer rebuilds the illuminated grain rings and the current field from those inputs. In playback, group the generated films and foil by their projected shapes before displacing their light under a tap, hold, or drag. Preset packs contain particle recipes and recorded inputs without storing rendered pixels or the playback touch field.

## Feline Gaze, version 18

Takes using Feline Gaze (mode 16) use the tagged `SNP2` checkpoint. An opening Feline pose uses the four fields from version 17. All version 18 checkpoints also append the iris state. Byte 0 means no sites, 1 means seeded sites awaiting their first draw, and 2 means seeded sites with a running particle bed.

After state 1 or 2, store the site clock and refresh accumulator as binary64 seconds, then a byte for the refresh cursor. Store all 51 site recipes in order, each with material, unsigned little-endian 32-bit seed, binary64 scale, the standard tagged tint, and binary64 last replacement time. State 2 then carries the bed’s binary64 physics time, soap-film and spray counts as bytes, a 16-bit particle count, and the byte for shared current. Follow with the corresponding film, spray, and tagged particle records and current data. At the end, append the site ID and two binary64 anchor coordinates for each film and then each particle, in population order.

Opcode 44 announces initial creation of the field. Opcode 45 supplies the independent substep count, from zero through ten, before the main dish’s physics opcode. Opcodes 40 through 43 carry the eye state. Opcode 46 removes the soap film at the exact iris site in its first byte and leaves the other two bytes zero. Seeded site emission, local replacements and the anchor motion reconstruct the iris, with no raster textures in the file. The round iris and pointed slit are reconstructed during playback. A Pixel Melt prelude can remain present when a take also uses Feline Gaze.

## Glass Eye, version 17

Takes that use Glass Eye (mode 15) use version 17. When the saved checkpoint is in Glass Eye, append four little-endian binary64 values in this order: pupil X, pupil Y, blink amplitude and focus. X is between 77 and 163, Y is between 91 and 149, and blink and focus are between zero and one.

A timed physics batch can end its input cues with four consecutive pose opcodes before opcode 23. Opcode 40 is pupil X and opcode 41 is pupil Y, each an unsigned little-endian 24-bit value at 65,536 units per pixel. Opcode 42 is blink amplitude and opcode 43 is focus, each at 1,048,576 units per whole value. These cues drive the lens projection, the gaze-linked current, and the fluid displacement as the lids open and close. Painted lens color and reflections are generated during playback. Header byte 11 keeps the armed checkpoint and Pixel Melt history behavior from version 16.

## Pixel Melt, version 16

Takes that use Pixel Melt (mode 9) use version 16. The checkpoint belongs to arming, or to entering Pixel Melt when the take opens with tiles already on the dish. Opcode 37 records the draw time in unsigned hundredths of a millisecond since the procedural capture began. Opcode 38 packs the left, top, exclusive right and exclusive bottom tile indices in four consecutive six-bit fields, with the left index in the least significant bits. It follows the draw time and can repeat in consecutive range and birth pairs. Opcode 39 carries the birth time in the same units. A range identifies which four-pixel tiles are eligible for sampling. Recreate each tile's texture, coverage and average color from the procedural paint at that draw, then use its age and column to place its fall, trails and landing on the circular rim. The response plane samples material properties through the same geometry. The file carries no tile images.

Header byte 11 is zero for an armed checkpoint with an empty melt surface. A value of two marks a hidden first clip with length one. Its commands reconstruct the paint and tiles before capture started. This clip has no display cue, uses the same clock as the visible clips, and does not count toward the playback timeline. The visible clips still carry one captured display cue per recorded tick. Rebuild the hidden clip after seeking backwards or wrapping. The prelude and visible commands share the 256 KiB file limit.

## Vortex, version 15

Takes that use Vortex (mode 3) use version 15. Every captured tick includes a display cue as in version 14, including takes with no live fade. The checkpoint uses the same footer and particle layouts. If its saved mode is Vortex, append five little-endian binary64 values after the shared current data, in order: center X, center Y, spin, target spin and inward pull. Append one byte indicating whether the current stroke moves the center. Check that the center is within 78 pixels of the display center, both spin values are within ±2.7, the pull is between 0 and 1, and the last byte is 0 or 1.

Opcode 36 reserves three zero bytes and precedes the optional brush coordinate residuals and a Vortex stamp. It marks a stationary dab during an existing contact so that the stamp leaves the drag behavior intact. An ordinary stamp chooses between moving the center or spinning the current based on the contact position. Line cues move the center or change the target spin. Advance the current before the material solver at each recorded physics substep. Entering Vortex from another mode resets its current.

## Live effect fades, version 14

A procedural take with a live effect or mirror-grid fade uses version 14. Render the earlier displayed scene from the recorded physics and display cues, then use it as the outgoing source for Studio’s fade. A second change during a fade freezes the composite already on the display. Apply this live fade before the selected clip overlap and playback touchback.

Opcode 35 carries the eased fade progress as an unsigned little-endian 16-bit value. A value of 65,535 shows the new scene alone. Bit 0 of the remaining byte freezes this display for later fades. Bit 1 marks a captured frame. Bit 2 enables Studio’s expansion of the fading source by up to 2.4 pixels per side. Reduced-motion captures leave bit 2 clear. Each recorded tick ends with exactly one captured display cue. A cue with both bits 0 and 1 serves as both the captured frame and the next fade’s source. A cue with incomplete progress requires a prior frozen display.

Version 14 keeps the version 13 checkpoint and timing layouts. Header byte 11 is zero for a checkpoint taken when capture is armed, before any recorded cues are applied. A value of one uses the first captured display as the checkpoint when the arming state was unavailable. In that case the first display must have no active fade, and its simulation cues are consumed without stepping the restored state. The renderer rebuilds the frozen displays during rewind. The file contains no frame images.

## Lava particles, version 13

The firmware-simulator download uses version 13 when a take contains Lava. It preserves version 12 timing and brush inputs. A first-frame checkpoint containing Lava uses the `SNP2` footer magic to identify the tagged particle layout. A take that introduces Lava after its starting frame may still use an `SNP1` checkpoint.

In `SNP2`, the palette count, active palette index and each tint’s palette index are unsigned little-endian 16-bit values. This allows up to 302 simultaneous palette tracks. Use an unsigned 16-bit count for the combined particle population, up to 440. Preserve the particle order so retirement and mixed contacts match Studio. Each entry starts with one material byte followed by its fields and tint.

| Material | Binary64 fields before the tint |
| --- | --- |
| Glitter (4) | X, Y, radius, X velocity, Y velocity, angle, spin, phase and age |
| Lava (6) | X, Y, radius, X velocity, Y velocity, phase, warmth, X advection and Y advection |

Soap films, bursts, the shared current and the rest of the checkpoint use the same layouts as version 11. Lava motion, temperature and tint generate the visible surface at playback. Only simulation inputs and state are stored in the file.

## Procedural input timing, version 12

The firmware-simulator download uses version 12. It keeps the version 11 starting checkpoint, then records Studio’s physics updates and fractional pointer inputs in their original order within the 12 Hz clips. Studio’s frame player and USB transfer keep their existing formats.

| Opcode | Arguments | Action |
| ---: | --- | --- |
| 22 | Unsigned little-endian 24-bit integer | Advance the palette clock by this many 10 ns units, up to 0.16 seconds. |
| 23 | Substep count, advance-flow flag, reserved zero | Run 1–10 fixed 60 Hz physics steps with the current mode and flow time. If the advance-flow flag is 1, increment the flow clock by the interval from opcode 22 after the substeps. |
| 24 | X, Y and pressure residual high bytes | Supply the upper bytes of three unsigned biased 16-bit residuals for the following origin, stamp or line. |
| 25 | X, Y and pressure residual low bytes | Supply the lower bytes for opcode 24. Omit opcode 25 when all lower bytes are zero. |
| 26–29 | A 24-bit little-endian fixed-point value, at 65,536 units per pixel | Lava Lamp's brush X, Y, X pull and Y pull, respectively. Add 14 to each signed pull before encoding it. Place this consecutive group immediately before its physics opcode to apply the grip for that batch. |
| 30–31 | A 24-bit little-endian fixed-point value at 65,536 units per pixel | Crystal Cave's smoothed focus X and Y. Write the pair at the recorded frame, including the first frame. |
| 32–34 | X bounds, Y bounds, total coverage | Crystal Cave's visible pigment footprint. Opcodes 32 and 33 use two inclusive bound bytes and a reserved zero each. Empty bounds are 240, 240. Opcode 34 contains the 24-bit little-endian sum of the qualifying source alpha bytes. Write the group consecutively. |

Pair each opcode 22 with opcode 23 within the same recorded tick. Other cues may run between them, so an input can see the updated palette clock ahead of its physics batch. The clock does not advance a second time when integrating the substeps. Restore the checkpoint for the first captured tick and consume that tick’s cues without replaying them.

Combine each residual’s two bytes, subtract 32,768 and divide by 65,536. Add each offset to the corresponding byte of the following origin, stamp or line, then divide pressure by 255. Clamp coordinates to 0–240 and pressure to 0–1. Coordinates may use byte 240 in this version. An origin ignores its pressure residual. A rim cue can precede the residual bytes for its line.

## Procedural starting state, version 11

The firmware simulator accepts procedural captures of up to 720 recorded ticks using Soap Bubbles and Glitter. Version 11 supports Free Play, Mirror Tiles and Kaleidoscope. Version 12 also supports Lava Lamp, Crystal Cave and Solar Flare. It preserves paint already on the canvas at the first captured frame. The firmware simulator reads this format through the shared portable C++ renderer. **Download now** and USB transfer retain their existing formats. Saved takes can also carry a separate procedural file for the simulator.

The version 11 header, clips and six colour bytes use the version 10 layout. The 28-byte header always includes brush size. Append a procedural checkpoint after the colour bytes, then put its byte count as an unsigned 32-bit integer and the literal ASCII `SNP1` at the end of the file. Cap the whole file at 256 KiB. All numeric fields use little-endian order. Each RGB triplet is three bytes in red, green, blue order.

| Checkpoint fields in order | Representation |
| --- | --- |
| Mode, material, size, folds, grid, hue, saturation, brightness, previous brush X and Y | Ten unsigned bytes |
| Current brush seed | Unsigned 32-bit integer |
| Brush phase, flow time in seconds, brush spacing remainder, material time in seconds | Four IEEE 754 binary64 values |
| Palette count, active palette, film count, burst count, flake count, shared-current flag | Four unsigned bytes, a 16-bit unsigned flake count and one flag byte |
| Palette definitions | Stops and centiseconds per stop as unsigned bytes, followed by 2–8 RGB triplets per palette |
| Soap films | Up to 56 entries, with binary64 X, Y, radius, X velocity, Y velocity, age, phase, rate, life, rim time, rim life, squash and axis, then tint |
| Soap bursts | Up to 24 entries, with binary64 X, Y, radius, phase, age, X velocity, Y velocity and duration, then tint |
| Glitter flakes | Up to 440 entries, with binary64 X, Y, radius, X velocity, Y velocity, angle, spin, phase and age, then tint |
| Shared current, when its flag is 1 | Paired binary32 X and Y velocities for the inner 24 × 24 cells of the 26 × 26 field in row order |

A tint starts with a one-based palette index, followed by its binary64 phase in stops, wrapped within that palette's length at capture time. Index zero is followed by a 32-bit tint. The tint is zero for Natural or is RGB with bit 24 set for a fixed tint. The active palette uses zero for Natural. A checkpoint holds at most 155 palette tracks.

Restore the checkpoint when opening or seeking back to the beginning. The first captured tick already includes its commands and motion, so consume its commands without applying them or advancing the restored state. The remaining ticks of version 11 use the legacy 12 Hz command timing. The payload contains simulation state and no frame images. Version 12 applies Crystal Cave’s first-frame geometry cues to the restored state.

## Koi and Anemones, version 10

Takes selecting Koi (material 19) or Anemones (20) keep the version 9 command layout and six-byte colour trailer. Koi spacing is 42 display pixels and Anemones spacing is 32, scaled by brush size. Seed each placement as in the existing material solver. Each simulation shuffles its own Natural coat deck on the first natural koi and after each set of 16. Reset clears the deck. Palette fish use the active palette and stroke phase, with markings offset along that same track. See `dist/koi-coats.js` and `dist/reef.js` for the seeded markings and motion. Pendant playback requires firmware implementing version 10.

The shelves omit modes 1, 2, 8, 10, 11 and 12 and materials 0, 1, 3 and 8 in addition to previously hidden tools. Their historic IDs remain reserved.

## Mirror tile grids, version 9

Takes with a mirror grid command use the version 8 layout and colour trailer. Opcode 21 stores the number of tiles per side (1 to 6) in A. B and C are zero. Start with 2 × 2, restore that grid on reset and retain it across mode changes. Reflect alternate rows and columns of the full material layer. Use the same grid for touch response. The grid is independent of the fold count. Unchanged 2 × 2 takes retain their previous format. Hardware playback of custom grids requires opcode 21 support.

## Moon jellies, version 8

Material ID 18 is Moon jellies. The header, four-byte commands and colour trailer follow version 7. Opcode 20 carries glow tempo in BPM (40–220), beat phase (0–255 divided by 255) and a reserved zero. Set the phase at clip starts and subsequent tempo changes. Advance it by BPM divided by 720 per 12 Hz frame. The bell peaks on each whole beat. Individual swim cycles stay independent. See `dist/moon-jelly.js` for the stroke, tentacle constraints and optical treatment. Device playback requires matching firmware support.

## Bubble taps, version 7

Only takes with a manual bubble pop need version 7. The layout matches version 6. Opcode 19 carries the rounded centre X, centre Y and radius in simulation pixels. Remove the nearest matching film in the active dish, apply its recoil and render the spray. Mirrored copies share one film. Timed and contact bursts belong to the solver.

## Cycling palettes, version 6

A take with animated deposits or Ferrofluid keeps the version 5 header, clip layout and colour trailer. Read these additional four-byte commands in order.

| Opcode | A, B, C | Action |
| ---: | --- | --- |
| 16 | Stop count, hundredths of a second per stop, 0 | Start a new palette for subsequent deposits. Expect 2–8 swatches. |
| 17 | Red, green, blue | Append one sRGB swatch to the current palette. |
| 18 | Phase, little-endian unsigned 24-bit | Divide by 65,536 for the starting phase in swatch intervals of the next stamp or line. |

Each deposit keeps its palette and advances one interval every 1.25 seconds. Interpolate adjacent stops in OKLCH along the shorter hue arc, including the final interval back to the first swatch. Along a line, advance the initial phase by one stop per 80 display pixels. Opcode 15 returns subsequent deposits to natural colour. Previous deposits keep cycling. Browser playback uses the captured frames. Firmware needs the version 6 commands and the matching mixed-material solver.

## Deposited material colours, version 5

A take that deposits a palette colour uses the version 4 layout and adds two four-byte commands. Opcode 14 sets the red, green and blue bytes for the next brush commands. Opcode 15 restores the material’s natural colour. The recorder writes the interpolated RGB before the affected brush command, so playback does not need the original palette or a running palette clock. Apply the colour at emission, including to ink transported with the water. The final loop colour grade is independent.

In eye modes the material dish is projected into the visible iris annulus. The pupil and closed lids occlude it. Particle iris (5) and Feline gaze (16) seed an iris-bound population of the same material solvers. Glass eye (15) uses the original dish. Its focus curve and the feline slit share the same geometry for drawing and hit testing. `dist/iris.js`, `dist/iris-light.js` and `dist/iris-particles.js` define the projection, material lighting and seeding. IDs 17–19 remain valid for older takes and no longer appear on the shelf.

Ripple Pool and Vortex advance their water field on the same 60 Hz clock as the material simulation. Opcode 1 introduces a tap or a held deposit and opcode 2 moves the brush. The implementation in `dist/water.js` gives the circular wall reflection, alternating splash impulses, circulation and moving vortex core. Browser replay uses the original captured frames.

## Recorded eye performance, version 4

Takes containing eye cues extend version 3. The same header, size byte, clip timing and colour trailer apply. Read cues in file order before each 12 Hz frame. The site bakes the spontaneous choices into the command stream as it records. A device should use those cues as its gaze and lid controller throughout the take.

| Opcode | A, B, C | Action |
| ---: | --- | --- |
| 11 | Target X, target Y, response | Move the pupil toward the target using exponential smoothing with time constant C × 4 ms. |
| 12 | Strength, duration, phase | Play a blink with strength A / 255, duration B / 100 seconds and initial elapsed fraction C / 255. |
| 13 | Pupil X, pupil Y, 0 | Wake an eye already visible at capture start and set its current pupil position directly. |

Use the blink envelope and material impulses in `dist/eye-motion.js`. Eye clips continue advancing during autonomous motion. Browser replay retains the rendered frames. Hardware playback requires the version 4 reader and matching eye renderer.

## Material size extension, version 3

Takes using a material size other than 100% use version 3. Header byte 10 holds the initial size percentage (25–250). Byte 11 stays zero. Opcode 10 sets the size for following brush commands using its first argument, with the other two arguments zero. Multiply each new deposit’s radius, local offsets, brush spacing, smear radius, and emitted drop size by that percentage divided by 100. Existing deposits keep their size. Version 3 includes the same six colour bytes as version 2, including for neutral grades. Default-size takes retain the version 1 or 2 encoding.

## Colour extension, version 2

Neutral takes use version 1. A take with live colour edits, a starting grade, or a playback grade uses version 2. The clip layout is identical. Opcode 9 sets the live hue, saturation, and brightness for subsequent frames. Read six additional bytes immediately after the last clip. The first three set the initial live grade and the last three set the playback grade. Each triple stores hue in turns × 256 modulo 256, saturation as a percentage (0–200), and brightness as a percentage (35–180). The neutral triple is 0, 100, 100.

Apply live colour after compositing the scene and material, before blending to the next mode. Apply the playback grade once after the loop blend and touch effects. The colour matrix is in `dist/colour.js`. A version 2 decoder must accept exactly the six trailer bytes. The version 1 size formula below gains six bytes for version 2.

## Binary format, version 1

All multibyte values are little-endian. The fixed header is 28 bytes.

| Offset | Type | Value |
| ---: | --- | --- |
| 0 | 4 bytes | ASCII `WOOK` |
| 4 | u8 | Version, 1 |
| 5 | u8 | Capture ticks per second, 12 |
| 6 | u8 | Transition preference, 0 crossfade, 1 vortex wipe, 2 echo trails |
| 7 | u8 | Initial mode ID |
| 8 | u8 | Initial material ID |
| 9 | u8 | Initial fold count |
| 10 | 2 bytes | Reserved, zero |
| 12 | u32 | Initial brush seed |
| 16 | float32 | Initial phase |
| 20 | float32 | Initial animation time in seconds |
| 24 | u32 | Clip count |

Each clip starts with a **u32 tick count** and a **u32 command count**, then that many four-byte commands `[opcode, A, B, C]`. At clip start the command clock is zero. Execute commands with the same timestamp in file order, before rendering that tick. The clip ends after its declared tick count. Retain visual state across clips. At loop wrap, restore the header settings, clear recorded paint and particles, and clear the recorded brush origin.

| Opcode | A, B, C | Action |
| ---: | --- | --- |
| 0 | Tick delta, little-endian u24 | Advance the command clock for the following command |
| 1 | X, Y, pressure | Stamp and set the brush origin to X, Y |
| 2 | X, Y, pressure | Paint from the brush origin to X, Y, then update the origin |
| 3 | X, Y, 0 | Set the brush origin without painting |
| 4 | Material ID, 0, 0 | Change material |
| 5 | Mode ID, 0, 0 | Change mode |
| 6 | 0, 0, 0 | Clear recorded paint and particles. Set mode 0, fold 10, phase 0.65, time 0 and seed 10. Retain material and brush origin. |
| 7 | 0, 0, 0 | For the immediately following line, add 0.8 times the change in polar angle around (120, 120) to phase |
| 8 | Fold count, 0, 0 | Set the fold count |

X and Y range from 0 to 239. Pressure is C / 255. Recorded coordinates already include brush stabilization. Carry the brush spacing remainder between line commands and use the selected material’s spacing from `dist/visuals.js`. Each stamp increments the seed. Each placement advances phase by 0.006 plus 0.0016 times stroke distance in pixels. Begin with opaque black and reveal the procedural scene through deposited material and its soft surrounding mask. Mask output to the round screen.

Mode IDs 0–20, in order. Kaleidoscope, Oil paint, Ripple pool, Vortex, Prism bloom, Particle iris, Lava lamp, Mirror tiles, Neon weave, Pixel melt, Aurora, Spiral shell, Moire silk, Crystal cave, Solar flare, Glass eye, Feline gaze, Compound eye, Stardust eye, Oracle eye, Free play.

For Prism Bloom (mode 4), use active capture time from the first deposit. The initial flower spans 114 display pixels in radius. After t seconds the current radius is 114 × (0.12 + 0.88 × exp(−0.21t)). Scale the older rings proportionally. A fresh stroke after 1.5 seconds or continued drawing after 3.2 seconds starts a new outer layer at the previous radius. Offset successive layers by half a petal. Freeze the layer clock on stop and restart it from recorded time on replay. Version 20 records the independent ring timing and captures its paint history for simulator playback. Physical pendant rendering requires the same behaviour in firmware.


Material IDs 0–17, in order for version 6. In versions 1–5, ID 8 denotes the earlier Bubblegum material. Slime, Honey, Soap bubbles, Liquid chrome, Glitter, Ink drop, Lava, Ice shards, Ferrofluid, Stardust, Moss gel, Candle wax, Pearls, Plasma, Pollen, Velvet, Confetti, Sea foam.

The file size is **28 + 8 × clips + 4 × commands** bytes. Waits, setting changes and origin overrides count as commands. A single clip with 600 brush commands and 120 waits is 2,916 bytes.

## Touch modes during .bin playback

Choose a touch mode from the pendant's playback menu. Each mode uses one finger. The recording keeps its rhythm while touch reshapes the moving image. **Ripple** is the proposed default.

| Touch mode | Tap or double-tap | Drag or hold | On release |
| --- | --- | --- | --- |
| **Ripple** | A quick lift launches a narrow, fast ring. Double-tap produces a stronger splash with a trailing ring. | Drag to leave a directional wake. A stationary press grows a local swell and emits slower drips. | After a hold of 300 ms or longer, release a broad wave whose strength increases with hold duration. |
| **Kaleidoscope** | Pulse the whole rosette outward. Double-tap gives it a wider bloom. | Drag outward through the middle to open the petals, or inward to gather them. Circle the rim to rotate the pattern with your thumb and flip the mirror orientation at each sector boundary. Hold still to sustain the bloom. | Petal size and rotation ease back to the recorded motion. |
| **Color Flow** | Send a band of shifted color out from the touch. Double-tap makes the band wider. | Drag across the center to steer the hue and leave a flowing color wake. Hold still to let the color spread from that point. | The wake fades into the recorded palette. |
| **Ambient** | Keep playing the recorded image. | Keep playing the recorded image. | Playback continues. |

The particle-eye demo shows local rings around thumb contact (around 22 s and 36–39 s). The lavender rosette changes from tight rings to larger petals as the thumb moves (around 2–11 s). The cauldron suggests a color response that keeps the artwork's silhouette legible. The three-mandala lineup and winged spiral show the value of a loop that reads on its own. These clips guide the visual response. The Wisp care card supplies the gesture vocabulary, and the exact mappings above are proposed for Wook loops.

Follow the existing gesture recognizer for taps, double-taps, center drags, rim circles and stationary holds. Start a small response on the first tap and add the larger one when the second tap is recognized. For a drag, classify center or rim from the starting region and keep that classification for the contact. Measure rim rotation with signed angular deltas across the angle seam. Track hold effects from a monotonic clock. After release, let color and symmetry offsets ease toward neutral over roughly half a second as a starting value for tuning.

Menu and power controls take priority. Cancellation ends contact, a mode change clears live effects, and a clip transition or loop wrap carries active effects forward. The player stores the touch mode and live offsets separately from the file's captured mode, paint and brush origin.

## Saved loops in preset packs

A selected saved loop goes into `Loops/wook_loop_N.bin` as its original command file. When the save includes a procedural version, the kit also contains `Simulator/wook_loop_N.bin` and a shared `Simulator/Open firmware simulator.html`. The player bundles the current WebAssembly renderer and opens local files offline. The original kit entries and USB frame transfer remain available. Existing browser saves without a procedural version are packaged in `Loops` as stored.

## Strangelight integration

1. Add a loop to the existing pattern menu and load the file from the firmware's asset storage. Validate the magic, version, settings, counts and file bounds before playback. Reject zero-length clips, unknown opcodes, invalid brush state, timestamps outside the clip, and trailing bytes. Check counts against bytes remaining before multiplying or allocating. Use a bounded file size and command workload based on available memory and frame timing.
2. Give each supported mode and material a mapping into Strangelight's renderer. A native mapping gets playback working with the existing effects. Closer visual matching requires porting the matching field, brush and particle rules from `dist/scenes.js`, `dist/visuals.js`, `dist/pigment.js`, `dist/material-physics.js`, `dist/material-bodies.js`, `dist/ink.js`, `dist/liquid-optics.js`, `dist/material-effects.js` and `dist/studio.js`. The file contains no frame images.
3. Advance the recording from a monotonic clock at 12 ticks/sec, as part of the normal update loop. Start with consecutive clips. Studio overlaps consecutive clips only at internal cuts, normally by `min(6, floor(outgoingTicks / 3), floor(incomingTicks / 3))` ticks. For glowing material it can align the beat within a third of each clip, up to 16 ticks. Continue after the incoming head already displayed. See `makeTimeline` and `showFrame` in `dist/loops.js`. WOOK v1–10 does not encode simulation checkpoints or a return trajectory. For the completed animation use the rendered path below.
4. Keep the CST816S input and gesture recognizer running every update. Render recorded commands on their own clock, blend the clips, then apply the live response to the blended image. Ripple uses a local displacement, Color Flow offsets hue, and Kaleidoscope samples the image in mirrored polar sectors with live rotation and radial scale. When live effects settle, composite the recorded image directly. Reuse the LCD buffers and keep file reads and allocation outside the render loop.

On the pendant, check continuous playback through the wrap while tapping, holding, center dragging and sweeping the rim. Measure against 30 displayed fps and under 50 ms touch-to-visible response during the busiest supported loop. Verify storage and heap headroom against the actual firmware partition table and build. The Strangelight 1.1 source and a connected pendant were unavailable when writing this handoff.

### Chumbii

Open **Interaction modes → Chumbii** to visit Chumbii on the pendant’s round display. Tap a spot to call him, hold to bring him closer, stir with a drag, and flick to send him gliding. The Call Chumbii button calls him to the center with a keyboard. Close the tank to return to your Studio session. Pet interactions run outside loop capture and the pendant export format.

Chumbii pauses to inspect a tap, leans toward a slow stroke near his bell, and rolls once in the direction of a circle around him. During the roll, light follows the swirl around the bell’s radial canals. The 240 × 240 circular display shows a window into open water. His bell and frills can pass beyond the rim as he swims, then drift back into view. Water drag carries the last part of a twirl after the glow fades. Open the touch guide inside the tank for the gestures.

The WebGPU tank opens with Aurelia’s original palette, bell, arms and swimming cycle. Open **Edit colours** to change the bell, rim, underside, curls and tentacles independently. Each slider and colour picker adjusts pigment while preserving the original luminance at the chosen base hue. Each named preset applies a whole look. Save custom stores a look for recall through My colours. Each arrow returns one part to the base. Reset all restores Aurelia. The water, seven-colour double-tap burst and spin timing stay independent of these edits. CHUM2 carries all five displayed colours, the base angle and swim seed.

Four translucent oral arms attach to the inner bell. Short, cupped frills gather above the longer folds and move with their seams. A shorter seam near each free end encourages a curl. Contraction feeds a traveling water jet. The upper folds cup inward first and the lower lips follow, then loosen during refill. The free frills clear the moving skirt through turns.

### Chumbii receiver

At 115200 baud a board with the five-colour firmware advertises `READY CHUM2`. The preset file and USB record use the same ASCII text followed by LF.

    CHUM2 122 6ffa68bf dbce00 ff8395 4358c6 bf4cb8 00fae5 c9ba

The fields are the base hue (000–359), eight lowercase hex digits for the swim seed, then six hex digits of sRGB for each of Bell, Rim, Underside, Curls and Tentacles. Finish with four lowercase hex digits of CRC-16/CCITT-FALSE (initial 0xffff, polynomial 0x1021, no reflection or final XOR) over the first 53 bytes, through the tentacles value. Use single ASCII spaces. The record is 58 bytes before the line ending.

Validate length, fields and CRC before saving. Only after reading back the exact saved value, activate the preset and echo the complete record prefixed by `SAVED `. Studio requires an exact match. A firmware build without Chumbii advertises `READY LOOP1` and rejects presets. The legacy `CHUM1 045 0123abcd` form remains readable. An old receiver advertising `READY CHUM1` requires an explicit base-hue-only choice.

### Standalone LOOP1 frame transport

After READY CHUM1, READY CHUM2 or READY LOOP1 at 115200 baud, send ASCII LOOP1, a space, three decimal digits (001–720) and LF. Wait for NEXT 0. Send each frame as uint32 length, uint32 IEEE CRC-32 of the JPEG (both little endian), then 240 × 240 baseline JPEG bytes. Maximum 32768 bytes per image and 6 MiB per bank including stored lengths. Each NEXT n authorizes frame n, zero based. Require SAVED LOOP1 followed by a space and the unpadded decimal frame count after the last frame. An interruption before commit leaves the old bank active. Allow 12 seconds of idle time before retrying. Pixel melt keeps mode ID 9. Gravity, tilt, grain contacts and re-forming are browser state outside WOOK v1–10. Use rendered LOOP1 for their recorded motion. The rendered path bakes in transitions and colour grading. For new takes it also carries the return generated at Stop by `closeTake` in `dist/loop-return.js`. Count all those frames in the bank. Play the first frame immediately after the last one without another overlap, dwell or duplicate. The animated PNG uses the same sequence before JPEG encoding. Plain LOOP1 playback on legacy boards uses a single touch ring without material physics, audio or mode-specific gestures. WOOK versions 1–10 are unchanged.


### Pendant .bin with motion

**Export → Pendant .bin** creates one portable LOOP1 stream. **Send .bin** validates a downloaded copy, then asks for a USB port. The file contains the ASCII header and all frame packets. It excludes the serial capability query and acknowledgements. Each length and CRC covers the entire extended JPEG, including the motion trailer. The original 720-frame, 32,768-byte frame and 6 MiB transfer limits still apply. Available room in a particular slot may be smaller.

Keep the initial receiver banner unchanged. Studio sends `WOOK?` followed by LF after the ordinary ready line. For motion support the receiver replies `READY MOTION1` followed by its ordinary `READY CHUM2` or `READY LOOP1`, one line each. Older loop senders can skip the new line. If the receiver answers with the legacy banner or ERROR, Studio can still send the plain frames from the current take or browser save. A portable file requires an affirmative motion response. WOOK1 receivers retain their procedural transfer path.

Each frame contains a baseline 240 × 240 JPEG through its FF D9 marker, then the following data in order.

| Bytes | Contents |
| --- | --- |
| 3 or 4,800 | One material triple or a row-major 40 × 40 map of six-pixel cells. Unsigned bytes encode travel × 150, (buoyancy + 1) × 120 and drift × 240. Zero travel marks an empty cell. |
| 12 | Mode ID, folds, grid, geometry, radius, radial force, twist, lift, carry, spring, sound gain, tilt gain. Only radial force, twist and lift are signed two’s-complement bytes. |
| 2 | Little-endian byte count of the material field alone. |
| 4 | ASCII `WT02`. |

Mode IDs stay in Studio order 0–20. Folds are 4, 6, 8, 10, 12 or 16. Grids run from 1 to 6. Geometry values 0–7 select free, mirrored, tiled, swirl, bloom, eye, heat or grain, and solar motion. Radius spans 12–120 pixels and spring spans 4–36 per second. Carry, sound and tilt use 128 for unit gain. The [compiler](dist/loop-motion.js) chooses the active geometry and forces, including the captured Iris scatter amount. Playback uses the dominant clip’s response on blends, choosing the outgoing clip at an exact tie. The return has its own motion data. Pixel Melt uses the grains’ displayed locations.

The trailer describes how the pendant responds to new input. Recorded pixels include the original grading and visual timing. The file carries no executable code, microphone recording or browser session state. Hardware motion is an approximation of the Studio effects.
