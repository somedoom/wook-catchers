#pragma once
#include "Draw.h"
#include "Atlas.h"

#if defined(__XTENSA__) && defined(__GNUC__) && !defined(__clang__)
#define NIGHT_COMPACT __attribute__((optimize("Os")))
#else
#define NIGHT_COMPACT
#endif

namespace Encore { namespace NightArt {
struct Dragon {
  // A square trip back to the same street wakes the clockwork dragon.
  // The sign keeps track of handedness. Going straight breaks the circle.
  int turns=0,face=0;
  float age=0, spark=0,breath=0;
  struct Pin {float x,y,c,s,scale;};
  // Freeze the first point of the pearl's arc at the previous jaw position.
  // The other end follows the cockpit, even when the player countersteers.
  float sx=0,sy=0,dx=0,dy=0;
  bool spent=false;
  float big=1,root=0,centre=0,bank=0,waveY=0,tail=0,tilt=0;
  Pin pin(int k,float wave,float fall) const{
    const int end=k>12?k-12:0;
    const float taper=1-.055f*end;
    const float x=root-face*(10.2f*k-.28f*end*end)*big;
    const float y=centre+(120-x)*bank+wave*waveY*taper;
    const float slope=(.36f*fall+(end?.055f*wave/taper:0))*waveY/(10.2f*big)-face*bank;
    const float c=1/sqrtf(1+slope*slope);
    return {x,y,c,c*slope,.46f*big*taper};
  }
  void follow(City& w,bool crossed,float dt,float held){
    if(face){
      age+=dt;
      if(spark>0){
        spark=greater(0,spark-dt*1.36f);
        // One extra burn on arrival. It never chooses a street for you.
        if(!spark){w.boost=1;w.flourish=1;w.tap=1;}
      }
      if(!spent&&held>.17f&&!w.pressed){
        const float u=sx-120,v=sy-120;
        if(u*u+v*v<119*119){spent=true;spark=1;}
      }
      // At full lift and charge the final plume extends up to 286 px
      // behind the head. Include 13 px of steering parallax at the rim.
      if(age>7.1f)face=0;
    }
    if(crossed){
      const int dir=w.lastTurn;
      turns=turns*dir>0?turns+dir:dir;
      if(turns==4||turns==-4){
        face=dir;
        turns=0;age=spark=0;spent=false;
      }
    }
    if(!face)return;
    // Ease the plates as the charge is spent. An instant change in
    // pitch would move the last pin several widths in a single frame.
    if(!age)breath=w.charge;
    else breath+=(w.charge-breath)*lesser(1,dt*7);
    big=.92f+.13f*w.lift+.15f*breath;
    // Start outside the glass even if the ship turns hard against the
    // chosen street as soon as the corner locks.
    const float entry=greater(0,1-age/1.3f);
    root=120+face*((age-2.04f)*84-32*entry*entry)-13*w.steer;
    centre=54+7*w.lift;
    bank=(.061f*w.roll+.122f*w.turn)*.64f;
    waveY=12+2*breath;
    const float angle=2.2f*age+.33f*breath;
    tail=sinf(angle-26*.36f);tilt=cosf(angle-26*.36f);
    if(!spent){
      const Pin p=pin(0,sinf(angle),cosf(angle));
      sx=p.x+face*((88*p.scale+5)*p.c-14*p.scale*p.s);
      sy=p.y+(88*p.scale+5)*p.s+14*p.scale*p.c;
      dx=face*p.c;dy=p.s;
    }
  }

  // An enamel plate turns about its pin. All bands advance from the same
  // screen origin to keep the tooth edges continuous between workers.
  template<int S,typename P> NIGHT_COMPACT void plate(Surface<S,P> d,const uint16_t* parts,
      int w,int h,float ox,float oy,float x,float y,float size,float c,float s) const{
    float mx=w*.5f-ox,my=h*.5f-oy;
    float cx=x+face*size*(mx*c-my*s),cy=y+size*(mx*s+my*c);
    float rx=size*.5f*(w*c+h*fabsf(s)),ry=size*.5f*(h*c+w*fabsf(s));
    if(d.outside(cy-ry-1,cy+ry+1)||cx+rx<0||cx-rx>=240)return;
    int xl=d.left(cx-rx),xr=d.left(cx+rx+1);
    int yt=d.top(cy-ry),yb=d.top(cy+ry+1);
    const float step=65536.f/(size*S);
    const int du=int(c*step)*face,dv=-int(s*step)*face;
    for(int j=yt;j<yb;j++){
      int left=xl,right=xr;
      d.trim(j,left,right);
      float dx=(left+.5f-x*S)*face,dy=j+.5f-y*S;
      int u=int(ox*65536.f+(c*dx+s*dy)*step);
      int v=int(oy*65536.f+(c*dy-s*dx)*step);
      // Affine UVs intersect the source in a single interval per row.
      // Walk in once, then stop at the far edge even in a hard bank.
      while(left<right && (unsigned(u)>=unsigned(w<<16)||unsigned(v)>=unsigned(h<<16))){
        left++;u+=du;v+=dv;
      }
      P* line=d.out+j*d.W;
      for(int i=left;i<right;i++,u+=du,v+=dv){
        if(unsigned(u)>=unsigned(w<<16)||unsigned(v)>=unsigned(h<<16))break;
        const int a=(u-32768)>>16,b=(v-32768)>>16;
        if(S==1&&sizeof(P)==2&&unsigned(a)<unsigned(w-1)&&unsigned(b)<unsigned(h-1)){
          // A four-texel footprint at LCD scale keeps narrow brass bevels
          // from flashing on and off between pixels. Blend in the sky at
          // transparent samples. Expand the green channel above red first.
          const uint16_t *t=parts+a+b*w;
          if(!(t[0]|t[1]|t[w]|t[w+1]))continue;
          const unsigned sky=line[i];
          auto spread=[sky](uint16_t v) __attribute__((always_inline)){
            unsigned n=v?v:sky;
            return (n|(n<<16))&0x07e0f81fu;
          };
          unsigned sum=spread(t[0])+spread(t[1])+spread(t[w])+spread(t[w+1]);
          unsigned avg=((sum+0x00401002u)>>2)&0x07e0f81fu;
          line[i]=P(avg|(avg>>16));
        }else{
          const uint16_t value=parts[(v>>16)*w+(u>>16)];
          if(value)line[i]=color<P>(value);
        }
      }
    }
  }
  template<typename D> NIGHT_COMPACT void pearl(D d) const{
    const auto& w=*d.world;
    if(spent&&!spark)return;
    const float v=spark?1:w.charge;
    if(v<=0)return;
    float px=sx,py=sy;
    if(spark){
      // Quadratic arc with a short, tapered tail. A release always
      // sends the pearl away from the mouth before it banks for the ship.
      const float bx=sx+dx*lesser(56,14+.43f*(face>0?221-sx:sx-19));
      const float by=sy+36*dy-28;
      const float finish=1-spark;
      for(int j=7;j>=0;j--){
        float a=greater(0,finish-j*.028f),b=1-a;
        float x=b*b*sx+2*a*b*bx+a*a*w.px;
        float y=b*b*sy+2*a*b*by+a*a*(w.py-7);
        if(j<7){
          d.line(px,py,x,y,2.5f-j*.35f,0xff580e,193-j*20);
          d.line(px,py,x,y,.86f-j*.12f,0xffe938,342-j*34);
          d.flare(x,y,11-j,11-j,0xff4718,118-j*15);
        }
        px=x;py=y;
      }
    }
    if(px<-16||px>256)return;
    d.flare(px,py,14*v,14*v,0xff4822,199*v);
    d.flare(px,py,6*v,6*v,0xffae12,432*v);
    d.flare(px,py,3*v,3*v,0xffffce,503*v);
    if(!spark||py<w.horizon)
      d.flare(px,2*(w.horizon+w.bank(px))-py,6*v,18*v,0xff9210,141*v);
  }
  template<int S,typename P> NIGHT_COMPACT void visit(Surface<S,P> d) const{
    if(!face)return;
    const auto& w=*d.world;
    float wave=tail,fall=tilt;
    for(int k=26;k>=0;k--){
      const Pin p=pin(k,wave,fall);
      const float next=wave*.935896824f+fall*.352274233f;
      fall=fall*.935896824f-wave*.352274233f;wave=next;
      const float x=p.x,y=p.y,c=p.c,s=p.s,size=p.scale;
      if(x<-56||x>296)continue;
      if((k&1)==0&&x>=0&&x<240){
        const float near=2*(w.horizon+w.bank(x))-y;
        if(!d.outside(near-17,near+17)){
          auto ripple=w.waves[City::minI(239,City::maxI(0,int(near)))];
          const float tone=size*(174+9*ripple.gloss+65*w.charge);
          d.flare(x+ripple.offset,near,26*size,15,0x16dfff,tone);
          d.flare(x-ripple.offset,near-4,27*size,5,0xff7c16,tone);
        }
      }
      const bool hand=k==4||k==14;
      const int reach=k==0?58:k==26?34:27;
      if(d.outside(y-reach,y+(hand?46:reach)))continue;
      if(k){
        if(k==26){
          plate(d,plume,80,48,66,23,x,y,.39f*big,c,s);
          d.flare(x,y,7,6,0x2bffe7,125+117*w.charge);
        }
        plate(d,collar,40,48,23,28,x,y,size,c,s);
        if(hand){
          // The elbow tucks towards the chest as the engines charge.
          const float lean=.20f*s+.30f*wave-.22f*breath;
          const float v=1/sqrtf(1+lean*lean);
          plate(d,talon,64,68,26,14,x,y+3,size,v,v*lean);
        }
        if((k%3)==1)d.flare(x,y,6*big,5*big,0x22faff,86+w.charge*81);
      }else{
        float eyeX=x+face*size*(47*c+12*s),eyeY=y+size*(47*s-12*c);
        float lipX=x+face*size*(88*c-14*s),lipY=y+size*(88*s+14*c);
        for(int sign=-1;sign<=1;sign+=2){
          float ax=lipX,ay=lipY;
          for(int i=1;i<=13;i++){
            float u=i*(1.f/13);
            float along=size*(85+u*(54-217*u));
            float height=size*(5+sign*(u*(80-56*u)+21*u*sinf(5*u-4*age)));
            float bx=x+face*(c*along-s*height),by=y+c*height+s*along;
            d.line(ax,ay,bx,by,1.1f-.9f*u,sign>0?0xffb230:0x10eaff,190-80*u);
            ax=bx;ay=by;
          }
        }
        plate(d,dragon,144,96,47,55,x,y,size,c,s);
        d.flare(eyeX,eyeY,12,8,0x00eeff,109+w.charge*111);
        d.flare(x,y,15,13,0x00cdff,62+w.charge*122);
      }
    }
    pearl(d);
  }
};
}}
#undef NIGHT_COMPACT
