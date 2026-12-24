# Wook Studio handoff

Wook Studio is the browser playground for designing interactive loops for the Strangelight pendant. It simulates a 240 × 240 round display with 12 selectable modes and 10 shelf materials. You can capture and replay loops.

Read [the release rules](AGENTS.md) before editing or publishing.

## Run on another computer

Clone or download the repository and open a terminal in its root. Run the following command with Python 3 installed.

```sh
python3 -m http.server 8000 --directory dist
```

Open [Wook Studio](http://localhost:8000/) or the [Touchback guide](http://localhost:8000/touchback.html). `dist/` contains the editable HTML, CSS, JavaScript modules, and assets. It runs directly from a static HTTP server without a build step.

## Try the current build

The front view starts with one CSS pixel per canvas pixel on the 240 × 240 paint surface. Very narrow windows scale it down to keep the entire case in view. The existing Expand and angled view controls change the preview only. Physical display density, colour and motion can differ.

The Medusa model uses a wider bezel opening for the simulator and a rainbow cord in the title bar colours. Chumbii, Orbit Explorer and Ouroboros size the round display to the available space. The case and cord stay outside the recorded canvas.

The full desk opens first. Choose Canvas for the pendant and mixer. Materials and Effects keep one shelf beside the display. Palette brings the swatches and colour editor together. Choose All tools to return.

The strip under the pendant identifies your brush and effect even when you browse a different shelf. Hover over the display to see pixel coordinates. In Help, open a topic for gesture tips.

On phones, use the bottom menu to jump to a shelf below the mixer. Lavender buttons show the selected effect bank and mode. The selected material has a green check mark.

1. Pick a mode and a material, then draw on the display. Every material mode starts black. The deposited material supplies the visible shape, color, and texture, and the mode shapes its motion.
2. Choose **Play & capture**, draw a short take, then stop and replay it. Try a tap, hold, and release during replay. The mint section of the timeline marks the return. Use **Export → Download looping PNG** for the animation, **Commands (.bin)** for the original gestures or **Save for firmware** to keep both commands and frames in this browser.

In **Effects → Eyes**, try the same strokes with each eye. Tap **Particle iris** to scatter grains and hold to gather them. Drag **Glass eye** to tilt the lens and hold to magnify the paint. Hold **Feline gaze** to open the slit, then release and watch it narrow. All three blink and look around on their own.

Choose **Chumbii** in the title bar. Lead him to one side, then reverse. Watch the lip curl under and roll back out as the bell refills. The long threads trail behind the turn. Circle him once and lift your finger to let him coast. **Call Chumbii** brings him back. The pendant simulation and touch coordinates use a 240 × 240 grid.

Open **Edit colours** beneath Chumbii to change the **Bell**, **Rim**, **Underside**, **Curls** or **Tentacles** independently. Drag a slider for hue or tap its square swatch for the colour picker. Studio adapts the pigment to the original tissue brightness and keeps the transparent layers. Use the curved arrow to return one part to the base palette. **Reset all** restores the original Aurelia colours.

Pick a named preset to apply a whole look, then fine-tune each part. **Save custom** stores one look. **My colours** recalls it after trying another preset or reloading. Saving again replaces that stored look. **Done** closes the editor. Add `#chumbii-colours` to the Studio URL to open the editor directly.

Choose **↑ Pendant** to preview the five swatches. **Download preset** saves the colours and swim seed. **Send via USB** in desktop Chrome requires the matching firmware with Chumbii selected. Studio waits for a [CHUM2 receiver](STRANGELIGHT-LOOPS.md#chumbii-receiver) and checks the saved values. On older CHUM1 firmware, sending just the base hue is a separate choice. The local preview runs the touch and swim calculations in 60 Hz steps. A circle of more than four fifths of a turn starts one axial roll, with a 4.4 second stroke and a gradual coast. The pendant projects the bell and all 44 fine strands onto the 240 × 240 frame. The strands share a 3D spring solver with water drag and moving ruffle contacts. The five pigments transfer as colour values. The live pose, water and lighting do not transfer. Studio picks a fresh starting pose independently of the seed saved for the pendant, so the two views can start differently. Physical playback still needs a bench check.

The **Orbit Explorer** and **Ouroboros** title buttons open separate windows. The browser versions use the Orbit and Serpent prototypes. The smaller native games share their main gestures. The local Orbit preview has eight textured planets, trails and one sun. Its spirals are decorative. The Ouroboros preview uses five rotating mandalas, a tapered body, scored fruit and a boost on each third bite. The browser adds multi-star systems and galaxy travel.

In the browser, draw a circle around a spiral to send bodies through a black hole. Triple-tap the spiral to follow them. Each spiral can take up to 10 suns, including four heavy suns, and either 16 planets from a single-star system or eight from a multi-star system. Excess bodies stay with you. If the destination fails its 36-second orbit simulation, retry the same spiral to keep your transfers. Choosing another destination leaves them behind.

**Download firmware** opens a separate tab so the Studio loop stays open. Select the exact board and, for 1.43-B, the matching panel controller. Choose any combination of Chumbii, Orbit Explorer and Ouroboros. With none selected, the kit plays saved loops only. Download the ZIP and read its Start Here guide. Unsupported boards have no download. The chooser loads only the selected ZIP.

### Pixel melt

Choose **Motion → Pixel melt**. Paint a material, or switch in with an existing scene. The artwork breaks into small grains. Each keeps its own colour and source patch. They roll, collide, settle against the curved rim and stay there until disturbed.

- Choose **Tilt** and drag the display toward the low side. A point near the centre makes the surface nearly level. You can also focus the display and use the arrow keys. **Flip** reverses gravity.
- **Phone tilt** requests orientation access on compatible devices. Tip the phone to steer while painting. Use manual Tilt if motion events are unavailable. **Paint** returns the display to drawing.
- **Re-form** draws the grains back to their original patches and holds them there. **Melt again** releases the same grains. The dish holds up to 1,900 grains. Reset clears the canvas.
- Hold or drag on replay to tip the current pile. Let go to rejoin the moving recording. Enable Phone tilt again for motion-controlled playback. Interactive replay leaves the saved frames intact.

Capture tilt and re-forming with the looping PNG or rendered USB output. The gesture-only .bin file omits these controls and the grain bed. This is a browser simulation. A physical pendant needs its own motion input and compatible playback.

### Closing a take

**Stop** builds the return once so you can judge it before saving. Studio keeps the opening and ending samples, including any paint already on the screen. For matching modes it steers the material bodies back into place, refolds the pattern and moves ink between footprints. Within one Pixel melt dish, the closing movement follows the grains through the collision solver and guides them back to the opening positions. When the projection changes, the dish is replaced or Prism bloom is sealed, it moves the coloured parts of the displayed image into their opening positions. A large change of scene can still look like a morph.

A take that already joins can play as drawn. Otherwise the return adds 5–24 frames at 12 fps, up to two seconds. **Clip blend** only affects cuts inside a recording. Replay and export reuse the finished frames. Live touch during replay stays interactive and separate from the recording.

### Saved loops

Choose **Download firmware** in the same browser profile. Under **Saved loops**, check the loops to include in the ZIP or download each .bin separately. Use **Looping PNG** on a saved row to download the 240 × 240 animated image. The ZIP keeps only the command files in a separate Loops folder. The installer leaves them there. To play a saved loop on your pendant after installing, use **Send via USB** on that row. **Back to Studio** returns to the original Studio tab when available.

A saved loop includes the command file and captured visual frames for USB playback. The USB limits of 720 frames and 6 MiB include the return. The compact .bin cannot store that motion or the initial paint layer. Older saved frames stay as recorded. The loops stay on this device until removed or browser storage is cleared or evicted. Download a copy for long-term storage.

## Where to pick up

| Area | Entry point |
| --- | --- |
| Studio controls, canvas, and recording | [`dist/studio.js`](dist/studio.js) |
| Material motion, scene rendering, and Pixel Melt | [`dist/material-physics.js`](dist/material-physics.js), [`dist/scenes.js`](dist/scenes.js), [`dist/pixel-melt.js`](dist/pixel-melt.js) |
| Loop timeline, binary export, and live touch during playback | [`dist/loops.js`](dist/loops.js), [return motion](dist/loop-return.js), [material transport](dist/loop-transport.js), [PNG export](dist/loop-png.js), [`dist/playback-touch.js`](dist/playback-touch.js), [`dist/touch-controls.js`](dist/touch-controls.js) |
| Regression checks and technical notes | [Request backlog](BACKLOG.md), [simulation references](SIMULATION-REFERENCES.md), [Strangelight loop format](STRANGELIGHT-LOOPS.md) |

## Verification and pendant integration

The release suite checks black starts in all 12 selectable modes, the 10 visible tools, and touch responses for all 21 material IDs. It also exercised recorded Particle Iris touch, Feline Gaze material colors, scene gestures, and the four public work areas. The backlog records the specific checks and the playback limitation around fast-moving particle edges.

Physical pendant playback still needs firmware and hardware verification. Use the loop-format notes to check decoder support for versions 1–10, then compare a captured material loop and its touch response on the pendant with browser playback. Browser replay uses captured preview frames. The exported `.bin` holds commands that the firmware must render.

### Standalone Chumbii + Loop firmware

In desktop Chrome, capture a visual loop and press Stop, then **Send loop → Send via USB**. Choose the pendant serial port and keep the tab open through confirmation. The board plays one silent rendered loop at 12 fps with a touch ripple. Hold BOOT for 1.4 seconds to open the menu. The existing Export button still saves command files for other decoders. This transfer requires the standalone firmware, which replaces the board’s previous software. Physical compatibility remains unverified.

### Local pendant verification

In the ribbon replay, follow the four ruffles during a turn and the fine strands after release. The ruffles use Studio’s spring grid. The strands brush and trail the moving fabric in 3D. The camera guard limits motion in view while hidden lengths follow the current. The 36 rim strands use Studio’s spring spacing and sample the moving ruffle wake. The eight inner strands pick up the second seam spring and contact the ruffles before clearing the lower skirt. Physical display pacing, touch latency and colour still need a connected pendant.

In Ruffle glow, check that the warm light spreads beyond the membrane while the closer fine threads stay readable. Compare the left and right turns, dive and repeated touch. Check the scheduled display rate while both glow passes run.

In Thread glow, compare the light around the pale strands during the turn and dive. Check that crossing behind a fold removes that strand’s light while foreground strands stay readable. Measure display timing with the glow active.

In Thread wake, follow a long inner strand during the release of a reversal and through a quiet swim. Check that the tip continues through the previous water path while the bell turns and that the strand still catches near its fold.

Double tap the bell, watch the rainbow travel through the canals and check that the saved body and thread pigments stay visible. Compare the ring, lip light and return to normal against the Studio capture.

In Strand depth, inspect fine threads during the roll, dive and recovery. A clear foreground strand should stay visible across a wet fold, then tuck behind it as the arm turns. Compare depth and color separately.

In Elastic springs, release immediately after a dive and watch the seam, middle sections and tips recover over several beats. Then compare a figure-eight and repeated contacts with the seeded Studio traces. Check that the brighter folds and fine strands remain clear on the physical screen.

In the Studio pose candidate, compare tilt and pitch during idle, both turns and the dive. Use the seeded WebGPU capture for the pose check. Check the wake shape independently after the reversal.

Double-tap the bell at the center and along its rim while it turns. Confirm the rainbow only fires on two valid taps. Check for stray bursts or flicks when the touch is interrupted or the menu opens.

In Ripple, let the animal coast for several beats. Follow the outer lip of a central arm as the ripple moves towards its tip. Check that the opposite seam stays close to the arm during a dive and reversal.

In Water and release, drag right and back left. Watch the central arms follow the old curve while the bell turns, then check how the tips gather. Compare the fine threads against the lit folds during release. The simulation gives the folds priority in projection.

In Drift and tension, let the animal swim untouched for several beats. Watch the central arms retain their length while the edges curl and the tips trail together. Look along the sides for fine strands catching and slipping free. The native contact test checks 420 hands-off frames.

In Four central arms, follow the lit edges a third of the way down the arms. Opposing folds should open to different sides of their own centre lines. Watch them gather as the bell banks, then separate as it coasts.

In Twist and release, follow the lower half of a ruffle as the bell banks. Each free section rotates with a delay and the two hems exchange sides. Compare the same gesture in both directions, especially the clockwise tips during recovery.

In the Ruffles preview, watch the narrow lit edge gather and reopen as the animal rolls. Follow the longer strands past release. The loose ends keep the previous bend briefly as the bell levels out. Use the full view to check tips near the screen edge.

The four central folds now start on a narrow collar inside the dome. Their scalloped edges open below the bell. The outer threads curve in toward the folds and their free ends trail the turn. Watch the attachment through both rolls, then compare the dive and release. This is a local firmware preview.

In the bell light preview, follow the eight lines from the crown as they split near the shoulder. Small highlights move down the lines with each pulse. Water and the inner folds remain visible between them. The lighting runs in the pendant renderer. The browser remains the reference.

The latest local preview carries the wake farther around a dive. The pendant colour button steps 45 degrees through the base Aurelia wheel with five separate tissue colours. After eight steps the saved custom colours return. During that cycle the other angles use Aurelia because the upload contains five colours, hue and seed.

The local Chumbii preview uses the browser’s stretch and bend equations for each central fold. The ruffles use six spring updates per tick and follow the moving skirt through the recovery. Compare both circles and a reversing drag through the coast. The fine strands use the projected coverage and travelling highlight from Studio in the 240 × 240 RGB565 preview. Frame pacing and touch-to-display latency on the physical board are pending.

Each kit includes its matching sketch and build script. The 1.28-3 kit includes all three presets. Run the existing release suite to verify both Chumbii locks and the kit checksums. Run [the native tests](tests/native/README.md) with `python3 -B tests/native/check.py` using Node and a C++17 compiler to compare the actual shipped sketch source with Studio’s steering and spin functions on a common test clock. The native tests do not flash hardware.

The pendant renderer is locked after the approved renderer-only change. Leave the browser lock and the native renderer digest in `tests/check_pendant_art.py` intact until another explicit unlock. The non-Chumbii profiles have no selectable Chumbii scene. Rebuild and review each enabled kit together when the renderer changes.
