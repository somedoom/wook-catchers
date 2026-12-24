// Match the WebAssembly samples at both raster sizes.
#include "../firmware/lights/Lights.h"
#include <stdio.h>

template<typename Pixel, unsigned N>
static unsigned signature(const Pixel (&pixels)[N]){
  uint32_t hash=2166136261u;
  for(unsigned i=1;i<N-1;i++)hash=(hash^pixels[i])*16777619u;
  return hash;
}

int main() {
  WookLights scene;
  static uint16_t pixels[240*240+2];
  static uint32_t rgba[720*720+2];
  pixels[0]=pixels[240*240+1]=0x51ab;
  rgba[0]=rgba[720*720+1]=0x781551ab;
  int which=-1,id,down,x,y;
  unsigned now,period,age;
  int pulse;
  while(scanf("%d %u %d %d %d %d %u %u",&id,&now,&down,&x,&y,&pulse,&period,&age)==8){
    if(which!=id){scene.reset();which=id;}
    scene.touch(down,x,y);
    if(id==2)scene.listen(pulse/100.f,period,age);
    scene.draw(pixels+1,now);
    scene.drawHD<3>(rgba+1,now);
    if(pixels[0]!=0x51ab || pixels[240*240+1]!=0x51ab)return 1;
    if(rgba[0]!=0x781551ab || rgba[720*720+1]!=0x781551ab)return 1;
    printf("%u %u\n",signature(pixels),signature(rgba));
  }
  return 0;
}
