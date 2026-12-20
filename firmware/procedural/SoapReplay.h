#pragma once

#include "SoapOptics.h"
#include "Mixer.h"

namespace wook {

class SoapReplay {
 public:
  enum class Result { Ok, InvalidLoop, UnsupportedScene };

  explicit SoapReplay(Source source) : loop_(source) {}

  Result open(LoopTimeline* timeline = nullptr) {
    available_ = false;
    if (loop_.open() != Error::Ok) return Result::InvalidLoop;
    const auto& settings = loop_.settings();
    if (settings.material != 2 || !supportedMode(settings.mode)) return Result::UnsupportedScene;
    Tick tick{};
    bool supported = true;
    uint16_t seen = 0;
    while (loop_.next(tick, [&](Cue cue) { supported = supported && supportedCue(cue); })) {
      if (timeline && tick.inClip == 0 && !timeline->append(tick.clipLength)) return Result::InvalidLoop;
      ++seen;
    }
    if (seen != loop_.ticks()) return Result::InvalidLoop;
    if (!supported) return Result::UnsupportedScene;
    available_ = true;
    rewind();
    return Result::Ok;
  }

  void rewind() {
    loop_.rewind();
    soap_.clear();
    brush_.start(loop_.settings());
    mode_ = loop_.settings().mode;
    flowTime_ = loop_.settings().flowTime;
    grade_ = loop_.settings().initialGrade;
    grid_ = 2;
    folds_ = loop_.settings().folds;
    tint_ = 0;
    clock_ = 0;
    palettes_.clear();
  }

  bool next(Tick& tick) {
    if (!available_ || !loop_.next(tick, [&](Cue cue) { apply(cue); })) return false;
    // Legacy files carry a 12-Hz event time. Give each event the same five
    // 60-Hz physics substeps on the host and on the target.
    for (int i = 0; i < 60 / Loop::fps; ++i) {
      soap_.step(mode_, flowTime_, folds_);
      flowTime_ += soapStep;
      clock_ += soapStep;
    }
    return true;
  }

  const Soap& soap() const { return soap_; }
  uint8_t mode() const { return mode_; }
  uint8_t grid() const { return grid_; }
  uint8_t folds() const { return folds_; }
  double artTime() const { return flowTime_ + brush_.phase(); }
  uint32_t tintAt(PaintTint tint) const { return palettes_.colour(tint, clock_); }
  Grade colour() const { return grade_; }
  const Settings& settings() const { return loop_.settings(); }

 private:
  Loop loop_;
  Brush brush_;
  Soap soap_;
  PaletteBank palettes_;
  Grade grade_;
  uint32_t tint_ = 0;
  double flowTime_ = 0, clock_ = 0;
  uint8_t mode_ = 20, grid_ = 2, folds_ = 10;
  bool available_ = false;

  static bool supportedMode(uint8_t mode) { return mode == 20 || mode == 7 || mode == 0; }
  static bool supportedCue(Cue cue) {
    switch (cue.op) {
      case Op::Mode: return supportedMode(cue.a);
      case Op::Material: return cue.a == 2;
      case Op::Stamp: case Op::Line: case Op::Origin: case Op::Reset: case Op::Rim:
      case Op::Fold: case Op::Colour: case Op::Size: case Op::Tint: case Op::NaturalTint:
      case Op::Pop: case Op::Grid: case Op::Palette: case Op::Swatch: case Op::Phase: return true;
      default: return false;
    }
  }

  void beginPalette(Cue cue) {
    std::array<bool, PaletteBank::capacity + 1> used{};
    for (size_t i = 0; i < soap_.filmCount(); ++i) used[soap_.films()[i].tint.track] = true;
    for (size_t i = 0; i < soap_.burstCount(); ++i) used[soap_.bursts()[i].tint.track] = true;
    // A maximum of 80 simultaneous objects leaves one free slot.
    palettes_.begin(cue.a, cue.b, [&](uint8_t i) { return used[i]; });
  }

  static uint32_t rgb(Cue cue) { return uint32_t(cue.a) << 16 | uint32_t(cue.b) << 8 | cue.c; }

  void apply(Cue cue) {
    switch (cue.op) {
      case Op::Mode: mode_ = cue.a; break;
      case Op::Grid: grid_ = cue.a; break;
      case Op::Fold: folds_ = cue.a; break;
      case Op::Tint: tint_ = 0x1000000u | rgb(cue); palettes_.natural(); break;
      case Op::NaturalTint: tint_ = 0; palettes_.natural(); break;
      case Op::Palette: tint_ = 0; beginPalette(cue); break;
      case Op::Swatch: palettes_.swatch(rgb(cue)); break;
      case Op::Phase: palettes_.phase(cue.wide()); break;
      case Op::Colour: grade_ = {cue.a, cue.b, cue.c}; break;
      case Op::Pop: soap_.popNearest(cue.a, cue.b, cue.c); break;
      case Op::Reset:
        mode_ = 20;
        grid_ = 2;
        folds_ = 10;
        flowTime_ = clock_ = 0;
        palettes_.clear();
        tint_ = 0;
        soap_.clear();
        break;
      default: break;
    }
    brush_.apply(cue, [&](Deposit d) { soap_.emit(d, palettes_.deposit(d.paletteAlongStroke, clock_, tint_)); },
                 [&](double x, double y, double dx, double dy, double size) {
                   soap_.stir(x, y, dx, dy, size);
                 });
  }
};

}  // namespace wook
