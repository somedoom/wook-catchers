#pragma once

#include "Mixer.h"
#include "MaterialTouch.h"
#include "IrisTouch.h"

namespace wook {

struct TouchView {
  MaterialTouch::Mode mode;
  uint8_t grid, folds;
  double phase;
  TouchPoint pupil{120,120};
  const IrisFrame* irisFrame=nullptr;
  BloomPose bloom{};

  TouchView(MaterialTouch::Mode mode,uint8_t grid,uint8_t folds,double phase=0)
      : mode(mode),grid(grid),folds(folds),phase(phase) {}

  static TouchView recorded(uint8_t id,uint8_t grid,uint8_t folds,double phase=0) {
    using Mode=MaterialTouch::Mode;
    switch (id) {
      case 0: return {Mode::Kaleidoscope,grid,folds};
      case 3: return {Mode::Vortex,grid,folds};
      case 4: return {Mode::Bloom,grid,folds};
      case 5: return {Mode::ParticleIris,grid,folds};
      case 6: return {Mode::Lava,grid,folds};
      case 7: return {Mode::Mirror,grid,folds};
      case 9: return {Mode::Melt,grid,folds};
      case 13: return {Mode::Crystal,grid,folds,phase};
      case 14: return {Mode::Solar,grid,folds};
      case 15: return {Mode::Glass,grid,folds};
      case 16: return {Mode::Feline,grid,folds};
      default: return {Mode::Free,grid,folds};
    }
  }
};

// Studio's followFrame handoff. The two response fields are applied to
// the same current footage, and the original contact time survives the seam.
class MaterialTouchSession {
 public:
  MaterialTouchSession(IrisTouch* first=nullptr,IrisTouch* second=nullptr) : iris_{first,second} {}

  void follow(TouchView view,double now) {
    const auto prior = view_;
    view_ = view;
    if (initialized_ && prior.mode==view.mode) {
      if (isIris(current_,view_)) iris_[current_]->remember(view_.irisFrame);
      return;
    }
    // The old elastic field cannot bend the incoming mirror.
    previous_ = initialized_ && !MaterialTouch::flatMirror(view.mode) && (pressed_ || now-lastRelease_<900);
    if (previous_) {
      current_ ^= 1;
      old_ = prior;
      handoff_ = now;
    }
    initialized_ = true;
    if (isIris(current_,view_)) {
      iris_[current_]->reset();
      iris_[current_]->remember(view_.irisFrame);
    } else touch_[current_].reset(view.mode);
    if (pressed_) {
      begin(current_,view_,origin_,since_,true);
      if (point_.x!=origin_.x || point_.y!=origin_.y) moveOn(current_,view_,point_,now);
    }
  }

  void start(TouchPoint p,double now) {
    previous_=false;
    pressed_=true;
    origin_=point_=p;
    since_=now;
    begin(current_,view_,p,now,false);
  }

  void move(TouchPoint p,double now) {
    if (!pressed_) return;
    const double r=std::hypot(p.x-120,p.y-120);
    if (r>120) p={120+(p.x-120)*120/r,120+(p.y-120)*120/r};
    if (p.x==point_.x&&p.y==point_.y) return;
    point_=p;
    moveOn(current_,view_,p,now);
    if (previous_) moveOn(current_^1,old_,p,now);
  }

  void end(double now,bool cancel=false) {
    endOn(current_,view_,now,cancel);
    if (previous_) endOn(current_^1,old_,now,cancel);
    lastRelease_=cancel?-10000:now;
    pressed_=false;
  }

  void advance(double now,double elapsed,const TouchResponse& current={},const TouchResponse& outgoing={},TouchPoint sensor={}) {
    blend_=binding((now-handoff_)/180,0,1);
    if (blend_>=1) previous_=false;
    if (previous_) advanceOn(current_^1,old_,now,elapsed,outgoing);
    advanceOn(current_,view_,now,elapsed,current,sensor);
  }

  template <class Read>
  Rgba sample(const Read& read,int x,int y) const {
    const auto current = touch_[current_].sample(read,x,y,view_.folds,view_.folds,false,view_.phase,view_.pupil,&view_.bloom);
    if (!previous_) return current;
    const auto outgoing = touch_[current_^1].sample(read,x,y,old_.folds,old_.folds,false,old_.phase,old_.pupil,&old_.bloom);
    return crossfade(outgoing,current,blend_*blend_*(3-2*blend_));
  }

  bool needsIrisRaster() const {
    return isIris(current_,view_) || (previous_ && isIris(current_^1,old_));
  }

  void draw(const Rgba* source,Rgba* output,Rgba* previous,IrisTouch::Workspace& work,
            const TouchResponse& current,const TouchResponse& outgoing) const {
    drawOn(current_,view_,source,output,work,current);
    if (!previous_) return;
    drawOn(current_^1,old_,source,previous,work,outgoing);
    const double eased=blend_*blend_*(3-2*blend_);
    for (int i=0;i<displaySide*displaySide;++i) output[i]=crossfade(previous[i],output[i],eased);
  }

 private:
  bool isIris(uint8_t slot,const TouchView& view) const {
    return iris_[slot] && view.mode==MaterialTouch::Mode::ParticleIris;
  }

  void begin(uint8_t slot,const TouchView& view,TouchPoint point,double now,bool continuing) {
    if (isIris(slot,view)) iris_[slot]->start(point,now);
    else touch_[slot].start(point,now,continuing);
  }

  void moveOn(uint8_t slot,const TouchView& view,TouchPoint point,double now) {
    if (isIris(slot,view)) iris_[slot]->move(point,now);
    else touch_[slot].move(point,now);
  }

  void endOn(uint8_t slot,const TouchView& view,double now,bool cancel) {
    if (isIris(slot,view)) iris_[slot]->end(now,cancel);
    else touch_[slot].end(now,cancel);
  }

  void advanceOn(uint8_t slot,const TouchView& view,double now,double dt,const TouchResponse& response,TouchPoint sensor={}) {
    if (isIris(slot,view)) iris_[slot]->advance(now);
    else touch_[slot].advance(now,dt,view.grid,response,view.folds,sensor);
  }

  void drawOn(uint8_t slot,const TouchView& view,const Rgba* source,Rgba* output,
              IrisTouch::Workspace& work,const TouchResponse& response) const {
    if (isIris(slot,view)) {
      iris_[slot]->draw(source,output,response,work);
      return;
    }
    const auto read=[&](int x,int y){return source[y*displaySide+x];};
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x)
      output[y*displaySide+x]=touch_[slot].sample(read,x,y,view.folds,view.folds,false,view.phase,view.pupil,&view.bloom);
  }

  MaterialTouch touch_[2];
  IrisTouch* iris_[2];
  TouchView view_{MaterialTouch::Mode::Free,1,10},old_=view_;
  TouchPoint origin_{},point_{};
  double since_=0,handoff_=0,lastRelease_=-10000,blend_=1;
  bool initialized_=false,previous_=false,pressed_=false;
  uint8_t current_=0;
};

}  // namespace wook
