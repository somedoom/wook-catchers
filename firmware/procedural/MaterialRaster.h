#pragma once

#include "MaterialDisplay.h"

namespace wook {

// Adapter for simulators with enough memory for a complete pigment plane.
// The embedded renderer can continue to supply source pixels from scanlines.
inline void drawRaster(MaterialDisplay& optics,Rgba* output,Rgba* pigment) {
  if (optics.usesProjection()) {
    for (int y=0; y<displaySide; ++y) optics.materialRow(y,pigment+y*displaySide);
    const auto read=[&](int x,int y){return throughCanvas(pigment[y*displaySide+x]);};
    optics.profile(read);
    for (int y=0; y<displaySide; ++y) optics.projectedRow(y,output+y*displaySide,read);
    return;
  }
  Rgba upper[displaySide],lower[displaySide];
  for (int y=0; y<displaySide; ++y) {
    if (optics.usesMirror()) optics.mirrorRow(y,output+y*displaySide,upper,lower);
    else optics.freeRow(y,output+y*displaySide);
  }
}

inline void rasterResponse(MaterialDisplay& optics,Rgba* scratch,MaterialResponseMap& map) {
  for (int y=0; y<displaySide; ++y) optics.responseRow(y,scratch+y*displaySide);
  const auto read=[&](int x,int y){return throughCanvas(scratch[y*displaySide+x]);};
  optics.responseProfile(read);
  map.record([&](int x,int y){return optics.responseAt(x,y,read);});
}

} // namespace wook
