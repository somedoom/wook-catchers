#pragma once

#include "Pixels.h"
#include "Soap.h"

namespace wook {

inline double unit(double value) { return std::min(1.0, std::max(0.0, value)); }

inline Rgba studioSoftbox(int x, int y) {
  static constexpr double stops[] = {0, .27, .34, .55, .81, 1};
  static constexpr uint8_t colours[][3] = {
    {48, 38, 68}, {165, 202, 214}, {70, 57, 78}, {33, 29, 48}, {193, 144, 113}, {71, 68, 94}
  };
  const double t = unit((195 * (x + .5) + 240 * (y + .5)) / (195 * 195 + 240 * 240));
  int i = 1;
  while (t > stops[i]) ++i;
  const double w = (t - stops[i - 1]) / (stops[i] - stops[i - 1]);
  const auto mix = [&](int k) {
    return clampByte(colours[i - 1][k] + w * (colours[i][k] - colours[i - 1][k]));
  };
  return {mix(0), mix(1), mix(2), 255};
}

// Soap-only equivalent of drawFilm in liquid-optics.js. It shades a row in
// place so the ESP can supply one display scanline at a time. The caller
// provides the lighting lookup so the browser's rasterization of the
// gradient can also be tested independently.
class SoapOptics {
 public:
  template <class Tint>
  SoapOptics(const Soap& soap, const Tint& tint) : count_(soap.filmCount()) {
    for (size_t i = 0; i < count_; ++i) {
      const auto& b = soap.films()[i];
      const double stretch = b.squash + .012 * std::sin(b.phase + b.age * 2.7);
      const double rx = b.r * (1 - stretch), ry = b.r / (1 - stretch);
      const double reach = std::max(rx, ry) + 1;
      films_[i] = {&b, rx, ry, std::cos(b.axis), std::sin(b.axis),
                   b.phase + b.age * (.42 + b.rate * .24), tint(b.tint),
                   first(b.x, reach), last(b.x, reach), first(b.y, reach), last(b.y, reach)};
    }
  }

  template <class Light>
  void row(int y, Rgba* output, Light light) const {
    row(y,output,light,[](int,int){return Rgba{};});
  }

  template <class Light, class Under>
  void row(int y, Rgba* output, Light light, const Under& under, uint8_t* identities=nullptr) const {
    for (int x=0; x<displaySide; ++x) output[x]=under(x,y);
    for (size_t i = 0; i < count_; ++i) {
      const auto& f = films_[i];
      if (y < f.top || y > f.bottom) continue;
      for (int x = f.left; x <= f.right; ++x) shade(f,x,y,output[x],light,under,identities ? &identities[x] : nullptr);
    }
  }

 private:
  struct Surface {
    const SoapFilm* b;
    double rx, ry, c, s, phase;
    uint32_t tint;
    int left, right, top, bottom;
  };
  std::array<Surface, 56> films_;
  size_t count_;

  static int first(double position, double reach) {
    return std::max(0, int(std::floor(position - reach)));
  }
  static int last(double position, double reach) {
    return std::min(displaySide - 1, int(std::floor(position + reach)));
  }
  static int samplePosition(double position) {
    return std::min(displaySide - 1, std::max(0, int(position)));
  }

  template <class Light, class Under>
  static void shade(const Surface& f, int x, int y, Rgba& output, Light light, const Under& under, uint8_t* id) {
    const auto& b = *f.b;
    const double ox = x + .5 - b.x, oy = y + .5 - b.y;
    const double u = (ox * f.c + oy * f.s) / f.rx, v = (oy * f.c - ox * f.s) / f.ry;
    const double rad = std::sqrt(u * u + v * v);
    const double edge = unit((1 - rad) * b.r + .5);
    if (!edge) return;

    const double nx = u * f.c - v * f.s, ny = u * f.s + v * f.c;
    const double nz = std::sqrt(std::max(0.0, 1 - rad * rad));
    const double fresnel = std::pow(1 - nz, 1.5);
    const double thickness = std::max(45.0, std::min(650.0, 365 + 128 * ny +
        59 * std::sin(3 * nx - 2 * ny + f.phase * .6) + 25 * std::cos(6 * ny + f.phase) -
        std::min(99.0, b.age * 4.7)));
    const double cosFilm = std::sqrt(1 - (1 - nz * nz) / (1.33 * 1.33));
    const double path = 2 * 1.33 * thickness * cosFilm;
    const double shimmer = std::sin(f.phase + ny * 2);
    const double film = .2 + .64 * fresnel + .19 * (1 - nz) + .12 * shimmer * shimmer;
    const double streak = (ny + .62 + .40 * nx * nx - .18 * nx) / .071;
    const double window = (nx + .27) / .43, windowsq = window * window;
    const double gloss = std::exp(-streak * streak - windowsq * windowsq);
    const double dotx = (nx + .53) / .13, doty = (ny + .48) / .12;
    const double dot = std::exp(-(dotx * dotx + doty * doty));
    const int refX=samplePosition(x-nx*b.r*.34),refY=samplePosition(y-ny*b.r*.34);
    const auto ref=light(refX,refY), underneath=under(refX,refY);
    const double back=underneath.a/255.0;
    const double rim = unit((rad - .88) * 9);
    const double alpha = unit(edge * (.24 + film * .64 + rim * .23 + gloss * .70 + dot * .8 + back * .62));
    const double dest = output.a / 255.0, total = alpha + dest * (1 - alpha);
    const uint8_t reflection[] = {ref.r, ref.g, ref.b};
    const uint8_t refracted[] = {underneath.r,underneath.g,underneath.b};
    uint8_t* const channels[] = {&output.r, &output.g, &output.b};
    static constexpr int wavelength[] = {630, 532, 465};
    for (int k = 0; k < 3; ++k) {
      const double spectrum = .5 - .5 * std::cos(tau * path / wavelength[k]);
      const double brightness = 18 + (47 + 112 * spectrum) * film + (37 + 78 * spectrum) * rim +
                                reflection[k] * (.07 + .17 * fresnel) + gloss * 186 + dot * 174;
      const double coating = f.tint ? brightness * .32 + ((f.tint >> (16 - k * 8)) & 255) *
                                      (.30 + .62 * film) + gloss * 105 + dot * 90 : brightness;
      const double colour=coating+refracted[k]*back*.72;
      *channels[k] = clampByte((colour * alpha + *channels[k] * dest * (1 - alpha)) / total);
    }
    output.a = clampByte(total * 255);
    if (id&&alpha>dest*(1-alpha)) *id=2;
  }
};

}  // namespace wook
