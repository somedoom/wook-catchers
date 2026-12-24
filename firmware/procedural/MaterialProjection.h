#pragma once

#include "MaterialMotion.h"
#include "Pixels.h"

namespace wook {

// Preserve recorded footprint cues for old streams and Prism bloom.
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
  MaterialProjection(uint8_t mode,double time) : mode_(mode),time_(time) {}
  bool active() const { return mode_==6||mode_==14; }

  template<class Read>
  Rgba sample(const Read& read,int x,int y,bool response=false) const {
    if (!inDisplay(x,y)) return {};
    double sx=x,sy=y,brightness=1;
    if (mode_==6) {
      sx+=3.2*std::sin(y*.032+time_*.56)+1.7*std::cos(x*.035+y*.02);
      sy+=4*std::cos(x*.038-time_*.52)+2*std::sin(y*.04+time_*.43);
    } else {
      const double u=x+.5-120,v=y+.5-120,r=std::hypot(u,v),a=std::atan2(v,u);
      const double ray=.5+.5*std::cos(9*a+time_*.4);
      const double flare=1-.57*ray*ray*ray*(.5+.5*std::sin(time_*3.2-r*.026));
      sx=120+u*flare;sy=120+v*flare;
      brightness=.97+(1-flare)*1.04;
    }
    return samplePigment(read,sx,sy,response?1:brightness);
  }

 private:
  uint8_t mode_;
  double time_;
};

}  // namespace wook
