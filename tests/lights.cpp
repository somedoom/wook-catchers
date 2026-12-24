// Host-side rendering of the same samples passed to the browser pre-builds.
#include "../firmware/lights/Lights.h"
#include <stdio.h>

int main() {
  WookLights scene;
  static uint16_t pixels[240*240+2];
  pixels[0]=pixels[240*240+1]=0x51ab;
  int which=-1,id,down,x,y;
  unsigned now,period,age;
  int pulse;
  while(scanf("%d %u %d %d %d %d %u %u",&id,&now,&down,&x,&y,&pulse,&period,&age)==8){
    if(which!=id){scene.reset();which=id;}
    scene.touch(down,x,y);
    if(id==2)scene.listen(pulse*.01f,period,age);
    scene.draw(pixels+1,now);
    if(pixels[0]!=0x51ab || pixels[240*240+1]!=0x51ab)return 1;
    uint32_t signature=2166136261u;
    for(int i=1;i<=240*240;i++)signature=(signature^pixels[i])*16777619u;
    printf("%u\n",unsigned(signature));
  }
  return 0;
}
