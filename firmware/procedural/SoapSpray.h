#pragma once

#include "Pixels.h"
#include "Soap.h"

namespace wook {

// Stroke geometry follows liquid-optics.js. Coverage is computed in portable
// C++ using the same round caps, so the ESP does not depend on Canvas/Skia.
class SoapSpray {
 public:
  template <class Tint>
  SoapSpray(const Soap& soap, const Tint& tint) : soap_(soap) {
    for (size_t i = 0; i < soap_.burstCount(); ++i) colors_[i] = tint(soap_.bursts()[i].tint);
  }

  void row(int y, Rgba* output) const {
    for (size_t i = 0; i < soap_.burstCount(); ++i) draw(soap_.bursts()[i], colors_[i], y, output);
  }

 private:
  const Soap& soap_;
  std::array<uint32_t, 24> colors_;

  static void over(Rgba& dst, uint32_t colour, double alpha) {
    const double below = dst.a / 255.0 * (1 - alpha), out = alpha + below;
    dst.r = clampByte((((colour >> 16) & 255) * alpha + dst.r * below) / out);
    dst.g = clampByte((((colour >> 8) & 255) * alpha + dst.g * below) / out);
    dst.b = clampByte(((colour & 255) * alpha + dst.b * below) / out);
    dst.a = clampByte(out * 255);
  }

  template <class Distance>
  static void stroke(int y, Rgba* out, double left, double right, double radius,
                     uint32_t colour, double opacity, Distance distance) {
    const int start = std::max(0, int(std::floor(left - radius)));
    const int end = std::min(displaySide - 1, int(std::floor(right + radius)));
    constexpr double diagonal = .7071067811865476;
    constexpr int samples = 8;
    for (int x = start; x <= end; ++x) {
      const double center = distance(x + .5, y + .5);
      if (center - diagonal >= radius) continue;
      if (center + diagonal <= radius) {
        over(out[x], colour, opacity);
        continue;
      }
      int inside = 0;
      for (int sy = 0; sy < samples; ++sy)
        for (int sx = 0; sx < samples; ++sx)
          inside += distance(x + (sx + .5) / samples, y + (sy + .5) / samples) < radius;
      if (inside) over(out[x], colour, opacity * inside / (samples * samples));
    }
  }

  static void dot(int y, Rgba* out, double x, double cy, double radius, double opacity) {
    if (y + 1 < cy - radius || y > cy + radius) return;
    stroke(y, out, x, x, radius, 0xffffff, opacity,
           [&](double px, double py) { return std::hypot(px - x, py - cy); });
  }

  static void tail(int y, Rgba* out, double ax, double ay, double bx, double by,
                   double radius, uint32_t colour, double opacity) {
    if (y + 1 < std::min(ay, by) - radius || y > std::max(ay, by) + radius) return;
    const double dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
    stroke(y, out, std::min(ax, bx), std::max(ax, bx), radius, colour, opacity,
           [&](double px, double py) {
             const double u = length ? std::max(0.0, std::min(1.0, ((px-ax)*dx+(py-ay)*dy)/length)) : 0;
             return std::hypot(px - (ax + u * dx), py - (ay + u * dy));
           });
  }

  static void arc(int y, Rgba* out, double x, double cy, double reach, double start,
                  double sweep, double radius, uint32_t colour, double opacity) {
    const double ax = x + std::cos(start) * reach, ay = cy + std::sin(start) * reach;
    const double bx = x + std::cos(start+sweep) * reach, by = cy + std::sin(start+sweep) * reach;
    const double extent = reach * sweep + radius;
    if (y + 1 < ay - extent || y > ay + extent) return;
    stroke(y, out, ax - reach * sweep, ax + reach * sweep, radius, colour, opacity,
           [&](double px, double py) {
             const double dx = px - x, dy = py - cy;
             double turn = std::fmod(std::atan2(dy, dx) - start, tau);
             if (turn < 0) turn += tau;
             if (turn <= sweep) return std::abs(std::hypot(dx, dy) - reach);
             return std::min(std::hypot(px - ax, py - ay), std::hypot(px - bx, py - by));
           });
  }

  static void draw(const SoapBurst& p, uint32_t tint, int rowIndex, Rgba* output) {
    const double t = std::min(1.0, std::max(0.0, p.age / p.duration)), fade = 1 - t;
    if (!fade) return;
    const double cloudX = p.x + p.vx * p.age, cloudY = p.y + p.vy * p.age;
    const double inertia = fade * fade * fade, travel = 1 - inertia;
    const double reach = p.r + travel * (12 + p.r * .96);
    const double arcRadius = p.r * (1 + t * .58);
    const double limit = std::max(reach + 13 * t * t, arcRadius) + 5;
    if (std::abs(rowIndex + .5 - cloudY) > limit) return;
    const double opacity = std::pow(fade, 1.25);
    const int count = 9 + std::min(10, int(std::floor(p.r * .55)));
    static constexpr uint32_t colours[] = {0x91edff, 0xffb8ed, 0xfff5c3, 0xb0baff};
    for (int i = 0; i < count; ++i) {
      const double a = p.phase + tau * (i + .23 * std::sin(i * 37 + p.phase)) / count;
      const double speed = .68 + .32 * std::sin(i * 17 + p.phase);
      const double r = p.r + travel * (12 + p.r * .96) * speed;
      const uint32_t colour = tint ? tint & 0xffffff : colours[i % 4];
      if (t < .35) {
        const double arcOpacity = 1 - t / .35;
        arc(rowIndex, output, cloudX, cloudY, arcRadius, a, tau / count * arcOpacity,
            (1.2 + fade) * .5, i % 2 ? colour : 0xffffff, arcOpacity);
      }
      const double c = std::cos(a), s = std::sin(a);
      const double x = cloudX + c * r, y = cloudY + s * r + 13 * t * t;
      const double width = std::max(.6, (1.8 + p.r * .055) * fade * speed + .6);
      const double length = (2 + p.r * .35) * speed * inertia;
      tail(rowIndex, output, x - c * length, y - s * length, x, y, width * .5, colour, opacity);
      dot(rowIndex, output, x, y, std::max(.32, fade * .93), opacity);
    }
  }
};

}  // namespace wook
