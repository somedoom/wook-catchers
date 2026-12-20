#pragma once

#include "InkPlume.h"
#include "MaterialWake.h"
#include "LavaMotion.h"
#include "Soap.h"

namespace wook {

struct Particle {
  struct FoilState { double angle,spin,age; };
  double x,y,r,vx,vy,phase;
  union { FoilState foil; LavaState lava; };
  // Pack the material ID beside the tint index so both particle types fit
  // the original foil slot. A mixed take still has one 440-particle budget.
  uint32_t tintSolid;
  uint16_t tintTrack;
  uint8_t material,site;
  double tintOffset;

  void colour(PaintTint value) {
    tintSolid=value.solid;tintTrack=value.track;tintOffset=value.offset;
  }

  PaintTint tint() const {
    PaintTint value(tintSolid);
    value.track=tintTrack;value.offset=tintOffset;
    return value;
  }
};
static_assert(sizeof(Particle)<=88,"Keep the original particle slot size");

class MaterialParticles {
 public:
  static constexpr size_t capacity=440;
  static constexpr int gridSide=16;

  struct Workspace {
    MaterialWake::Workspace wake;
    std::array<int16_t,gridSide*gridSide> head,tail;
    std::array<int16_t,capacity> next;
  };

  const Particle* bodies() const { return bodies_.data(); }
  size_t size() const { return count_; }
  double time() const { return time_; }
  size_t lavaCount() const { return lavaCount_; }
  InkPlume* ink() const { return ink_ && ink_->wet()?ink_.get():nullptr; }
  const InkPlume* inkState() const { return ink_.get(); }
  bool ready() const { return !inkFailed_ && (!ink_ || ink_->ready()); }

  template<class Reader>
  bool restore(Reader& reader, double time, size_t count, bool wet, bool tagged,double foilRadiusLimit=12) {
    if (count > capacity) return false;
    time_ = time;
    count_ = count;
    wet_ = wet;
    lavaCount_ = 0;
    for (size_t i = 0; i < count; ++i) {
      auto& b = bodies_[i];
      b.material = tagged?reader.byte():4;
      b.site=255;
      reader.numbers(b.x,b.y,b.r,b.vx,b.vy);
      if (b.material==4) {
        b.foil={};
        reader.numbers(b.foil.angle,b.foil.spin,b.phase,b.foil.age);
        if (b.r<.75||b.r>foilRadiusLimit) return false;
      } else if (b.material==6) {
        ++lavaCount_;
        b.lava={};
        reader.numbers(b.phase,b.lava.warmth,b.lava.travelX,b.lava.travelY);
        if (b.r<.45||b.r>26||b.lava.warmth<0||b.lava.warmth>1) return false;
      } else return false;
      b.colour(reader.tint());
      if (!reader.good()) return false;
    }
    return !wet || wake_.restore(reader);
  }

  void clear() {
    count_=lavaCount_=0; time_=0; wake_.clear(); wet_=false;
    if (ink_) ink_->clear();
    inkFailed_=false;
  }

  void emit(const Deposit& d,PaintTint tint,uint8_t site=255,uint8_t stops=0) {
    if (d.material==5) {
      if (!ink_) ink_.reset(new(std::nothrow) InkPlume);
      if (!ink_) {inkFailed_=true;return;}
      ink_->emit(d,tint,stops);
      return;
    }
    MaterialRandom random(d.seed);
    const bool lava=d.material==6;
    const int count=lava?2:6;
    for (int i=0; i<count; ++i) {
      const double phi=random.next()*tau, distance=d.scale*(lava?5:10)*std::sqrt(random.next());
      const double r=std::max(.75,(lava?6.7:2.5)*d.scale*(.62+.70*random.next())*(.84+.32*d.pressure));
      const double c=std::cos(phi),s=std::sin(phi);
      const double spin=(random.next()-.5)*4,phase=random.next()*tau;
      const double warmth=.79+random.next()*.21;
      random.next(); // Aspect is a draw shared with other Studio species.
      if (count_==capacity) retire();
      auto& b=bodies_[count_++];
      const double launch=lava?(i?28:5):43;
      b.x=d.x+c*distance;b.y=d.y+s*distance;b.r=lava&&i?r*.63:r;
      b.vx=d.dx*1.1+c*launch;b.vy=d.dy*1.1+s*launch;
      b.phase=phase;b.material=d.material;b.site=site;b.colour(tint);
      if (lava) {
        b.lava={warmth,0,0};
        ++lavaCount_;
      } else b.foil={phi,spin,0};
    }
  }

  template<class Visit>
  void eachBody(const Visit& visit) {
    for (size_t i=0;i<count_;++i) visit(bodies_[i]);
  }

  void replaceSite(uint8_t site) {
    size_t output=0;
    for (size_t i=0;i<count_;++i) {
      if (bodies_[i].site!=site) bodies_[output++]=bodies_[i];
      else if (bodies_[i].material==6) --lavaCount_;
    }
    count_=output;
  }

  void stir(Workspace& work,double x,double y,double dx,double dy,double scale) {
    wake_.stir(work.wake,x,y,dx,dy,scale);
    if (ink_) ink_->stir(x,y,dx,dy,scale);
    for (size_t i=0; i<count_; ++i) {
      auto& b=bodies_[i];
      const double w=std::max(0.0,1-std::hypot(b.x-x,b.y-y)/(b.r+25*scale));
      if (!w) continue;
      b.vx=std::max(-120.0,std::min(120.0,b.vx+dx*w*2.7));
      b.vy=std::max(-120.0,std::min(120.0,b.vy+dy*w*2.7));
      if (b.material==6) b.lava.warmth=std::min(1.0,b.lava.warmth+w*std::hypot(dx,dy)*.022);
      else b.foil.spin=std::max(-7.0,std::min(7.0,b.foil.spin+w*(dx-dy)*.13));
    }
  }

  void recoil(const SoapFilm& film) {
    for (size_t i=0; i<count_; ++i) {
      auto& f=bodies_[i];
      const double dx=f.x-film.x,dy=f.y-film.y,d=std::hypot(dx,dy);
      const double limit=film.r*2.4+f.r+10;
      if (!d||d>limit) continue;
      const double kick=52*std::min(1.0,film.r/9)*std::min(1.0,7/f.r)*(1-d/limit)/d;
      f.vx+=dx*kick; f.vy+=dy*kick;
    }
  }

  void step(Workspace& work,uint8_t mode,double flowTime,uint8_t folds,SoapFilm* films,size_t filmCount, const FlowGrip& grip = {}, const Vortex* vortex = nullptr) {
    time_+=materialStep;
    const bool inky=ink()!=nullptr;
    const bool mixed=(count_&&(filmCount||(lavaCount_&&lavaCount_!=count_))) || (inky&&(count_||filmCount));
    if (mixed) {
      if (inky) ink_->share([&](double x,double y,double vx,double vy,double r,double weight){
        MaterialWake::feed(work.wake,x,y,vx,vy,r,weight);
      });
      for (size_t i=0; i<count_; ++i) wake_.collect(work.wake,bodies_[i],1);
      for (size_t i=0; i<filmCount; ++i) wake_.collect(work.wake,films[i],.36);
      wake_.advance(work.wake);
      for (size_t i=0; i<count_; ++i) wake_.move(bodies_[i]);
      for (size_t i=0; i<filmCount; ++i) wake_.move(films[i]);
      wet_=true;
    } else {
      if (wet_) wake_.clear();
      work.wake.clearFeed();
      wet_=false;
    }
    if (inky) ink_->advance(materialStep,mode,mode!=20,mixed,
      [&](double x,double y){return vortex?vortex->sample(x,y):modeVelocity(x,y,mode,flowTime,folds,grip);},
      [&](double x,double y){return wake_.sampleAt(x,y);});
    work.head.fill(none);
    const double foilGain=1-std::exp(-materialStep*7.6*.66);
    const double lavaGain=1-std::exp(-materialStep*4.5*.66);
    for (size_t i=0; i<count_; ++i) {
      auto& b=bodies_[i];
      const bool lava=b.material==6;
      if (vortex) vortex->push(b,lava?4.5:7.6);
      else modeCurrent(b,mode,flowTime,folds,lava?lavaGain:foilGain,grip);
      if (lava) moveLava(b,time_,mode==6);
      else moveFoil(b);
      if (inky) ink_->couple(b,b.material,lava?&b.lava.warmth:nullptr);
      const int gx=cell(b.x),gy=cell(b.y);
      neighbors(work,gx,gy,[&](Particle& a){contact(a,b,mode==6);});
      insert(work,gx,gy,i);
    }
    for (size_t i=0; i<filmCount; ++i) {
      auto& b=films[i];
      if (inky) ink_->couple(b,2);
      neighbors(work,cell(b.x),cell(b.y),[&](Particle& a){if (!b.popped) contactFilm(a,b);});
    }
    for (size_t i=0; i<count_; ++i) wall(bodies_[i]);
  }

 private:
  static constexpr int origin=3, none=-1;
  std::array<Particle,capacity> bodies_;
  MaterialWake wake_;
  std::unique_ptr<InkPlume> ink_;
  size_t count_=0,lavaCount_=0;
  double time_=0;
  bool wet_=false,inkFailed_=false;

  static int cell(double p) { return std::floor(p/32)+origin; }

  static void insert(Workspace& work,int x,int y,int16_t value) {
    if (x<0||y<0||x>=gridSide||y>=gridSide) return;
    const int slot=y*gridSide+x;
    work.next[value]=none;
    if (work.head[slot]==none) work.head[slot]=value;
    else work.next[work.tail[slot]]=value;
    work.tail[slot]=value;
  }

  template <class Contact>
  void neighbors(const Workspace& work,int x,int y,const Contact& contact) {
    for (int j=std::max(0,y-2); j<=std::min(gridSide-1,y+2); ++j)
      for (int i=std::max(0,x-2); i<=std::min(gridSide-1,x+2); ++i)
        for (int at=work.head[j*gridSide+i]; at!=none; at=work.next[at]) contact(bodies_[at]);
  }

  static void wall(Particle& b) {
    const double dx=b.x-120,dy=b.y-120,d=std::hypot(dx,dy),overlap=d+b.r-119;
    if (overlap<=0) return;
    const double nx=dx/d,ny=dy/d,normal=std::max(0.0,b.vx*nx+b.vy*ny)*(b.material==6?1:1.12);
    b.x-=overlap*nx;
    b.y-=overlap*ny;
    b.vx-=normal*nx;
    b.vy-=normal*ny;
  }

  static void contactFlakes(Particle& a,Particle& b) {
    const double dx=b.x-a.x,dy=b.y-a.y,reach=a.r+b.r;
    const double target=.95*reach;
    if (std::abs(dx)>=target||std::abs(dy)>=target) return;
    const double d=std::hypot(dx,dy), overlap=target-d;
    if (overlap<=0) return;
    const double nx=d?dx/d:1,ny=d?dy/d:0,share=b.r*b.r/(a.r*a.r+b.r*b.r),push=overlap*.64;
    a.x-=nx*push*share; a.y-=ny*push*share;
    b.x+=nx*push*(1-share); b.y+=ny*push*(1-share);
    const double impulse=std::min(0.0,(b.vx-a.vx)*nx+(b.vy-a.vy)*ny);
    a.vx+=nx*impulse*share; a.vy+=ny*impulse*share;
    b.vx-=nx*impulse*(1-share); b.vy-=ny*impulse*(1-share);
  }

  static void contact(Particle& a,Particle& b,bool lamp) {
    if (a.material==4&&b.material==4) {
      contactFlakes(a,b);
      return;
    }
    const double dx=b.x-a.x,dy=b.y-a.y,reach=std::max(48.0,1.48*(a.r+b.r));
    if (std::abs(dx)>=reach||std::abs(dy)>=reach) return;
    const double d=std::hypot(dx,dy);
    if (a.material==b.material) joinLava(a,b,dx,dy,d,lamp);
    else mixedContact(a,b,dx,dy,d,a.material==4?.2:1,b.material==4?.2:1,.07,
                      a.material==4?&a.foil.spin:nullptr,b.material==4?&b.foil.spin:nullptr);
  }

  static void contactFilm(Particle& a,SoapFilm& b) {
    const double dx=b.x-a.x,dy=b.y-a.y,reach=a.r+b.r;
    if (std::abs(dx)>=reach||std::abs(dy)>=reach) return;
    const double d=std::hypot(dx,dy),contact=1-d/reach;
    if (contact<=0) return;
    if (a.material==6&&a.lava.warmth>.44) {
      b.popped=true;
      return;
    }
    b.axis=std::atan2(dy,dx);
    b.squash=std::max(b.squash,std::min(.26,contact*.46));
    mixedContact(a,b,dx,dy,d,a.material==4?.2:1,.08,.24,
                 a.material==4?&a.foil.spin:nullptr,nullptr);
  }

  template<class Body>
  static void mixedContact(Particle& a,Body& b,double dx,double dy,double d,
                           double densityA,double densityB,double bounce,double* spinA,double* spinB) {
    const double overlap=(a.r+b.r)*.98-d;
    if (overlap<=0) return;
    const double nx=d?dx/d:1,ny=d?dy/d:0;
    const double aMass=a.r*a.r*densityA,bMass=b.r*b.r*densityB,share=bMass/(aMass+bMass);
    const double vx=b.vx-a.vx,vy=b.vy-a.vy,normal=std::min(0.0,vx*nx+vy*ny);
    const double impulse=normal*(1+bounce),drag=.085,push=overlap*.58;
    const double ix=nx*impulse+drag*(vx-nx*normal),iy=ny*impulse+drag*(vy-ny*normal);
    a.x-=nx*push*share;a.y-=ny*push*share;
    b.x+=nx*push*(1-share);b.y+=ny*push*(1-share);
    a.vx+=ix*share;a.vy+=iy*share;
    b.vx-=ix*(1-share);b.vy-=iy*(1-share);
    const double slip=ny*vx-nx*vy;
    if (spinA) *spinA+=drag*share*(slip/std::max(1.0,a.r)-*spinA);
    if (spinB) *spinB+=drag*(1-share)*(slip/std::max(1.0,b.r)-*spinB);
  }

  static void moveFoil(Particle& b) {
    const double drag=std::exp(-1.2*materialStep);
    b.foil.age+=materialStep;
    const double force=18*std::sin(b.foil.age*2.7+b.phase);
    b.foil.angle+=(1.1+b.foil.spin)*materialStep;
    b.vx=std::max(-135.0,std::min(135.0,(b.vx+force*materialStep)*drag));
    b.vy=std::max(-135.0,std::min(135.0,(b.vy+18*materialStep)*drag));
    b.x+=b.vx*materialStep;b.y+=b.vy*materialStep;
  }

  void retire() {
    const double lavaDeposits=lavaCount_/2.0,foilDeposits=(count_-lavaCount_)/6.0;
    const double threshold=.87*std::max(lavaDeposits,foilDeposits);
    size_t i=0;
    while ((bodies_[i].material==6?lavaDeposits:foilDeposits)<threshold) ++i;
    if (bodies_[i].material==6) --lavaCount_;
    for (++i; i<count_; ++i) bodies_[i-1]=bodies_[i];
    --count_;
  }
};

} // namespace wook
