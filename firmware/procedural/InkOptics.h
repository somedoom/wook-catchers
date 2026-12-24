#pragma once

#include "Pixels.h"

namespace wook {

inline Rgba shadeInk(double height,uint32_t tint,Rgba backdrop) {
  if (height<.016) return {};
  const double transmission=std::exp(-height*.59);
  const uint8_t alpha=clampByte(255*(1-std::exp(-height*1.48)));
  if (tint) {
    const auto channel=[&](unsigned shift,uint8_t room) {
      return clampByte((tint>>shift&255)*(.50+.50*transmission)+transmission*20+room*.045);
    };
    return {channel(16,backdrop.r),channel(8,backdrop.g),channel(0,backdrop.b),alpha};
  }
  return {clampByte(66+133*transmission+backdrop.r*.075),
          clampByte(35+112*transmission+backdrop.g*.065),
          clampByte(147+103*transmission+backdrop.b*.075),alpha};
}

}  // namespace wook
