#pragma once

#include <cmath>
#include <cstdint>

namespace wook {

constexpr int displaySide = 240;

struct Rgba {
  uint8_t r, g, b, a;
};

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

  // The caller can supply pixels from a buffer, tile cache or its renderer.
  template <class PixelReader>
  Rgba sample(PixelReader read, int x, int y) const {
    const int dx = 2 * x + 1 - displaySide, dy = 2 * y + 1 - displaySide;
    if (dx * dx + dy * dy >= displaySide * displaySide) return {};
    const double sx = axis_[x], sy = axis_[y];
    const int ix = std::floor(sx), iy = std::floor(sy);
    if (ix < 0 || iy < 0 || ix >= displaySide - 1 || iy >= displaySide - 1) return {};
    const Rgba pixels[] = {read(ix, iy), read(ix + 1, iy), read(ix, iy + 1), read(ix + 1, iy + 1)};
    const double fx = sx - ix, fy = sy - iy;
    const double w[] = {
      (1 - fx) * (1 - fy) * pixels[0].a, fx * (1 - fy) * pixels[1].a,
      (1 - fx) * fy * pixels[2].a, fx * fy * pixels[3].a
    };
    const double alpha = w[0] + w[1] + w[2] + w[3];
    const uint8_t coverage = clampByte(alpha);
    if (!coverage) return {};
    return {channel(pixels, w, alpha, &Rgba::r), channel(pixels, w, alpha, &Rgba::g),
            channel(pixels, w, alpha, &Rgba::b), coverage};
  }

 private:
  double axis_[displaySide];
  // Match the rounding of Studio's Uint8ClampedArray.
  static uint8_t clampByte(double value) {
    if (value >= 255) return 255;
    if (value <= 0) return 0;
    const auto whole = static_cast<uint8_t>(value);
    const double fraction = value - whole;
    return whole + (fraction > .5 || (fraction == .5 && (whole & 1)));
  }
  static uint8_t channel(const Rgba* p, const double (&w)[4], double alpha,
                         uint8_t Rgba::*member) {
    const double sum = (p[0].*member) * w[0] + (p[1].*member) * w[1] +
                       (p[2].*member) * w[2] + (p[3].*member) * w[3];
    return clampByte(sum / alpha);
  }
};

}  // namespace wook
