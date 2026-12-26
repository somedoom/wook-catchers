#pragma once
#include "Packs.h"
#if INCLUDE_OUROBOROS
#include "Ouroboros.h"
Serpent serpent;
#endif
#if INCLUDE_ORBIT
struct OrbitSystem {
  struct Planet {float pos[2],velocity[2];} body[5];
  int held;
  uint32_t last=0;
  static constexpr Planet initial(float i){
    return {{120+(34+16*i)*cosf(i*2.4f),120+(34+16*i)*sinf(i*2.4f)},
            {-65*sinf(i*2.4f),65*cosf(i*2.4f)}};
  }
  void draw(GFXcanvas16 &g,uint32_t ms,bool touch,int px,int py){
    if(!last || ms<last){
      held=-1;
      // Fixed home orbit. Store the five starting vectors in flash.
      static const Planet home[]={initial(0),initial(1),initial(2),initial(3),initial(4)};
      memcpy(body,home,sizeof body);
    }
    float dt=fminf(.06f,(ms-last)*.001f);last=ms;
    g.fillScreen(0x0824);
    // All panel profiles use the same unrotated 240 x 240 canvas.
    uint16_t *pixels=g.getBuffer();
    for(int j=0;j<160;j++){
      int x=j*79%240,y=j*(j*13+23)%240;
      pixels[y*240+x]=j%4?0x526b:0xbddf;
    }
    // Walk one octant of the 21 concentric midpoint circles. Each pixel
    // gets its final RGB565 shade directly, without painting the layers below.
    uint16_t *center=pixels+120*240+120;
    for(int y=0;y<=21;y++){
      int r=y?y:1;
      for(int x=0;x<=y;x++){
        if(r*r<=x*x+y*(y-1))r++;
        if(r>21)break;
        uint16_t ink=Ocean::rgb(255,220-7*r,160-6*r);
        for(int sign=-1;sign<=1;sign+=2){
          uint16_t *row=center+sign*y*240,*column=center+sign*x*240;
          row[x]=row[-x]=column[y]=column[-y]=ink;
        }
      }
    }
    if(!touch)held=-1;
    else if(held<0){
      float best=1e6f;
      for(int i=0;i<5;i++){
        Planet &p=body[i];
        float dist=hypotf(px-p.pos[0],py-p.pos[1]);
        if(dist<best){held=i;best=dist;}
      }
    }
    static const uint16_t colors[]={0x67fe,0xfbae,0xbd5f,0x4ff4,0xfa77};
    for(int i=0;i<5;i++){
      Planet &p=body[i];
      if(held==i){
        for(int axis=0;axis<2;axis++){
          float target=axis?py:px;
          p.velocity[axis]=Ocean::limit((target-p.pos[axis])*12,-170.f,170.f);
          p.pos[axis]=target;
        }
      }else{
        float u=p.pos[0]-120,v=p.pos[1]-120,r=fmaxf(10,hypotf(u,v));
        float force=4225/r+(r-34-16*i)*5;
        for(int axis=0;axis<2;axis++){
          float &speed=p.velocity[axis];
          speed-=dt*(force*u/r+1.2f*(speed+65*v/r));
          p.pos[axis]+=dt*speed;
          // Rotate the original offsets for the vertical component.
          float next=-u;u=v;v=next;
        }
      }
      int size=6+i;
      g.fillCircle(p.pos[0],p.pos[1],size,colors[i]);
      g.fillCircle(p.pos[0]-3,p.pos[1]-3,2,0xffff);
      if(i==3)g.drawLine(p.pos[0]-15,p.pos[1]+5,p.pos[0]+15,p.pos[1]-5,0xff8e);
    }
  }
};
#endif
