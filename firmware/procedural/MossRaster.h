#pragma once

#include "Hairline.h"
#include "MaterialParticles.h"

namespace wook {

// Rasterize the planted stems, curved leaves and dew highlights from the
// current moss state. The coverage plane also drives the material touch map.
class MossRaster {
 public:
  template<class Colour>
  MossRaster(const MaterialParticles& particles,const Colour& colourAt) {
    if (!particles.mossCount()) return;
    plane_.reset(new(std::nothrow) Plane{});
    failed_=!plane_;
    if (failed_) return;
    for (size_t i=0;i<particles.size();++i) {
      const auto& body=particles.bodies()[i];
      if (body.material!=10) continue;
      auto tint=body.tint();
      const uint32_t base=colourAt(tint);
      const uint32_t next=tint.track?colourAt(nextStop(tint)):base;
      paint(body,particles.moss(body),base,next);
    }
  }

  bool ready() const { return !failed_; }

  void row(int y,Rgba* out,uint8_t* ids) const {
    if (!plane_) return;
    for (int x=0;x<displaySide;++x) {
      const auto leaf=(*plane_)[y*displaySide+x];
      if (!leaf.a) continue;
      auto& pixel=out[x];
      if (ids&&leaf.a>pixel.a*.45) ids[x]=10;
      pixel=overPremultiplied(pixel,leaf);
    }
  }

 private:
  struct Vec { double x,y; };
  struct Frame {
    Vec origin;
    double c,s;
    Frame(Vec point,double angle) : origin(point),c(std::cos(angle)),s(std::sin(angle)) {}
    Vec put(Vec p) const { return {origin.x+p.x*c-p.y*s,origin.y+p.x*s+p.y*c}; }
    Vec get(Vec p) const {
      const double x=p.x-origin.x,y=p.y-origin.y;
      return {x*c+y*s,y*c-x*s};
    }
  };
  struct Region {
    double x0,y0,x1,y1;
    explicit Region(Vec p) : x0(p.x),y0(p.y),x1(p.x),y1(p.y) {}
    void add(Vec p) {
      x0=std::min(x0,p.x);y0=std::min(y0,p.y);
      x1=std::max(x1,p.x);y1=std::max(y1,p.y);
    }
  };

  using Plane=std::array<Rgba,displaySide*displaySide>;
  static constexpr int segments=10;
  using Curve=std::array<Vec,segments+1>;
  std::unique_ptr<Plane> plane_;
  bool failed_=false;

  static PaintTint nextStop(PaintTint tint) {
    tint.offset+=1;
    return tint;
  }

  static Rgba shade(uint32_t rgb,double gain,double shine=0) {
    const auto channel=[&](int shift) {
      return clampByte(std::floor((rgb>>shift&255)*gain+shine+.5));
    };
    return {channel(16),channel(8),channel(0),255};
  }

  static Rgba mix(Rgba a,Rgba b,double amount) {
    const auto channel=[&](uint8_t from,uint8_t to){return clampByte(from+(to-from)*amount);};
    return {channel(a.r,b.r),channel(a.g,b.g),channel(a.b,b.b),255};
  }

  static Vec quadPoint(Vec from,Vec control,Vec to,double u) {
    const double s=1-u;
    return {s*s*from.x+2*u*s*control.x+u*u*to.x,s*s*from.y+2*u*s*control.y+u*u*to.y};
  }

  static Curve quad(const Frame& frame,Vec from,Vec control,Vec to) {
    Curve curve;
    for (int i=0;i<=segments;++i)
      curve[i]=frame.put(quadPoint(from,control,to,double(i)/segments));
    return curve;
  }

  struct JoinSpans {
    double* coverage;
    int x0,x1;
    void operator()(double left,double right) const {
      const int first=std::max(x0,int(std::floor(left)));
      const int last=std::min(x1,int(std::ceil(right)));
      for (int x=first;x<last;++x) coverage[x]+=std::min(right,x+1.0)-std::max(left,double(x));
    }
  };

  void paintPixel(int x,int y,Rgba ink,double coverage) {
    auto& pixel=(*plane_)[y*displaySide+x];
    const double alpha=clampByte(coverage*255)/255.0,rest=1-alpha;
    const auto channel=[&](uint8_t a,uint8_t b){return clampByte(a*alpha+b*rest);};
    pixel={channel(ink.r,pixel.r),channel(ink.g,pixel.g),channel(ink.b,pixel.b),channel(255,pixel.a)};
  }

  template<class Spans,class Colour>
  void raster(Region region,const Spans& spans,const Colour& colour) {
    const int x0=std::max(0,int(std::floor(region.x0))),x1=std::min(displaySide,int(std::ceil(region.x1)));
    const int y0=std::max(0,int(std::floor(region.y0))),y1=std::min(displaySide,int(std::ceil(region.y1)));
    constexpr int samples=16;
    double coverage[displaySide];
    for (int y=y0;y<y1;++y) {
      if (x0>=x1) return;
      std::fill(coverage+x0,coverage+x1,0);
      for (int sample=0;sample<samples;++sample) {
        spans(y+(sample+.5)/samples,JoinSpans{coverage,x0,x1});
      }
      for (int x=x0;x<x1;++x) {
        if (!coverage[x]) continue;
        paintPixel(x,y,colour(Vec{x+.5,y+.5}),coverage[x]/samples);
      }
    }
  }

  template<size_t N,class Colour>
  void fill(const std::array<Vec,N>& polygon,const Colour& colour) {
    Region region(polygon[0]);
    for (const auto& p:polygon) region.add(p);
    raster(region,[&](double y,const JoinSpans& span) {
      std::array<double,N> intersections;
      size_t count=0;
      for (size_t i=0,j=N-1;i<N;j=i++) {
        const auto a=polygon[i],b=polygon[j];
        if ((a.y>y)!=(b.y>y)) intersections[count++]=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
      }
      std::sort(intersections.begin(),intersections.begin()+count);
      for (size_t i=1;i<count;i+=2) span(intersections[i-1],intersections[i]);
    },colour);
  }

  template<class Colour>
  void stroke(const Curve& line,double width,const Colour& colour) {
    const double radius=width*.5;
    std::array<Vec,segments> normals;
    for (int i=0;i<segments;++i) {
      const double dx=line[i+1].x-line[i].x,dy=line[i+1].y-line[i].y,length=std::hypot(dx,dy);
      normals[i]=length?Vec{dy/length,-dx/length}:Vec{};
    }
    std::array<Vec,2*(segments+1)> outline;
    for (int i=0;i<=segments;++i) {
      const auto a=normals[std::max(0,i-1)],b=normals[std::min(segments-1,i)];
      const double length=radius/std::max(.2,1+a.x*b.x+a.y*b.y);
      const double x=length*(a.x+b.x),y=length*(a.y+b.y);
      outline[i]={line[i].x+x,line[i].y+y};
      outline[outline.size()-1-i]={line[i].x-x,line[i].y-y};
    }
    fill(outline,colour);
  }

  template<class Colour>
  void strokeQuad(const Frame& frame,Vec from,Vec control,Vec to,double width,const Colour& colour) {
    if (width>1) {
      stroke(quad(frame,from,control,to),width,colour);
      return;
    }
    // The deviation from the chord shrinks by a factor of four on bisection.
    // Subdivide in display coordinates, where Canvas measures the hairline.
    from=frame.put(from);control=frame.put(control);to=frame.put(to);
    const auto offset=[](double start,double bend,double end) {
      return int(std::ceil(std::abs((start+end)*.5-bend)));
    };
    const int dx=offset(from.x,control.x,to.x),dy=offset(from.y,control.y,to.y);
    const int error=std::max(dx,dy)+std::min(dx,dy)/2;
    int count=1;
    while (count<32&&count*count<=error) count*=2;
    const double opacity=clampByte(width*255)/255.0;
    auto previous=from;
    for (int i=1;i<=count;++i) {
      const auto point=quadPoint(from,control,to,double(i)/count);
      rasterHairlineSegment(previous,point,[&](int x,int y,double coverage) {
        paintPixel(x,y,colour(Vec{x+.5,y+.5}),opacity*coverage);
      });
      previous=point;
    }
  }

  void fillLeaf(const Curve& top,const Curve& bottom,Rgba colour) {
    std::array<Vec,segments*2> polygon;
    std::copy_n(top.begin(),segments,polygon.begin());
    std::copy_n(bottom.begin(),segments,polygon.begin()+segments);
    fill(polygon,[colour](Vec){return colour;});
  }

  void dew(const Frame& frame,double radius,double aspect,uint32_t colour) {
    Region region(frame.origin);
    const Rgba stops[]={{255,255,255,255},shade(colour,1.18,35),shade(colour,.52),
                        shade(colour,.93),shade(colour,1.1,65)};
    const double fractions[]={0,.24,.53,.84,1};
    const double extent=radius*aspect,k=1/(aspect*aspect);
    region.add({frame.origin.x-extent,frame.origin.y-extent});
    region.add({frame.origin.x+extent,frame.origin.y+extent});
    const double a=frame.c*frame.c+k*frame.s*frame.s;
    raster(region,[&](double y,const JoinSpans& span) {
      const double v=y-frame.origin.y;
      const double b=v*frame.c*frame.s*(1-k);
      const double c=v*v*(frame.s*frame.s+k*frame.c*frame.c)-radius*radius;
      const double disc=b*b-a*c;
      if (disc<=0) return;
      const double half=std::sqrt(disc)/a,centre=frame.origin.x-b/a;
      span(centre-half,centre+half);
    },[&](Vec p) {
      const auto q=frame.get(p);
      const double x=q.x/radius+.28,y=q.y/(radius*aspect)+.37;
      const double dot=x*.28+y*.37,d=1-.28*.28-.37*.37;
      const double t=std::min(1.0,(std::sqrt(dot*dot+d*(x*x+y*y))-dot)/d);
      size_t i=1;
      while (t>fractions[i]) ++i;
      return mix(stops[i-1],stops[i],(t-fractions[i-1])/(fractions[i]-fractions[i-1]));
    });
  }

  void paint(const Particle& body,const MossState& moss,uint32_t tint,uint32_t next) {
    const double phase=body.phase,t=moss.age;
    const uint32_t base=tint?tint:0x1cb88d;
    const uint32_t high=next?next:moss.capsule?0xffc246:std::sin(phase)>.1?0xcaf445:0x58ffc4;
    const double size=moss.size*(.35+.65*(1-std::exp(-t*4)));
    const double dx=body.x-moss.ax,dy=body.y-moss.ay,angle=std::atan2(dx,-dy);
    const Frame frame({moss.ax,moss.ay},angle);
    const double bend=(std::sin(t*1.9+phase)*1.5+body.vx*.045+std::sin(phase)*2.5)*size;
    const double tip=std::hypot(dx,dy)*(moss.capsule?1.26:1);
    strokeQuad(frame,{0,0},{2*bend,-tip*.5},{0,-tip},size*(moss.capsule?1.05:1.8),[&](Vec p) {
      const double u=std::max(0.0,std::min(1.0,-frame.get(p).y/std::max(1.0,tip)));
      return u<.72?mix(shade(base,.28),shade(base,.96),u/.72):
                   mix(shade(base,.96),shade(high,1),(u-.72)/.28);
    });
    const int count=moss.capsule?3:7;
    for (int i=0;i<count;++i) {
      const double u=.14+i*.12,x=4*bend*u*(1-u),y=-tip*u;
      const double leaf=size*(.38+.62*std::min(1.0,t*3-u))*(1.07+.18*std::cos(phase+3*i));
      const double span=(i%2?1:-1)*(5.4-2.6*u)*leaf;
      const double lift=(3.4+3*u+std::sin(t*2+phase+i))*leaf*(1-.55*moss.squash);
      const Vec origin{x,y},end{x+span,y-lift};
      fillLeaf(quad(frame,origin,{x+span,y-lift*.14},end),
               quad(frame,end,{x+span*.27,y-lift*.89},origin),
               shade(i>=5?high:base,.5+u*.57+.11*std::sin(i+phase),moss.charge*110));
      const auto edge=shade(high,.52+u*.47,25+moss.charge*80);
      strokeQuad(frame,origin,{x+span*.67,y-lift*.42},end,.6*size,[edge](Vec){return edge;});
    }
    const auto centre=frame.put({0,-tip});
    if (moss.capsule) dew(Frame(centre,angle+.5*std::sin(phase)),2.34*size,1.64,high);
    else if (std::sin(phase)>.2||moss.charge>.12) dew(Frame(centre,angle),size*(1.9+moss.charge*2.2),1,high);
  }
};

}  // namespace wook
