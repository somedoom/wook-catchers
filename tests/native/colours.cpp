#include "Ocean.h"
#include <cstdio>
#include <cassert>
#include <cmath>
static Ocean o;
static uint16_t pixel(uint32_t v){
  return Ocean::rgb(v>>16,(v>>8)&255,v&255);
}
int main(){
  const int mid[]={130,181,91,130,108};
  Preset p;
  o.configure(p);
  for(int angle=0;angle<360;angle++){
    o.hue=angle;
    o.pigments();
    for(int part=0;part<5;part++){
      unsigned v=0;
      assert(scanf("%x",&v)==1);
      assert(Ocean::rotation(angle)[part]==v);
      assert(o.paint[part][mid[part]]==pixel(v));
    }
  }
  p.parts=true;
  p.hue=337;
  for(int part=0;part<5;part++)p.rgb[part]=0x1f512e + part*0x281127;
  o.configure(p);
  for(int i=1;i<=8;i++){
    o.hue=(o.hue+45)%360;
    o.pigments();
    for(int part=0;part<5;part++){
      auto v=i<8?Ocean::rotation(o.hue)[part]:p.rgb[part];
      assert(o.paint[part][mid[part]]==pixel(v));
    }
  }
  o.burst=o.t;
  o.pigments();
  assert(o.burstPower==0);
  for(int i=0;i<35;i++){
    float elapsed,travel,power;
    unsigned color;
    assert(scanf("%f %x %f %f",&elapsed,&color,&travel,&power)==4);
    o.t=o.burst+elapsed;
    o.pigments();
    assert(o.burstColour==pixel(color));
    assert(fabsf(o.burstTravel-travel)<.00001f);
    assert(fabsf(o.burstPower-power)<.00001f);
    assert(o.burstBand(1.32f*travel)>.99f*power);
    assert(o.burstBand(1.32f*travel+.6f)==0);
    for(int part=0;part<5;part++)assert(o.paint[part][mid[part]]==pixel(p.rgb[part]));
  }
  o.t=o.burst+5;
  o.pigments();
  assert(o.burstPower==0);
  puts("PASS 1800 Studio pigments, custom cycle and 35 localized rainbow burst samples");
}
