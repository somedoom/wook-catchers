#pragma once

#include "GelOptics.h"
#include "InkOptics.h"
#include "MaterialParticles.h"
#include "Pixels.h"

namespace wook {

// The height field keeps the same deposit order for ink, foil and foam.
// Foam lighting reads the adjacent rows of that shared field.
class PigmentOptics {
 public:
  PigmentOptics(const MaterialParticles& material,const uint32_t* colours,double time,uint8_t folds)
      : material_(material),colors_(colours),time_(time),folds_(folds) {
    if (material.foamCount()||material.mossCount()) rows_.reset(new(std::nothrow) std::array<Row,3>);
  }

  bool ready() const { return (material_.foamCount()==0&&material_.mossCount()==0) || bool(rows_); }

  void row(int y,Rgba* out,uint8_t* ids=nullptr,const InkPlume::Paint* ink=nullptr) const {
    std::fill_n(out,displaySide,Rgba{});
    if (y<=0||y>=displaySide-1) return;
    if (!ready()) return;
    if (rows_) {
      const auto& middle=field(y,ink);
      const auto& above=field(y-1,ink);
      const auto& below=field(y+1,ink);
      shade(middle,above,below,out,ids);
    } else {
      Row unlit;
      build(unlit,y,ink);
      shade(unlit,unlit,unlit,out,ids);
    }
  }

 private:
  struct Row {
    std::array<float,displaySide> height;
    std::array<uint32_t,displaySide> tint;
    std::array<uint8_t,displaySide> id;
    int y=-1;
  };

  const MaterialParticles& material_;
  const uint32_t* colors_;
  double time_;
  uint8_t folds_;
  std::unique_ptr<std::array<Row,3>> rows_;

  void shade(const Row& middle,const Row& above,const Row& below,Rgba* out,uint8_t* ids) const {
    const int y=middle.y;
    for (int x=1;x<displaySide-1;++x) {
      const auto h=middle.height[x];
      if (h<.016) continue;
      const auto color=middle.tint[x];
      const auto id=middle.id[x];
      if (id==5) out[x]=shadeInk(h,color,studioSoftbox(x,y));
      else if (id==17||id==10) {
        const double dx=(double(middle.height[x-1])-middle.height[x+1])*.66;
        const double dy=(double(above.height[x])-below.height[x])*.66;
        out[x]=shadeGel(x,y,h,dx,dy,time_,folds_,color,id==10);
      } else out[x]={uint8_t(color>>16),uint8_t(color>>8),uint8_t(color),clampByte(255*unit(double(h)/3.2))};
      if (ids) ids[x]=id;
    }
  }

  const Row& field(int y,const InkPlume::Paint* ink) const {
    auto& row=(*rows_)[y%rows_->size()];
    if (row.y!=y) build(row,y,ink);
    return row;
  }

  void build(Row& row,int y,const InkPlume::Paint* ink) const {
    row.y=y;
    if (ink) {
      std::copy_n(ink->height.data()+y*displaySide,displaySide,row.height.data());
      std::copy_n(ink->tints.data()+y*displaySide,displaySide,row.tint.data());
      std::copy_n(ink->ids.data()+y*displaySide,displaySide,row.id.data());
    } else {
      row.height.fill(0);
      row.tint.fill(0);
      row.id.fill(0);
    }
    for (size_t i=0;i<material_.size();++i) {
      const auto& b=material_.bodies()[i];
      if (b.material==4 && std::abs(b.y-y)<=b.r*5.2+3) flake(row,b,colors_[i]);
      if (b.material==17) foamFilm(row,b,colors_[i]);
      if (b.material==10) mossGel(row,b,material_.moss(b),colors_[i]);
    }
  }

  static void deposit(Row& row,int x,double bump,uint32_t tint,uint8_t id) {
    const double old=row.height[x];
    row.height[x]=std::max(old,bump);
    if (!old || bump>old*.42) {
      row.tint[x]=tint;
      row.id[x]=id;
    }
  }

  void flake(Row& row,const Particle& b,uint32_t tint) const {
    const bool strip=b.phase<tau*.32;
    const double face=.38+.62*std::abs(std::cos(b.foil.angle+b.phase));
    const double width=strip?std::max(.56,b.r*.22):std::max(.75,b.r*face);
    const double length=strip?b.r*1.52:b.r;
    const auto place=[&](double x,double y,double r,double depth,double a,double aspect,bool cut,double offset) {
      const double rx=r*aspect,ry=r/aspect,reach=std::max(rx,ry)+1;
      if (row.y<std::floor(y-reach)||row.y>std::ceil(y+reach)) return;
      const int lo=std::max(0,int(std::floor(x-reach))),hi=std::min(displaySide-1,int(std::ceil(x+reach)));
      if (lo>hi) return;
      const double c=std::cos(a),s=std::sin(a),oy=row.y-y;
      const uint32_t color=foil(b,material_.time(),offset,tint,cut);
      for (int px=lo;px<=hi;++px) {
        const double ox=px-x,u=(ox*c+oy*s)/rx,v=(oy*c-ox*s)/ry;
        const double shoulder=cut?std::min(rx*(1-std::abs(u)),ry*(1-std::abs(v))):
          (.8660254-std::max(std::abs(u),.5*std::abs(u)+.8660254*std::abs(v)))*std::min(rx,ry);
        const double bump=unit(shoulder+.5)*depth;
        if (bump>0) deposit(row,px,bump,color,4);
      }
    };
    place(b.x,b.y,std::sqrt(length*width),4,b.foil.angle,std::sqrt(length/width),strip,0);
    for (int j=1;j<=4;++j) {
      const double angle=b.phase+j*2.4+b.foil.angle*.32,d=b.r*(1.4+j*.68);
      const bool sliver=j==1||j==4;
      place(b.x+d*std::cos(angle),b.y+d*std::sin(angle),std::max(.72,b.r*(sliver?.44:.31)),
            4*.82,b.foil.angle+j*1.7,sliver?2.2:1,sliver,j*2.1);
    }
  }

  static void foamFilm(Row& row,const Particle& b,uint32_t tint) {
    const auto& foam=b.foam;
    const double r=b.r*(.58+.47*(1-std::exp(-foam.age*3))+.23*(1-foam.warmth));
    const double rx=r*foam.aspect,ry=r/foam.aspect,reach=std::max(rx,ry);
    if (row.y<std::floor(b.y-reach)||row.y>std::ceil(b.y+reach)) return;
    const int lo=std::max(0,int(std::floor(b.x-reach))),hi=std::min(displaySide-1,int(std::ceil(b.x+reach)));
    const double c=std::cos(double(foam.angle)),s=std::sin(double(foam.angle)),oy=row.y-b.y;
    const double depth=5*std::min(1.0,foam.warmth*2.5);
    for (int x=lo;x<=hi;++x) {
      const double ox=x-b.x,u=(ox*c+oy*s)/rx,v=(oy*c-ox*s)/ry,r2=u*u+v*v;
      if (r2>=1) continue;
      const double rim=std::sqrt(r2)-.89,capX=u+.3,capY=v+.50;
      const double bump=.051*(1-r2)+.76*std::exp(-(rim*rim)/.007)+.41*std::exp(-(capX*capX+capY*capY)/.024);
      if (depth>0) deposit(row,x,bump*depth,tint,17);
    }
  }

  static void mossGel(Row& row,const Particle& b,const MossState& moss,uint32_t tint) {
    const double r=b.r*3.36*(.68+.35*(1-std::exp(-moss.age*2)));
    const double aspect=1.13+.43*moss.squash,a=moss.squash*.2,rx=r*aspect,ry=r/aspect;
    const double reach=std::max(rx,ry);
    if (row.y<std::floor(moss.ay-reach)||row.y>std::ceil(moss.ay+reach)) return;
    const int lo=std::max(0,int(std::floor(moss.ax-reach))),hi=std::min(displaySide-1,int(std::ceil(moss.ax+reach)));
    const double c=std::cos(a),s=std::sin(a),oy=row.y-moss.ay;
    for (int x=lo;x<=hi;++x) {
      const double ox=x-moss.ax,u=(ox*c+oy*s)/rx,v=(oy*c-ox*s)/ry,r2=u*u+v*v;
      if (r2>=1) continue;
      const double bump=5*(1-r2)*(1-r2),old=row.height[x];
      const uint8_t id=row.id[x];
      if (id==10) row.height[x]=old+bump*(1-old/7.5);
      else row.height[x]=std::max(bump,old);
      if (old && (id==5 || (id==10&&(tint||row.tint[x])))) {
        const auto previous=row.tint[x]?row.tint[x]:id==5?0x19c56f5:0x141cca0;
        row.tint[x]=mixTint(previous,tint?tint:0x141cca0,bump/(old+bump));
      } else if (!old||bump>old*.42) row.tint[x]=tint;
      if (!old||bump>old*.42) row.id[x]=10;
    }
  }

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
    const double gain=tint?.55+.52*sheen+.44*glint:.68+.48*sheen+.55*glint+.53*back;
    const double white=std::pow(glint,6)*(tint?48:34);
    const auto channel=[&](int shift) {
      return uint32_t(std::min(255.0,std::floor(((color>>shift)&255)*gain+white+.5)));
    };
    return 0x1000000|(channel(16)<<16)|(channel(8)<<8)|channel(0);
  }
};

}  // namespace wook
