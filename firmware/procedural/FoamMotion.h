#pragma once

#include "MaterialMotion.h"

namespace wook {

struct FoamState {
  double age,warmth;
  float angle,aspect;
};

template<class Body,class Release>
bool moveFoam(Body& b,double time,const Release& release) {
  auto& foam=b.foam;
  foam.age+=materialStep;
  const double crest=std::max(0.0,std::sin(b.phase));
  foam.warmth-=materialStep*(.045+.19*crest*crest*crest*crest);
  if (foam.warmth<.12) release(b);
  const double force=11*std::sin(time*.7+b.phase*.4+b.y*.04);
  const double drag=std::exp(-2.1*materialStep);
  b.vx=std::max(-135.0,std::min(135.0,(b.vx+force*materialStep)*drag));
  b.vy=std::max(-135.0,std::min(135.0,(b.vy-17*materialStep)*drag));
  b.x+=b.vx*materialStep;
  b.y+=b.vy*materialStep;
  return foam.warmth>.12;
}

template<class Body>
void contactFoam(Body& a,Body& b,double dx,double dy,double distance) {
  const double reach=a.r+b.r;
  if (distance>reach*1.48) return;
  const double nx=distance?dx/distance:1,ny=distance?dy/distance:0;
  if (distance>reach*.9) {
    const double tension=(1.48-distance/reach)*.65;
    a.vx+=nx*tension;a.vy+=ny*tension;
    b.vx-=nx*tension;b.vy-=ny*tension;
    return;
  }
  const double overlap=reach*.73-distance;
  if (overlap<=0) return;
  const double share=b.r*b.r/(a.r*a.r+b.r*b.r),push=overlap*.22;
  a.x-=nx*push*share;a.y-=ny*push*share;
  b.x+=nx*push*(1-share);b.y+=ny*push*(1-share);
  const double impulse=std::min(0.0,(b.vx-a.vx)*nx+(b.vy-a.vy)*ny);
  a.vx+=nx*impulse*share;a.vy+=ny*impulse*share;
  b.vx-=nx*impulse*(1-share);b.vy-=ny*impulse*(1-share);
}

}  // namespace wook
