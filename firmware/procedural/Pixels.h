#pragma once

#include <cstdint>

namespace wook {

constexpr int displaySide = 240;

inline bool inDisplay(int x, int y) {
  const int dx = 2 * x + 1 - displaySide, dy = 2 * y + 1 - displaySide;
  return dx * dx + dy * dy < displaySide * displaySide;
}

struct Rgba {
  uint8_t r, g, b, a;
};

// Match the rounding of Studio's Uint8ClampedArray.
inline uint8_t clampByte(double value) {
  if (value >= 255) return 255;
  if (value <= 0) return 0;
  const auto whole = static_cast<uint8_t>(value);
  const double fraction = value - whole;
  return whole + (fraction > .5 || (fraction == .5 && (whole & 1)));
}

}  // namespace wook
