#pragma once

#include "MaterialRaster.h"

namespace wook {

// The last display can be frozen while it is itself fading. Reconstruct it
// from the recorded procedural cue and composite it before clip overlap.
class LiveFadeRaster {
 public:
  void clear() { ready_=false; }

  void remember(const MaterialReplay* scene,Rgba* buffer,Rgba* scratch) {
    if (!scene) { clear();return; }
    MaterialDisplay optics(*scene);
    drawRaster(optics,buffer,scratch);
    composite(scene->displayFade(),buffer);
    std::copy_n(buffer,frozen_.size(),frozen_.data());
    ready_=true;
  }

  void blend(const DisplayFade& fade,Rgba* pixels) const {
    // If a sampled frame also becomes the next frozen display, it has
    // already been composed against the previous source in remember().
    if (fade.frozenHere&&ready_) std::copy(frozen_.begin(),frozen_.end(),pixels);
    else composite(fade,pixels);
  }

 private:
  void composite(const DisplayFade& fade,Rgba* pixels) const {
    if (!ready_||fade.progress>=1) return;
    const double opacity=1-fade.progress;
    const double pad=fade.expand?2.4*fade.progress:0;
    const double scale=displaySide/(displaySide+2*pad);
    for (int y=0; y<displaySide; ++y) {
      const double sy=(y+pad+.5)*scale-.5;
      const int top=std::floor(sy),bottom=std::min(top+1,displaySide-1);
      const auto* row0=frozen_.data()+top*displaySide;
      const auto* row1=frozen_.data()+bottom*displaySide;
      for (int x=0; x<displaySide; ++x) {
        const double sx=(x+pad+.5)*scale-.5;
        const int left=std::floor(sx),right=std::min(left+1,displaySide-1);
        const auto upper=crossfade(row0[left],row0[right],sx-left);
        const auto lower=crossfade(row1[left],row1[right],sx-left);
        auto& out=pixels[y*displaySide+x];
        out=crossfade(out,crossfade(upper,lower,sy-top),opacity);
      }
    }
  }

  std::array<Rgba,displaySide*displaySide> frozen_;
  bool ready_=false;
};

} // namespace wook
