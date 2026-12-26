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
    lean_={};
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

  void advance(double now, double elapsed, uint8_t grid,const TouchResponse& response,double strength=.58,
               bool lava=false,TouchPoint sensor={}) {
    const bool tilted=sensor.x!=0||sensor.y!=0;
    if (tilted) active_=true;
    if (!active_) return;
    const double scale=34/std::max(1.0,std::hypot(sensor.x,sensor.y));
    const TouchPoint tilt={sensor.x*scale,sensor.y*scale};
    const TouchPoint impulse={17*(tilt.x-lean_.x),17*(tilt.y-lean_.y)};
    lean_=tilt;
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
    const auto speedOf=[&](double a){return lava||tilted?13+3*a:9+8*a;};
    const double uniformDecay=std::exp(-speedOf(response.uniform.travel)*dt);
    const double towX=lava&&down_?(px-origin_.x)*.36+travelX*carry*.17:0;
    const double towY=lava&&down_?(py-origin_.y)*.36+travelY*carry*.17:0;
    double peak = 0;
    for (int y = 0; y < sideNodes; ++y) {
      for (int x = 0; x < sideNodes; ++x) {
        double tx = 0, ty = 0;
        const auto traits=response.node(x,y,grid);
        const double speed=speedOf(traits.travel),decay=response.map?std::exp(-speed*dt):uniformDecay;
        if (pressed&&lava) {
          const double u=x*step-px,v=y*step-py;
          const double weight=std::exp(-(u*u+v*v)/4400),spread=.12*pull+.011*push;
          const double mx=towX+u*spread-v*traits.drift*pull*.12;
          const double my=towY+v*spread+u*traits.drift*pull*.12-(pull*20+push*.75)*(1+traits.lift*.28);
          const double gain=weight*32/std::sqrt(1024+mx*mx+my*my);
          tx=mx*gain;ty=my*gain;
        } else if (pressed) {
          const double u = x*step-px, v = y*step-py, r = std::sqrt(u*u+v*v+120);
          const double near = std::exp(-r*r/3700)*strength;
          const double radial=push/r-pull*.36, swirl=traits.drift*(pull*.32+push*.015);
          tx=near*(traits.travel*(u*radial-v*swirl)+carry*travelX);
          ty=near*(traits.travel*(v*radial+u*swirl)+carry*travelY-traits.lift*(pull*13+push*.6));
        }
        auto& n = field_[y*sideNodes+x];
        if (tilted||impulse.x||impulse.y) {
          const double u=x*step-120,v=y*step-120,room=std::max(0.0,1-(u*u+v*v)/14400);
          tx+=room*tilt.x;ty+=room*tilt.y;
          n.vx+=room*impulse.x;n.vy+=room*impulse.y;
        }
        spring(n.x,n.vx,tx,dt,decay,speed,peak);
        spring(n.y,n.vy,ty,dt,decay,speed,peak);
      }
    }
    if (down_) last_ = point_;
    if (!pressed && !tilted && peak<.02) reset();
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
  TouchPoint origin_{},point_{},last_{},kick_{},lean_{};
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

  static bool flatMirror(Mode mode) {
    return mode==Mode::Kaleidoscope || mode==Mode::Mirror || mode==Mode::Crystal;
  }

  explicit MaterialTouch(Mode mode = Mode::Free) : mode_(mode) {}

  void reset(Mode mode) {
    mode_ = mode;
    spring_.reset();
    down_ = dragging_ = rendered_ = waiting_ = false;
    hold_ = dx_ = dy_ = turn_ = pulse_ = rotation_ = 0;
    aim_ = {120,120};
    tapped_ = -10000;
    stamp_=-1;plane_={};shiftX_=shiftY_=0;
    start_=-10000;gesture_=amount_=0;
    wince_=gazeUntil_=-10000;
    gazeX_=gazeY_=dilation_=blink_=0;
  }

  void start(TouchPoint p,double now,bool continuing=false) {
    if (waiting_) finish(now,true);
    if (!usesMirrors()) spring_.start(p,now);
    plane_={};gesture_=amount_=0;lastMove_=-10000;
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
  }

  void move(TouchPoint p,double now) {
    if (!down_ || waiting_) return;
    if (usesMirrors()) {
      const double u=point_.x-120,v=point_.y-120,dx=p.x-point_.x,dy=p.y-point_.y;
      if (dx*dx+dy*dy<1) return;
      lastMove_=now;
      if (mode_==Mode::Mirror) {point_=p;return;}
      const double r=std::hypot(u,v);
      gesture_=binding(gesture_+(r-std::hypot(u+dx,v+dy))/88+
                       (u*dy-v*dx)/(std::max(r,24.0)*155),-.94,.94);
      point_=p;
      return;
    }
    if (std::hypot(p.x-origin_.x,p.y-origin_.y)>5) dragging_ = true;
    if (dragging_) {
      lastMove_=now;
      rendered_=false;
      const double u=point_.x-120, v=point_.y-120, x=p.x-120, y=p.y-120;
      if (!usesMirrors() && std::hypot(u,v)>16 && std::hypot(x,y)>16)
        rotation_+=std::atan2(u*y-v*x,u*x+v*y);
    }
    point_=p;
    if (!usesMirrors()) spring_.move(p);
    if (usesGaze() && distance(p,eyePoint_)>=2) eyePoint_=p;
  }

  void end(double now,bool cancel=false) {
    if (!usesMirrors() && !cancel && down_ && dragging_ && (!rendered_ || now-lastMove_<80)) {
      waiting_=true;
      releaseAt_=lastMove_+80;
    } else finish(now,cancel);
  }

  void advance(double now,double dt,uint8_t grid=1,const TouchResponse& response={},uint8_t folds=10,TouchPoint sensor={}) {
    if (waiting_) {
      if (!rendered_) releaseAt_=std::max(releaseAt_,now+48);
      if (now>=releaseAt_) finish(now,false);
    }
    rendered_=true;
    grid_=grid>=1&&grid<=6?grid:1;
    if (usesMirrors()) {
      if (mode_!=Mode::Mirror) grid_=1;
      advanceMirrors(now,folds);
      return;
    }
    const bool fluid=mode_==Mode::Lava||mode_==Mode::Free||mode_==Mode::Vortex;
    spring_.advance(now,dt,1,response,usesGaze()?.32:.58,mode_==Mode::Lava,fluid?sensor:TouchPoint{});
    if (mode_==Mode::Lava) return;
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
    if (usesMirrors()) return reflection(read,x,y,folds,original,refold && folds!=original && mode_==Mode::Kaleidoscope);
    if (mode_==Mode::Free || mode_==Mode::Lava || mode_==Mode::ParticleIris || hold_+std::abs(dx_)+std::abs(dy_)+std::abs(turn_)+pulse_<.001)
      return displaced(x,y);
    const int u=x-120,v=y-120,squared=u*u+v*v;
    if (squared>=120*120) return displaced(x,y);
    double sx=x,sy=y;
    if (mode_==Mode::Vortex) {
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
  MaterialSpring spring_;
  Mode mode_;
  TouchPoint plane_{};
  double stamp_=-1,gesture_=0,amount_=0,cosine_=1,sine_=0;
  uint8_t facets_=0;
  std::array<double,8> slopes_{};
  int shiftX_=0,shiftY_=0;
  TouchPoint origin_{},point_{},aim_{120,120};
  double start_=-10000,lastMove_=0,releaseAt_=0,tapped_=-10000;
  double hold_=0,dx_=0,dy_=0,turn_=0,rotation_=0,pulse_=0;
  double time_=0,tapAge_=0;
  TouchPoint eyePoint_{120,120};
  double wince_=-10000,gazeUntil_=-10000,gazeX_=0,gazeY_=0,dilation_=0,blink_=0;
  uint8_t grid_=1;
  bool down_=false,dragging_=false,rendered_=false,waiting_=false;

  static double distance(TouchPoint a,TouchPoint b) { return std::hypot(a.x-b.x,a.y-b.y); }

  static double angle(TouchPoint p) { return std::atan2(p.y-120,p.x-120); }

  bool usesMirrors() const {
    return flatMirror(mode_);
  }
  bool radialMirror() const {
    return mode_==Mode::Kaleidoscope || mode_==Mode::Crystal;
  }
  void advanceMirrors(double now,uint8_t folds) {
    const double elapsed=stamp_<0?.064:std::max(0.0,(now-stamp_)*.001);
    const double dt=std::min(.12,elapsed);
    stamp_=now;
    if (radialMirror()) {
      const bool pressed=down_||now-start_<100;
      const double target=pressed?gesture_*(mode_==Mode::Crystal?.78:1):0;
      amount_+=(target-amount_)*(1-std::exp(pressed?-dt/.044:-elapsed/.18));
      if ((down_&&now-lastMove_>=100)||std::abs(target-amount_)<.002) amount_=target;
      if (!amount_) return;
      if (folds<4||folds>16||folds%2) folds=10;
      if (facets_!=folds) {
        facets_=folds;
        for (int k=1;k<folds/2;++k) slopes_[k]=4*k==folds?1:std::tan(pi*k/folds);
      }
      const double angle=amount_*pi/folds;
      cosine_=std::cos(angle);sine_=std::sin(angle);
      return;
    }
    const bool pressed=down_||now-start_<100;
    const double rise=down_&&now-lastMove_>=100?1:1-std::exp(-(pressed?dt:elapsed*.56)*18);
    const bool tap=!down_&&lastMove_<0&&gesture_!=0;
    auto update=[&](double& value,double p,double origin) {
      const double target=pressed?binding((tap?.12*(p-120):.55*(p-origin))*151/128,-16,16):0;
      value+=(target-value)*rise;
      return int(std::round(value/grid_));
    };
    shiftX_=update(plane_.x,point_.x,origin_.x);
    shiftY_=update(plane_.y,point_.y,origin_.y);
    if (!shiftX_&&!shiftY_&&grid_>1&&std::max(std::abs(plane_.x),std::abs(plane_.y))>=.5) {
      if (std::abs(plane_.x)>std::abs(plane_.y)) shiftX_=plane_.x<0?-1:1;
      else shiftY_=plane_.y<0?-1:1;
    }
  }

  // Adjacent radial half-wedges turn in opposite directions. A single
  // rotation per half-wedge preserves radius without stretching the plate.
  template<class Read>
  Rgba reflection(const Read& read,int x,int y,uint8_t folds,uint8_t original,bool refold) const {
    if (grid_>1) {
      const int side=displaySide/grid_;
      auto tile=[&](int i,int shift) {
        const int cell=i/side,start=cell*side;
        const int k=i-start+(cell%2?shift:-shift);
        return start+(k<0?-1-k:k>=side?2*side-1-k:k);
      };
      return read(tile(x,shiftX_),tile(y,shiftY_));
    }
    if (mode_==Mode::Mirror) {
      x-=shiftX_;y-=shiftY_;
      if (unsigned(x)>=displaySide||unsigned(y)>=displaySide) return {0,0,0,255};
      return read(x,y);
    }
    if (!inDisplay(x,y)) return read(x,y);
    if (amount_) {
      const double u=x-119.5,v=y-119.5;
      double s=(u<0)==(v<0)?sine_:-sine_;
      for (int k=1;k<facets_/2&&std::abs(v)>std::abs(u)*slopes_[k];++k) s=-s;
      x=int(120+u*cosine_+v*s);
      y=int(120+v*cosine_-u*s);
      if (!inDisplay(x,y)) {
        if (std::abs(x-119.5)>std::abs(y-119.5)) x+=x<120?1:-1;
        else y+=y<120?1:-1;
      }
    }
    if (!refold||!folds||!original) return read(x,y);
    const double u=x-119.5,v=y-119.5,r=std::hypot(u,v),a=std::atan2(v,u);
    if (r>=120) return {0,0,0,255};
    const double period=2*pi/folds,wedge=std::abs(a-period*std::floor(a/period+.5));
    Rgba colour={0,0,0,255};
    for (int k=0;k*original<folds;++k) {
      const double angle=k*period*.5+(k%2?period*.5-wedge:wedge);
      if (k&&angle>pi/original) continue;
      colour=read(int(120+r*std::cos(angle)),int(120+r*std::sin(angle)));
      if (colour.r>=8||colour.g>=4||colour.b>=8) break;
    }
    return colour;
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
    if (usesMirrors()) {
      // Preserve an entire between-frame flick, including its direction.
      if (!rendered_&&std::abs(gesture_)<.16) gesture_=gesture_<0?-.16:.16;
      tapped_=cancel?-10000:now;
      if (cancel) start_=-10000;
      down_=waiting_=false;
      return;
    }
    spring_.end(now,cancel);
    if (usesGaze() && down_) {
      gazeUntil_=cancel?now:now+420;
      if (cancel) wince_=-10000;
    } else if (down_&&!cancel&&!dragging_&&now-start_<280) tapped_=now;
    down_=waiting_=false;
  }
};

}  // namespace wook
