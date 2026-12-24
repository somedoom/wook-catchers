#pragma once

#include "Pixels.h"
#include <algorithm>
#include <array>
#include <cmath>

namespace wook {

class Kaleidoscope {
 public:
  Kaleidoscope(uint8_t folds, double time) : time_(time) {
    folds_ = (folds == 4 || folds == 6 || folds == 8 || folds == 10 ||
              folds == 12 || folds == 16) ? folds : 10;
    period_ = 2 * pi / folds_;
    detail_ = std::max(0.0, std::min(1.0, (folds_ - 4) / 8.0));
    for (uint8_t i = 0; i < folds_; ++i)
      direction_[i] = {std::cos(i * period_), std::sin(i * period_)};
  }

  template <class PixelReader>
  void profile(const PixelReader& read) {
    unsigned area = 0, boundary = 0;
    for (int y = 2; y < displaySide; y += 2) {
      for (int x = 2; x < displaySide; x += 2) {
        if (read(x, y).a < 60) continue;
        ++area;
        if (read(x-2, y).a < 60 || read(x, y-2).a < 60) ++boundary;
      }
    }
    lace_ = std::min(1.0, double(boundary) / std::max(1u, area) * 1.5);
  }

  // Studio's four quadrants share one projection and source-picking map.
  template <class PixelReader>
  Rgba sample(const PixelReader& read, int x, int y, uint16_t* pick = nullptr, bool properties = false) const {
    if (pick) *pick = 0;
    if (!inDisplay(x, y)) return {};
    constexpr int middle = displaySide / 2;
    if (x < middle) x = displaySide - 1 - x;
    if (y < middle) y = displaySide - 1 - y;
    const double ox = x+.5-middle, oy = y+.5-middle;
    const double r = std::hypot(ox,oy), a = std::atan2(oy,ox);
    const double wedge = std::abs(a - period_ * std::floor(a/period_ + .5));
    const double lobe = std::cos(folds_ * wedge);
    const double turn = .27*time_ + (.09+.14*detail_)*std::sin(r*.033-time_*.68);
    const double bend = (.041+.062*detail_)*lobe +
                        (.026+.06*detail_)*std::sin(r*.06-time_*1.3+lace_*lobe);
    const double radius = r * (1 + std::min(1.0, (middle-r)/26) * bend);
    double rgb[3] = {}, left = 1, best = 0;
    for (int side = 1; side >= -1 && left > .01; side -= 2) {
      const double ray = turn + side * wedge;
      const double u = radius * std::cos(ray), v = radius * std::sin(ray);
      for (uint8_t k = 0; k < folds_ && left > .01; ++k) {
        const auto d = direction_[k];
        const double sx = middle-.5+u*d.x-v*d.y, sy = middle-.5+u*d.y+v*d.x;
        const int ix = std::floor(sx), iy = std::floor(sy);
        if (ix < 0 || iy < 0 || ix >= displaySide - 1 || iy >= displaySide - 1) continue;
        const Rgba p[] = {read(ix,iy), read(ix+1,iy), read(ix,iy+1), read(ix+1,iy+1)};
        if (!(p[0].a|p[1].a|p[2].a|p[3].a)) continue;
        const double fx = sx - ix, fy = sy - iy;
        const double weight[] = {(1-fx)*(1-fy)*p[0].a, fx*(1-fy)*p[1].a,
                                 (1-fx)*fy*p[2].a, fx*fy*p[3].a};
        const double alpha = weight[0] + weight[1] + weight[2] + weight[3];
        if (alpha < .5) continue;
        const double gain = left / 255;
        if (pick && alpha*gain > best) {
          best = alpha*gain;
          *pick = int(std::floor(sy+.5))*displaySide + int(std::floor(sx+.5));
        }
        for (int i = 0; i < 4; ++i) {
          const double part = gain * weight[i];
          rgb[0] += p[i].r * part;
          rgb[1] += p[i].g * part;
          rgb[2] += p[i].b * part;
        }
        left -= alpha * gain;
      }
    }
    const double opacity = 1 - left;
    if (!opacity) return {};
    const double gain = (properties?1:.98+.16*lobe) / opacity;
    return {clampByte(rgb[0]*gain),clampByte(rgb[1]*gain),clampByte(rgb[2]*gain),clampByte(opacity*255)};
  }

 private:
  struct Direction { double x, y; };
  static constexpr double pi = 3.14159265358979323846;
  std::array<Direction, 16> direction_;
  uint8_t folds_;
  double time_, period_, detail_, lace_ = 0;
};

}  // namespace wook
