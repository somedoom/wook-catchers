#include <cassert>
#include <cstdio>
#include <cmath>
#include "Ocean.h"
static Ocean o;
static uint16_t rgb[240*240];
int main(){
  o.configure(0,0x7148);
  for(int k=0;k<6;k++){
    int dir=k<3?1:-1;
    Point start=Ocean::within(o.pos,95);
    for(int j=0;j<45;j++){
      float a=j*dir*.15f;
      o.touch(start.x+24*cosf(a),start.y+24*sinf(a));
      o.draw(rgb,1.f/30);
    }
    assert(o.spin);
    o.release();
    for(int i=0;i<310;i++)o.draw(rgb,1.f/30);
    float total=o.roll+1.55f*o.rate;
    printf("Signed turns after circle %d = %.6f\n",k+1,total/o.tau);
    assert(fabsf(total/o.tau-(k<3?k+1:5-k))<.0005f);
  }
  o.call();assert((o.goal-Point{120,120}).length()<.00001);
  printf("PASS consecutive circles and call\n");
}
