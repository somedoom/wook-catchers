#pragma once
#include "World.h"

namespace Encore { namespace NightArt {
inline __attribute__((always_inline)) uint16_t dim(uint16_t color,unsigned n){
  const unsigned p=(color|unsigned(color)<<16)&0x07e0f81fu;
  const unsigned q=(p*n>>5)&0x07e0f81fu;
  return uint16_t(q|q>>16);
}
inline uint16_t tint(uint16_t front,uint16_t haze,unsigned n){
  return uint16_t(dim(front,32-n)+dim(haze,n));
}
template<typename P> inline P color(uint16_t v){
  if(sizeof(P)==2)return P(v);
  return P(rgba((v>>8)&248u,(v>>3)&252u,(v<<3)&248u));
}
template<typename P> inline __attribute__((always_inline)) P light(P base,uint32_t lamp,int strength){
  // RGB565 quantisation discards all three contributions below five.
  if(strength<(sizeof(P)==2?5:1))return base;
  unsigned r,g,b;
  if(sizeof(P)==2){
    r=(base>>11)+((lamp>>16)*strength>>11);
    g=((base>>5)&63)+(((lamp>>8)&255)*strength>>10);
    b=(base&31)+((lamp&255)*strength>>11);
    return P((r>31?31:r)<<11|(g>63?63:g)<<5|(b>31?31:b));
  }
  r=base&255;g=base>>8&255;b=base>>16&255;
  r+=(lamp>>16)*strength>>8;g+=((lamp>>8)&255)*strength>>8;b+=(lamp&255)*strength>>8;
  r=r>255?255:r;g=g>255?255:g;b=b>255?255:b;
  return P(rgba(r,g,b));
}
template<int S,typename P> struct Surface {
  enum { W=240*S };
  P *out;
  int first,end;
  const City *world;
  static int rim(int i){
    // 120 - round(sqrt(120² - (i + 0.5 - 120)²)), symmetric in X and Y.
    static const uint8_t edge[120]={
      109,101,96,91,87,84,81,78,76,73,71,69,67,65,63,61,59,58,56,54,53,51,50,49,
      47,46,45,44,42,41,40,39,38,37,36,35,34,33,32,31,30,29,28,28,27,26,25,24,
      24,23,22,21,21,20,19,19,18,18,17,16,16,15,15,14,14,13,13,12,12,11,11,10,
      10,9,9,9,8,8,7,7,7,6,6,6,5,5,5,4,4,4,4,3,3,3,3,3,
      2,2,2,2,2,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,
    };
    return edge[i<120?i:239-i];
  }
  static void trim(int row,int &left,int &right){
    if(S==1){
      const int r=rim(row);
      if(left<r)left=r;
      if(right>240-r)right=240-r;
    }
  }
  bool blocked(int x,float depth,int row=-1) const{
    const int column=S==1?x*City::oversample+City::oversample/2:
                      int((x+.5f)*City::oversample/S);
    const auto *ray=world->rays[column].wall;
    const float near=depth+.025f;
    if(ray[0].zoom<=near)return false;
    if(row<0)return true;
    const float hz=S==1&&City::planStrips?world->skyline[x].hz:
                   world->horizon+world->bank((x+.5f)/S);
    const float h=hz-(row+.5f)/S;
    if(ray[0].top>h)return true;
    for(int j=1;j<3&&ray[j].zoom>near;j++)if(ray[j].top>h)return true;
    return false;
  }
  bool outside(float y,float bottom) const{return end<=y*S||first>bottom*S;}
  int left(float x) const{return x<=0?0:x>=240?W:int(x*S);}
  int top(float y) const{return y*S<first?first:y*S>=end?end:int(y*S);}
  void flare(float x,float y,float w,float h,uint32_t ink,float strength,float q=0) const{
    if(w<.0001f||h<.0001f||strength<(sizeof(P)==2?5:1))return;
    // The lamp is dark below strength 5 in RGB565 or 1 in RGBA.
    // For each power range, cut rounds 0.5*cbrt(threshold/power) down.
    // sqrt(1-v) <= 1-v/2 then bounds the lit disc in each row.
    const float cut=strength<=125?(sizeof(P)==2?.165f:.095f):
                    strength<=512?(sizeof(P)==2?.10f:.06f):0;
    const float hx=w*(1-cut),hy=h*(1-cut);
    // Cover pixel centres, retaining 0.01 pixel for projection roundoff.
    int xl=left(x-hx+.49f/S),xr=left(x+hx+.51f/S),yt=top(y-hy+.49f/S),yb=top(y+hy+.51f/S);
    if(xl>=xr||yt>=yb)return;
    float ax=1/(w*S),ay=1/(h*S);
    for(int v=yt;v<yb;v++){
      float dy=(v+.5f-y*S)*ay;
      float cap=1-dy*dy;
      if(cap*cap*cap*strength<(sizeof(P)==2?5:1))continue;
      int l=xl,r=xr;
      if(w*S>7){
        const float inset=w*((.5f+cap*.5f)-cut);
        l=left(x-inset+.49f/S);r=left(x+inset+.51f/S);
      }
      trim(v,l,r);
      for(int u=l;u<r;u++){
        float dx=(u+.5f-x*S)*ax;
        float m=cap-dx*dx;
        if(m>0&&(q==0||!blocked(u,q,v))){
          P& p=out[v*W+u];
          p=light(p,ink,int(m*m*m*strength));
        }
      }
    }
  }
  void line(float x,float y,float x2,float y2,float width,uint32_t ink,float strength,float q0=0,float q1=0,bool opaque=false,
            float core=0,float power=0) const{
    if(width<=0||strength<=0||(!opaque&&strength<(sizeof(P)==2?5:1)&&power<(sizeof(P)==2?5:1)))return;
    float ax=x2-x,ay=y2-y;
    float r2=ax*ax+ay*ay;
    if(r2<.0001f)return;
    float radius=width+.42f/S;
    int xl=left(NightArt::lesser(x,x2)-radius+.48f/S),xr=left(NightArt::greater(x,x2)+radius+.52f/S);
    int yt=top(NightArt::lesser(y,y2)-radius+.48f/S),yb=top(NightArt::greater(y,y2)+radius+.52f/S);
    if(xl>=xr||yt>=yb)return;
    // For long or nearly horizontal projections, retain the original
    // scan bounds. These amplify roundoff in the row intersection.
    const bool rising=fabsf(ay)>.0001f;
    const float ratio=rising?ax/ay:0;
    const bool tight=rising&&fabsf(ratio)<16&&r2<1024.f*1024;
    const float span=rising?radius*sqrtf(r2)/fabsf(ay)+(tight?.08f:1.f):250;
    float inv=1/r2,scale=1/(radius*radius);
    const float narrow=core+.42f/S;
    const float inner=core>0?1/(narrow*narrow):0;
    for(int v=yt;v<yb;v++){
      float dy=(v+.5f)/S-y;
      float center=x+dy*ratio;
      if(tight)center+=.5f/S;
      int l=left(center-span),r=left(center+span);
      if(l<xl)l=xl;
      if(r>xr)r=xr;
      trim(v,l,r);
      for(int u=l;u<r;u++){
        float dx=(u+.5f)/S-x;
        float p=(ax*dx+ay*dy)*inv;
        p=p<0?0:p>1?1:p;
        float a=dx-ax*p,b=dy-ay*p;
        float dist=a*a+b*b,m=1-dist*scale;
        if(m>0&&(q0==0||!blocked(u,q0+(q1-q0)*p,v))){
          P& c=out[v*W+u];
          if(opaque)c=color<P>(rgb565(ink>>16,ink>>8&255,ink&255));
          else {
            // Keep both integer roundings and saturations, in order.
            c=light(c,ink,int(m*strength));
            if(core>0)c=light(c,ink,int((1-dist*inner)*power));
          }
        }
      }
    }
  }
  void sprite(const uint8_t *art,const uint16_t *palette,int width,int height,
              float x,float y,float w,float h,float q,bool mirror=false) const{
    if(w<.4f||h<.25f)return;
    int xl=left(x-w*.5f),xr=left(x+w*.5f+1),yt=top(y-h*.5f),yb=top(y+h*.5f+1);
    if(xl>=xr||yt>=yb)return;
    float sx=width/(w*S),sy=height/(h*S);
    for(int v=yt;v<yb;v++){
      int j=int(height*.5f+(v+.5f-y*S)*sy);
      if(j<0||j>=height)continue;
      int l=xl,r=xr;trim(v,l,r);
      for(int u=l;u<r;u++){
        int i=int(width*.5f+(u+.5f-x*S)*sx);
        if(i<0||i>=width)continue;
        const int cell=j*width+(mirror?width-1-i:i);
        uint16_t src=palette[(art[cell>>1]>>((cell&1)*4))&15];
        if(src&&!blocked(u,q,v))out[v*W+u]=color<P>(src);
      }
    }
  }
};

}}
