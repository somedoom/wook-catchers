# Three live scenes

Open [Night Shift](../../dist/encore.html?scene=nightshift), [Paper Sun](../../dist/encore.html?scene=papersun) or [Quicksilver](../../dist/encore.html?scene=quicksilver) on a [local Studio server](../../README.md). Select **Show me**, then use the glass to take control. A new example sends real inputs to the current state. **Restart** opens the original state. Arrows and WASD steer. Space holds the centre.

The browser modules contain the scene code and its materials. They contain no saved flight, camera sequence or recording. They have no access to hardware or storage. The existing board downloads and their firmware checks are separate.

## Night Shift

The city grows from street coordinates. Pass a junction, choose either side or fly straight, and the next block comes from the new address. A left or right loop leads back to the same geometry. Each of the four skies is tied to a compass direction. Buildings, signs, traffic and steam stay in the environment. The rail itself lights up for a turn, leaving the round display clear.

- Hold a finger on either side to steer and charge. Release for a boost. Move up to climb or down to dive.
- Return to the centre before the corner to go straight. As the ship enters the bend, the turn locks. A new stroke on that arc sets the next choice. You can revise the choice before lifting. A touch takes control from the pilot immediately. A steady lean cannot override the touch until you level the pendant, lean the other way or finish the turn.
- Steer sideways to line up with a brass gate and catch a boost. Two in succession open the brass feathers. A third extends the tips. A miss folds them away. Hold low during a bank to see the ship ease in from the rim. That correction only moves the drawing.
- Each arch belongs to a street. The Meridian clock, Ironworks furnace and Firebird crest face both directions. The nearest arch responds to a catch. Some streets are open so the zeppelins, steam and directional skies are easy to see.
- **Show me** follows the next gate from the current position. The [lesson](nightshift/Guide.h) reads the street and sends the same presses and lifts as a player. A fresh example crosses five gates in 15 seconds. Its white touch guide disappears when you take over and stays off the full showcase stage. The idle pilot works separately. It lines up gates after a quiet spell and can choose a route when left alone.

### Four turns home

Turn the same way at four consecutive junctions. The ship comes back to the same block facing the same way. Watch for a clockwork dragon entering from the other side of the screen. Hold to charge its pearl, then lift while the pearl is glowing. Steer while it flies. The pearl arcs into the moving cockpit and fires the engines again. There is one pearl per visit. Going straight or switching sides breaks a circuit. A completed circuit can be repeated.

Select **Fly with the dragon** for an 18-second example. The next press changes the direction. Direct links start [right](../../dist/encore.html?scene=nightshift&circuit=right) or [left](../../dist/encore.html?scene=nightshift&circuit=left) on a new street. Automatic examples respect reduced motion. Only the single-scene player shows a touch ring. The skyline, lit rails and the weather carry the directions in flight.

[The dragon](nightshift/Dragon.h) joins enamel plates along a travelling wave. The head, elbows and tail turn about their pins. The plates follow the bank, climb and charge. The 240-pixel path blends four texels per sample over the existing street to steady fine highlights. [The cutouts](nightshift/wyrm.py) and [the city textures](nightshift/atlas.py) are generated from source. Each tram and airship texel uses four bits. The racer and wheel each use eight. The generator reconstructs the original 16-bit texels from the palettes and compares every colour, including the transparent entry.

The renderer uses 96 m blocks, 15 m corner arcs and bounded coordinates around the ship. The same projection and road markings are shared across the 24-row LCD strips. The direct painter remains available when the marking cache fills. Projected faces and rail highlights share the same depths on both row workers. A near wall crossing the camera plane is clipped before projection.

## Paper Sun

Drag across the lake to lead the crane. The wings fold as the bird turns. Blossoms respond to your passage. Tap the sun or moon to travel between warm daylight and blue night. Tilt offsets the separate sheets. A beat lifts the wings.

The generator makes run tables for the individual cutouts at two sampling densities. Lighting, paper grain, shadows, reflections, flowers, cloud motion and the moving crane are composed at draw time. Workers skip pieces outside their row strip. The LCD fills long paper runs in aligned pairs and draws the ends individually.

## Quicksilver

Grab a surface, stretch it and let go. A fast release tears off drops. Holding still forms a crown. A wide circle pulls the large drops into a ring while smaller beads counter-rotate. Trace it the other way to reverse the spin. A tap sends out a wave.

The simulation combines springs and collisions with a smooth implicit surface. Each strip derives surface normals and samples a virtual studio light from the direction of reflection. A table of 241 copper tones and the exact circular boundary spare the small renderer some work. At 240 pixels the surface uses nearest lighting samples. Higher grids use bilinear sampling. On Xtensa, each worker processes the LCD in groups of at most 128 columns. The split reduces stack pressure. The scene test also runs the split on the host and compares it against the unsplit rows.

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

For a repeatable capture of the guided flight, pipe the compiled module's RGBA output to FFmpeg. The CSV contains all 900 gesture samples. The camera runs at a prescribed 60 Hz and the encoder receives every second frame. `fly.cpp` retains the original 22-second benchmark for comparisons.

```sh
node firmware/encore/nightshift/tools/guide.mjs 3 2>flight.csv | \
  ffmpeg -f rawvideo -pix_fmt rgba -s 720x720 -r 30 -i - -an -c:v libx264 -pix_fmt yuv420p flight.mp4
```

The 240-pixel view is a preview of the LCD artwork. Physical touch sampling, processor time, display transfer, colour and hardware frame rate require a separate device test.
