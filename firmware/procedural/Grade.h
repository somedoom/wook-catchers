#pragma once

#include "Pixels.h"
#include "WookLoop.h"

namespace wook {

class ColourGrade {
 public:
  explicit ColourGrade(Grade grade) {
    const double theta = grade.hue * (6.28318530717958647692 / 256);
    const double light = grade.brightness / 100.0;
    const double s = grade.saturation / 100.0;
    const double u = std::cos(theta) * s, v = std::sin(theta) * s;
    const double values[] = {
      .213+.787*u-.213*v, .715-.715*u-.715*v, .072-.072*u+.928*v,
      .213-.213*u+.143*v, .715+.285*u+.140*v, .072-.072*u-.283*v,
      .213-.213*u-.787*v, .715-.715*u+.715*v, .072+.928*u+.072*v
    };
    for (int i = 0; i < 9; ++i) weights_[i] = values[i] * light;
  }

  Rgba apply(Rgba pixel) const {
    return {channel(pixel, 0), channel(pixel, 3), channel(pixel, 6), pixel.a};
  }

 private:
  double weights_[9];
  uint8_t channel(Rgba pixel, int i) const {
    return clampByte(weights_[i] * pixel.r + weights_[i + 1] * pixel.g + weights_[i + 2] * pixel.b);
  }
};

}  // namespace wook
