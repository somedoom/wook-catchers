// Paper Sun • an articulated, cut-paper miniature.
#pragma once
#include "Encore.h"
#include "papersun/Sheets.h"
namespace Encore {
struct PaperSun {
  static constexpr float tau=6.283185307f;
  // Linear interpolation bounds the position error of a wing tip below
  // 1/100 of a pixel and avoids hundreds of libm calls on the pendant.
  static float sine(float angle){
    float u=angle*(512/tau);
    int i=int(u);i-=i>u;
    float f=u-i;
    const int16_t *v=Paper::sine+(i&511);
    return (v[0]+(v[1]-v[0])*f)*(1.f/32767);
  }
  static float cosine(float angle){return sine(angle+.25f*tau);}
  struct Petal {
    float x,y,u,v,r,angle,spin,life;
    uint8_t ink;
  } petals[40]={};
  struct Flower {float x,y,life,angle,scale;} flowers[9]={};
  struct Ring {float x,y,life;} rings[6]={};
  unsigned nextFlower=0,cursor=0,seed=17,nextRing=0;
  float phase=0, time=0, flight=0, beat=0, drift=0, lift=0, bank=0;
  float touchX=0,touchY=0,stroke=0,buds=0,track=0,duration=0,leafTime=.15f,soundTime=0;
  bool held=false,onSun=false,night=false;

  float sunX() const{return 146-drift*5;}
  float sunY() const{return 76-lift*4;}
  float random(){
    seed=seed*1664525u+1013904223u;
    return float(seed>>8)*(1.f/16777216);
  }
  void bloom(float x,float y){
    float a=random()*tau,size=4.f+3.1f*random();
    flowers[nextFlower++%9]={x,y,1,a,size};
  }
  void ripple(float x,float y){
    rings[nextRing++%6]={x,y,1};
  }
  void leaf(float x,float y,float dx,float dy,bool falling=false){
    Petal &p=petals[cursor++%40];
    p.x=x;p.y=y;
    p.u=dx+random()*57-20;p.v=dy-random()*27;
    p.angle=tau*random();p.spin=random()*7-3.5f;p.r=1.3f+random()*2;
    p.ink=uint8_t(14+5*random());
    p.life=1.6f+random()*1.27f;
    if(falling){p.v=2+random()*11;p.u=6+random()*7;p.life=6.2f;}
  }
  void step(const Input &in){
    float dt=in.dt;
    time+=dt;
    if(time>=100*tau)time-=100*tau;
    beat+=(in.beat-beat)*(1-expf(-dt*(in.beat>beat?31:6)));
    flight+=dt*(.53f+.24f*beat+.085f*fabsf(bank));
    if(flight>=1)flight-=1;
    float follow=1-expf(-dt*(in.down?8:3.4f));
    float x=in.x,y=in.y;
    float dx=x-touchX,dy=y-touchY;
    if(in.down&&!held){
      float u=x-sunX(),v=y-sunY();
      onSun=u*u+v*v<49*49;
      duration=0;stroke=0;track=0;buds=0;
      bloom(x,y);
      if(y>164)ripple(x,y);
      for(int i=0;i<8;i++)leaf(x,y,0,-6);
    }else if(in.down){
      duration+=dt;
      float distance=sqrtf(dx*dx+dy*dy);
      if(distance>0){
        float start=7-stroke;
        for(float d=start;d<=distance;d+=7){
          float t=d/distance;
          if(++buds>=5){buds=0;bloom(touchX+t*dx,touchY+t*dy);}
          leaf(touchX+t*dx,touchY+t*dy,-12*dx/distance,-10*dy/distance);
          if(touchY+t*dy>164&&cursor%5==0)ripple(touchX+t*dx,touchY+t*dy);
        }
        stroke+=distance;
        stroke-=7*floorf(stroke/7);
      }
      track+=distance;
      if(track>9||duration>.6f)onSun=false;
    }else if(held&&onSun&&track+sqrtf(dx*dx+dy*dy)<=9){
      night=!night;
      for(int i=0;i<10;i++)leaf(x,y,0,0);
      onSun=false;
    }
    float targetBank=(in.down&&held)?fminf(1,fmaxf(-1,.0025f*dy/fmaxf(.01f,dt))):0;
    bank+=(targetBank-bank)*(1-expf(-9*dt));
    held=in.down;touchX=x;touchY=y;
    phase=fminf(1,fmaxf(0,phase+(night?1:-1)*dt*.97f));
    drift+=(((in.down&&!onSun)?(x-120)/120:in.tiltX)-drift)*follow;
    lift+=(((in.down&&!onSun)?(y-120)/120:in.tiltY)-lift)*follow;

    leafTime-=dt;soundTime-=dt;
    if(leafTime<=0){
      leafTime=.41f+.62f*random();
      float x0=32+63*random();
      leaf(x0,29+28*random(),0,0,true);
    }
    if(soundTime<=0&&in.beat>.61f){
      soundTime=.33f;
      for(int i=0;i<4;i++)leaf(56+36*random(),198,4,-51);
    }
    for(auto &r:rings)if(r.life>0)r.life-=dt*.83f;
    for(auto &f:flowers)if(f.life>0){
      f.life-=dt*.97f;
      f.angle+=dt*(.93f+beat*.66f);
      f.y-=dt*(11+beat*14);
      f.x+=dt*(4-11*drift);
    }
    float drag=1-expf(-1.38f*dt);
    for(auto &p:petals)if(p.life>0){
      float prior=p.y;
      p.x+=dt*(p.u+9*cosine(p.angle));
      p.y+=dt*(p.v+5*sine(p.angle*2));
      p.u+=(9-15*drift-p.u)*drag;
      p.v+=(31-p.v)*drag;
      p.angle+=p.spin*dt;p.life-=dt;
      if(prior<182&&p.y>=182&&p.x>=71&&p.x<=174){
        ripple(p.x,p.y);
        p.life=.17f;p.v=0;
      }
    }
  }
  // On the pendant keep the sketch at -Os, with -O2 only for short raster loops.
#if defined(__XTENSA__) && defined(__GNUC__) && !defined(__clang__)
#define PAPERSUN_INLINE __attribute__((always_inline))
#define PAPERSUN_SCAN __attribute__((optimize("O2")))
#else
#define PAPERSUN_INLINE
#define PAPERSUN_SCAN
#endif
  PAPERSUN_INLINE static uint32_t hash(uint32_t v){
    v^=v>>15;v*=0x2c1b3c6du;v^=v>>12;v*=0x297a2d39u;return v^(v>>15);
  }
  static unsigned mix(unsigned a,unsigned b,float t){
    if(t<=0)return a;
    if(t>=1)return b;
    uint32_t p=unsigned(256*t),q=256-p;
    return ((((a&0xff00ff)*q+(b&0xff00ff)*p)>>8)&0xff00ff)
         | ((((a&0x00ff00)*q+(b&0x00ff00)*p)>>8)&0x00ff00);
  }
  template<int S,typename T> struct Cut {
    T *out;
    int first,end;
    const PaperSun &s;
    enum {N=S*240};
    PAPERSUN_INLINE static T colour(unsigned c){
      return S==1?T(((c>>8)&0xf800)|((c>>5)&0x7e0)|((c>>3)&31)):T(rgba(c>>16,(c>>8)&255,c&255));
    }
    PAPERSUN_INLINE static void fill(T *p,int size,T ink){
#if defined(__XTENSA__)
      // Align once and store four pairs per iteration. memcpy preserves
      // the pixel type's aliasing rules and stays inside the clipped span.
      if(S==1&&sizeof(T)==2&&size>=8){
        if(uintptr_t(p)&2){*p++=ink;--size;}
        const uint32_t pair=uint32_t(ink)*0x10001u;
        while(size>=8){
          void *q=__builtin_assume_aligned(p,4);
          const uint32_t block[4]={pair,pair,pair,pair};
          __builtin_memcpy(q,block,sizeof(block));
          p+=8;size-=8;
        }
      }
#endif
      for(int i=0;i<size;i++)p[i]=ink;
    }
    PAPERSUN_SCAN void span(int y,float x,float z,unsigned c){
      int a=int(x*S+.5f),b=int(z*S+.5f);
      if(a<0)a=0;if(b>N)b=N;
      if(a>=b)return;
      if(c==0x1000000){
        for(int i=a;i<b;i++){
          unsigned v=out[y*N+i];
          if(S==1)out[y*N+i]=uint16_t(v-((v>>2)&0x39e7));
          else out[y*N+i]=T(v-((v>>2)&0x3f3f3f));
        }
        return;
      }
      T ink=colour(c);
      fill(out+y*N+a,b-a,ink);
    }
    void rect(float x,float y,float w,float h,unsigned c){
      int a=int(y*S+.5f),b=int((y+h)*S+.5f);
      if(a<first)a=first;if(b>end)b=end;
      for(int j=a;j<b;j++)span(j,x,x+w,c);
    }
    PAPERSUN_SCAN void oval(float x,float y,float w,float h,unsigned c){
      int a=int((y-h)*S+.5f),b=int((y+h)*S+.5f);
      if(a<first)a=first;if(b>end)b=end;
      for(int j=a;j<b;j++){
        float k=((j+.5f)/S-y)/h,h2=1-k*k;
        float r=w*sqrtf(h2>0?h2:0);
        span(j,x-r,x+r,c);
      }
    }
    void disk(float x,float y,float w,unsigned c){oval(x,y,w,w,c);}
    struct P {float x,y;};
    void triangle(P a,P b,P c,unsigned ink){
      if(a.y>b.y){P q=a;a=b;b=q;}
      if(b.y>c.y){P q=b;b=c;c=q;}
      if(a.y>b.y){P q=a;a=b;b=q;}
      int top=int(a.y*S+.5f),bottom=int(c.y*S+.5f);
      if(top<first)top=first;if(bottom>end)bottom=end;
      if(top>=bottom)return;
      float m=(c.x-a.x)/(c.y-a.y);
      for(int side=0;side<2;side++){
        P p=side?b:a,q=side?c:b;
        int t=int(p.y*S+.5f),z=int(q.y*S+.5f);
        if(t<top)t=top;if(z>bottom)z=bottom;
        if(t>=z)continue;
        float v=(q.x-p.x)/(q.y-p.y);
        for(int j=t;j<z;j++){
          float y=(j+.5f)/S,l=a.x+(y-a.y)*m,r=p.x+(y-p.y)*v;
          span(j,l<r?l:r,l<r?r:l,ink);
        }
      }
    }
    void line(float x,float y,float a,float b,float w,unsigned c){
      // Skip both triangles before the square root when the entire line misses.
      if((y+w)*S<first&&(b+w)*S<first)return;
      if((y-w)*S>end&&(b-w)*S>end)return;
      float r=w/sqrtf((a-x)*(a-x)+(b-y)*(b-y)+.001f),dx=(b-y)*r,dy=(x-a)*r;
      triangle({x-dx,y-dy},{x+dx,y+dy},{a+dx,b+dy},c);
      triangle({x-dx,y-dy},{a-dx,b-dy},{a+dx,b+dy},c);
    }
    void cloud(float x,float y,float scale,unsigned c){
      auto bar=[&](float d,float h,float w,float r){
        float a=x+d*scale,b=y+h*scale;
        w*=scale;r*=scale;
        rect(a,b-r,w,2*r,c);disk(a,b,r,c);disk(a+w,b,r,c);
      };
      bar(0,0,57,1.32f);bar(11,-2.8f,27,1.7f);bar(21,2.5f,23,1.6f);
      bar(18,-5.3f,13,1.3f);bar(43,-3,9,.74f);bar(36,5.6f,34,.72f);
      bar(-9,3.9f,17,.62f);
    }
    float twilight() const{
      return s.phase*s.phase*(3-2*s.phase);
    }
    unsigned skyInk(unsigned day,unsigned night)const{return mix(day,night,twilight());}
    void glint(float x,float y,float r,unsigned ink){
      if(r<.25f)return;
      disk(x,y,.39f*r,ink);
      rect(x-r,y-.25f,r*2,.5f,ink);
      rect(x-.25f,y-r*1.4f,.5f,r*2.8f,ink);
    }
    // Test conservative bounds before positioning details for this strip.
    // The brightest 4-point glint reaches 2.3px, the largest cloud under 9px.
    PAPERSUN_INLINE bool reaches(float y,float radius) const{
      return (y+radius)*S>=first && (y-radius)*S<=end;
    }
    void sky(){
      float u=s.sunX(),v=s.sunY(),t=s.time;
      unsigned top=skyInk(0xedb769,0x04102b),haze=skyInk(0xffeaba,0x463358);
      unsigned horizon=skyInk(0xfff8d0,0xa76779),gold=skyInk(0xffd984,0xfcd599);
      unsigned shore=skyInk(0x84b3aa,0x47719b),lake=skyInk(0x13435b,0x0b2047),reflection=skyInk(0xf49152,0x9a657a);
      for(int j=first;j<end;j++){
        float y=(j+.5f)/S;
        if(y<158){
          unsigned ink=y<76?mix(top,haze,y/76):mix(haze,horizon,(y-76)/65);
          span(j,0,240,ink);
        }else{
          float h=y-158;
          unsigned c=mix(shore,lake,h/67);
          span(j,0,240,c);
          float d=h*.35f+11+4*sine(.85f*h-1.3f*t),x=u-2-h*.35f+3*sine(1.41f*h+t);
          span(j,x-d,x+d,mix(c,reflection,.22f));
        }
      }
      if(first<148*S){
        if(first<98*S)for(int i=0;i<88;i++){
          unsigned h=hash(i+71);
          float x=float(h%235)+1,y=float((h>>8)%95);
          if(!reaches(y,3))continue;
          float n=.5f+.5f*sine((i%5+1)*.6f*t+i);
          float r=(.2f+(h&1)*.26f+n*.25f)*(.77f+.67f*twilight());
          unsigned ink=(i%5)?skyInk(0xffdba2,0xb0d4f4):skyInk(0xffefb0,0xffe7a0);
          if(!(i%11))glint(x,y,r*1.6f,ink);
          else disk(x,y,r,ink);
        }
        // Floating rings of irregular gold leaf around the sun.
        for(int i=0;i<154;i++){
          unsigned h=hash(943+i);
          float a=float(i)*2.39996f+s.time*.04f;
          float r=52.5f+((h&255)*.037f)+1.17f*s.beat;
          float y=v+r*sine(a);
          if(!reaches(y,3))continue;
          float x=u+r*cosine(a);
          if(i%9==0)glint(x,y,1.1f+.43f*sine(t+i),gold);
          else disk(x,y,.16f+.052f*((h>>8)&7),i&1?gold:0xd7a343);
        }
        float r=51.7f+.66f*s.beat+.87f*s.onSun;
        disk(u,v,r+.51f,skyInk(0xe3a044,0xbc7a51));
        disk(u,v,r,skyInk(0xffdd81,0xae7038));
        disk(u,v,r-.52f,skyInk(0xfff7bd,0x4f3864));
        disk(u,v,r-2.4f,skyInk(0xfab757,0xed9945));
        unsigned red=skyInk(0xd61925,0xfff6c9),orange=skyInk(0xff6023,0xffb04d);
        unsigned stripe=skyInk(0xffb842,0xffdc77);
        int a=int((v-48.2f)*S+.5f),b=int((v+48.2f)*S+.5f);
        if(a<first)a=first;if(b>end)b=end;
        for(int j=a;j<b;j++){
          float d=(j+.5f)/S-v,q=48.2f*48.2f-d*d;
          float w=sqrtf(q>0?q:0);
          unsigned ink=mix(red,orange,(49+d)/91);
          if(d>6){
            float n=(d-6)/4.75f;
            if(n-floorf(n)<.095f+.009f*d)ink=mix(ink,stripe,.78f);
          }
          span(j,u-w,u+w,ink);
        }
        if(reaches(v,31))for(int i=0;i<84;i++){
          unsigned h=hash(1747+i);
          float x=(int(h&511)-255)*.17f,y=(int((h>>9)&511)-255)*.116f;
          if(!reaches(v+y,1)||x*x+y*y>45*45)continue;
          oval(u+x,v+y,.21f+((h>>18)&7)*.046f,.26f,i%3?skyInk(0xf54721,0xffe6a4):stripe);
        }
        unsigned shade=skyInk(0xeab877,0x38284b);
        unsigned silk=skyInk(0xffedbd,0x916481);
        auto roll=[&](float x,float y,float z){
          if(!reaches(y,10))return;
          cloud(x+.39f,y+.72f,z,shade);
          cloud(x,y,z,silk);
          rect(x+z*15,y-4.5f*z,z*18,.41f,skyInk(0xfff9da,0xffcc83));
          rect(x+z*23,y+3.3f*z,z*17,.41f,skyInk(0xfff4d6,0xb88698));
        };
        roll(52+7*sine(t*.21f),65,.87f);
        roll(166+9*cosine(t*.32f),52,.86f);
        roll(151-6*sine(t*.25f),91,1.21f);roll(8,81,.81f);
      }
      if(end>162*S){
        for(int i=0;i<93;i++){
          unsigned h=hash(i+324);
          float y=164+(h%451)*.13f;
          if(!reaches(y,2))continue;
          float x=u+int((h>>10)%53)-34+4*sine(.91f*y+t*1.76f);
          float pulse=.52f+.48f*sine(1.7f*t+i);
          float width=2+float((h>>18)%15)*pulse;
          rect(x-width*.5f,y,width,.37f+.64f*pulse,(i%5)?skyInk(0xffb654,0xfa9d76):0xffefae);
        }
        for(int i=0;i<31;i++){
          unsigned h=hash(i+273);
          float y=164+(h%237)*.26f;
          if(!reaches(y,1))continue;
          float x=40+int((h>>8)%167)+3*sine(1.5f*t+i);
          rect(x,y,3+(h>>18)%11,.54f,skyInk(0x317980,0x2d426c));
        }
      }
      if(first<82*S&&end>56*S)for(int i=0;i<3;i++){
        float x=204+11*i+5*sine(.39f*t),y=65+7*(i%2)+3*sine(.97f*t+i);
        float h=2*sine(t*5+i),w=i==0?4.1f:3.2f;
        unsigned c=skyInk(0x552638,0x0a122c);
        triangle({x-w,y+h},{x,y},{x-1,y-1.5f},c);
        triangle({x+w,y+h-.7f},{x,y},{x+.8f,y-1.5f},c);
      }
    }
    PAPERSUN_SCAN void sheet(const Paper::Sheet &layer,float x,float y,const T *inks){
      int x0=int(lroundf((layer.x+x)*S)),y0=int(lroundf((layer.y+y)*S));
      int top=first>y0?first:y0, bottom=y0+(S==1?layer.height:layer.height*S/3);
      if(bottom>end)bottom=end;
      for(int j=top;j<bottom;j++){
        int row=S==1?j-y0:((j-y0)*6+3)/(2*S),last=layer.rows[row+1];
        T *dest=out+j*N;
        const auto *run=layer.runs+layer.rows[row],*stop=layer.runs+last;
        while(run<stop){
          unsigned v=*run++;
          int a=int(v>>20),b=int((v>>8)&4095);
          if(S!=1){a=(a*S+1)/3;b=(b*S+1)/3;}
          a+=x0;b+=x0;
          if(a<0)a=0;if(b>N)b=N;
          T c=inks[v&255];
          if(a<b){
            // 6,800 of the 10,392 LCD cuts are one or two pixels wide.
            if(S==1&&b-a<=2){
              dest[a]=c;
              if(b-a==2)dest[a+1]=c;
            }else fill(dest+a,b-a,c);
          }
        }
      }
    }
    void land(){
      T palette[sizeof(Paper::inks)/sizeof(Paper::inks[0])];
      int k=0;
      for(auto &i:Paper::inks)palette[k++]=colour(mix(i[0],i[1],twilight()));
      float x=-s.drift+.135f*sine(.37f*s.time),y=-s.lift;
      sheet(S==1?Paper::farHillsLCD:Paper::farHills, 5*x, 2*y,palette);
      sheet(S==1?Paper::snowLCD:Paper::snow, 9*x, 3*y,palette);
      sheet(S==1?Paper::groveLCD:Paper::grove,14*x, 4*y,palette);
      sheet(S==1?Paper::bankLCD:Paper::bank,22*x, 6*y,palette);
      water();
      sheet(S==1?Paper::frameLCD:Paper::frame,28*x, 9*y,palette);
      sheet(S==1?Paper::canopyLCD:Paper::canopy,14*x+1.3f*sine(s.time*.91f),7*y,palette);
    }
    static P between(P a,P b,float t){
      return {a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t};
    }
    void seam(P a,P b,float w,unsigned c){
      line(a.x,a.y,b.x,b.y,w,c);
    }
    void crane(){
      float phi=s.flight*tau;
      float w=.055f+.945f*cosine(phi-.31f*sine(phi));
      float farWing=.08f+.92f*cosine(phi-.28f*sine(phi)+.13f);
      float bank=s.bank*.084f+.034f*sine(s.time*1.36f);
      float x=113+29*s.drift+5.6f*sine(s.time*.9f);
      float y=127+21*s.lift+6*sine(s.time*1.38f)-7*s.beat+2*w;
      // Allow for both wing tips, bank up to .118, foil glints and shadow.
      if((y-84)*S>end||(y+70)*S<first)return;
      auto p=[&](float a,float b)->P{return {x+a-bank*b,y+b+bank*a};};
      auto ink=[&](unsigned a,unsigned b){return skyInk(a,b);};
      auto shadow=[&](P a,P b,P c){
        a.x+=.9f;b.x+=.9f;c.x+=.9f;
        a.y+=2.15f;b.y+=2.15f;c.y+=2.15f;
        triangle(a,b,c,0x1000000);
      };
      auto flash=[&](P a,P b,float z){
        float phase=.5f+.5f*sine(2*s.time+z);
        P q=between(a,b,.16f+.72f*phase);
        P mid=between(a,q,.8f),tip=between(b,q,.8f);
        seam(mid,tip,.38f,0xfff8b1);
        if(phase>.8f)glint(q.x,q.y,(phase-.8f)*7,0xfffbd7);
      };
      unsigned white=ink(0xfffbe7,0xfffaed),cream=ink(0xffe7b5,0xcdddff);
      unsigned honey=ink(0xfac782,0xadadce),tan=ink(0xc77742,0x696c95);
      unsigned bronze=ink(0x9a4931,0x383957);
      unsigned red=ink(0xd32027,0xff434d),navy=0x111c33,gold=0xda9226;
      P back=p(-24,-8),belly=p(1,14),breast=p(17,3),root=p(-9,-1);
      P shoulder=p(10,-5);
      float pitch=1.9f*sine(phi-.42f)+1.6f*sine(.54f*s.time);
      P tail=p(-73,1+pitch),tailFold=p(-55,5+pitch),tailTip=p(-65,-4+pitch);
      P far=p(30+6*(1-farWing*farWing),-10-58*farWing);
      P farBack=p(-4,-9-27*farWing),farFront=p(21,-8-30*farWing);
      // The leading edge travels in an arc. The far and near wing tips
      // reach full extension at different times.
      float stretch=1-w*w;
      P peak=p(-36-20*stretch,-5-67*w),edge=p(-45-7*stretch,-8-25*w);
      P tip=p(-60-6*stretch,-6-26*w),knee=p(-38,-8-3*w);
      P knuckle=p(-13-5*stretch,-8-16*w),ridge=p(-17-8*stretch,-7-30*w);
      // Keep the primary point inside the round glass while banking hard.
      float low=120-sqrtf(fmaxf(0,115*115-(peak.x-120)*(peak.x-120)));
      peak.y=fmaxf(peak.y,low);

      float nod=1.22f*sine(phi+.72f)+2.3f*sine(.74f*s.time);
      P neck=p(41,-32+nod),crown=p(49,-36+nod),cheek=p(56,-28+nod);
      P nape=p(26,-15+nod*.44f),chin=p(47,-23+nod),throat=p(36,-17+nod);
      P bill=p(78,-32+nod),eye=p(50,-28.7f+nod);
      shadow(root,far,farBack);shadow(root,far,farFront);
      shadow(tail,p(0,16),breast);shadow(breast,chin,shoulder);
      shadow(chin,neck,cheek);shadow(cheek,bill,eye);
      shadow(root,peak,edge);shadow(root,tip,knee);shadow(root,peak,knuckle);

      // Back wing, warm transmitted light, cool outer fold.
      triangle(root,far,farBack,tan);
      triangle(root,far,farFront,cream);
      triangle(root,farFront,breast,honey);
      triangle(root,farBack,between(farBack,far,.31f),bronze);
      triangle(root,far,between(farFront,far,.41f),ink(0xfcd79b,0xd7cae1));
      triangle(root,far,between(farBack,far,.48f),ink(0xe99e57,0x9584a4));
      triangle(root,between(farBack,far,.25f),between(farBack,far,.31f),gold);
      seam(farBack,far,.34f,0xb76733);seam(farFront,far,.44f,0xffdc81);
      flash(far,farFront,1);

      // Split tail and faceted sternum.
      triangle(tailTip,back,root,white);
      triangle(tailTip,tailFold,back,tan);
      triangle(tail,p(0,17),breast,navy);
      triangle(tail,back,breast,honey);triangle(tail,root,belly,cream);
      triangle(shoulder,root,breast,white);triangle(root,breast,belly,white);
      triangle(tail,p(-25,5),belly,tan);
      triangle(tail,p(-25,5),p(-5,8),0xf8ce88);
      triangle(tail,p(-2,15),p(-7,13),0xe43a25);
      seam(tail,root,.29f,0xfff9bc);seam(tail,back,.32f,0xbb6c3a);

      // Long neck, ink bib and the red cap of the crane.
      triangle(shoulder,neck,breast,white);
      triangle(neck,breast,throat,cream);triangle(cheek,neck,throat,cream);
      triangle(chin,throat,breast,tan);triangle(cheek,chin,throat,honey);
      triangle(chin,throat,p(42,-28+nod),navy);
      triangle(neck,crown,cheek,white);triangle(neck,cheek,chin,white);
      triangle(p(52,-30+nod),p(54,-26+nod),bill,navy);
      triangle(p(52,-30+nod),p(53,-29+nod),bill,0x5e493d);
      triangle(neck,crown,p(56,-30+nod),red);
      triangle(neck,p(45,-30+nod),p(56,-30+nod),0xf33728);
      triangle(neck,nape,shoulder,white);
      triangle(breast,nape,shoulder,cream);seam(shoulder,neck,.32f,0xf5b765);
      disk(eye.x,eye.y,1.17f,0x151524);disk(eye.x+.23f,eye.y-.39f,.34f,0xffdea2);

      // The two folded faces exchange light as the wing turns through level.
      float turn=fminf(1,fmaxf(0,.38f-2.6f*w));
      triangle(root,peak,knuckle,mix(honey,cream,turn));
      triangle(root,knuckle,shoulder,mix(cream,honey,turn));
      triangle(root,shoulder,breast,white);
      triangle(root,ridge,peak,mix(cream,white,turn));
      triangle(root,edge,peak,mix(white,0xff9c6c,turn));
      triangle(root,tip,edge,mix(tan,navy,turn));
      triangle(root,tip,knee,mix(cream,honey,turn));
      P a=between(peak,edge,.79f),b=between(peak,edge,.89f);
      triangle(root,a,edge,mix(cream,0xc52832,turn));
      triangle(root,b,edge,mix(honey,0x971930,turn));
      triangle(root,between(tip,knee,.16f),tip,bronze);
      triangle(root,between(tip,knee,.31f),between(tip,knee,.27f),gold);
      triangle(peak,between(peak,edge,.52f),between(peak,root,.19f),cream);
      seam(root,peak,.42f,gold);seam(root,knuckle,.33f,0xffefbd);
      seam(peak,edge,.39f,0xc17139);seam(peak,knuckle,.31f,0xffeeb7);
      seam(tip,knee,.34f,gold);seam(peak,ridge,.25f,0xfffbdf);
      flash(root,peak,3.1f);
      // Folded vermilion seal, printed in the paper plane.
      P ca=between(peak,root,.4f),cb=between(edge,root,.32f);
      P center=between(ca,cb,.51f);
      float size=.3f*sqrtf((ca.x-cb.x)*(ca.x-cb.x)+(ca.y-cb.y)*(ca.y-cb.y));
      float bend=fabsf(w);
      float h=size*bend;
      if(h>.48f){
        oval(center.x,center.y,size,h,mix(red,cream,turn));
        for(int i=0;i<5;i++){
          float a=1.25664f*i-.4f;
          float dx=.48f*size*cosine(a),dy=.48f*h*sine(a);
          oval(center.x+dx,center.y+dy,.32f*size,.33f*h,mix(white,0xbf1e35,turn));
        }
        oval(center.x,center.y,.22f*size,.22f*h,0xffce65);
      }
    }
    void water(){
      for(auto &ring:s.rings)if(ring.life>0){
        if((ring.y+6)*S<first||(ring.y-6)*S>end)continue;
        // sqrtf(1-a*a) at the nine quarter steps, rounded to binary32.
        static constexpr float arc[]={0,.661437810f,.866025388f,.968245864f,1,
                                      .968245864f,.866025388f,.661437810f,0};
        float w=(1-ring.life)*19;
        for(int j=0;j<3;j++){
          float r=w-j*2.7f;
          if(r<=0)continue;
          float h=r*.24f;
          for(int q=0;q<2;q++){
            int k=q?-1:1;
            for(int i=0;i<8;i++){
              float a=(i-4)*.25f,b=a+.25f;
              float u=arc[i],v=arc[i+1];
              line(ring.x+r*a,ring.y+h*k*u,ring.x+r*b,ring.y+h*k*v,
                   .18f+.31f*ring.life,skyInk(0xffe093,0xffc481));
            }
          }
        }
      }
    }
    void sakura(){
      // Blossoms open along a stroke at fixed travel intervals, independent
      // of the sampling rate. The five scallops close as each bloom drifts off.
      for(auto &f:s.flowers)if(f.life>0){
        if((f.y+10)*S<first||(f.y-10)*S>end)continue;
        float radius=f.scale*fminf(1,fminf(7*(1-f.life),f.life*2));
        if(radius<.3f)continue;
        for(int i=0;i<5;i++){
          float a=f.angle+tau*i*.2f;
          float dx=cosine(a)*radius,dy=sine(a)*radius;
          float x=f.x+.61f*dx,y=f.y+.61f*dy;
          disk(x+.38f,y+.73f,radius*.44f,0x991735);
          disk(x+.13f*dy,y-.13f*dx,radius*.34f,skyInk(0xff4629,0xf53267));
          disk(x-.13f*dy,y+.13f*dx,radius*.34f,skyInk(0xff9875,0xff946c));
          line(f.x,f.y,x,y,.2f,0xffda8a);
        }
        disk(f.x,f.y,.31f*radius,0x8d112d);
        glint(f.x,f.y,.38f*radius,0xffed8e);
      }
      for(auto &p:s.petals)if(p.life>0){
        if((p.y+6)*S<first||(p.y-6)*S>end)continue;
        float r=p.r*fminf(1,p.life*3);
        float dx=r*cosine(p.angle),dy=r*sine(p.angle);
        float d=.34f+.38f*fabsf(cosine(1.76f*p.angle));
        P o={p.x-dx,p.y-dy},tip={p.x+.52f*dx,p.y+.52f*dy};
        P a={p.x-dy*d,p.y+dx*d},b={p.x+dy*d,p.y-dx*d};
        unsigned ink=skyInk(Paper::inks[p.ink][0],Paper::inks[p.ink][1]);
        triangle(o,a,tip,ink);triangle(o,b,tip,ink);
        disk(p.x+.4f*dx-dy*d*.44f,p.y+.4f*dy+dx*d*.44f,r*d*.69f,ink);
        disk(p.x+.43f*dx+dy*d*.38f,p.y+.43f*dy-dx*d*.38f,r*d*.73f,mix(ink,0xffecd0,.47f));
        line(o.x,o.y,tip.x,tip.y,.17f,0xffcc7d);
      }
    }
    static int limit(int x){return x<0?0:x>255?255:x;}
    // Add the channel masks separately so carries mark nonzero channels.
    // The complement applies the same test at the bright end of the scale.
    PAPERSUN_INLINE static unsigned grainStep(unsigned v){
      return ((((v&0xf81f)+0xf81f)>>5)&0x0801) | ((((v&0x07e0)+0x07e0)>>6)&0x0020);
    }
    PAPERSUN_SCAN void grain(){
      for(int j=first;j<end;j++){
        T *row=out+j*N;
        if(S==1){
          const auto *idx=Paper::grainIndex+2*(j%192);
          const auto *i=Paper::grainX+idx[0],*mid=Paper::grainX+idx[1],*stop=Paper::grainX+idx[2];
          const int darkCount=mid-i;
          for(int k=0;k<darkCount;k++){
            T &p=row[*i++];
            p=T(p-grainStep(p));
          }
          const int lightCount=stop-mid;
          for(int k=0;k<lightCount;k++){
            T &p=row[*i++];
            p=T(p+grainStep(~p));
          }
        }else{
          const auto &g=Paper::fibers[j%192];
          for(int x=0;x<N;x+=192){
            int n=N-x<192?N-x:192;
            for(int i=0;i<n;i++){
              int k=g[i];
              unsigned v=row[x+i];
              row[x+i]=rgba(limit(int(v&255)+k),limit(int((v>>8)&255)+k),limit(int((v>>16)&255)+k));
            }
          }
        }
      }
    }
#undef PAPERSUN_SCAN
#undef PAPERSUN_INLINE
    void draw(){
      sky();land();crane();sakura();grain();
    }
  };
  template<int Scale,typename Pixel> void paint(Pixel *out,int first,int end)const{
    Cut<Scale,Pixel>{out,first,end,*this}.draw();
  }
};
}
