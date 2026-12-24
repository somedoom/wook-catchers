#pragma once

#include "Pixels.h"
#include <algorithm>
#include <array>
#include <cmath>

namespace wook {

class Kaleidoscope {
 public:
  Kaleidoscope(uint8_t folds, double time, bool crystal=false, double focusX=120, double focusY=120)
      : crystal_(crystal) {
    folds_ = (folds == 4 || folds == 6 || folds == 8 || folds == 10 ||
              folds == 12 || folds == 16) ? folds : 10;
    period_ = 2 * pi / folds_;
    const double steer=(focusX-120)/120,lift=(focusY-120)/120;
    const double spin=crystal ? -period_*(.08*std::sin(time*.31)+steer*.27+lift*.13) : .27*time;
    slope_=std::tan(period_*.32);
    glint_=crystal ? .19*std::cos(time*.42+steer*2.5) : 0;
    for (uint8_t i = 0; i < folds_; ++i)
      direction_[i] = {std::cos(spin+i*period_), std::sin(spin+i*period_)};
  }

  // Kept for existing scanline clients. The silhouette no longer moves the glass.
  template <class PixelReader>
  void profile(const PixelReader&) {}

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
    const double u=r*std::cos(wedge), height=r*std::sin(wedge);
    double rgb[3] = {}, left = 1, best = 0;
    for (int side = 1; side >= -1 && left > .01; side -= 2) {
      const double v=side*height;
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
    double light=properties?1:.98+.16*lobe;
    if (crystal_ && !properties) {
      const double ridge=(u-14)*slope_-height;
      light=(ridge<0?.82-glint_:1.13+glint_)+.48*std::max(0.0,1-std::abs(ridge)*.56);
    }
    const double gain = light/opacity;
    // Match Studio's float rounding before deposition into clamped bytes.
    return {clampByte(float(rgb[0]*gain)),clampByte(float(rgb[1]*gain)),
            clampByte(float(rgb[2]*gain)),clampByte(float(opacity*255))};
  }

 private:
  struct Direction { double x, y; };
  static constexpr double pi = 3.14159265358979323846;
  std::array<Direction, 16> direction_;
  uint8_t folds_;
  bool crystal_;
  double period_, slope_, glint_;
};

}  // namespace wook
