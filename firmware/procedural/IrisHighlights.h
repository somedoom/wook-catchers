#pragma once

#include "EyeGeometry.h"

namespace wook {

class IrisHighlights {
 public:
  // Studio strokes each solid lid twice, including when the two strokes
  // overlap at a blink. The ends of the open cubic use butt caps.
  void lids(const EyeGeometry& eye,Rgba* output,Rgba ink) {
    for (const int side : {-1,1}) {
      lid(eye,output,ink,side,5,.16);
      lid(eye,output,ink,side,1.05,eye.slit?.48:.85);
    }
  }

  void cornea(const EyeGeometry& eye,Rgba* output) {
    const double r=eye.radius;
    const Point center{eye.x+(120-eye.x)*.45,eye.y+(120-eye.y)*.45};
    const Point bloom{center.x-.34*r,center.y-.46*r};
    const double spread=r*.62;
    ellipse(bloom,spread,spread,0);
    const double alpha=(eye.slit?58.0:112.0)/255;
    raster(output,&eye,[&](int x,int y,Rgba& pixel,double coverage) {
      if (x+.5<center.x-r||x+.5>center.x+r||y+.5<center.y-r||y+.5>center.y+r) return;
      const double t=unit((std::hypot(x+.5-bloom.x,y+.5-bloom.y)-1)/(spread-1));
      add(pixel,{clampByte(238+17*t),clampByte(250+5*t),255,255},coverage*(1-t)*alpha);
    });
    if (!eye.slit) {
      arc(eye,output,center,.93*r,3.38,4.99,1.35,.83);
      arc(eye,output,center,.93*r,5.07,5.27,1,.64);
      arc(eye,output,center,.96*r,.12,1.51,2.1,.66);
      arc(eye,output,center,.73*r,3.67,4.18,6,.4);
    }
    ellipse({center.x-.33*r,center.y-.43*r},.115*r,.053*r,-.63);
    white(eye,output);
    ellipse({center.x-.16*r,center.y-.52*r},.028*r,.028*r,0);
    white(eye,output);
  }

 private:
  struct Point { double x,y; };
  struct Span {
    double left,right;
    explicit operator bool() const { return left<right; }
  };

  static constexpr size_t maxPoints=132;
  std::array<Point,maxPoints> points_;
  std::array<double,maxPoints> crossings_;
  std::array<float,displaySide> coverage_;
  size_t count_=0;

  static double unit(double n) { return std::max(0.0,std::min(1.0,n)); }

  static void add(Rgba& pixel,Rgba tint,double alpha) {
    pixel.r=clampByte(pixel.r+alpha*tint.r);
    pixel.g=clampByte(pixel.g+alpha*tint.g);
    pixel.b=clampByte(pixel.b+alpha*tint.b);
  }

  static void over(Rgba& pixel,Rgba tint,double alpha) {
    const double rest=1-alpha;
    pixel.r=clampByte(pixel.r*rest+alpha*tint.r);
    pixel.g=clampByte(pixel.g*rest+alpha*tint.g);
    pixel.b=clampByte(pixel.b*rest+alpha*tint.b);
  }

  static Point polar(Point center,double r,double angle) {
    return {center.x+r*std::cos(angle),center.y+r*std::sin(angle)};
  }

  void ellipse(Point center,double rx,double ry,double angle) {
    const double c=std::cos(angle),s=std::sin(angle);
    count_=64;
    for (size_t i=0;i<count_;++i) {
      const double phase=tau*i/count_,x=rx*std::cos(phase),y=ry*std::sin(phase);
      points_[i]={center.x+c*x-s*y,center.y+s*x+c*y};
    }
  }

  void white(const EyeGeometry& eye,Rgba* output) {
    raster(output,&eye,[](int,int,Rgba& pixel,double coverage) {
      add(pixel,{255,255,255,255},coverage*(217.0/255));
    });
  }

  void arc(const EyeGeometry& eye,Rgba* output,Point center,double radius,
           double start,double end,double width,double alpha) {
    constexpr int curve=48,cap=12;
    const double half=width*.5;
    count_=0;
    for (int i=0;i<=curve;++i) points_[count_++]=polar(center,radius+half,start+(end-start)*i/curve);
    const auto tip=polar(center,radius,end);
    for (int i=1;i<cap;++i) points_[count_++]=polar(tip,half,end+tau*.5*i/cap);
    for (int i=curve;i>=0;--i) points_[count_++]=polar(center,radius-half,start+(end-start)*i/curve);
    const auto root=polar(center,radius,start);
    for (int i=1;i<cap;++i) points_[count_++]=polar(root,half,start+tau*.5*(1+double(i)/cap));
    raster(output,&eye,[&](int,int,Rgba& pixel,double coverage) {
      add(pixel,{236,251,255,255},alpha*coverage);
    });
  }

  void lid(const EyeGeometry& eye,Rgba* output,Rgba ink,int side,double width,double alpha) {
    constexpr int segments=60;
    count_=0;
    const auto point=[&](int index,double offset){
      const double t=double(index)/segments,u=1-t,w=eye.width,h=eye.height*3.96;
      const double x=w*(-u*u*u-1.35*t*u*u+1.44*t*t*u+t*t*t),y=side*h*t*u;
      const double dx=3*w*(.55*u*u+1.86*u*t+.52*t*t),dy=side*h*(1-2*t);
      const double normal=offset/std::hypot(dx,dy);
      return Point{120+x-dy*normal,120+y+dx*normal};
    };
    for (int i=0;i<=segments;++i) points_[count_++]=point(i,width*.5);
    for (int i=segments;i>=0;--i) points_[count_++]=point(i,-width*.5);
    raster(output,nullptr,[&](int,int,Rgba& pixel,double coverage) { over(pixel,ink,alpha*coverage); });
  }

  static Span circleLine(double x,double y,double radius,double scan) {
    const double dy=scan-y,square=radius*radius-dy*dy;
    if (square<=0) return {0,0};
    const double half=std::sqrt(square);
    return {x-half,x+half};
  }

  static Span intersect(Span a,Span b) {
    return {std::max(a.left,b.left),std::min(a.right,b.right)};
  }

  // Analytic intersections of an unclipped scanline with the lids and the
  // pupil. The lens image applies its own sampled mask separately.
  static Span eyeLine(const EyeGeometry& eye,double scan) {
    const double q=std::abs(scan-120)/(.99*eye.height);
    if (q>=1) return {0,0};
    const double root=std::sqrt(1-q);
    const auto lid=[&](double t){
      const double u=1-t;
      return 120+eye.width*(-u*u*u-1.35*t*u*u+1.44*t*t*u+t*t*t);
    };
    return intersect({lid((1-root)*.5),lid((1+root)*.5)},circleLine(eye.x,eye.y,eye.radius,scan));
  }

  static Span pupilLine(const EyeGeometry& eye,double scan) {
    if (!eye.slit) return circleLine(eye.x,eye.y,eye.hole,scan);
    const double dy=std::abs(scan-eye.y);
    if (dy>=77) return {0,0};
    double z=dy/77;
    for (int i=0;i<3;++i) z-=(84*z-7*z*z*z-dy)/(84-21*z*z);
    const double half=1.125*eye.hole*(1-z*z);
    return {eye.x-half,eye.x+half};
  }

  void accumulate(Span span) {
    if (!span) return;
    const int first=std::max(0,int(std::floor(span.left))),last=std::min(displaySide,int(std::ceil(span.right)));
    for (int x=first;x<last;++x)
      coverage_[x]+=std::min(span.right,x+1.0)-std::max(span.left,double(x));
  }

  template<class Paint>
  void raster(Rgba* output,const EyeGeometry* eye,const Paint& paint) {
    double left=displaySide,top=displaySide,right=0,bottom=0;
    for (size_t i=0;i<count_;++i) {
      const auto p=points_[i];
      left=std::min(left,p.x);right=std::max(right,p.x);
      top=std::min(top,p.y);bottom=std::max(bottom,p.y);
    }
    const int first=std::max(0,int(std::floor(left))),last=std::min(displaySide,int(std::ceil(right)));
    if (first>=last) return;
    constexpr int samples=16;
    for (int y=std::max(0,int(std::floor(top)));y<std::min(displaySide,int(std::ceil(bottom)));++y) {
      std::fill(coverage_.begin()+first,coverage_.begin()+last,0);
      for (int sub=0;sub<samples;++sub) {
        const double scan=y+(sub+.5)/samples;
        const Span aperture=eye?eyeLine(*eye,scan):Span{0,displaySide};
        if (!aperture) continue;
        const Span pupil=eye?pupilLine(*eye,scan):Span{0,0};
        size_t count=0;
        for (size_t i=0,j=count_-1;i<count_;j=i++) {
          const auto a=points_[i],b=points_[j];
          if ((a.y>scan)!=(b.y>scan)) crossings_[count++]=a.x+(b.x-a.x)*(scan-a.y)/(b.y-a.y);
        }
        std::sort(crossings_.begin(),crossings_.begin()+count);
        for (size_t i=1;i<count;i+=2) {
          const auto span=intersect({crossings_[i-1],crossings_[i]},aperture);
          if (pupil) {
            accumulate({span.left,std::min(span.right,pupil.left)});
            accumulate({std::max(span.left,pupil.right),span.right});
          } else accumulate(span);
        }
      }
      for (int x=first;x<last;++x) if (coverage_[x]>0&&inDisplay(x,y))
        paint(x,y,output[y*displaySide+x],coverage_[x]/samples);
    }
  }
};

}  // namespace wook
