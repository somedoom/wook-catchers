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

The front view starts with one CSS pixel per canvas pixel on the 240 × 240 paint surface. Very narrow windows scale it down to keep the entire case in view. The existing Expand and angled view controls change the preview only. Physical display density, colour and motion can differ.

The Medusa model uses a wider bezel opening for the simulator and a rainbow cord in the title bar colours. Chumbii, Orbit Explorer and Ouroboros size the round display to the available space. The case and cord stay outside the recorded canvas.

The full desk opens first. Choose Canvas for the pendant and mixer. Materials and Effects keep one shelf beside the display. Palette brings the swatches and colour editor together. Choose All tools to return.

Audio opens a separate view of the same display. Make a loop returns to the desk and points to Play & capture. A local track works independently of a canvas recording. Choose a track, set A and B and switch visualizers. Finish any capture before entering Audio. Return to studio pauses the track and keeps your canvas and take.

In **Audio → Mix layers**, choose up to three visualizers. Each layer has a visibility checkbox and an opacity slider. Choosing a visualizer already in use swaps the layers. Tap ripple or vortex and drag the kaleidoscope on the main display. The smaller phone preview follows the mix.

Drift changes angle, scale and brightness during playback. Turn it off to hold the current transformation. Lock a layer to exclude it from drift and shuffle. Shuffle prefers one broad texture with finer rings or lines and leaves hidden layers alone. Undo shuffle restores the previous choices and opacities. A/B cycling changes only the visible, unlocked first layer and skips modes already used in the mix. Press **Layers on** to return to single mode to cycle all six. Mix settings last until reload and stay separate from loop exports.

The strip under the pendant identifies your brush and effect even when you browse a different shelf. Hover over the display to see pixel coordinates. In Help, open a topic for gesture tips. Choose a visualizer to preview it, then use Choose track or drop a local file onto the audio controls. The timeline and A/B controls appear once a track is loaded. Return to studio pauses the file and focuses the display again. Picking a material also goes back to live painting.

On phones, use the bottom menu to jump to a shelf below the mixer. Lavender buttons show the selected effect bank, mode and audio visualizer. The selected material has a green check mark.

1. Pick a mode and a material, then draw on the display. Every material mode starts black. The deposited material supplies the visible shape, color, and texture, and the mode shapes its motion.
2. Choose **Play & capture**, draw a short take, then stop and replay it. Try a tap, hold, and release during replay. The mint section of the timeline marks the return. Use **Export → Download looping PNG** for the animation, **Commands (.bin)** for the original gestures or **Save for firmware** to keep both commands and frames in this browser.
3. In **Audio visualizers**, choose a local track from your device. Set the A and B points and enable **Next visualizer each loop** to rotate through the six visualizers on each wrap.

In **Effects → Eyes**, try the same strokes with each eye. Tap **Particle iris** to scatter grains and hold to gather them. Drag **Glass eye** to tilt the lens and hold to magnify the paint. Hold **Feline gaze** to open the slit, then release and watch it narrow. All three blink and look around on their own.

Choose **Chumbii** in the title bar. Lead him to one side, then reverse. Watch the lip curl under and roll back out as the bell refills. The long threads trail behind the turn. Circle him once and lift your finger to let him coast. **Call Chumbii** brings him back. The pendant simulation and touch coordinates use a 240 × 240 grid.

Open **Edit colours** beneath Chumbii to change the **Bell**, **Rim**, **Underside**, **Curls** or **Tentacles** independently. Drag a slider for hue or tap its square swatch for the colour picker. Studio adapts the pigment to the original tissue brightness and keeps the transparent layers. Use the curved arrow to return one part to the base palette. **Reset all** restores the original Aurelia colours.

Pick a named preset to apply a whole look, then fine-tune each part. **Save custom** stores one look. **My colours** recalls it after trying another preset or reloading. Saving again replaces that stored look. **Done** closes the editor. Add `#chumbii-colours` to the Studio URL to open the editor directly.

Choose **↑ Pendant** to preview the five swatches. **Download preset** saves the colours and swim seed. **Send via USB** in desktop Chrome requires the matching firmware with Chumbii selected. Studio waits for a [CHUM2 receiver](STRANGELIGHT-LOOPS.md#chumbii-receiver) and checks the saved values. On older CHUM1 firmware, sending just the base hue is a separate choice. The pendant uses its native 2D drawing and RGB565 shading. Colour and lighting can differ from the browser.

The **Orbit Explorer** and **Ouroboros** title buttons open separate windows. The browser versions use the Orbit and Serpent prototypes. The smaller native games share their main gestures. The native Orbit preset has five planets and a sun. The browser adds multi-star systems and galaxy travel.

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

A saved loop includes the command file and captured visual frames for USB playback. The USB limits of 720 frames and 6 MiB include the return. The compact .bin cannot store that motion or the initial paint layer. Older saved frames stay as recorded. Your audio file stays separate. The loops stay on this device until removed or browser storage is cleared or evicted. Download a copy for long-term storage.

## Where to pick up

| Area | Entry point |
| --- | --- |
| Studio controls, canvas, and recording | [`dist/studio.js`](dist/studio.js) |
| Material motion, scene rendering, and Pixel Melt | [`dist/material-physics.js`](dist/material-physics.js), [`dist/scenes.js`](dist/scenes.js), [`dist/pixel-melt.js`](dist/pixel-melt.js) |
| Loop timeline, binary export, and live touch during playback | [`dist/loops.js`](dist/loops.js), [return motion](dist/loop-return.js), [material transport](dist/loop-transport.js), [PNG export](dist/loop-png.js), [`dist/playback-touch.js`](dist/playback-touch.js), [`dist/touch-controls.js`](dist/touch-controls.js) |
| Audio analysis and rendering | [`dist/audio-features.js`](dist/audio-features.js), [`dist/audio-visuals.js`](dist/audio-visuals.js) |
| Regression checks and technical notes | [Request backlog](BACKLOG.md), [simulation references](SIMULATION-REFERENCES.md), [Strangelight loop format](STRANGELIGHT-LOOPS.md) |

## Verification and pendant integration

The release suite checks black starts in all 12 selectable modes, the 10 visible tools, and touch responses for all 21 material IDs. It also exercised recorded Particle Iris touch, Feline Gaze material colors, scene gestures, and cycling through the six audio visualizers. The backlog records the specific checks and the playback limitation around fast-moving particle edges.

Physical pendant playback still needs firmware and hardware verification. Use the loop-format notes to check decoder support for versions 1–10, then compare a captured material loop and its touch response on the pendant with browser playback. Browser replay uses captured preview frames. The exported `.bin` holds commands that the firmware must render.

### Standalone Chumbii + Loop firmware

In desktop Chrome, capture a visual loop and press Stop, then **Send loop → Send via USB**. Choose the pendant serial port and keep the tab open through confirmation. The board plays one silent rendered loop at 12 fps with a touch ripple. Hold BOOT for 1.4 seconds to open the menu. The existing Export button still saves command files for other decoders. This transfer requires the standalone firmware, which replaces the board’s previous software. Physical compatibility remains unverified.
