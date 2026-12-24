#pragma once

#include "MaterialMotion.h"

namespace wook {

struct PlasmaState {
  static constexpr uint16_t noPole=65535;
  static constexpr uint16_t noTarget=65535;
  double ax,ay,age,size,power,focusX,focusY,density,warmth;
  double arcX=0,arcY=0,arcDistance=0;
  uint16_t arcTarget=noTarget;
  uint16_t previous=noPole;
  bool hasArc=false,filmArc=false;

  void aim(double x,double y,double strength) {
    power=std::max(power,strength);
    focusX=x;
    focusY=y;
  }
};

template<class Body>
void movePlasma(Body& b,PlasmaState& pole,double time) {
  const double dt=materialStep;
  pole.age+=dt;
  pole.power*=std::exp(-dt*2.7);
  const double fx=(pole.ax-b.x)*6+34*std::sin(time*2.2+b.phase);
  const double fy=(pole.ay-b.y)*6+27*std::cos(time*1.6+b.phase);
  const double drag=std::exp(-3.1*dt);
  const auto limit=[](double v){return std::max(-135.0,std::min(135.0,v));};
  b.vx=limit((b.vx+fx*dt)*drag);
  b.vy=limit((b.vy+fy*dt)*drag);
  b.x+=b.vx*dt;
  b.y+=b.vy*dt;
}

}  // namespace wook
