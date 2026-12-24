#pragma once

#include "BloomBed.h"
#include "Checkpoint.h"
#include "EyeGeometry.h"
#include "IrisBed.h"
#include "MaterialParticles.h"
#include "Mixer.h"
#include "MaterialProjection.h"

namespace wook {

struct DisplayFade {
  double progress=1;
  bool expand=false;
  bool frozenHere=false;
};

class MaterialReplay {
 public:
  enum class Result { Ok, InvalidLoop, UnsupportedScene };

  MaterialReplay(Source source,MaterialParticles::Workspace& work,IrisBed* iris=nullptr,BloomBed* bloom=nullptr,bool ink=false)
      : loop_(source),work_(work),iris_(iris),bloom_(bloom),inkAllowed_(ink) {}

  Result open(LoopTimeline* timeline = nullptr) {
    available_ = false;
    if (loop_.open() != Error::Ok) return Result::InvalidLoop;
    const auto& settings = loop_.settings();
    if ((settings.version>=18&&!iris_)||(settings.version>=20&&!bloom_)||(settings.version>=21&&!inkAllowed_)) return Result::UnsupportedScene;
    if (!supportedMaterial(settings.material) || !supportedMode(settings.mode)) return Result::UnsupportedScene;
    Tick tick{};
    bool supported = true;
    uint16_t seen = 0;
    uint8_t seam=LoopTimeline::autoOverlap;
    while (loop_.next(tick, [&](Cue cue) {
      supported=supported&&supportedCue(cue);
      if (cue.op==Op::JellySeam) seam=cue.a;
    })) {
      const bool prelude=settings.hasPrelude&&tick.clip==0;
      if (timeline && !prelude && tick.inClip==0 && !timeline->append(tick.clipLength,seam))
        return Result::InvalidLoop;
      seam=LoopTimeline::autoOverlap;
      ++seen;
    }
    if (seen != loop_.ticks()) return Result::InvalidLoop;
    if (!supported) return Result::UnsupportedScene;
    available_ = true;
    rewind();
    return available_ ? Result::Ok : Result::InvalidLoop;
  }

  void rewind() {
    loop_.rewind();
    soap_.clear();
    particles_.clear();
    brush_.start(loop_.settings());
    mode_ = loop_.settings().mode;
    flowTime_ = loop_.settings().flowTime;
    grade_ = loop_.settings().initialGrade;
    grid_ = 2;
    folds_ = loop_.settings().folds;
    tint_ = 0;
    clock_ = batchTime_ = jellyGlow_ = 0;
    focusX_ = focusY_ = 120;
    grip_ = {};
    vortex_ = {};
    eye_=nextEye_={};
    if (iris_) iris_->clear();
    if (bloom_) bloom_->clear();
    vortexHold_=false;
    palettes_.clear();
    display_ = {};
    meltTime_=meltBounds_=meltPass_=meltGeneration_=0;
    const bool hasCheckpoint = loop_.checkpointSize() != 0;
    first_ = hasCheckpoint && loop_.settings().checkpointIsDisplay;
    prelude_=loop_.settings().hasPrelude;
    if (available_ && hasCheckpoint && !restoreCheckpoint()) available_ = false;
  }

  bool next(Tick& tick) {
    return next(tick, [](const MaterialReplay&){});
  }

  template<class Remember>
  bool next(Tick& tick,const Remember& remember) {
    return next(tick,remember,[](const MaterialReplay&,Op,uint32_t,uint32_t){});
  }

  template<class Remember,class Sample>
  bool next(Tick& tick,const Remember& remember,const Sample& sample) {
    // Both clip cursors share scratch, while each owns its velocity history.
    work_.wake.clearFeed();
    hasFootprint_=false;
    const auto replay=[&](Cue cue) {
      if (cue.op==Op::Display) {
        display_.progress=(uint16_t(cue.a)|(uint16_t(cue.b)<<8))/65535.0;
        display_.expand=(cue.c&4)!=0;
        display_.frozenHere=(cue.c&1)!=0;
        if (display_.frozenHere) remember(*this);
      } else if (cue.op==Op::MeltBirth) {
        sample(*this,cue.op,meltBounds_,cue.wide());
      } else if (cue.op==Op::BloomDraw) {
        sample(*this,cue.op,cue.a,0);
      } else if (!first_ || isFrameGeometry(cue.op)) apply(cue);
    };
    if (!available_) return false;
    if (prelude_) {
      if (!loop_.next(tick,replay) || !ready()) return false;
      prelude_=false;
    }
    if (!loop_.next(tick,replay) || !ready()) return false;
    if (loop_.settings().hasPrelude) {
      --tick.index;
      --tick.clip;
    }
    if (first_) {
      first_ = false;
      return true;
    }
    if (loop_.settings().version >= 12) return true;
    // Legacy files carry a 12-Hz event time. Give each event the same five
    // 60-Hz physics substeps on the host and on the target.
    for (int i = 0; i < 60 / Loop::fps; ++i) {
      step();
      flowTime_ += materialStep;
      clock_ += materialStep;
    }
    return true;
  }

  bool ready() const {
    return available_ && particles_.ready() && (!iris_||iris_->particles().ready()) &&
           (!bloom_||bloom_->particles().ready());
  }

  const Soap& soap() const { return soap_; }
  const MaterialParticles& particles() const { return particles_; }
  uint8_t mode() const { return mode_; }
  const EyeState& eye() const { return eye_; }
  const Soap& visibleSoap() const { return visibleIris()?iris_->soap():visibleBloom()?bloom_->soap():soap_; }
  const MaterialParticles& visibleParticles() const {
    return visibleIris()?iris_->particles():visibleBloom()?bloom_->particles():particles_;
  }
  const BloomBed* bloom() const { return bloom_; }
  uint32_t meltTime() const { return meltTime_; }
  uint32_t meltPass() const { return meltPass_; }
  uint32_t meltGeneration() const { return meltGeneration_; }
  uint8_t grid() const { return grid_; }
  uint8_t folds() const { return folds_; }
  double artTime() const { return flowTime_ + brush_.phase(); }
  double focusX() const { return focusX_; }
  double focusY() const { return focusY_; }
  const PaintFootprint* footprint() const { return hasFootprint_?&footprint_:nullptr; }
  double jellyGlow() const { return jellyGlow_; }
  uint8_t tintStops(PaintTint tint) const { return palettes_.stops(tint); }
  uint32_t tintAt(PaintTint tint) const { return palettes_.colour(tint, clock_); }
  Grade colour() const { return grade_; }
  DisplayFade displayFade() const { return display_; }
  const Settings& settings() const { return loop_.settings(); }

 private:
  Loop loop_;
  MaterialParticles::Workspace& work_;
  IrisBed* iris_;
  BloomBed* bloom_;
  bool inkAllowed_;
  Brush brush_;
  Soap soap_;
  MaterialParticles particles_;
  PaletteBank palettes_;
  Grade grade_;
  uint32_t tint_ = 0;
  double flowTime_ = 0, clock_ = 0, batchTime_ = 0, focusX_ = 120, focusY_ = 120,jellyGlow_=0;
  FlowGrip grip_;
  Vortex vortex_;
  EyeState eye_,nextEye_;
  uint32_t meltTime_=0,meltPass_=0,meltBounds_=0,meltGeneration_=0;
  bool vortexHold_=false;
  PaintFootprint footprint_;
  DisplayFade display_;
  int left_=240,right_=-1,top_=240,bottom_=-1;
  bool hasFootprint_=false;
  uint8_t mode_ = 20, grid_ = 2, folds_ = 10;
  bool available_ = false, first_ = false, prelude_=false;

  bool restoreCheckpoint() {
    CheckpointReader reader(loop_);
    const auto version=loop_.settings().version;
    mode_ = reader.byte();
    const auto material = reader.byte();
    const auto size = reader.byte();
    folds_ = reader.byte();
    grid_ = reader.byte();
    grade_.hue = reader.byte();
    grade_.saturation = reader.byte();
    grade_.brightness = reader.byte();
    const auto x = reader.byte(), y = reader.byte();
    const auto seed = reader.integer();
    const auto phase = reader.number();
    flowTime_ = reader.number();
    const auto remainder = reader.number(60);
    const auto time = reader.number();
    const auto tracks = reader.trackIndex(), active = reader.trackIndex();
    const auto films = reader.byte(), bursts = reader.byte();
    const auto particleCount = reader.word();
    const auto wet = reader.byte();
    if (!reader.good() || !supportedMaterial(material) || !supportedMode(mode_) ||
        size < 25 || size > 250 || folds_ < 4 || folds_ > 16 || folds_ == 14 ||
        (folds_ % 2) || !grid_ || grid_ > 6 || x >= 240 || y >= 240 ||
        grade_.saturation > 200 || grade_.brightness < 35 || grade_.brightness > 180 ||
        flowTime_ < 0 || time < 0 || remainder < 0 || tracks > (loop_.taggedCheckpoint()?PaletteBank::capacity:PaletteBank::legacyCapacity) ||
        active > tracks || wet > 1)
      return false;
    reader.trackCount(tracks);
    brush_.restore(seed, phase, remainder, material, size, x, y);
    for (unsigned i = 1; i <= tracks; ++i) {
      const auto stops = reader.byte(), centiseconds = reader.byte();
      if (!palettes_.restoreTrack(i, stops, centiseconds)) return false;
      for (unsigned j = 0; j < stops; ++j) palettes_.swatch(reader.rgb());
    }
    palettes_.activate(active);
    return soap_.restore(reader, time, films, bursts) &&
           particles_.restore(reader,time,particleCount,wet,loop_.taggedCheckpoint(),12,version) &&
           (mode_!=3 || vortex_.restore(reader)) &&
           ((mode_!=5&&mode_!=15&&mode_!=16) || eye_.restore(reader)) &&
           (version<18 || iris_->restore(reader,version)) &&
           (version<25 || (particles_.restoreReefStrokes(reader,version)&&iris_->restoreReefStrokes(reader,version))) &&
           (version<27 || ((jellyGlow_=reader.number(1))>=0 && jellyGlow_<1)) && reader.done();
  }

  static bool isFrameGeometry(Op op) {
    return op==Op::JellyGlow || op==Op::FocusX || op==Op::FocusY ||
           op==Op::FootprintX || op==Op::FootprintY || op==Op::FootprintArea;
  }

  bool supportedMaterial(uint8_t material) const {
    return material==2 || material==4 || material==6 || (material==5&&loop_.settings().version>=21) ||
           (material==17&&loop_.settings().version>=22) || (material==10&&loop_.settings().version>=23) || (material==13&&loop_.settings().version>=24) ||
           (material==19&&loop_.settings().version>=25) || (material==20&&loop_.settings().version>=26) ||
           (material==18&&loop_.settings().version>=27);
  }
  bool supportedMode(uint8_t mode) const {
    return (mode==4 && loop_.settings().version>=20) || (mode==5 && loop_.settings().version>=19) || mode == 0 || (mode == 3 && loop_.settings().version >= 15) || mode == 6 || mode == 7 || (mode==9 && loop_.settings().version>=16) || mode == 13 || mode == 14 || (mode==15 && loop_.settings().version>=17) ||
           (mode==16 && loop_.settings().version>=18) || mode == 20;
  }
  bool supportedCue(Cue cue) const {
    switch (cue.op) {
      case Op::Mode: return supportedMode(cue.a);
      case Op::Material: return supportedMaterial(cue.a);
      case Op::Stamp: case Op::Line: case Op::Origin: case Op::Reset: case Op::Rim:
      case Op::Fold: case Op::Colour: case Op::Size: case Op::Tint: case Op::NaturalTint:
      case Op::Pop: case Op::Grid: case Op::Palette: case Op::Swatch: case Op::Phase:
      case Op::Clock: case Op::Physics: case Op::BrushDetail: case Op::BrushFine:
      case Op::GripX: case Op::GripY: case Op::GripDx: case Op::GripDy:
      case Op::FocusX: case Op::FocusY:
      case Op::FootprintX: case Op::FootprintY: case Op::FootprintArea: case Op::Display: case Op::VortexHold:
      case Op::MeltDraw: case Op::MeltTiles: case Op::MeltBirth:
      case Op::EyeX: case Op::EyeY: case Op::EyeBlink: case Op::EyeFocus:
      case Op::IrisStart: case Op::IrisStep: case Op::IrisPop:
      case Op::IrisKick: case Op::IrisGlow:
      case Op::BloomOpen: case Op::BloomStroke: case Op::BloomTick: case Op::BloomDraw:
      case Op::BloomSeal: case Op::BloomPop: case Op::ReleasePaint: case Op::JellyGlow: case Op::JellySeam: return true;
      default: return false;
    }
  }

  bool visibleBloom() const { return mode_==4 && bloom_ && bloom_->separateBrush(); }
  bool visibleIris() const { return particleEye() && iris_ && iris_->ready(); }
  bool particleEye() const { return mode_==5 || mode_==16; }
  bool paintedEye() const { return particleEye() || mode_==15; }

  void beginPalette(Cue cue) {
    std::array<bool, PaletteBank::capacity + 1> used{};
    for (size_t i = 0; i < soap_.filmCount(); ++i) used[soap_.films()[i].tint.track] = true;
    for (size_t i = 0; i < soap_.burstCount(); ++i) used[soap_.bursts()[i].tint.track] = true;
    for (size_t i = 0; i < particles_.size(); ++i) used[particles_.bodies()[i].tintTrack] = true;
    if (const auto* ink=particles_.inkState()) ink->tints([&](PaintTint tint){used[tint.track]=true;});
    if (iris_) iris_->tints([&](PaintTint tint){used[tint.track]=true;});
    if (bloom_) bloom_->tints([&](PaintTint tint){used[tint.track]=true;});
    if (!palettes_.begin(cue.a,cue.b,[&](uint16_t i){return used[i];})) available_=false;
  }

  static uint32_t rgb(Cue cue) { return uint32_t(cue.a) << 16 | uint32_t(cue.b) << 8 | cue.c; }

  void step() {
    const auto* vortex=mode_==3?&vortex_:nullptr;
    if (vortex) vortex_.step();
    soap_.step(mode_,flowTime_,folds_,
               [&](SoapFilm* films,size_t count){particles_.step(work_,mode_,flowTime_,folds_,films,count,grip_,vortex,
                                                           loop_.settings().stableJellyMotion());},
               [&](const SoapFilm& film){particles_.recoil(film);},grip_,vortex,
               [&](size_t i,const SoapFilm& film){particles_.resolveFilmArc(i,film);});
  }

  void stir(double x,double y,double dx,double dy,double size) {
    particles_.stir(work_,x,y,dx,dy,size);
    soap_.stir(x,y,dx,dy,size);
  }

  void stirEye(double x,double y,double dx,double dy,double size) {
    EyeGeometry(eye_,artTime(),mode_).input(x,y,[&](double px,double py){
      stir(px,py,dx,dy,size);
      if (particleEye() && iris_) iris_->stir(px,py,dx,dy,size);
    });
  }

  void eyeGrip() {
    grip_.x=eye_.x;
    grip_.y=eye_.y;
    grip_.pressure=eye_.focus;
    grip_.dy=eye_.blink;
    grip_.dx=eye_.scatter;
  }

  void apply(Cue cue) {
    const auto recoil=[&](const SoapFilm& film){particles_.recoil(film);};
    switch (cue.op) {
      case Op::Clock:
        batchTime_ = cue.wide() / 1e8;
        clock_ += batchTime_;
        grip_ = {};
        return;
      case Op::GripX: grip_.x = cue.wide()/65536.0; grip_.held = true; return;
      case Op::GripY: grip_.y = cue.wide()/65536.0; return;
      case Op::GripDx: grip_.dx = cue.wide()/65536.0-14; return;
      case Op::GripDy: grip_.dy = cue.wide()/65536.0-14; return;
      case Op::EyeX: nextEye_.x=cue.wide()/65536.0;return;
      case Op::EyeY: nextEye_.y=cue.wide()/65536.0;return;
      case Op::EyeBlink: nextEye_.blink=cue.wide()/1048576.0;return;
      case Op::EyeFocus: {
        nextEye_.focus=cue.wide()/1048576.0;
        const auto old=eye_;
        eye_=nextEye_;
        EyeGeometry(eye_,artTime(),mode_).wake(old,eye_,[&](double x,double y,double dx,double dy,double size){
          stirEye(x,y,dx,dy,size);
        });
        return;
      }
      case Op::FocusX: focusX_ = cue.wide()/65536.0; return;
      case Op::FocusY: focusY_ = cue.wide()/65536.0; return;
      case Op::FootprintX: left_=cue.a; right_=cue.b==240?-1:cue.b; return;
      case Op::FootprintY: top_=cue.a; bottom_=cue.b==240?-1:cue.b; return;
      case Op::FootprintArea:
        footprint_.set(left_,right_,top_,bottom_,cue.wide()/255.0);
        hasFootprint_=true;
        return;
      case Op::IrisKick: case Op::IrisGlow: eye_.scatter=cue.wide()/1048576.0;return;
      case Op::IrisStart: iris_->ensure();return;
      case Op::IrisStep:
        eyeGrip();
        iris_->advance(batchTime_,cue.a,mode_,flowTime_,folds_,grip_,loop_.settings().stableJellyMotion());
        return;
      case Op::BloomOpen: bloom_->open(cue.wide()/65536.0);return;
      case Op::BloomStroke: bloom_->stroke();return;
      case Op::BloomTick:
        bloom_->advance(batchTime_,cue.a,cue.b&1,cue.b&2,flowTime_,folds_,loop_.settings().stableJellyMotion());
        return;
      case Op::BloomSeal: bloom_->seal();return;
      case Op::BloomPop: bloom_->pop(cue);return;
      case Op::Physics:
        if (paintedEye()) eyeGrip();
        for (uint8_t i = 0; i < cue.a; ++i) step();
        if (cue.b) flowTime_ += batchTime_;
        return;
      case Op::Mode:
        if (mode_!=cue.a && cue.a==3) vortex_={};
        if (mode_!=cue.a && cue.a==9) ++meltGeneration_;
        if (mode_!=cue.a && bloom_) bloom_->clear();
        if (mode_!=cue.a && (cue.a==5||cue.a==15||cue.a==16)) eye_={};
        mode_ = cue.a;
        break;
      case Op::JellyGlow: jellyGlow_=cue.wide()/16777216.0;return;
      case Op::ReleasePaint:
        if (cue.a&1) particles_.release();
        if (cue.a&2) bloom_->release();
        return;
      case Op::Material:
        particles_.release();
        if (bloom_) bloom_->release();
        break;
      case Op::VortexHold: vortexHold_=true; return;
      case Op::MeltDraw: meltTime_=cue.wide();++meltPass_;return;
      case Op::MeltTiles: meltBounds_=cue.wide();return;
      case Op::Grid: grid_ = cue.a; break;
      case Op::Fold: folds_ = cue.a; break;
      case Op::Tint: tint_ = 0x1000000u | rgb(cue); palettes_.natural(); break;
      case Op::NaturalTint: tint_ = 0; palettes_.natural(); break;
      case Op::Palette: tint_ = 0; beginPalette(cue); break;
      case Op::Swatch: palettes_.swatch(rgb(cue)); break;
      case Op::Phase: palettes_.phase(cue.wide()); break;
      case Op::Colour: grade_ = {cue.a, cue.b, cue.c}; break;
      case Op::IrisPop: iris_->pop(cue.a);return;
      case Op::Pop: soap_.popRecorded(cue,recoil);break;
      case Op::Reset:
        mode_ = 20;
        grid_ = 2;
        folds_ = 10;
        flowTime_ = clock_ = 0;
        palettes_.clear();
        tint_ = 0;
        soap_.clear();
        particles_.clear();
        if (iris_) iris_->clear();
        if (bloom_) bloom_->clear();
        work_.wake.clearFeed();
        break;
      default: break;
    }
    brush_.apply(cue, [&](Deposit d) {
      if (mode_==3 && cue.op==Op::Stamp) {
        if (!vortexHold_) vortex_.begin(d.x,d.y);
        vortexHold_=false;
      }
      const auto tint=palettes_.deposit(d.paletteAlongStroke,clock_,tint_);
      if (paintedEye()) {
        EyeGeometry(eye_,artTime(),mode_).input(d.x,d.y,[&](double x,double y){d.x=x;d.y=y;});
        if (mode_==15) {
          // Match the fine materials magnified by Studio's Glass Eye brush.
          const bool fine=d.material==4||d.material==10||d.material==13||d.material==17;
          d.scale=std::min(2.5,d.scale*(fine?1.45:1.12));
        }
      }
      if (d.material==2) soap_.emit(d,tint,recoil);
      else particles_.emit(d,tint,255,palettes_.stops(tint));
      if (iris_ && loop_.settings().version>=18) iris_->add(d,tint,particleEye(),palettes_.stops(tint));
      if (visibleBloom()) bloom_->emit(d,tint,palettes_.stops(tint));
    }, [&](double x,double y,double dx,double dy,double size) {
      if (mode_==3) vortex_.drag(x,y,dx,dy);
      if (paintedEye()) stirEye(x,y,dx,dy,size);
      else stir(x,y,dx,dy,size);
      if (visibleBloom()) bloom_->stir(x,y,dx,dy,size);
    });
  }
};

}  // namespace wook
