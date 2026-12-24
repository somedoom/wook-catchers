#pragma once

#include "MaterialMotion.h"

namespace wook {

struct MossState {
  double ax,ay,age,size,reach,lean,press,squash,rate,charge;
  bool capsule;
};

template<class Body>
void moveMoss(Body& b,MossState& moss,double time) {
  const double dt=materialStep;
  moss.age+=dt;
  moss.press*=std::exp(-dt*4);
  moss.rate+=(115*(moss.press-moss.squash)-10*moss.rate)*dt;
  moss.squash+=moss.rate*dt;
  moss.charge*=std::exp(-dt*3);
  const double growth=(1-std::exp(-moss.age*2.45))*(1-.72*moss.squash);
  const double sway=std::sin(time*1.8+b.phase)+.8*std::sin(time*1.4+moss.ax*.056);
  const double fx=(moss.ax+(moss.lean+2.7*moss.size*sway)*growth-b.x)*43;
  const double fy=(moss.ay-growth*moss.reach-b.y)*43;
  const double drag=std::exp(-4.2*dt);
  const auto limit=[](double velocity){return std::max(-135.0,std::min(135.0,velocity));};
  b.vx=limit((b.vx+fx*dt)*drag);
  b.vy=limit((b.vy+fy*dt)*drag);
  b.x+=b.vx*dt;
  b.y+=b.vy*dt;
}

}  // namespace wook
