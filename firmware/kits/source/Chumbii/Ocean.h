#pragma once
#include <math.h>
#include "Protocol.h"
#include <stdint.h>

struct Point{
  float x,y;
  Point operator+(Point b)const{return {x+b.x,y+b.y};}
  Point operator-(Point b)const{return {x-b.x,y-b.y};}
  Point operator*(float f)const{return {x*f,y*f};}
  float length()const{return sqrtf(x*x+y*y);}
};

struct Ocean {
  static constexpr float tau=6.2831853f;
  Point pos={120,86},vel={},goal={},finger={},swipe={},side={1,0},axis={0,1};
  Point thread[24][32]={};
  float phase=0,t=0,turn=0,roll=0,sweep=0,burst=-10,until=-1,lastTap=-5,start=0;
  bool down=false,first=true,spin=false;
  int hue=0;
  uint32_t seed=0;
  uint16_t *pix=nullptr, standard[256], paint[Preset::Count][256];
  const uint16_t *colors=standard;
  bool hasParts=false, usingParts=false;
  int savedHue=0;
  void selectPart(Preset::Part part){colors=usingParts?paint[part]:standard;}
  // Keep the swatch at the natural midtone of each tissue. Existing lighting
  // still moves with the body, including the pulse and the edge highlights.
  void configure(const Preset &preset){
    configure(preset.hue,preset.seed);
    hasParts=preset.parts || hue==0;
    savedHue=hue;
    if(!hasParts)return;
    const uint32_t aurelia[]={0xffda95,0xffbc59,0x3f6799,0xff7c59,0xddddff};
    const auto *swatch=preset.parts?preset.rgb:aurelia;
    const int mid[]={130,181,91,130,108};
    for(int part=0;part<Preset::Count;part++){
      for(int k=0;k<256;k++){
        auto shade=[&](int shift){
          int ink=(swatch[part]>>shift)&255;
          int m=mid[part];
          return k<=m ? ink*(m+k)/(2*m) : ink+(255-ink)*(k-m)/(255-m);
        };
        paint[part][k]=rgb(shade(16),shade(8),shade(0));
      }
    }
  }
  static float limit(float a,float b,float c){return fminf(c,fmaxf(a,b));}
  static int rgb(int r,int g,int b){return ((r&248)<<8)|((g&252)<<3)|(b>>3);}
  void configure(int angle,uint32_t s){
    hasParts=false;hue=angle;seed=s;phase=(s&65535)*tau/65536;
  }
  void call(){goal={120,92};until=t+1.4f;}
  void touch(float x,float y){
    Point here={x,y},d=here-pos;
    if(!down){
      down=true;start=t;sweep=0;spin=false;swipe={};
      if(d.length()<48){
        if(t-lastTap<.4f){burst=t;lastTap=-5;}else lastTap=t;
      }
    }else{
      Point a=finger-pos;
      if(d.length()>24 && a.length()>24)
        sweep+=atan2f(a.x*d.y-a.y*d.x,a.x*d.x+a.y*d.y);
      if(!spin && fabsf(sweep)>4.7f){roll=copysignf(tau,sweep);spin=true;}
      swipe=swipe*.68f+(here-finger)*.32f;
    }
    finger=goal=here;until=t+.64f;
  }
  void release(){
    if(!down)return;
    if(swipe.length()>2){vel=vel+swipe*6;until=t;}
    down=false;
  }
  Point local(float x,float y)const{return pos+side*x+axis*y;}
  // Composite in display space. All four subpixel taps share a single
  // coverage budget, so fine threads can be fainter than one lit pixel.
  static uint16_t mix565(uint16_t a,uint16_t b,int w){
    int v=256-w;
    unsigned red=((a&0xf800)*v+(b&0xf800)*w+0x40000)>>8;
    unsigned blue=((a&31)*v+(b&31)*w+128)>>8;
    unsigned green=((a&0x7e0)*v+(b&0x7e0)*w+0x1000)>>8;
    return (red&0xf800)|blue|(green&0x7e0);
  }
  void tap(int x,int y,int alpha,int shade){
    if((unsigned)x>=240 || (unsigned)y>=240 || alpha<3)return;
    auto &p=pix[y*240+x];
    p=mix565(p,colors[shade],alpha);
  }
  void line(Point a,Point b,int shade,float opacity){
    Point d=b-a;
    int n=1+int(fmaxf(fabsf(d.x),fabsf(d.y)));
    Point step=d*(1.f/n);
    float weight=opacity*step.length();
    for(int i=0;i<n;i++,a=a+step){
      int x=int(floorf(a.x)),y=int(floorf(a.y));
      float u=a.x-x,v=a.y-y,top=weight*(1-v),bottom=weight*v;
      tap(x,y,int(top*(1-u)),shade);tap(x+1,y,int(top*u),shade);
      tap(x,y+1,int(bottom*(1-u)),shade);tap(x+1,y+1,int(bottom*u),shade);
    }
  }
  void water(){
    // A diffuse pool of light behind the tissue. Dither the low bits
    // instead of stepping between whole rows of RGB565.
    static constexpr int dither[]={0,4,1,5,6,2,7,3,1,5,0,4,7,3,6,2};
    int cx=int(pos.x+axis.x*22),cy=int(pos.y+axis.y*22);
    for(int y=0;y<240;y++){
      int light=240-y,dy=y-cy;
      uint16_t *p=pix+240*y;
      for(int x=0;x<240;x++){
        int dx=x-cx,rr=dx*dx+dy*dy;
        int h=rr<4900?(4900-rr)>>5:0;
        int glow=h*h*3>>11;
        int noise=(dither[(y&3)*4+(x&3)]+3)/2;
        int blue=light*95/240;
        *p++=rgb(5+light/10+glow+noise,27+light*72/240+glow/2+noise/2,
                 55+blue+glow+noise);
      }
    }
    for(unsigned i=0;i<65;i++){
      unsigned q=(seed+i*2654435761u);
      int y=239-((int(t*(3+i%7))+(q>>24))%240);
      int x=int((q>>8)%230)+5+int(3*sinf(t*.65f+i));
      auto &p=pix[y*240+x];
      p=mix565(p,rgb(146,177,206),22+i%31);
    }
  }
  uint16_t ink(Preset::Part part,int shade)const{
    return (usingParts?paint[part]:standard)[shade];
  }
  // Project a tilted, open half ellipsoid. The far rim falls below
  // the near one. Solve in screen space so a roll never leaves holes.
  void bell(float radius,float height,float pitch){
    float extent=sqrtf(height*height+pitch*pitch);
    float inv=1/extent,invR=1/radius;
    float bank=.12f*sinf(.6f*t);
    int span=int(fmaxf(radius,extent))+3;
    int x0=int(pos.x)-span,x1=int(pos.x)+span;
    int y0=int(pos.y)-span,y1=int(pos.y)+span;
    for(int j=y0;j<=y1;j++){
      if((unsigned)j>=240)continue;
      for(int i=x0;i<=x1;i++){
        if((unsigned)i>=240)continue;
        float dx=i-pos.x,dy=j-pos.y;
        float x=(dx*side.x+dy*side.y)*invR;
        float y=dx*axis.x+dy*axis.y;
        float w2=1-x*x;
        if(w2<=0)continue;
        float w=sqrtf(w2);
        // Small scallops around the opening, foreshortened at the sides.
        float m=x*(1-.5f*bank*bank)+bank*w;
        float c=1-2*m*m;
        c=2*c*c-1;c=2*c*c-1;c=2*c*c-1;c=2*c*c-1;
        float hem=.73f*c*w;
        float nearY=-pitch*w+hem, farY=pitch*w+.45f*hem;
        if(y>farY+1 || y<-extent*w-1)continue;
        auto &p=pix[j*240+i];
        float edge=limit((w2-y*y*inv*inv)*extent*.56f+.52f,0,1);
        float facing=limit(nearY-y+.5f,0,1);
        float under=limit(farY-y+.5f,0,1)*(1-facing);
        if(under>0){
          float back=limit(1-fabsf(y-farY),0,1);
          p=mix565(p,ink(Preset::Underside,125),int(under*(32+43*w)));
          p=mix565(p,ink(Preset::Rim,172),int(under*back*75));
        }
        if(facing>0 && edge>0){
          float depth=sqrtf(fmaxf(0,w2-y*y*inv*inv));
          float z=(height*depth-pitch*y*inv)*inv;
          float q=(-height*y*inv-pitch*depth)*inv;
          float radial=sqrtf(x*x+z*z+.0001f);
          // Narrow canals follow the rotating surface to the crown.
          float rib=(z*(1-.5f*bank*bank)-x*bank)/radial;
          rib=limit(rib,-1,1);
          rib=2*rib*rib-1;rib=2*rib*rib-1;rib=2*rib*rib-1;
          float seam=rib*rib;seam*=seam;seam*=seam;
          float glint=limit(1-3*((x-.22f)*(x-.22f)+(q-.62f)*(q-.62f)),0,1);
          float shine=glint*glint;
          float light=limit(.44f*q+.12f*x+.38f*shine+.14f*(1-depth),0,1);
          float coverage=facing*edge;
          int alpha=int(coverage*(46+115*light+36*(1-depth)));
          p=mix565(p,ink(Preset::Bell,int(71+110*light)),alpha);
          p=mix565(p,ink(Preset::Rim,170),int(coverage*seam*radial*(47+68*shine)));
          p=mix565(p,ink(Preset::Bell,219),int(coverage*shine*52));
        }
        float lip=limit(1-fabsf(y-nearY)*.83f,0,1);
        p=mix565(p,ink(Preset::Rim,183),int(lip*(74+26*w)));
      }
    }
  }
  void pigments(){
    const int rainbow[]={0,24,53,132,181,217,283};
    int pulse=int((t-burst)/.64f);
    usingParts=hasParts && hue==savedHue && !(pulse>=0 && pulse<7);
    if(usingParts)return;
    float h=(pulse>=0 && pulse<7?rainbow[pulse]:hue+19)*tau/360;
    float r=.52f+.48f*cosf(h),g=.60f+.40f*cosf(h-tau/3),b=.50f+.50f*cosf(h+tau/3);
    for(int i=0;i<256;i++){
      float a=i/255.f,white=a*a*a;
      standard[i]=rgb(16+int(239*(white+r*(a-white))),50+int(205*(white+g*(a-white))),
                    82+int(173*(white+b*(a-white))));
    }
  }
  void draw(uint16_t *out,float dt){
    pix=out;t+=dt;
    phase+=dt*(2.55f+.3f*sinf(t*.72f+(seed>>16)*.001f));
    if(phase>=tau)phase-=tau;
    float u=phase/tau;
    float squeeze=.5f-.5f*cosf(3.14159f*(u<.34f?u/.34f:(1-u)/.66f));
    float curl=.5f-.5f*cosf(phase-.45f);
    float radius=40-8*squeeze, height=18+7*squeeze;
    float pitch=9+4.5f*sinf(t*.73f)+1.4f*curl;
    float bias=(seed>>8)%101*.062f;
    bool following=down || t<until;
    Point target=following?goal:Point{120+50*sinf(.53f*t+bias),93+36*sinf(.74f*t+.4f*bias)};
    Point delta=target-pos;
    float force=following?11.f:1.26f;
    vel=vel+(delta*force-vel*(following?5.6f:1.7f))*dt;
    if(vel.length()>160)vel=vel*(160/vel.length());
    pos=pos+vel*(dt*(.78f+.68f*squeeze));
    pos.x=limit(pos.x,28,212);pos.y=limit(pos.y,32,201);
    float lean=limit(vel.x*.011f,-1.12f,1.12f)+.10f*sinf(phase);
    float step=limit(roll,-dt*5.6f,dt*5.6f);
    roll-=step;turn+=step;
    if(fabsf(roll)<.0001f)turn=0;
    float a=turn+lean;
    side={cosf(a),sinf(a)};axis={-side.y,side.x};
    water();pigments();
    // Each strand inherits its root movement. Drag holds the free end back.
    for(int i=0;i<24;i++){
      bool ribbon=i>=20;
      selectPart(ribbon?Preset::Curls:Preset::Tentacles);
      float azimuth=i*2.4f;
      float f=ribbon?(i-21.5f)*.211f:cosf(azimuth)*.97f;
      float spacing=ribbon?3.40f+.41f*(i%3):4.16f+.48f*(i%5);
      Point prev=local(f*radius,ribbon?-pitch*.52f:pitch*sinf(azimuth));
      Point lastEdge=side*.75f,lastCentre=prev;
      float drift=6*sinf(t+i);
      for(int j=0;j<32;j++){
        Point &p=thread[i][j];
        float wave=sinf(phase-j*.25f+i*1.36f);
        if(first)p=prev+axis*spacing+side*(.8f*wave-.68f*f);
        p=p+Point{(wave*9+drift)*dt,dt*(54+7*wave)};
        Point d=p-prev+axis*(dt*(j<10?16:5));
        float length=d.length();
        p=prev+(length>.01f?d*(spacing/length):axis*spacing);
        float taper=1-j*.026f;
        if(ribbon){
          Point cross={(p.y-prev.y)/spacing,(prev.x-p.x)/spacing};
          // The ruffled seam travels more slowly than its own twists.
          float bend=sinf(j*.37f-1.1f*t+2.2f*i);
          float theta=j*(.88f+.13f*(i%3))+i*3.71f-t*1.66f+1.53f*bend;
          float fold=sinf(theta),twist=cosf(theta);
          float flounce=limit((j+1)*.24f,0,1)*(.42f+.58f*taper);
          Point centre=p+cross*((1.25f*fold+wave*2.65f+2.1f*bend)*flounce);
          Point halfWidth=cross*((3.1f*twist+1.5f*bend)*flounce);
          // Sweep a thin pleated membrane between successive frames of
          // the chain. Edge highlights converge as a fold turns edge-on.
          for(int k=-4;k<=4;k++){
            float v=k*.25f;
            bool hem=k==4 || k==-4;
            int shade=hem?int(188+26*twist):int(114+38*fold+22*v);
            float alpha=(hem?84.f:40.f)*taper*(.89f+.23f*fold);
            if(k==-4)alpha*=.56f;
            line(lastCentre+lastEdge*v,centre+halfWidth*v,shade,alpha);
          }
          lastCentre=centre;lastEdge=halfWidth;
        }else{
          line(prev,p,int(123+35*wave),(25+13*(1+wave))*taper);
        }
        prev=p;
      }
    }
    first=false;
    bell(radius,height,pitch);
  }
};
