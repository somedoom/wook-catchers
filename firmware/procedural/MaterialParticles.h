#pragma once

#include "FoamMotion.h"
#include "InkPlume.h"
#include "MaterialWake.h"
#include "MossMotion.h"
#include "LavaMotion.h"
#include "Soap.h"

namespace wook {

struct Particle {
  struct FoilState { double angle,spin,age; };
  double x,y,r,vx,vy,phase;
  union { FoilState foil; LavaState lava; FoamState foam; uint16_t mossSlot; };
  // Pack the material ID beside the tint index so the particle types fit
  // the original foil slot. A mixed take still has one 440-particle budget.
  uint32_t tintSolid;
  uint16_t tintTrack:9,root:3;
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
static_assert(PaletteBank::capacity<512,"Palette indices fit the particle slot");
static_assert(sizeof(Particle)<=88,"Keep the original particle slot size");

class MaterialParticles {
 public:
  static constexpr size_t capacity=440;
  static constexpr int gridSide=16;

  struct Workspace {
    MaterialWake::Workspace wake;
    std::array<int16_t,gridSide*gridSide> head,tail;
    std::array<int16_t,capacity> next;
    std::array<bool,capacity> drained;
  };

  const Particle* bodies() const { return bodies_.data(); }
  size_t size() const { return count_; }
  double time() const { return time_; }
  size_t lavaCount() const { return lavaCount_; }
  size_t foamCount() const { return foamCount_; }
  size_t mossCount() const { return mossCount_; }
  const MossState& moss(const Particle& b) const { return moss_->states[b.mossSlot]; }
  InkPlume* ink() const { return ink_ && ink_->wet()?ink_.get():nullptr; }
  const InkPlume* inkState() const { return ink_.get(); }
  bool ready() const { return !allocationFailed_ && (!ink_ || ink_->ready()); }

  template<class Reader>
  bool restore(Reader& reader, double time, size_t count, bool wet, bool tagged,double foilRadiusLimit=12,uint8_t version=0) {
    if (count > capacity) return false;
    time_ = time;
    count_ = count;
    wet_ = wet;
    lavaCount_ = foamCount_ = mossCount_ = 0;
    if (moss_) moss_->occupied.fill(false);
    for (size_t i = 0; i < count; ++i) {
      auto& b = bodies_[i];
      b.material = tagged?reader.byte():4;
      b.site=255;
      b.root=0;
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
      } else if (b.material==17 && version>=22) {
        ++foamCount_;
        b.foam={};
        reader.numbers(b.phase,b.foam.age,b.foam.warmth,b.foam.angle,b.foam.aspect);
        // Heat exchanged later in a tick can put a live cell below its next drainage threshold.
        if (b.r<.75||b.r>28||b.foam.age<0||b.foam.warmth< -32||b.foam.warmth>1||
            b.foam.angle<0||b.foam.angle>tau+1e-6||b.foam.aspect<.8299||b.foam.aspect>1.2101) return false;
      } else if (b.material==10 && version>=23) {
        auto* moss=makeMoss(b);
        if (!moss) return false;
        reader.numbers(b.phase,moss->ax,moss->ay,moss->age,moss->size,moss->reach,moss->lean,
                       moss->press,moss->squash,moss->rate,moss->charge);
        const auto capsule=reader.byte();
        moss->capsule=capsule!=0;
        if (b.r<.75 || b.r>16 || moss->age<0 || moss->size<.15 || moss->size>2.5 ||
            moss->reach<0 || moss->reach>73 || std::abs(moss->lean)>32 || capsule>1 ||
            std::abs(moss->ax)>270 || std::abs(moss->ay)>270 || moss->press<0 || moss->press>1 ||
            std::abs(moss->squash)>1.5 || std::abs(moss->rate)>32 || moss->charge<0 || moss->charge>2)
          return false;
      } else return false;
      b.colour(reader.tint());
      if (!reader.good()) return false;
    }
    return !wet || wake_.restore(reader);
  }

  void clear() {
    count_=lavaCount_=foamCount_=mossCount_=0; time_=0; wake_.clear(); wet_=false;
    if (ink_) ink_->clear();
    if (moss_) moss_->occupied.fill(false);
    allocationFailed_=false;
  }

  void emit(const Deposit& d,PaintTint tint,uint8_t site=255,uint8_t stops=0) {
    if (d.material==5) {
      if (!ink_) ink_.reset(new(std::nothrow) InkPlume);
      if (!ink_) {allocationFailed_=true;return;}
      ink_->emit(d,tint,stops);
      return;
    }
    const bool lava=d.material==6,foam=d.material==17,moss=d.material==10;
    if (moss && site==255 && pressMoss(d)) return;
    MaterialRandom random(d.seed);
    const int count=depositCount(d.material);
    const double spread=lava?5:foam?8:moss?7:10, radius=lava?6.7:foam?6.4:moss?3.6:2.5;
    for (int i=0; i<count; ++i) {
      const double phi=random.next()*tau, distance=d.scale*spread*std::sqrt(random.next());
      const double r=std::max(.75,radius*d.scale*(.62+.70*random.next())*(.84+.32*d.pressure));
      const double c=std::cos(phi),s=std::sin(phi);
      const double spin=(random.next()-.5)*4,phase=random.next()*tau;
      const double warmth=.79+random.next()*.21;
      const double aspect=.83+.38*random.next();
      if (count_==capacity) retire();
      auto& b=bodies_[count_++];
      const double launch=lava?(i?28:5):foam||moss?5:43;
      b.x=d.x+c*distance;b.y=d.y+s*distance;b.r=lava&&i?r*.63:r;
      b.vx=d.dx*1.1+c*launch;b.vy=d.dy*1.1+s*launch;
      b.phase=phase;b.material=d.material;b.site=site;b.root=i;b.colour(tint);
      if (lava) {
        b.lava={warmth,0,0};
        ++lavaCount_;
      } else if (foam) {
        b.foam={0,warmth,float(phi),float(aspect)};
        ++foamCount_;
      } else if (moss) {
        auto* state=makeMoss(b);
        if (!state) { --count_;return; }
        const double size=d.scale*(site==255?1:.63);
        const double reach=(12+random.next()*17)*size,lean=(random.next()-.5)*25*size;
        *state={b.x,b.y,0,size,reach,lean,0,0,0,0,random.next()<.16};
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
      else removed(bodies_[i]);
    }
    count_=output;
  }

  void stir(Workspace& work,double x,double y,double dx,double dy,double scale) {
    wake_.stir(work.wake,x,y,dx,dy,scale);
    if (ink_) ink_->stir(x,y,dx,dy,scale);
    for (size_t i=0; i<count_; ++i) {
      auto& b=bodies_[i];
      const double w=std::max(0.0,1-std::hypot(b.x-x,b.y-y)/(b.r+25*scale));
      if (b.material==10) {
        auto& moss=moss_->states[b.mossSlot];
        moss.press=std::max(moss.press,w);
      }
      if (!w) continue;
      b.vx=std::max(-120.0,std::min(120.0,b.vx+dx*w*2.7));
      b.vy=std::max(-120.0,std::min(120.0,b.vy+dy*w*2.7));
      if (b.material==6) b.lava.warmth=std::min(1.0,b.lava.warmth+w*std::hypot(dx,dy)*.022);
      else if (b.material==4) b.foil.spin=std::max(-7.0,std::min(7.0,b.foil.spin+w*(dx-dy)*.13));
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
    const bool different=lavaCount_!=count_ && foamCount_!=count_ && mossCount_!=count_ &&
                         (lavaCount_||foamCount_||mossCount_);
    const bool mixed=(count_&&(filmCount||different)) || (inky&&(count_||filmCount));
    if (mixed) {
      if (inky) ink_->share([&](double x,double y,double vx,double vy,double r,double weight){
        MaterialWake::feed(work.wake,x,y,vx,vy,r,weight);
      });
      for (size_t i=0; i<count_; ++i) wake_.collect(work.wake,bodies_[i],1);
      for (size_t i=0; i<filmCount; ++i) wake_.collect(work.wake,films[i],.36);
      wake_.advance(work.wake);
      for (size_t i=0; i<count_; ++i) wake_.move(bodies_[i],bodies_[i].material==17);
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
    const double foamGain=1-std::exp(-materialStep*5.6*.66);
    const double mossGain=1-std::exp(-materialStep*3.8*.66);
    const auto firstFoam=foamCount_;
    for (size_t i=0; i<count_; ++i) {
      auto& b=bodies_[i];
      const bool lava=b.material==6,foam=b.material==17,moss=b.material==10;
      if (vortex) vortex->push(b,lava?4.5:foam?5.6:moss?3.8:7.6);
      else modeCurrent(b,mode,flowTime,folds,lava?lavaGain:foam?foamGain:moss?mossGain:foilGain,grip);
      work.drained[i]=false;
      if (lava) moveLava(b,time_,mode==6);
      else if (moss) moveMoss(b,moss_->states[b.mossSlot],time_);
      else if (!foam) moveFoil(b);
      else if (!moveFoam(b,time_,[&](const Particle& cell){releaseFoam(cell);})) {
        work.drained[i]=true;
        --foamCount_;
        continue;
      }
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
    if (foamCount_!=firstFoam) {
      size_t kept=0;
      for (size_t i=0;i<count_;++i) if (!work.drained[i]) bodies_[kept++]=bodies_[i];
      count_=kept;
    }
    for (size_t i=0; i<count_; ++i) wall(bodies_[i]);
  }

 private:
  static constexpr int origin=3, none=-1;
  std::array<Particle,capacity> bodies_;
  MaterialWake wake_;
  std::unique_ptr<InkPlume> ink_;
  struct MossPool {
    std::array<MossState,capacity> states;
    std::array<bool,capacity> occupied{};
  };

  std::unique_ptr<MossPool> moss_;
  size_t count_=0,lavaCount_=0,foamCount_=0,mossCount_=0;
  double time_=0;
  bool wet_=false,allocationFailed_=false;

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
    const double nx=dx/d,ny=dy/d,normal=std::max(0.0,b.vx*nx+b.vy*ny)*(b.material==6?1:b.material==17?1.1:b.material==10?1.02:1.12);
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
    if (a.material==b.material && (a.material==4||a.material==10)) {
      contactFlakes(a,b);
      return;
    }
    const double dx=b.x-a.x,dy=b.y-a.y,reach=std::max(48.0,1.48*(a.r+b.r));
    if (std::abs(dx)>=reach||std::abs(dy)>=reach) return;
    const double d=std::hypot(dx,dy);
    const bool foamA=a.material==17,foamB=b.material==17;
    if (foamA&&foamB) contactFoam(a,b,dx,dy,d);
    else if (a.material==6&&b.material==6) joinLava(a,b,dx,dy,d,lamp);
    else {
      if (foamA&&b.material==6) warmFoam(a,b,d);
      if (foamB&&a.material==6) warmFoam(b,a,d);
      mixedContact(a,b,dx,dy,d,density(a.material),density(b.material),foamA||foamB?.24:.07,
                   spin(a),spin(b),false,
                   (a.material==4&&b.material==10)||(a.material==10&&b.material==4));
    }
  }

  static void contactFilm(Particle& a,SoapFilm& b) {
    const double dx=b.x-a.x,dy=b.y-a.y,reach=a.r+b.r;
    const double limit=a.material==17?reach*1.28:reach;
    if (std::abs(dx)>=limit||std::abs(dy)>=limit) return;
    const double d=std::hypot(dx,dy),contact=1-d/reach;
    if (contact<=0 && (a.material!=17 || contact<-.28)) return;
    if (a.material==6&&a.lava.warmth>.44) {
      b.popped=true;
      return;
    }
    if (contact>0) {
      b.axis=std::atan2(dy,dx);
      b.squash=std::max(b.squash,std::min(.26,contact*.46));
    }
    mixedContact(a,b,dx,dy,d,density(a.material),.08,.24,spin(a),nullptr,a.material==17);
  }

  template<class Body>
  static void mixedContact(Particle& a,Body& b,double dx,double dy,double d,
                           double densityA,double densityB,double bounce,double* spinA,double* spinB,
                           bool raft=false,bool lodged=false) {
    const double reach=a.r+b.r,contact=1-d/reach;
    const double overlap=reach*(lodged?.55:raft?.91:.98)-d;
    if (overlap<=0 && ((!raft&&!lodged) || contact<-.28)) return;
    const double nx=d?dx/d:1,ny=d?dy/d:0;
    const double aMass=a.r*a.r*densityA,bMass=b.r*b.r*densityB,share=bMass/(aMass+bMass);
    const double vx=b.vx-a.vx,vy=b.vy-a.vy,normal=std::min(0.0,vx*nx+vy*ny);
    const double push=std::max(0.0,overlap)*(lodged?.08:.58);
    double impulse=overlap>0?normal*(1+bounce):0,drag=overlap>0?.085:0;
    if (raft||lodged) {
      const double grip=std::max(0.0,1-std::hypot(vx,vy)/155)*std::min(1.0,(contact+.28)*4);
      impulse+=std::max(0.0,-overlap)*grip*materialStep*(lodged?95:52);
      drag=std::max(drag,grip*(lodged?.58:.16));
    }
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

  static int depositCount(uint8_t material) {
    return material==6?2:material==17?3:material==10?5:6;
  }

  static double density(uint8_t material) {
    return material==4?.2:material==17?.08:1;
  }

  static double* spin(Particle& b) { return b.material==4?&b.foil.spin:nullptr; }

  static void warmFoam(Particle& foam,const Particle& lava,double distance) {
    const double contact=std::max(0.0,1-distance/(foam.r+lava.r));
    foam.foam.warmth-=materialStep*contact*lava.lava.warmth*4;
  }

  void releaseFoam(const Particle& cell) {
    for (size_t i=0;i<count_;++i) {
      auto& other=bodies_[i];
      if (other.material!=17) continue;
      const double dx=other.x-cell.x,dy=other.y-cell.y;
      const double weight=std::max(0.0,1-std::hypot(dx,dy)/24);
      other.vx+=dx*weight*6;
      other.vy+=dy*weight*6;
    }
  }

  void removed(const Particle& b) {
    if (b.material==6) --lavaCount_;
    else if (b.material==17) --foamCount_;
    else if (b.material==10) {moss_->occupied[b.mossSlot]=false;--mossCount_;}
  }

  double deposits(uint8_t material) const {
    const size_t count=material==6?lavaCount_:material==17?foamCount_:material==10?mossCount_:
                       count_-lavaCount_-foamCount_-mossCount_;
    return double(count)/depositCount(material);
  }

  MossState* makeMoss(Particle& b) {
    if (!moss_) moss_.reset(new(std::nothrow) MossPool);
    if (!moss_) {allocationFailed_=true;return nullptr;}
    const auto free=std::find(moss_->occupied.begin(),moss_->occupied.end(),false);
    if (free==moss_->occupied.end()) {allocationFailed_=true;return nullptr;}
    *free=true;
    b.mossSlot=free-moss_->occupied.begin();
    ++mossCount_;
    return &moss_->states[b.mossSlot];
  }

  bool pressMoss(const Deposit& d) {
    bool planted=false;
    for (size_t i=0;i<count_;++i) {
      const auto& b=bodies_[i];
      if (b.material!=10) continue;
      auto& moss=moss_->states[b.mossSlot];
      const double root=std::hypot(d.x-moss.ax,d.y-moss.ay);
      const double crown=std::hypot(d.x-b.x,d.y-b.y);
      moss.press=std::max(moss.press,1-std::min(root,crown)/(d.scale*22));
      planted=planted||root<d.scale*6;
    }
    return planted;
  }

  void retire() {
    const double threshold=.87*std::max({deposits(4),deposits(6),deposits(17),deposits(10)});
    size_t i=0;
    while (deposits(bodies_[i].material)<threshold) ++i;
    removed(bodies_[i]);
    for (++i;i<count_;++i) bodies_[i-1]=bodies_[i];
    --count_;
  }
};

} // namespace wook
