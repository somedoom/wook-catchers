#pragma once

#include "Checkpoint.h"
#include "MaterialMotion.h"

namespace wook {

struct EyeState {
  double x=120,y=120,blink=0,focus=0;

  bool restore(CheckpointReader& reader) {
    x=reader.number(163);
    y=reader.number(149);
    blink=reader.number(1);
    focus=reader.number(1);
    return reader.good() && x>=77 && y>=91 && blink>=0 && focus>=0;
  }
};

struct GlassEye {
  static constexpr int radius=87,width=118;
  double x,y,hole,height,focus;

  GlassEye(const EyeState& pose,double time)
      : x(pose.x),y(pose.y),hole(25+2*std::sin(time*.83)+pose.focus*9),
        height(85*std::max(.035,(1-pose.blink)*(1-.12*(pose.y-120)/29))),focus(pose.focus) {}

  double sourceRadius(double q) const {
    const double inner=hole/radius;
    const double u=std::min(1.0,std::max(0.0,(q-inner)/(1-inner)));
    return u*(1-(.42+focus*.31)*(1-u*u));
  }

  template<class Map>
  void input(double px,double py,const Map& mapped) const {
    const double u=px-x,v=py-y,r=std::hypot(u,v);
    const double d=120*std::min(.91,std::max(.16,sourceRadius(r/radius)));
    mapped(120+(r?u/r:1)*d,120+(r?v/r:0)*d);
  }

  template<class Stir>
  void wake(const EyeState& previous,const EyeState& pose,const Stir& stir) const {
    const double dx=pose.x-previous.x,dy=pose.y-previous.y,lid=pose.blink-previous.blink;
    if (std::abs(dx)+std::abs(dy)>.015) stir(pose.x,pose.y,dx*.84,dy*.84,2.8);
    if (std::abs(lid)<=.001) return;
    for (const double offset : {-72,-34,0,34,72}) {
      const double half=55*(1-(offset/115)*(offset/115));
      const double y=half*(1-(pose.blink+previous.blink)*.5);
      const double push=std::max(-14.0,std::min(14.0,lid*half*(lid>0?.75:.40)));
      stir(120+offset,120-y,offset*lid*.08,push,1.56);
      stir(120+offset,120+y,offset*lid*.08,-push*.66,1.48);
    }
  }
};

}  // namespace wook
