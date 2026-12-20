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

inline TouchResponse rasterResponse(MaterialDisplay& optics,Rgba* scratch,MaterialResponseMap& map,
                                    bool allowUniform=false) {
  int first=-1;
  bool mixed=false;
  for (int y=0; y<displaySide; ++y) {
    uint8_t ids[displaySide];
    auto* row=scratch+y*displaySide;
    optics.responseRow(y,row,ids);
    if (allowUniform&&!mixed) {
      for (int x=0; x<displaySide; ++x) {
        if (!row[x].a) continue;
        if (first<0) first=ids[x];
        else if (first!=ids[x]) { mixed=true;break; }
      }
    }
  }
  TouchResponse response;
  if (allowUniform&&!mixed) {
    response.uniform=responseTraits(first);
    return response;
  }
  const auto read=[&](int x,int y){return throughCanvas(scratch[y*displaySide+x]);};
  optics.responseProfile(read);
  map.record([&](int x,int y){return optics.responseAt(x,y,read);});
  response.map=&map;
  return response;
}

} // namespace wook
