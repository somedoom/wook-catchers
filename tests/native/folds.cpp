#include "Ocean.h"
#include <cstdio>
#include <cassert>
int main(){
  Ocean::Frond arms[4];
  for(int frame=0;frame<600;frame++)for(int i=0;i<4;i++){
    float fold,tip,stretch,bend;
    assert(scanf("%f%f%f%f",&fold,&tip,&stretch,&bend)==4);
    auto &a=arms[i];
    a.advance(i,(frame+1)/60.f,Ocean::dt60,fold,tip);
    assert(fabsf(a.stretch-stretch)<.00001f);
    assert(fabsf(a.bend-bend)<.00001f);
  }
  puts("PASS Studio stretch and bend over 2400 arm samples with identical fold inputs");
}
