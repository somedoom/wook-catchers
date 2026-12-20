#pragma once

#include "Grade.h"
#include "GlitterOptics.h"
#include "Kaleidoscope.h"
#include "MaterialResponse.h"
#include "MaterialProjection.h"
#include "MirrorTiles.h"
#include "MaterialReplay.h"
#include "SoapSpray.h"
#include "SoapOptics.h"

namespace wook {

// Render a sampled tick to opaque display scanlines. The caller supplies
// scratch for at most two source rows; Free Play can use a single output row.
class MaterialDisplay {
 public:
  explicit MaterialDisplay(const MaterialReplay& player)
      : glitter_(player.glitter(), [&](PaintTint tint){return player.tintAt(tint);}),
        under_(glitter_), films_(player.soap(), [&](PaintTint tint) { return player.tintAt(tint); }),
        spray_(player.soap(), [&](PaintTint tint) { return player.tintAt(tint); }), grade_(player.colour()),
        mode_(player.mode()), hasGlitter_(player.glitter().size()!=0),
        hasSoap_(player.soap().filmCount()!=0 || player.soap().burstCount()!=0),
        tiles_(player.grid()), kaleido_(player.folds(), player.artTime()),
        projection_(player.mode(),player.artTime(),player.folds(),player.focusX(),player.focusY()) {
    if (const auto* shape=player.footprint()) projection_.recordedFootprint(*shape);
  }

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
  bool usesProjection() const { return mode_==0||projection_.active(); }
  double projectionPhase() const { return projection_.phase(); }

  template <class PixelReader>
  void profile(const PixelReader& read) {
    if (mode_==0) kaleido_.profile(read);
    else projection_.profile(read);
  }

  template <class PixelReader>
  void projectedRow(int y, Rgba* out, const PixelReader& read) const {
    for (int x=0; x<displaySide; ++x) {
      const auto pixel=mode_==0?kaleido_.sample(read,x,y):projection_.sample(read,x,y);
      out[x]=grade_.apply(onBlack(pixel));
    }
  }

  template <class PixelReader>
  void responseProfile(const PixelReader& read) { projection_.profile(read,true); }

  void materialRow(int y, Rgba* output) const {
    materialFilmRow(y,output);
    if (hasSoap_) spray_.row(y,output);
  }

  void materialFilmRow(int y,Rgba* output) const {
    if (!hasSoap_) glitter_.row(y,output);
    else if (!hasGlitter_) films_.row(y,output,studioSoftbox);
    else films_.row(y,output,studioSoftbox,[&](int x,int row){return under_.sample(x,row);});
  }

  void responseRow(int y,Rgba* output) const {
    uint8_t ids[displaySide];
    std::fill_n(ids,displaySide,hasGlitter_?4:0);
    if (hasSoap_) {
      const auto under=[&](int x,int row){return hasGlitter_?under_.sample(x,row):Rgba{};};
      films_.row(y,output,studioSoftbox,under,ids);
    } else {
      glitter_.row(y,output);
    }
    for (int x=0;x<displaySide;++x) output[x]=responsePixel(ids[x],output[x].a);
  }

  template <class Reader>
  Rgba responseAt(int x,int y,const Reader& read) const {
    if (usesMirror()) return throughCanvas(tiles_.sample(read,x,y));
    if (mode_==0) return throughCanvas(kaleido_.sample(read,x,y,nullptr,true));
    if (projection_.active()) return throughCanvas(projection_.sample(read,x,y,true));
    return read(x,y);
  }

 private:
  GlitterOptics glitter_;
  GlitterRows under_;
  SoapOptics films_;
  SoapSpray spray_;
  ColourGrade grade_;
  uint8_t mode_;
  bool hasGlitter_,hasSoap_;
  MirrorTiles tiles_;
  Kaleidoscope kaleido_;
  MaterialProjection projection_;
};

}  // namespace wook
