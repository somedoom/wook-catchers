#pragma once

#include "AnemoneMotion.h"
#include "FoamMotion.h"
#include "InkPlume.h"
#include "KoiMotion.h"
#include "JellyMotion.h"
#include "MaterialWake.h"
#include "MossMotion.h"
#include "PlasmaMotion.h"
#include "LavaMotion.h"
#include "Soap.h"

namespace wook {

struct Particle {
  struct FoilState { double angle,spin,age; };
  double x,y,r,vx,vy,phase;
  union { FoilState foil; LavaState lava; FoamState foam; uint16_t mossSlot; uint16_t plasmaSlot; uint16_t reefSlot; };
  // Pack the material ID beside the tint index so the particle types fit
  // the original foil slot. A mixed take still has one 440-particle budget.
  uint32_t tintSolid;
  uint16_t tintTrack:9,root:3,expired:1;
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
  size_t plasmaCount() const { return plasmaCount_; }
  const PlasmaState& plasma(const Particle& body) const { return plasma_->states[body.plasmaSlot]; }
  size_t koiCount() const { return koiCount_; }
  const KoiState& koi(const Particle& body) const { return koi_->state(body.reefSlot); }
  size_t jellyCount() const { return jellyCount_; }
  const JellyState& jelly(const Particle& body) const { return jellies_->state(body.reefSlot); }
  size_t anemoneCount() const { return anemoneCount_; }
  const AnemoneState& anemone(const Particle& body) const { return anemones_->state(body.reefSlot); }
  void release() { plasmaTip_=PlasmaState::noPole;koiTip_=anemoneTip_=jellyTip_=noReefTip; }

  template<class Reader>
  bool restoreReefStrokes(Reader& reader,uint8_t version) {
    return restoreStroke(reader,koiDeck_,19,koiTip_) &&
           (version<26 || restoreStroke(reader,anemoneDeck_,20,anemoneTip_)) &&
           (version<27 || (restoreTip(reader,18,jellyTip_)&&restoreJets(reader)));
  }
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
    lavaCount_ = foamCount_ = mossCount_ = plasmaCount_ = koiCount_ = anemoneCount_ = jellyCount_ = 0;
    if (jellies_) jellies_->clear();
    jetCount_=0;orderedJets_=version>=29;
    if (anemones_) anemones_->clear();
    anemoneDeck_={};
    if (koi_) koi_->occupied.fill(false);
    koiDeck_={};
    if (plasma_) plasma_->occupied.fill(false);
    release();
    if (moss_) moss_->occupied.fill(false);
    for (size_t i = 0; i < count; ++i) {
      auto& b = bodies_[i];
      b.material = tagged?reader.byte():4;
      b.site=255;
      b.root=0;b.expired=false;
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
      } else if (b.material==13 && version>=24) {
        auto* pole=makePlasma(b);
        if (!pole) return false;
        reader.numbers(b.phase,pole->ax,pole->ay,pole->age,pole->size,pole->power,pole->focusX,
                       pole->focusY,pole->density,pole->warmth,pole->arcX,pole->arcY);
        pole->previous=reader.word();
        const auto flags=reader.byte();
        pole->hasArc=flags&1;
        b.expired=bool(flags&2);
        plasma_->expired[b.plasmaSlot]=b.expired;
        if (std::abs(b.x)>270||std::abs(b.y)>270||b.r<.75||b.r>15||pole->age<0||
            pole->power<0||pole->power>1||pole->size<.104||pole->size>2.5||
            pole->density<0||pole->density>51||pole->warmth<0||pole->warmth>1||flags>3||
            std::abs(pole->ax)>270||std::abs(pole->ay)>270||std::abs(pole->arcX)>270||std::abs(pole->arcY)>270||
            std::abs(pole->focusX)>270||std::abs(pole->focusY)>270) return false;
      } else if (b.material==19 && version>=25) {
        auto* fish=makeReef(b,koi_,koiCount_);
        if (!fish) return false;
        reader.numbers(b.phase,fish->ax,fish->ay,fish->age,fish->angle,fish->size,fish->beat,
                       fish->speed,fish->turn,fish->schoolX,fish->schoolY);
        fish->markings=reader.integer();
        fish->coat=reader.byte();
        const auto flags=reader.byte();
        fish->wrap=flags&1;
        b.expired=flags&2;
        if (std::abs(b.x)>300||std::abs(b.y)>300||b.r<1.5||b.r>30||fish->age<0||
            std::abs(fish->ax)>270||std::abs(fish->ay)>270||fish->size<.14||fish->size>3||
            std::abs(b.r-10*fish->size)>1e-6||fish->beat<0||fish->speed<19||fish->speed>34||
            std::abs(fish->turn)>5||flags>3||(fish->coat>=KoiDeck::capacity&&fish->coat!=KoiDeck::none))
          return false;
      } else if (b.material==18 && version>=27) {
        auto* jelly=makeReef(b,jellies_,jellyCount_);
        if (!jelly) return false;
        reader.numbers(b.phase,jelly->age,jelly->size,jelly->angle,jelly->turn,jelly->spin,
                       jelly->swim,jelly->period,jelly->pitch,jelly->hue);
        const auto count=reader.byte(),expired=reader.byte();
        if ((count!=JellyState::irisArms&&count!=JellyState::fullArms)||expired>1||
            std::abs(jelly->spin)>7||std::abs(jelly->turn)>8||
            jelly->size<.07||jelly->size>3.2||std::abs(b.r-18*jelly->size)>1e-6||
            jelly->age<0||jelly->swim<0||jelly->swim>=1||jelly->period<1.57||jelly->period>2.401||
            jelly->pitch<.18||jelly->pitch>.46||jelly->hue<173||jelly->hue>292) return false;
        if (!jelly->allocate(count)) return false;
        const bool fresh=version>=29&&jelly->age==0;
        jelly->stable=version>=29&&!fresh;
        const double c=fresh?std::cos(jelly->angle):0,s=fresh?std::sin(jelly->angle):0;
        for (int i=0;i<count;++i) {
          auto& arm=jelly->arms[i];
          arm.side=2.0*i/(count-1)-1;
          reader.numbers(arm.phase,arm.step);
          if (arm.phase<0||arm.phase>tau||arm.step<.05||arm.step>17) return false;
          for (int j=0;j<=JellyState::segments;++j) {
            auto& node=arm.nodes[j];
            const double x=reader.scalar(600),y=reader.scalar(600);
            const double px=reader.scalar(600),py=reader.scalar(600);
            if (!reader.good()) return false;
            // A zero-tick hatch still has full precision in Studio, but the
            // wire stores its coordinates as floats. Rebuild from binary64
            // geometry only if all four values match the encoded pose.
            if (fresh&&x==px&&y==py) {
              const auto p=hatchPose(b,arm,arm.step*JellyState::segments,c,s,j);
              if (float(p.x)==x&&float(p.y)==y) {
                node.set(false,p.x,p.y,p.x,p.y);
                continue;
              }
            }
            node.set(jelly->stable,x,y,px,py);
          }
        }
        b.expired=expired!=0;
      } else if (b.material==20 && version>=26) {
        auto* reef=makeReef(b,anemones_,anemoneCount_);
        if (!reef) return false;
        reader.numbers(b.phase,reef->ax,reef->ay,reef->age,reef->size,reef->beat,
                       reef->rotation,reef->tilt,reef->recoil,reef->flash);
        reef->seed=reader.integer();
        reef->form=reader.byte();
        reef->colourway=reader.byte();
        const auto count=reader.byte(),expired=reader.byte();
        if (reef->form>=anemoneForms||reef->colourway>1||expired>1||
            std::abs(b.x)>300||std::abs(b.y)>300||std::abs(reef->ax)>270||std::abs(reef->ay)>270||
            reef->age<0||reef->size<.13||reef->size>3||reef->beat<0||reef->rotation<0||
            reef->rotation>tau||reef->tilt<.72||reef->tilt>.98||
            reef->recoil<0||reef->recoil>1||reef->flash<0||reef->flash>1) return false;
        const auto& form=anemoneForm(reef->form);
        if (count<std::floor(form.count*.93*.58+.5)||count>std::floor(form.count*1.07+.5)||
            std::abs(b.r-reef->size*std::max(8.0,form.disc*.69))>1e-6) return false;
        if (!reef->allocate(count)) return false;
        for (int j=0;j<count;++j) {
          const auto swing=reader.scalar(16),speed=reader.scalar(128),tip=reader.scalar(16),tipSpeed=reader.scalar(128);
          const auto draw=reader.scalar(1),impact=reader.scalar(1);
          if (!reader.good()||draw<0||impact<0) return false;
          reef->joints[j]={swing,speed,tip,tipSpeed,draw,impact};
        }
        b.expired=expired!=0;
      } else return false;
      b.colour(reader.tint());
      if (b.material==19 && ((koi(b).coat==KoiDeck::none)!=bool(b.tintTrack||b.tintSolid))) return false;
      if (!reader.good()) return false;
    }
    if (plasmaCount_) {
      for (size_t i=0;i<count_;++i) if (bodies_[i].material==13) {
        const auto previous=plasma(bodies_[i]).previous;
        if (previous!=PlasmaState::noPole && (previous>=bodies_[i].plasmaSlot || previous>=plasmaCount_)) return false;
      }
    }
    return !wet || wake_.restore(reader);
  }

  void clear() {
    count_=lavaCount_=foamCount_=mossCount_=plasmaCount_=koiCount_=anemoneCount_=jellyCount_=0; time_=0;jetCount_=0; wake_.clear(); wet_=false;
    if (ink_) ink_->clear();
    if (moss_) moss_->occupied.fill(false);
    if (plasma_) plasma_->occupied.fill(false);
    if (koi_) koi_->occupied.fill(false);
    if (anemones_) anemones_->clear();
    if (jellies_) jellies_->clear();
    koiDeck_={};anemoneDeck_={};
    release();
    allocationFailed_=false;
  }

  void emit(const Deposit& d,PaintTint tint,uint8_t site=255,uint8_t stops=0) {
    if (d.material==5) {
      if (!ink_) ink_.reset(new(std::nothrow) InkPlume);
      if (!ink_) {allocationFailed_=true;return;}
      ink_->emit(d,tint,stops);
      return;
    }
    const bool lava=d.material==6,foam=d.material==17,moss=d.material==10,plasma=d.material==13,koiFish=d.material==19,polyp=d.material==20,moon=d.material==18;
    if (moss && site==255 && pressMoss(d)) return;
    if (plasma && site==255 && rechargePlasma(d)) {koiTip_=noReefTip;return;}
    if (koiFish && site==255 && !placeKoi(d)) return;
    if (polyp && site==255 && !placeAnemone(d)) return;
    if (moon && site==255 && !placeJelly(d)) return;
    MaterialRandom random(d.seed);
    const int count=depositCount(d.material);
    const double spread=lava?5:foam?8:moss?7:plasma||koiFish||polyp||moon?0:10;
    const double radius=lava?6.7:foam?6.4:moss?3.6:plasma?4:2.5;
    for (int i=0; i<count; ++i) {
      const double phi=random.next()*tau, distance=d.scale*spread*std::sqrt(random.next());
      const double r=std::max(.75,radius*d.scale*(.62+.70*random.next())*(.84+.32*d.pressure));
      const double c=std::cos(phi),s=std::sin(phi);
      const double spin=(random.next()-.5)*4,phase=random.next()*tau;
      const double warmth=.79+random.next()*.21;
      const double aspect=.83+.38*random.next();
      if (count_==capacity) retire();
      auto& b=bodies_[count_++];
      const double launch=lava?(i?28:5):foam||moss||plasma||polyp||moon?5:43;
      b.x=d.x+c*distance;b.y=d.y+s*distance;b.r=lava&&i?r*.63:r;
      b.vx=d.dx*1.1+c*launch;b.vy=d.dy*1.1+s*launch;
      b.phase=phase;b.material=d.material;b.site=site;b.root=i;b.expired=false;b.colour(tint);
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
      } else if (plasma) {
        auto* state=makePlasma(b);
        if (!state) { --count_;return; }
        state->ax=state->focusX=d.x;
        state->ay=state->focusY=d.y;
        state->size=d.scale*(site==255?1:.42);
        state->power=site==255?1:0;
        state->warmth=warmth;
        state->previous=plasmaTip_;
        plasmaTip_=b.plasmaSlot;
        koiTip_=anemoneTip_=noReefTip;
      } else if (koiFish) {
        auto* fish=makeReef(b,koi_,koiCount_);
        if (!fish) { --count_;return; }
        auto& state=*fish;
        state.ax=d.x;state.ay=d.y;
        state.size=d.scale*(site==255?1:.65)*(.84+.32*random.next());
        b.r=10*state.size;
        state.beat=phase;
        state.angle=std::hypot(d.dx,d.dy)>.01?std::atan2(d.dy,d.dx):phi;
        b.vx=24*std::cos(state.angle);b.vy=24*std::sin(state.angle);
        state.speed=19+random.next()*15;
        if (tint.solid||tint.track) state.wrap=random.next()<.4;
        else state.coat=koiDeck_.next(random);
        state.markings=random.state();
        koiTip_=b.reefSlot;
        plasmaTip_=PlasmaState::noPole;
        anemoneTip_=noReefTip;
      } else if (moon) {
        auto* state=makeReef(b,jellies_,jellyCount_);
        if (!state) {--count_;return;}
        if (!hatchJelly(b,*state,random,d.scale,d.pressure,site!=255)) {
          removed(b);--count_;allocationFailed_=true;return;
        }
        release();
        jellyTip_=b.reefSlot;
      } else if (polyp) {
        auto* reef=makeReef(b,anemones_,anemoneCount_);
        if (!reef) {--count_;return;}
        reef->ax=d.x;reef->ay=d.y;
        reef->size=d.scale*(site==255?1:.65)*(.84+.32*random.next());
        reef->beat=phase;
        reef->form=anemoneDeck_.next(random);
        reef->colourway=random.next()<.5?0:1;
        reef->rotation=random.next()*tau;
        reef->tilt=.72+.26*random.next();
        const auto& form=anemoneForm(reef->form);
        b.r=reef->size*std::max(8.0,form.disc*.69);
        const auto count=uint8_t(std::floor(form.count*(.93+.14*random.next())*(site==255?1:.58)+.5));
        reef->seed=random.state();
        if (!reef->allocate(count)) {removed(b);--count_;allocationFailed_=true;return;}
        release();
        anemoneTip_=b.reefSlot;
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
    if (orderedJets_) flushJets(work);
    wake_.stir(work.wake,x,y,dx,dy,scale);
    if (ink_) ink_->stir(x,y,dx,dy,scale);
    for (size_t i=0; i<count_; ++i) {
      auto& b=bodies_[i];
      const double w=std::max(0.0,1-std::hypot(b.x-x,b.y-y)/(b.r+25*scale));
      if (b.material==13 && b.site==255) {
        auto& pole=plasma_->states[b.plasmaSlot];
        const double pull=1-std::hypot(x-b.x,y-b.y)/(90*pole.size);
        if (pull>0) pole.aim(x,y,std::sqrt(pull));
      }
      if (b.material==18) stirJelly(jellies_->state(b.reefSlot),x,y,dx,dy,scale);
      if (b.material==20) {
        auto& reef=anemones_->state(b.reefSlot);
        if (std::hypot(b.x-x,b.y-y)<38*reef.size+15*scale)
          disturbAnemone(b,reef,x,y,dx,dy,12*scale/reef.size);
      }
      if (b.material==10) {
        auto& moss=moss_->states[b.mossSlot];
        moss.press=std::max(moss.press,w);
      }
      if (!w) continue;
      b.vx=std::max(-120.0,std::min(120.0,b.vx+dx*w*2.7));
      b.vy=std::max(-120.0,std::min(120.0,b.vy+dy*w*2.7));
      if (b.material==6) b.lava.warmth=std::min(1.0,b.lava.warmth+w*std::hypot(dx,dy)*.022);
      else if (b.material==18) {
        auto& state=jellies_->state(b.reefSlot);
        state.spin=std::max(-7.0,std::min(7.0,state.spin+w*(dx-dy)*.13));
      } else if (b.material==4) b.foil.spin=std::max(-7.0,std::min(7.0,b.foil.spin+w*(dx-dy)*.13));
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

  void step(Workspace& work,uint8_t mode,double flowTime,uint8_t folds,SoapFilm* films,size_t filmCount, const FlowGrip& grip = {}, const Vortex* vortex = nullptr, bool stableJelly = false) {
    time_+=materialStep;
    const bool inky=ink()!=nullptr;
    const bool different=lavaCount_!=count_ && foamCount_!=count_ && mossCount_!=count_ && plasmaCount_!=count_ && koiCount_!=count_ && anemoneCount_!=count_ && jellyCount_!=count_ &&
                         (lavaCount_||foamCount_||mossCount_||plasmaCount_||koiCount_||anemoneCount_||jellyCount_);
    const bool mixed=(count_&&(filmCount||different)) || (inky&&(count_||filmCount));
    if (mixed) {
      flushJets(work);
      if (inky) ink_->share([&](double x,double y,double vx,double vy,double r,double weight){
        MaterialWake::feed(work.wake,x,y,vx,vy,r,weight);
      });
      for (size_t i=0; i<count_; ++i) wake_.collect(work.wake,bodies_[i],1);
      for (size_t i=0; i<filmCount; ++i) wake_.collect(work.wake,films[i],.36);
      wake_.advance(work.wake);
      for (size_t i=0;i<count_;++i) {
        auto& b=bodies_[i];
        wake_.move(b,b.material==17);
        if (b.material==13) {
          auto& pole=plasma_->states[b.plasmaSlot];
          const auto velocity=wake_.sampleAt(b.x,b.y);
          pole.ax+=materialStep*.72*velocity.x;
          pole.ay+=materialStep*.72*velocity.y;
          const double scale=std::min(1.0,113/std::hypot(pole.ax-120,pole.ay-120));
          pole.ax=120+(pole.ax-120)*scale;
          pole.ay=120+(pole.ay-120)*scale;
        }
      }
      for (size_t i=0; i<filmCount; ++i) wake_.move(films[i]);
      wet_=true;
    } else {
      if (wet_) wake_.clear();
      work.wake.clearFeed();
      wet_=false;
    }
    jetCount_=0;orderedJets_=stableJelly;
    if (inky) ink_->advance(materialStep,mode,mode!=20,mixed,
      [&](double x,double y){return vortex?vortex->sample(x,y):modeVelocity(x,y,mode,flowTime,folds,grip);},
      [&](double x,double y){return wake_.sampleAt(x,y);});
    work.head.fill(none);
    const double foilGain=1-std::exp(-materialStep*7.6*.66);
    const double lavaGain=1-std::exp(-materialStep*4.5*.66);
    const double foamGain=1-std::exp(-materialStep*5.6*.66);
    const double mossGain=1-std::exp(-materialStep*3.8*.66);
    const double plasmaGain=1-std::exp(-materialStep*9*.66);
    const double koiGain=1-std::exp(-materialStep*4.3*.66),anemoneGain=1-std::exp(-materialStep*5.1*.66);
    const double jellyGain=1-std::exp(-materialStep*3.65*.66);
    const auto flow=[&](double x,double y){return vortex?vortex->sample(x,y):modeVelocity(x,y,mode,flowTime,folds,grip);};
    const auto wake=[&](double x,double y){return mixed?wake_.sampleAt(x,y):MaterialVelocity{0,0,false};};
    size_t expired=0;
    for (size_t i=0; i<count_; ++i) {
      auto& b=bodies_[i];
      const bool lava=b.material==6,foam=b.material==17,moss=b.material==10,plasma=b.material==13,koiFish=b.material==19,polyp=b.material==20,moon=b.material==18;
      if (vortex) vortex->push(b,lava?4.5:foam?5.6:moss?3.8:plasma?9:koiFish?4.3:polyp?5.1:moon?3.65:7.6);
      else modeCurrent(b,mode,flowTime,folds,lava?lavaGain:foam?foamGain:moss?mossGain:plasma?plasmaGain:koiFish?koiGain:polyp?anemoneGain:moon?jellyGain:foilGain,grip);
      work.drained[i]=false;
      if (lava) moveLava(b,time_,mode==6);
      else if (moss) moveMoss(b,moss_->states[b.mossSlot],time_);
      else if (plasma) {
        auto& pole=plasma_->states[b.plasmaSlot];
        if (pole.previous!=PlasmaState::noPole && plasma_->expired[pole.previous]) pole.previous=PlasmaState::noPole;
        pole.hasArc=false;
        pole.arcTarget=PlasmaState::noTarget;
        movePlasma(b,pole,time_);
      }
      else if (koiFish) moveKoi(b,koi_->state(b.reefSlot));
      else if (moon) {
        auto& jelly=jellies_->state(b.reefSlot);
        moveJelly(b,jelly,time_,[&](double x,double y,double dx,double dy){
          if (ink_) ink_->stir(x,y,dx*1.75,dy*1.75,jelly.size*.83);
          pushJet({x,y,dx*56,dy*56,b.r*.78});
        });
      }
      else if (polyp) moveAnemone(b,anemones_->state(b.reefSlot),flow,wake);
      else if (!foam) moveFoil(b);
      else if (!moveFoam(b,time_,[&](const Particle& cell){releaseFoam(cell);})) {
        work.drained[i]=true;
        ++expired;
        continue;
      }
      if (inky) ink_->couple(b,b.material,lava?&b.lava.warmth:nullptr);
      if (b.expired) {work.drained[i]=true;++expired;continue;}
      const int gx=cell(b.x),gy=cell(b.y);
      neighbors(work,gx,gy,[&](Particle& a){contact(a,b,mode==6);});
      insert(work,gx,gy,i);
    }
    for (size_t i=0; i<filmCount; ++i) {
      auto& b=films[i];
      if (inky) ink_->couple(b,2);
      neighbors(work,cell(b.x),cell(b.y),[&](Particle& a){if (!b.popped) contactFilm(a,b,i);});
    }
    if (plasmaCount_) updatePlasmaDensity();
    for (size_t i=count_;i>0;--i) if (!work.drained[i-1]) {
      auto& body=bodies_[i-1];
      wall(body);
      if (body.material==18) trailJelly(body,jellies_->state(body.reefSlot),time_,flow,wake,stableJelly,
        [&](double x,double y,double px,double py){jellyGlitter(x,y,px,py);});
    }
    if (plasmaCount_) {
      for (size_t i=0;i<count_;++i) if (bodies_[i].material==13) {
        auto& pole=plasma_->states[bodies_[i].plasmaSlot];
        if (pole.hasArc&&!pole.filmArc) {
          const auto& tip=bodies_[pole.arcTarget];
          pole.arcX=tip.x;
          pole.arcY=tip.y;
        }
      }
    }
    if (expired) {
      size_t kept=0;
      for (size_t i=0;i<count_;++i) {
        if (!work.drained[i]) bodies_[kept++]=bodies_[i];
        else removed(bodies_[i]);
      }
      count_=kept;
    }
    if (stableJelly && jellyCount_) for (size_t i=0;i<count_;++i) {
      auto& body=bodies_[i];
      if (body.material==18) stabilizeJellyMotion(body,jellies_->state(body.reefSlot));
    }
  }

  void resolveFilmArc(size_t index,const SoapFilm& film) {
    if (!plasmaCount_) return;
    for (size_t i=0;i<plasma_->states.size();++i) if (plasma_->occupied[i]) {
      auto& pole=plasma_->states[i];
      if (pole.hasArc&&pole.filmArc&&pole.arcTarget==index) {
        pole.arcX=film.x;
        pole.arcY=film.y;
      }
    }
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

  struct PlasmaPool {
    std::array<PlasmaState,capacity> states;
    std::array<bool,capacity> occupied{},expired{};
    std::array<uint16_t,capacity> indices;
  };
  std::unique_ptr<PlasmaPool> plasma_;
  uint16_t plasmaTip_=PlasmaState::noPole;

  static constexpr uint16_t noReefTip=65535;
  template<class State>
  struct ReefPool {
    static constexpr size_t blockSize=32;
    using Block=std::array<State,blockSize>;
    std::array<std::unique_ptr<Block>,(capacity+blockSize-1)/blockSize> blocks;
    std::array<bool,capacity> occupied{};

    State* allocate(size_t slot) {
      auto& block=blocks[slot/blockSize];
      if (!block) block.reset(new(std::nothrow) Block);
      return block?&state(slot):nullptr;
    }

    State& state(size_t slot) const { return (*blocks[slot/blockSize])[slot%blockSize]; }
    void clear() {
      occupied.fill(false);
      for (auto& block : blocks) block.reset();
    }
  };
  std::unique_ptr<ReefPool<KoiState>> koi_;
  std::unique_ptr<ReefPool<AnemoneState>> anemones_;
  std::unique_ptr<ReefPool<JellyState>> jellies_;
  std::unique_ptr<JellyJet[]> jets_;
  size_t jetCount_=0,jetCapacity_=0;
  KoiDeck koiDeck_;
  AnemoneDeck anemoneDeck_;
  uint16_t koiTip_=noReefTip,anemoneTip_=noReefTip,jellyTip_=noReefTip;
  std::unique_ptr<MossPool> moss_;
  size_t count_=0,lavaCount_=0,foamCount_=0,mossCount_=0,plasmaCount_=0,koiCount_=0,anemoneCount_=0,jellyCount_=0;
  double time_=0;
  bool wet_=false,allocationFailed_=false,orderedJets_=false;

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
    const double nx=dx/d,ny=dy/d,normal=std::max(0.0,b.vx*nx+b.vy*ny)*(b.material==6?1:(b.material==17||b.material==19||b.material==20)?1.1:b.material==10?1.02:b.material==13?1.08:1.12);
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

  void contact(Particle& a,Particle& b,bool lamp) {
    if (a.material==b.material && (a.material==4||a.material==10||a.material==18||a.material==20)) {
      contactFlakes(a,b);
      return;
    }
    const double dx=b.x-a.x,dy=b.y-a.y,reach=std::max(48.0,1.48*(a.r+b.r));
    if (std::abs(dx)>=reach||std::abs(dy)>=reach) return;
    const double d=std::hypot(dx,dy);
    if (a.material==19&&b.material==19) {
      schoolKoi(a,b,koi_->state(a.reefSlot),koi_->state(b.reefSlot),dx,dy,d);
      contactFlakes(a,b);
      return;
    }
    if (a.material==20) visitAnemone(a,b,d);
    if (b.material==20) visitAnemone(b,a,d);
    const bool foamA=a.material==17,foamB=b.material==17;
    if (foamA&&foamB) contactFoam(a,b,dx,dy,d);
    else if (a.material==6&&b.material==6) joinLava(a,b,dx,dy,d,lamp);
    else if (a.material==13&&b.material==13&&d<36) {
      const double sign=std::cos(a.phase)*std::cos(b.phase)>0?-1:1;
      const double k=sign*.28*(1-d/36),nx=d?dx/d:1,ny=d?dy/d:0;
      a.vx+=nx*k;a.vy+=ny*k;b.vx-=nx*k;b.vy-=ny*k;
    }
    else {
      if (a.material!=b.material) {
        if (a.material==13) discharge(a,b,d,uint16_t(&b-bodies_.data()),false,b.material==4,b.material==10);
        if (b.material==13) discharge(b,a,d,uint16_t(&a-bodies_.data()),false,a.material==4,a.material==10);
      }
      if (foamA&&b.material==13) warmFoam(a,plasma(b).warmth,b.r,d);
      if (foamB&&a.material==13) warmFoam(b,plasma(a).warmth,a.r,d);
      if (foamA&&b.material==6) warmFoam(a,b.lava.warmth,b.r,d);
      if (foamB&&a.material==6) warmFoam(b,a.lava.warmth,a.r,d);
      mixedContact(a,b,dx,dy,d,density(a.material),density(b.material),foamA||foamB?.24:.07,
                   spin(a),spin(b),false,
                   (a.material==4&&b.material==10)||(a.material==10&&b.material==4));
    }
  }

  void contactFilm(Particle& a,SoapFilm& b,size_t index) {
    const double dx=b.x-a.x,dy=b.y-a.y,reach=a.r+b.r;
    const double limit=a.material==13?std::max(48.0,1.48*reach):a.material==17?reach*1.28:reach;
    if (std::abs(dx)>=limit||std::abs(dy)>=limit) return;
    const double d=std::hypot(dx,dy),contact=1-d/reach;
    if (a.material==13) {
      discharge(a,b,d,index,true,false,false);
      if (contact>0) b.popped=true;
      return;
    }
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
    return material==6?2:material==17?3:material==10?5:(material==13||material==18||material==19||material==20)?1:6;
  }

  static double density(uint8_t material) {
    return material==4?.2:material==17?.08:1;
  }

  double* spin(Particle& b) {
    if (b.material==18) return &jellies_->state(b.reefSlot).spin;
    return b.material==4?&b.foil.spin:nullptr;
  }

  static void warmFoam(Particle& foam,double warmth,double radius,double distance) {
    const double contact=std::max(0.0,1-distance/(foam.r+radius));
    foam.foam.warmth-=materialStep*contact*warmth*4;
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
    else if (b.material==19) {
      koi_->occupied[b.reefSlot]=false;
      --koiCount_;
      if (koiTip_==b.reefSlot) koiTip_=noReefTip;
    } else if (b.material==18) {
      jellies_->state(b.reefSlot).arms.reset();
      jellies_->occupied[b.reefSlot]=false;
      --jellyCount_;
      if (jellyTip_==b.reefSlot) jellyTip_=noReefTip;
    } else if (b.material==20) {
      anemones_->state(b.reefSlot).joints.reset();
      anemones_->occupied[b.reefSlot]=false;
      --anemoneCount_;
      if (anemoneTip_==b.reefSlot) anemoneTip_=noReefTip;
    } else if (b.material==13) {
      plasma_->occupied[b.plasmaSlot]=false;
      --plasmaCount_;
      if (plasmaTip_==b.plasmaSlot) plasmaTip_=PlasmaState::noPole;
      for (size_t i=0;i<plasma_->states.size();++i)
        if (plasma_->occupied[i] && plasma_->states[i].previous==b.plasmaSlot)
          plasma_->states[i].previous=PlasmaState::noPole;
    }
  }

  double deposits(uint8_t material) const {
    const size_t count=material==6?lavaCount_:material==17?foamCount_:material==10?mossCount_:
                       material==13?plasmaCount_:material==18?jellyCount_:material==19?koiCount_:material==20?anemoneCount_:
                       count_-lavaCount_-foamCount_-mossCount_-plasmaCount_-koiCount_-anemoneCount_-jellyCount_;
    return double(count)/depositCount(material);
  }

  template<class Reader,class Deck>
  bool restoreStroke(Reader& reader,Deck& deck,uint8_t material,uint16_t& tipSlot) {
    return deck.restore(reader)&&restoreTip(reader,material,tipSlot);
  }

  template<class Reader>
  bool restoreTip(Reader& reader,uint8_t material,uint16_t& tipSlot) {
    const auto tip=reader.word();
    if (tip!=noReefTip) {
      if (tip>=count_||bodies_[tip].material!=material||bodies_[tip].expired) return false;
      tipSlot=bodies_[tip].reefSlot;
    }
    return reader.good();
  }

  template<class State>
  State* makeReef(Particle& b,std::unique_ptr<ReefPool<State>>& pool,size_t& count) {
    if (!pool) pool.reset(new(std::nothrow) ReefPool<State>);
    if (!pool) {allocationFailed_=true;return nullptr;}
    const auto slot=std::find(pool->occupied.begin(),pool->occupied.end(),false);
    if (slot==pool->occupied.end()) {allocationFailed_=true;return nullptr;}
    b.reefSlot=slot-pool->occupied.begin();
    auto* state=pool->allocate(b.reefSlot);
    if (!state) {allocationFailed_=true;return nullptr;}
    *slot=true;
    ++count;
    *state={};
    return state;
  }

  void visitAnemone(Particle& b,const Particle& visitor,double distance) {
    if (visitor.material!=19 && visitor.material!=6) return;
    auto& reef=anemones_->state(b.reefSlot);
    if (distance<b.r+visitor.r+12*reef.size)
      disturbAnemone(b,reef,visitor.x,visitor.y,visitor.vx*materialStep,visitor.vy*materialStep,visitor.r/reef.size+4);
  }

  // The previous swim feeds the Float32 current before the next gaze or
  // brush stir. Replay those additions in the same order as Studio.
  void flushJets(Workspace& work) {
    for (size_t i=0;i<jetCount_;++i) {
      const auto& jet=jets_[i];
      MaterialWake::feed(work.wake,jet.x,jet.y,jet.dx,jet.dy,jet.r,.8);
    }
    jetCount_=0;
  }

  void pushJet(const JellyJet& jet) {
    if (jetCount_==jetCapacity_) {
      const size_t size=std::min(size_t(capacity),std::max(size_t(16),jetCapacity_*2));
      if (size==jetCapacity_) {allocationFailed_=true;return;}
      std::unique_ptr<JellyJet[]> next(new(std::nothrow) JellyJet[size]);
      if (!next) {allocationFailed_=true;return;}
      if (jetCount_) std::copy_n(jets_.get(),jetCount_,next.get());
      jets_=std::move(next);
      jetCapacity_=size;
    }
    jets_[jetCount_++]=jet;
  }

  template<class Reader>
  bool restoreJets(Reader& reader) {
    const auto count=reader.word();
    if (count>capacity) return false;
    for (size_t i=0;i<count;++i) {
      JellyJet jet;
      reader.numbers(jet.x,jet.y,jet.dx,jet.dy,jet.r);
      if (!reader.good()||std::abs(jet.x)>320||std::abs(jet.y)>320||
          std::hypot(jet.dx,jet.dy)>56.0001||jet.r<.5||jet.r>45) return false;
      pushJet(jet);
      if (allocationFailed_) return false;
    }
    return true;
  }

  bool placeJelly(const Deposit& d) {
    if (jellyTip_!=noReefTip) for (size_t i=0;i<count_;++i) {
      const auto& b=bodies_[i];
      if (b.material!=18||b.reefSlot!=jellyTip_||b.expired) continue;
      if (jelly(b).age<.54&&std::hypot(d.x-b.x,d.y-b.y)<d.scale*32) return false;
      break;
    }
    // The brush schedules retirement of the oldest body. All deposits
    // between two solver steps see that same opening population.
    if (jellyCount_>=16) for (size_t i=0;i<count_;++i) {
      if (bodies_[i].material==18) {bodies_[i].expired=true;break;}
    }
    return true;
  }

  void jellyGlitter(double x,double y,double px,double py) {
    for (size_t i=0;i<count_;++i) {
      auto& flake=bodies_[i];
      if (flake.material!=4) continue;
      const double dx=flake.x-x,dy=flake.y-y;
      if (std::abs(dx)>7||std::abs(dy)>7) continue;
      const double w=.16*std::max(0.0,1-std::hypot(dx,dy)/7);
      flake.vx+=w*((x-px)/materialStep-flake.vx);
      flake.vy+=w*((y-py)/materialStep-flake.vy);
    }
  }

  bool placeAnemone(const Deposit& d) {
    for (size_t i=0;i<count_;++i) {
      const auto& b=bodies_[i];
      if (b.material==20&&!b.expired&&std::hypot(d.x-b.x,d.y-b.y)<b.r) {
        release();
        anemoneTip_=b.reefSlot;
        disturbAnemone(b,anemones_->state(b.reefSlot),d.x,d.y,d.dx,d.dy,19);
        return false;
      }
    }
    if (anemoneTip_!=noReefTip) for (size_t i=0;i<count_;++i) {
      const auto& b=bodies_[i];
      if (b.material!=20||b.reefSlot!=anemoneTip_||b.expired) continue;
      auto& reef=anemones_->state(b.reefSlot);
      if (std::hypot(d.x-reef.ax,d.y-reef.ay)<d.scale*17) {
        disturbAnemone(b,reef,d.x,d.y,d.dx,d.dy,19);
        return false;
      }
      break;
    }
    limitReef(20);
    return true;
  }

  bool placeKoi(const Deposit& d) {
    if (koiTip_!=noReefTip) {
      const auto& tip=koi_->state(koiTip_);
      if (tip.age<.6&&std::hypot(d.x-tip.ax,d.y-tip.ay)<d.scale*17) return false;
    }
    limitReef(19);
    return true;
  }

  void limitReef(uint8_t material) {
    size_t live=0,oldest=count_;
    for (size_t i=0;i<count_;++i) if (bodies_[i].material==material&&!bodies_[i].expired) {
      oldest=std::min(oldest,i);
      ++live;
    }
    if (live>=24) bodies_[oldest].expired=true;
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

  PlasmaState* makePlasma(Particle& b) {
    if (!plasma_) plasma_.reset(new(std::nothrow) PlasmaPool);
    if (!plasma_) {allocationFailed_=true;return nullptr;}
    const auto slot=std::find(plasma_->occupied.begin(),plasma_->occupied.end(),false);
    if (slot==plasma_->occupied.end()) {allocationFailed_=true;return nullptr;}
    *slot=true;
    b.plasmaSlot=slot-plasma_->occupied.begin();
    ++plasmaCount_;
    plasma_->expired[b.plasmaSlot]=false;
    auto& state=plasma_->states[b.plasmaSlot];
    state=PlasmaState{};
    return &state;
  }

  bool rechargePlasma(const Deposit& d) {
    size_t first=count_,active=0;
    for (size_t i=0;i<count_;++i) {
      const auto& b=bodies_[i];
      if (b.material!=13||b.expired) continue;
      if (first==count_) first=i;
      ++active;
      if (std::hypot(b.x-d.x,b.y-d.y)>=15*d.scale) continue;
      plasma_->states[b.plasmaSlot].aim(d.x,d.y,1);
      plasmaTip_=b.plasmaSlot;
      return true;
    }
    if (active>=18) {
      auto& b=bodies_[first];
      b.expired=true;
      plasma_->expired[b.plasmaSlot]=true;
      if (plasmaTip_==b.plasmaSlot) plasmaTip_=PlasmaState::noPole;
    }
    return false;
  }

  template<class Body>
  void discharge(Particle& b,Body& tip,double distance,uint16_t index,bool film,bool conductive,bool moss) {
    const double radius=tip.r+(conductive?42:19);
    if (distance>=radius) return;
    auto& pole=plasma_->states[b.plasmaSlot];
    const double reach=1-distance/radius;
    if (moss) {
      auto& root=moss_->states[bodies_[index].mossSlot];
      root.charge=std::max(root.charge,reach);
      root.press=std::max(root.press,root.charge*.42);
    }
    const double gain=(conductive?1.25:.32)*reach/std::max(distance,1.0);
    const double x=(tip.x-b.x)*gain,y=(tip.y-b.y)*gain;
    b.vx+=x;
    b.vy+=y;
    if (conductive) {tip.vx-=x;tip.vy-=y;}
    if (!pole.hasArc || distance<pole.arcDistance) {
      pole.hasArc=true;
      pole.filmArc=film;
      pole.arcDistance=distance;
      pole.arcTarget=index;
    }
  }

  void updatePlasmaDensity() {
    auto& indices=plasma_->indices;
    size_t count=0;
    for (size_t i=0;i<count_;++i) if (bodies_[i].material==13) indices[count++]=i;
    const double ease=1-std::exp(-materialStep*6);
    for (size_t i=0;i<count;++i) {
      const auto& b=bodies_[indices[i]];
      auto& pole=plasma_->states[b.plasmaSlot];
      double nearby=0;
      for (size_t j=0;j<count;++j) if (i!=j) {
        const auto& other=bodies_[indices[j]];
        nearby+=std::max(0.0,1-std::hypot(other.x-b.x,other.y-b.y)/(112*pole.size));
      }
      pole.density+=(nearby-pole.density)*ease;
    }
  }

  void removeAt(size_t i) {
    removed(bodies_[i]);
    for (++i;i<count_;++i) bodies_[i-1]=bodies_[i];
    --count_;
  }

  void retire() {
    const double threshold=.87*std::max({deposits(4),deposits(6),deposits(17),deposits(10),deposits(13),deposits(19),deposits(20)});
    size_t i=0;
    while (deposits(bodies_[i].material)<threshold) ++i;
    removeAt(i);
  }
};

} // namespace wook
