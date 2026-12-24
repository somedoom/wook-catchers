#pragma once

#include "MaterialMotion.h"
#include "Pixels.h"

namespace wook {

// The source silhouette controls the scale and depth of the crystal facets.
struct PaintFootprint {
  double x=119.5,y=119.5,width=3,height=3,density=0,reach=0;

  void set(int left,int right,int top,int bottom,double area) {
    x=(left+right)*.5;y=(top+bottom)*.5;
    width=std::max(3,right-left+2);
    height=std::max(3,bottom-top+2);
    density=area/(width*height);
    reach=std::min(1.0,std::sqrt(area)/90);
  }

  template<class Read>
  void measure(const Read& read) {
    int left=displaySide,top=displaySide,right=-1,bottom=-1;
    double area=0;
    for (int row=0; row<displaySide; ++row) for (int col=0; col<displaySide; ++col) {
      const uint8_t alpha=read(col,row).a;
      if (alpha<4) continue;
      left=std::min(left,col);right=std::max(right,col);
      top=std::min(top,row);bottom=std::max(bottom,row);
      area+=alpha/255.0;
    }
    set(left,right,top,bottom,area);
  }
};

class MaterialProjection {
 public:
  MaterialProjection(uint8_t mode,double time,uint8_t folds,double focusX,double focusY)
      : mode_(mode),time_(time),period_(tau/folds),steer_((focusX-120)/120),lift_((focusY-120)/120),
        phase_(-period_*(.08*std::sin(time*.31)+steer_*.27)) {}

  bool active() const { return mode_==6||mode_==13||mode_==14; }
  double phase() const { return mode_==13?phase_:0; }
  void recordedFootprint(PaintFootprint shape) {
    paint_=shape;
    recorded_=true;
  }

  template <class Read>
  void profile(const Read& read,bool response=false) {
    if (mode_==13 && (response || !recorded_)) (response?response_:paint_).measure(read);
  }

  template<class Read>
  Rgba sample(const Read& read,int x,int y,bool response=false) const {
    if (!inDisplay(x,y)) return {};
    double sx=x,sy=y,brightness=1;
    if (mode_==6) {
      sx+=3.2*std::sin(y*.032+time_*.56)+1.7*std::cos(x*.035+y*.02);
      sy+=4*std::cos(x*.038-time_*.52)+2*std::sin(y*.04+time_*.43);
    } else {
      const double u=x+.5-120,v=y+.5-120,r=std::hypot(u,v),a=std::atan2(v,u);
      if (mode_==13) {
        const auto& shape=response?response_:paint_;
        const double sector=(a-phase_)/period_;
        const double side=2*(sector-std::floor(sector+.5)),bevel=std::abs(side);
        const double tip=9+(22+13*shape.density)*bevel+lift_*10;
        const double depth=(r-tip)/(88+32*shape.reach-tip);
        if (depth<0||depth>1) return {};
        sx=shape.x+shape.width*(depth-.5);
        sy=shape.y+shape.height*(bevel-.5);
        const double sign=side<0?-1:side>0?1:0;
        const double shine=std::cos(a-time_*.42-steer_*2.5+sign*.85);
        brightness=(depth<bevel?.76:1.06)+.28*shine+.12*(1-bevel);
        brightness*=1+.51*std::max(0.0,1-std::abs(depth-bevel)*26);
      } else {
        const double ray=.5+.5*std::cos(9*a+time_*.4);
        const double flare=1-.57*ray*ray*ray*(.5+.5*std::sin(time_*3.2-r*.026));
        sx=120+u*flare;sy=120+v*flare;
        brightness=.97+(1-flare)*1.04;
      }
    }
    return samplePigment(read,sx,sy,response?1:brightness);
  }

 private:
  uint8_t mode_;
  double time_,period_,steer_,lift_,phase_;
  PaintFootprint paint_,response_;
  bool recorded_=false;
};

}  // namespace wook
