# Procedural loop playback

The .bin files exported from Studio and included in preset ZIPs contain WOOK brush commands, clip timing, and settings. Studio's current playback uses the captured browser frames. The existing pendant loop transfer uses the separate LOOP1 JPEG protocol. These are retained as compatibility paths while the procedural player is built.

The host simulator and the ESP32-S3 compile probe use the same portable C++. Chrome runs the existing Studio renderer as the reference. The two sides compare using the same input at each stage. Compare the final 240 × 240 display through tap, hold, drag, mode transitions and loop wrap once the stages are connected. Test display colour, cadence and touch latency separately on a pendant.

## Browser firmware simulator

From an eligible Studio take, open **Export → Open in firmware simulator**. The [simulator page](../../dist/firmware-sim.html) also opens supported WOOK files directly. It uses the same portable C++ loop interpreter, physics, compositor, and touchback in a WebAssembly worker. The worker reads the file locally, renders frames as needed, and sends them to the round canvas for display. The browser viewer's raster scratch is separate from the ESP scanline memory budget.

Rebuild the module after editing portable C++ or the browser adapter. Use the matching [WASI SDK 25.0 release](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-25) for the build host.

```sh
python3.12 -B firmware/procedural/build_browser.py /path/to/wasi-sdk/bin/clang++
```

Commit the resulting `dist/firmware-sim.wasm` with the source changes. The browser checks verify that the bundled module matches the current source fingerprint and compare its rendered pixels with the native test executable. The Studio workflow also builds the simulator with the pinned Linux SDK. [Runtime notices](../../dist/firmware-sim-notices.txt)

## Portable components

- WookLoop.h validates and schedules the command stream in WOOK v1–v13. It reads from an immutable caller-supplied source and allocates no heap memory. The prototype limits files to 256 KiB and up to 60 seconds of recorded ticks.
- Checkpoint.h restores the first captured frame of a WOOK v11–v13 take, including existing paint, brush and mode state, palette tracks and the shared wake. The record adds no rendered pixels.
- Brush.h generates seeded deposits from WOOK brush commands using Studio’s spacing, pressure, sizing and rim motion. WOOK v12 adds fractional coordinates and pressure to the original integer brush cues.
- MaterialReplay.h runs seeded Soap Bubbles, Glitter and Lava in Free Play, Mirror Tiles, Kaleidoscope, Lava Lamp, Crystal Cave and Solar Flare. The solver advances five 60 Hz steps per recorded tick for legacy timing. WOOK v12 and v13 replay Studio’s actual substep counts, palette clock, flow clock and input order. Paint, motion, pops and their spray come from procedural state and commands.
- MaterialParticles.h keeps Glitter and Lava in the same bounded particle pool. GlitterOptics.h reproduces the foil cuts and glints. LavaMotion.h and LavaOptics.h reproduce hot convection, cooling, joining, and the advected crust and glow. The Lava shader uses 80-pixel scanline sections with adjacent density samples and the material solver couples all three materials through Studio’s shared current.
- Palette.h keeps an immutable palette track for each deposit, applies the recorded phase and advances it through the shorter OKLCH hue arc. It reuses palette slots when no live deposits or spray reference them. The sampler follows Studio's 256 samples per stop. [CSS hue interpolation](https://www.w3.org/TR/css-color-4/#hue-interpolation)
- MaterialDisplay.h shades the film, foil and spray in scanlines. It samples the foil beneath translucent film with a bounded row cache.
- MaterialTake.h holds two procedural simulation states at a clip seam and reuses one wake and contact workspace. Mixer.h implements Studio's overlap schedule and the Crossfade, Vortex Wipe and Echo Trails kernels.
- MaterialTouchSession.h follows the recorded mode on playback and preserves the original contact through a cut. The spring field reads the projected material response so foil and film retain their individual drift and buoyancy.
- Kaleidoscope.h reproduces Studio's wedge projection and alpha-driven pattern across the six fold settings.
- MaterialProjection.h applies the Lava Lamp, Crystal Cave and Solar Flare optics to live pigment. Crystal Cave captures its focus and pigment footprint as geometry so small differences at spray edges do not shift the entire faceted pattern.
- MirrorTiles.h remaps the material layer for all six Mirror Tiles grid sizes. The sampler uses the Studio pixel centers, round display boundary, colour and coverage interpolation. It reads source pixels through the renderer without allocating a second full frame.

The host tests run the reader against an actual Studio export and encoder fixtures for all ten file versions. The brush test compares emitted deposits against Studio’s paint functions. Native replays compare complete 96-tick film, burst and flake state in standalone and mixed scenes. They also check overlapping clips, a reset, loop wrap and a backward seek. The tested standalone Glitter frames matched pixel for pixel. Mixed film and foil agreed within one RGB level before spray, and the worst mixed display error at a spray edge was 23 levels. The mixed hold, drag and release replay agreed within one RGB level. The compositor checks all three mixer styles against Studio, including glow-phase overlap timing. The palette suite compares 1,568 Chrome swatch samples plus a WOOK replay with changing animated palettes. The touch suite compares tap, hold, drag, delayed release, cancellation and gesture handoff on a changing source frame. For shared input pixels the Kaleidoscope wedge pass matched exactly. The measured swatches and standalone touch responses agreed within one RGB level. The mode handoffs agreed within two RGB levels. The ESP32-S3 compile probe builds the portable code and exercises the replay seam API.

```sh
python3.12 -B tests/procedural/check.py
python3.12 -B tests/procedural/check_esp.py
```

The first command needs Clang, Chrome and Python Playwright. The second needs Arduino CLI 1.3.1 and ESP32 core 2.0.17. The compile probe creates a temporary sketch and only compiles it. The Studio GitHub workflow runs the host comparison suite.

## Remaining fidelity work

Continue with the remaining material solvers and modes, more mixed combinations, and the live mode-change fade baked into Studio captures. The current Kaleidoscope host path uses a source pigment frame for random reads. The ESP32 probe uses scanline scratch and exercises the sampler interface. A bounded pigment cache and physical frame pacing still need verification. The display path uses portable spray coverage. On the compared film-only frames the largest display error was 1 RGB level out of 255. On the compared spray frames the maximum mean error across painted pixels was 0.73 per RGB channel and the largest edge error was 32. Finish antialiasing parity before claiming a pixel-exact full loop.

WOOK v1–v10 store quantized commands at 12 Hz and start from an empty paint layer. The opt-in procedural download preserves existing supported paint at the first captured frame. It records the motion updates and fractional pointer inputs between samples. Live mode fades, unported modes and materials, and remaining raster differences still prevent a complete Studio match. Verify the complete replay before adding a procedural loop to a preset kit.

Verified against GitHub main `32354fad058394d35eb130e4c98bb0fec8c0d728` and Sites v42 source `9ac56a73cb1e767eacca25cc8592bc56c5b0a090`. Their Studio distributions matched byte for byte. The Chrome release suite and the ESP32-S3 compile probe passed. The compile probe includes the Arduino runtime, both procedural cursors, their shared scratch, the material response map and two touch fields. The isolated compile probe used 340,733 bytes of app space and 229,844 bytes of static RAM. Shared scratch and compact palette storage saved 40,048 bytes relative to the first mixed-material probe. Pendant frame pacing, touch latency, and memory alongside the installed firmware remain to be verified.

The WOOK v11 checkpoint comparison used Studio’s actual Export control after painting both materials before capture. On Chrome at 390 px and 1,220 px, the largest first-frame error inside the round display was one RGB level. A controlled animated-palette checkpoint also verified the material state, wake, spray, malformed payload rejection and repeatability after a backward seek. The full Studio release suite and Chumbii lock passed. The ESP32-S3 checkpoint compile used 343,717 bytes of app space and 229,860 bytes of static RAM. The probe did not flash a board.

The WOOK v12 comparison replayed every frame of real mixed-paint Chrome takes with a drag, hold and release at 390 px and 1,220 px. Over seven captured frames at each width, the largest RGB error measured 33 on the phone-width take and one on the desktop take. Every frame stayed below 0.15 mean RGB error over the round display. A separate ten-frame controlled take matched material motion with a one-level maximum raw pigment difference. The Studio release suite and Chumbii lock passed. The ESP32-S3 compile used 344,557 bytes of app space and 229,924 bytes of static RAM. No hardware was flashed.

Lava Lamp, Crystal Cave and Solar Flare were exercised through Studio export and native playback at 390 px and 1,220 px. Each of the six seven-frame captures had a maximum RGB error of two. Across separate ten-frame mixed-paint takes with bubble spray, the peak display errors for these modes were 25, 22 and 41 respectively. Tap, hold, drag and release with the same source frame and material response matched Chrome within one RGB level. The shared Studio suite and Chumbii guard passed, and the ESP32-S3 compile probe used 356,221 bytes of app space and 230,364 bytes of static RAM. Physical playback remains unverified.

The viewer was checked in Chrome at 390 px and 1,220 px. The tests open a WOOK file, seek both directions including a clip overlap, wrap, tap and drag, and reject a malformed file and unsupported scene. At the sampled positions the WebAssembly output agreed with the native executable within two RGB levels. The Studio handoff was compared against the downloaded file. The additional standalone preview was verified with Chrome offline. The Studio release suite, Chumbii guard and ESP32-S3 compile probe passed locally.

Lava-only Studio downloads in Lava Lamp at 390 px and 1,220 px matched the native display within one RGB level during the tested strokes. Controlled solo Lava takes also exercised cooling in Free Play and stayed within two RGB levels. Together with Glitter and Soap Bubbles, the controlled takes reproduced heat-triggered bubble pops. The largest observed edge difference was 31 RGB levels, with a maximum per-frame mean of 0.148. The browser firmware simulator reproduced Lava tap, hold, drag and release on the same source pixels. The ESP32-S3 probe used 366,333 bytes of app space and 239,876 bytes of static RAM. The probe measured compilation only.
