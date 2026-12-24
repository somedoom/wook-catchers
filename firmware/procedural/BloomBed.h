#pragma once

#include "MaterialParticles.h"

namespace wook {

struct BloomPose {
  static constexpr size_t capacity=20;
  struct Ring { double inner,outer,phase; };
  std::array<Ring,capacity> rings{};
  size_t count=0;
};

// The first ring uses the main paint dish. A new ring starts with a fresh
// dish, while the preceding ring keeps its last procedurally rendered image.
class BloomBed {
 public:
  static constexpr int radius=114;
  static constexpr size_t capacity=BloomPose::capacity;
  struct Ring { uint32_t id; double inner,phase,scale; };

  void clear() {
    count_=0;
    age_=0;
    ready_=sealed_=false;
    soap_.clear();
    particles_.clear();
    work_.wake.clearFeed();
  }

  void open(double inner) {
    if (count_==capacity) discard();
    const bool newBrush=inner>0;
    const auto phase=newBrush&&count_?std::fmod(rings_[count_-1].phase+tau/16,tau):0;
    rings_[count_++]={++nextId_,inner,phase,1};
    age_=0;
    sealed_=false;
    if (!newBrush) return;
    ready_=true;
    soap_.clear();
    particles_.clear();
    work_.wake.clearFeed();
  }

  void advance(double amount,uint8_t steps,bool shrink,bool sealed,double flowTime,uint8_t folds,bool stableJelly=false) {
    if (!count_) return;
    if (shrink) {
      age_+=amount;
      const double scale=.12+.88*std::exp(-.21*age_),ratio=scale/rings_[count_-1].scale;
      for (size_t i=0;i<count_;++i) rings_[i].scale*=ratio;
      while (count_>1 && rings_[0].scale*radius<1) discard();
    }
    sealed_=sealed;
    for (uint8_t i=0;ready_&&!sealed_&&i<steps;++i) {
      soap_.step(4,flowTime,folds,[&](SoapFilm* films,size_t count){
        particles_.step(work_,4,flowTime,folds,films,count,{},nullptr,stableJelly);
      },[&](const SoapFilm& film){particles_.recoil(film);},{},nullptr,
      [&](size_t i,const SoapFilm& film){particles_.resolveFilmArc(i,film);});
    }
  }

  void release() { particles_.release(); }

  void stroke() { sealed_=false; }
  void seal() { sealed_=true; }
  bool sealed() const { return sealed_; }
  bool separateBrush() const { return ready_; }
  const Soap& soap() const { return soap_; }
  const MaterialParticles& particles() const { return particles_; }
  const Ring* rings() const { return rings_.data(); }
  size_t count() const { return count_; }

  void stir(double x,double y,double dx,double dy,double size) {
    if (!ready_) return;
    particles_.stir(work_,x,y,dx,dy,size);
    soap_.stir(x,y,dx,dy,size);
  }

  void emit(const Deposit& d,PaintTint tint,uint8_t stops=0) {
    if (!ready_) return;
    if (d.material==2) soap_.emit(d,tint,[&](const SoapFilm& film){particles_.recoil(film);});
    else particles_.emit(d,tint,255,stops);
  }

  void pop(Cue cue) {
    if (ready_) soap_.popRecorded(cue,[&](const SoapFilm& film){particles_.recoil(film);});
  }

  BloomPose pose() const {
    BloomPose result;
    result.count=count_;
    for (size_t i=0;i<count_;++i) {
      const auto& ring=rings_[i];
      result.rings[i]={ring.inner*ring.scale,radius*ring.scale,ring.phase};
    }
    return result;
  }

  template<class Use>
  void tints(const Use& use) const {
    if (!ready_) return;
    if (const auto* ink=particles_.inkState()) ink->tints(use);
    for (size_t i=0;i<soap_.filmCount();++i) use(soap_.films()[i].tint);
    for (size_t i=0;i<soap_.burstCount();++i) use(soap_.bursts()[i].tint);
    for (size_t i=0;i<particles_.size();++i) use(particles_.bodies()[i].tint());
  }

 private:
  void discard() {
    for (size_t i=1;i<count_;++i) rings_[i-1]=rings_[i];
    --count_;
  }

  std::array<Ring,capacity> rings_;
  size_t count_=0;
  uint32_t nextId_=0;
  double age_=0;
  bool ready_=false,sealed_=false;
  Soap soap_;
  MaterialParticles particles_;
  MaterialParticles::Workspace work_;
};

}  // namespace wook
