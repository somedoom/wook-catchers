---
name: chumbii-clipping-audit
description: Check Chumbii’s center fronds and marginal filaments against both animated bell walls in Wook Studio. Use for clipping regressions, touch-turn changes or a 360-degree visual review.
---

Run the current checkout through the [orbit harness](scripts/orbit.py). It builds a temporary copy, replays a seeded reversing turn, evaluates the production vertex displacement on the GPU and checks the resulting triangles for intersection with both bell surfaces. The checkout needs its normal GPU build dependencies. The harness uses Chrome, Node, and Python packages playwright, pillow, numpy and python-fcl.

    python scripts/orbit.py /path/to/prism-play /path/to/fresh-output --node /path/to/node

The output contains numbered-angle photographs of the same frozen pose from above, below and around the animal at open, closing, squeeze and refill. Inspect the filmstrips and zoom into the rim. Look for a hovering root or a sheet pressed into a straight line even when the intersection count is zero. An occluded back strand can remain visible through a translucent bell.

The JSON records sampled poses and the first offending face pairs for each mesh pair. Trace a failure to its sewn root, ribbon, loose pleat or filament. Correct it and run the same seed again. If a shader changes shape and the extractor fails, adapt it to the new production position calculation. Preserve normal and hem offsets in the geometry check. Also exercise actual touch in Studio and check the Canvas fallback separately. State the camera spacing and number of poses checked when reporting coverage.
