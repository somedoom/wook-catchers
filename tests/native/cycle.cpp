#include <initializer_list>
#include "Ocean.h"
#include <cstdio>
#include <cassert>
static Ocean o;
static unsigned short px[57600];
int main(){
  o.configure(0,0x7148);
  for(float u:{0.f,.33f,.58f,.9f}){
    o.swim=u;o.bellBank=0;
    o.shape(Ocean::dt60);
    float a=0,b=0;
    for(int i=0;i<72;i++){
      auto v=o.ray(i*Ocean::tau/72);
      auto base=o.profile(1,v);
      a+=base.x;b+=base.x+o.arc(1,v).x;
    }
    printf("Phase %.2f mean shoulder %.5f lip %.5f\n",u,a/72,b/72);
    if(u==0 || u>.8f)assert(b>a+7);else assert(b<a-5);
  }
  int count=0;
  for(unsigned seed: {0u,0x7148u,0x41290u,0xdeadbeefu,0xffffffffu,0x45f216abU}){
    o=Ocean();o.configure(0,seed);
    for(int i=0;i<780;i++){
      if(i%185<60){float a=i*.115f;o.touch(120+52*cosf(a),120+52*sinf(a));}
      else if(i%185<100)o.release();
      else if(i%185<145)o.touch(26+(i*4)%182,88+42*sinf(i*.21f));
      else o.release();
      o.draw(px,i%12==0?.067f:i%4==0?.041f:.033f);
      for(int j=0;j<36;j++)assert((o.thread[j][0]-o.edge[j*2]).length()==0);
      for(int j=0;j<48;j++){
        int n=o.segments(j);assert(n>0&&n<32);
        for(int k=0;k<=n;k++){
          auto p=o.thread[j][k];assert(isfinite(p.x)&&isfinite(p.y));
          assert(fabsf(p.x)<750 && fabsf(p.y)<750);
        }
      }
      ++count;
    }
  }
  printf("PASS %d variable-time frames and six seeds\n",count);
}
