#pragma once

#include "Checkpoint.h"
#include "MaterialMotion.h"

namespace wook {

// Studio transports pigment through an analytic Lamb–Oseen current. Its
// decorative tracer layer is separate from the material render in Paint Desk.
class Vortex {
 public:
  bool restore(CheckpointReader& reader) {
    x_=reader.number(240);
    y_=reader.number(240);
    spin_=reader.number(2.7);
    drive_=reader.number(2.7);
    pull_=reader.number(1);
    const auto moving=reader.byte();
    moving_=moving!=0;
    return reader.good() && std::hypot(x_-120,y_-120)<=78.000001 && pull_>=0 && moving<=1;
  }

  void begin(double x,double y) { moving_=std::hypot(x-x_,y-y_)<16; }

  void drag(double x,double y,double dx,double dy) {
    pull_=std::min(1.0,pull_+std::hypot(dx,dy)*.022);
    if (moving_) {
      const double extent=std::hypot(x-120,y-120);
      const double scale=std::min(1.0,78/std::max(1.0,extent));
      x_=120+(x-120)*scale;
      y_=120+(y-120)*scale;
    } else {
      const double u=x-x_,v=y-y_;
      drive_=std::max(-2.7,std::min(2.7,drive_+(u*dy-v*dx)/std::max(36.0,std::hypot(u,v))*.034));
    }
  }

  void step() {
    spin_+=(drive_-spin_)*(1-std::exp(-materialStep*6));
    drive_+=((drive_<0?-.94:.94)-drive_)*(1-std::exp(-materialStep*.35));
    pull_*=std::exp(-materialStep*1.1);
  }

  MaterialVelocity sample(double px,double py) const {
    const double x=px-x_,y=py-y_;
    const double r=std::hypot(x,y),q=(r/55)*(r/55);
    const double omega=spin_*3.35*(q<1e-6?1:-std::expm1(-q)/q);
    const double sink=-.38*pull_*std::abs(spin_)*(r-17)/std::max(12.0,r);
    double fx=-y*omega+x*sink,fy=x*omega+y*sink;
    const double bx=px-120,by=py-120,edge=std::hypot(bx,by);
    if (edge>108) {
      const double outward=std::max(0.0,(fx*bx+fy*by)/(edge*edge))*std::min(1.0,(edge-108)/10);
      fx-=bx*outward;
      fy-=by*outward;
    }
    return {fx,fy,true};
  }

  template<class Body>
  void push(Body& body,double response) const {
    const auto target=sample(body.x,body.y);
    const double x=body.x-x_,y=body.y-y_;
    const double turn=std::max(-8.0,std::min(8.0,(x*body.vy-y*body.vx)/std::max(196.0,x*x+y*y)))
                      *materialStep*.91;
    const double c=std::cos(turn),s=std::sin(turn);
    const double vx=body.vx*c-body.vy*s,vy=body.vy*c+body.vx*s;
    const double gain=1-std::exp(-response*materialStep);
    body.vx=vx+(target.x-vx)*gain;
    body.vy=vy+(target.y-vy)*gain;
  }

 private:
  double x_=120,y_=120,spin_=1,drive_=1,pull_=0;
  bool moving_=false;
};

}  // namespace wook
