#include <Ocean.h>
#include <cstdio>
static Ocean pet;
int main(){
  Preset preset;
  preset.seed=0x7148;
  pet.configure(preset);
  int x,y,down;
  while(scanf("%d%d%d",&x,&y,&down)==3){
    if(down)pet.touch(x,y);else pet.release();
    pet.step();pet.step();
    pet.pigments();
    printf("%.8f %.8f %.8f %u\n",pet.t,pet.burstPower,pet.burstTravel,pet.burstColour);
  }
}
