// Exercises real controls and the data consumed by each renderer. No devices.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cassert>
#include <cstring>
#include <limits>
#include <vector>
#include "../../NightShift.h"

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

int main(){
  gestures();rates();cache();seam();lap(1);lap(-1);sojourn(2048);output();
  std::printf("PASS %u control samples, %d cities, minimum obstacle margin %.2f m, peak visible %d, state %zu bytes\n",
              frames,inspected,leastClearance,occupancy,sizeof(Scene));
}
