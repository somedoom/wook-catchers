#pragma once

#include "SoapOptics.h"

namespace wook {

inline Rgba shadeGel(int x,int y,double height,double dx,double dy,double time,uint8_t folds,uint32_t tint,bool moss) {
  const double n=1/std::sqrt(1+dx*dx+dy*dy),nx=dx*n,ny=dy*n;
  const double angle=static_cast<float>(std::atan2(y-120,x-120));
  const double radius=static_cast<float>(std::hypot(y-120,x-120));
  const double folded=std::abs(std::cos(angle*folds*.5+.33*std::sin(radius*.06-time*.22)));
  const double inner=.5+.5*std::cos(radius*.10-folded*1.1+height*.38+time*.25);
  const double caustic=std::pow(inner,7),light=unit(-nx*.51-ny*.65+n*.57);
  const double shine=std::pow(std::max(0.0,-nx*.37-ny*.49+n*.79),27)+
                     .58*std::pow(std::max(0.0,nx*.64+ny*.35+n*.66),41);
  const auto coordinate=[](double value){return std::max(0,std::min(239,int(std::floor(value+.5))));};
  const auto near=studioSoftbox(coordinate(x-nx*13+height*.16*std::cos(angle*2)),
                                coordinate(y-ny*13+height*.14*std::sin(angle*2)));
  const auto far=studioSoftbox(coordinate(120+std::cos(folded*.85+time*.04)*radius*.73+nx*15),
                               coordinate(120+std::sin(folded*2.8)*radius*.73+ny*19));
  const double glass=moss?.16:.38+.13*n,fresnel=(1-n)*(1-n);
  const double shineEnergy=moss?shine*.46*184+caustic*13+fresnel*24:
                                shine*1.07*196+caustic*(17+13*fresnel)+17+(1-n)*92;
  const auto channel=[&](int base,int shift,uint8_t a,uint8_t b) {
    const double refraction=a*(.6+.4*inner)+b*(.4-.4*inner);
    const double pigment=tint?(tint>>shift&255)*(.27+.77*light+.18*caustic):base*(moss?.19+.73*light+.12*caustic:.56+.44*light);
    return clampByte(pigment*(1-glass)+refraction*glass+shineEnergy);
  };
  return {channel(moss?10:78,16,near.r,far.r),channel(moss?158:218,8,near.g,far.g),
          channel(moss?113:208,0,near.b,far.b),clampByte(255*unit(height*(moss?1.65:.48)))};
}

}  // namespace wook
