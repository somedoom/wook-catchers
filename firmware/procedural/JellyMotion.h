#pragma once

#include "MaterialMotion.h"
#include <array>
#include <memory>
#include <new>

namespace wook {

inline double jellyUnit(double n) { return std::max(0.0,std::min(n,1.0)); }

struct JellyState {
  static constexpr int segments=12,fullArms=9,irisArms=5;
  // Pack 37 fractional bits into six bytes per coordinate. The solver
  // needs the extra precision where a trailing arm folds back on itself.
  class Coordinate {
   public:
    Coordinate() = default;
    Coordinate(double value) {
      const double rounded=std::round(value*unitsPerPixel);
      const auto units=static_cast<int64_t>(std::max(-double(sign),std::min(double(sign-1),rounded)));
      const uint64_t packed=static_cast<uint64_t>(units);
      for (unsigned i=0;i<bytes_.size();++i) bytes_[i]=uint8_t(packed>>(8*i));
    }
    operator double() const {
      uint64_t packed=0;
      for (unsigned i=0;i<bytes_.size();++i) packed|=uint64_t(bytes_[i])<<(8*i);
      return (double(packed)-(packed&sign?2.0*sign:0))/unitsPerPixel;
    }
    void operator-=(double value) { *this=Coordinate(double(*this)-value); }

   private:
    static constexpr double unitsPerPixel=double(uint64_t(1)<<37);
    static constexpr uint64_t sign=uint64_t(1)<<47;
    std::array<uint8_t,6> bytes_{};
  };
  struct Node { Coordinate x,y,px,py; };
  static_assert(sizeof(Node)==24,"Keep the tentacle node storage budget");
  struct Arm {
    double phase,step,side;
    std::array<Node,segments+1> nodes;
  };
  std::unique_ptr<Arm[]> arms;
  uint8_t count=0;
  double age=0,size=1,angle=0,turn=0,spin=0,swim=0,period=1.57,pitch=.18,hue=173;

  bool allocate(uint8_t n) {
    count=n;
    arms.reset(new(std::nothrow) Arm[n]);
    return bool(arms);
  }
};

struct JellyBell {
  double span,height,lip,curl;
  static double stroke(double phase) {
    const auto ease=[](double p){return .5-.5*std::cos(tau*.5*jellyUnit(p));};
    return ease(phase/.26)-ease((phase-.26)/.46);
  }

  JellyBell(double r,double p) {
    const double flex=stroke(p),rim=stroke(std::fmod(p+.935,1.0));
    span=r*(1.19-.39*rim+.085*std::sin(tau*.5*jellyUnit((p-.52)/.39)));
    height=r*(.82+.54*flex);
    lip=r*(.16+.36*rim);
    curl=.24*(rim-flex);
  }
};

struct JellyJet { double x,y,dx,dy,r; };

// Same 1/4096-pixel lattice and tie direction as Studio Math.round.
inline double jellyPosition(double value) {
  return std::floor(value*4096+.5)/4096;
}

template<class Body>
void stabilizeJellyMotion(Body& body,JellyState& jelly) {
  body.x=jellyPosition(body.x);body.y=jellyPosition(body.y);
  body.vx=jellyPosition(body.vx);body.vy=jellyPosition(body.vy);
  jelly.angle=jellyPosition(jelly.angle);jelly.turn=jellyPosition(jelly.turn);jelly.spin=jellyPosition(jelly.spin);
  for (int i=0;i<jelly.count;++i) for (auto& node:jelly.arms[i].nodes)
    node={jellyPosition(node.x),jellyPosition(node.y),jellyPosition(node.px),jellyPosition(node.py)};
}

template<class Body>
bool hatchJelly(Body& b,JellyState& jelly,MaterialRandom& random,double scale,double pressure,bool site) {
  const uint8_t armCount=site?JellyState::irisArms:JellyState::fullArms;
  if (!jelly.allocate(armCount)) return false;
  jelly.size=scale*(.82+.29*pressure)*(.82+.33*random.next())*(site?.44:1);
  b.r=18*jelly.size;
  jelly.angle=(random.next()-.5)*1.62;
  jelly.swim=random.next();jelly.period=1.57+random.next()*.83;
  jelly.pitch=.18+.28*random.next();
  jelly.hue=173+random.next()*119;
  const auto c=std::cos(jelly.angle),s=std::sin(jelly.angle);
  for (int i=0;i<armCount;++i) {
    auto& arm=jelly.arms[i];
    arm.side=2.0*i/(armCount-1)-1;
    const double length=b.r*(1.74+1.65*random.next()-.72*std::abs(arm.side));
    arm.phase=tau*random.next();
    arm.step=length/JellyState::segments;
    for (int j=0;j<=JellyState::segments;++j) {
      const double f=double(j)/JellyState::segments;
      const double u=arm.side*b.r*(.78-.32*f)+.18*b.r*std::sin(6*f+arm.phase)*f,v=b.r*.23+f*length;
      const double x=b.x+c*u-s*v,y=b.y+s*u+c*v;
      arm.nodes[j]={x,y,x,y};
    }
  }
  return true;
}

template<class Body,class Jet>
void moveJelly(Body& b,JellyState& jelly,double clock,const Jet& emitJet) {
  constexpr double dt=materialStep;
  jelly.age+=dt;
  const double p=jelly.swim=std::fmod(jelly.swim+dt/jelly.period,1.0);
  const double thrust=std::sin(tau*.5*jellyUnit(p/.29)),refill=std::sin(tau*.5*jellyUnit((p-.57)/.30));
  const double jet=thrust*thrust;
  const double x=b.x-120,y=b.y-120,d=std::hypot(x,y);
  const double edge=jellyUnit((d+b.r-69)/46);
  const double course=std::atan2(-x,y)-jelly.angle,steer=std::atan2(std::sin(course),std::cos(course));
  const double drift=.44*std::sin(clock*.83+b.phase)+.18*std::sin(clock*1.92+b.phase);
  jelly.turn+=(drift+edge*steer*1.32-jelly.turn)*dt*2.15;
  jelly.angle+=dt*(std::max(-1.14,std::min(1.14,jelly.turn))+.11*jelly.spin);
  jelly.spin*=std::exp(-3*dt);
  const double dx=std::sin(jelly.angle),dy=-std::cos(jelly.angle);
  const double push=(jet*138+refill*refill*53+3)*std::sqrt(jelly.size);
  b.vx+=dx*dt*push;b.vy+=dy*dt*push;
  if (jet>.01) emitJet(b.x-dx*b.r*.55,b.y-dy*b.r*.55,-dx*jet,-dy*jet);
  const double drag=std::exp(-1.12*dt);
  b.vx=std::max(-135.0,std::min(135.0,b.vx*drag));
  b.vy=std::max(-135.0,std::min(135.0,b.vy*drag));
  b.x+=b.vx*dt;b.y+=b.vy*dt;
}

inline void stirJelly(JellyState& jelly,double x,double y,double dx,double dy,double size) {
  dx=std::max(-12.0,std::min(12.0,dx));dy=std::max(-12.0,std::min(12.0,dy));
  for (int i=0;i<jelly.count;++i) for (auto& n:jelly.arms[i].nodes) {
    const double pull=std::max(0.0,1-std::hypot(n.x-x,n.y-y)/(22*size))*.17;
    n.px-=dx*pull;n.py-=dy*pull;
  }
}

template<class Body,class Flow,class Wake,class Glitter>
void trailJelly(const Body& b,JellyState& jelly,double time,const Flow& flow,const Wake& wake,const Glitter& flakes) {
  constexpr int parts=JellyState::segments;
  constexpr double dt=materialStep;
  const JellyBell bell(b.r,jelly.swim);
  const double c=std::cos(jelly.angle),s=std::sin(jelly.angle);
  for (int i=0;i<jelly.count;++i) {
    auto& arm=jelly.arms[i];
    struct Position { double x,y; };
    std::array<Position,parts+1> nodes;
    for (int j=0;j<=parts;++j) nodes[j]={arm.nodes[j].x,arm.nodes[j].y};
    const double u=arm.side*bell.span*.86,v=bell.lip+jelly.pitch*bell.span*.54*(1-arm.side*arm.side);
    nodes[0].x=b.x+c*u-s*v;nodes[0].y=b.y+s*u+c*v;
    for (int j=1;j<=parts;++j) {
      auto& n=nodes[j];
      const double f=double(j)/parts,x=n.x,y=n.y;
      const auto local=flow(x,y),current=wake(x,y);
      const double vx=local.x*.63+current.x*.37,vy=local.y*.63+current.y*.37;
      const double wave=std::sin(3.65*time+arm.phase-6*f)+.63*std::sin(2.4*time+b.phase-4*f);
      const double behind=(y-b.y)*c-(x-b.x)*s;
      const double pull=((1.5-f)*63+std::max(0.0,f*arm.step*parts*.65-behind)*4)*jelly.size;
      const double flutter=wave*(.43+f)*78*jelly.size;
      auto& previous=arm.nodes[j];
      n.x+=.932*(x-previous.px)+dt*(.068*vx+dt*(c*flutter-s*pull));
      n.y+=.932*(y-previous.py)+dt*(.068*vy+dt*(s*flutter+c*pull));
      previous.px=x;previous.py=y;
    }
    for (int pass=0;pass<3;++pass) for (int j=1;j<=parts;++j) {
      auto& a=nodes[j-1];auto& n=nodes[j];
      const double dx=double(n.x)-a.x,dy=double(n.y)-a.y,d=std::hypot(dx,dy);
      const double k=(1-arm.step/(d?d:.001))*(j==1?1:.5);
      n.x-=k*dx;n.y-=k*dy;
      if (j>1) {a.x+=k*dx;a.y+=k*dy;}
    }
    for (int j=0;j<=parts;++j) {
      arm.nodes[j].x=nodes[j].x;
      arm.nodes[j].y=nodes[j].y;
    }
    for (int j=2;j<=parts;j+=3) flakes(arm.nodes[j]);
  }
}

}  // namespace wook
