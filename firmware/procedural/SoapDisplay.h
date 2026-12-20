#pragma once

#include "Grade.h"
#include "Kaleidoscope.h"
#include "MirrorTiles.h"
#include "SoapReplay.h"
#include "SoapSpray.h"

namespace wook {

inline Rgba onBlack(Rgba pixel) {
  return {clampByte(pixel.r * pixel.a / 255.0), clampByte(pixel.g * pixel.a / 255.0),
          clampByte(pixel.b * pixel.a / 255.0), 255};
}

inline Rgba throughCanvas(Rgba pixel) {
  if (!pixel.a || pixel.a == 255) return pixel;
  const auto opaque = onBlack(pixel);
  return {clampByte(opaque.r * 255.0 / pixel.a), clampByte(opaque.g * 255.0 / pixel.a),
          clampByte(opaque.b * 255.0 / pixel.a), pixel.a};
}

// Render a sampled tick to opaque display scanlines. The caller supplies
// scratch for at most two source rows; Free Play can use a single output row.
class SoapDisplay {
 public:
  explicit SoapDisplay(const SoapReplay& player)
      : films_(player.soap(), [&](PaintTint tint) { return player.tintAt(tint); }),
        spray_(player.soap(), [&](PaintTint tint) { return player.tintAt(tint); }), grade_(player.colour()),
        mode_(player.mode()), tiles_(player.grid()), kaleido_(player.folds(), player.artTime()) {}

  void freeRow(int y, Rgba* out) const {
    materialRow(y, out);
    for (int x = 0; x < displaySide; ++x)
      out[x] = inDisplay(x, y) ? grade_.apply(onBlack(out[x])) : Rgba{0,0,0,255};
  }

  void mirrorRow(int y, Rgba* out, Rgba* upper, Rgba* lower) const {
    // A Mirror Tiles row samples one adjacent pair of source rows.
    const int sy = tiles_.sourceRow(y);
    if (sy < 0 || sy + 1 >= displaySide) {
      std::fill_n(out, displaySide, Rgba{0,0,0,255});
      return;
    }
    materialRow(sy, upper);
    materialRow(sy + 1, lower);
    const auto pixel = [&](int x, int row) { return throughCanvas((row == sy ? upper : lower)[x]); };
    for (int x = 0; x < displaySide; ++x)
      out[x] = grade_.apply(onBlack(tiles_.sample(pixel, x, y)));
  }

  bool usesMirror() const { return mode_ == 7; }
  bool usesKaleidoscope() const { return mode_ == 0; }

  template <class PixelReader>
  void profile(const PixelReader& read) { kaleido_.profile(read); }

  template <class PixelReader>
  void kaleidoscopeRow(int y, Rgba* out, const PixelReader& read) const {
    for (int x = 0; x < displaySide; ++x)
      out[x] = grade_.apply(onBlack(kaleido_.sample(read, x, y)));
  }

  void materialRow(int y, Rgba* output) const {
    films_.row(y, output, studioSoftbox);
    spray_.row(y, output);
  }

 private:
  SoapOptics films_;
  SoapSpray spray_;
  ColourGrade grade_;
  uint8_t mode_;
  MirrorTiles tiles_;
  Kaleidoscope kaleido_;
};

}  // namespace wook
