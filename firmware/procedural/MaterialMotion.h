#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace wook {

constexpr double materialStep = 1.0 / 60;
constexpr double tau = 6.28318530717958647692;

class MaterialRandom {
 public:
  explicit MaterialRandom(uint32_t seed) : seed_(seed) {}
  uint32_t state() const { return seed_; }
  double next() {
    seed_ += 0x6d2b79f5u;
    uint32_t bits = (seed_ ^ (seed_ >> 15)) * (seed_ | 1u);
    bits ^= bits + (bits ^ (bits >> 7)) * (bits | 61u);
    return (bits ^ (bits >> 14)) / 4294967296.0;
  }
 private:
  uint32_t seed_;
};

struct FlowGrip {
  double x = 120, y = 120, dx = 0, dy = 0;
  bool held = false;
  double pressure=0;
};

struct MaterialVelocity { double x,y;bool active; };

inline MaterialVelocity modeVelocity(double x,double y,uint8_t mode,double time,uint8_t folds,const FlowGrip& grip) {
  double vx, vy;
  switch (mode) {
    case 0: {
      const double u = x - 120, v = y - 120;
      const double swirl = .92 * std::cos(std::hypot(u,v)*.065-time*.8);
      const double swell = .32 * std::sin(std::atan2(v,u)*folds+time*1.4);
      vx = u*swell-v*swirl;
      vy = v*swell+u*swirl;
      break;
    }
    case 4: {
      const double u=x-120,v=y-120,a=std::atan2(v,u),p=5*a-time*.29;
      const double lift=(48+24*std::cos(p)-std::hypot(u,v))*.92+20*std::sin(time*2);
      const double curl=-25*std::sin(p);
      vx=lift*std::cos(a)-curl*std::sin(a);
      vy=lift*std::sin(a)+curl*std::cos(a);
      break;
    }
    case 5: {
      const double u=x-120,v=y-120,r=std::hypot(u,v);
      const double pulse=.25*std::sin(3*time+r*.05)+grip.dx*5-1.05*grip.pressure;
      const double spin=.58*std::cos(.041*r+time*.65);
      vx=u*pulse-v*spin;
      vy=v*pulse+u*spin;
      break;
    }
    case 6: {
      const double a = (x-120)*.043+.56*std::sin(time*.67), v = (y-120)*.014;
      vx = -55*std::sin(a)*std::sin(v);
      vy = -73*std::cos(a)*std::cos(v);
      if (grip.held) {
        const double dx = grip.x-x, dy = grip.y-y;
        const double weight = std::exp(-(dx*dx+dy*dy)/1350);
        vx += weight*(dx*1.3+grip.dx*4);
        vy += weight*(dy*1.3+grip.dy*4-45);
      }
      break;
    }
    case 7:
      vx = 51*std::cos(time*1.6);
      vy = 39*std::sin(time*1.6);
      break;
    case 9: {
      const double column=std::floor(x/10+.5);
      const double fall=std::max(0.0,std::sin(column*2.18+time*3));
      vx=(10*column-x)*8;
      vy=9+88*fall*fall*fall;
      break;
    }
    case 13: {
      const int row = std::floor(y/17+.5);
      const int shift = (row%2)*9;
      vx = (std::floor((x-shift)/18+.5)*18+shift-x)*7;
      vy = (row*17-y)*7;
      break;
    }
    case 14: {
      const double u = x-120, v = y-120, r = std::hypot(u,v);
      const double ray = std::max(0.0,std::cos(9*std::atan2(v,u)+time*.4));
      const double jet = (110*ray*ray*ray+24)*std::max(0.0,std::sin(time*3.2-r*.026))-19;
      vx = jet*u/std::max(8.0,r);
      vy = jet*v/std::max(8.0,r);
      break;
    }
    case 15: {
      const double spin=.36*std::sin(.73*time)+.014*(grip.x-120);
      vx=(grip.x-120)*.7-(y-120)*spin;
      vy=(grip.y-120)*.85+(x-120)*spin;
      break;
    }
    case 16: {
      const double u=x-120,v=y-120,edge=32+grip.pressure*28;
      const int side=(u>0)-(u<0);
      vx=(edge-std::abs(u))*side*1.5;
      vy=-.43*v+32*std::sin(time*2+u*.07)-grip.dy*v*2;
      break;
    }
    default: return {};
  }
  return {vx,vy,true};
}

template<class Body>
void modeCurrent(Body& b,uint8_t mode,double time,uint8_t folds,double gain,const FlowGrip& grip) {
  const auto velocity=modeVelocity(b.x,b.y,mode,time,folds,grip);
  if (!velocity.active) return;
  b.vx+=(velocity.x-b.vx*.62)*gain;
  b.vy+=(velocity.y-b.vy*.62)*gain;
}

}  // namespace wook
