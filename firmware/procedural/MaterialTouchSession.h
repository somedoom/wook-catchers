#pragma once

#include "Mixer.h"
#include "MaterialTouch.h"

namespace wook {

struct TouchView {
  MaterialTouch::Mode mode;
  uint8_t grid, folds;
  double phase;
  TouchPoint pupil{120,120};

  TouchView(MaterialTouch::Mode mode,uint8_t grid,uint8_t folds,double phase=0)
      : mode(mode),grid(grid),folds(folds),phase(phase) {}

  static TouchView recorded(uint8_t id,uint8_t grid,uint8_t folds,double phase=0) {
    using Mode=MaterialTouch::Mode;
    switch (id) {
      case 0: return {Mode::Kaleidoscope,grid,folds};
      case 3: return {Mode::Vortex,grid,folds};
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
  void follow(TouchView view,double now) {
    const auto prior = view_;
    view_ = view;
    if (initialized_ && prior.mode==view.mode) return;
    previous_ = initialized_ && (pressed_ || now-lastRelease_<900);
    if (previous_) {
      current_ ^= 1;
      old_ = prior;
      handoff_ = now;
    }
    initialized_ = true;
    touch_[current_].reset(view.mode);
    if (pressed_) {
      touch_[current_].start(origin_,since_,true);
      if (point_.x!=origin_.x || point_.y!=origin_.y) touch_[current_].move(point_,now);
    }
  }

  void start(TouchPoint p,double now) {
    previous_=false;
    pressed_=true;
    origin_=point_=p;
    since_=now;
    touch_[current_].start(p,now);
  }

  void move(TouchPoint p,double now) {
    if (!pressed_) return;
    const double r=std::hypot(p.x-120,p.y-120);
    if (r>120) p={120+(p.x-120)*120/r,120+(p.y-120)*120/r};
    if (p.x==point_.x&&p.y==point_.y) return;
    point_=p;
    touch_[current_].move(p,now);
    if (previous_) touch_[current_^1].move(p,now);
  }

  void end(double now,bool cancel=false) {
    touch_[current_].end(now,cancel);
    if (previous_) touch_[current_^1].end(now,cancel);
    lastRelease_=cancel?-10000:now;
    pressed_=false;
  }

  void advance(double now,double elapsed,const TouchResponse& current={},const TouchResponse& outgoing={}) {
    blend_=binding((now-handoff_)/180,0,1);
    if (blend_>=1) previous_=false;
    if (previous_) touch_[current_^1].advance(now,elapsed,old_.grid,outgoing);
    touch_[current_].advance(now,elapsed,view_.grid,current);
  }

  template <class Read>
  Rgba sample(const Read& read,int x,int y) const {
    const auto current = touch_[current_].sample(read,x,y,view_.folds,view_.folds,false,view_.phase,view_.pupil);
    if (!previous_) return current;
    const auto outgoing = touch_[current_^1].sample(read,x,y,old_.folds,old_.folds,false,old_.phase,old_.pupil);
    return crossfade(outgoing,current,blend_*blend_*(3-2*blend_));
  }

 private:
  MaterialTouch touch_[2];
  TouchView view_{MaterialTouch::Mode::Free,1,10},old_=view_;
  TouchPoint origin_{},point_{};
  double since_=0,handoff_=0,lastRelease_=-10000,blend_=1;
  bool initialized_=false,previous_=false,pressed_=false;
  uint8_t current_=0;
};

}  // namespace wook
