#pragma once

#include "MaterialMotion.h"

namespace wook {

struct LavaState { double warmth, travelX, travelY; };

template<class Body>
void moveLava(Body& b,double time,bool lamp) {
  const double dt=materialStep;
  const double heater=std::max(0.0,std::min(1.0,(b.y-83)/110));
  const double target=lamp?heater:.12+.15*heater;
  const double exchange=lamp?.35+1.12*std::abs(b.y-120)/120:.21;
  auto& lava=b.lava;
  lava.warmth+=(target-lava.warmth)*(1-std::exp(-dt*exchange));
  const double hot=lava.warmth,cool=1-hot,wobble=std::sin(time*.84+.04*b.y+b.phase);
  const double drag=lamp?1.14:2.12+6.4*cool*cool*cool;
  const double lift=lamp?(.52-hot)*242+16*std::cos(b.phase):13+33*hot;
  const double sway=lamp?24*wobble+32*std::sin(b.x*.088+time*.65):14*hot*std::sin(time*.58+.042*b.y);
  const double decay=std::exp(-drag*dt);
  b.vx=(b.vx+sway*dt)*decay;
  b.vy=(b.vy+lift*dt)*decay;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  lava.travelX+=(b.vx-lava.travelX*.44)*dt;
  lava.travelY+=(b.vy-lava.travelY*.44)*dt;
}

template<class Body>
void joinLava(Body& a,Body& b,double dx,double dy,double distance,bool lamp) {
  const double width=a.r+b.r,q=distance/width;
  if (q>1.66||!distance) return;
  const double share=b.r*b.r/(a.r*a.r+b.r*b.r),weight=1-q/1.66;
  const double shear=std::hypot(a.vx-b.vx,a.vy-b.vy);
  const double heat=(a.lava.warmth+b.lava.warmth)*.5,tension=lamp?62:165;
  const double cohesion=weight*(q-.81)*(q<.81?1080:tension)/(1+shear*.015);
  const double viscosity=weight*(lamp?4:7+10*(1-heat))/(1+shear*.022);
  const double jx=materialStep*(dx/distance*cohesion+(b.vx-a.vx)*viscosity);
  const double jy=materialStep*(dy/distance*cohesion+(b.vy-a.vy)*viscosity);
  a.vx+=jx*share;a.vy+=jy*share;
  b.vx-=jx*(1-share);b.vy-=jy*(1-share);
  const double transfer=materialStep*1.48*weight*(b.lava.warmth-a.lava.warmth);
  a.lava.warmth+=transfer*share;b.lava.warmth-=transfer*(1-share);
  if (q<.61) {
    const double separate=(.61-q)*width*.46/distance;
    a.x-=dx*separate*share;a.y-=dy*separate*share;
    b.x+=dx*separate*(1-share);b.y+=dy*separate*(1-share);
  }
}

} // namespace wook
