#pragma once

#include "MaterialDisplay.h"
#include <memory>
#include <new>

namespace wook {

// Ring images are scratch generated from the active paint dish at the recorded
// sample cues. Keep the original resolution as the rings shrink toward center.
class BloomRaster {
 public:
  void clear() {
    for (auto& ring:rings_) {
      ring.paint.reset();
      ring.response.reset();
      ring.id=0;
    }
    failed_=false;
  }

  bool ready() const { return !failed_; }

  void sample(const MaterialReplay& scene,Rgba* source,bool response) {
    const auto& bloom=*scene.bloom();
    if (!bloom.count() || bloom.sealed()) return;
    const auto& ring=bloom.rings()[bloom.count()-1];
    auto& cache=rings_[ring.id%BloomBed::capacity];
    if (cache.id!=ring.id) {
      cache.paint.reset();
      cache.response.reset();
      cache.id=ring.id;
    }
    auto& layer=response?cache.response:cache.paint;
    if (!layer) {
      layer.reset(new(std::nothrow) Plane);
      if (!layer) { failed_=true;return; }
    }
    MaterialDisplay optics(scene);
    for (int y=0;y<displaySide;++y) {
      auto* row=source+y*displaySide;
      if (response) optics.responseRow(y,row);
      else optics.materialRow(y,row);
      for (int x=0;x<displaySide;++x) row[x]=throughCanvas(row[x]);
    }
    const auto read=[&](int x,int y){return source[y*displaySide+x];};
    PaintFootprint fallback;
    const auto* shape=scene.footprint();
    if (!shape) { fallback.measure(read);shape=&fallback; }
    const double phase=scene.artTime();
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x) {
      const auto colour=petal(read,x,y,*shape,ring,phase,response);
      (*layer)[y*displaySide+x]=throughCanvas(colour);
    }
  }

  void draw(const BloomBed& bloom,Rgba* dest,bool response) const {
    std::fill_n(dest,displaySide*displaySide,Rgba{0,0,0,static_cast<uint8_t>(response?0:255)});
    for (size_t i=0;i<bloom.count();++i) {
      const auto& ring=bloom.rings()[i];
      const auto& cache=rings_[ring.id%BloomBed::capacity];
      const auto& layer=response?cache.response:cache.paint;
      if (cache.id!=ring.id||!layer) continue;
      const auto read=[&](int x,int y){return (*layer)[y*displaySide+x];};
      const int lo=std::max(0,int(std::floor(120-120*ring.scale)));
      const int hi=std::min(displaySide,int(std::ceil(120+120*ring.scale)));
      for (int y=lo;y<hi;++y) for (int x=lo;x<hi;++x) {
        const double sx=119.5+(x+.5-120)/ring.scale,sy=119.5+(y+.5-120)/ring.scale;
        over(dest[y*displaySide+x],samplePigment(read,sx,sy));
      }
    }
  }

 private:
  using Plane=std::array<Rgba,displaySide*displaySide>;
  struct Cache {
    std::unique_ptr<Plane> paint,response;
    uint32_t id=0;
  };
  std::array<Cache,BloomBed::capacity> rings_;
  bool failed_=false;

  static void over(Rgba& under,Rgba above) {
    if (!above.a) return;
    const double alpha=above.a/255.0,rest=under.a/255.0*(1-alpha),total=alpha+rest;
    const auto channel=[&](uint8_t a,uint8_t b){return clampByte((a*alpha+b*rest)/total);};
    under={channel(above.r,under.r),channel(above.g,under.g),channel(above.b,under.b),clampByte(total*255)};
  }

  template<class Read>
  static Rgba petal(const Read& read,int x,int y,const PaintFootprint& paint,const BloomBed::Ring& ring,
                    double time,bool response) {
    const double u=x+.5-120,v=y+.5-120,r=std::hypot(u,v);
    if (r<ring.inner||r>BloomBed::radius) return {};
    const double middle=BloomBed::radius*.43;
    const bool inner=ring.inner==0&&r<middle;
    const double seam=ring.inner?ring.inner:middle;
    const double q=inner?r/seam:(r-seam)/(BloomBed::radius-seam);
    const double theta=(std::atan2(v,u)-ring.phase+(inner?tau/16:0))*8/tau;
    const double petal=theta-std::floor(theta+.5);
    const double span=.06+(.37+.06*paint.density)*std::pow(std::sin(tau*.5*std::min(1.0,q)),.72);
    if (q>1||std::abs(petal)>span) return {};
    const double sx=paint.x+paint.width*petal/(2*span);
    const double sy=paint.y+paint.height*(q-.5)*(inner?-1:1);
    const double light=.81+.35*(1-std::abs(petal)/span)+.14*std::cos(q*11+time);
    return samplePigment(read,sx,sy,response?1:light);
  }
};

}  // namespace wook
