# Studio light

Light starts on in the paint desk. Click **Light** below the pendant, or press **L** while painting, to compare both versions of the same stroke. Switching keeps the simulation, brush and colours. An empty screen stays black. During recording and playback the switch shows the take's lighting and stays locked.

For a repeatable first gesture, open [Glitter in Free play](dist/index.html?study=1&mode=20&material=4&light=1) on a local Studio server. Replace the two numbers with any shelf pair below. Add `light=0` in place of `light=1` to compare with classic rendering. These are live paintings. The next touch can move them.

## What to look for

| Brush ID | Material | Try this |
|---|---|---|
| 2 | Soap bubbles | Drag a trail through paint. The curved reflections separate from the colours of the draining film. Tap a rim to burst it. |
| 19 | Koi | Draw a school through anemones. Individual coats follow the bending spine, the fins paddle in opposition and a highlight travels down the back as a fish banks. |
| 20 | Anemones | Plant several crowns. Look for eight forms with bands, beads, plumes and curled tips. Touch a crown again and watch the joints retract. |
| 4 | Glitter | Sweep the dish and lift. Hexes and fine strips tumble together, catching short streaks of colour on a blue and teal base. Hold to bring nearby flashes into alignment. |
| 5 | Ink drop | Pull across a sinking plume. Pink and cyan light catch opposite sides of a curling fold. A custom palette dyes the whole plume. |
| 6 | Lava | Open a seam in the crust with a drag, then switch to Lava lamp for warmer, translucent wax. |
| 10 | Moss gel | Press a cushion and release it. Light moves up the flexing stems into the veins and dew. |
| 13 | Plasma | Hold to charge a pole. Drag into a second one to catch the branching channels and travelling sparks. |
| 17 | Sea foam | Tear a raft in two. The tiny films have a bright rim, a tinted underside and two reflections that move with each film. |
| 18 | Moon jellies | Tap to hatch a school. Set the tempo and stir the water. The raised four-petal markings, radial canals and trailing ribbons follow the live bells and arm chains. |

| Mode ID | Mode | How it responds |
|---|---|---|
| 20 | Free play | A press illuminates nearby paint. A wave travels through it on release. |
| 0 | Kaleidoscope | Sweep the rim. Raised and recessed facets turn together at any of the six fold counts. |
| 4 | Prism bloom | Paint the open rim during capture to build new rings. Look for a moving vein and polished edge on each petal. |
| 13 | Crystal cave | Move sideways to sweep light across ridges and vertically to change the depth of the cut. |
| 14 | Solar flare | Circle the centre. Narrow rays travel through nine moving prominences. |
| 3 | Vortex | Pull the core off centre. The reflected wake follows the speed and direction of the water. |
| 6 | Lava lamp | Hold under a plume. Hot light rises through the moving columns and cools near the top. |
| 7 | Mirror tiles | Try each grid from 1 × 1 to 6 × 6. Reflections share both their moving bevel and their touch address. |
| 9 | Pixel melt | Tilt, flip and re-form. Each grain keeps its sampled patch, turns its bright edge toward the light and returns to its original place. |
| 5 | Particle iris | Tap to scatter six groups of orbiting beads, drag to aim and adjust Iris scatter. |
| 15 | Glass eye | Hold to magnify the paint, then release. The catchlights move more slowly than the gaze. |
| 16 | Feline gaze | Hold to widen the slit. Fibres and the inner ridge follow the changing pupil. |

The complete ID tables still contain 21 materials and 21 modes. Existing files keep the same numbers. The visible shelf contains the ten brushes and twelve modes above.

## Recording and replay

- **Pendant .bin** and **Animation** preserve the rendered light. The final frames that guide the motion back to its opening use the take's light state. The motion map and any per-piece coverage stay attached to the corresponding frames.
- **Commands (.bin)** saves gestures. The portable WOOK interpreter renders those gestures with classic optics. For a procedural take and firmware simulator preview, switch Light off before recording and choose a supported mode. A lit take uses finished frames for transfer. Tilt and grain poses also need those frames.
- **Natural** supplies each brush's own colour. Rainbow and Custom keep their independent palette phases. Natural glitter follows the *Glitter prism* reference. A recording can mix all three.

A lit capture keeps lossless PNG samples in the browser. This uses more memory than the classic WebP path. The pendant export encodes one baseline JPEG per frame with 4:4:4 sampling, so a single bright cut can retain its colour. The export budgets 24 KiB for the image and 32 KiB for the complete payload, including WBP1 hit data and WT02 motion. It reserves metadata and eight packet bytes for every remaining frame before sharing the available space. The bank allows 6 MiB of packets plus the ten-byte LOOP1 header. If even the most compressed frame cannot fit, Studio asks for a shorter take and keeps the recording. The format stores at most 720 frames including the return, at 12 samples per second.

## How to check it

Run the following in the Studio checkout with Python 3.12, Chrome and Playwright. Use a temporary location outside the public distribution for the captures.

```sh
python3.12 -B tests/prism.py
python3.12 -B tests/paint_frames.py /tmp/studio-foil --modes 20 --mats 4 --series 180
python3.12 -B tests/paint_frames.py /tmp/studio-classic --classic --source /path/to/baseline/dist
python3.12 -B tests/paint_frames.py /tmp/studio-lit --against /tmp/studio-classic
python3.12 -B tests/paint_frames.py /tmp/studio-js --js --against /tmp/studio-classic
python3.12 -B tests/paint_replay.py --rounds 16
```

The frame fixture drives the production brush and compositor with a 32-point figure eight, a fixed 60 Hz simulation clock, seeded gaze, 16 warm frames and 24 timed frames for each pair. The optional series samples a further 180 frames at 30 Hz. The timer excludes PNG output and display refresh. Compare the median and 95th percentile across the 120 per-pair medians. The fixture writes frame data to `frames.json` and saves each painted image by mode and material ID.

The optional WebAssembly module accelerates the illuminated brushes and iris. The scene still computes the simulation, colours and gesture state. Browsers without SIMD use the same brush geometry and lighting in JavaScript. A take requiring individual piece masks draws the corresponding brush through its coverage callbacks.

When Moon jellies are the only paint in Free play or Vortex, the live renderer blends four neighbouring pixels at once and rounds their colour once at the end. Recordings, mixed paint and other modes use the full layer so every stroke retains its coverage. The Chrome check compares twelve poses across three sizes and four beats between the live and recorded paths. It also compares twelve brush and eye images with and without SIMD, then verifies interaction, blank frames, colour, tilt return, packet sizes and rejection of oversized takes.

The replay check needs `clang++`. It plants all eight Anemone forms in classic light and immediately presses each one again. It checks each crown separately against native WOOK playback after one, two and three 60 Hz steps. Include `--source /path/to/baseline/dist` to reproduce the old discrepancy.

To reproduce the bundled module, use `ziglang==0.13.0`. Running `python3.12 -B optics/build.py` refreshes `dist/light-raster.wasm`. Adding `--check` compares the existing module with a temporary rebuild.

The optional host check accepts Studio-generated Pendant files with WT02 motion. Point `TJPG` at the matching TJpg_Decoder source directory, configured for RGB565. It checks each packet, calls the real decoder, counts visible colours and measures the last-to-first change. It never opens a serial device.

```sh
cc -std=c11 -O2 -I "$TJPG" tests/pendant_colour.c "$TJPG/tjpgd.c" -o /tmp/pendant-colour
/tmp/pendant-colour /path/to/recording.pendant.bin
```

## Local measurements, 27 December 2026

These runs used Chrome 159.0.8154.113 on an Apple M2 Pro. Baseline paint code came from `8d7e84e`. Timings are in milliseconds of main-thread work. The matrix measures the simulation and render functions, independent of the refresh rate. We repeated the baseline and SIMD traces three times and used the median of each pair’s three results. The browser timer reads in 0.1 ms steps. Other local verification work ran on the same computer.

| Matched trace | Baseline | Studio light with SIMD |
|---|---:|---:|
| Median total across 120 pairs | 6.80 | 3.20 |
| 95th percentile across 120 pairs | 14.91 | 5.45 |
| Median render alone | 6.68 | 2.90 |
| Pixel melt, Anemones | 14.10 | 0.30 |
| Pixel melt, Moss gel | 9.25 | 0.90 |
| Pixel melt, Moon jellies | 13.00 | 1.20 |
| Free play, Moon jellies | 0.80 | 0.60 |
| Free play, Ink drop | 1.45 | 1.30 |
| Free play, Glitter | 1.70 | 1.55 |
| Free play, Koi | 0.90 | 0.90 |

119 pairs measured faster and Free play with Koi tied. The separate runs had 117, 120 and 119 faster pairs. Reusing sampled grain textures produced the largest gains. The slowest pair in the combined results was Feline gaze with Moss gel at 6.70 ms.

With the JavaScript fallback forced in a separate run, the median was 3.60 ms and the 95th percentile was 6.80 ms. 116 pairs beat the baseline. Free play with Moon jellies took 2.90 ms. Glass eye with Koi or Ink drop and Feline gaze with Ink drop each took up to 0.10 ms longer than baseline. Legacy render checks also exercised the full 21 × 21 ID matrix.

The twelve matched SIMD and JavaScript brush and eye images differed in seven channel values by one level each. Across twelve matched Moon jelly poses, accumulating the live light before rounding changed painted channels by less than 0.33 levels on average in every pose, with a maximum difference of four levels.

Ink drop reuses Natural dye mass and fine filaments between 30 Hz fluid steps. A fresh drop invalidates the layer immediately. Light, projections and palette phases update every draw. In local comparisons before and after this change, 723 solver samples matched in height, material identity, tint and coupled motion. A further 576 illuminated and classic browser frames matched in RGBA and material identity. All 360 images from the three shelf runs were byte-identical to their counterparts before the Ink change.

For live browser cadence, `python3.12 -B tests/paint_dwell.py /tmp/studio-dwell` keeps Chrome's animation clock and samples each scene for 3.1 seconds after release. Run it with `--source /path/to/baseline/dist` on the same host to compare the old build. The table gives the median of three tests for each build. It counts draws to the browser canvas. The LCD and the saved file have separate timing.

| Live combination | Baseline draws/s | Lit draws/s | Baseline median tick | Lit median tick |
|---|---:|---:|---:|---:|
| Free play, Moon jellies | 30.0 | 60.0 | 1.10 | 0.80 |
| Free play, Glitter | 30.0 | 60.0 | 2.10 | 1.60 |
| Feline gaze, Moss gel | 30.1 | 60.0 | 18.90 | 6.30 |
| Particle iris, Anemones | 30.0 | 59.7 | 15.50 | 4.80 |
| Pixel melt, Anemones | 30.0 | 60.0 | 13.80 | 0.40 |

The 95th percentile of visible draw intervals fell from 34.0–34.3 ms to 17.4–17.6 ms. Several isolated CPU timings improved by more than 10×. The observed visible cadence improved by about 2×.

Drawing twice as often increased total tick work in the two lightest scenes. Moon jellies used 45.4 ms per second, up from 34.6. Glitter used 96.5, up from 63.0. The heavier scenes used less time per second. Pixel melt with Anemones fell from 417.1 to 26.3 ms.

Moving Feline gaze with Moss gel entirely outside the viewport took drawing to zero and reduced measured tick work from 574.3 to 60.1 ms per second compared with the old build. The visible view resumed at 59.9 draws/s. The empty desk also stopped drawing. Recording, growing bloom rings and moving grains still need their render passes.

### Glitter colour and motion

The six-second *Glitter prism* reference and the Free play fixture were sampled at 240 × 240, 30 Hz. The fixture uses a fresh figure eight so the shapes and positions differ. Count a saturated pixel when its largest RGB channel reaches 100 and the span between the largest and smallest channel reaches 36% of that maximum. Count flashes as pixels rising from below 130 to at least 200 in the next frame. The hue groups use twelve 30° bins centred on red, orange and so on. Near-white means all channels exceed 180, as a percentage of pixels brighter than 100.

The table compares the same released figure eight on both builds. In the showcase a separate demonstration draws an opening curl, lets the flakes tumble and adds short strokes to keep them in view. Its last pass catches the left side before the tour moves on. Take over at any point.

| 180 frames | Prism | Earlier figure eight | Revised figure eight | Revised showcase |
|---|---:|---:|---:|---:|
| Median saturated pixels | 8,371 | 8,334 | 8,628 | 9,269 |
| Median new flashes per frame | 290 | 277 | 204 | 357 |
| Median of mean absolute RGB change | 11.25 | 10.54 | 9.37 | 11.92 |
| Mint, teal, sky and blue | 68.3% | 68.2% | 68.6% | 69.2% |
| Red and orange | 13.9% | 14.5% | 14.1% | 12.5% |
| Near-white | 0.15% | 0.10% | 0.10% | 0.08% |

The showcase is about 11% denser than the reference and has more simultaneous glints. Median tracked motion is 0.54 pixels per 30 Hz step in both. The curl and camera timings differ. The figure eight settles more quietly after release. Flakes now carry two groups of offcuts that return to the same position after a complete revolution. For 18 seeded loop lengths and starts, the extrapolated endpoint matched the first frame exactly. Playback omits that duplicate. The median difference between the actual adjacent frames at the join fell from 23.14 to 16.04 RGB levels.

### Prism bloom returns

With a bloom at each end, paint moves through 52 bands of equal coverage in each of the eight petals. Each successive arc reverses the direction of travel. This keeps nearby points together as the flower opens. Intensity uses squared colour values during the move. An empty opening has no ring yet. Touch uses the default flower phase until a ring appears.

Across 12 timing variants of the lit Glitter demonstration, the decoded last-to-first change stayed within the ordinary 95th percentile frame change on every take. The previous return exceeded that threshold on all 12. Look for fine arcs in dense Lava and changing highlights on sparse soap films. Different projections still use the general return path. Saved recordings keep their original frames.

### Classic Anemones

At the faster refresh rate, a capture can catch a crown just six pixels wide. Narrow strokes and tiny circles lost colour as the browser rounded each overlapping stroke. Classic rendering now matches the native renderer's subpixel stroke widths more closely, easing back to the original shading as the crown grows.

The fixed replay check compared 128 Natural crowns and 128 Rainbow crowns at three opening ages. On the baseline, 152 of the 768 comparisons exceeded eight levels of mean absolute error over painted RGB channels. All 768 passed in this build. The worst crown at the first step fell from 12.76 to 5.58 levels for Natural and from 12.16 to 6.89 for Rainbow. The live mixed Anemones and Koi download test also passed four times each at 390 and 1,220 px.

### Painting between reflections

Kaleidoscope checks which rings contain paint each frame. It still records where a finger would land in an empty ring. Mirror tiles copies the pick addresses along with the light from a reflected tile pair. Both keep the full 240-pixel output. The eye modes look up the slit directions once and reuse colour buffers.

To compare a first stroke, run `python3 -B tests/paint_frames.py /tmp/centre --modes 0 --tap 120 120 --folds 16 --warm 16 --frames 72`. Repeat with `--tap 54 111` in a different directory. Use `--source` with the previous dist directory for the comparison. Check the snapshots as well as the timings.

In Chrome on the same Mac, the median CPU time for a centre tap across ten brushes fell from 2.85 to 1.05 ms relative to `c2a2273`. Off centre it fell from 2.75 to 2.00 ms. Three alternating runs of the denser shelf gestures gave 2.90 to 2.73 ms across all 120 pairs. Crystal cave, Solar flare, Lava lamp and Mirror tiles improved for every brush. Some dense pairs took up to 0.10 ms longer. The comparison snapshots matched for all 120 pairs and both sets of taps. Display cadence and physical pendant response require separate measurements.

### Loop files

Nine desktop and phone-width interaction tests saved 336 frames. These covered Natural, Rainbow, custom red, mixed foil and soap, Pixel melt tilt and re-form, Moon jellies, Anemones, Koi and Sea foam. The host build of TJpg_Decoder 1.1.0 decoded all frames into RGB565 using its 3,500-byte workspace. The largest packet was 31,197 bytes. In the 38-frame Natural take, 69.55% of bright saturated pixels remained cool and 12.23% red or orange. Near-white measured 0.119%. Median RGB change between consecutive frames measured 28.72 levels and the return seam measured 26.01. Custom red kept 99.96% in the red and orange bins. These were separate gestures from the six-second colour comparison above.

A separate 57.1-second Glitter drag produced 671 original samples at 12.003 Hz plus 14 return frames. Chrome spent a median 1.2 ms in the synchronous capture call and 3.4 ms until the PNG was ready. The dense PNGs averaged 108,320 bytes per sample in memory. A shorter classic run averaged 30,131 bytes per WebP. The long export took 2.41 s, wrote 6,265,420 bytes and stayed at or below 18,224 bytes per packet. All 685 frames decoded on the host. Aggressive compression on this long take left 71.55% cool pixels and 9.86% red or orange. Use a shorter take to preserve the finest colour changes.

Physical playback remains unverified. Check the colour, touch response, loop seam and display intervals on the pendant before treating simulator results as device measurements.
