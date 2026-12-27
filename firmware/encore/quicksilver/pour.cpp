// From firmware/encore, compile with -O3 -ffp-contract=off -I.,
// add -DENCORE_SOFT_SQRT for the small-core distance approximation.
// With no argument the program writes raw 720x720 RGBA at 30 fps.
// --lcd benchmarks the ten 24-row strips used by the pendant.
#include <Quicksilver.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cassert>

static uint32_t out[720*720];
static uint16_t face[240*240];
static Encore::Quicksilver q;
constexpr int frames=13*60;

static void tick(int i){
  float t=i/60.f;
  float x=120,y=120;
  bool down=false;
  if(t>.5f&&t<2.4f){
    float a=(t-.5f)*3.9f;
    x+=sinf(a)*89;y-=cosf(a)*82;down=true;
  }
  if(t>5.5f&&t<7.4f)down=true;
  if(t>8.1f&&t<9.95f){
    float a=(t-8.1f)*-4.02f;
    x+=sinf(a)*77;y-=cosf(a)*77;down=true;
  }
  q.step({unsigned(i*1000/60),1.f/60,x,y,down,0,0,0});
}

int main(int argc,char**argv){
  if(argc==1){
    for(int i=0;i<frames;i++){
      tick(i);
      if(i%2)continue;
      q.paint<3>(out,0,720);
      if(fwrite(out,1,sizeof out,stdout)!=sizeof out)return 1;
    }
    return 0;
  }
  const bool raw=!strcmp(argv[1],"--raw");
  if(!raw&&strcmp(argv[1],"--lcd"))return 2;
  using Clock=std::chrono::steady_clock;
  double us[frames];
  uint32_t checksum=0;
  for(int i=0;i<frames;i++){
    auto start=Clock::now();
    tick(i);
    for(int j=0;j<240;j+=24)q.paint<1>(face,j,j+24);
    us[i]=std::chrono::duration<double,std::micro>(Clock::now()-start).count();
    for(auto c:face)checksum=checksum*33+c;
    if(raw&&fwrite(face,1,sizeof face,stdout)!=sizeof face)return 1;
  }
  std::sort(us,us+frames);
  fprintf(stderr,"%u frames, median %.2f us, p95 %.2f us, checksum %u\n",
          frames,us[frames/2],us[frames*95/100],checksum);
}
