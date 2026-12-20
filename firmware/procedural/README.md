# Procedural loop playback

The .bin files exported from Studio and included in preset ZIPs contain WOOK brush commands, clip timing, and settings. Studio's current playback uses the captured browser frames. The existing pendant loop transfer uses the separate LOOP1 JPEG protocol. These are retained as compatibility paths while the procedural player is built.

The host simulator and the ESP32-S3 compile probe use the same portable C++. Chrome runs the existing Studio renderer as the reference. The two sides compare using the same input at each stage. Compare the final 240 × 240 display through tap, hold, drag, mode transitions and loop wrap once the stages are connected. Test display colour, cadence and touch latency separately on a pendant.

## Portable components

- WookLoop.h validates and schedules WOOK v1–v10. It reads from an immutable caller-supplied source and allocates no heap memory. The prototype limits files to 256 KiB and up to 60 seconds of recorded ticks.
- Brush.h generates seeded deposits from WOOK brush commands using Studio’s spacing, pressure, sizing and rim motion. The recorded coordinates retain their existing quantization.
- SoapReplay.h runs seeded Soap Bubbles in Free play, Mirror Tiles and Kaleidoscope. The solver advances five 60 Hz steps for every recorded tick. Paint, motion, pops and their spray come from the commands.
- Palette.h keeps an immutable palette track for each deposit, applies the recorded phase and advances it through the shorter OKLCH hue arc. It reuses palette slots after their films and spray expire. The sampler follows Studio's 256 samples per stop. [CSS hue interpolation](https://www.w3.org/TR/css-color-4/#hue-interpolation)
- SoapDisplay.h shades the film and spray and composes the round display in scanlines.
- SoapTake.h holds the two procedural simulation states at a clip seam. Mixer.h implements Studio's overlap schedule and the Crossfade, Vortex Wipe and Echo Trails kernels.
- SoapTouchSession.h follows the recorded mode on playback and carries the original contact across a cut, including during a deferred release. SoapTouch.h implements the uniform Soap Bubbles spring response and all three automatic pattern gestures in the current prototype.
- Kaleidoscope.h reproduces Studio's wedge projection and alpha-driven pattern across the six fold settings.
- MirrorTiles.h remaps the material layer for all six Mirror Tiles grid sizes. The sampler uses the Studio pixel centers, round display boundary, colour and coverage interpolation. It reads source pixels through the renderer without allocating a second full frame.

The host tests run the reader against an actual Studio export and encoder fixtures for all ten file versions. The brush test compares emitted deposits against Studio’s paint functions. A separate native replay generates Soap Bubbles from the encoded commands over 96 ticks, with a full comparison of film and burst state. It checks overlapping clips, a reset, loop wrap and a backward seek. The compositor checks all three mixer styles against Studio, including glow-phase overlap timing. The palette suite compares 1,568 Chrome swatch samples plus a WOOK replay with changing animated palettes. The touch suite compares tap, hold, drag, delayed release, cancellation and gesture handoff on a changing source frame. For shared input pixels the Kaleidoscope wedge pass matched exactly. The measured swatches and standalone touch responses agreed within one RGB level. The mode handoffs agreed within two RGB levels. The ESP32-S3 compile probe builds the portable code and exercises the replay seam API.

```sh
python3.12 -B tests/procedural/check.py
python3.12 -B tests/procedural/check_esp.py
```

The first command needs Clang, Chrome and Python Playwright. The second needs Arduino CLI 1.3.1 and ESP32 core 2.0.17. The compile probe creates a temporary sketch and only compiles it. The Studio GitHub workflow runs the host comparison suite.

## Remaining fidelity work

Continue with other material solvers and modes, the mixed-material touch response, and the live mode-change fade baked into Studio captures. The current Kaleidoscope host path uses a source pigment frame for random reads. The ESP32 probe uses scanline scratch and exercises the sampler interface. A bounded pigment cache and physical frame pacing still need verification. The display path uses portable spray coverage. On the compared film-only frames the largest display error was 1 RGB level out of 255. On the compared spray frames the maximum mean error across painted pixels was 0.73 per RGB channel and the largest edge error was 32. Finish antialiasing parity before claiming a pixel-exact full loop.

WOOK v1–v10 store quantized commands at 12 Hz and start from an empty paint layer. Studio can begin recording over existing paint and advances the live scene between samples. Full fidelity requires procedural capture data for the starting simulation state and the timing of input between samples, alongside compatibility with old files. Keep those details as state and commands so exports stay procedural. Verify a new capture by comparing Studio and firmware simulation through the complete loop before putting it in a preset kit.

Verified against GitHub main `32354fad058394d35eb130e4c98bb0fec8c0d728` and Sites v42 source `9ac56a73cb1e767eacca25cc8592bc56c5b0a090`. Their Studio distributions matched byte for byte. The Chrome release suite and the ESP32-S3 compile probe passed. The compile probe used 312,961 bytes of app space and 113,428 bytes of static RAM including the Arduino runtime, palette tracks, two touch fields and scanline scratch. This measures an isolated build. Pendant frame pacing, touch latency, and memory alongside the installed firmware remain to be verified.
