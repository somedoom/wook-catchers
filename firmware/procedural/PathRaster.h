#pragma once

#include "MaterialMotion.h"
#include "Pixels.h"
#include <array>
#include <memory>
#include <new>

namespace wook {

// Span coverage and sparse premultiplied tiles for the procedural reef shapes.
class PathRaster {
 public:
  bool ready() const { return !failed_; }

  void row(int y,Rgba* out,uint8_t* ids,uint8_t material) const {
    if (!blocks_) return;
    for (int column=0;column<blocksWide;++column) {
      const auto& block=(*blocks_)[y/blockSide*blocksWide+column];
      if (!block) continue;
      for (int i=0;i<blockSide;++i) {
        const int x=column*blockSide+i;
        const auto pixel=(*block)[y%blockSide*blockSide+i];
        if (!pixel.a) continue;
        if (screen_) {
          const auto prior=out[x];
          auto combined=onBlack(prior);
          screen(combined,pixel,1);
          combined.a=lighten(prior.a,pixel.a);
          if (ids&&combined.a>prior.a) ids[x]=material;
          out[x]={clampByte(combined.r*255.0/combined.a),clampByte(combined.g*255.0/combined.a),
                  clampByte(combined.b*255.0/combined.a),combined.a};
        } else {
          if (ids&&pixel.a>out[x].a*.45) ids[x]=material;
          out[x]=overPremultiplied(out[x],pixel);
        }
      }
    }
  }

 protected:
  explicit PathRaster(bool screen=false) : screen_(screen) {}

  struct Point {
    double x,y;
    Point operator+(Point b) const { return {x+b.x,y+b.y}; }
    Point operator-(Point b) const { return {x-b.x,y-b.y}; }
    Point operator*(double gain) const { return {x*gain,y*gain}; }
  };
  struct Frame {
    Point origin;
    double c,s,scale,scaleY;
    Frame(Point p,double angle,double size,double yRatio=1)
        : origin(p),c(std::cos(angle)),s(std::sin(angle)),scale(size),scaleY(size*yRatio) {}
    Point place(Point p) const { return origin+Point{(c*p.x-s*p.y)*scale,(s*p.x+c*p.y)*scaleY}; }
    Point local(Point p) const {
      const Point delta{(p.x-origin.x)*(1/scale),(p.y-origin.y)*(1/scaleY)};
      return {c*delta.x+s*delta.y,c*delta.y-s*delta.x};
    }
  };
  struct Bounds { int left,top,right,bottom; };
  template<size_t capacity>
  struct Polygon {
    std::array<Point,capacity> points;
    size_t size=0;
    void add(Point p) { points[size++]=p; }
    void quad(Point control,Point end,int steps=8) {
      const Point start=points[size-1];
      for (int i=1;i<=steps;++i) {
        const double u=double(i)/steps,v=1-u;
        add(start*(v*v)+control*(2*v*u)+end*(u*u));
      }
    }
    void cubic(Point a,Point b,Point end,int steps=16) {
      const Point start=points[size-1];
      for (int i=1;i<=steps;++i) {
        const double u=double(i)/steps,v=1-u;
        add(start*(v*v*v)+a*(3*v*v*u)+b*(3*v*u*u)+end*(u*u*u));
      }
    }
  };

  using Path=Polygon<85>;
  using Outline=Polygon<188>;
  struct Scratch {
    Outline outline;
    std::array<Point,188> transformed;
    struct Crossing {
      double x;
      int direction;
      bool operator<(Crossing other) const { return x<other.x; }
    };
    Crossing intersections[188];
    double coverage[displaySide];
  };
  std::unique_ptr<Scratch> scratch_;

  static constexpr int blockSide=8,blocksWide=displaySide/blockSide;
  using Block=std::array<Rgba,blockSide*blockSide>;
  using BlockGrid=std::array<std::unique_ptr<Block>,blocksWide*blocksWide>;
  std::unique_ptr<BlockGrid> blocks_;
  std::unique_ptr<uint8_t[]> mask_;
  size_t maskCapacity_=0;
  Bounds clip_{};
  bool failed_=false,clipped_=false;
  const bool screen_;

  static Rgba rgba(uint32_t packed,uint8_t alpha=255) {
    return {uint8_t(packed>>16),uint8_t(packed>>8),uint8_t(packed),alpha};
  }

  static Point normal(Point delta) {
    const double length=std::hypot(delta.x,delta.y);
    return length?Point{delta.y/length,-delta.x/length}:Point{};
  }

  static Point join(Point a,Point b,double half) {
    return (a+b)*(half/std::max(.2,1+a.x*b.x+a.y*b.y));
  }

  template<size_t capacity,class Transform>
  static Bounds bounds(const Polygon<capacity>& p,const Transform& f) {
    Point lo=f.place(p.points[0]),hi=lo;
    for (size_t i=1;i<p.size;++i) {
      const auto q=f.place(p.points[i]);
      lo.x=std::min(lo.x,q.x);lo.y=std::min(lo.y,q.y);
      hi.x=std::max(hi.x,q.x);hi.y=std::max(hi.y,q.y);
    }
    const auto limit=[](double n){return std::max(0,std::min(displaySide,int(n)));};
    return {limit(std::floor(lo.x)),limit(std::floor(lo.y)),limit(std::ceil(hi.x)),limit(std::ceil(hi.y))};
  }

  static void over(Rgba& dest,Rgba src,double coverage) {
    // Software Canvas premultiplies the paint before applying path coverage.
    // Keep both steps in bytes so repeated translucent strokes round the same way.
    const unsigned scale=1+clampByte(255*coverage);
    const unsigned alpha=(src.a*scale)>>8;
    const auto channel=[&](unsigned color,unsigned before)->uint8_t {
      const unsigned premultiplied=(color*src.a+127)/255;
      return ((premultiplied*scale)>>8)+((before*(256-alpha))>>8);
    };
    dest={channel(src.r,dest.r),channel(src.g,dest.g),channel(src.b,dest.b),channel(255,dest.a)};
  }

  static uint8_t lighten(uint8_t dest,double src) { return clampByte(dest+src-dest*src/255.0); }

  static void screen(Rgba& dest,Rgba premultiplied,double coverage) {
    dest={lighten(dest.r,premultiplied.r*coverage),lighten(dest.g,premultiplied.g*coverage),
          lighten(dest.b,premultiplied.b*coverage),lighten(dest.a,premultiplied.a*coverage)};
  }

  double clipCoverage(int x,int y,double coverage) const {
    return clipped_?coverage*mask_[(y-clip_.top)*(clip_.right-clip_.left)+x-clip_.left]/255.0:coverage;
  }

  Rgba* paintPixel(int x,int y) {
    auto& block=(*blocks_)[y/blockSide*blocksWide+x/blockSide];
    if (!block) {
      if (failed_) return nullptr;
      block.reset(new(std::nothrow) Block{});
      if (!block) {failed_=true;return nullptr;}
    }
    return &(*block)[y%blockSide*blockSide+x%blockSide];
  }

  void paint(int x,int y,Rgba colour,double coverage) {
    coverage=clipCoverage(x,y,coverage);
    if (!coverage) return;
    auto* dest=paintPixel(x,y);
    if (!dest) return;
    if (screen_) {
      // Preserve coverage until the screen blend. First premultiply the
      // source paint, then scale it by the path's coverage.
      const double strength=colour.a/255.0;
      const Rgba premultiplied{clampByte(colour.r*strength),clampByte(colour.g*strength),
                               clampByte(colour.b*strength),colour.a};
      screen(*dest,premultiplied,coverage);
    } else over(*dest,colour,coverage);
  }

  // Keep gradient channels in premultiplied byte units until the screen blend.
  struct ScreenGradient { double r,g,b,a; };

  void paint(int x,int y,ScreenGradient colour,double coverage) {
    coverage=clipCoverage(x,y,coverage);
    if (!coverage) return;
    auto* dest=paintPixel(x,y);
    if (!dest) return;
    // Canvas dithers gradient RGB with an 8x8 Bayer matrix in display coordinates.
    int rank=0;
    for (int bit=1;bit<8;bit*=2)
      rank=rank*4+(((x^y)&bit)?2:0)+((x&bit)?1:0);
    const double dither=(rank+.5)/64-.5;
    const auto channel=[&](uint8_t before,double src) {
      return lighten(before,std::max(0.0,std::min(colour.a,src+dither))*coverage);
    };
    *dest={channel(dest->r,colour.r),channel(dest->g,colour.g),channel(dest->b,colour.b),
           lighten(dest->a,colour.a*coverage)};
  }

  template<size_t capacity,class Transform,class Store>
  void raster(const Polygon<capacity>& path,const Transform& frame,Bounds region,const Store& store) {
    if (region.left>=region.right||region.top>=region.bottom) return;
    auto& p=scratch_->transformed;
    for (size_t i=0;i<path.size;++i) p[i]=frame.place(path.points[i]);
    constexpr int samples=16;
    auto& coverage=scratch_->coverage;
    auto& intersections=scratch_->intersections;
    // Reuse the edges that can cross this row for all of its subpixel samples.
    static_assert(capacity<=256,"Path edge indices fit in one byte");
    std::array<uint8_t,capacity> rowEdges;
    for (int y=region.top;y<region.bottom;++y) {
      size_t edgeCount=0;
      for (size_t i=0,j=path.size-1;i<path.size;j=i++) {
        const auto a=p[i],b=p[j];
        if (std::min(a.y,b.y)<y+1 && std::max(a.y,b.y)>y)
          rowEdges[edgeCount++]=uint8_t(i);
      }
      std::fill(coverage+region.left,coverage+region.right,0);
      for (int sub=0;sub<samples;++sub) {
        const double scan=y+(sub+.5)/samples;
        size_t n=0;
        for (size_t e=0;e<edgeCount;++e) {
          const size_t i=rowEdges[e],j=i?i-1:path.size-1;
          const auto a=p[i],b=p[j];
          if ((a.y>scan)!=(b.y>scan))
            intersections[n++]={a.x+(b.x-a.x)*(scan-a.y)/(b.y-a.y),a.y<b.y?1:-1};
        }
        std::sort(intersections,intersections+n);
        // Canvas uses nonzero winding for fills. Loops in a folded arm
        // can cross each other without cutting a hole in the stroke.
        int winding=0;
        for (size_t i=1;i<n;++i) {
          winding+=intersections[i-1].direction;
          if (!winding) continue;
          const auto x0=intersections[i-1].x,x1=intersections[i].x;
          const int first=std::max(region.left,int(std::floor(x0))),last=std::min(region.right,int(std::ceil(x1)));
          for (int x=first;x<last;++x) coverage[x]+=std::min(x1,x+1.0)-std::max(x0,double(x));
        }
      }
      for (int x=region.left;x<region.right;++x)
        if (coverage[x]>0) store(x,y,coverage[x]/samples);
    }
  }

  template<size_t capacity,class Transform,class Shade>
  void fillShade(const Polygon<capacity>& path,const Transform& frame,const Shade& shade) {
    auto area=bounds(path,frame);
    if (clipped_) area={std::max(area.left,clip_.left),std::max(area.top,clip_.top),
                        std::min(area.right,clip_.right),std::min(area.bottom,clip_.bottom)};
    raster(path,frame,area,[&](int x,int y,double a){
      paint(x,y,shade(Point{x+.5,y+.5}),a);
    });
  }

  template<size_t capacity,class Transform>
  void fill(const Polygon<capacity>& path,const Transform& frame,Rgba colour) {
    fillShade(path,frame,[&](Point){return colour;});
  }

  const Outline& strokeOutline(const Path& line,double width,bool closed,bool round,bool roundJoins=false) {
    auto& path=scratch_->outline;
    path.size=0;
    const size_t size=line.size;
    const double half=width*.5;
    // Keep room for the two offset edges and the round caps.
    size_t extras=path.points.size()-2*(size+unsigned(closed))-(round&&!closed?14:0);
    for (unsigned side=0;side<2;++side) {
      const size_t count=closed?size+1:size;
      for (size_t j=0;j<count;++j) {
        const size_t i=(side?count-1-j:j)%size;
        const auto p=line.points[i];
        const auto before=normal(p-line.points[(i+size-1)%size]);
        const auto after=normal(line.points[(i+1)%size]-p);
        const bool joined=closed||(i>0&&i+1<size);
        const double turn=before.x*after.y-before.y*after.x;
        if (roundJoins&&joined&&extras&&((side==0?turn:-turn)>.12)) {
          const auto first=side?after*(-1):before,last=side?before*(-1):after;
          const double angle=std::atan2(first.y,first.x);
          const double sweep=std::atan2(first.x*last.y-first.y*last.x,first.x*last.x+first.y*last.y);
          const int segments=std::min(int(extras),int(std::ceil(std::abs(sweep)*3)));
          for (int j=0;j<=segments;++j) {
            const double a=angle+sweep*j/segments;
            path.add(p+Point{std::cos(a)*half,std::sin(a)*half});
          }
          extras-=segments;
        } else {
          const auto offset=joined?join(before,after,half):(i?before:after)*half;
          path.add(side?p-offset:p+offset);
        }
      }
      if (round&&!closed) {
        const auto p=line.points[side?0:size-1];
        const auto direction=side?normal(p-line.points[1]):normal(p-line.points[size-2]);
        constexpr double step=tau/16;
        for (int i=1;i<8;++i) {
          const double c=std::cos(i*step),s=std::sin(i*step);
          path.add(p+Point{direction.x*c-direction.y*s,direction.x*s+direction.y*c}*half);
        }
      }
    }
    return path;
  }

  template<class Transform>
  void stroke(const Path& line,const Transform& frame,double width,Rgba colour,
              bool closed=false,bool round=false,bool roundJoins=false) {
    fill(strokeOutline(line,width,closed,round,roundJoins),frame,colour);
  }

  void detailStroke(const Path& path,const Frame& frame,double width,Rgba colour,
                    bool closed=false,bool round=false,double hairlineLoss=.05) {
    // Canvas spreads a hairline over one pixel. In a 256-position sweep,
    // short fins and stems lost about 5% of the ideal geometric coverage.
    // Fade that correction away as the projected stroke reaches one pixel.
    const double deviceWidth=width*std::sqrt(frame.scale*frame.scaleY);
    if (deviceWidth<=0) return;
    if (deviceWidth<1) {
      const double ink=deviceWidth*(1-std::min(hairlineLoss,1-deviceWidth));
      colour.a=clampByte(colour.a*ink);
      width/=deviceWidth;
    }
    // Preserve the sharp fold where each fine Koi tail contour rejoins.
    // A truncated miter leaves a hole close to the body.
    stroke(path,frame,width,colour,closed,round,closed&&deviceWidth<1);
  }

  void ray(Point from,Point to,const Frame& frame,double width,Rgba colour) {
    Path path;path.add(from);path.add(to);detailStroke(path,frame,width,colour);
  }

  void oval(Point at,double rx,double ry,const Frame& frame,Rgba colour) {
    Path path;
    for (int i=0;i<32;++i) {
      const double a=i*tau/32;
      path.add(at+Point{rx*std::cos(a),ry*std::sin(a)});
    }
    fill(path,frame,colour);
  }

  bool prepare() {
    blocks_.reset(new(std::nothrow) BlockGrid);
    scratch_.reset(new(std::nothrow) Scratch);
    failed_=!blocks_||!scratch_;
    return !failed_;
  }

  void finish() { scratch_.reset();mask_.reset(); }

  bool beginClip(const Path& path,const Frame& frame) {
    clip_=bounds(path,frame);
    const size_t needed=(clip_.right-clip_.left)*(clip_.bottom-clip_.top);
    if (needed>maskCapacity_) {
      std::unique_ptr<uint8_t[]> next(new(std::nothrow) uint8_t[needed]);
      if (!next) {failed_=true;return false;}
      mask_=std::move(next);
      maskCapacity_=needed;
    }
    if (needed) std::fill_n(mask_.get(),needed,0);
    raster(path,frame,clip_,[&](int x,int y,double a){
      mask_[(y-clip_.top)*(clip_.right-clip_.left)+x-clip_.left]=clampByte(a*255);
    });
    clipped_=true;
    return true;
  }

  void endClip() { clipped_=false; }

};

}  // namespace wook
