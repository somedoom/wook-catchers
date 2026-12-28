# Doom Studio handoff

Doom Studio is the browser playground for designing interactive loops for the Strangelight pendant. It simulates a 240 × 240 round display with 12 selectable modes and 10 shelf materials. You can capture and replay loops.

Read [the release rules](AGENTS.md) before editing or publishing.

## Run on another computer

Clone or download the repository and open a terminal in its root. Run the following command with Python 3 installed.

```sh
python3 -m http.server 8000 --directory dist
```

Open [Doom Studio](http://localhost:8000/) or the [Touchback guide](http://localhost:8000/touchback.html). `dist/` contains the editable HTML, CSS, JavaScript modules, and assets. It runs directly from a static HTTP server without a build step.

## Try the current build

Open [Showcase](http://localhost:8000/show.html) for seven scenes, ten materials and twelve effects. Every tile runs a live scene. **Play tour** changes the selection every 16 seconds. Touch the display to take over, press **F** for full screen, **R** to restart, **T** to toggle the tour and **[** or **]** to change scenes. The [booth link](http://localhost:8000/show.html?booth=1#nightshift) returns to the tour 45 seconds after the last release. An explicit pause keeps the selection in place. The ordinary tour stays put after a touch.

When a window loses focus, the desk, games and recording preview cancel the unfinished contact. Touch again to continue. A piece that takes longer than eight visible seconds to open is skipped during a tour. When browsing by hand, the last working scene stays available. Choose **Restart** to retry the current scene.

| Scene | First move | Then try |
| --- | --- | --- |
| [Night Shift](http://localhost:8000/encore.html?scene=nightshift) | Hold to charge the engines. Steer to one side until its rail lights up. Lift to launch. | Slide back to centre before the bend to cancel. Line up with two gates in a row to open the wings. Catch a third to spread them. |
| [Paper Sun](http://localhost:8000/encore.html?scene=papersun) | Draw a long curve. Lead the crane through the blossoms. | Tap the sun to change the hour. On a compatible phone, tilt to separate the paper layers. |
| [Quicksilver](http://localhost:8000/encore.html?scene=quicksilver) | Pull a drop free and flick it. Hold still to grow a crown. | Draw a wide circle for a spinning ring. Reverse direction or tap clear water for ripples. |

Select **Show me** in any of the three scenes for a 15-second live example. A white ring shows where to touch. Take over with a drag or the arrow keys. In Night Shift the pilot can join the flight on your current street. The renderer adjusts its resolution between 240, 480 and 720 pixels. **240 px** locks the preview to the round RGB565 rendering path. The examples work without a microphone or tilt sensor. The microphone only starts on request. The scene modules and the [source and replay checks](firmware/encore/README.md) are independent of the board downloads in **Download firmware**.

In **Night Shift**, make four consecutive left turns or four consecutive right turns. On returning to the same block, hold as the dragon crosses the skyline and lift while the pearl is glowing. It follows the ship and gives the engines a second burst. Choose **Fly with the dragon** below the instructions for an 18-second example. [Turn right](http://localhost:8000/encore.html?scene=nightshift&circuit=right) or [turn left](http://localhost:8000/encore.html?scene=nightshift&circuit=left). You can take over at any point.

The paint desk opens with **Light** on. Press **L** before recording for the classic renderer. See [the brush and effect guide](LIGHTING.md) for each gesture, its colours and measured performance. Select **Pendant .bin** or **Animation** to keep the finished lighting. **Commands (.bin)** saves gestures and plays them with classic shading.

The front view starts with one CSS pixel per canvas pixel on the 240 × 240 paint surface. Very narrow windows scale it down to keep the entire case in view. The existing Expand and angled view controls change the preview only. Physical display density, colour and motion can differ.

The Medusa model uses a wider bezel opening for the simulator and a rainbow cord in the title bar colours. Chumbii, Orbit Explorer, Ouroboros and Navi size the round display to the available space. The case and cord stay outside the recorded canvas.

The full desk opens first. Choose Canvas for the pendant and mixer. Materials and Effects keep one shelf beside the display. Palette brings the swatches and colour editor together. Choose All tools to return.

The strip under the pendant identifies your brush and effect even when you browse a different shelf. Hover over the display to see pixel coordinates. In Help, open a topic for gesture tips.

On phones, use the bottom menu to jump to a shelf below the mixer. Lavender buttons show the selected effect bank and mode. The selected material has a green check mark.

1. Pick a mode and a material, then draw on the display. Every material mode starts black. The deposited material supplies the visible shape, color, and texture, and the mode shapes its motion.
2. Choose **Play & capture**, draw a short take, then stop and replay it. Try a tap, hold, and release during replay. The mint section of the timeline marks the return. Use **Export → Download looping PNG** for the animation, **Commands (.bin)** for the original gestures (enter a file name or leave it blank for the default) or **Save for firmware** to keep the name, commands and frames in this browser.
3. Choose **Export → Pendant .bin** to keep a portable copy of the finished frames and the motion for each frame. Use **Send .bin** in desktop Chrome to choose that file again, even in a fresh browser. The firmware page also has **Choose Pendant .bin**. Connect the pendant, choose **Send via USB** and wait for confirmation. This file needs a motion-capable receiver.

**Name on pendant** starts with the current title, the saved name or the imported filename without its extension. Edit it before sending to change only the displayed name. A compatible receiver saves the label with its recording. Older receivers keep numbered slots. A downloaded Pendant .bin carries its title in the filename, so keep that name when moving the file.

**Send loop** sends the current take directly. **Send via USB** next to a browser save works the same way. Studio asks the receiver which format it supports. It sends the [motion file](STRANGELIGHT-LOOPS.md#pendant-bin-with-motion) to a compatible pendant, procedural commands to a WOOK1 receiver or plain frames to older frame receivers. Old browser saves lack a captured material map and retain their original playback options. A downloaded Pendant .bin will stop before transfer if the receiver lacks motion support.

**Auto size for pendant** starts on. It adapts the width and spacing of future strokes to the 240 × 240 canvas, the material and the effect. Try Koi in Free play at 120%, then switch to a two-by-two Mirror tiles grid and place a second fish at 150%. Move **Material size** for a fixed percentage across materials and effects. Check the box again to resume. Existing paint keeps its original size. Captures store the chosen sizes in the existing loop format.

With **Light** off, Studio keeps the visible picture when you switch effects or change the Mirror tiles grid. Even if you switch again before the fade finishes, the saved cue and the display use the same sampling and colour rounding as the procedural player. **Light** on keeps the finished-frame export.

For eligible takes recorded with **Light** off using any of the ten shelf materials in Free Play, Mirror Tiles, Kaleidoscope, Vortex, Prism Bloom, Lava Lamp, Crystal Cave, Solar Flare, Glass Eye, Feline Gaze or Particle Iris, **Download for firmware simulator** saves a separate [procedural loop](STRANGELIGHT-LOOPS.md#procedural-starting-state-version-11) that includes existing paint and live fades between supported effects. Choose **Open in firmware simulator** to preview the capture directly. To replay a file you already downloaded, open the simulator from [Pendant firmware](dist/firmware.html), select the file, and use the play and position controls. Tap, hold, or drag the round display to test touchback. For new Pixel Melt takes, use Pendant .bin for interactive playback or the looping PNG for the animation. The simulator still opens existing tile-based Pixel Melt files.

To see the fine strokes in a classic recording, place **Anemones** along the bottom and draw **Koi** across their crowns. Watch for the light edges of the fins and the small dots on the tips as the fish pass over them. The offline simulator uses the same updated renderer as the Studio preview of a procedural file.

In **Effects → Eyes**, try the same strokes with each eye. Tap **Particle iris** to scatter grains and hold to gather them. Drag **Glass eye** to tilt the lens and hold to magnify the paint. Try Moon jellies first, then drag Glitter through their wakes. With **Light** off, the procedural simulator replays each pulse before the following touch. Hold **Feline gaze** to open the slit, then release and watch it narrow. All three blink and look around on their own.

Choose **Chumbii** in the title bar. Lead him to one side, then reverse. Watch the lip curl under and roll back out as the bell refills. The long threads trail behind the turn. Circle him once and lift your finger to let him coast. **Call Chumbii** brings him back. The pendant simulation and touch coordinates use a 240 × 240 grid.

Open **Edit colours** beneath Chumbii to change the **Bell**, **Rim**, **Underside**, **Curls** or **Tentacles** independently. Drag a slider for hue or tap its square swatch for the colour picker. Studio adapts the pigment to the original tissue brightness and keeps the transparent layers. Use the curved arrow to return one part to the base palette. **Reset all** restores the original Aurelia colours.

Pick a named preset to apply a whole look, then fine-tune each part. **Save custom** stores one look. **My colours** recalls it after trying another preset or reloading. Saving again replaces that stored look. **Done** closes the editor. Add `#chumbii-colours` to the Studio URL to open the editor directly.

Choose **↑ Pendant** to preview the five swatches. **Download preset** saves the colours and swim seed. **Send via USB** in desktop Chrome requires the matching firmware with Chumbii selected. Studio waits for a [CHUM2 receiver](STRANGELIGHT-LOOPS.md#chumbii-receiver) and checks the saved values. On older CHUM1 firmware, sending just the base hue is a separate choice. The pendant uses its native 2D drawing and RGB565 shading. Colour and lighting can differ from the browser.

### Ready-made scenes

The title buttons open separate windows so you can leave a painting on the desk. A scene has its own gestures. The paint controls and loop recorder stay in Studio.

- Open [Navi](dist/lights.html) from the title bar. The browser draws her wings and glow at 720 × 720 while keeping the pendant’s 240 × 240 touch coordinates. Tap to change her glow. Double-tap the left or right half to roll in that direction. Hold to let her circle your finger, drag to lead her and release to watch her settle. With the display focused, hold Space and use the arrow keys to drag.
- **Navi** dances on her own. To let her respond to music around you, click **Mic off** and allow microphone access. Analysis stays in the browser and nothing is recorded or sent. Click **Mic on** to stop. Pausing, hiding the tab or closing it also stops listening.
- In [Ouroboros](dist/ouroboros.html), tap the head or pull it inward to start. Steer toward fruit and avoid the serpent’s body. Each bite moves the mandala deeper into view. Every third bite opens a kaleidoscope.
- In [Orbit Explorer](dist/orbit.html), drag a planet, pause and release to place it in orbit. Flick to throw. Watch a tight orbit charge gold, then sling the planet into a wider lane. Circle a spiral to send bodies through and triple-tap to follow. Watch for the departing system inside the spiral on linked trips and onward jumps.

The browser games use the Orbit and Serpent prototypes. The smaller native games share their main gestures. The native Orbit preset has five planets and a sun. The browser adds multi-star systems and galaxy travel.

In the browser, draw a circle around a spiral to send bodies through a black hole. Triple-tap the spiral to follow them. Each spiral can take up to 10 suns, including four heavy suns, and either 16 planets from a single-star system or eight from a multi-star system. Excess bodies stay with you. If the destination fails its 36-second orbit simulation, retry the same spiral to keep your transfers. Choosing another destination leaves them behind.

Orbit keeps the visible 720 px canvas and 240-unit touch coordinates on all graphics paths. Accelerated WebGL draws nine sky samples per world pixel. Software WebGL uses one, retaining the planet materials, rings, trails and portal shader. Fine stars can look softer on a CPU. If WebGL is unavailable the Canvas version still supports play and travel.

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

Choose **Download firmware** in the same browser profile. Under **Saved loops**, check the loops to include in the ZIP. Use **Looping PNG** to download the animated image. A **Preview** link appears on saves that have a procedural version. The ZIP puts those procedural files and an offline player in its `Simulator` folder. Open `Simulator/Open firmware simulator.html`, then choose one of the .bin files from that folder to play, scrub or test touchback.

The `Loops` folder keeps the original command files for all checked rows. The installer leaves them there. To play a saved loop on your pendant after installing, use **Send via USB** on that row. **Back to Studio** returns to the original Studio tab when available. Older saves can be included in the kit as they were saved.

A new saved loop includes the command file, the captured frames and motion data, and a procedural simulator file when that take supports it. Choose **Pendant .bin** on that row to keep the interactive copy outside browser storage. The USB limits of 720 frames and 6 MiB include the return. The loops stay on this device until removed or browser storage is cleared or evicted. Download a copy for long-term storage.

## Where to pick up

| Area | Entry point |
| --- | --- |
| Studio controls, canvas, and recording | [`dist/studio.js`](dist/studio.js) |
| Automatic brush sizing and stroke smoothing | [`dist/brush.js`](dist/brush.js) |
| Navi preview | [shared RGB565 and RGBA renderer](firmware/lights/Lights.h), [WebAssembly build](firmware/lights/build_browser.py), [browser controls](dist/lights.js) |
| Material motion, scene rendering, and Pixel Melt | [`dist/material-physics.js`](dist/material-physics.js), [`dist/scenes.js`](dist/scenes.js), [`dist/pixel-melt.js`](dist/pixel-melt.js) |
| Loop timeline, binary export, and live touch during playback | [`dist/loops.js`](dist/loops.js), [return motion](dist/loop-return.js), [material transport](dist/loop-transport.js), [PNG export](dist/loop-png.js), [`dist/playback-touch.js`](dist/playback-touch.js), [`dist/touch-controls.js`](dist/touch-controls.js) |
| Regression checks and technical notes | [Request backlog](BACKLOG.md), [simulation references](SIMULATION-REFERENCES.md), [Strangelight loop format](STRANGELIGHT-LOOPS.md) |

## Verification and pendant integration

The release suite exercises all 29 Showcase tiles, example takeovers, manual pause and unattended return. It checks all 120 visible mode and material combinations for a black start and a stroke visible after RGB565 quantization. It also checks automatic sizing, manual override, touch responses, scene gestures and the four public work areas. For Navi it compares 279 WebAssembly frames with native C++ at each output size during holds, drags, releases and clock rollover. It verifies that the preview reuses one `ImageData` view over the WebAssembly frame buffer.

To rebuild Navi, install `ziglang==0.13.0` in a Python environment and run `python3 -B firmware/lights/build_browser.py`. This regenerates `dist/lights.wasm`. The downloadable firmware chooser lists its supported games separately.

The backlog records the specific checks and the playback limitation around fast-moving particle edges.

Physical pendant playback still needs firmware and hardware verification. Use the loop-format notes to check decoder support for versions 1–10, then compare a captured material loop and its touch response on the pendant with browser playback. Browser replay uses captured preview frames. **Commands (.bin)** stores commands for a compatible renderer. **Pendant .bin** carries rendered images and motion parameters for the receiver.

### Standalone Chumbii + Loop firmware

In desktop Chrome, capture a visual loop and press Stop, then **Send loop → Send via USB**. Choose the pendant serial port and keep the tab open through confirmation. The legacy standalone board plays one silent rendered loop at 12 fps with a touch ripple. Hold BOOT for 1.4 seconds to open the menu. The existing Export button still saves command files for other decoders. This transfer requires the standalone firmware, which replaces the board’s previous software. Physical compatibility remains unverified.

## Pendant firmware verification

See [firmware checks and bench verification](firmware/README.md) for the staged-file hook, CI and recovery tests before firmware distribution.
