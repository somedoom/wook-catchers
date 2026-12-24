#pragma once

#include "Pixels.h"
#include "WookLoop.h"
#include <algorithm>
#include <array>

namespace wook {

struct MixFrame {
  static constexpr uint16_t noFrame = 0xffff;
  uint16_t first, second;
  double mix;
};

// The Studio seam skips the incoming overlap on every clip, including on
// the first clip after wrap. Only tick indices and overlap lengths are kept.
class LoopTimeline {
 public:
  void clear() { count_ = rawTicks_ = frames_ = 0; }

  static constexpr uint8_t autoOverlap=255;

  bool append(uint16_t length,uint8_t overlap=autoOverlap) {
    if (!length || length > Loop::maxTicks - rawTicks_) return false;
    clips_[count_++] = {rawTicks_,length,0,overlap};
    rawTicks_ += length;
    return true;
  }

  // phase(index, out) returns true for a sample with a recorded glow phase.
  template <class Phase>
  void build(const Phase& phase) {
    frames_ = 0;
    for (size_t i = 0; i < count_; ++i) {
      auto& clip = clips_[i];
      const auto& next = clips_[(i + 1) % count_];
      const int limit = std::min(16, std::min(clip.length / 3, next.length / 3));
      if (clip.requested!=autoOverlap) {
        clip.overlap=clip.requested;
        frames_+=clip.length-clip.overlap;
        continue;
      }
      int best = std::min(6, limit);
      double start = 0, score = 2;
      if (phase(next.start, start)) {
        for (int n = 1; n <= limit; ++n) {
          double end = 0;
          if (!phase(clip.start + clip.length - n, end)) continue;
          const double delta = std::abs(end - start);
          const double error = std::min(delta, 1 - delta) + .012 * std::abs(n - 6);
          if (error < score) { best = n; score = error; }
        }
      }
      clip.overlap = best;
      frames_ += clip.length - best;
    }
  }

  uint16_t frames() const { return frames_; }

  bool get(uint16_t at, MixFrame& output) const {
    if (at >= frames_) return false;
    uint16_t incoming = clips_[count_ - 1].overlap;
    for (size_t i = 0; i < count_; ++i) {
      const auto& c = clips_[i];
      const auto count = c.length - incoming;
      if (at < count) {
        const auto n = at + incoming;
        const int k = n - (c.length - c.overlap);
        output.first = c.start + n;
        output.second = k >= 0 ? clips_[(i + 1) % count_].start + k : MixFrame::noFrame;
        output.mix = k >= 0 ? (k + 1.0) / (c.overlap + 1) : 0;
        return true;
      }
      at -= count;
      incoming = c.overlap;
    }
    return false;
  }

 private:
  struct Clip { uint16_t start,length;uint8_t overlap,requested; };
  std::array<Clip, Loop::maxTicks> clips_;
  size_t count_ = 0;
  uint16_t rawTicks_ = 0, frames_ = 0;
};

inline Rgba crossfade(Rgba a, Rgba b, double amount) {
  return {clampByte(a.r*(1-amount)+b.r*amount), clampByte(a.g*(1-amount)+b.g*amount),
          clampByte(a.b*(1-amount)+b.b*amount), 255};
}

inline double vortexReveal(int x, int y, double amount) {
  const double u = (x + .5) / displaySide - .5, v = (y + .5) / displaySide - .5;
  const double radius = std::min(1.0, 2 * std::hypot(u, v));
  const double fromEdge = 1 - radius;
  const float angle = std::fmod(1.25 + std::atan2(v,u) / 6.28318530717958647692 +
                                .28 * fromEdge * fromEdge, 1.0);
  const double t = std::max(0.0, std::min(1.0, (1.09 * amount - angle) / .09));
  return clampByte(255 * t*t * (3 - 2*t)) / 255.0;
}

// Position and sample the same scaled copy of the outgoing frame as
// showFrame() does when the Echo Trails blend is selected.
template <class Read>
Rgba echoSample(int x, int y, int echo, const Read& read) {
  const double pad = displaySide * echo * .032;
  const double scale = displaySide / (displaySide + 2 * pad);
  const double sx = (x + pad + .5) * scale - .5, sy = (y + pad + .5) * scale - .5;
  const int ix = std::floor(sx), iy = std::floor(sy);
  const auto top = crossfade(read(ix,iy), read(ix+1,iy), sx-ix);
  const auto bottom = crossfade(read(ix,iy+1), read(ix+1,iy+1), sx-ix);
  return crossfade(top, bottom, sy-iy);
}

inline Rgba screenOver(Rgba a, Rgba b, double opacity) {
  return {clampByte(a.r + (255-a.r)*b.r*opacity/255),
          clampByte(a.g + (255-a.g)*b.g*opacity/255),
          clampByte(a.b + (255-a.b)*b.b*opacity/255), 255};
}

template <class Outgoing, class Incoming>
Rgba mixPixel(uint8_t style, double amount, int x, int y, const Outgoing& first, const Incoming& second, bool flatEcho=false) {
  const auto before = first(x,y);
  if (amount <= 0) return before;
  const auto after = second(x,y);
  if (style == 1) return crossfade(before, after, vortexReveal(x,y,amount));
  auto result = crossfade(before, after, amount);
  if (style == 2) {
    const double opacity = std::sin(3.14159265358979323846 * amount) * .20;
    for (int j = 1; j <= 3; ++j) {
      if (flatEcho) {
        // Echo each mirror at full scale, just as Studio does.
        const int sx=x+int(displaySide*j*.032+.5);
        if (sx<displaySide) result=screenOver(result,first(sx,y),opacity/j);
      } else result=screenOver(result,echoSample(x,y,j,first),opacity/j);
    }
  }
  return result;
}

}  // namespace wook
