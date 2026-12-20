#pragma once

#include <cmath>
#include <cstdint>

namespace wook {

constexpr double materialStep = 1.0 / 60;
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

template <class Body>
void modeCurrent(Body& b, uint8_t mode, double time, uint8_t folds, double gain) {
  double vx, vy;
  if (mode == 7) {
    vx = 51 * std::cos(time * 1.6);
    vy = 39 * std::sin(time * 1.6);
  } else if (mode == 0) {
    const double u = b.x - 120, v = b.y - 120;
    const double swirl = .92 * std::cos(std::hypot(u, v)*.065 - time*.8);
    const double swell = .32 * std::sin(std::atan2(v,u)*folds + time*1.4);
    vx = u*swell - v*swirl;
    vy = v*swell + u*swirl;
  } else return;
  b.vx += (vx - b.vx * .62) * gain;
  b.vy += (vy - b.vy * .62) * gain;
}

}  // namespace wook
