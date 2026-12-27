// Headless native reference. No SDK, display, or microphone is opened.
#include <cassert>
#include <initializer_list>
#include <cstdio>
#include <cstring>
#include <cstdlib>
#include <cmath>
#include "../firmware/encore/NightShift.h"
#include "../firmware/encore/PaperSun.h"
#include "../firmware/encore/Quicksilver.h"

using namespace Encore;

static void bounded(const Quicksilver &q){
  assert(q.count>=24 && q.count<=77);
  assert(q.clock>=0&&q.clock<200*q.tau);
  assert(std::isfinite(q.spin+q.lean+q.clock+q.orbitTime));
  assert(q.crown>=0 && q.crown<=1 && q.orbit>=0 && q.orbit<=1);
  for(auto &p:q.pool){
    assert(std::isfinite(p.x+p.y+p.vx+p.vy));
    assert(std::hypot(p.x-120,p.y-120)<118);
  }
  for(int i=0;i<q.count;i++){
    const auto &p=q.drops[i];
    assert(std::isfinite(p.x+p.y+p.r+p.ir) && p.r>.17f);
    assert(std::hypot(p.x-120,p.y-120)<215);
  }
}

static void controls(){
  for(float sign:{-1.f,1.f}){
    Quicksilver q{};
    auto tick=[&](float x,float y,bool down,float dt=1.f/60){
      q.step({0,dt,x,y,down,0,0,0});
      bounded(q);
    };
    for(int i=0;i<120;i++)tick(120,120,true);
    assert(q.caught>=0 && q.crown>.99f && q.count>=60);
    const int heart=q.anchor;
    tick(120,120,false);
    assert(q.caught<0);
    tick(212,64,true);
    assert(q.anchor==heart); // re-grip a still assembled crown
    tick(211,67,false);
    for(int i=0;i<80;i++)tick(120,120,false);
    assert(q.crown<.001f);
    for(int i=0;i<45;i++)tick(45+150.f*(i%8)/7,135,true);
    assert(q.orbitTime==0);
    tick(120,120,false);
    for(int i=0;i<50;i++){
      float a=i*sign*q.tau/48;
      tick(120+77*std::cos(a),120+77*std::sin(a),true);
    }
    tick(120,120,false);
    assert(q.orbitTime>2 && q.whirl==sign && q.caught==-1);
    for(int i=0;i<70;i++)tick(120,120,false);
    assert(q.orbit>.99f);
    for(auto &p:q.pool){
      const float r=std::hypot(p.x-120,p.y-120);
      assert(r>48 && r<100);
    }
    for(int i=0;i<330;i++)tick(120,120,false);
    assert(q.orbit==0 && q.orbitTime==0);
    // Between two refreshes: one explicitly latched contact and a release.
    tick(32,88,true,0);tick(32,88,false,0);
    assert(q.wave==0 && q.caught<0);
  }
  Quicksilver q{};
  for(int i=0;i<38000;i++){
    q.step({0xfffff000u+100u*i,.1f,float((i*31)%240),float((i*7)%240),
            (i/43)%2==0,i%2?1.f:-1.f,i%3?-1.f:1.f,float((i%13)==0)});
    bounded(q);
  }
}

template<int scale,typename Pixel,typename Scene>
void compare(const Scene &s){
  constexpr int size=240*scale, n=size*size, guard=size;
  static Pixel frame[n+guard*2],strips[n+guard*2];
  std::memset(frame,0x22,sizeof(frame));
  std::memset(strips,0xcf,sizeof(strips));
  s.template paint<scale>(frame+guard,0,size);
  // Reverse the strip order, with one-row tails. Check the whole frame and
  // every byte in the guard bands even when no optional effect is active.
  int bottom=size;
  while(bottom){
    int top=bottom>37?bottom-37:0;
    s.template paint<scale>(strips+guard,top,bottom);
    bottom=top;
  }
  for(int i=0;i<guard;i++)for(int offset:{0,n+guard}){
    assert(frame[offset+i]==Pixel(0x22222222u));
    assert(strips[offset+i]==Pixel(0xcfcfcfcfu));
  }
  assert(!std::memcmp(frame+guard,strips+guard,n*sizeof(Pixel)));
  assert(std::fwrite(frame+guard,sizeof(Pixel),n,stdout)==size_t(n));
}

template<class Scene> void trace(){
  Scene s{};
  unsigned ms;
  int pressed,scale;
  float dt,x,y,tx,ty,pulse;
  while(std::scanf("%u %f %f %f %d %f %f %f %d",&ms,&dt,&x,&y,&pressed,&tx,&ty,&pulse,&scale)==9){
    s.step({ms,dt,x,y,pressed!=0,tx,ty,pulse});
    if(scale==1)compare<1,uint16_t>(s);
    if(scale==2)compare<2,uint32_t>(s);
    if(scale==3)compare<3,uint32_t>(s);
  }
}

int main(int argc,char **argv){
  assert(argc==2);
  if(!std::strcmp(argv[1],"nightshift"))trace<NightShift>();
  else if(!std::strcmp(argv[1],"papersun"))trace<PaperSun>();
  else if(!std::strcmp(argv[1],"quicksilver")){controls();trace<Quicksilver>();}
  else return 2;
  return 0;
}
