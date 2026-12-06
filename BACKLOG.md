# Wook Studio request backlog

## Studio design rule

Every mode starts black. Deposited material supplies the visible shape, colour and texture. Apply the mode to the material and leave unoccupied pixels black.

## December 6, 2026

| Request | Status | Acceptance check |
| --- | --- | --- |
| Particle Iris material playback | Browser tested | Bubble rims and glitter flakes stay together on tap, follow a hold and return to the moving iris on release. |
| Feline Gaze | Browser tested | Material colours drive the iris. Preserve the slit, fine radial texture, reflected light and dilation. |
| Prism Bloom | Browser tested | Layered refracting petals respond to touch and settle on release. |
| Spiral Shell | Browser tested | A growing spiral with visible chambers responds to horizontal and vertical movement. |
| Aurora | Browser tested | Flowing curtains of light follow a touch and relax after release. |
| Crystal Cave | Browser tested | Faceted crystals respond to moving light and fold count. |
| Pixel Melt | Browser tested | Show the deposited material first, then melt its own pixels down to the rim. |
| Black canvas and material-driven modes | Browser tested | Empty displays stay black. Scene detail follows the material footprint. |

## Verification notes

- Checked all 21 empty canvases. Each stayed black. Verified initial deposits with all 18 materials in Pixel Melt, captured and replayed slime, glitter and bubbles, and switched existing Free play material into Pixel Melt.

- Recorded Soap bubbles and Glitter separately in Particle Iris. Checked tap, hold and release during playback. Shapes come from the nearest recorded preview frame, so fast-moving edges can soften during blends.
- Compared Ink drop and Slime bucket on Feline Gaze. The recorded iris took on violet and green respectively.
- Checked the four scenes at fixed time with horizontal and vertical input, then restored the neutral position. Checked Crystal Cave at 6 and 10 folds.

## Earlier simulator work

Implemented in the browser — loop capture and export, playback blends, Ripple tap and hold responses, Kaleidoscope, Color Flow, Ambient, individual eye touch modes, material placement inside moving irises and the Touchback guide. Physical pendant playback needs verification against firmware and hardware.
