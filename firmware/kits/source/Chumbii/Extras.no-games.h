#pragma once
#include "Packs.h"
#if INCLUDE_OUROBOROS
#include "Ouroboros.h"
Serpent serpent;
#endif
#if INCLUDE_ORBIT
struct OrbitSystem {
  float x[5],y[5],vx[5],vy[5];
  int held=-1;
  bool down=false;
  uint32_t last=0;
  void draw(GFXcanvas16 &g,uint32_t ms,bool touch,int px,int py){
    if(!last || ms<last){
      held=-1;down=false;
      for(int i=0;i<5;i++){
        float a=i*2.4f,r=34+16*i;
        x[i]=120+r*cosf(a);y[i]=120+r*sinf(a);
        vx[i]=-65*sinf(a);vy[i]=65*cosf(a);
      }
    }
    float dt=fminf(.06f,(ms-last)*.001f);last=ms;
    g.fillScreen(0x0824);
    for(int j=0;j<160;j++)g.drawPixel((j*79)%240,(j*j*13+j*23)%240,j%4?0x526b:0xbddf);
    for(int r=21;r>0;r--)g.fillCircle(120,120,r,Ocean::rgb(255,220-7*r,160-6*r));
    if(touch && !down){
      float best=1e6;
      for(int i=0;i<5;i++){
        float dist=hypotf(px-x[i],py-y[i]);
        if(dist<best){held=i;best=dist;}
      }
    }
    if(!touch)held=-1;
    down=touch;
    const uint16_t colors[]={0x67fe,0xfbae,0xbd5f,0x4ff4,0xfa77};
    for(int i=0;i<5;i++){
      float u=x[i]-120,v=y[i]-120,r=fmaxf(10,hypotf(u,v));
      if(held==i){
        vx[i]=constrain((px-x[i])*12,-170.f,170.f);
        vy[i]=constrain((py-y[i])*12,-170.f,170.f);
        x[i]=px;y[i]=py;
      }else{
        float force=4225/r+(r-34-16*i)*5;
        vx[i]-=dt*(force*u/r+1.2f*(vx[i]+65*v/r));
        vy[i]-=dt*(force*v/r+1.2f*(vy[i]-65*u/r));
        x[i]+=dt*vx[i];y[i]+=dt*vy[i];
      }
      int size=6+i;
      g.fillCircle(x[i],y[i],size,colors[i]);
      g.fillCircle(x[i]-3,y[i]-3,2,0xffff);
      if(i==3)g.drawLine(x[i]-15,y[i]+5,x[i]+15,y[i]-5,0xff8e);
    }
  }
};
#endif
