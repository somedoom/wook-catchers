#pragma once

#include "Pixels.h"
#include <array>
#include <cmath>

namespace wook {

struct PaintTint {
  uint32_t solid = 0;
  uint8_t track = 0;
  double offset = 0;
  PaintTint() = default;
  explicit PaintTint(uint32_t color) : solid(color) {}
};

namespace palette {
struct Triplet { double a, b, c; };
constexpr double pi = 3.14159265358979323846;

inline double linear(double value) {
  return value <= .04045 ? value / 12.92 : std::pow((value + .055) / 1.055, 2.4);
}

inline uint8_t encode(double value) {
  if (value <= 0) return 0;
  if (value >= 1) return 255;
  const double srgb = value <= .0031308 ? 12.92 * value : 1.055 * std::pow(value, 1.0/2.4) - .055;
  return clampByte(srgb * 255);
}

// Fused sRGB/D65 to LMS and LMS to Oklab matrices. The endpoints are opaque.
inline Triplet fromRGB(uint32_t value) {
  const double r = linear(((value >> 16) & 255) / 255.0);
  const double g = linear(((value >> 8) & 255) / 255.0);
  const double b = linear((value & 255) / 255.0);
  const double l = std::cbrt(.4122214708*r + .5363325363*g + .0514459929*b);
  const double m = std::cbrt(.2119034982*r + .6806995451*g + .1073969566*b);
  const double s = std::cbrt(.0883024619*r + .2817188376*g + .6299787005*b);
  const double a = 1.9779984951*l - 2.4285922050*m + .4505937099*s;
  const double yellow = .0259040371*l + .7827717662*m - .8086757660*s;
  return {.2104542553*l + .7936177850*m - .0040720468*s, std::hypot(a, yellow),
          std::atan2(yellow, a)};
}

inline uint32_t toRGB(Triplet color) {
  const double a = color.b * std::cos(color.c), b = color.b * std::sin(color.c);
  const double l = color.a + .3963377774*a + .2158037573*b;
  const double m = color.a - .1055613458*a - .0638541728*b;
  const double s = color.a - .0894841775*a - 1.2914855480*b;
  const double lc = l*l*l, mc = m*m*m, sc = s*s*s;
  const uint32_t r = encode(4.0767416621*lc - 3.3077115913*mc + .2309699292*sc);
  const uint32_t g = encode(-1.2684380046*lc + 2.6097574011*mc - .3413193965*sc);
  const uint32_t blue = encode(-.0041960863*lc - .7034186147*mc + 1.7076147010*sc);
  return 0x1000000u | r << 16 | g << 8 | blue;
}

inline uint32_t mix(uint32_t first, uint32_t second, double amount) {
  if (!amount || first == second) return 0x1000000u | first;
  auto a = fromRGB(first), b = fromRGB(second);
  if (a.b <= .000004) a.c = b.c;
  if (b.b <= .000004) b.c = a.c;
  double turn = b.c - a.c;
  if (turn > pi) turn -= 2*pi;
  if (turn < -pi) turn += 2*pi;
  return toRGB({a.a + (b.a-a.a)*amount, a.b + (b.b-a.b)*amount, a.c + turn*amount});
}
}  // namespace palette

// A file can change palettes arbitrarily often. A renderer supplies which
// slots its live objects still reference when reserving the next palette.
class PaletteBank {
 public:
  // Soap can put a different track on each of 56 films and 24 bursts.
  // Glitter allocates and retires groups of six in order. Its 440 slots
  // can hold 74 distinct deposits, including the partially retired one.
  static constexpr size_t soapTracks = 56 + 24;
  static constexpr size_t glitterTracks = (440 + 5) / 6;
  static constexpr size_t capacity = soapTracks + glitterTracks + 1;

  void clear() { current_ = 0; count_ = 0; }
  void natural() { current_ = 0; count_ = 0; }

  template <class Used>
  bool begin(uint8_t stops, uint8_t centiseconds, const Used& used) {
    if (stops < 2 || stops > 8 || !centiseconds) return false;
    size_t next = 1;
    while (next <= capacity && used(static_cast<uint8_t>(next))) ++next;
    if (next > capacity) return false;
    current_ = next;
    count_ = stops;
    nextStop_ = 0;
    phase_ = 0;
    auto& slot = tracks_[next - 1];
    slot.stops = stops;
    slot.centiseconds = centiseconds;
    return true;
  }

  void swatch(uint32_t rgb) {
    if (!current_ || nextStop_ >= count_) return;
    tracks_[current_ - 1].swatches[nextStop_++] =
        {uint8_t(rgb >> 16),uint8_t(rgb >> 8),uint8_t(rgb)};
  }

  bool restoreTrack(uint8_t index, uint8_t stops, uint8_t centiseconds) {
    if (!index || index > capacity || stops < 2 || stops > 8 || !centiseconds) return false;
    tracks_[index - 1].stops = stops;
    tracks_[index - 1].centiseconds = centiseconds;
    activate(index);
    nextStop_ = 0;
    return true;
  }

  void activate(uint8_t index) {
    current_ = index;
    count_ = index ? tracks_[index - 1].stops : 0;
    nextStop_ = count_;
    phase_ = 0;
  }

  void phase(uint32_t phase) { phase_ = phase / 65536.0; }

  PaintTint deposit(double along, double clock, uint32_t solid) const {
    if (!current_ || nextStop_ != count_) return PaintTint(solid);
    const auto& track = tracks_[current_ - 1];
    PaintTint tint;
    tint.track = current_;
    tint.offset = phase_ + along - clock*100/track.centiseconds;
    return tint;
  }

  uint32_t colour(PaintTint tint, double clock) const {
    if (!tint.track) return tint.solid;
    const auto& track = tracks_[tint.track - 1];
    const int samples = track.stops * 256;
    const int at = int(std::floor((tint.offset + clock*100/track.centiseconds)*256 + .5)) % samples;
    const int phase = (at + samples) % samples, first = phase / 256;
    return palette::mix(track.swatches[first].rgb(), track.swatches[(first + 1) % track.stops].rgb(),
                        (phase % 256) / 256.0);
  }

 private:
  struct Swatch {
    uint8_t r,g,b;
    uint32_t rgb() const { return uint32_t(r)<<16 | uint32_t(g)<<8 | b; }
  };
  struct Track {
    std::array<Swatch, 8> swatches;
    uint8_t stops, centiseconds;
  };
  std::array<Track, capacity> tracks_;
  uint8_t current_ = 0;
  uint8_t count_ = 0, nextStop_ = 0;
  double phase_ = 0;
};

}  // namespace wook
