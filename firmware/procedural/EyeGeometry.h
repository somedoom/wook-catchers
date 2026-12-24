#pragma once

#include "Checkpoint.h"
#include "MaterialMotion.h"

namespace wook {

struct EyeState {
  double x=120,y=120,blink=0,focus=0,scatter=0;

  bool restore(CheckpointReader& reader) {
    x=reader.number(163);
    y=reader.number(149);
    blink=reader.number(1);
    focus=reader.number(1);
    return reader.good() && x>=77 && y>=91 && blink>=0 && focus>=0;
  }
};

struct EyeGeometry {
  double x,y,hole,height,focus,radius,width,time,scatter;
  bool slit,grains;

  EyeGeometry(const EyeState& pose,double time,uint8_t mode)
      : x(pose.x),y(pose.y),hole(mode==5?18+3*std::sin(time*1.7)+4*pose.focus:
          mode==16?8+2*std::sin(time*.9)+pose.focus*19+pose.blink*6:25+2*std::sin(time*.83)+pose.focus*9),
        height((mode==5?64:mode==16?93:85)*std::max(mode==16?.055:.035,(1-pose.blink)*(1-.12*(pose.y-120)/29))),
        focus(pose.focus),radius(mode==5?72:mode==16?106:87),width(mode==5?115:mode==16?126:118),
        time(time),scatter(pose.scatter),slit(mode==16),grains(mode==5) {}

  double innerRadius(double c,double s) const {
    if (!slit) return hole/radius;
    const double u=std::abs(c)*radius/(hole*1.125),v=std::abs(s)*radius/77;
    double z=2*v/(std::sqrt(u*u+4*v*v)+u);
    z-=(u*z*(12-z*z)-11*v*(1-z*z))/(u*(12-3*z*z)+22*v*z);
    return u>v?(1-z*z)/u:z*(12-z*z)/(11*v);
  }

  double sourceRadius(double q,double inner) const {
    const double u=std::min(1.0,std::max(0.0,(q-inner)/(1-inner)));
    return slit||grains?u:u*(1-(.42+focus*.31)*(1-u*u));
  }

  bool insidePupil(double dx,double dy) const {
    const double r=std::hypot(dx,dy);
    return r==0 || r<radius*innerRadius(dx/r,dy/r);
  }

  template<class Map>
  void input(double px,double py,const Map& mapped) const {
    const double u=px-x,v=py-y,r=std::hypot(u,v);
    const double c=r?u/r:1,s=r?v/r:0;
    const double d=120*std::min(.91,std::max(.16,sourceRadius(r/radius,innerRadius(c,s))));
    mapped(120+c*d,120+s*d);
  }

  template<class Stir>
  void wake(const EyeState& previous,const EyeState& pose,const Stir& stir) const {
    const double dx=pose.x-previous.x,dy=pose.y-previous.y,lid=pose.blink-previous.blink;
    const double pull=grains?1.2:slit?1.65:.84;
    if (std::abs(dx)+std::abs(dy)>.015) stir(pose.x,pose.y,dx*pull,dy*pull,2.8);
    if (std::abs(lid)<=.001) return;
    for (const double offset : {-72,-34,0,34,72}) {
      const double half=(slit?80:55)*(1-(offset/115)*(offset/115));
      const double y=half*(1-(pose.blink+previous.blink)*.5);
      const double push=std::max(-14.0,std::min(14.0,lid*half*(lid>0?.75:.40)));
      stir(120+offset,120-y,offset*lid*.08,push,1.56);
      stir(120+offset,120+y,offset*lid*.08,-push*.66,1.48);
    }
  }
};

}  // namespace wook
