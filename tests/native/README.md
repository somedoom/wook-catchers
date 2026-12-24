# Pendant renderer checks

Run `python3 -B tests/native/check.py` from the project root. It requires Node, Python and a C++17 compiler. Set `CXX` to supply the compiler or extra flags. For example, use `CXX="clang++ -fsanitize=undefined,bounds -fno-sanitize-recover=all"` on a Mac with its command-line tools installed.

The harness extracts Ocean.h and Protocol.h from the local 1.28 kit with all presets enabled. The standard release suite separately checks the renderer digest across all 28 enabled kits, the feature settings across all 56 kits and the image checksums.

- `spin.cjs` runs the browser’s actual steering, pointer, and roll functions in a Node context. It substitutes a common seed and clock, omits rendering, stubs the water field and uses the Canvas bell hit test. Repeated stationary sensor samples do not create additional pointer moves.
- `motion.cpp` runs the firmware renderer against seven input traces including a right-to-left reversal. Each has 420 output frames at 30 Hz with 60 Hz motion steps. Compare position, velocity, heading, axial roll, angular velocity, pitch impulse, spin lighting, depth, stroke phase and period. It also checks all anchors, oral centreline clearance and finite coordinates. The location being compared is the simulation origin before rendering. The two renderers use different perspective, light, mesh density, currents and strand dynamics.
- `cycle.cpp` checks the shape before and during contraction and refill. It also varies frame times across six seeds, including wraparound seed values.
- `repeated_turns.cpp` checks that three successive clockwise and three counterclockwise rotations leave no residual net turn. It checks that Call selects the centre of the display.
- Each kit includes its own tests and compiler script. The installer, boot and flash tests require separate hardware verification. Running this harness cannot open a serial port.

The browser artwork and its pinned digest remain unchanged. Treat the projection and the motion tests as separate evidence. A matching roll angle alone does not establish a matching silhouette.

The folds test compares all four arms against Studio’s createFrond for 600 steps, using the same fold and tipFold inputs for both. It checks stretch and bend within 0.00001. The input pressure pulses come from a test fixture. The full simulated water flow and the two projections still require a visual comparison.

The colours test evaluates the pinned browser colour module for 360 Aurelia rotations and checks all five renderer midtones at each angle. It also walks eight button presses from a custom palette and verifies that it returns after the rainbow effect.

- The reversal checks that the grouped ends stay behind the bell through the change in velocity. The contact test samples each moving strip in depth. It also tries to draw fine strokes over projected fabric and checks that rear pixels stay covered.

The contact test also holds the arm paths fixed and advances the ripple phase by 250 ms. Each free margin must move more than its attached seam.

The pose test compares sampled visible bell angles from four live WebGPU replays before the first randomized idle destination. The probe and firmware use shared simplex tables and a shared initial motion seed.

The wake test checks the average arm centerline in projected pixels during a 14-second quiet swim, figure-eight and repeated touches against sampled Studio GPU positions. The contact test also checks the measured browser quiet-swim reach and spread.

The contact test checks rear, ambiguous and foreground taps against the depth of both rendered ruffle faces and their edges.

The burst replay runs the same taps recorded through Studio WebGPU, then checks phase, power and RGB565 color. The pigment test also verifies that all saved part colors survive the burst.

The filament regression samples visible inner and outer strand knots from the Studio GPU during quiet swim, a figure-eight, repeated touch and a separate mixed-gesture replay. It compares the projected paths in display pixels. The contact test also checks that a passing strand receives an impulse when it brushes a nearby fold and receives zero impulse when the same overlap is separated in depth.

The glow test verifies that a depth-rejected strand emits no light and that an accepted strand produces a local, decaying RGB565 glow.

The light test checks the narrower thread filter, the wider ruffle filter and their shared buffer.

The collar replay compares each of the four pendant attachments and projected arm reach with live Studio WebGPU samples collected across eight gestures.

The recovery replay checks visible inner-strand positions and per-frame velocities from live WebGPU traces in both rolls, the reversing drag and two mixed touch sequences.

The recovery fixture includes the full single dive and two additional release arcs. The native motion check still bounds tip travel on the display and verifies that the rendered starts of the eight long strands sit on their ruffle surfaces.

The ribbon fixture checks each arm through turns, dives, reversal and release in ten WebGPU traces. The motion test checks the finished inner attachments and the world-space bell clearance. The contact program tests foreground and occluded strands, separate paths and ripple travel while the cloth roots stay sewn.

The touch-center fixture uses two independently captured browser gestures with identical input samples and idle seeds. The rim fixture compares 36 packed spring chains across swims, turns, holds and releases. The contact test exercises the shared raster and solver storage after rendering.

The shallow sweep and underturn recovery fixtures were captured separately from the gesture set used to fit the inner skirt depth. They verify visible inner-tip position and velocity after release. The native depth and stress audits are recorded separately from board compilation and physical panel checks.
