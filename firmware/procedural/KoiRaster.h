#pragma once

#include "MaterialParticles.h"
#include "Pixels.h"

namespace wook {

// Canvas path geometry in fish-local coordinates. A small clipped tile is
// reused for the coat so the fins and the translucent body outline stay below it.
class KoiRaster {
 public:
  template<class Colour,class Stops>
  KoiRaster(const MaterialParticles& particles,const Colour& colourAt,const Stops& stopCount) {
    if (!particles.koiCount()) return;
    blocks_.reset(new(std::nothrow) BlockGrid);
    scratch_.reset(new(std::nothrow) Scratch);
    if (!blocks_||!scratch_) {failed_=true;return;}
    for (size_t i=0;i<particles.size();++i) {
      const auto& body=particles.bodies()[i];
      if (body.material!=19) continue;
      const auto& fish=particles.koi(body);
      const auto tint=body.tint();
      const bool custom=tint.track||tint.solid;
      const auto coat=custom?Coat{}:coatAt(fish.coat);
      std::array<uint32_t,3> colours{coat.ground,coat.patch,coat.secondary};
      if (custom) {
        const auto stops=stopCount(tint);
        for (unsigned j=0;j<colours.size();++j) {
          auto paint=tint;
          paint.offset+=std::round(stops*j/3.0);
          colours[j]=colourAt(paint);
        }
      }
      draw(body,fish,coat,colours,custom);
      if (failed_) break;
    }
    scratch_.reset();
    tile_.reset();
  }

  bool ready() const { return !failed_; }

  void row(int y,Rgba* out,uint8_t* ids) const {
    if (!blocks_) return;
    for (int column=0;column<blocksWide;++column) {
      const auto& block=(*blocks_)[y/blockSide*blocksWide+column];
      if (!block) continue;
      for (int i=0;i<blockSide;++i) {
        const int x=column*blockSide+i;
        const auto fish=(*block)[y%blockSide*blockSide+i];
        if (!fish.a) continue;
        if (ids&&fish.a>out[x].a*.45) ids[x]=19;
        out[x]=overPremultiplied(out[x],fish);
      }
    }
  }

 private:
  struct Point {
    double x,y;
    Point operator+(Point b) const { return {x+b.x,y+b.y}; }
    Point operator-(Point b) const { return {x-b.x,y-b.y}; }
    Point operator*(double gain) const { return {x*gain,y*gain}; }
  };
  struct Frame {
    Point origin;
    double c,s,scale;
    Frame(Point p,double angle,double size) : origin(p),c(std::cos(angle)),s(std::sin(angle)),scale(size) {}
    Point place(Point p) const { return origin+Point{c*p.x-s*p.y,s*p.x+c*p.y}*scale; }
    Point local(Point p) const {
      const auto delta=(p-origin)*(1/scale);
      return {c*delta.x+s*delta.y,c*delta.y-s*delta.x};
    }
  };
  struct Bounds { int left,top,right,bottom; };
  struct Coat {
    uint32_t ground,patch,secondary,edge,net,dorsal,crown;
    bool metallic,flecks,wrap;
    constexpr Coat(uint32_t g=0,uint32_t p=0,uint32_t s=0,uint32_t e=0,uint32_t n=0,
                   uint32_t d=0,uint32_t c=0,bool m=false,bool f=false,bool w=false)
        : ground(g),patch(p),secondary(s),edge(e),net(n),dorsal(d),crown(c),
          metallic(m),flecks(f),wrap(w) {}
  };

  static Coat coatAt(uint8_t index) {
    constexpr uint32_t ivory=0xfff9e9,red=0xf33d19,ink=0x161728,gold=0xffc02c;
    static constexpr Coat coats[]={
    {ivory,red}, {ivory,red,ink,0,0,0,0,false,true},
    {ink,ivory,red,0,0,0,0,false,false,true}, {ivory,0,0,0,0,0,red},
    {ink,ivory,0,0,0,0,0,false,false,true}, {ink,gold,0,0,0,0,0,false,false,true},
    {ink,0xff5424,0,0,0,0,0,false,false,true}, {ivory,0,ink,0,0,0,0,false,true},
    {0x9fc7e5,0,0,0xfb6333,0x294364}, {0xc2deef,0,0,red,0,0x21345e},
    {0x819bb2,0xbd6b2e,0,0,0x394456}, {0xf6f2ea,0xff6620,0,0,0x3b3547,0,0,true},
    {0xff592c,0,0,0,0x712229}, {0xffcb30,0,0,0,0,0,0,true},
    {0xfffcf1,gold,0,0,0,0,0,true}, {ivory,0,ink,0,0,0,red,false,true}
    };
    return coats[index];
  }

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
    void cubic(Point a,Point b,Point end) {
      const Point start=points[size-1];
      for (int i=1;i<=16;++i) {
        const double u=i/16.0,v=1-u;
        add(start*(v*v*v)+a*(3*v*v*u)+b*(3*v*u*u)+end*(u*u*u));
      }
    }
  };

  using Path=Polygon<65>;
  using Outline=Polygon<132>;
  struct Scratch {
    Outline outline;
    std::array<Point,132> transformed;
    double intersections[132],coverage[displaySide];
  };
  std::unique_ptr<Scratch> scratch_;

  static constexpr int blockSide=8,blocksWide=displaySide/blockSide;
  using Block=std::array<Rgba,blockSide*blockSide>;
  using BlockGrid=std::array<std::unique_ptr<Block>,blocksWide*blocksWide>;
  std::unique_ptr<BlockGrid> blocks_;
  std::unique_ptr<Rgba[]> tile_;
  size_t tileCapacity_=0;
  Bounds clip_{};
  bool failed_=false,clipped_=false;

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

  template<size_t capacity>
  static Bounds bounds(const Polygon<capacity>& p,const Frame& f) {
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
    const double alpha=clampByte(src.a*coverage)/255.0,rest=1-alpha;
    const auto channel=[&](uint8_t c,uint8_t before){return clampByte(c*alpha+before*rest);};
    dest={channel(src.r,dest.r),channel(src.g,dest.g),channel(src.b,dest.b),channel(255,dest.a)};
  }

  void paint(int x,int y,Rgba colour,double coverage) {
    if (clipped_) {over(tile(x,y),colour,coverage);return;}
    auto& block=(*blocks_)[y/blockSide*blocksWide+x/blockSide];
    if (!block) {
      if (failed_) return;
      block.reset(new(std::nothrow) Block{});
      if (!block) {failed_=true;return;}
    }
    over((*block)[y%blockSide*blockSide+x%blockSide],colour,coverage);
  }

  Rgba& tile(int x,int y) { return tile_[(y-clip_.top)*(clip_.right-clip_.left)+x-clip_.left]; }

  template<size_t capacity,class Store>
  void raster(const Polygon<capacity>& path,const Frame& frame,Bounds region,const Store& store) {
    if (region.left>=region.right||region.top>=region.bottom) return;
    auto& p=scratch_->transformed;
    for (size_t i=0;i<path.size;++i) p[i]=frame.place(path.points[i]);
    constexpr int samples=16;
    auto& coverage=scratch_->coverage;
    auto& intersections=scratch_->intersections;
    for (int y=region.top;y<region.bottom;++y) {
      std::fill(coverage+region.left,coverage+region.right,0);
      for (int sub=0;sub<samples;++sub) {
        const double scan=y+(sub+.5)/samples;
        size_t n=0;
        for (size_t i=0,j=path.size-1;i<path.size;j=i++) {
          const auto a=p[i],b=p[j];
          if ((a.y>scan)!=(b.y>scan)) intersections[n++]=a.x+(b.x-a.x)*(scan-a.y)/(b.y-a.y);
        }
        std::sort(intersections,intersections+n);
        for (size_t i=1;i<n;i+=2) {
          const auto x0=intersections[i-1],x1=intersections[i];
          const int first=std::max(region.left,int(std::floor(x0))),last=std::min(region.right,int(std::ceil(x1)));
          for (int x=first;x<last;++x) coverage[x]+=std::min(x1,x+1.0)-std::max(x0,double(x));
        }
      }
      for (int x=region.left;x<region.right;++x)
        if (coverage[x]>0) store(x,y,coverage[x]/samples);
    }
  }

  template<size_t capacity>
  void fill(const Polygon<capacity>& path,const Frame& frame,Rgba colour) {
    auto area=bounds(path,frame);
    if (clipped_) area={std::max(area.left,clip_.left),std::max(area.top,clip_.top),
                        std::min(area.right,clip_.right),std::min(area.bottom,clip_.bottom)};
    raster(path,frame,area,[&](int x,int y,double a){
      paint(x,y,colour,a);
    });
  }

  void stroke(const Path& line,const Frame& frame,double width,Rgba colour,bool closed=false) {
    auto& path=scratch_->outline;
    path.size=0;
    const size_t size=line.size;
    for (unsigned side=0;side<2;++side) {
      const size_t count=closed?size+1:size;
      for (size_t j=0;j<count;++j) {
        const size_t i=(side?count-1-j:j)%size;
        const auto p=line.points[i];
        const auto before=normal(p-line.points[(i+size-1)%size]);
        const auto after=normal(line.points[(i+1)%size]-p);
        const auto offset=closed|| (i>0&&i+1<size)?join(before,after,width*.5):
                          (i?before:after)*(width*.5);
        path.add(side?p-offset:p+offset);
      }
    }
    fill(path,frame,colour);
  }

  void ray(Point from,Point to,const Frame& frame,double width,Rgba colour) {
    Path path;path.add(from);path.add(to);stroke(path,frame,width,colour);
  }

  void oval(Point at,double rx,double ry,const Frame& frame,Rgba colour) {
    Path path;
    for (int i=0;i<32;++i) {
      const double a=i*tau/32;
      path.add(at+Point{rx*std::cos(a),ry*std::sin(a)});
    }
    fill(path,frame,colour);
  }

  template<class Bend>
  void blotch(MaterialRandom& random,const Frame& frame,const Bend& bend,
              double u,double y,double w,double h,uint32_t colour,bool outline) {
    const auto at=Point{13-u*25,bend(u)+y};
    const double angle=(random.next()-.5)*1.15,tilt=std::sin(angle),forward=std::cos(angle);
    std::array<Point,16> points;
    for (size_t i=0;i<points.size();++i) {
      const double a=i*tau/16,r=.66+random.next()*.58;
      const double x=w*r*std::cos(a),v=h*r*std::sin(a);
      points[i]=at+Point{x*forward-v*tilt,x*tilt+v*forward};
    }
    Path mark;
    mark.add((points.back()+points.front())*.5);
    for (size_t i=0;i<points.size();++i)
      mark.quad(points[i],(points[i]+points[(i+1)%points.size()])*.5,4);
    --mark.size;
    fill(mark,frame,rgba(colour));
    if (outline) stroke(mark,frame,.44,rgba(0,0x38),true);
  }

  template<class Bend>
  void drawCoat(const Frame& frame,const KoiState& fish,const Coat& coat,
                const std::array<uint32_t,3>& colours,bool custom,const Bend& bend) {
    for (int y=clip_.top;y<clip_.bottom;++y)
      for (int x=clip_.left;x<clip_.right;++x) tile(x,y)=rgba(colours[0]);
    if (coat.edge)
      for (const int side : {-1,1}) oval({4,side*5.1},7.5,1.55,frame,rgba(coat.edge));
    MaterialRandom random(fish.markings);
    if (custom||coat.patch) {
      const int count=2+int(random.next()*3);
      const bool wrap=custom?fish.wrap:coat.wrap;
      for (int i=0;i<count;++i) {
        const double u=.13+i*.68/(count-1)+(random.next()-.5)*.09;
        const double side=(random.next()-.5)*(wrap?2:5),w=(8.7/count+.55)*(.86+.32*random.next());
        const double h=wrap?7:3+random.next()*2.7;
        blotch(random,frame,bend,u,side,w,h,colours[1],custom);
      }
    }
    if (custom||coat.secondary) {
      const int count=coat.flecks?5:3;
      for (int i=0;i<count;++i) {
        const double u=(coat.flecks?.3:.11)+i*.58/count+random.next()*.12;
        const double radius=(coat.flecks?1.25:2.55)*(.8+random.next()*.58),side=(random.next()-.5)*5;
        blotch(random,frame,bend,u,side,radius,radius*1.25,colours[2],custom);
      }
    }
    const double crown=2.4+random.next()*.9,gleam=random.next()*tau;
    if (coat.crown) oval({7.7,0},crown,crown,frame,rgba(coat.crown));
    const int rows=coat.dorsal?2:3;
    for (int row=0;row<rows;++row) for (int j=0;j<8;++j) {
      const double u=.33+j*.072+(row%2)*.035;
      const double x=13-25*u,y=bend(u)+(row-(rows-1)*.5)*2.12;
      if (coat.dorsal) oval({x,y},1,.85,frame,rgba(coat.dorsal));
      else {
        Path scale;
        scale.add({x,y-1.16});scale.quad({x-2.18,y},{x,y+1.16});
        stroke(scale,frame,coat.net?.57:.36,coat.net?rgba(coat.net):rgba(0xffffff,0x42));
      }
    }
    const double ridge=.4+.095*std::sin(gleam+fish.beat*.37);
    for (int y=clip_.top;y<clip_.bottom;++y) for (int x=clip_.left;x<clip_.right;++x) {
      const double t=(frame.local({x+.5,y+.5}).y+6)/12;
      const double shine=coat.metallic?187:38;
      Rgba gradient;
      if (t<ridge) {
        const double q=std::max(0.0,t/ridge);
        const auto light=clampByte(255*q);
        gradient={light,light,light,clampByte(102+(shine-102)*q)};
      } else if (t<.68) gradient=rgba(0xffffff,clampByte(shine*(.68-t)/(.68-ridge)));
      else {
        const double q=std::min(1.0,(t-.68)/.32);
        const auto light=clampByte(255*(1-q));
        gradient={light,light,light,clampByte(112*q)};
      }
      over(tile(x,y),gradient,1);
    }
  }

  void draw(const Particle& body,const KoiState& fish,const Coat& coat,
            const std::array<uint32_t,3>& colours,bool custom) {
    const Frame frame({body.x,body.y},fish.angle,fish.size);
    const double sweep=std::sin(fish.beat);
    const auto bend=[&](double u){return u*u*(5.2*std::sin(fish.beat-4*u)-2.2*fish.turn);};
    const double tail=bend(1),fan=bend(1.22);
    const auto fin=coat.edge?coat.edge:colours[0],line=custom||coat.patch?colours[1]:fin;
    for (const int side : {-1,1}) {
      Path lobe;
      lobe.add({-9,tail});
      lobe.quad({-15,fan+side*4},{-23,fan+side*(7+sweep)});
      lobe.quad({-21,fan+side*2},{-17,fan});
      fill(lobe,frame,rgba(fin,0xbf));
      stroke(lobe,frame,.6,rgba(0xffffff,0x75),true);
      for (int i=1;i<=3;++i)
        ray({-10,tail},{-17-1.5*i,fan+side*(1.6*i+sweep)},frame,.6,rgba(line,0xbb));
      const Frame paddle(frame.place({4,side*3.3}),fish.angle+side*.22*std::cos(fish.beat*.54),fish.size);
      Path wing;
      wing.add({2,0});wing.quad({-1,side*9.0},{-8,side*6.0});wing.add({-3,0});
      fill(wing,paddle,rgba(fin,0xbf));
      stroke(wing,paddle,.47,rgba(0xffffff,0x78));
      for (int i=0;i<3;++i)
        ray({1,0},{-1.0-i*2,side*(4+.9*i)},paddle,.47,rgba(0xffffff,0x78));
    }
    Path hull;
    hull.add({13,0});
    hull.cubic({12,-7},{3,-7},{-3,bend(.62)-3.8});
    hull.quad({-8,bend(.83)-2},{-12,tail-1.3});
    hull.add({-12,tail+1.3});
    hull.quad({-8,bend(.83)+2},{-3,bend(.62)+3.8});
    hull.cubic({3,7},{12,7},{13,0});
    --hull.size;
    stroke(hull,frame,.7,rgba(0xffffff,0x65),true);
    clip_=bounds(hull,frame);
    const size_t needed=(clip_.right-clip_.left)*(clip_.bottom-clip_.top);
    if (needed>tileCapacity_) {
      std::unique_ptr<Rgba[]> next(new(std::nothrow) Rgba[needed]);
      if (!next) {failed_=true;return;}
      tile_=std::move(next);
      tileCapacity_=needed;
    }
    clipped_=true;
    drawCoat(frame,fish,coat,colours,custom,bend);
    clipped_=false;
    raster(hull,frame,clip_,[&](int x,int y,double a){paint(x,y,tile(x,y),a);});
    for (const int side : {-1,1}) {
      Path gill;
      gill.add({6,side*2.4});gill.quad({4.6,side*3.4},{5.2,side*4.8});
      stroke(gill,frame,.5,rgba(0,0x56));
      oval({9,side*3.4},1.15,1.04,frame,rgba(0x141414));
      oval({9.4,side*3.1},.4,.4,frame,rgba(0xffffff));
    }
  }
};

}  // namespace wook
