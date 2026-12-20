# Procedural loop playback

The .bin files exported from Studio and included in preset ZIPs contain WOOK brush commands, clip timing, and settings. Studio's current playback uses the captured browser frames. The existing pendant loop transfer uses the separate LOOP1 JPEG protocol. These are retained as compatibility paths while the procedural player is built.

The firmware simulator runs the portable C++ built for the ESP32-S3. Chrome runs the existing Studio renderer as the reference. The two sides compare using the same input at each stage. Compare the final 240 × 240 display through tap, hold, drag, mode transitions and loop wrap once the stages are connected. Test display colour, cadence and touch latency separately on a pendant.

## Portable components

- WookLoop.h validates and schedules WOOK v1–v10. It reads from an immutable caller-supplied source and allocates no heap memory. The prototype limits files to 256 KiB and up to 60 seconds of recorded ticks.
- Brush.h generates seeded deposits from WOOK brush commands using Studio’s spacing, pressure, sizing and rim motion. The recorded coordinates retain their existing quantization.
- MirrorTiles.h remaps the material layer for all six Mirror Tiles grid sizes. The sampler uses the Studio pixel centers, round display boundary, colour and coverage interpolation. It reads source pixels through the renderer without allocating a second full frame.

The host tests run the reader against an actual Studio export and encoder fixtures for all ten file versions. The graphics test feeds the native sampler the same paint layer as Studio and compares colour and coverage at each pixel. The brush test compares emitted deposits against Studio’s real paint functions. The ESP32-S3 compile probe includes the same portable headers and exercises their interfaces.

```sh
python3.12 -B tests/procedural/check.py
python3.12 -B tests/procedural/check_esp.py
```

The first command needs Clang, Chrome and Python Playwright. The second needs Arduino CLI 1.3.1 and ESP32 core 2.0.17. The compile probe creates a temporary sketch and only compiles it.

## Remaining fidelity work

Connect the recorded strokes and modes to the portable versions of Studio's material simulation, renderer, mixer transitions and touchback. Mirror Tiles currently receives the same pigment input from the comparison fixture. The native player still needs to generate that paint from the commands.

WOOK v1–v10 store quantized commands at 12 Hz and start from an empty paint layer. Studio can begin recording over existing paint and advances the live scene between samples. Full fidelity requires procedural capture data for the starting simulation state and the timing of input between samples, alongside compatibility with old files. Keep those details as state and commands so exports stay procedural. Verify a new capture by comparing Studio and firmware simulation through the complete loop before putting it in a preset kit.

Verified against GitHub main `32354fad058394d35eb130e4c98bb0fec8c0d728` and Sites v42 source `9ac56a73cb1e767eacca25cc8592bc56c5b0a090`. Their Studio distributions matched byte for byte. The Chrome release suite and the compile probe passed. The prototype has no hardware or release integration yet.
