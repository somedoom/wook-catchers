#pragma once

#include "IrisClip.h"

namespace wook {

class IrisHighlights {
 public:
  // Studio strokes each solid lid twice, including when the two strokes
  // overlap at a blink. The ends of the open cubic use butt caps.
  void lids(const EyeGeometry& eye,Rgba* output,Rgba ink,bool sampled) {
    for (const int side : {-1,1}) {
      lid(eye,output,ink,side,5,.16,sampled);
      lid(eye,output,ink,side,1.05,eye.slit?.48:.85,sampled);
    }
  }

  static void addLight(Rgba& pixel,Rgba tint,double alpha,double coverage,bool sampled) {
    // The sampled renderer resolves coverage after the additive blend.
    // Software applies the shape's coverage to the source before blending.
    const auto channel=[&](int from,int to){
      const double increment=alpha*from;
      return clampByte(to+coverage*(sampled?std::min(255.0-to,increment):increment));
    };
    pixel.r=channel(tint.r,pixel.r);
    pixel.g=channel(tint.g,pixel.g);
    pixel.b=channel(tint.b,pixel.b);
  }

  void cornea(const EyeGeometry& eye,Rgba* output,const IrisClip* sampled) {
    const double r=eye.radius;
    const Point center{eye.x+(120-eye.x)*.45,eye.y+(120-eye.y)*.45};
    const Point bloom{center.x-.34*r,center.y-.46*r};
    const double spread=r*.62;
    ellipse(bloom,spread,spread,0);
    const double alpha=(eye.slit?58.0:112.0)/255;
    raster(output,&eye,sampled,[&](int x,int y,Rgba& pixel,double coverage) {
      if (x+.5<center.x-r||x+.5>center.x+r||y+.5<center.y-r||y+.5>center.y+r) return;
      const double t=unit((std::hypot(x+.5-bloom.x,y+.5-bloom.y)-1)/(spread-1));
      addLight(pixel,{clampByte(238+17*t),clampByte(250+5*t),255,255},(1-t)*alpha,coverage,sampled!=nullptr);
    });
    if (!eye.slit) {
      arc(eye,output,sampled,center,.93*r,3.38,4.99,1.35,.83);
      arc(eye,output,sampled,center,.93*r,5.07,5.27,1,.64);
      arc(eye,output,sampled,center,.96*r,.12,1.51,2.1,.66);
      arc(eye,output,sampled,center,.73*r,3.67,4.18,6,.4);
    }
    ellipse({center.x-.33*r,center.y-.43*r},.115*r,.053*r,-.63,sampled?8:0);
    white(eye,output,sampled);
    ellipse({center.x-.16*r,center.y-.52*r},.028*r,.028*r,0,sampled?4:0);
    white(eye,output,sampled);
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

  static void over(Rgba& pixel,Rgba tint,double alpha) {
    const double rest=1-alpha;
    pixel.r=clampByte(pixel.r*rest+alpha*tint.r);
    pixel.g=clampByte(pixel.g*rest+alpha*tint.g);
    pixel.b=clampByte(pixel.b*rest+alpha*tint.b);
  }

  static Point polar(Point center,double r,double angle) {
    return {center.x+r*std::cos(angle),center.y+r*std::sin(angle)};
  }

  void ellipse(Point center,double rx,double ry,double angle,int conicSegments=0) {
    const double c=std::cos(angle),s=std::sin(angle);
    count_=conicSegments?4*conicSegments:64;
    for (size_t i=0;i<count_;++i) {
      double phase=tau*i/count_;
      if (conicSegments) {
        const double t=double(i%conicSegments)/conicSegments,u=1-t;
        const double middle=1.4142135623730950488*u*t;
        phase=std::atan2(t*t+middle,u*u+middle)+(tau/4)*(i/conicSegments);
      }
      const double x=rx*std::cos(phase),y=ry*std::sin(phase);
      points_[i]={center.x+c*x-s*y,center.y+s*x+c*y};
    }
  }

  void white(const EyeGeometry& eye,Rgba* output,const IrisClip* sampled) {
    raster(output,&eye,sampled,[&](int,int,Rgba& pixel,double coverage) {
      addLight(pixel,{255,255,255,255},217.0/255,coverage,sampled!=nullptr);
    });
  }

  void arc(const EyeGeometry& eye,Rgba* output,const IrisClip* sampled,Point center,double radius,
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
    if (sampled) {
      sampledArc(output,*sampled,center,radius,start,end,half,alpha);
      return;
    }
    raster(output,&eye,sampled,[&](int,int,Rgba& pixel,double coverage) {
      addLight(pixel,{236,251,255,255},alpha,coverage,sampled!=nullptr);
    });
  }

  void sampledArc(Rgba* output,const IrisClip& clip,Point center,double radius,
                  double start,double end,double half,double alpha) {
    const auto bounds=shapeBounds(.5);
    const auto first=polar({0,0},radius,start),last=polar({0,0},radius,end);
    for (int y=bounds.top;y<bounds.bottom;++y) {
      const auto mask=clip.at(y);
      const double dy=y+.5-center.y;
      for (int x=bounds.left;x<bounds.right;++x) {
        if (!inDisplay(x,y)) continue;
        const double coverage=mask.coverage(x);
        if (!coverage) continue;
        const double dx=x+.5-center.x;
        // These arcs span less than half a turn. Two cross products choose
        // between the radial distance and the round endpoint caps.
        const double distance=first.x*dy>=first.y*dx && dx*last.y>=dy*last.x
            ?std::abs(std::hypot(dx,dy)-radius)
            :std::min(std::hypot(dx-first.x,dy-first.y),std::hypot(dx-last.x,dy-last.y));
        const double ramp=unit(half+.5-distance);
        if (ramp) addLight(output[y*displaySide+x],{236,251,255,255},alpha,ramp*coverage,true);
      }
    }
  }

  void lid(const EyeGeometry& eye,Rgba* output,Rgba ink,int side,double width,double alpha,bool sampled) {
    const double w=eye.width,h=eye.height*3.96;
    const auto tangent=[&](double t) {
      const double u=1-t;
      return Point{3*w*(.55*u*u+1.86*u*t+.52*t*t),h*(1-2*t)};
    };
    const auto point=[&](double t,double offset) {
      const double u=1-t,x=w*(-u*u*u-1.35*t*u*u+1.44*t*t*u+t*t*t),y=h*t*u;
      const auto slope=tangent(t);
      const double normal=offset/std::hypot(slope.x,slope.y);
      Point result{120+x-side*slope.y*normal,120+side*y+slope.x*normal};
      if (sampled) {
        result.x=std::round(result.x*256)/256;
        result.y=std::round(result.y*256)/256;
      }
      return result;
    };

    // The sampled stroke subdivides by position and tangent rotation before
    // snapping the outline vertices to the display's subpixel grid.
    constexpr int analyticSegments=60;
    int segments=analyticSegments;
    std::array<double,analyticSegments+1> parameters;
    if (sampled) {
      const double bend=std::hypot(.41*w,1.32*eye.height);
      segments=int(std::ceil(std::sqrt(3*bend)));
    }
    for (int i=0;i<=segments;++i) parameters[i]=double(i)/segments;
    int last=segments;
    if (sampled) {
      const auto start=tangent(0),end=tangent(1);
      const double first=std::atan2(start.y,start.x),final=std::atan2(end.y,end.x);
      const double turn=first-final;
      const double maxTurn=2*std::acos(1-.5/width);
      const int radial=std::max(1,int(std::ceil(turn/maxTurn)));
      for (int i=1;i<radial;++i) {
        const double target=std::tan(first-turn*i/radial);
        double lo=0,hi=1;
        for (int step=0;step<24;++step) {
          const double t=(lo+hi)*.5;
          const auto slope=tangent(t);
          if (slope.y>slope.x*target) lo=t;
          else hi=t;
        }
        parameters[++last]=(lo+hi)*.5;
      }
      std::sort(parameters.begin(),parameters.begin()+last+1);
    }
    count_=0;
    for (int i=0;i<=last;++i) points_[count_++]=point(parameters[i],width*.5);
    for (int i=last;i>=0;--i) points_[count_++]=point(parameters[i],-width*.5);
    raster(output,nullptr,nullptr,[&](int,int,Rgba& pixel,double coverage) {
      over(pixel,ink,alpha*coverage);
    },sampled);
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

  void countSamples(Span span,int sample,const IrisClip::Row& clip) {
    const double offset=IrisClip::Row::sampleX(sample);
    const int first=std::max(0,int(std::ceil(span.left-offset)));
    const int last=std::min(displaySide,int(std::ceil(span.right-offset)));
    for (int x=first;x<last;++x)
      if (clip.contains(sample,x+offset)) coverage_[x]+=1;
  }

  struct Bounds { int left,top,right,bottom; };

  Bounds shapeBounds(double pad=0) const {
    double left=displaySide,top=displaySide,right=0,bottom=0;
    for (size_t i=0;i<count_;++i) {
      const auto p=points_[i];
      left=std::min(left,p.x);right=std::max(right,p.x);
      top=std::min(top,p.y);bottom=std::max(bottom,p.y);
    }
    return {std::max(0,int(std::floor(left-pad))),std::max(0,int(std::floor(top-pad))),
            std::min(displaySide,int(std::ceil(right+pad))),std::min(displaySide,int(std::ceil(bottom+pad)))};
  }

  template<class Paint>
  void raster(Rgba* output,const EyeGeometry* eye,const IrisClip* sampled,const Paint& paint,bool sampleStroke=false) {
    const auto bounds=shapeBounds();
    const int first=bounds.left,last=bounds.right;
    if (first>=last) return;
    const int samples=sampled||sampleStroke?4:16;
    for (int y=bounds.top;y<bounds.bottom;++y) {
      std::fill(coverage_.begin()+first,coverage_.begin()+last,0);
      auto mask=sampled?sampled->at(y):IrisClip::Row{};
      if (sampleStroke) mask.lens.fill({0,displaySide});
      for (int sub=0;sub<samples;++sub) {
        const double scan=y+(sub+.5)/samples;
        const Span aperture=eye&&!sampled?eyeLine(*eye,scan):Span{0,displaySide};
        if (!aperture) continue;
        const Span pupil=eye&&!sampled?pupilLine(*eye,scan):Span{0,0};
        size_t count=0;
        for (size_t i=0,j=count_-1;i<count_;j=i++) {
          const auto a=points_[i],b=points_[j];
          if ((a.y>scan)!=(b.y>scan)) crossings_[count++]=a.x+(b.x-a.x)*(scan-a.y)/(b.y-a.y);
        }
        std::sort(crossings_.begin(),crossings_.begin()+count);
        for (size_t i=1;i<count;i+=2) {
          const auto span=intersect({crossings_[i-1],crossings_[i]},aperture);
          if (sampled || sampleStroke) countSamples(span,sub,mask);
          else if (pupil) {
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
