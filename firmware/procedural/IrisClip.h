#pragma once

#include "EyeGeometry.h"

namespace wook {

// Studio's transformed iris image uses four rotated coverage samples.
// Tessellate its circular and cubic clip paths before testing those samples.
class IrisClip {
 public:
  struct Span {
    double left,right;
    Span(double lo=displaySide,double hi=0) : left(lo),right(hi) {}
    bool contains(double x) const { return x>=left&&x<right; }
  };

  struct Row {
    std::array<Span,4> lens,pupil;
    static double sampleX(int sample) {
      constexpr double offsets[]={.375,.875,.125,.625};
      return offsets[sample];
    }
    static double sampleY(int sample) { return (sample+.5)*.25; }
    bool contains(int sample,double x) const {
      return lens[sample].contains(x)&&!pupil[sample].contains(x);
    }
    double coverage(int x) const { return coverageOf(samples(x)); }
    static double coverageOf(uint8_t mask) {
      return .25*((mask&1)+((mask>>1)&1)+((mask>>2)&1)+(mask>>3));
    }
    uint8_t samples(int x) const {
      uint8_t mask=0;
      for (int i=0;i<4;++i)
        if (contains(i,x+sampleX(i))) mask|=1<<i;
      return mask;
    }
  };

  void prepare(const EyeGeometry& eye) {
    lids_.size=outer_.size=pupil_.size=0;
    lids_.cubic({120-eye.width,120},{120-eye.width*.45,120-eye.height*1.32},
                {120+eye.width*.48,120-eye.height*1.32},{120+eye.width,120});
    lids_.cubic({120+eye.width,120},{120+eye.width*.48,120+eye.height*1.32},
                {120-eye.width*.45,120+eye.height*1.32},{120-eye.width,120});
    outer_.circle(eye.x,eye.y,eye.radius);
    if (eye.slit) {
      const double x=eye.x,y=eye.y,w=1.5*eye.hole;
      pupil_.cubic({x,y-77},{x+w,y-35},{x+w,y+35},{x,y+77});
      pupil_.cubic({x,y+77},{x-w,y+35},{x-w,y-35},{x,y-77});
    } else pupil_.circle(eye.x,eye.y,eye.hole);
  }

  Row at(int y) const {
    Row row;
    for (int i=0;i<4;++i) {
      const double sy=y+Row::sampleY(i);
      const auto lid=lids_.span(sy),iris=outer_.span(sy);
      row.lens[i]={std::max(lid.left,iris.left),std::min(lid.right,iris.right)};
      row.pupil[i]=pupil_.span(sy);
    }
    return row;
  }

 private:
  struct Point {
    double x,y;
    Point operator+(Point q) const { return {x+q.x,y+q.y}; }
    Point operator-(Point q) const { return {x-q.x,y-q.y}; }
    Point operator*(double k) const { return {x*k,y*k}; }
    double length() const { return std::hypot(x,y); }
  };

  struct Path {
    std::array<Point,64> points;
    size_t size=0;

    void cubic(Point a,Point b,Point c,Point d) {
      const double bend=std::max((a-b*2+c).length(),(b-c*2+d).length());
      unsigned count=1;
      while (count<points.size()/2&&count*count<3*bend) count*=2;
      for (unsigned i=0;i<count;++i) {
        const double t=double(i)/count,u=1-t;
        points[size++]=a*(u*u*u)+b*(3*u*u*t)+c*(3*u*t*t)+d*(t*t*t);
      }
    }

    void circle(double x,double y,double radius) {
      constexpr double weight=.7071067811865475244;
      const int count=radius<=32?8:16;
      for (int quadrant=0;quadrant<4;++quadrant) for (int i=0;i<count;++i) {
        const double t=double(i)/count,u=1-t,b=2*weight*u*t;
        const double scale=radius/(u*u+b+t*t);
        const double a=(u*u+b)*scale,c=(t*t+b)*scale;
        switch (quadrant) {
          case 0: points[size++]={x+a,y+c};break;
          case 1: points[size++]={x-c,y+a};break;
          case 2: points[size++]={x-a,y-c};break;
          case 3: points[size++]={x+c,y-a};break;
        }
      }
    }

    Span span(double y) const {
      Span range;
      for (size_t i=0,j=size-1;i<size;j=i++) {
        const auto a=points[i],b=points[j];
        if ((a.y>y)==(b.y>y)) continue;
        const double x=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
        range.left=std::min(range.left,x);
        range.right=std::max(range.right,x);
      }
      return range;
    }
  };

  Path outer_,pupil_,lids_;
};

}  // namespace wook
