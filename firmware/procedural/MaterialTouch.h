#pragma once

#include "MaterialResponse.h"
#include "BloomBed.h"
#include <algorithm>
#include <array>
#include <cmath>

namespace wook {

struct TouchPoint { double x, y; };

inline double binding(double v, double low, double high) {
  return std::min(high, std::max(low, v));
}

inline double mirroredAxis(double position, double side) {
  return 1 - std::abs(std::fmod(position / side, 2.0) - 1);
}

template <class Read>
Rgba touchSample(const Read& read, double x, double y) {
  const double dx = x-120, dy = y-120, squared = dx*dx+dy*dy;
  if (squared > 119*119) {
    const double inset = 119 / std::sqrt(squared);
    x = 120 + dx*inset;
    y = 120 + dy*inset;
  }
  const int left = std::floor(x), top = std::floor(y);
  const double u = x-left, v = y-top;
  const int right = std::min(left+1,displaySide-1), bottom = std::min(top+1,displaySide-1);
  const Rgba a = read(left,top), b = read(right,top), c = read(left,bottom), d = read(right,bottom);
  const auto sample = [&](uint8_t Rgba::*channel) {
    const double p = a.*channel + (b.*channel-a.*channel)*u;
    const double q = c.*channel + (d.*channel-c.*channel)*u;
    return clampByte(p+(q-p)*v);
  };
  return {sample(&Rgba::r), sample(&Rgba::g), sample(&Rgba::b), sample(&Rgba::a)};
}

// The spring field from material-touch.js works in
// material coordinates, so Mirror Tiles reads one field through reflections.
class MaterialSpring {
 public:
  void reset() {
    active_ = down_ = kicked_ = deform_ = false;
    field_.fill(Node{});
  }

  void start(TouchPoint p, double now) {
    origin_ = point_ = last_ = p;
    start_ = now;
    active_ = down_ = true;
    kicked_ = false;
  }

  void move(TouchPoint p) { if (down_) point_ = p; }

  void end(double now, bool cancel) {
    if (down_ && !cancel && now-start_<280 && std::hypot(point_.x-origin_.x,point_.y-origin_.y)<7) {
      kicked_ = true;
      kick_ = point_;
      kickTime_ = now;
    }
    down_ = false;
  }

  void advance(double now, double elapsed, uint8_t grid,const TouchResponse& response,double strength=.58) {
    if (!active_) return;
    const double side = double(displaySide)/grid;
    if (grid_ != grid) {
      grid_ = grid;
      for (int i = 0; i < displaySide; ++i) {
        axis_[i] = grid==1 ? i : mirroredAxis(i+.5,side)*displaySide;
        orientation_[i] = (int(i/side)%2 ? -1 : 1)/double(grid);
      }
    }
    const double dt = binding(elapsed,0,40)/1000;
    if (kicked_ && now-kickTime_>360) kicked_ = false;
    const auto p = down_ ? point_ : kick_;
    const bool pressed = down_ || kicked_;
    const auto project = [&](double v) { return grid==1 ? v : mirroredAxis(v,side)*displaySide; };
    const double px = project(p.x), py = project(p.y);
    const double carry = down_ ? std::min(3.0,40/std::max(12.0,elapsed)) : 0;
    const double travelX = down_ ? binding(px-project(last_.x),-64,64) : 0;
    const double travelY = down_ ? binding(py-project(last_.y),-64,64) : 0;
    constexpr double pi = 3.14159265358979323846;
    const double push = kicked_ ? std::sin(pi*std::sqrt(std::max(0.0,now-kickTime_)/360))*21 : 0;
    const double pull = down_ ? std::min(1.0,(now-start_)/320) : 0;
    const double uniformDecay=std::exp(-(9+8*response.uniform.travel)*dt);
    double peak = 0;
    for (int y = 0; y < sideNodes; ++y) {
      for (int x = 0; x < sideNodes; ++x) {
        double tx = 0, ty = 0;
        const auto traits=response.node(x,y,grid);
        const double speed=9+8*traits.travel,decay=response.map?std::exp(-speed*dt):uniformDecay;
        if (pressed) {
          const double u = x*step-px, v = y*step-py, r = std::sqrt(u*u+v*v+120);
          const double near = std::exp(-r*r/3700)*strength;
          const double radial=push/r-pull*.36, swirl=traits.drift*(pull*.32+push*.015);
          tx=near*(traits.travel*(u*radial-v*swirl)+carry*travelX);
          ty=near*(traits.travel*(v*radial+u*swirl)+carry*travelY-traits.lift*(pull*13+push*.6));
        }
        auto& n = field_[y*sideNodes+x];
        spring(n.x,n.vx,tx,dt,decay,speed,peak);
        spring(n.y,n.vy,ty,dt,decay,speed,peak);
      }
    }
    if (down_) last_ = point_;
    if (!pressed && peak<.02) reset();
    else deform_ = peak>=.01;
  }

  template <class Read>
  Rgba sample(const Read& read, int x, int y) const {
    if (!deform_) return read(x,y);
    const double gx = double(axis_[x])/step, gy = double(axis_[y])/step;
    const int ix=std::floor(gx), iy=std::floor(gy);
    const auto* row = &field_[iy*sideNodes+ix];
    const double u=gx-ix, v=gy-iy, l=(1-u)*(1-v), r=u*(1-v), s=(1-u)*v, t=u*v;
    const auto shift = [&](float Node::*value) {
      return l*(row[0].*value)+r*(row[1].*value)+s*(row[sideNodes].*value)+t*(row[sideNodes+1].*value);
    };
    return touchSample(read,x-shift(&Node::x)*orientation_[x],y-shift(&Node::y)*orientation_[y]);
  }

 private:
  struct Node { float x,y,vx,vy; };
  static constexpr int step=6, sideNodes=displaySide/step+1;
  std::array<Node, sideNodes*sideNodes> field_{};
  std::array<float, displaySide> axis_, orientation_;
  uint8_t grid_=0;
  TouchPoint origin_{},point_{},last_{},kick_{};
  double start_=0,kickTime_=0;
  bool active_=false,down_=false,kicked_=false,deform_=false;

  static void spring(float& position,float& velocity,double target,double dt,double decay,double speed,double& peak) {
    const double error=position-target, impulse=(velocity+speed*error)*dt;
    position=target+(error+impulse)*decay;
    velocity=(velocity-speed*impulse)*decay;
    peak=std::max(peak,std::max(std::abs(double(position)),std::abs(velocity)*.04));
  }
};

// Automatic material touchback for Free play, Mirror Tiles and Kaleidoscope. This
// state belongs to the screen, independently of WOOK's recorded gestures.
class MaterialTouch {
 public:
  enum class Mode { Free, Mirror, Kaleidoscope, Lava, Crystal, Solar, Vortex, Melt, Glass, Feline, ParticleIris, Bloom };

  explicit MaterialTouch(Mode mode = Mode::Free) : mode_(mode) {}

  void reset(Mode mode) {
    mode_ = mode;
    spring_.reset();
    down_ = dragging_ = rendered_ = waiting_ = false;
    hold_ = dx_ = dy_ = turn_ = pulse_ = rotation_ = 0;
    aim_ = {120,120};
    tapped_ = -10000;
    waves_ = 0;
    zoom_ = fold_ = scale_ = morph_ = bloom_ = 0;
    lastTap_ = false;
    wince_=gazeUntil_=-10000;
    gazeX_=gazeY_=dilation_=blink_=0;
  }

  void start(TouchPoint p,double now,bool continuing=false) {
    if (waiting_) finish(now,true);
    spring_.start(p,now);
    origin_ = point_ = aim_ = p;
    start_ = now;
    rotation_ = 0;
    tapped_ = -10000;
    down_ = true;
    dragging_ = rendered_ = false;
    if (usesGaze()) {
      eyePoint_=p;
      if (!continuing) wince_=now;
    }
    if (mode_ == Mode::Kaleidoscope) {
      contact_ = p;
      moved_ = false;
      doubleTap_ = lastTap_ && now-tapTime_<320 && distance(p,tapPoint_)<25;
      lastTap_ = false;
      rim_ = radius(p)>=96;
      touchAngle_ = angle(p);
      nextDrip_ = now+350;
      if (!continuing) pulse(now,doubleTap_?1.7:1);
    }
  }

  void move(TouchPoint p,double now) {
    if (!down_ || waiting_) return;
    if (std::hypot(p.x-origin_.x,p.y-origin_.y)>5) dragging_ = true;
    if (dragging_) {
      lastMove_=now;
      rendered_=false;
      const double u=point_.x-120, v=point_.y-120, x=p.x-120, y=p.y-120;
      if (mode_ != Mode::Kaleidoscope && std::hypot(u,v)>16 && std::hypot(x,y)>16)
        rotation_+=std::atan2(u*y-v*x,u*x+v*y);
    }
    point_=p;
    spring_.move(p);
    if (usesGaze() && distance(p,eyePoint_)>=2) eyePoint_=p;
    if (mode_ != Mode::Kaleidoscope || distance(p,contact_)<2) return;
    const auto old=contact_;
    contact_=p;
    if (!moved_ && distance(p,origin_)<5) return;
    moved_=true;
    nextDrip_=now+350;
    if (rim_) {
      const double delta=angle(p)-angle(old);
      rotation_+=std::atan2(std::sin(delta),std::cos(delta));
    } else scale_=binding((radius(p)-radius(origin_))/110,-.42,.52);
    morph_=.9;
  }

  void end(double now,bool cancel=false) {
    if (!cancel && down_ && dragging_ && (!rendered_ || now-lastMove_<80)) {
      waiting_=true;
      releaseAt_=lastMove_+80;
    } else finish(now,cancel);
  }

  void advance(double now,double dt,uint8_t grid=1,const TouchResponse& response={}) {
    if (waiting_) {
      if (!rendered_) releaseAt_=std::max(releaseAt_,now+48);
      if (now>=releaseAt_) finish(now,false);
    }
    rendered_=true;
    grid_=grid>=1&&grid<=6?grid:1;
    spring_.advance(now,dt,mode_==Mode::Mirror?grid_:1,response,usesGaze()?.32:.58);
    if (usesGaze()) {
      const double requested=down_?binding((now-start_-180)/850,0,1):0;
      dilation_+=(requested-dilation_)*(1-std::exp(-dt/(requested>dilation_?85:240)));
      const bool aiming=down_||now<gazeUntil_;
      const bool feline=mode_==Mode::Feline;
      const double follow=1-std::exp(-dt/(aiming?(feline?44:75):165));
      gazeX_+=((aiming?(eyePoint_.x-120)*(feline?.36:.28):0)-gazeX_)*follow;
      gazeY_+=((aiming?(eyePoint_.y-120)*(feline?.23:.18):0)-gazeY_)*follow;
      const double closing=feline?56:85,opening=feline?165:230;
      const double age=std::max(0.0,now-wince_),open=std::max(0.0,1-(age-closing)/opening);
      blink_=age<closing?std::sin(age/closing*pi*.5):open*open;
      return;
    }
    if (mode_==Mode::Kaleidoscope) {
      advanceKaleidoscope(now,dt);
      return;
    }
    const double ease=1-std::exp(-std::max(0.0,dt)/(down_?60:185));
    const bool moving=down_&&dragging_;
    const double pressure=down_&&!dragging_?binding((now-start_-230)/440,0,1):0;
    hold_+=(pressure-hold_)*ease;
    dx_+=((moving?(point_.x-origin_.x)/100:0)-dx_)*ease;
    dy_+=((moving?(point_.y-origin_.y)/100:0)-dy_)*ease;
    turn_+=((moving?rotation_:0)-turn_)*ease;
    if (down_) {
      aim_.x+=(point_.x-aim_.x)*ease;
      aim_.y+=(point_.y-aim_.y)*ease;
    }
    constexpr double halfPi=1.57079632679489661923;
    time_=now/1000;
    tapAge_=std::max(0.0,(now-tapped_)/1000);
    pulse_=tapAge_<.92?std::sin(std::min(1.0,tapAge_/.09)*halfPi)*std::pow(1-tapAge_/.92,1.6):0;
  }

  template <class Read>
  Rgba sample(const Read& read,int x,int y,uint8_t folds=10,uint8_t original=10,
              bool refold=false,double phase=0,TouchPoint pupil={120,120},const BloomPose* bloom=nullptr) const {
    const auto displaced=[&](int px,int py){return spring_.sample(read,px,py);};
    if (usesGaze()) return gazeSample(displaced,x,y,pupil);
    if (mode_==Mode::Kaleidoscope) return foldSample(displaced,x,y,folds,original,refold);
    if (mode_==Mode::Free || mode_==Mode::ParticleIris || hold_+std::abs(dx_)+std::abs(dy_)+std::abs(turn_)+pulse_<.001)
      return displaced(x,y);
    const int u=x-120,v=y-120,squared=u*u+v*v;
    if (squared>=120*120) return displaced(x,y);
    double sx=x,sy=y;
    if (mode_==Mode::Mirror) {
      const double side=double(displaySide)/grid_,scale=side/120;
      const auto direction=[&](double p){return int(p/side)%2?-1:1;};
      const double mx=(mirroredAxis(x+.5,side)-mirroredAxis(aim_.x,side))*120;
      const double my=(mirroredAxis(y+.5,side)-mirroredAxis(aim_.y,side))*120;
      const double lens=std::exp(-(mx*mx+my*my)/1400)*scale,mag=pulse_*.8+hold_*.56;
      const double slideX=direction(aim_.x)*dx_*std::min(90.0,26/scale);
      const double slideY=direction(aim_.y)*dy_*std::min(90.0,26/scale);
      sx-=direction(x)*lens*(mx*mag+slideX);
      sy-=direction(y)*lens*(my*mag+slideY);
    } else if (mode_==Mode::Vortex) {
      const double w=x-aim_.x,h=y-aim_.y;
      const double near=std::exp(-(w*w+h*h)/3100);
      const double spin=near*(pulse_*1.6+hold_*(1.9+.32*std::sin(time_*4))+dx_*1.6-dy_);
      sx=aim_.x+w*std::cos(spin)-h*std::sin(spin);
      sy=aim_.y+w*std::sin(spin)+h*std::cos(spin);
    } else if (mode_==Mode::Melt) {
      const int column=x/4;
      const double w=column*4+2-aim_.x;
      const double drop=std::exp(-w*w/1150)*(.68+.32*std::sin(column*17));
      sy-=4*std::floor(drop*(pulse_*28+hold_*48+dy_*36)/4+.5);
      sx-=4*std::floor(drop*dx_*6+.5);
    } else if (mode_==Mode::Lava) {
      const double w=x-aim_.x,h=y-aim_.y+hold_*22;
      const double buoyancy=std::exp(-(w*w+h*h)/1500);
      sx-=buoyancy*(dx_*32+w*(pulse_*.48+hold_*.28));
      sy+=buoyancy*(pulse_*21+hold_*(35+5*std::sin(time_*4))-dy_*30);
    } else {
      const double a=std::atan2(v,u),aim=angle(aim_),fan=(1+std::cos(a-aim))*.5;
      const double fan3=fan*fan*fan;
      double scale=1,twist;
      if (mode_==Mode::Bloom) {
        const double radius=std::sqrt(squared),q=radius/120;
        double angle=phase,whorl=binding((radius-38)/9,-1,1);
        if (bloom&&bloom->count) {
          size_t layer=bloom->count-1;
          while (layer && radius<bloom->rings[layer].inner) --layer;
          const auto& ring=bloom->rings[layer];
          const double seam=ring.inner?ring.inner:ring.outer*.43;
          angle=ring.phase;
          whorl=std::min(1.0,(radius-seam)/6);
          if (!layer) whorl=std::max(-1.0,whorl);
        }
        const double petal=.5+.5*whorl*std::cos(8*(a-angle));
        scale-=(hold_*(.15+.13*petal)+pulse_*fan3*fan*(.24+.23*petal))*(1-.84*q*q*q*q);
        twist=turn_*.65+dx_*.36+dy_*(q-.5)*.9+hold_*.07*whorl*std::sin(8*(a-angle));
      } else if (mode_==Mode::Crystal) {
        const double arc=(a-phase)*folds/(2*pi),sector=std::floor(arc+.5);
        const double facet=1-2*std::abs(arc-sector);
        const double distance=std::acos(binding(std::cos(phase+sector*(2*pi)/folds-aim),-1,1));
        const double band=(distance-tapAge_*4.6)/.65;
        const double strike=pulse_*std::exp(-band*band);
        scale+=facet*((hold_*fan3+strike)*.47+dy_*.32);
        twist=turn_*.5+dx_*.42+facet*dy_*.14;
      } else {
        const double rays=.7+.3*std::cos(a*9-time_*3);
        scale-=fan3*fan3*rays*(pulse_*.52+hold_*.42);
        twist=(turn_*.6+dx_*.55-dy_*.32)*std::sqrt(squared)/120;
      }
      const double c=std::cos(twist),s=std::sin(twist);
      sx=120+scale*(u*c+v*s);
      sy=120+scale*(v*c-u*s);
    }
    if ((sx-120)*(sx-120)+(sy-120)*(sy-120)>120*120) return {0,0,0,displaced(x,y).a};
    return touchSample(displaced,sx,sy);
  }

 private:
  static constexpr double pi=3.14159265358979323846;
  struct Wave { double time, power; };
  MaterialSpring spring_;
  Mode mode_;
  std::array<Wave,14> wave_;
  size_t waves_=0;
  TouchPoint tapPoint_{},contact_{};
  double tapTime_=0,nextDrip_=0,touchAngle_=0;
  double zoom_=0,fold_=0,scale_=0,morph_=0,bloom_=0;
  bool lastTap_=false,doubleTap_=false,moved_=false,rim_=false;
  TouchPoint origin_{},point_{},aim_{120,120};
  double start_=0,lastMove_=0,releaseAt_=0,tapped_=-10000;
  double hold_=0,dx_=0,dy_=0,turn_=0,rotation_=0,pulse_=0;
  double time_=0,tapAge_=0;
  TouchPoint eyePoint_{120,120};
  double wince_=-10000,gazeUntil_=-10000,gazeX_=0,gazeY_=0,dilation_=0,blink_=0;
  uint8_t grid_=1;
  bool down_=false,dragging_=false,rendered_=false,waiting_=false;

  static double distance(TouchPoint a,TouchPoint b) { return std::hypot(a.x-b.x,a.y-b.y); }
  static double radius(TouchPoint p) { return std::hypot(p.x-120,p.y-120); }
  static double angle(TouchPoint p) { return std::atan2(p.y-120,p.x-120); }

  void pulse(double now,double power) {
    if (waves_==wave_.size()) {
      for (size_t i=1;i<waves_;++i) wave_[i-1]=wave_[i];
      --waves_;
    }
    wave_[waves_++]={now,power};
  }

  void advanceKaleidoscope(double now,double dt) {
    size_t alive=0;
    bloom_=0;
    for (size_t i=0;i<waves_;++i) {
      const double age=now-wave_[i].time;
      if (age>=820) continue;
      wave_[alive++]=wave_[i];
      const double fade=1-std::max(0.0,age)/820;
      bloom_+=.19*wave_[i].power*fade*fade*std::min(1.0,age/85);
    }
    waves_=alive;
    if (down_&&now>=nextDrip_) {
      morph_=std::max(morph_,.8);
      nextDrip_=now+240;
    }
    const double ease=1-std::exp(-std::max(0.0,dt)/(down_?42:145));
    turn_+=(rotation_-turn_)*ease;
    zoom_+=(scale_-zoom_)*ease;
    fold_+=(morph_-fold_)*ease;
  }

  template <class Read>
  Rgba foldSample(const Read& read,int x,int y,uint8_t folds,uint8_t original,bool refold) const {
    if (!refold&&!waves_&&std::abs(turn_)+std::abs(zoom_)+fold_<.008) return read(x,y);
    const double u=x+.5-120,v=y+.5-120,r=static_cast<float>(std::sqrt(u*u+v*v));
    const double rotated=static_cast<float>(std::atan2(v,u))-turn_;
    const double sector=2*pi/folds;
    const double wrapped=std::fmod(std::fmod(rotated,sector)+sector,sector);
    const int segment=std::floor(touchAngle_*original/pi);
    const double axis=(segment+(segment&1))*pi/original;
    const double direction=(segment&1?-1.0:1.0)*folds/original;
    const double mirrored=axis+std::min(wrapped,sector-wrapped)*direction;
    const double petal=std::cos(rotated*folds);
    const double opening=(zoom_+.12*fold_)*(.55+.45*petal)+bloom_*(.65+.35*petal);
    const double radius=r/(1+opening*std::sin(std::min(1.0,r/130)*pi*.85));
    return touchSample(read,119.5+radius*std::cos(mirrored),119.5+radius*std::sin(mirrored));
  }

  bool usesGaze() const { return mode_==Mode::Glass||mode_==Mode::Feline; }

  template<class Read>
  Rgba gazeSample(const Read& read,int x,int y,TouchPoint pupil) const {
    if (blink_==0 && dilation_<.002 && std::abs(gazeX_)+std::abs(gazeY_)<.035) return read(x,y);
    const bool feline=mode_==Mode::Feline;
    const double u=(x-120)/(feline?126.0:118.0),v=y-120;
    if (std::abs(u)>=1) return read(x,y);
    const double lid=(feline?93:85)*(1-u*u),outer=std::min(120.0,lid+26),height=std::abs(v);
    if (v< -outer || v>=outer) return read(x,y);
    const double opening=lid*(1-.89*blink_);
    const double mass=height<opening?height*lid/opening:lid+(height-opening)*(outer-lid)/(outer-opening);
    const double sy=120+std::copysign(mass,v),dx=x-pupil.x,dy=sy-pupil.y;
    const double radius=feline?106:87;
    const double gain=std::max(0.0,1-(dx*dx+dy*dy)/(radius*radius))*std::min(1.0,(outer-mass)/24);
    double fromX=x-gazeX_*gain,fromY=sy-gazeY_*gain;
    if (feline) {
      if (dilation_>.002) {
        const double px=(fromX-pupil.x)/82,py=(fromY-pupil.y)/76;
        const double mask=std::max(0.0,1-px*px-py*py);
        fromX-=(fromX-pupil.x)*mask*mask*.76*dilation_;
      }
    } else {
      const double focus=dilation_*gain*.39;
      fromX+=(pupil.x-fromX)*focus;
      fromY+=(pupil.y-fromY)*focus;
    }
    return touchSample(read,fromX,fromY);
  }

  void finish(double now,bool cancel) {
    spring_.end(now,cancel);
    if (mode_==Mode::Kaleidoscope) {
      if (down_&&!cancel&&!moved_&&!doubleTap_&&now-start_<300) {
        lastTap_=true;
        tapPoint_=origin_;
        tapTime_=now;
      }
      turn_=std::atan2(std::sin(turn_),std::cos(turn_));
      rotation_=scale_=morph_=0;
    } else if (usesGaze() && down_) {
      gazeUntil_=cancel?now:now+420;
      if (cancel) wince_=-10000;
    } else if (down_&&!cancel&&!dragging_&&now-start_<280) tapped_=now;
    down_=waiting_=false;
  }
};

}  // namespace wook
