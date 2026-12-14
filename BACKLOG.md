# Wook Studio request backlog

## Shared release checks

Follow [the release rules](AGENTS.md) for each change. The shelf has 10 materials and 15 modes including Free play. All original material and mode IDs retain their positions. Bubble pops use version 7. Moon jellies and glow tempo use version 8.

## December 13, 2026

The Studio, Motion and Eyes banks omit Oil paint, Ripple pool, Neon weave, Spiral shell, Aurora and Moire silk. Soap bubbles is the default. Slime bucket, Honey spoon, Ferrofluid and Liquid chrome have left the shelf. The legacy IDs stay reserved.

Koi and Anemones use the shared flow and contact simulation. Natural cycles through a shuffled set of 16 koi varieties. Rainbow and Custom colour individual fish with moving palette tracks and persistent blotch shapes. A take selecting either new tool uses loop version 10.

## Studio design rule

Every mode starts black. Deposited material supplies the visible shape, colour and texture. Apply the mode to the material and leave unoccupied pixels black.

## December 11, 2026

Ember is a separate browser pet. The Dragon button opens a WebGL sky with a touch-controlled pearl, coiling, spiral flight, slow strokes and a saved scale colour. Check sustained performance on physical phones and tight reversals with the feathered tail in view. The pendant has no dragon mode. Its playback and export formats are unchanged.

## December 10, 2026

The paint desk has a top loop mixer and Chumbii launcher, two material shelves, four effect banks and a colour palette beneath the pendant. On phones, the bottom toolbar jumps between the canvas, materials, effects, palette and audio.

## December 6, 2026

| Request | Status | Acceptance check |
| --- | --- | --- |
| Loop mixer Clear loop | Browser tested | Clear a stopped or playing take and reset the timeline while keeping the live paint, mode and effects available for further touches. |
| Collapsible Audio visualizers | Browser tested | Hide and show audio controls during playback while retaining the selected visualizer, track and A/B points. |
| Playback touch continuity | Browser tested | Preserve fast swipes between frames, track drags past the rim, mirror the material response in every tile and blend gestures across recorded modes. |
| Mirror tiles | Browser tested | Set a 1 × 1 through 6 × 6 grid before or during recording. Preserve the grid across mode changes and follow it during touchback. Export grid changes in version 9. |
| Material movement during loop playback | Browser tested | One adaptive touchback follows the recorded mode in all 21 modes. Each has its own tap, hold and drag response. Preserve differences in weight, lift and drift across mixed materials. |
| Particle Iris material playback | Browser tested | Bubble rims and glitter flakes stay together on tap, follow a hold and return to the moving iris on release. |
| Feline Gaze | Browser tested | Material colours drive the iris. Preserve the slit, fine radial texture, reflected light and dilation. |
| Prism Bloom | Browser tested | Layered refracting petals respond to touch and settle on release. |
| Spiral Shell | Browser tested | A growing spiral with visible chambers responds to horizontal and vertical movement. |
| Aurora | Browser tested | Flowing curtains of light follow a touch and relax after release. |
| Crystal Cave | Browser tested | Faceted crystals respond to moving light and fold count. |
| Pixel Melt | Browser tested | Show the deposited material first, then melt its own pixels down to the rim. |
| Black canvas and material-driven modes | Browser tested | Empty displays stay black. Live shapes sample deposited colour, texture and coverage. Scene illustrations are confined to the mode picker. |

The device has two buttons. Playback automatically uses the gestures for the dominant recorded frame, including across clip blends and loop wraps. A held finger carries through mode changes.

## Verification notes

- Checked all 21 empty canvases. Each stayed black. Verified initial deposits with all 18 materials in Pixel Melt, captured and replayed slime, glitter and bubbles, and switched existing Free play material into Pixel Melt.

- Recorded Soap bubbles and Glitter separately in Particle Iris. Checked tap, hold and release during playback. Shapes come from the nearest recorded preview frame, so fast-moving edges can soften during blends.
- Compared Ink drop and Slime bucket on Feline Gaze. The recorded iris took on violet and green respectively.
- Checked the four scenes at fixed time with horizontal and vertical input, then restored the neutral position. Checked Crystal Cave at 6 and 10 folds.

## Earlier simulator work

Implemented in the browser — loop capture and export, playback blends, Ripple tap and hold responses, Kaleidoscope, adaptive gestures for each recorded mode, material placement inside moving irises and the Touchback guide. Physical pendant playback needs verification against firmware and hardware.

## Chumbii

The Interaction modes shelf opens a round pendant preview. One moon jelly swims autonomously. Tap to call, hold to draw him closer, drag to stir the tentacles and flick to impart momentum. The tank uses its own clock and canvas, outside the recorded mode bank. Physical pendant behavior is unverified.

Chumbii pauses to inspect a tap, leans toward a slow stroke near his bell, and rolls once in the direction of a circle around him. During the roll, light follows the swirl around the bell’s radial canals. The 240 × 240 circular display shows a window into open water. His bell and frills can pass beyond the rim as he swims, then drift back into view. The browser samples at least 1.75 pixels per CSS pixel for fine strands, capped at 1536 pixels across. The four mouth fronds shorten in the wake and unwind at different rates. Water drag carries the last part of a twirl after the glow fades. Open the touch guide inside the tank for the gestures.

The WebGPU tank starts with Aurelia’s warm palette. Two transmitting walls reveal the inner folds behind the branching canals. A circling touch draws a brighter sweep across the bell and down the fronds as the body banks and rolls. Drag Palette to shift the crown, inner bell, shaded faces of the center ribbons and glow together against the blue water. Out-of-range colors soften automatically. Two quick taps on his bell send seven colored pulses across his bell and frills before his usual palette returns. He turns bell-first toward a touch, and the rim brightens on the swim pulse. Both ends of the slider restore the original colors. The browser remembers the setting.

Four translucent oral arms attach to the inner bell. Short, cupped frills gather above the longer folds and move with their seams. A shorter seam near each free end encourages a curl. Contraction feeds a traveling water jet. The upper folds cup inward first and the lower lips follow, then loosen during refill. The free frills clear the moving skirt through turns.

The four longest threads start nearest the mouth. Four more start farther along the seams. All 36 rim threads are shorter and paler. A strand brushing a moving ribbon briefly shares its velocity, with less friction as it slips free. The GPU approximates the four ribbons with strips along the seams and pleated edges. This is one-way contact and does not simulate knots. A bounded GPU dispatch keeps the last batch of frond updates inside the frond buffer range. Each filament is drawn through its final spring segment. The middle spans draw toward the moving center of the four fronds. Inward flow fades at different distances along each tentacle so the fishing ends can keep drifting during a reversal. The shoulders round before the rim. The inside of a turn contracts first, then the skirt opens over the slower refill. Eight finer threads attach in pairs along the four mouth fronds and trail beyond the folds. Each center frond gathers slack near the mouth and releases its loose edge later.

### Future music experiment

Let a playing Studio track influence the swim through its existing audio features. Ease one squeeze toward every second or fourth beat. Let mids steer a slow bank and isolated treble hits light the canals. Reserve a full turn for a phrase change with a long cooldown. Give touch priority and ease back to free swim on pause. Keep playback, recording and the pendant mode bank independent of the tank.
