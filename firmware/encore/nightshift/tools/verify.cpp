// Exercises real controls and the data consumed by each renderer. No devices.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cassert>
#include <cstring>
#include <limits>
#include <set>
#include <vector>
#include "../../NightShift.h"
#include "../Guide.h"

using Scene = Encore::NightShift;
using Input = Encore::Input;
static unsigned frames=0;
static float leastClearance=100;
static int inspected=0,occupancy=0;

static Input touch(float x,bool held=true,float y=120,float dt=.03333333f){
  return Input{uint32_t(frames++*31),dt,x,y,held,0,0,0};
}
static void near(float a,float b,float tolerance=.005f){
  if(std::fabs(a-b)>tolerance){
    std::fprintf(stderr,"Discontinuity %.8g vs %.8g (max %.8g)\n",a,b,tolerance);std::abort();
  }
}
static void clear(float x,float y,float radius){
  const float gx=std::fabs(Scene::wrap(x+48,96)-48);
  const float gy=std::fabs(Scene::wrap(y+48,96)-48);
  const float gap=12-std::min(gx,gy)-radius;
  assert(gap>0);
  leastClearance=std::min(leastClearance,gap);
}
static void position(const Scene& c){
  assert(c.heading>=0&&c.heading<=3&&c.distance>=0&&c.distance<96);
  assert(c.cam>=1&&c.cam<=6.26f+.01f);
  assert(c.nextTurn>=-1&&c.nextTurn<=1);
  clear(c.cx,c.cy,.28f);
  // Project the craft 3 m ahead of the optical centre, with its wingtips.
  float lateral=(c.px-120)*3/c.focal;
  clear(c.cx+3*c.dx-lateral*c.dy,c.cy+3*c.dy+lateral*c.dx,.97f);
  // The gates are on straight stretches. The trams cross on separate
  // decks at 7.65 m and 9 m, below the overhead machinery at 10.02 m.
  clear(Scene::east(c.heading)*55-Scene::south(c.heading)*c.gateX,
        Scene::south(c.heading)*55+Scene::east(c.heading)*c.gateX,2.13f);
  assert(c.cam<7.65f-.46f&&9+.46f<13.2f-1.33f-1.85f);
}
static void inspect(const Scene& c){
  ++inspected;
  position(c);
  occupancy=std::max(occupancy,c.visible);
  assert(c.visible<64);
  for(int i=0;i<c.visible;i++){
    const auto& landmark=c.sights[i];
    if(landmark.kind==Scene::Tram)clear(landmark.x,landmark.y,2.4f);
    else if(landmark.kind==Scene::Lamp)clear(landmark.x,landmark.y,.3f);
    if(i)assert(landmark.depth<=c.sights[i-1].depth);
  }
  for(const auto& ray:c.rays){
    float z=1000,h=0;
    for(auto& w:ray.wall){
      if(!w.zoom)continue;
      assert(std::isfinite(w.zoom)&&w.zoom>0&&w.zoom<=z);
      assert(w.top>0&&w.top>=h&&w.height>=10);
      assert(w.u+127u*64u<sizeof(Encore::NightArt::glass)/sizeof(uint16_t));
      z=w.zoom;h=w.top;
    }
  }
}
template<int S,typename Pixel> void split(const Scene& c){
  static const int n=240*S,pad=31;
  constexpr Pixel before=Pixel(0x32ed);
  std::vector<Pixel> whole(n*n+pad*2,before),strips(n*n+pad*2,Pixel(0x451a));
  auto p=whole.data()+pad,q=strips.data()+pad;
  c.paint<S>(p,0,n);
  // Reverse order, odd split points, mixed strip sizes and different
  // initial contents catch writes depending on unpainted or stale rows.
  int rows[]={0,1,19*S,81*S+1,120*S-3,169*S,209*S+2,n};
  for(int j=6;j>=0;j--){
    c.paint<S>(q,rows[j],rows[j+1]);
    if(rows[j])assert(q[(rows[j]-1)*n+73]==Pixel(0x451a));
  }
  for(int i=0;i<pad;i++){
    assert(whole[i]==before&&whole[n*n+pad+i]==before);
    assert(strips[i]==Pixel(0x451a)&&strips[n*n+pad+i]==Pixel(0x451a));
  }
  if(std::memcmp(p,q,n*n*sizeof(Pixel))){
    int changed=0;
    for(int j=0;j<n*n;j++)if(p[j]!=q[j]){
      if(changed++<4)std::fprintf(stderr,"%d px (%d,%d), whole %08x strips %08x\n",n,j%n,j/n,p[j],q[j]);
    }
    std::fprintf(stderr,"%d mismatched pixels\n",changed);std::abort();
  }
}
static void seam(){
  Scene before{},after{};
  int worst=0;
  for(int heading=0;heading<4;heading++)for(int turn=-1;turn<=1;turn++)for(int lean=-1;lean<=1;lean++){
    before.heading=heading;before.nextTurn=turn;before.steer=.95f*lean;
    before.blockX=-71;before.blockY=91;before.distance=95.9999f;
    before.camera();before.city();before.populate();
    after=before;
    after.distance=.0001f;after.lastTurn=turn;after.nextTurn=0;
    after.blockX+=Scene::east(heading);after.blockY+=Scene::south(heading);
    after.heading=(heading+turn+4)%4;after.camera();after.city();after.populate();
    near(before.cx,after.cx+96*Scene::east(heading));near(before.cy,after.cy+96*Scene::south(heading));
    near(before.dx,after.dx);near(before.dy,after.dy);near(before.turn,after.turn);
    inspect(before);inspect(after);
    int changed=0;
    for(int i=0;i<240*Scene::oversample;i++){
      auto a=before.rays[i].wall[0],b=after.rays[i].wall[0];
      if((a.u>>6)!=(b.u>>6)||std::fabs(a.zoom-b.zoom)>.003f)changed++;
    }
    worst=std::max(worst,changed);
  }
  std::printf("36 centre crossings, maximum changed building columns %d/%d\n",worst,240*Scene::oversample);
  assert(worst<=5);
}
static void gestures(){
  Scene c{};
  c.step(touch(12));assert(c.nextTurn==-1&&c.tap>.99f);
  c.step(touch(120));assert(!c.nextTurn);
  for(int n=0;n<45;n++)c.step(touch(214,true,27));
  assert(c.nextTurn==1&&c.lift>.96f&&c.charge==1);
  c.step(touch(214,false,27));assert(c.boost>.95f&&c.speed>62&&c.nextTurn==1);
  c.distance=82;c.locked=true;
  c.step(touch(20));assert(c.nextTurn==1&&c.queued==-1);
  c.step(touch(20,false));
  while(!c.junctions)c.step(touch(20,false));
  assert(c.heading==1&&c.lastTurn==1&&c.nextTurn==-1);
  Input i=touch(0,false);i.tiltX=.9f;c.step(i);assert(c.nextTurn==1);
  i.tiltX=-.9f;c.step(i);assert(c.nextTurn==-1);
  c=Scene{};
  c.distance=54.9f;c.steer=Scene::gate(0,0,0)*.2f;
  c.step(touch(120+c.steer*91));
  assert(c.chain==1&&c.flourish>.97f&&c.boost>=.5f);
  std::puts("PASS choice, cancel, hold, bank, launch, queued turn, tilt and gate");
}
static void lap(int sign){
  Scene c{};
  c.step(touch(120));
  Scene origin=c;
  while(c.junctions<4){
    c.step(touch(sign<0?13.f:220.f));
    assert(c.nextTurn==sign&&c.heading==int((sign*int(c.junctions)+4)%4));
    position(c);
  }
  assert(c.blockX==0&&c.blockY==0&&c.heading==0);
  // Restore the identical camera pose, preserving the address reached by
  // real controls. Every visible facade, depth and texture coordinate must recur.
  c.lift=origin.lift;c.steer=origin.steer;c.charge=origin.charge;c.boost=origin.boost;
  c.distance=origin.distance;c.camera();c.city();
  assert(!std::memcmp(c.rays,origin.rays,sizeof(c.rays)));
  std::printf("PASS held %+d lap returns to identical city geometry\n",sign);
}
static void sojourn(int junctions){
  Scene c{};
  int x=0,y=0,h=0;
  uint32_t rng=13996,choices[4][3]={};
  for(int i=0;i<junctions;i++){
    rng=c.mix32(rng+347u);
    int direction=int(rng%3)-1;
    choices[h][direction+1]++;
    int n=0;
    do{
      Input touchpoint=touch(120+direction*89,true,float((rng>>13)%240),i%5==0?.1f:1/30.f);
      touchpoint.beat=(rng&127)*.0078f;
      if(n==38||n==40)touchpoint.down=false;
      c.drive(touchpoint);c.camera();position(c);
      if((n++%28)==0){c.city();c.populate();inspect(c);}
      assert(n<270);
    }while(int(c.junctions)==i);
    x+=Scene::east(h);y+=Scene::south(h);h=(h+direction+4)%4;
    assert(c.heading==h&&c.blockX==x&&c.blockY==y);
  }
  for(auto& a:choices)for(auto k:a)assert(k>1);
  c.blockX=std::numeric_limits<int32_t>::max();c.heading=1;c.distance=95.98f;
  c.step(touch(120));assert(c.blockX==std::numeric_limits<int32_t>::min());
  c.heading=3;c.distance=95.98f;
  c.step(touch(120));assert(c.blockX==std::numeric_limits<int32_t>::max());
  std::printf("PASS %d intersections across all 12 heading choices and signed address wrap\n",junctions);
}
// A lesson uses only finger-sized input samples. Rendering, the
// clock, and the collision rules see no flag that a lesson is in progress.
static void wings(){
  int flights=0,transfers=0;
  for(int hz:{10,12,15,20,24,30,48,60,90,120,144,240,0}){
    for(int at:{0,30,60,90,120,150}){
      Scene c{};
      for(int j=0;j<at;j++)c.step(touch(40,j%13<7,129,.051f));
      c.step(touch(40,false,129,0));
      unsigned steps=0;
      float elapsed=0;
      int gates=0,miss=0;
      bool seen[3]={};
      while(elapsed<15){
        const float dt=hz?1.f/hz:.008333333f+.09f*(Scene::mix32(++steps)%33)/32;
        const auto p=Encore::NightArt::guide(c);
        const int x=p&255,y=p>>8;
        assert(!p||(x-120)*(x-120)+(y-120)*(y-120)<118*118);
        const float old=c.distance,prev=c.vanes;
        c.step(touch(x,p!=0,y,dt));
        assert(c.vanes>=0&&c.vanes<=1&&std::fabs(c.vanes-prev)<=2.801f*dt);
        if(old<55&&c.distance>=55){
          if(c.chain)gates++;
          else{assert(gates==0);miss++;}
        }
        if(old>c.distance)seen[1+c.lastTurn]=true;
        elapsed+=dt;
      }
      assert(c.vanes==1&&miss<=1&&gates>=3);
      if(at)transfers++;
      else{
        assert(!miss&&gates==5&&seen[0]&&seen[1]&&seen[2]);
        flights++;
      }
    }
  }
  for(int sign:{-1,1}){
    Scene c{};
    for(int hits=1;hits<=4;hits++){
      c.distance=54.97f;
      c.steer=Scene::gate(c.blockX,c.blockY,c.heading)*.2f;
      // The last pass deliberately misses on the far side.
      if(hits==4)c.steer=-c.steer;
      c.step(touch(120+91*c.steer,true,123,.01f));
      assert(c.chain==(hits==4?0:hits));
      for(int j=0;j<27;j++){
        c.step(touch(120+91*sign,true,76,1.f/60));
        if(j==7&&hits>1)split<1,uint16_t>(c);
      }
      near(c.vanes,hits==2?.62f:hits==3?1.f:0.f,.00001f);
      if(hits==2||hits==3){
        c.nextTurn=sign;c.distance=95;c.locked=true;
        c.step(touch(120+91*sign,true,76,.002f));
        assert(sign*c.turn>.98f);
        split<1,uint16_t>(c);split<2,uint32_t>(c);split<3,uint32_t>(c);
      }
    }
  }
  std::printf("PASS %d five-gate flights, %d mid-flight handovers, half and full wings, missed gates and both banks\n",flights,transfers);
}
// The corner of a square pointer target and the curved edge of the pendant
// are distinct gestures. Hold both through hard banks with the feathers up.
static void wingTips(){
  using Target=Encore::NightArt::Surface<1,uint16_t>;
  std::vector<uint16_t> pixels(240*240);
  int samples=0;
  for(bool square:{false,true}){
    Scene c{};
    for(int i=0;i<2100;i++){
      const bool reach=c.distance>24&&c.distance<56;
      float edge=square?111:91;
      float x=reach?120+18.2f*Scene::gate(c.blockX,c.blockY,c.heading)
                   :120+(c.junctions%2?edge:-edge);
      float y=square?232:120+std::sqrt(118.f*118-(x-120)*(x-120));
      c.step(touch(x,true,y,1/30.f));
      if(c.vanes<=.05f||i%5)continue;
      samples++;
      // The glow saturates on white. Any remaining dark pixel belongs
      // to a textured feather and must fit inside the circular glass.
      std::fill(pixels.begin(),pixels.end(),0xffffu);
      float lean=c.roll*.31f+c.turn*.34f,k=1.f/std::sqrt(1+lean*lean);
      c.deploy(Target{pixels.data(),0,240,&c},k,k*lean);
      int ink=0;
      for(int row=0;row<240;row++){
        const int rim=Target::rim(row);
        for(int col=0;col<240;col++)if(pixels[row*240+col]!=0xffffu){
          assert(col>=rim&&col<240-rim);
          ink++;
        }
      }
      assert(ink);
    }
  }
  assert(samples>580);
  std::printf("PASS %d low-bank feather silhouettes inside the round LCD\n",samples);
}
static void output(){
  Scene c{};
  for(int k=0;k<42;k++){
    int j=int(c.mix32(uint32_t(k))%3)-1;
    for(int f=0;f<24;f++)c.step(touch(120+j*91,f<18,30+(k*71)%200));
    inspect(c);
    split<1,uint16_t>(c);
    if(k%3==0)split<2,uint32_t>(c);
    if(k%2==0)split<3,uint32_t>(c);
  }
  std::puts("PASS 77 strip-order, frame guard and full coverage comparisons");
}
// A change of mind must replace the planned turn even after the current
// corner has locked. Keep a choice on release. Centre still cancels it.
static void rates(){
  int samples=0,turns=0;
  for(int hz:{10,12,15,24,30,60,90,120}){
    const float dt=1.f/hz;
    Scene c{};
    auto step=[&](int side,bool down){
      Input i={uint32_t(samples++*1000/hz),dt,120.f+side*94,84,down,0,0,0};
      c.step(i);position(c);
    };
    for(int sign:{-1,1})for(int choice:{-1,0,1}){
      c=Scene{};
      c.distance=80.99f;
      step(sign,true);
      assert(c.nextTurn==sign&&c.locked&&c.tap==1);
      step(-sign,true);
      assert(c.queued==-sign);
      step(choice,true);
      step(choice,false);
      for(int j=0;!c.junctions&&j<hz*2;j++)step(choice,false);
      assert(c.junctions==1&&c.heading==(sign+4)%4&&c.nextTurn==choice);
      ++turns;
    }
    c=Scene{};
    for(int i=0;i<hz+hz/5;i++)step(1,true);
    assert(c.charge==1&&c.steer>.96f&&c.lift>.6f);
    step(1,false);
    assert(c.boost>.94f&&c.speed>62&&c.nextTurn==1);
  }
  std::printf("PASS %d revised turns and hold launches at 10-120 Hz (%d extra control samples)\n",turns,samples);
}

static void takeover(){
  int contacts=0,arcs=0;
  for(int sign:{-1,1}){
    Scene autoPilot{};
    autoPilot.idle=60;
    while(autoPilot.nextTurn!=sign){
      assert(++autoPilot.blockX<100);
      autoPilot.drive({0,0,120,120,false,0,0,0});
    }
    // Every possible integer contact takes control. Transition bands may
    // retain a choice within a drag, never an earlier autopilot choice.
    for(int x=0;x<240;x++){
      Scene c=autoPilot;
      c.drive({20,.02f,float(x),120,true,0,0,0});
      assert(c.nextTurn==(x<=60?-1:x>=180?1:0)&&!c.idle);
      ++contacts;
    }
    for(int hz:{10,12,15,24,30,60,90,120,144,240}){
      const float dt=1.f/hz;
      int frame=0;
      auto move=[&](Scene& c,int x,bool down,float tilt){
        c.drive({uint32_t(++frame*1000/hz),dt,float(x),120,down,tilt,0,0});
        c.camera();position(c);
      };
      // At rest the glass can already be leaning toward the other street.
      // A tap, even at the centre, must take priority. Levelling re-arms it.
      for(int wanted:{-sign,0}){
        Scene c{};
        move(c,120+94*wanted,true,.8f*sign);
        for(int i=0;i<hz;i++)move(c,120,false,(i&1?.57f:.75f)*sign);
        assert(c.nextTurn==wanted);
        move(c,120,false,.28f*sign);
        move(c,120,false,.8f*sign);
        assert(c.nextTurn==sign);
      }
      Scene reverse{};
      move(reverse,120,true,.75f*sign);
      move(reverse,120,false,-.75f*sign);
      assert(reverse.nextTurn==-sign);
      // An explicit second gesture and an uninterrupted hold are both
      // valid. Test releasing on either side of the actual block crossing.
      for(int n:{31,43,59})for(bool lift:{false,true}){
        Scene c{};
        c.distance=86;c.nextTurn=sign;c.locked=true;
        move(c,120-94*sign,true,.75f*sign);
        move(c,120-n*sign,true,.75f*sign);
        assert(c.choosing&&c.queued==-sign);
        for(int i=0;!c.junctions&&i<2*hz;i++)move(c,120-n*sign,!lift,.75f*sign);
        assert(c.junctions==1&&c.lastTurn==sign&&c.nextTurn==-sign);
        for(int i=0;c.junctions==1&&i<6*hz;i++)move(c,120,false,.75f*sign);
        assert(c.junctions==2&&c.lastTurn==-sign&&c.heading==0);
        move(c,120,false,.75f*sign);
        assert(c.nextTurn==sign);
        ++arcs;
      }
      Scene held{};
      held.distance=80.95f;
      move(held,120+94*sign,true,0);
      for(int i=0;!held.junctions&&i<2*hz;i++)move(held,120+43*sign,true,0);
      assert(held.junctions==1&&held.lastTurn==sign&&held.nextTurn==sign);
    }
  }
  std::printf("PASS %d autopilot takeovers, %d queued turns with finger drift and resting tilt at 10-240 Hz\n",contacts,arcs);
}
static void districts(){
  for(int32_t base:{int32_t(0),std::numeric_limits<int32_t>::min()}){
    std::set<uint32_t> seeds;
    for(int x=-128;x<=128;x++)for(int y=-128;y<=128;y++){
      const uint32_t key=Scene::seed(Scene::walk(base,x),Scene::walk(base,y));
      assert(seeds.insert(key).second);
    }
  }
  std::puts("PASS 66,049 distinct city seeds per neighbourhood at origin and signed address boundary");
}

static const Scene::Arch* stationAt(const Scene& c,int x,int y){
  for(int k=0;k<c.archCount;k++){
    const auto& arch=c.arches[k];
    if(arch.x==x&&arch.y==y)return &arch;
  }
  return nullptr;
}

static void stations(){
  // Approach both sites on one street from opposite ends. Include signed
  // rollover on both axes. Each view is 16 m from the same piece of metal.
  unsigned styles[3]={},crossings=0;
  for(int32_t base:{int32_t(0),std::numeric_limits<int32_t>::max()})
  for(int x=-8;x<=8;x++)for(int y=-8;y<=8;y++)for(int axis=0;axis<2;axis++){
    for(int along:{24,72}){
      Scene a{},b{};
      a.blockX=Scene::walk(base,x);a.blockY=Scene::walk(base,y);
      b.blockX=Scene::walk(a.blockX,axis);b.blockY=Scene::walk(a.blockY,1-axis);
      a.heading=axis?1:2;b.heading=axis?3:0;
      a.distance=along-16;b.distance=96-along-16;
      a.camera();a.populate();b.camera();b.populate();
      const auto* f=stationAt(a,along*axis,along*(1-axis));
      const auto* r=stationAt(b,(along-96)*axis,(along-96)*(1-axis));
      assert(bool(f)==bool(r));
      if(!f)continue;
      assert(f->axis==axis&&r->axis==axis&&f->style==r->style&&f->style<3);
      assert(f->phase==r->phase&&f->alpha==r->alpha);
      assert(!std::memcmp(f->palette[0],r->palette[0],sizeof(f->palette[0])));
      near(f->depth,r->depth);near(f->left,r->left);near(f->right,r->right);
      styles[f->style]++;crossings++;
    }
  }
  for(unsigned n:styles)assert(n>0);

  // The opening sky is clear. Centring on the first gate ignites the clock
  // overhead. A missed gate leaves the same clock on its ordinary circuit.
  Scene hit{},miss{};
  hit.step(Input{0,0,120,120,false,0,0,0});
  assert(!stationAt(hit,0,-72));
  hit.distance=miss.distance=54.9f;
  hit.steer=Scene::gate(0,0,0)*.2f;
  hit.step(Input{16,1/60.f,120+91*hit.steer,120,true,0,0,0});
  miss.step(Input{16,1/60.f,120,120,true,0,0,0});
  const auto* lit=stationAt(hit,0,-72);
  const auto* dark=stationAt(miss,0,-72);
  assert(hit.chain==1&&miss.chain==0&&lit&&dark);
  assert(lit->style==Scene::Meridian&&lit->style==dark->style&&lit->arc<dark->arc);
  std::printf("PASS %u bidirectional stations across signed addresses and gate response\n",crossings);
}

static void bankedClipping(){
  // The ironworks north of (1,0) stays visible behind the turn. One end of
  // the span crosses the 1 m near plane before its opposite end leaves view.
  using Surface=Encore::NightArt::Surface<1,uint16_t>;
  for(int sign:{-1,1}){
    int previous=0;
    for(float distance:{3.78f,3.84f}){
      Scene c{};
      c.blockX=1;c.heading=(4+sign)%4;c.lastTurn=sign;c.distance=distance;
      c.steer=c.roll=-sign;c.boost=c.lift=1;
      c.step(Input{0,0,120,120,false,0,0,0});
      float closest=std::min(c.view(-12,-24).z,c.view(12,-24).z);
      assert(previous?closest<1:closest>1);
      const auto* a=stationAt(c,0,-24);
      assert(a&&a->style==Scene::Ironworks);
      // A point 9 m off-centre must sample the same painted column on
      // each side of the crossing. Clamping depth alone stretches the sign.
      auto port=c.plane(sign*9,-24,16);
      float offset=port.x-a->left;
      float q=a->q+offset*a->dq;
      near(q,port.q);
      near((a->u+offset*a->du)/q,64.f+48*sign);
      std::vector<uint16_t> frame(240*240);
      c.stationLights(Surface{frame.data(),0,240,&c},*a);
      int area=0;
      for(int i=0;i<240*120;i++)if(frame[i])++area;
      assert(area>0&&(!previous||std::abs(area-previous)<previous/5));
      previous=area;
      split<1,uint16_t>(c);
    }
  }
  std::puts("PASS both hard banks retain the textured side street across near-plane clipping");
}

// Exercise every six-turn path, then leave the pilot alone for a virtual day.
// The independent reference uses unsigned coordinates and a compass table.
static void soak(){
  unsigned ticks=0,shots=0,visits[4][3]={},edges[4]={},wraps=0;
  uint16_t lcd[240*240];
  auto advance=[&](Scene& c,const Input& input){
    if(++ticks%613){
      c.drive(input);c.camera();position(c);
    }else{
      c.step(input);inspect(c);
      for(int y=0;y<240;y+=24)c.paint<1>(lcd,y,y+24);
      ++shots;
    }
    assert(c.t>=0&&c.t<628.31853072f&&c.railTime>=0&&c.railTime<80&&c.wind>=0&&c.wind<100);
    assert(std::isfinite(c.yaw)&&std::isfinite(c.px)&&std::isfinite(c.py));
  };
  const int dx[]={0,1,0,-1},dy[]={-1,0,1,0};
  const int cadence[]={8,7,33,66,100,9,50,42,132,17,4,16};
  const uint32_t lo=0x80000000u,hi=lo-1;
  for(int mode=0;mode<3;mode++)for(int start=0;start<4;start++)for(int path=0;path<729;path++){
    uint32_t x=start==1?hi:start==3?lo:(path%2?hi:lo);
    uint32_t y=start==2?hi:start==0?lo:(path%2?lo:hi);
    int h=start,code=path;
    Scene c{};
    c.blockX=int32_t(x);c.blockY=int32_t(y);c.heading=h;
    c.distance=77;c.junctions=UINT32_MAX-2;c.boost=1;
    c.t=628.30f;c.railTime=79.97f;c.wind=99.95f;
    uint32_t ms=UINT32_MAX-80;
    for(int turn=0;turn<6;turn++){
      int wanted=code%3-1;code/=3;
      const uint32_t old=c.junctions;
      for(int j=0;old==c.junctions;j++){
        assert(j<500);
        unsigned age=mode==0?100:mode==1?cadence[(turn*3+j)%12]:16;
        ms+=age;
        bool down=j==0||(mode==1&&j<24)||(mode==2&&j<64);
        advance(c,{ms,age*.001f,float(120+98*wanted),turn&1?64.f:172.f,down,0,0,0});
      }
      if(h==0?y==lo:h==1?x==hi:h==2?y==hi:x==lo)++edges[h];
      if(c.junctions==0)++wraps;
      ++visits[h][wanted+1];
      x+=uint32_t(dx[h]);y+=uint32_t(dy[h]);h=(h+wanted+4)%4;
      assert(c.lastTurn==wanted&&c.heading==h&&uint32_t(c.blockX)==x&&uint32_t(c.blockY)==y);
    }
  }
  for(int h=0;h<4;h++){
    assert(edges[h]>0);
    for(unsigned n:visits[h])assert(n==4374);
  }
  assert(wraps==8748);
  std::printf("PASS 52,488 manual transitions, %u junction-counter wraps, %u signed-coordinate crossings\n",
              wraps,edges[0]+edges[1]+edges[2]+edges[3]);
  Scene c{};
  c.blockX=c.blockY=std::numeric_limits<int32_t>::min();c.junctions=UINT32_MAX-250;
  std::set<std::pair<int32_t,int32_t>> addresses;
  unsigned choices[3]={};
  uint32_t ms=UINT32_MAX-27;
  for(int j=0;j<24*3600*10;j++){
    const uint32_t old=c.junctions;
    ms+=100;advance(c,{ms,.1f,120,120,false,0,0,0});
    if(old!=c.junctions){
      ++choices[c.lastTurn+1];addresses.emplace(c.blockX,c.blockY);
    }
  }
  assert(addresses.size()>1000&&choices[0]&&choices[1]&&choices[2]);
  std::printf("PASS 24 h simulated autopilot, left %u straight %u right %u across %zu addresses\n",
              choices[0],choices[1],choices[2],addresses.size());
  std::printf("PASS soak totals %u steps and %u sampled LCD renders\n",ticks,shots);
}

static void circuits(){
  // Three turns followed by an exit, or a reversal, cannot close a block.
  for(int side:{-1,1})for(int last:{0,-1}){
    Scene c{};
    for(int j=0;j<4;j++){
      int choice=side*(j==3?last:1);
      while(c.junctions==unsigned(j))c.step(touch(120+84*choice));
      assert(!c.dragon.face);
    }
    assert(c.dragon.turns==side*last);
  }
  for(int side:{-1,1})for(int from=0;from<4;from++){
    Scene c{};
    const int x=std::numeric_limits<int32_t>::max(),y=std::numeric_limits<int32_t>::min();
    c.blockX=x;c.blockY=y;c.heading=from;c.junctions=0xfffffffeu;
    int visits=0;
    for(int i=0;i<590;i++){
      // Countersteer through the final bend after the fourth choice is locked.
      bool oppose=c.dragon.turns*side==3&&c.locked;
      int next=oppose?-side:side;
      int prev=c.dragon.face;
      c.step(touch(120+next*76,true,52,.10f));
      if(!prev&&c.dragon.face){
        assert(c.heading==from&&c.blockX==x&&c.blockY==y);
        assert(c.dragon.face==side&&c.dragon.age==0);
        assert(std::hypot(c.dragon.sx-120,c.dragon.sy-120)>128);
        visits++;
      }
      // Hold through the flight. Charging alone cannot throw a pearl.
      assert(!c.dragon.spent&&!c.dragon.spark);
    }
    assert(visits==2);
  }
  int passes=0;
  for(int side:{-1,1})for(int hz:{10,12,15,20,24,30,48,60,90,120,144,240,0}){
    Scene c{};
    int shots=0,catches=0;
    float elapsed=0;
    unsigned i=0;
    while(elapsed<18){
      const float dt=hz?1.f/hz:.009f+.09f*(Scene::mix32(++i)%61)/60;
      const unsigned p=Encore::NightArt::circuit(c,side);
      int x=p&255,y=p>>8;
      assert(!p||(x-120)*(x-120)+(y-120)*(y-120)<118*118);
      const float prior=c.dragon.spark;
      const bool wasHere=c.dragon.face!=0;
      c.step(touch(x,p!=0,y,dt));
      elapsed+=dt;
      if(!wasHere&&c.dragon.face){
        assert(c.junctions==4&&c.dragon.face==side);
        assert(!c.blockX&&!c.blockY&&!c.heading);
      }
      if(!prior&&c.dragon.spark){
        assert(!p&&c.dragon.spent&&c.dragon.spark==1);
        assert(std::hypot(c.dragon.sx-120,c.dragon.sy-120)<119);
        ++shots;
      }
      if(prior&&!c.dragon.spark){
        assert(c.boost==1&&c.tap==1&&c.flourish==1);
        ++catches;
      }
      if(hz==20&&c.dragon.face){
        const int t=int(c.dragon.age*20+.5f);
        if(t==22||t==34||t==43||t==71||t==96){
          split<1,uint16_t>(c);
          if(!Scene::planStrips){
            split<2,uint32_t>(c);
            split<3,uint32_t>(c);
          }
        }
      }
    }
    assert(shots==1&&catches==1);++passes;
  }
  std::printf("PASS %d dragon flights with one pearl each, open routes, address wrap, repeat visits and split frames\n",passes);
}

static void cache(){
  if(!Scene::planStrips)return;
  using Display=Encore::NightArt::Surface<1,uint16_t>;
  for(int i=0;i<240;i++){
    float v=i+.5f-120;
    assert(Display::rim(i)==120-int(std::sqrt(14400-v*v)+.5f));
  }
  std::vector<uint16_t> indexed(57600),direct(57600);
  Scene c{};
  int peak=0;
  for(int i=0;i<480;i++){
    float dt=(i%5==0?.1f:.04f);
    Input a={uint32_t(i*41),dt,i%140<60?28.f:213.f,120.f+86*std::sin(i*.07f),
             i%72<43,.31f,-.28f,i%10==0?.8f:0};
    c.step(a);
    peak=std::max(peak,c.dashCount);
    for(int y=0;y<240;y+=24)c.paint<1>(indexed.data(),y,y+24);
    // This is the same direct renderer used if the street view holds
    // more dashes than fit in the LCD's bounded planning array.
    c.dashCount=Scene::maxDashes+1;
    c.paint<1>(direct.data(),0,240);
    assert(indexed==direct);
  }
  assert(peak>0);
  std::printf("PASS 480 LCD frames in ten strips vs direct street fallback, peak %d dashes\n",peak);
}

int main(int argc,char** argv){
  gestures();rates();takeover();districts();cache();seam();lap(1);lap(-1);sojourn(2048);output();
  stations();bankedClipping();wings();wingTips();circuits();
  if(argc>1&&!std::strcmp(argv[1],"--soak"))soak();
  std::printf("PASS %u control samples, %d cities, minimum obstacle margin %.2f m, peak visible %d, state %zu bytes\n",
              frames,inspected,leastClearance,occupancy,sizeof(Scene));
}
