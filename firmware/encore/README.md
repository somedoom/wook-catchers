# Three live scenes

Open [Night Shift](../../dist/encore.html?scene=nightshift), [Paper Sun](../../dist/encore.html?scene=papersun) or [Quicksilver](../../dist/encore.html?scene=quicksilver) on a [local Studio server](../../README.md). Select **Show me**, then use the glass to take control. A new example sends real inputs to the current state. **Restart** opens the original state. Arrows and WASD steer. Space holds the centre.

The browser modules contain the scene code and its materials. They contain no saved flight, camera sequence or recording. They have no access to hardware or storage. The existing board downloads and their firmware checks are separate.

## Night Shift

The city grows from street coordinates. Pass a junction, choose either side or fly straight, and the next block comes from the new address. A left or right loop leads back to the same geometry. Each of the four skies is tied to a compass direction. Buildings, signs, traffic and steam stay in the environment. The rail itself lights up for a turn, leaving the round display clear.

- Hold a finger on either side to steer and charge. Release for a boost. Move up to climb or down to dive.
- Return to the centre before the corner to go straight. As the ship enters the bend, the turn locks. A new stroke on that arc sets the next choice. You can revise the choice before lifting. A touch takes control from the pilot immediately. A steady lean cannot override the touch until you level the pendant, lean the other way or finish the turn.
- Catch a spinning brass gate to accelerate. The pilot begins lining up gates after a quiet spell and can choose a route when left alone.

The renderer uses 96 m blocks, 15 m corner arcs and bounded coordinates around the ship. The same projection and road markings are shared across the 24-row LCD strips. The direct painter remains available when the marking cache fills.

## Paper Sun

Drag across the lake to lead the crane. The wings fold as the bird turns. Blossoms respond to your passage. Tap the sun or moon to travel between warm daylight and blue night. Tilt offsets the separate sheets. A beat lifts the wings.

The generator makes run tables for the individual cutouts at two sampling densities. Lighting, paper grain, shadows, reflections, flowers, cloud motion and the moving crane are composed at draw time.

## Quicksilver

Grab a surface, stretch it and let go. A fast release tears off drops. Holding still forms a crown. A wide circle pulls the large drops into a ring while smaller beads counter-rotate. Trace it the other way to reverse the spin. A tap sends out a wave.

The simulation combines springs and collisions with a smooth implicit surface. Each strip derives surface normals and samples a virtual studio light from the direction of reflection. A table of 241 copper tones and the exact circular boundary spare the small renderer some work. At 240 pixels the surface uses nearest lighting samples. Higher grids use bilinear sampling.

## Build and verify

Run from the repository root with Python 3.12, Clang, Node, NumPy, Pillow and `ziglang==0.13.0`. Use the build command without `--check` to regenerate the three modules. The artwork checks use temporary outputs. Add `--soak` to `proof.py` to try every six-turn sequence at three input rates and fly a simulated day on autopilot.

```sh
python3 -B firmware/encore/build_browser.py --check
python3 -B tests/encore.py
python3 -B firmware/encore/nightshift/tools/proof.py
python3 -B firmware/encore/papersun/tools/verify.py
python3 -B firmware/encore/nightshift/atlas.py --check
python3 -B firmware/encore/quicksilver/foundry.py --check
scratch=$(mktemp -d)
clang++ -std=c++17 -O2 -ffp-contract=off firmware/encore/papersun/tools/Woodblock.cpp -o "$scratch/sun"
"$scratch/sun" > "$scratch/Sheets.h"
cmp firmware/encore/papersun/Sheets.h "$scratch/Sheets.h"
python3 -B firmware/encore/offline.py "$scratch/Flight deck.html"
```

The [gesture test](../../tests/encore.py) runs all three 15-second examples. It samples seven frames per resolution, reverses strip order, checks the guard bands, and compares the host's RGB565 and RGBA results with the actual WebAssembly. Quicksilver adds two spin directions, release and re-grip, false circles, a zero-duration contact and 38,000 long steps. A separate pass uses the small-core reciprocal square root.

The [route check](nightshift/tools/verify.cpp) traverses 2,048 junctions and checks all twelve heading choices, two held-turn laps, integer address wrap and queued steering at 10–120 Hz. The [paper check](papersun/tools/verify.py) exercises both ink palettes, tilt, beat, press, release and time wrap. The [chrome driver](quicksilver/pour.cpp) accepts `--lcd` for host timings or emits a 720-pixel RGBA sequence to standard output.

The 240-pixel view is a preview of the LCD artwork. Physical touch sampling, processor time, display transfer, colour and hardware frame rate require a separate device test.
