#include "Ocean.h"
#include <cstdio>
#include <cmath>

static Ocean pet;

int main(){
  Preset preset;
  preset.seed=0x7148;
  pet.configure(preset);
  int x,y,down;
  while(scanf("%d%d%d",&x,&y,&down)==3){
    if(down)pet.touch(x,y);else pet.release();
    pet.step();
    pet.step();
    for(int row=1;row<=12;row++){
      Point mean={};
      for(int arm=0;arm<4;arm++){
        auto sheet=pet.sheet(arm,row,1);
        mean=mean+sheet.centre*.25f;
      }
      printf("%.4f %.4f ",mean.x,mean.y);
    }
    for(int arm=0;arm<4;arm++){
      const Point pixel=pet.thread[36+arm][0];
      float arc=0;
      Point previous=pet.sheet(arm,1,0).centre;
      const Point start=previous;
      for(int row=1;row<=12;row++){
        const Point point=pet.sheet(arm,row,1).centre;
        arc+=(point-previous).length();
        previous=point;
      }
      const float reach=(previous-start).length()/fmaxf(.001f,arc);
      printf("%.4f %.4f %.5f ",pixel.x,pixel.y,reach);
    }
    for(int arm=0;arm<4;arm++)for(int row=0;row<=12;row++){
      const Point p=pet.thread[36+arm][row];
      printf("%.4f %.4f ",p.x,p.y);
    }
    puts("");
  }
}
