#pragma once
#include "../Encore.h"

namespace Encore { namespace NightArt {

// Projection inputs are finite. Two compares avoid a library call for
// every clipped span on the LCD while retaining the same bounds.
inline float lesser(float a,float b){return a<b?a:b;}
inline float greater(float a,float b){return a>b?a:b;}

// The world is an addressable grid of streets. All geometry stays within a
// few blocks of the camera, even after hours of flight. Only the integer
// address is persistent. Revisiting a block reconstructs the same buildings.
struct City {
  int32_t blockX=0, blockY=0, heading=0, nextTurn=0;
  uint32_t junctions=0;
  float distance=24, charge=0, boost=0;
  float t=0, railTime=0, steer=0, lift=0, roll=0, speed=18, beat=0;
  float flourish=0, lightning=0, idle=0, rain=0, tap=0, wind=0;
  int lastTurn=0, queued=0;
  float coasting=0, coastX=0, coastY=0;
  bool pressed=false, locked=false, choosing=false;
  int8_t restingTilt=0;
  float horizon=115, px=120, py=175;
  float wakeFast=120, wakeSlow=120;
  float cx=0, cy=0, cam=3.4f, dx=0, dy=-1, focal=101, yaw=0, turn=0;
  int chain=0;
  struct Ripple {int8_t offset,gloss;};
  Ripple waves[240]{};
  float gateX=0;
  static const int street=96, radius=15;
  static float clamp(float x,float lo,float hi){return x<lo?lo:x>hi?hi:x;}
  static int maxI(int a,int b){return a>b?a:b;}
  static int minI(int a,int b){return a<b?a:b;}
  static int east(int i){return (i==1)-(i==3);}
  static int south(int i){return (i==2)-(i==0);}
  static int32_t walk(int32_t x,int32_t step){return int32_t(uint32_t(x)+uint32_t(step));}
  static uint32_t mix32(uint32_t v){
    v^=v>>16;v*=0x7feb352du;v^=v>>15;v*=0x846ca68bu;return v^(v>>16);
  }
  static uint32_t address(int x,int y,uint32_t stride){
    return mix32(uint32_t(x)*0xadd87acdu ^ uint32_t(y)*stride ^ 187745u);
  }
  static uint32_t seed(int x,int y){
    // A single stride mirrors whole blocks across the origin when both
    // coordinates are odd. Give streets south of the depot their own stride.
    return address(x,y,y>0?0x9e3779b9u:0x2d18c6f9u);
  }
  static float wrap(float x,float limit){
    // Street, light and clock phases are bounded and fit in an int.
    const float a=x/limit;
    const int whole=int(a);
    return x-(whole-(whole>a))*limit;
  }
  static float smooth(float x){return x*x*(3-2*x);}
  static float gate(int x,int y,int direction){
    uint32_t k=mix32(seed(x,y)^uint32_t(direction+1)*571u);
    return (k&1?1:-1)*(2.3f+.48f*((k>>3)&3));
  }
  static int direction(float x){return x<-.65f?-1:x>.65f?1:0;}
  void drive(const Input& i){
    const float dt=clamp(i.dt,0,.1f);
    // The trams share an 80-second cycle. The angular effects use
    // hundredths of a radian per second. Keep long-running clocks small.
    t=wrap(t+dt,628.31853072f);
    railTime=wrap(railTime+dt,80);
    beat=clamp(i.beat,0,1);
    // A pendant often rests at an angle while the player taps. Ignore that
    // same lean until the hand levels, reverses, or the tapped turn is taken.
    if(i.down)restingTilt=(i.tiltX>.45f)-(i.tiltX<-.45f);
    else if(i.tiltX*restingTilt<.31f)restingTilt=0;
    const float tilt=restingTilt?0:i.tiltX;
    const bool fresh=i.down&&!pressed;
    bool active=i.down||fabsf(tilt)>.31f||fabsf(i.tiltY)>.3f;
    idle=active?0:NightArt::lesser(60,idle+dt);
    const float tx=clamp((i.x-120)/91,-1,1);
    float target=clamp(.20f*sinf(t*.82f)+tilt*1.32f,-1,1);
    float high=clamp(.14f*sinf(t*1.23f)-i.tiltY,-1,1);
    if(idle>6){
      float path=smooth(clamp((distance-21)/19,0,1))*smooth(clamp((66-distance)/10,0,1));
      target+=(gate(blockX,blockY,heading)*.2f-target)*path;
      target+=turn*.27f;
    }
    if(i.down){
      target=tx;high=clamp((142-i.y)/86,-1,1);
      coastX=target;coastY=high;
      coasting=1;
    }else if(coasting>0){
      if(active)coasting=0;
      else coasting=NightArt::greater(0,coasting-dt*1.92f);
      const float inertial=smooth(coasting);
      target+=(coastX-target)*inertial;high+=(coastY-high)*inertial;
    }
    roll+=(clamp((target-steer)*1.8f+.48f*target,-1,1)-roll)*NightArt::lesser(1,dt*13);
    steer+=(target-steer)*NightArt::lesser(1,dt*9);
    lift+=(high-lift)*NightArt::lesser(1,dt*7);
    tap=NightArt::greater(0,tap-3.2f*dt);
    if(i.down){
      if(!pressed)tap=1;
      charge=NightArt::lesser(1.f,charge+dt*.95f);
    }else{
      if(pressed){boost=NightArt::greater(boost,.19f+.81f*charge);tap=.72f;}
      charge=0;
    }
    pressed=i.down;
    boost=NightArt::greater(0,boost-dt*.48f);
    flourish=NightArt::greater(0,flourish-dt*.20f);
    lightning=NightArt::greater(0,lightning-dt*1.8f);
    speed=18+boost*48-charge*4;
    wind=wrap(wind+dt*(1+.044f*speed),100.f);

    // Steering queues a turn until the tangent of the approach arc. Return
    // to the centre while touching to cancel. Lifting never loses a choice.
    if(i.down){
      const int choice=direction(tx);
      // Hysteresis belongs to the current drag. A new contact in the
      // transition band starts straight, clearing any autopilot choice.
      if(fresh||choice||fabsf(tx)<.34f){
        if(!locked)nextTurn=choice;
        else if(fresh||choosing||choice!=nextTurn){
          choosing=true;queued=choice;
        }
      }
    }else if(!locked){
      if(fabsf(tilt)>.66f)nextTurn=tilt<0?-1:1;
      else if(idle>12&&distance<70)nextTurn=int(mix32(seed(blockX,blockY)+(junctions>>2))%3)-1;
    }
    const float old=distance;
    distance+=dt*speed;
    if(old<55&&distance>=55){
      if(fabsf(steer*5-gate(blockX,blockY,heading))<1.7f){
        chain=minI(9999,chain+1);
        boost=NightArt::greater(boost,.51f);flourish=1;lightning=1;
      }else chain=0;
    }
    if(distance>=street-radius)locked=true;
    if(distance>=street){
      distance-=street;++junctions;
      blockX=walk(blockX,east(heading));blockY=walk(blockY,south(heading));
      lastTurn=nextTurn;
      heading=(heading+lastTurn+4)%4;
      // Respect an explicit second gesture even if the finger has since
      // eased into the transition band. A continuous hold repeats its turn.
      if(!choosing&&!i.down)restingTilt=0;
      if(choosing||!i.down)nextTurn=queued;
      locked=choosing=false;queued=0;
    }
    gateX=gate(blockX,blockY,heading);

    const float weather=.24f+.21f*((seed(blockX,blockY)>>17)&3);
    rain+=(weather-rain)*dt;
    // Bounded clocks keep every ripple continuous through a time wrap.
    int travel=int(wind*3);
    float phase=wind*3-travel;
    int index=travel?300-travel:0;
    uint32_t b=mix32((index?index-1:299)*731u);
    for(int y=0;y<240;y++){
      const uint32_t a=mix32(index*731u);
      float bend=((a>>28)*(1-phase)+(b>>28)*phase-7.5f)*.52f;
      waves[y]={int8_t(bend),int8_t(((a>>21)&7)*(1-phase)+((b>>21)&7)*phase)};
      b=a;if(++index==300)index=0;
    }
  }

  // A real 90-degree turn. The incoming and outgoing street pieces share
  // one quarter circle and meet on its bisector when the address changes.
  void camera(){
    int h=heading;
    float a=0;
    turn=0;
    if((distance>=street-radius&&nextTurn)||(distance<radius&&lastTurn)){
      const bool entering=distance>=street-radius;
      const int direction=entering?nextTurn:lastTurn;
      if(!entering)h=(heading-lastTurn+4)%4;
      float phase=(distance+(entering?radius-street:radius))*(.5f/radius);
      float angle=phase*1.570796327f;
      a=direction*angle;
      float along=(entering?street:0)+(sinf(angle)-1)*radius;
      float across=(1-cosf(angle))*radius*direction;
      cx=east(h)*along-south(h)*across;
      cy=south(h)*along+east(h)*across;
      turn=direction*sinf(phase*3.14159265f);
    }else{
      cx=east(h)*distance;cy=south(h)*distance;
    }
    yaw=h*1.570796327f+a+.061f*steer;
    dx=sinf(yaw);dy=-cosf(yaw);
    cx-=dy*steer*3.5f;cy+=dx*steer*3.5f;
    cam=3.7f+lift*2.56f;
    focal=104+charge*7-boost*21;
    px=120+steer*50+turn*11;
    py=173-32*lift+2*sinf(t*3.3f)-boost*8;
    horizon=114+lift*8+2*sinf(t*.84f);
  }
  struct Point {float x,z;};
  Point view(float x,float y) const{
    x-=cx;y-=cy;
    return {-dy*x+dx*y,dx*x+dy*y};
  }
  struct Spot {float x,y,q;};
  Spot project(Point p,float height) const{
    const float q=focal/NightArt::greater(1,p.z);
    return {120+p.x*q,horizon+(cam-height)*q,q};
  }

  float bank(float x) const{return (120-x)*(.061f*roll+.122f*turn);}
  Spot plane(float x,float y,float h) const{
    Spot s=project(view(x,y),h);
    s.y+=bank(s.x);
    return s;
  }

  // Up to three distinct rooflines, front to back. Coverage is computed
  // before painting so two concurrent strips see identical occlusion.
  struct Sample {float zoom,top; uint16_t u, height;};
  struct Ray {Sample wall[3];};
#if defined(ARDUINO_ARCH_ESP32) || defined(ESP_PLATFORM)
  enum { oversample=1 };
#else
  enum { oversample=3 };
#endif
  Ray rays[240*oversample]{};
  // The pendant consumes one projection in several independent strips.
  // Browser frames run as a single pass and need no extra planning.
  enum { planStrips=oversample==1 };
  struct Sky {float hz;uint16_t sx,air;};
  Sky skyline[planStrips?240:1];

  void face(Point a,Point b,int height,int art){
    if(a.z<1&&b.z<1)return;
    if(a.x*focal<-120*a.z&&b.x*focal<-120*b.z)return;
    if(a.x*focal>120*a.z&&b.x*focal>120*b.z)return;
    float u=0,v=64;
    if(a.z<1){float t=(1-a.z)/(b.z-a.z);a.x+=(b.x-a.x)*t;a.z=1;u=64*t;}
    if(b.z<1){float t=(1-b.z)/(a.z-b.z);b.x+=(a.x-b.x)*t;b.z=1;v=64*(1-t);}
    float q=focal/a.z,r=focal/b.z;
    float l=120+a.x*q,h=120+b.x*r;
    if(h<l){float z=l;l=h;h=z;z=q;q=r;r=z;z=u;u=v;v=z;}
    int begin=maxI(0,int(l*oversample+.5f));
    int finish=minI(240*oversample,int(h*oversample+.5f));
    if(begin>=finish||h-l<.001f)return;
    float inv=1.f/((h-l)*oversample);
    float dq=(r-q)*inv,du=(v*r-u*q)*inv;
    float w=begin+.5f-l*oversample;
    float zoom=q+dq*w,tex=q*u+du*w;
    for(int j=begin;j<finish;j++,zoom+=dq,tex+=du){
      float top=zoom*(height-cam);
      Sample *s=rays[j].wall;
      int k=0;
      while(k<3&&s[k].zoom>zoom){if(s[k].top>=top)break;++k;}
      if(k>=3||(s[k].zoom>zoom&&s[k].top>=top))continue;
      int far=k;
      while(far<3&&s[far].top<=top)++far;
      if(far==k){
        for(int m=2;m>k;m--)s[m]=s[m-1];
      }else if(far>k+1){
        for(int m=k+1;m<3;m++)s[m]=m+far-k-1<3?s[m+far-k-1]:Sample{};
      }
      const int col=minI(63,maxI(0,int(tex/zoom)));
      s[k]={zoom,top,uint16_t(art*8192+col),uint16_t(height)};
    }
  }
  void tower(int x,int y,int w,int h,uint32_t style){
    float a=x-cx,b=y-cy;
    float ex=a<0?NightArt::lesser(0,a+w):a,ey=b<0?NightArt::lesser(0,b+w):b;
    if(ex*ex+ey*ey>168*168)return;
    float z=dx*(a+.5f*w)+dy*(b+.5f*w);
    if(z<-w)return;
    if(fabsf(dy*(a+.5f*w)-dx*(b+.5f*w))>z*1.48f+w*1.28f)return;
    if(cx<x||cx>x+w){
      int edge=cx<x?x:x+w;
      face(view(edge,y),view(edge,y+w),h,int(((style>>2)&3)==2?4+((style>>6)&3):style&3));
    }
    if(cy<y||cy>y+w){
      int edge=cy<y?y:y+w;
      face(view(x,edge),view(x+w,edge),h,int((style>>5)&7));
    }
  }
  void city(){
    for(int j=0;j<240*oversample;j++){
      rays[j].wall[0]=rays[j].wall[1]=rays[j].wall[2]=Sample{};
    }
    for(int y=-3;y<=2;y++)for(int x=-3;x<=2;x++){
      const int bx=x*street,by=y*street;
      float a=bx+48-cx,b=by+48-cy;
      if(a*a+b*b>213*213||a*dx+b*dy<-53)continue;
      uint32_t key=seed(walk(blockX,x),walk(blockY,y));
      // Twenty perimeter towers frame a core. Their heights and facades
      // depend on the world block and slot, never on the camera heading.
      for(int edge=0;edge<4;edge++){
        for(int j=0;j<5;j++){
          uint32_t k=mix32(key+74*edge+j*17);
          int tx=bx+12+12*(edge==0?j:edge==1?5:edge==2?5-j:0);
          int ty=by+12+12*(edge==0?0:edge==1?j:edge==2?5:5-j);
          int h=10+int((k>>19)&15)+(j==0?2:0);
          int w=9+int((k>>11)%3);
          tx+=(12-w)*int((k>>8)&1);
          ty+=(12-w)*int((k>>9)&1);
          // Each block has a dominant industry. Let the occasional shop
          // retain its own colours even in a run of similar storefronts.
          uint32_t style=k;
          if((k&0xc0000u)==0){
            uint32_t district=key>>30;
            uint32_t art=district==0?6:district==1?1:district==2?4:0;
            style=(style&~255u)|(art<<5)|(art>3?((art-4)<<6)|8:art);
          }
          tower(tx,ty,w,h,style);
          if((k&8192u)&&j!=0){
            tower(tx+2,ty+2,w-4,h+2+(k&3),k);
            if(k&16384u)tower(tx+w/2,ty+w/2,1,h+7+(k&3),k);
          }
        }
      }
      tower(bx+28,by+27,36,27+int((key>>8)&31),key);
    }
  }
};

}}
