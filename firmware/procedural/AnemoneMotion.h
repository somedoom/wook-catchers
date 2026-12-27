#pragma once

#include "VarietyDeck.h"
#include <memory>
#include <new>

namespace wook {

constexpr uint8_t anemoneForms=8;
using AnemoneDeck=VarietyDeck<anemoneForms>;

struct AnemoneForm {
  enum Shape : uint8_t { Bulb,Spokes,Curl,Bands,Carpet,Plume,Beads,Green };
  double disc,reach,width,spring;
  uint8_t count;
  Shape shape;
  uint32_t colours[2][3];

  bool ruffled() const { return shape==Carpet||shape==Plume; }
};

inline const AnemoneForm& anemoneForm(uint8_t index) {
  using F=AnemoneForm;
  static constexpr F forms[]={
    {8,16,2.9,42,35,F::Bulb,{{0x5e164a,0xff4762,0xffba63},{0x17484f,0x3ddc9d,0xfff694}}},
    {16,8,3.1,85,36,F::Spokes,{{0x59123d,0xff4254,0xbcff53},{0x14336a,0x16c8bc,0xfff672}}},
    {7,26,2.1,23,15,F::Curl,{{0x302251,0xab75ef,0xffdbfa},{0x17294f,0x698df1,0x81fff0}}},
    {9,18,4.2,45,18,F::Bands,{{0x5c1832,0xff7439,0xffe3a8},{0x432046,0xc05790,0xfff3dc}}},
    {20,4.6,2.2,106,108,F::Carpet,{{0x063a3b,0x49c67a,0xceff65},{0x201650,0x545fff,0x78efff}}},
    {11,13,1.5,32,72,F::Plume,{{0x813b5c,0xf8a289,0xfff4db},{0x4a527b,0xc0cfff,0xf4fffc}}},
    {7,21,2.4,35,17,F::Beads,{{0x31355d,0x5cb9b4,0xffefae},{0x5a2552,0xec79b1,0x97fff7}}},
    {12,12,3.5,53,39,F::Green,{{0x144548,0x37b79c,0xc0ffc1},{0x214834,0x7fca42,0xfffca1}}}
  };
  static_assert(sizeof forms/sizeof *forms==anemoneForms,"Anemone deck matches the form descriptors");
  return forms[index];
}

struct AnemoneArm {
  double a,x,y,reach,width,phase,curve,row,c,s;
};

struct AnemoneJoint {
  float swing,speed,tip,tipSpeed,drawIn,impact;
};

struct AnemoneState {
  double ax=0,ay=0,age=0,size=1,beat=0,recoil=0,flash=0,rotation=0,tilt=1;
  uint32_t seed=0;
  uint8_t form=0,colourway=0,count=0;
  std::unique_ptr<AnemoneJoint[]> joints;

  bool allocate(uint8_t armCount) {
    count=armCount;
    joints.reset(new(std::nothrow) AnemoneJoint[count]{});
    return bool(joints);
  }

  template<class Visit>
  void arms(double phase,const Visit& visit) const {
    auto random=MaterialRandom(seed);
    const auto& f=anemoneForm(form);
    for (int i=0;i<count;++i) {
      const double a=rotation+i*2.39996323+(random.next()-.5)*(f.shape==AnemoneForm::Plume?.27:.085);
      const double row=f.shape==AnemoneForm::Spokes||f.shape==AnemoneForm::Bands?1:std::sqrt(double(count-i)/count);
      const double fold=std::sin(5*a+phase)*.14+.07*std::cos(3*a-phase);
      const double base=f.disc*(.21+.78*row)*(f.ruffled()?1+fold:1);
      const double reach=f.reach*(.72+random.next()*.47)*(.71+.29*row);
      const double width=f.width*(.79+.36*random.next()),p=random.next()*tau,curve=(random.next()-.5)*.92;
      const double c=std::cos(a),s=std::sin(a);
      visit(i,AnemoneArm{a,base*c,base*s,reach,width,p,curve,row,c,s});
    }
  }
};

inline double anemoneLimit(double value,double lo,double hi) {
  return std::max(lo,std::min(hi,value));
}

template<class Crown>
void disturbAnemone(const Crown& b,AnemoneState& reef,double x,double y,double dx,double dy,double radius) {
  const double u=(x-b.x)/reef.size,v=(y-b.y)/reef.size;
  const double near=std::max(0.0,1-std::hypot(u,v)/(anemoneForm(reef.form).disc+radius));
  reef.recoil=std::max(reef.recoil,near);
  reef.arms(b.phase,[&](int i,const AnemoneArm& arm){
    const double distance=std::hypot(u-arm.x-arm.c*arm.reach*.61,v-arm.y-arm.s*arm.reach*.61);
    const double hit=std::max(near*.64,1-distance/(radius+arm.reach*.38));
    if (hit<=0) return;
    auto& joint=reef.joints[i];
    joint.impact=std::max(joint.impact,float(hit));
    joint.tipSpeed=anemoneLimit(joint.tipSpeed+(dy*arm.c-dx*arm.s)*hit*.56,-9,9);
  });
}

template<class Crown,class Flow,class Wake>
void moveAnemone(Crown& b,AnemoneState& reef,const Flow& flow,const Wake& current) {
  const auto& f=anemoneForm(reef.form);
  constexpr double dt=materialStep;
  reef.age+=dt;
  reef.recoil*=std::exp(-dt*2.7);
  reef.beat+=dt*(1.42+.35*std::sin(b.phase));
  reef.flash=std::max(reef.flash*std::exp(-dt*2.25),reef.recoil);
  reef.arms(b.phase,[&](int i,const AnemoneArm& arm){
    const double px=b.x+(arm.x+arm.reach*arm.c)*reef.size,py=b.y+(arm.y+arm.reach*arm.s)*reef.size;
    const auto wake=current(px,py),mode=flow(px,py);
    const double vx=wake.x+mode.x*.57+b.vx*.48,vy=wake.y+mode.y*.57+b.vy*.48;
    const double cross=anemoneLimit((vy*arm.c-vx*arm.s)*.023,-1.25,1.25);
    const double wave=.35*std::sin(reef.beat+2*arm.a)+.27*std::sin(1.56*reef.beat+arm.phase);
    const double target=std::min(1.0,arm.reach/14)*(wave+cross);
    auto& joint=reef.joints[i];
    const double speed=joint.speed+dt*(f.spring*(target-joint.swing)-9*joint.speed);
    const double swing=joint.swing+speed*dt;
    const double tipTarget=swing+.34*std::sin(reef.beat*1.9+arm.phase)+.5*cross;
    const double tipSpeed=joint.tipSpeed+dt*(.65*f.spring*(tipTarget-joint.tip)-5.2*joint.tipSpeed);
    const double impact=joint.impact*std::exp(-dt*2);
    joint={float(swing),float(speed),float(joint.tip+dt*tipSpeed),float(tipSpeed),
           float(joint.drawIn+(std::max(reef.recoil,impact)-joint.drawIn)*(1-std::exp(-dt*12))),float(impact)};
  });
  const double drag=std::exp(-dt*5);
  const double tether=b.site==255?45*dt:0;
  b.vx=anemoneLimit((b.vx+(reef.ax-b.x)*tether)*drag,-135,135);
  b.vy=anemoneLimit((b.vy+(reef.ay-b.y)*tether)*drag,-135,135);
  b.x+=b.vx*dt;b.y+=b.vy*dt;
}

}  // namespace wook
