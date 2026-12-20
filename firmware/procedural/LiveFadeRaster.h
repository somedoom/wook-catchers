#pragma once

#include "MaterialReplay.h"

namespace wook {

// The last display can be frozen while it is itself fading. Reconstruct it
// from the recorded procedural cue and composite it before clip overlap.
class LiveFadeRaster {
 public:
  void clear() { ready_=false; }

  void remember(const DisplayFade& fade,Rgba* buffer) {
    composite(fade,buffer);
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
    // The Canvas draw quantizes global alpha before blending its opaque layer.
    const uint32_t opacity=clampByte(255*(1-fade.progress));
    if (!opacity) return;
    if (!fade.expand || !fade.progress) {
      for (size_t i=0;i<frozen_.size();++i) pixels[i]=crossfade(pixels[i],frozen_[i],opacity/255.0);
      return;
    }

    // The transformed image samples at 1/256-pixel precision. Keep both
    // interpolation axes and opacity in the same calculation until the byte write.
    constexpr uint32_t one=256,total=255*one*one;
    const double pad=2.4*fade.progress,scale=displaySide/(displaySide+2*pad);
    std::array<int,displaySide> sample;
    for (int i=0;i<displaySide;++i)
      sample[i]=int(std::floor(one*((i+pad+.5)*scale-.5)+.5));

    const uint32_t behind=(255-opacity)*one*one;
    for (int y=0;y<displaySide;++y) {
      const int top=sample[y]/one,bottom=std::min(top+1,displaySide-1);
      const uint32_t dy=sample[y]%one;
      const auto* row0=frozen_.data()+top*displaySide;
      const auto* row1=frozen_.data()+bottom*displaySide;
      for (int x=0; x<displaySide; ++x) {
        const int left=sample[x]/one,right=std::min(left+1,displaySide-1);
        const uint32_t dx=sample[x]%one;
        auto& out=pixels[y*displaySide+x];
        const auto shade=[&](uint8_t Rgba::*channel) {
          const uint32_t a=(row0[left].*channel)*(one-dx)+(row0[right].*channel)*dx;
          const uint32_t b=(row1[left].*channel)*(one-dx)+(row1[right].*channel)*dx;
          const uint32_t blend=(out.*channel)*behind+opacity*(a*(one-dy)+b*dy);
          return static_cast<uint8_t>((blend+total/2)/total);
        };
        out={shade(&Rgba::r),shade(&Rgba::g),shade(&Rgba::b),255};
      }
    }
  }

  std::array<Rgba,displaySide*displaySide> frozen_;
  bool ready_=false;
};

} // namespace wook
