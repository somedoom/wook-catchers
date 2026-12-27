#pragma once
#include "Stations.h"
#include "Atlas.h"

namespace Encore { namespace NightArt {
struct Transit : Stations {
  template<int S,typename P>
  void cog(NightArt::Surface<S,P> d,float x,float y,float r,float angle,float q,bool hollow) const{
    using namespace NightArt;
    if(r<1||r>300||x+r<0||x-r>240)return;
    const int first=d.top(y-r),end=d.top(y+r+1);
    if(first>=end)return;
    const float s=sinf(angle)*48/r,c=cosf(angle)*48/r;
    for(int j=first;j<end;j++){
      float ay=(j+.5f)/S-y;
      int from=d.left(x-r),to=d.left(x+r+1);
      d.trim(j,from,to);
      for(int i=from;i<to;i++){
        float ax=(i+.5f)/S-x;
        if(hollow&&ax*ax+ay*ay<r*r*.391f)continue;
        int u=int(48+ax*c-ay*s),v=int(48+ax*s+ay*c);
        if(u<0||v<0||u>=96||v>=96)continue;
        uint16_t brass=gearInk[gear[v*96+u]];
        if(brass&&!d.blocked(i,q))d.out[j*240*S+i]=color<P>(brass);
      }
    }
  }
  // The trams travel through a pair of permanent elevated lanes above
  // the flyable street. Eastbound and northbound lines have separate decks.
  enum Kind:uint8_t { Lamp, Boiler, Tram };
  struct Landmark {
    float x,y,depth;
    uint32_t ink;
    float screenX,q;
    Kind kind;
    int8_t axis,sign;
  };
  Landmark sights[64];
  int visible=0;
  void place(float x,float y,Kind kind,int axis,int sign,uint32_t ink){
    Point p=view(x,y);
    float margin=kind==Boiler?19.f:3.f;
    if(p.z<1||p.z>117||fabsf(p.x)>p.z*1.48f+margin||visible==64)return;
    const float q=focal/p.z,sx=120+p.x*q;
    // Reject distant lamps once, before sorting or visiting every strip.
    if(kind==Lamp&&(sx<-8||sx>248||q<1.27f||q>38))return;
    if(kind==Tram&&q<.9f)return;
    if(kind==Boiler&&(p.z<3||p.z>78||q<1.3f))return;
    int j=visible++;
    while(j>0&&sights[j-1].depth<p.z){
      sights[j]=sights[j-1];j--;
    }
    sights[j]={x,y,p.z,ink,sx,q,kind,int8_t(axis),int8_t(sign)};
  }
  Spot on(const Landmark &a,float h) const{
    return {a.screenX,horizon+(cam-h)*a.q+bank(a.screenX),a.q};
  }
  struct Zeppelin {float x,y;};
  Zeppelin flotilla[3];
  void populate(){
    visible=0;archCount=0;
    // Far parallax layer. Project once per frame even on tiled panels.
    for(int j=0;j<3;j++){
      float angle=j*2.2f+.53f*sinf(t*.17f+j*2)+.37f-yaw;
      float z=cosf(angle);
      if(z<.52f){flotilla[j]={-100,0};continue;}
      float x=120+focal*sinf(angle)/z;
      float y=horizon-(69-17*j)/z+bank(x)+2.5f*sinf(t*.45f+j);
      flotilla[j]={x,y};
    }
    for(int by=-2;by<=1;by++)for(int bx=-2;bx<=1;bx++){
      const int x=bx*street,y=by*street;
      int32_t gx=walk(blockX,bx),gy=walk(blockY,by);
      uint32_t key=seed(gx,gy);
      for(int k=0;k<2;k++){
        float a=k?1:0,b=k?0:1;
        if(fabsf((x-cx)*b-(y-cy)*a)>105)continue;
        Point center=view(x+48*a,y+48*b);
        if(center.z<-47||center.z>156)continue;
        if(((key>>(5+k))&3)==unsigned(k)){
          float z=24+48.f*((key>>(9+k))&1);
          place(x+z*a,y+z*b,Boiler,k,1,key);
        }else station(x,y,k,key);
        // One constant-speed route for each street, with a reproducible
        // schedule. Offset depends on street address, not heading.
        for(int side=-1;side<=1;side+=2){
          // The second component here is a lane, independent of city rows.
          uint32_t rail=address(k?gy:gx,k*3+side,0x2d18c6f9u);
          float travel=side*railTime*(k?8.4f:7.2f)+float(rail&255);
          float offset=wrap(travel,96.f);
          float shift=side*6.45f;
          place(x+offset*a+b*shift,y+offset*b-a*shift,Tram,k,side,rail);
          for(int j=0;j<3;j++){
            float pos=18+j*28;
            place(x+pos*a+side*b*9.9f,y+pos*b-side*a*9.9f,Lamp,k,side,key+j);
          }
        }
      }
    }
  }
  template<typename D> void lamp(D d,const Landmark& a) const{
    Spot bottom=on(a,.1f),top=on(a,4.7f);
    float q=bottom.q,x=bottom.x;
    if(d.outside(top.y-1.5f*q-2,bottom.y+6*q+2))return;
    if(d.blocked(d.left(clamp(x,0,239)),q))return;
    uint32_t ink=a.ink&1?0xff853a:0x18d6ff;
    float power=clamp((q-1.27f)*1.8f,0,1)*(1+.17f*beat);
    d.line(x,bottom.y,x,top.y,.10f*q,0x240f2e,255,q,q,true);
    d.line(x,bottom.y,x,top.y,.028f*q,0xff8025,104*power,q,q);
    d.line(x,top.y+.23f*q,x,top.y+.92f*q,.205f*q,ink,210*power,q,q);
    d.flare(x,top.y+.67f*q,1.1f*q,1.7f*q,ink,133*power,q);
    d.flare(x,top.y+.64f*q,.24f*q,.42f*q,0xffefaa,248*power,q);
    d.flare(x,bottom.y+2*q,.58f*q,3.8f*q,ink,109*power,q);
  }
  template<typename D> void train(D d,const Landmark& a) const{
    float vx=a.axis?a.sign:0,vy=a.axis?0:a.sign;
    float level=a.axis?9.f:7.65f;
    float side=-dy*vx+dx*vy;
    Spot p=on(a,level);
    float q=p.q;
    float w=q*(1.8f+fabsf(side)*3.f);
    if(p.y<-w||p.x<-w||p.x>240+w)return;
    uint32_t light=dx*vx+dy*vy<0?0xff8a23:0xff1748;
    Spot last=plane(a.x-vx*3.8f,a.y-vy*3.8f,level);
    const float trim=q*.7f+2;
    if(!d.outside(lesser(p.y,last.y)-trim,greater(p.y,last.y)+trim)){
      d.line(p.x,p.y,last.x,last.y,.105f*q,light,136,q,last.q);
      d.sprite(tram,tramInk,96,30,p.x,p.y,w,q*.91f,q,side<0);
      d.flare(p.x+side*w*.45f,p.y,q*1.11f,q*.7f,0x70f9ff,131,q);
      d.flare(p.x-side*w*.40f,p.y,q*1.04f,q*.69f,light,123,q);
    }
    d.flare(p.x,p.y+2*level*q,w*.55f,2.8f*q,light,76,q);
  }
  template<typename D> void beam(D d,Spot a,Spot b,float radius,uint32_t ink,bool opaque) const{
    d.line(a.x,a.y,b.x,b.y,radius,ink,197,a.q,b.q,opaque);
  }
  template<typename D> void overpass(D d,const Landmark& a) const{
    const float ax=a.axis?0:1,ay=a.axis?1:0;
    const float h=13.2f;
    Spot center=on(a,h);
    float q=center.q;
    if(center.y< -10)return;
    Spot l=plane(a.x-ax*11,a.y-ay*11,h);
    Spot r=plane(a.x+ax*11,a.y+ay*11,h);
    beam(d,l,r,.56f*q,0x251029,true);
    beam(d,l,r,.32f*q,0xaa4624,true);
    beam(d,l,r,.084f*q,0xff9b42,false);
    Spot down=on(a,h-1.33f);
    for(int sign=-1;sign<=1;sign+=2){
      float x=a.x+sign*9.9f*ax,y=a.y+sign*9.9f*ay;
      Spot top=plane(x,y,h),foot=plane(x,y,0);
      beam(d,top,foot,.19f*q,0x361e28,true);
      beam(d,top,foot,.07f*q,0xf87319,false);
      beam(d,plane(x,y,h-2.25f),plane(a.x+ax*sign*6,a.y+ay*sign*6,h),q*.19f,0x341429,true);
      cog(d,top.x,top.y,1.31f*top.q,t*sign,q,false);
      for(int j=0;j<4;j++){
        float z=wrap(.45f*t+.25f*j+sign*.4f,1);
        float sx=top.x+q*sign*(.3f+z*1.3f);
        d.flare(sx,top.y-q*(1+4*z),q*(.5f+z*2),q*(.8f+z*2),0xbefcff,119*(1-z),top.q);
      }
    }
    for(int j=-3;j<=3;j++){
      float x=a.x+j*2.55f*ax,y=a.y+j*2.55f*ay;
      Spot p=plane(x,y,h);
      d.flare(p.x,p.y,1.08f*p.q,.88f*p.q,j&1?0xffc04c:0x43faff,214,p.q);
    }
    d.flare(down.x,down.y,q*2.7f,q*2.7f,0x009dff,123,q);
    cog(d,down.x,down.y,q*1.85f,t*.63f,q,false);
  }
  template<typename D> NIGHT_COMPACT void stationLights(D d,const Arch& a) const{
    spanArt(d,a);
    if(d.outside(a.top-2,a.base+4)||a.alpha<9)return;
    float veil=lesser(1,(a.alpha-8)*.0625f);
    float energyNow=energy();
    if(a.style==Meridian){
      const Spot center=pin(a,0,18.f);
      float q=center.q;
      for(int j=0;j<2;j++){
        float angle=t*(j?.68f:.06f)+a.phase*6.2831853f+(j?0:2.1f);
        if(j)angle+=steer*.85f+wind*.18849556f;
        float arm=j?3.89f:2.56f;
        Spot tip=pin(a,arm*sinf(angle),18+arm*cosf(angle));
        if(a.alpha>=23)d.line(center.x,center.y,tip.x,tip.y,q*(j?.27f:.36f),0x100d1a,255,q,tip.q,true);
        d.line(center.x,center.y,tip.x,tip.y,q*(j?.12f:.21f),j?0xffffff:0xffb42a,350*veil,q,tip.q);
      }
      d.flare(center.x,center.y,q*.84f,q*.84f,0xffce66,280*veil,q);
      for(int sign=-1;sign<=1;sign+=2){
        const Spot p=pin(a,sign*6.84f,16.91f);
        if(a.alpha>=20)cog(d,p.x,p.y,1.59f*p.q,t*.7f*sign,p.q,false);
        d.flare(p.x,p.y,p.q*1.22f,p.q*1.22f,0x30ffff,(88+144*energyNow)*veil,p.q);
      }
    }else if(a.style==Ironworks){
      for(int sign=-1;sign<=1;sign+=2){
        const Spot port=pin(a,sign*6.66f,15.8f);
        float pressure=wrap(railTime*1.25f+a.phase,1);
        d.flare(port.x,port.y,port.q*3.3f,port.q*5.3f,0xff4b10,(123+104*energyNow)*veil,port.q);
        d.flare(port.x,port.y+port.q*(.5f-pressure)*3.5f,port.q*1.63f,port.q*3,0xffdb48,208*veil,port.q);
        const Spot chimney=pin(a,sign*3.28f,24.1f);
        for(int j=0;j<3;j++){
          float z=wrap(railTime*.65f+a.phase+j*.333f,1);
          float r=chimney.q*(.8f+z*2.83f);
          d.flare(chimney.x+sign*z*z*chimney.q*1.8f,chimney.y-z*chimney.q*5,r,r*1.45f,
                  0xff8154,(1-z)*(153+energyNow*95)*veil,chimney.q);
        }
      }
    }else{
      for(int sign=-1;sign<=1;sign+=2){
        float p=wrap(railTime*.95f+a.phase,1);
        Spot tip=pin(a,sign*(2+8.2f*p),15+8*p);
        d.flare(tip.x,tip.y,tip.q*3.9f,tip.q*2.75f,0xf819c5,(111+105*energyNow)*veil,tip.q);
        d.flare(tip.x,tip.y,tip.q*1.8f,tip.q*1.5f,0x31eaff,210*veil,tip.q);
      }
    }
  }
  template<typename D> void traffic(D d) const{
    if(!d.outside(-20,horizon+8))for(int j=0;j<3;j++){
      float x=flotilla[j].x,y=flotilla[j].y;
      if(x< -28||x>268||d.outside(y-10,y+10))continue;
      float w=31+j*6;
      d.sprite(airship,airshipInk,160,56,x,y,w,w*.35f,.11f,j==1);
      d.flare(x+w*(j==1?-.48f:.48f),y-1,3,2,0xffb474,145,.11f);
    }
    int arch=0;
    for(int j=0;j<visible;j++){
      const Landmark& a=sights[j];
      while(arch<archCount&&arches[arch].depth>a.depth)stationLights(d,arches[arch++]);
      if(a.kind==Lamp)lamp(d,a);
      else if(a.kind==Tram)train(d,a);
      else overpass(d,a);
    }
    while(arch<archCount)stationLights(d,arches[arch++]);
  }
};
}}
#undef NIGHT_COMPACT
