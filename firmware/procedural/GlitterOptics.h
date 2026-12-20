#pragma once

#include "InkOptics.h"
#include "MaterialParticles.h"
#include "SoapOptics.h"
#include "Pixels.h"

namespace wook {

// Studio's foil has one color per cut. Each of the four nearby fine cuts
// shares the motion of its parent flake, and has an independent reflection.
class GlitterOptics {
 public:
  GlitterOptics(const MaterialParticles& material,const uint32_t* colours)
      : material_(material),colors_(colours) {}

  void row(int y,Rgba* out,uint8_t* ids=nullptr,const InkPlume::Paint* ink=nullptr) const {
    std::fill_n(out,displaySide,Rgba{});
    if (y<=0||y>=displaySide-1) return;
    float heights[displaySide]{};
    uint32_t hues[displaySide]{};
    uint8_t materials[displaySide];
    if (ink) {
      std::copy_n(ink->height.data()+y*displaySide,displaySide,heights);
      std::copy_n(ink->tints.data()+y*displaySide,displaySide,hues);
      std::copy_n(ink->ids.data()+y*displaySide,displaySide,materials);
    } else std::fill_n(materials,displaySide,4);
    for (size_t i=0; i<material_.size(); ++i) {
      const auto& b=material_.bodies()[i];
      if (b.material!=4||std::abs(b.y-y)>b.r*5.2+3) continue;
      const bool strip=b.phase<tau*.32;
      const double face=.38+.62*std::abs(std::cos(b.foil.angle+b.phase));
      const double width=strip?std::max(.56,b.r*.22):std::max(.75,b.r*face);
      const double length=strip?b.r*1.52:b.r;
      const auto place=[&](double x,double py,double r,double depth,double a,double aspect,bool cut,double offset) {
        const double rx=r*aspect,ry=r/aspect,reach=std::max(rx,ry)+1;
        if (y<std::floor(py-reach)||y>std::ceil(py+reach)) return;
        const int lo=std::max(1,int(std::floor(x-reach))),hi=std::min(displaySide-2,int(std::ceil(x+reach)));
        if (lo>hi) return;
        const double c=std::cos(a),s=std::sin(a),oy=y-py;
        const uint32_t color=foil(b,material_.time(),offset,colors_[i],cut);
        for (int px=lo; px<=hi; ++px) {
          const double ox=px-x,u=(ox*c+oy*s)/rx,v=(oy*c-ox*s)/ry;
          const double shoulder=cut?std::min(rx*(1-std::abs(u)),ry*(1-std::abs(v))):
            (.8660254-std::max(std::abs(u),.5*std::abs(u)+.8660254*std::abs(v)))*std::min(rx,ry);
          const double bump=unit(shoulder+.5)*depth;
          if (bump<=0) continue;
          const double old=heights[px];
          heights[px]=std::max(old,bump);
          if (!old||bump>old*.42) { hues[px]=color;materials[px]=4; }
        }
      };
      place(b.x,b.y,std::sqrt(length*width),4,b.foil.angle,std::sqrt(length/width),strip,0);
      for (int j=1; j<=4; ++j) {
        const double angle=b.phase+j*2.4+b.foil.angle*.32,d=b.r*(1.4+j*.68);
        const bool sliver=j==1||j==4;
        place(b.x+d*std::cos(angle),b.y+d*std::sin(angle),std::max(.72,b.r*(sliver?.44:.31)),
              4*.82,b.foil.angle+j*1.7,sliver?2.2:1,sliver,j*2.1);
      }
    }
    for (int x=1; x<displaySide-1; ++x) {
      const auto h=heights[x];
      if (h<.016) continue;
      const auto color=hues[x];
      if (materials[x]==5) out[x]=shadeInk(h,color,studioSoftbox(x,y));
      else out[x]={uint8_t(color>>16),uint8_t(color>>8),uint8_t(color),clampByte(255*unit(double(h)/3.2))};
      if (ids) ids[x]=materials[x];
    }
  }

 private:
  const MaterialParticles& material_;
  const uint32_t* colors_;

  static double unit(double x) { return std::min(1.0,std::max(0.0,x)); }

  static uint32_t mixTint(uint32_t a,uint32_t b,double t) {
    uint32_t result=0x1000000;
    for (int shift=0; shift<=16; shift+=8) {
      const double x=(a>>shift)&255,y=(b>>shift)&255;
      result|=uint32_t(std::floor(x+(y-x)*t+.5))<<shift;
    }
    return result;
  }

  static uint32_t foil(const Particle& b,double clock,double offset,uint32_t tint,bool strip) {
    static constexpr uint32_t spectrum[]={0x00ecfa,0x007bff,0x363aff,0x962aff,0xff19ad,
      0xff0510,0xff1c03,0xff4300,0xff7804,0xffb41c,0xfaff25,0x63ff03,0x00ff58,0x00ffb7,0x00eaff};
    const double tilt=b.foil.angle+b.phase+offset,sweep=clock*1.65+b.x*.026+b.y*.014;
    const double light=.95*std::sin(sweep)+.32*std::sin(3*sweep),delta=tilt-light;
    const double glint=std::pow(std::max(0.0,std::cos(delta)),7);
    const double back=std::pow(std::max(0.0,-std::sin(delta)),6);
    const double sheen=.5+.5*std::cos(delta);
    uint32_t color=tint;
    if (!color) {
      const double band=std::fmod(15*(1+(b.phase*7+offset)/tau)+3.5*std::sin(delta),15.0);
      const int index=std::floor(band);
      const uint32_t rainbow=mixTint(spectrum[index],spectrum[(index+1)%15],band-index);
      const uint32_t base=mixTint(0x164cba,0x00e6dd,.5+.5*std::sin(b.phase*3+offset));
      const double warm=strip?std::pow(std::max(0.0,std::cos(delta-.65)),4):0;
      const uint32_t fire=mixTint(0xff0326,0xff8a00,.5+.5*std::sin(2*delta+b.phase));
      const uint32_t reverse=mixTint(0x1421ff,0x20ff09,.5+.5*std::sin(3*delta+b.phase+offset));
      const uint32_t face=mixTint(base,rainbow,.08+.56*sheen+.36*glint);
      color=mixTint(mixTint(face,reverse,.92*back),fire,warm);
    }
    const double gain=tint?.55+.52*sheen+.44*glint:.71+.58*sheen+.38*glint+.46*back;
    const double white=std::pow(glint,6)*(tint?48:16);
    const auto channel=[&](int shift) {
      return uint32_t(std::min(255.0,std::floor(((color>>shift)&255)*gain+white+.5)));
    };
    return 0x1000000|(channel(16)<<16)|(channel(8)<<8)|channel(0);
  }
};

}  // namespace wook
