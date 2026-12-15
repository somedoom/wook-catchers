# Wook Studio handoff

Wook Studio is the browser playground for designing interactive loops for the Strangelight pendant. It simulates a 240 × 240 round display with 12 selectable modes and 10 shelf materials, loop capture and replay, and a separate audio visualizer panel.

Read [the release rules](AGENTS.md) before editing or publishing.

## Run on another computer

Clone or download the repository and open a terminal in its root. Run the following command with Python 3 installed.

```sh
python3 -m http.server 8000 --directory dist
```

Open [Wook Studio](http://localhost:8000/) or the [Touchback guide](http://localhost:8000/touchback.html). `dist/` contains the editable HTML, CSS, JavaScript modules, and assets. It runs directly from a static HTTP server without a build step.

## Try the current build

The full desk opens first. Choose Canvas for the pendant and mixer. Materials and Effects keep one shelf beside the display. Palette brings the swatches and colour editor together. Choose All tools to return.

Audio opens a separate view of the same display. Make a loop returns to the desk and points to Play & capture. A local track works independently of a canvas recording. Choose a track, set A and B and switch visualizers. Finish any capture before entering Audio. Return to studio pauses the track and keeps your canvas and take.

The strip under the pendant identifies your brush and effect even when you browse a different shelf. Hover over the display to see pixel coordinates. In Help, open a topic for gesture tips. Choose a visualizer to preview it, then use Choose track or drop a local file onto the audio controls. The timeline and A/B controls appear once a track is loaded. Return to studio pauses the file and focuses the display again. Picking a material also goes back to live painting.

On phones, use the bottom menu to jump to a shelf below the mixer. Lavender buttons show the selected effect bank, mode and audio visualizer. The selected material has a green check mark.

1. Pick a mode and a material, then draw on the display. Every material mode starts black. The deposited material supplies the visible shape, color, and texture, and the mode shapes its motion.
2. Choose **Play & capture**, draw a short take, then stop and replay it. Try a tap, hold, and release during replay. **Export** downloads `wook_loop.bin`.
3. In **Audio visualizers**, choose a local track from your device. Set the A and B points and enable **Next visualizer each loop** to rotate through the six visualizers on each wrap.

In **Effects → Eyes**, try the same strokes with each eye. Tap **Particle iris** to scatter grains and hold to gather them. Drag **Glass eye** to tilt the lens and hold to magnify the paint. Hold **Feline gaze** to open the slit, then release and watch it narrow. All three blink and look around on their own.

Choose **Chumbii** in the title bar. Lead him to one side, then reverse. Watch the lip curl under and roll back out as the bell refills. The long threads trail behind the turn. Circle him once and lift your finger to let him coast. **Call Chumbii** brings him back. The pendant simulation and touch coordinates use a 240 × 240 grid.

Open **Edit colours** beneath Chumbii to change the **Bell**, **Rim**, **Underside**, **Curls** or **Tentacles** independently. Drag a slider for hue or tap its square swatch for the colour picker. Studio adapts the pigment to the original tissue brightness and keeps the transparent layers. Use the curved arrow to return one part to the base palette. **Reset all** restores the original Aurelia colours.

Pick a named preset to apply a whole look, then fine-tune each part. **Save custom** stores one look. **My colours** recalls it after trying another preset or reloading. Saving again replaces that stored look. **Done** closes the editor. Add `#chumbii-colours` to the Studio URL to open the editor directly.

Choose **↑ Pendant** to see which hue the receiver gets. **Download preset** saves a single hue and a stable swim seed for this browser. Extra palettes and individual part colours are specific to Studio. The seed is for the receiver and does not change the browser simulation. **Send via USB** needs a Web Serial browser and firmware implementing the proposed [Chumbii receiver](STRANGELIGHT-LOOPS.md#chumbii-receiver-proposal). Stock pendant compatibility is unverified. This action cannot install firmware.

**Download firmware** opens a separate tab so the Studio loop stays open. Select the exact board and, for 1.43-B, the matching panel controller. Choose the presets, then download the kit. Unsupported boards have no download. The chooser loads only the selected ZIP.

## Where to pick up

| Area | Entry point |
| --- | --- |
| Studio controls, canvas, and recording | [`dist/studio.js`](dist/studio.js) |
| Material motion, scene rendering, and Pixel Melt | [`dist/material-physics.js`](dist/material-physics.js), [`dist/scenes.js`](dist/scenes.js), [`dist/pixel-melt.js`](dist/pixel-melt.js) |
| Loop timeline, binary export, and live touch during playback | [`dist/loops.js`](dist/loops.js), [`dist/playback-touch.js`](dist/playback-touch.js), [`dist/touch-controls.js`](dist/touch-controls.js) |
| Audio analysis and rendering | [`dist/audio-features.js`](dist/audio-features.js), [`dist/audio-visuals.js`](dist/audio-visuals.js) |
| Regression checks and technical notes | [Request backlog](BACKLOG.md), [simulation references](SIMULATION-REFERENCES.md), [Strangelight loop format](STRANGELIGHT-LOOPS.md) |

## Verification and pendant integration

The release suite checks black starts in all 12 selectable modes, the 10 visible tools, and touch responses for all 21 material IDs. It also exercised recorded Particle Iris touch, Feline Gaze material colors, scene gestures, and cycling through the six audio visualizers. The backlog records the specific checks and the playback limitation around fast-moving particle edges.

Physical pendant playback still needs firmware and hardware verification. Use the loop-format notes to check decoder support for versions 1–10, then compare a captured material loop and its touch response on the pendant with browser playback. Browser replay uses captured preview frames. The exported `.bin` holds commands that the firmware must render.

### Standalone Chumbii + Loop firmware

In desktop Chrome, capture a visual loop and press Stop, then **Send loop → Send via USB**. Choose the pendant serial port and keep the tab open through confirmation. The board plays one silent rendered loop at 12 fps with a touch ripple. Hold BOOT for a second to switch between Chumbii and the saved loop. The existing Export button still saves command files for other decoders. This transfer requires the standalone firmware, which replaces the board’s previous software. Physical compatibility remains unverified.
