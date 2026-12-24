#pragma once

#include "AnemoneRaster.h"
#include "Grade.h"
#include "PigmentOptics.h"
#include "Kaleidoscope.h"
#include "JellyRaster.h"
#include "KoiRaster.h"
#include "LavaOptics.h"
#include "MaterialResponse.h"
#include "MaterialProjection.h"
#include "MirrorTiles.h"
#include "MossRaster.h"
#include "PlasmaRaster.h"
#include "MaterialReplay.h"
#include "SoapSpray.h"
#include "SoapOptics.h"

namespace wook {

// The base pigment is sampled both directly and through soap refraction.
class ParticleSurface {
 public:
  explicit ParticleSurface(const MaterialReplay& player)
      : pigment_(player.visibleParticles(),colours_.data(),player.artTime(),player.folds()),
        lava_(player.visibleParticles(),player.artTime(),player.mode()==6,colours_.data()),
        moss_(player.visibleParticles(),[&](PaintTint tint){return player.tintAt(tint);}),
        plasma_(player.visibleParticles(),[&](PaintTint tint){return player.tintAt(tint);}),
        anemone_(player.visibleParticles(),[&](PaintTint tint){return player.tintAt(tint);},
                 [&](PaintTint tint){return player.tintStops(tint);}),
        koi_(player.visibleParticles(),[&](PaintTint tint){return player.tintAt(tint);},
             [&](PaintTint tint){return player.tintStops(tint);}),
        jelly_(player.visibleParticles(),player.jellyGlow(),[&](PaintTint tint){return player.tintAt(tint);}),
        hasPigment_(player.visibleParticles().size()>player.visibleParticles().lavaCount()+player.visibleParticles().plasmaCount()+player.visibleParticles().koiCount()+
                    player.visibleParticles().anemoneCount()+player.visibleParticles().jellyCount()) {
    for (size_t i=0; i<player.visibleParticles().size(); ++i)
      colours_[i]=player.tintAt(player.visibleParticles().bodies()[i].tint());
    if (auto* ink=player.visibleParticles().ink())
      ink_=ink->prepare([&](PaintTint tint){return player.tintAt(tint);});
  }

  void row(int y,Rgba* pixels,uint8_t* ids=nullptr) const {
    if (ids) std::fill_n(ids,displaySide,0);
    if (hasPigment_||ink_) pigment_.row(y,pixels,ids,ink_);
    else std::fill_n(pixels,displaySide,Rgba{});
    lava_.row(y,pixels,ids);
    moss_.row(y,pixels,ids);
    plasma_.row(y,pixels,ids);
    anemone_.row(y,pixels,ids);
    koi_.row(y,pixels,ids);
    jelly_.row(y,pixels,ids);
  }

  bool ready() const { return pigment_.ready()&&moss_.ready()&&plasma_.ready()&&anemone_.ready()&&koi_.ready()&&jelly_.ready(); }

  Rgba sample(int x,int y) const { return cachedRow(y).pixels[x]; }

  void identities(int y,uint8_t* ids) const {
    const auto& row=cachedRow(y);
    std::copy(row.ids.begin(),row.ids.end(),ids);
  }

 private:
  struct Row {
    std::array<Rgba,displaySide> pixels;
    std::array<uint8_t,displaySide> ids;
    int y=-1;
  };
  std::array<uint32_t,MaterialParticles::capacity> colours_;
  PigmentOptics pigment_;
  LavaOptics lava_;
  MossRaster moss_;
  PlasmaRaster plasma_;
  AnemoneRaster anemone_;
  KoiRaster koi_;
  JellyRaster jelly_;
  bool hasPigment_;
  const InkPlume::Paint* ink_=nullptr;
  mutable std::array<Row,4> rows_;
  mutable size_t next_=0;

  const Row& cachedRow(int y) const {
    for (const auto& entry : rows_) if (entry.y==y) return entry;
    auto& entry=rows_[next_];
    next_=(next_+1)%rows_.size();
    entry.y=y;
    row(y,entry.pixels.data(),entry.ids.data());
    for (auto& pixel : entry.pixels) pixel=throughCanvas(pixel);
    return entry;
  }
};

// Render a sampled tick to opaque display scanlines. The caller supplies
// scratch for at most two source rows; Free Play can use a single output row.
class MaterialDisplay {
 public:
  explicit MaterialDisplay(const MaterialReplay& player)
      : under_(player), films_(player.visibleSoap(), [&](PaintTint tint) { return player.tintAt(tint); }),
        spray_(player.visibleSoap(), [&](PaintTint tint) { return player.tintAt(tint); }), grade_(player.colour()),
        mode_(player.mode()), hasParticles_(player.visibleParticles().size()!=0 || player.visibleParticles().ink()),
        hasSoap_(player.visibleSoap().filmCount()!=0 || player.visibleSoap().burstCount()!=0),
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

  bool ready() const { return under_.ready(); }
  bool usesMirror() const { return mode_ == 7; }
  bool usesKaleidoscope() const { return mode_ == 0; }
  bool usesProjection() const { return mode_==0||projection_.active(); }
  double projectionPhase() const { return projection_.phase(); }

  template <class PixelReader>
  void profile(const PixelReader& read) {
    if (mode_==0) kaleido_.profile(read);
    else projection_.profile(read);
  }

  template <class PixelReader>
  void projectedRow(int y, Rgba* out, const PixelReader& read) const {
    // Every supported fold count is even. Reuse the opposite half of
    // the same scanline even when the caller has no full frame buffer.
    if (usesKaleidoscope()) {
      for (int x=displaySide/2; x<displaySide; ++x)
        out[displaySide-1-x]=out[x]=grade_.apply(onBlack(kaleido_.sample(read,x,y)));
      return;
    }
    for (int x=0; x<displaySide; ++x)
      out[x]=grade_.apply(onBlack(projection_.sample(read,x,y)));
  }

  template <class PixelReader>
  void responseProfile(const PixelReader& read) { projection_.profile(read,true); }

  void materialRow(int y, Rgba* output) const {
    materialFilmRow(y,output);
    if (hasSoap_) spray_.row(y,output);
  }

  void materialFilmRow(int y,Rgba* output) const {
    if (!hasSoap_) under_.row(y,output);
    else if (!hasParticles_) films_.row(y,output,studioSoftbox);
    else films_.row(y,output,studioSoftbox,[&](int x,int row){return under_.sample(x,row);});
  }

  void responseRow(int y,Rgba* output,uint8_t* identities=nullptr) const {
    uint8_t local[displaySide];
    auto* ids=identities?identities:local;
    if (hasSoap_) {
      const auto under=[&](int x,int row){return hasParticles_?under_.sample(x,row):Rgba{};};
      if (hasParticles_) under_.identities(y,ids);
      else std::fill_n(ids,displaySide,0);
      films_.row(y,output,studioSoftbox,under,ids);
    } else under_.row(y,output,ids);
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
  ParticleSurface under_;
  SoapOptics films_;
  SoapSpray spray_;
  ColourGrade grade_;
  uint8_t mode_;
  bool hasParticles_,hasSoap_;
  MirrorTiles tiles_;
  Kaleidoscope kaleido_;
  MaterialProjection projection_;
};

}  // namespace wook
