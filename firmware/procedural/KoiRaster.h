#pragma once

#include "MaterialParticles.h"
#include "PathRaster.h"

namespace wook {

// Canvas path geometry in fish-local coordinates. A small clipped tile is
// reused for the coat so the fins and the translucent body outline stay below it.
class KoiRaster : public PathRaster {
 public:
  template<class Colour,class Stops>
  KoiRaster(const MaterialParticles& particles,const Colour& colourAt,const Stops& stopCount) {
    if (!particles.koiCount()) return;
    if (!prepare()) return;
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
    finish();
  }

  void row(int y,Rgba* out,uint8_t* ids) const { PathRaster::row(y,out,ids,19); }

 private:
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
    if (outline) detailStroke(mark,frame,.44,rgba(0,0x38),true);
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
        detailStroke(scale,frame,coat.net?.57:.36,coat.net?rgba(coat.net):rgba(0xffffff,0x42));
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
      detailStroke(lobe,frame,.6,rgba(0xffffff,0x75),true);
      for (int i=1;i<=3;++i)
        ray({-10,tail},{-17-1.5*i,fan+side*(1.6*i+sweep)},frame,.6,rgba(line,0xbb));
      const Frame paddle(frame.place({4,side*3.3}),fish.angle+side*.22*std::cos(fish.beat*.54),fish.size);
      Path wing;
      wing.add({2,0});wing.quad({-1,side*9.0},{-8,side*6.0});wing.add({-3,0});
      fill(wing,paddle,rgba(fin,0xbf));
      detailStroke(wing,paddle,.47,rgba(0xffffff,0x78));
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
    detailStroke(hull,frame,.7,rgba(0xffffff,0x65),true);
    if (!beginClip(hull,frame)) return;
    drawCoat(frame,fish,coat,colours,custom,bend);
    endClip(hull,frame);
    for (const int side : {-1,1}) {
      Path gill;
      gill.add({6,side*2.4});gill.quad({4.6,side*3.4},{5.2,side*4.8});
      detailStroke(gill,frame,.5,rgba(0,0x56));
      oval({9,side*3.4},1.15,1.04,frame,rgba(0x141414));
      oval({9.4,side*3.1},.4,.4,frame,rgba(0xffffff));
    }
  }
};

}  // namespace wook
