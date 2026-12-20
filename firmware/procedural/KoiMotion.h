#pragma once

#include "MaterialMotion.h"
#include <array>

namespace wook {

struct KoiState {
  double ax=0,ay=0,age=0,angle=0,size=1,beat=0,speed=24,turn=0,schoolX=0,schoolY=0;
  uint32_t markings=0;
  uint8_t coat=255;
  bool wrap=false;
};

struct KoiDeck {
  static constexpr uint8_t count=16,none=255;
  std::array<uint8_t,count> coats{};
  uint8_t size=0,last=none;

  uint8_t next(MaterialRandom& random) {
    if (!size) {
      for (uint8_t i=0;i<count;++i) coats[i]=i;
      for (int i=count-1;i>0;--i) std::swap(coats[i],coats[int(random.next()*(i+1))]);
      if (coats.back()==last) std::rotate(coats.rbegin(),coats.rbegin()+1,coats.rend());
      size=count;
    }
    return last=coats[--size];
  }

  template<class Reader>
  bool restore(Reader& reader) {
    size=reader.byte();
    last=reader.byte();
    if (size>=count || (last>=count && (size || last!=none))) return false;
    uint32_t seen=last==none?0:1u<<last;
    for (int i=0;i<size;++i) {
      const auto id=reader.byte();
      if (id>=count || (seen&(1u<<id))) return false;
      seen|=1u<<id;
      coats[i]=id;
    }
    return reader.good();
  }
};

template<class Fish>
void schoolKoi(const Fish& a,const Fish& b,KoiState& first,KoiState& second,double dx,double dy,double d) {
  if (d>=48) return;
  const double gain=(1-d/48)*.38,pull=(d-a.r-b.r)*.046;
  const double x=(b.vx-a.vx+dx*pull)*gain,y=(b.vy-a.vy+dy*pull)*gain;
  first.schoolX+=x;first.schoolY+=y;second.schoolX-=x;second.schoolY-=y;
}

template<class Fish>
void moveKoi(Fish& b,KoiState& koi) {
  koi.age+=materialStep;
  const double x=b.x-120,y=b.y-120;
  const double distance=std::hypot(x,y);
  const double r=distance?distance:1;
  const double approach=std::max(0.0,std::min(1.0,(r+b.r-81)/31));
  const int side=x*std::sin(koi.angle)-y*std::cos(koi.angle)>=0?1:-1;
  const double drift=.38*std::sin(koi.age*1.6+b.phase)+.28*std::sin(koi.age*.75+b.phase*3);
  const double cruise=koi.speed*(1+.26*std::cos(koi.beat*.5));
  double vx=cruise*std::cos(koi.angle+drift)+koi.schoolX+.34*b.vx;
  double vy=cruise*std::sin(koi.angle+drift)+koi.schoolY+.34*b.vy;
  koi.schoolX=koi.schoolY=0;
  const double steer=approach*std::max(0.0,(vx*x+vy*y)/r+18);
  vx-=steer*(1.55*x+.78*side*y)/r;
  vy-=steer*(1.55*y-.78*side*x)/r;
  const double error=std::atan2(vy,vx)-koi.angle;
  const double turn=std::max(-5.0,std::min(5.0,std::atan2(std::sin(error),std::cos(error))*5));
  constexpr double dt=materialStep;
  koi.turn+=(turn-koi.turn)*(1-std::exp(-dt*8));
  koi.angle+=koi.turn*dt;
  koi.beat+=dt*(6.3+.13*std::hypot(b.vx,b.vy)+.5*std::abs(koi.turn));
  const double gain=1-std::exp(-dt*3.1);
  b.vx=std::max(-135.0,std::min(135.0,b.vx+(cruise*std::cos(koi.angle)-b.vx)*gain));
  b.vy=std::max(-135.0,std::min(135.0,b.vy+(cruise*std::sin(koi.angle)-b.vy)*gain));
  b.x+=b.vx*dt;b.y+=b.vy*dt;
}

}  // namespace wook
