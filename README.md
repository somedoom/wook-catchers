# Wook Studio handoff

Wook Studio is the browser playground for designing interactive loops for the Strangelight pendant. It simulates a 240 × 240 round display with 21 modes, 12 shelf materials and 19 compatible material IDs, loop capture and replay, and a separate audio visualizer panel. This handoff covers the December 6, 2026 simulator state.

Read [the release rules](AGENTS.md) before editing or publishing.

## Run on another computer

Clone or download the repository and open a terminal in its root. Run the following command with Python 3 installed.

```sh
python3 -m http.server 8000 --directory dist
```

Open [Wook Studio](http://localhost:8000/) or the [Touchback guide](http://localhost:8000/touchback.html). `dist/` contains the editable HTML, CSS, JavaScript modules, and assets. It runs directly from a static HTTP server without a build step.

## Try the current build

1. Pick a mode and a material, then draw on the display. Every material mode starts black. The deposited material supplies the visible shape, color, and texture, and the mode shapes its motion.
2. Choose **Play & capture**, draw a short take, then stop and replay it. Try a tap, hold, and release during replay. **Export** downloads `wook_loop.bin`.
3. In **Audio visualizers**, play the sample or choose a local track. Set the A and B points and enable **Next visualizer each loop** to rotate through the six visualizers on each wrap.

Open **Visit Chumbii** in Interaction modes to see the jelly in open water. Lead him to one side, then reverse. The shoulder starts each squeeze. Watch the lip curl under and roll back out as the bell refills. Circle him once in either direction to start a lit roll, then lift your finger and let him coast. The long tentacles gather around the center fronds while their tips finish the previous turn. The center fronds bunch on a squeeze and unfold one by one. Look between the folds for eight fine threads. The longest grow nearest the center. Shorter, paler threads trail from the rim. Drag Palette to recolor the whole animal while the water stays blue. In WebGPU, look for a strand riding a fold briefly before its tip drifts free. Light runs along branching canals and catches the edges of the folds. The pendant simulation and touch coordinates use a 240 × 240 grid.

## Visit Ember

Choose **Dragon** in the title bar, or open the Studio URL with `#dragon` at the end. Tap the sky to summon a pearl. Drag it slowly to lead Ember, hold still to let him coil, or draw a circle around the sky to send a glint down his back as he spirals. Stroke slowly near his face to watch the lids slide over his eyes. Watch his legs tuck closer as he speeds up. Use **Scales** to change his colours. The browser remembers your choice and either endpoint restores red and gold.

**Studio** takes you back to the paint desk. The dragon requires WebGL 2 and loads only when opened. Like Chumbii, he lives outside the recorded mode bank and does not export to the pendant.

## Where to pick up

| Area | Entry point |
| --- | --- |
| Studio controls, canvas, and recording | [`dist/studio.js`](dist/studio.js) |
| Material motion, scene rendering, and Pixel Melt | [`dist/material-physics.js`](dist/material-physics.js), [`dist/scenes.js`](dist/scenes.js), [`dist/pixel-melt.js`](dist/pixel-melt.js) |
| Loop timeline, binary export, and live touch during playback | [`dist/loops.js`](dist/loops.js), [`dist/playback-touch.js`](dist/playback-touch.js), [`dist/touch-controls.js`](dist/touch-controls.js) |
| Audio analysis and rendering | [`dist/audio-features.js`](dist/audio-features.js), [`dist/audio-visuals.js`](dist/audio-visuals.js) |
| Regression checks and technical notes | [Request backlog](BACKLOG.md), [simulation references](SIMULATION-REFERENCES.md), [Strangelight loop format](STRANGELIGHT-LOOPS.md) |

## Verification and pendant integration

The simulator work checked the black starting canvas in all 21 modes and initial deposits with all 12 shelf materials and 19 compatible material IDs in Pixel Melt. It also exercised recorded Particle Iris touch, Feline Gaze material colors, scene gestures, and cycling through the six audio visualizers. The backlog records the specific checks and the playback limitation around fast-moving particle edges.

Physical pendant playback still needs firmware and hardware verification. Use the loop-format notes to check decoder support for versions 1–8, then compare a captured material loop and its touch response on the pendant with browser playback. Browser replay uses captured preview frames. The exported `.bin` holds commands that the firmware must render.
