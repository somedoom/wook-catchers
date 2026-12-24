#pragma once

#include <cmath>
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

// Bilinear colour weighted by the coverage of each source pixel.
template<class Read>
Rgba samplePigment(const Read& read,double sx,double sy,double brightness=1) {
  const int ix=std::floor(sx),iy=std::floor(sy);
  if (ix<0||iy<0||ix>=displaySide-1||iy>=displaySide-1) return {};
  const Rgba pixels[]={read(ix,iy),read(ix+1,iy),read(ix,iy+1),read(ix+1,iy+1)};
  const double fx=sx-ix,fy=sy-iy;
  const double w[]={
    (1-fx)*(1-fy)*pixels[0].a,fx*(1-fy)*pixels[1].a,
    (1-fx)*fy*pixels[2].a,fx*fy*pixels[3].a
  };
  const double alpha=w[0]+w[1]+w[2]+w[3];
  const uint8_t coverage=clampByte(alpha);
  if (!coverage) return {};
  const auto channel=[&](uint8_t Rgba::*member) {
    const double sum=(pixels[0].*member)*w[0]+(pixels[1].*member)*w[1]+
                     (pixels[2].*member)*w[2]+(pixels[3].*member)*w[3];
    return clampByte(sum/alpha*brightness);
  };
  return {channel(&Rgba::r),channel(&Rgba::g),channel(&Rgba::b),coverage};
}

inline Rgba onBlack(Rgba pixel) {
  return {clampByte(pixel.r * pixel.a / 255.0), clampByte(pixel.g * pixel.a / 255.0),
          clampByte(pixel.b * pixel.a / 255.0), 255};
}

inline Rgba overPremultiplied(Rgba base,Rgba overlay) {
  if (!overlay.a) return base;
  const auto covered=onBlack(base);
  const double rest=1-overlay.a/255.0;
  const auto alpha=clampByte(overlay.a+base.a*rest);
  const auto channel=[&](uint8_t a,uint8_t b) {
    return clampByte(clampByte(a+b*rest)*255.0/alpha);
  };
  return {channel(overlay.r,covered.r),channel(overlay.g,covered.g),channel(overlay.b,covered.b),alpha};
}

inline Rgba throughCanvas(Rgba pixel) {
  if (!pixel.a || pixel.a == 255) return pixel;
  const auto opaque = onBlack(pixel);
  return {clampByte(opaque.r * 255.0 / pixel.a), clampByte(opaque.g * 255.0 / pixel.a),
          clampByte(opaque.b * 255.0 / pixel.a), pixel.a};
}

}  // namespace wook
