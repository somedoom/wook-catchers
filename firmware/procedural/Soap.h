#pragma once

#include "Brush.h"
#include "Palette.h"
#include <algorithm>
#include <array>

namespace wook {

constexpr double soapStep = 1.0 / 60;
constexpr double tau = 6.28318530717958647692;

class MaterialRandom {
 public:
  explicit MaterialRandom(uint32_t seed) : seed_(seed) {}
  double next() {
    seed_ += 0x6d2b79f5u;
    uint32_t bits = (seed_ ^ (seed_ >> 15)) * (seed_ | 1u);
    bits ^= bits + (bits ^ (bits >> 7)) * (bits | 61u);
    return (bits ^ (bits >> 14)) / 4294967296.0;
  }
 private:
  uint32_t seed_;
};

struct SoapFilm {
  double x, y, r, vx, vy, age, phase, rate, life, rimTime, rimLife, squash, axis;
  PaintTint tint;
};

struct SoapBurst {
  double x, y, r, phase, age, vx, vy, duration;
  PaintTint tint;
};

// The standalone soap population uses the seeded particle and contact rules
// from material-physics.js. Mixed-material interactions receive separate
// passes when the other material populations are present.
class Soap {
 public:
  const SoapFilm* films() const { return films_.data(); }
  size_t filmCount() const { return filmCount_; }
  const SoapBurst* bursts() const { return bursts_.data(); }
  size_t burstCount() const { return burstCount_; }

  void clear() { filmCount_ = burstCount_ = 0; time_ = 0; }

  void emit(const Deposit& d, PaintTint tint = {}) {
    MaterialRandom random(d.seed);
    const int count = d.held && random.next() < .55 ? 2 : 1;
    for (int i = 0; i < count; ++i) {
      const double r = std::max(1.8, (5 + 12 * std::pow(random.next(), 1.5)) *
                                (.77 + d.pressure * .43) * d.scale * (i ? .55 : 1));
      const double axis = random.next() * tau;
      SoapFilm b{};
      b.x = d.x + std::cos(axis) * r * .55;
      b.y = d.y + std::sin(axis) * r * .55;
      b.r = r;
      b.vx = (random.next() - .5) * 21 + d.dx * 1.4;
      b.vy = -9 - random.next() * 11 + d.dy;
      b.phase = random.next() * tau;
      b.rate = .55 + random.next() * .85;
      b.life = 2.6 + random.next() * 4.2;
      b.rimLife = .38 + random.next() * 1.25;
      b.axis = axis;
      b.tint = tint;
      contain(b, .2);
      if (filmCount_ == films_.size()) pop(0);
      films_[filmCount_++] = b;
    }
  }

  void stir(double x, double y, double dx, double dy, double size) {
    for (size_t i = 0; i < filmCount_; ++i) {
      auto& b = films_[i];
      const double w = std::max(0.0, 1 - std::hypot(b.x - x, b.y - y) / (b.r + 25 * size));
      b.vx = std::max(-100.0, std::min(100.0, b.vx + dx * w * 1.8));
      b.vy = std::max(-100.0, std::min(100.0, b.vy + dy * w * 1.8));
    }
  }

  bool popNearest(double x, double y, double radius) {
    size_t best = filmCount_;
    double score = 0;
    for (size_t i = 0; i < filmCount_; ++i) {
      const auto& b = films_[i];
      const double distance = std::hypot(b.x - x, b.y - y);
      const double radiusGap = std::abs(b.r - radius);
      // A quantized center can sit between two films. Use radius to break
      // overlaps, and never pop an unrelated film far from the recorded tap.
      if (distance > std::max(4.0, radius) || radiusGap > std::max(2.0, radius * .5)) continue;
      const double error = distance + radiusGap;
      if (best == filmCount_ || error < score) { best = i; score = error; }
    }
    if (best == filmCount_) return false;
    pop(best);
    return true;
  }

  void step(uint8_t mode = 20, double flowTime = 0, uint8_t folds = 10) {
    time_ += soapStep;
    if (mode == 7 || mode == 0) {
      const double gain = 1 - std::exp(-soapStep * 8 * .66);
      for (size_t i = 0; i < filmCount_; ++i) {
        auto& b = films_[i];
        double vx, vy;
        if (mode == 7) {
          vx = 51 * std::cos(flowTime * 1.6);
          vy = 39 * std::sin(flowTime * 1.6);
        } else {
          const double u = b.x - 120, v = b.y - 120;
          const double swirl = .92 * std::cos(std::hypot(u, v)*.065 - flowTime*.8);
          const double swell = .32 * std::sin(std::atan2(v,u)*folds + flowTime*1.4);
          vx = u*swell - v*swirl;
          vy = v*swell + u*swirl;
        }
        b.vx += (vx - b.vx * .62) * gain;
        b.vy += (vy - b.vy * .62) * gain;
      }
    }
    for (size_t i = burstCount_; i > 0; --i) {
      auto& burst = bursts_[i - 1];
      if ((burst.age += soapStep) > burst.duration) erase(bursts_, burstCount_, i - 1);
    }
    for (size_t i = 0; i < filmCount_; ++i) {
      auto& b = films_[i];
      b.age += soapStep;
      b.squash *= .92;
      const double drift = std::sin(b.phase + b.age * b.rate) + .46 * std::cos(time_ * .74 + b.y * .031);
      b.vx = (b.vx + drift * 15 * soapStep) * .986;
      b.vy = (b.vy - (18 + b.r * .68) * soapStep) * .985;
      b.x += b.vx * soapStep;
      b.y += b.vy * soapStep;
    }
    contacts();
    for (size_t i = filmCount_; i > 0; --i) {
      auto& b = films_[i - 1];
      if (contain(b, .32) && b.y < 120) b.rimTime += soapStep;
      if (b.age > b.life || b.rimTime > b.rimLife) pop(i - 1);
    }
  }

 private:
  std::array<SoapFilm, 56> films_;
  std::array<SoapBurst, 24> bursts_;
  size_t filmCount_ = 0, burstCount_ = 0;
  double time_ = 0;

  template <class T, size_t N>
  static void erase(std::array<T, N>& items, size_t& count, size_t index) {
    for (size_t i = index + 1; i < count; ++i) items[i - 1] = items[i];
    --count;
  }

  static bool contain(SoapFilm& b, double bounce) {
    const double dx = b.x - 120, dy = b.y - 120;
    const double distance = std::hypot(dx, dy);
    const double overlap = distance + b.r - 119;
    if (overlap <= 0) return false;
    const double nx = dx / distance, ny = dy / distance;
    b.x -= overlap * nx;
    b.y -= overlap * ny;
    const double impulse = (1 + bounce) * std::max(0.0, b.vx * nx + b.vy * ny);
    b.vx -= impulse * nx;
    b.vy -= impulse * ny;
    return true;
  }

  void contacts() {
    for (size_t i = 0; i < filmCount_; ++i) {
      auto& a = films_[i];
      for (size_t j = i + 1; j < filmCount_; ++j) {
        auto& b = films_[j];
        const double dx = b.x - a.x, dy = b.y - a.y, reach = a.r + b.r;
        if (std::abs(dx) > reach || std::abs(dy) > reach) continue;
        const double distance = std::hypot(dx, dy);
        const double overlap = reach * .98 - distance;
        if (overlap <= 0) continue;
        const double nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0;
        const double share = b.r * b.r / (a.r * a.r + b.r * b.r);
        const double push = overlap * .65;
        a.x -= nx * push * share;
        a.y -= ny * push * share;
        b.x += nx * push * (1 - share);
        b.y += ny * push * (1 - share);
        const double normal = std::min(0.0, (b.vx - a.vx) * nx + (b.vy - a.vy) * ny);
        const double ix = 1.42 * normal * nx, iy = 1.42 * normal * ny;
        a.vx += ix * share;
        a.vy += iy * share;
        b.vx -= ix * (1 - share);
        b.vy -= iy * (1 - share);
        if (overlap > .35) {
          a.axis = b.axis = std::atan2(ny, nx);
          a.squash = std::max(a.squash, std::min(.18, overlap / a.r * .35));
          b.squash = std::max(b.squash, std::min(.18, overlap / b.r * .35));
        }
      }
    }
  }

  void pop(size_t index) {
    const auto b = films_[index];
    erase(films_, filmCount_, index);
    if (burstCount_ == bursts_.size()) erase(bursts_, burstCount_, 0);
    bursts_[burstCount_++] = {b.x, b.y, b.r, b.phase, 0, b.vx * .36, b.vy * .36,
                             .39 + std::min(.14, b.r * .006), b.tint};
    for (size_t i = 0; i < filmCount_; ++i) {
      auto& neighbor = films_[i];
      const double dx = neighbor.x - b.x, dy = neighbor.y - b.y;
      const double limit = b.r * 2.4 + neighbor.r + 10, d = std::hypot(dx, dy);
      if (!d || d > limit) continue;
      const double kick = 52 * std::min(1.0, b.r / 9) * std::min(1.0, 7 / neighbor.r) * (1 - d / limit) / d;
      neighbor.vx += dx * kick;
      neighbor.vy += dy * kick;
      neighbor.squash = std::max(neighbor.squash, .14);
      neighbor.axis = std::atan2(dy, dx);
    }
  }
};

}  // namespace wook
