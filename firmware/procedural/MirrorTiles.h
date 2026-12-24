#pragma once

#include <cmath>
#include "Pixels.h"

namespace wook {

// Mirror Tiles uses the same half-pixel centers and sampling order as
// material-effects.js. The source coordinates only depend on the grid count.
class MirrorTiles {
 public:
  explicit MirrorTiles(uint8_t grid) {
    if (grid < 1 || grid > 6) grid = 2;
    const double tileSide = double(displaySide) / grid;
    for (int i = 0; i < displaySide; ++i) {
      const double cell = (i + .5) / tileSide;
      const double mirror = 1 - std::abs(std::fmod(cell, 2.0) - 1);
      const double position = mirror * displaySide - .5;
      axis_[i] = position;
    }
  }

  int sourceRow(int y) const { return std::floor(axis_[y]); }

  // The caller can supply pixels from a buffer, tile cache or its renderer.
  template <class PixelReader>
  Rgba sample(PixelReader read, int x, int y) const {
    if (!inDisplay(x, y)) return {};
    return samplePigment(read,axis_[x],axis_[y]);
  }

 private:
  double axis_[displaySide];
};

}  // namespace wook
