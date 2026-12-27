#pragma once
#include "Draw.h"
#include "Relief.h"

// Prevent the S3 compiler from inlining the entire halo compositor
// at every flue and axle. It is already optimized once in Surface.
#if defined(__XTENSA__) && defined(__GNUC__) && !defined(__clang__)
#define NIGHT_COMPACT __attribute__((optimize("Os")))
#else
#define NIGHT_COMPACT
#endif

namespace Encore { namespace NightArt {

// Each station belongs to one permanent street address. The front and
// rear of the arch carry the same emblem. Keep its lower edge above both
// tram decks, including at the outside of a turn.
struct Stations : City {
  enum District : uint8_t { Meridian, Ironworks, Firebird, Open };
  struct Arch {
    float x,y,left,right,q,dq,u,du,depth;
    uint16_t palette[3][16];
    uint16_t top,base,water,reflection;
    uint8_t style,axis;
    float phase;
    unsigned alpha;
    int arc;
  };
  enum { capacity=4 };
  Arch arches[capacity]{};
  int archCount=0;
  static uint32_t seal(uint32_t district,int axis){
    return mix32(district+76u+631u*axis);
  }
  static float foundation(uint32_t code,int axis){
    return 24.f+48.f*float(((code>>8)&1)^axis);
  }
  float energy() const {
    return clamp(.72f*charge+.62f*boost+.18f*beat+.85f*flourish+lightning,0,1);
  }
  NIGHT_COMPACT void station(int bx,int by,int axis,uint32_t key){
    const uint32_t code=seal(key,axis);
    const int style=code&3;
    // Keep the sky open on most blocks. About 35% of streets get a station.
    if(style==Open||((code>>18)&7)>=5||archCount==capacity)return;
    const float along=foundation(code,axis);
    const float x=bx+(axis?along:0),y=by+(axis?0:along);
    const Point center=view(x,y);
    // Fade by distance from the span, independently of camera heading.
    // At least 48 m separates the two closest spans on a straight road.
    const float distance2=center.z*center.z+center.x*center.x;
    if(center.z<=-11||distance2>=45*45)return;
    const unsigned alpha=unsigned(smooth(clamp((45*45-distance2)/(45.f*45-28*28),0,1))*32+.5f);
    if(!alpha)return;
    const float ax=axis?0:12,ay=axis?12:0;
    Point a=view(x-ax,y-ay),b=view(x+ax,y+ay);
    // Entering a corner can put one end of a side street behind the
    // camera. Clip only that end, carrying its material coordinate too.
    if(a.z<1&&b.z<1)return;
    float u=0,v=128;
    if(a.z<1){
      float f=(1-a.z)/(b.z-a.z);
      a.x+=(b.x-a.x)*f;a.z=1;u=128*f;
    }else if(b.z<1){
      float f=(1-b.z)/(a.z-b.z);
      b.x+=(a.x-b.x)*f;b.z=1;v=128*(1-f);
    }
    float q=focal/a.z,r=focal/b.z;
    float l=120+a.x*q,h=120+b.x*r;
    if(h<l){float f=l;l=h;h=f;f=q;q=r;r=f;f=u;u=v;v=f;}
    if(h<0||l>=240||h-l<1.f)return;
    const float near=greater(q,r),far=lesser(q,r);
    const float left=greater(0,l),right=lesser(240,h);
    const float hz0=horizon+bank(left),hz1=horizon+bank(right);
    const float base=greater(hz0,hz1)+(cam-10.25f)*far;
    if(base<0)return;
    int k=archCount++;
    while(k&&arches[k-1].depth<center.z){arches[k]=arches[k-1];--k;}
    auto &span=arches[k];
    span.alpha=alpha;
    span.x=x;span.y=y;span.depth=center.z;
    span.left=l;span.right=h;span.q=q;span.dq=(r-q)/(h-l);
    span.u=q*u;span.du=(r*v-span.u)/(h-l);
    // Furnace plumes climb above the roof. Account for their full bounds
    // and for roll at both ends, even when the chimney is offscreen.
    const float roof=style==Ironworks?35.f:27.f;
    span.top=uint16_t(greater(0,lesser(hz0,hz1)+(cam-roof)*near-4));
    span.base=uint16_t(base+4);
    span.water=uint16_t(lesser(hz0,hz1)+(cam+10.25f)*far-1);
    span.reflection=uint16_t(greater(hz0,hz1)+(cam+25.25f)*near+2);
    span.axis=uint8_t(axis);span.style=uint8_t(style);
    span.phase=(code>>16)/65536.f;

    // Holding pours power from the keystone into both sides of the
    // arcade. Catching a gate changes the lamps to an electric blue.
    // Select a palette per column and keep the wave out of the pixel loop.
    const uint16_t *paint=metal[style];
    uint16_t *inks=span.palette[0];
    span.arc=64-int(64*clamp(charge+.92f*boost+.19f*beat+.91f*flourish,0,1)+.5f);
    const int phase=int(railTime*12+span.phase*3)%3;
    for(int j=0;j<16;j++)inks[j]=paint[j];
    for(int j=0;j<3;j++)inks[13+j]=paint[13+(j+phase)%3];
    if(code&16){
      inks[3]=paint[9];inks[4]=tint(paint[4],paint[10],16);
      inks[9]=paint[3];inks[10]=tint(paint[10],paint[12],19);
    }
    if(span.arc<64){
      uint16_t *hot=span.palette[1],*flare=span.palette[2];
      const unsigned win=unsigned(32*clamp(2*flourish,0,1));
      for(int j=0;j<16;j++)hot[j]=inks[j];
      hot[4]=tint(paint[5],0x42fc,win);
      hot[5]=tint(paint[6],0x17dc,win);
      hot[6]=tint(paint[7],0x7fff,win);
      hot[9]=tint(paint[9],paint[11],15);
      hot[10]=paint[11];hot[11]=0xffff;hot[12]=paint[8];
      hot[13+phase]=paint[8];
      for(int j=0;j<16;j++)flare[j]=j<3?hot[j]:tint(hot[j],0xffff,15);
    }
  }
  template<typename P> static P blend(P back,uint16_t ink,unsigned strength){
    const unsigned v=back;
    const uint16_t old=sizeof(P)==2?uint16_t(v):rgb565(v&255,(v>>8)&255,(v>>16)&255);
    return color<P>(tint(old,ink,strength));
  }
  template<int S,typename P> NIGHT_COMPACT void spanArt(Surface<S,P> d,const Arch& a) const{
    const bool above=d.end>a.top*S&&d.first<a.base*S;
    const bool below=d.end>a.water*S&&d.first<a.reflection*S;
    if(!above&&!below)return;
    const int W=240*S;
    const int first=d.left(a.left),last=d.left(a.right+1.f/S);
    const float ws=1.f/S;
    for(int x=first;x<last;x++){
      const float xf=(x+.5f)*ws,vx=xf-a.left;
      if(vx<0||xf>=a.right)continue;
      const float q=a.q+a.dq*vx;
      const float inv=1/q;
      int full=int((a.u+vx*a.du)*inv);
      if(unsigned(full)>=128)continue;
      int tx=full<64?full:127-full;
      const int col=S==1?x*oversample+oversample/2:int((x+.5f)*oversample/S);
      const auto* walls=rays[col].wall;
      const float hz=S==1&&planStrips?skyline[x].hz:horizon+bank(xf);
      int end=d.end;
      if(walls[0].zoom>q+.025f){
        float clip=walls[0].top;
        for(int k=1;k<3&&walls[k].zoom>q+.025f;k++)clip=walls[k].top;
        end=minI(end,int((hz-clip)*S+.5f));
        if(end<=d.first)continue;
      }
      const float delta=(65536.f*80/(15*S))*inv;
      const int dv=int(delta);
      const uint8_t *column=relief[a.style][tx];
      const uint16_t *inkSet=a.palette[tx<a.arc?0:tx<a.arc+3?2:1];
      const uint8_t *extent=spanRows[a.style][tx];
      const float step=q*(15.f*S/80);
      const float head=step*extent[0]-1.f,tail=step*extent[1]+1.f;
      if(above){
        const float y=(hz+(cam-25.25f)*q)*S;
        const int top=int(y+.5f);
        int lo=maxI(d.first,int(y+head)),hi=minI(end,int(y+tail));
        if(S==1){int rim=d.rim(x);lo=maxI(lo,rim);hi=minI(hi,240-rim);}
        lo=maxI(top,lo);
        int v=int((top+.5f-y)*delta)+(lo-top)*dv;
        for(int row=lo;row<hi;row++,v+=dv){
          const unsigned u=unsigned(v)>>16;
          if(u>=80)continue;
          const unsigned pair=column[u>>1];
          const unsigned ink=(pair>>((u&1)*4))&15;
          if(ink){
            P& dst=d.out[row*W+x];
            dst=a.alpha==32?color<P>(inkSet[ink]):blend(dst,inkSet[ink],a.alpha);
          }
        }
      }
      if(below){
        const float y=(hz+(cam+10.25f)*q)*S;
        const int top=int(y+.5f);
        const float bottom=y+q*(15*S);
        int lo=maxI(d.first,int(bottom-tail)),hi=minI(end,int(bottom-head));
        if(S==1){int rim=d.rim(x);lo=maxI(lo,rim);hi=minI(hi,240-rim);}
        lo=maxI(top,lo);
        int v=int((top+.5f-y)*delta)+(lo-top)*dv;
        for(int row=lo;row<hi;row++,v+=dv){
          const unsigned u=unsigned(v)>>16;
          if(u>=80)continue;
          const Ripple ripple=waves[row/S];
          const int sample=(full+ripple.offset)&127;
          const int sx=sample<64?sample:127-sample;
          const unsigned pair=relief[a.style][sx][39-(u>>1)];
          const unsigned ink=(pair>>((1-(u&1))*4))&15;
          if(ink){
            // Reflect the lit face, keeping the lane visible underneath.
            P& dst=d.out[row*W+x];
            dst=blend(dst,dim(inkSet[ink],17+ripple.gloss),a.alpha>>1);
          }
        }
      }
    }
  }
  Spot pin(const Arch& a,float u,float height) const{
    return plane(a.x+(a.axis?0:u),a.y+(a.axis?u:0),height);
  }
};
}}
