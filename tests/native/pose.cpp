#include <Ocean.h>
#include <cstdio>
static Ocean p;
static uint16_t pixels[240*240];
int main(){
 Preset preset;
 preset.seed=0x7148;
 p.configure(preset);
 int x,y,d;
 while(scanf("%d%d%d",&x,&y,&d)==3){
  if(d)p.touch(x,y);else p.release();
  p.draw(pixels,1/30.f);
  printf("%.8f %.8f %.8f %.8f %.8f %.8f %.8f\n",p.t,p.swim,p.bodyTilt(),p.sinPitch,p.depth,p.pos.x,p.pos.y);
 }
}
