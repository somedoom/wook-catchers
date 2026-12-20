#pragma once

#include "WookLoop.h"

namespace wook {

struct Deposit {
  double x, y, pressure, dx, dy, scale, paletteAlongStroke;
  uint32_t seed;
  uint8_t material;
  bool held;
};

// Turn WOOK's quantized brush samples into the material deposits that Studio
// makes in place()/addMaterial(). Palette tracks and mode projection are
// applied by the material renderer receiving these positions.
class Brush {
 public:
  void start(const Settings& settings) {
    material_ = settings.material;
    size_ = settings.size;
    seed_ = settings.seed;
    phase_ = settings.phase;
    x_ = y_ = remainder_ = 0;
    rim_ = false;
  }

  double phase() const { return phase_; }

  void restore(uint32_t seed, double phase, double remainder, uint8_t material,
               uint8_t size, uint8_t x, uint8_t y) {
    seed_ = seed; phase_ = phase; remainder_ = remainder;
    material_ = material; size_ = size; x_ = x; y_ = y;
  }

  template <class Emit>
  void apply(Cue cue, Emit emit) {
    apply(cue, emit, [](double, double, double, double, double) {});
  }

  template <class Emit, class Stir>
  void apply(Cue cue, Emit emit, Stir stir) {
    switch (cue.op) {
      case Op::Material:
        material_ = cue.a;
        remainder_ = 0;
        break;
      case Op::Size:
        remainder_ *= double(cue.a) / size_;
        size_ = cue.a;
        break;
      case Op::Reset:
        seed_ = 10;
        phase_ = .65;
        break;
      case Op::Origin:
        x_ = cue.a;
        y_ = cue.b;
        break;
      case Op::Rim:
        rim_ = true;
        break;
      case Op::Stamp:
        remainder_ = 0;
        deposit(cue.a, cue.b, cue.c, 0, 0, 0, true, emit);
        x_ = cue.a;
        y_ = cue.b;
        phase_ += .006;
        break;
      case Op::Line:
        stir(cue.a, cue.b, cue.a - x_, cue.b - y_, size_ / 100.0);
        line(cue, emit);
        break;
      default:
        break;
    }
  }

 private:
  double x_ = 0, y_ = 0, remainder_ = 0, phase_ = 0;
  uint32_t seed_ = 0;
  uint8_t material_ = 0, size_ = 100;
  bool rim_ = false;

  template <class Emit>
  void deposit(double x, double y, uint8_t pressure,
               double dx, double dy, double path, bool held, const Emit& emit) {
    emit(Deposit{x, y, pressure / 255.0, dx, dy, size_ / 100.0,
                 path / 80, ++seed_, material_, held});
  }

  template <class Emit>
  void line(Cue cue, const Emit& emit) {
    static constexpr double spacing[] = {
      5.5, 4.8, 14, 8, 10, 8, 9, 13, 6, 10, 14, 7, 15, 37, 9, 5.5, 11, 10, 56, 42, 32
    };
    const double dx = cue.a - x_, dy = cue.b - y_;
    const double distance = std::hypot(dx, dy);
    if (rim_) {
      const double turn = std::atan2(cue.b - 120.0, cue.a - 120.0) -
                          std::atan2(y_ - 120, x_ - 120);
      phase_ += std::atan2(std::sin(turn), std::cos(turn)) * .8;
      rim_ = false;
    }
    if (distance > 0) {
      const double gap = spacing[material_] * (size_ / 100.0);
      for (double offset = gap - remainder_; offset <= distance; offset += gap) {
        const double progress = offset / distance;
        deposit(x_ + dx * progress, y_ + dy * progress, cue.c, dx, dy, offset,
                distance < .15, emit);
      }
      remainder_ = std::fmod(remainder_ + distance, gap);
    }
    x_ = cue.a;
    y_ = cue.b;
    phase_ += distance * .0016 + .006;
  }
};

}  // namespace wook
