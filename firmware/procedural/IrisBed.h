#pragma once

#include "MaterialParticles.h"

namespace wook {

// One iris is independent of the outer paint dish. Site identities stay
// attached to bodies through the existing contact and retirement passes.
class IrisBed {
 public:
  static constexpr unsigned siteCount=51;

  void clear() {
    ready_=populated_=false;
    clock_=refresh_=time_=0;
    cursor_=0;
    soap_.clear();
    particles_.clear();
    work_.wake.clearFeed();
  }

  bool ready() const { return ready_; }
  const Soap& soap() const { return soap_; }
  const MaterialParticles& particles() const { return particles_; }

  void add(const Deposit& d,PaintTint tint,bool active,uint8_t stops=0) {
    const Recipe recipe{d.seed,d.scale,tint,d.material,stops};
    if (!populated_) {
      for (auto& site : sites_) site.recipe=recipe;
      for (auto& site : sites_) site.last=-1;
      populated_=true;
      return;
    }
    const double range=20+11*d.scale;
    unsigned nearest=0;
    double best=1e10;
    bool found=false;
    for (unsigned i=0;i<siteCount;++i) {
      const auto pt=position(i);
      const double dx=pt.x-d.x,dy=pt.y-d.y,distance=dx*dx+dy*dy;
      if (distance<best) { best=distance;nearest=i; }
      if (distance<range*range) { update(i,recipe,active);found=true; }
    }
    if (!found) update(nearest,recipe,active);
    if (!active) ready_=false;
  }

  void ensure() {
    if (!populated_ || ready_) return;
    ready_=true;
    time_=0;
    soap_.clear();
    particles_.clear();
    work_.wake.clearFeed();
    for (unsigned i=0;i<siteCount;++i) spawn(i);
  }

  void stir(double x,double y,double dx,double dy,double size) {
    ensure();
    if (!ready_) return;
    particles_.stir(work_,x,y,dx,dy,size);
    soap_.stir(x,y,dx,dy,size);
  }

  void pop(uint8_t site) {
    if (ready_) soap_.popSite(site,[&](const SoapFilm& film){particles_.recoil(film);});
  }

  void advance(double amount,uint8_t steps,uint8_t mode,double flowTime,uint8_t folds,const FlowGrip& grip,bool stableJelly=false) {
    ensure();
    if (!ready_) return;
    for (uint8_t step=0;step<steps;++step) {
      time_+=materialStep;
      anchor();
      soap_.step(mode,flowTime,folds,[&](SoapFilm* films,size_t count){
        particles_.step(work_,mode,flowTime,folds,films,count,grip,nullptr,stableJelly);
      },[&](const SoapFilm& film){particles_.recoil(film);},grip,nullptr,
      [&](size_t i,const SoapFilm& film){particles_.resolveFilmArc(i,film);});
    }
    clock_+=amount;
    refresh_+=amount;
    if (refresh_>.12) {
      refresh_-=.12;
      cursor_=(cursor_+19)%siteCount;
      const auto& site=sites_[cursor_];
      if (clock_-site.last>1 && (site.recipe.material==2||site.recipe.material==5||site.recipe.material==17)) spawn(cursor_);
    }
  }

  template<class Use>
  void tints(const Use& use) const {
    if (populated_) for (const auto& site : sites_) use(site.recipe.tint);
    if (!ready_) return;
    if (const auto* ink=particles_.inkState()) ink->tints(use);
    for (size_t i=0;i<soap_.filmCount();++i) use(soap_.films()[i].tint);
    for (size_t i=0;i<soap_.burstCount();++i) use(soap_.bursts()[i].tint);
    for (size_t i=0;i<particles_.size();++i) use(particles_.bodies()[i].tint());
  }

  bool restoreReefStrokes(CheckpointReader& reader,uint8_t version) {
    return !ready_||particles_.restoreReefStrokes(reader,version);
  }

  bool restore(CheckpointReader& reader,uint8_t version) {
    clear();
    const auto state=reader.byte();
    if (!state) return reader.good();
    if (state>2) return false;
    populated_=true;
    clock_=reader.number();
    refresh_=reader.number();
    cursor_=reader.byte();
    if (clock_<0||refresh_<0||cursor_>=siteCount) return false;
    for (auto& site : sites_) {
      site.recipe.material=reader.byte();
      site.recipe.stops=0;
      site.recipe.seed=reader.integer();
      site.recipe.scale=reader.number(2.5);
      site.recipe.tint=reader.tint();
      site.last=reader.number();
      if (!validMaterial(site.recipe.material,version)||site.recipe.scale<.25||site.last< -1||site.last>clock_) return false;
    }
    if (state==1) return reader.good();
    time_=reader.number();
    const auto films=reader.byte(),bursts=reader.byte();
    const auto count=reader.word();
    const auto wet=reader.byte();
    if (time_<0 || wet>1 || !soap_.restore(reader,time_,films,bursts) ||
        !particles_.restore(reader,time_,count,wet,true,16,version)) return false;
    std::array<uint8_t,siteCount> seen{};
    bool valid=true;
    const auto restoreAnchor=[&](uint8_t& site,uint8_t material) -> unsigned {
      site=reader.byte();
      const double x=reader.number(300),y=reader.number(300);
      if (site>=siteCount || sites_[site].recipe.material!=material ||
          seen[site]>=(material==4?6:material==6?2:material==17?3:material==10?5:1)) {
        valid=false;
        return 0;
      }
      const auto root=seen[site]++;
      roots_[site][root]={x,y};
      return root;
    };
    soap_.eachFilm([&](SoapFilm& b){restoreAnchor(b.site,2);});
    particles_.eachBody([&](Particle& b){b.root=restoreAnchor(b.site,b.material);});
    ready_=valid&&reader.good();
    return ready_;
  }

 private:
  struct Point { double x,y; };
  struct Recipe { uint32_t seed; double scale; PaintTint tint; uint8_t material,stops; };
  struct Site { Recipe recipe; double last; };
  std::array<Site,siteCount> sites_;
  std::array<std::array<Point,6>,siteCount> roots_;
  MaterialParticles::Workspace work_;
  Soap soap_;
  MaterialParticles particles_;
  double clock_=0,refresh_=0,time_=0;
  unsigned cursor_=0;
  bool populated_=false,ready_=false;

  static bool validMaterial(uint8_t id,uint8_t version) {
    return id==2||id==4||id==6||(version>=22&&id==17)||(version>=23&&id==10)||(version>=24&&id==13)||(version>=25&&id==19)||(version>=26&&id==20)||(version>=27&&id==18);
  }

  static Point position(unsigned i) {
    const double angle=i*2.3999632297,r=110*std::sqrt((i+.5)/siteCount);
    return {120+r*std::cos(angle),120+r*std::sin(angle)};
  }

  void update(unsigned i,const Recipe& recipe,bool active) {
    auto& site=sites_[i];
    if (active && ready_ && site.recipe.material==recipe.material && clock_-site.last<.32) return;
    site.recipe=recipe;
    if (active && ready_) spawn(i);
  }

  void spawn(unsigned i) {
    auto& site=sites_[i];
    const auto& recipe=site.recipe;
    site.last=clock_;
    particles_.replaceSite(i);
    particles_.release();
    soap_.replaceSite(i);
    const auto pos=position(i);
    const Deposit d{pos.x,pos.y,.72,0,0,recipe.scale*(recipe.material==5?.45:recipe.material==4?1.65:1.12),0,
                    recipe.seed+i*2654435761u,recipe.material,false};
    if (d.material==2) {
      soap_.emit(d,recipe.tint,[&](const SoapFilm& film){particles_.recoil(film);},i);
      const auto& body=soap_.films()[soap_.filmCount()-1];
      roots_[i][0]={body.x,body.y};
    } else {
      const size_t first=particles_.size();
      particles_.emit(d,recipe.tint,i,recipe.stops);
      for (size_t j=first;j<particles_.size();++j) {
        const auto& body=particles_.bodies()[j];
        roots_[i][body.root]={body.x,body.y};
      }
    }
  }

  void anchor() {
    const auto turn=[&](uint8_t site,uint8_t index,double& x,double& y,double& vx,double& vy) {
      const auto& root=roots_[site][index];
      const double angle=.035*std::sin(.8*time_+root.y*.03);
      const double u=root.x-120,v=root.y-120,c=std::cos(angle),s=std::sin(angle);
      vx+=(120+u*c-v*s-x)*materialStep*16;
      vy+=(120+u*s+v*c-y)*materialStep*16;
    };
    particles_.eachBody([&](Particle& b){turn(b.site,b.root,b.x,b.y,b.vx,b.vy);});
    soap_.eachFilm([&](SoapFilm& b){turn(b.site,0,b.x,b.y,b.vx,b.vy);});
  }
};

}  // namespace wook
