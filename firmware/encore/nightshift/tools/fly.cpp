// Deterministic analogue stick flight. Emits headerless 30 Hz RGBA footage.
// Compile without hardware SDKs. ISO C++11 and the public scene header suffice.
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <algorithm>
#include <chrono>
#include <vector>
#include "../../NightShift.h"

static Encore::Input input(int i){
  float t=i/60.f;
  Encore::Input a={unsigned(i*1000/60),1/60.f,120,120,false,0,0,0};
  if(t>.4f&&t<1.66f){a.down=true;a.x=61;a.y=151-60*(t-.4f);}
  if(t>1.85f&&t<2.26f){a.down=true;a.x=209;a.y=134;}
  if(t>3.85f&&t<5.19f){a.down=true;a.x=213;a.y=143+37*sinf(t*2);}
  if(t>7.2f&&t<8.41f){a.down=true;a.x=42;a.y=76;}
  if(t>9.8f&&t<11.25f){a.down=true;a.x=49;a.y=114;}
  if(t>12.5f&&t<13.9f){a.down=true;a.x=138;a.y=164;}
  if(t>15.13f&&t<16.38f){a.down=true;a.x=29;a.y=79;}
  if(t>18.53f&&t<19.87f){a.down=true;a.x=192;a.y=146;}
  if(t>20){a.tiltX=.43f*sinf(t*3.2f);a.tiltY=.32f*cosf(t*2.1f);}
  if(t>6.f&&t<19.f)a.beat=std::pow(.5f+.5f*cosf(t*11.f),10.f)*.69f;
  return a;
}

template<int S,typename Pixel> void film(int frames,bool timing){
  static const int n=240*S;
  Encore::NightShift game{};
  static Pixel pixels[n*n];
  static uint32_t rgba[n*n];
  using clock=std::chrono::steady_clock;
  std::vector<double> times;
  uint32_t witness=0;
  if(!timing)std::fprintf(stderr,"frame,time_s,x,y,down,tilt_x,tilt_y,beat,block_x,block_y,heading,choice,metres,charge,boost,gates\n");
  for(int i=0;i<frames*2;i++){
    auto a=input(i);
    auto start=clock::now();
    game.step(a);
    if(i%2)continue;
    game.paint<S>(pixels,0,n);
    auto finish=clock::now();
    if(timing){
      if(i>=60)times.push_back(std::chrono::duration<double,std::micro>(finish-start).count());
      witness+=pixels[n*(i%n)+n/2];
      continue;
    }
    std::fprintf(stderr,"%d,%.4f,%.3f,%.3f,%d,%.3f,%.3f,%.3f,%d,%d,%d,%d,%.3f,%.4f,%.4f,%d\n",
                 i/2,i/60.f,a.x,a.y,a.down,a.tiltX,a.tiltY,a.beat,
                 game.blockX,game.blockY,game.heading,game.nextTurn,game.distance,game.charge,game.boost,game.chain);
    for(int k=0;k<n*n;k++){
      if(sizeof(Pixel)==2){
        uint32_t v=pixels[k];
        uint32_t r=v>>11,g=(v>>5)&63,b=v&31;
        rgba[k]=Encore::rgba(r<<3|r>>2,g<<2|g>>4,b<<3|b>>2);
      }else rgba[k]=pixels[k];
    }
    if(std::fwrite(rgba,sizeof(uint32_t),n*n,stdout)!=size_t(n*n))break;
  }
  if(timing&&!times.empty()){
    std::sort(times.begin(),times.end());
    std::printf("%d,%zu,%.3f,%.3f,%zu,%u\n",n,times.size(),times[times.size()/2],
                times[times.size()*95/100],sizeof(game),witness);
  }
}
int main(int argc,char **argv){
  const int frames=argc>2?std::atoi(argv[2]):660;
  if(argc>1&&std::atoi(argv[1])==1)film<1,uint16_t>(frames,argc>3);
  else film<3,uint32_t>(frames,argc>3);
}
