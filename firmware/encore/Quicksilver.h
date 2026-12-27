#pragma once
#include "Encore.h"
#include "quicksilver/Mirror.h"

namespace Encore {
struct Quicksilver {
  struct Bead {float x,y,r,ir,fillet,r2,top,bottom;};
  Bead drops[80];
  static constexpr int bodies=12;
  struct Mass {float x,y,r,vx,vy;};
  Mass pool[bodies]={{98,100,43,0,0},{155,132,39,0,0},{108,166,29,0,0},
    {148,66,19,0,0},{58,149,17,0,0},{178,89,12,0,0},{198,159,11,0,0},
    {166,186,8,0,0},{81,49,12,0,0},{106,193,6,0,0},{44,87,7,0,0},{138,47,8,0,0}};
  int count=0,caught=-1,anchor=0;
  float spin=0,sn=0,cs=1,lean=0,clock=0,wave=2,hold=0,still=0,crown=0,energy=0;
  float magnetX=120,magnetY=120,flickX=0,flickY=0,startX=0,startY=0,moved=0;
  float guideX=0,guideY=0,sweep=0,orbit=0,whirl=0,rotor=0,orbitTime=0;
  static constexpr float tau=6.283185307f;
  static inline float clamp(float n,float low,float high){return n<low?low:n>high?high:n;}
  static inline float invLength(float squared){
#if defined(__XTENSA__) || defined(ENCORE_SOFT_SQRT)
    // The small core has multiply-add but no hardware square root. Two
    // refinements suffice for a sub-texel error even at grazing angles.
    uint32_t bits;__builtin_memcpy(&bits,&squared,sizeof bits);
    bits=0x5f375a86u-(bits>>1);
    float n;__builtin_memcpy(&n,&bits,sizeof bits);
    n*=1.5f-.5f*squared*n*n;
    return n*(1.5f-.5f*squared*n*n);
#else
    return 1.f/sqrtf(squared);
#endif
  }
  // A continuous sweep around the glass pulls the pool into a spinning
  // ring. A reversal cancels the partial sweep. Walking through the centre
  // or drawing a narrow zigzag should never excite the magnet.
  void circle(float x,float y){
    x-=120;y-=120;
    const float r=x*x+y*y,q=guideX*guideX+guideY*guideY;
    if(r>34*34&&r<122*122&&q>34*34&&q<122*122){
      const float cross=guideX*y-guideY*x,dot=x*guideX+y*guideY;
      if(dot<=0)sweep=0;
      else if(cross!=0){
        const float arc=atan2f(cross,dot);
        if(arc*sweep<0&&fabsf(arc)>.12f)sweep=0;
        sweep+=arc;
        if(fabsf(sweep)>4.32f){
          whirl=sweep>0?1:-1;
          orbitTime=3.25f;sweep=0;
          wave=0;startX=startY=120;
        }
      }
    }else sweep=0;
    guideX=x;guideY=y;
  }
  static float unit(float v){return clamp(v,0,1);}
  void add(float x,float y,float r){
    if(r>.18f&&count<80){
      float spread=sqrtf(r*r+49*r)+.01f;
      drops[count++]={x,y,r,1/r,fminf(23,r*.74f),r*r,y-spread,y+spread};
    }
  }
  // Catch the surface closest to the pointer, rather than the closest centre.
  // The brief pressure wave also moves the surrounding free drops.
  void press(float x,float y){
    float best=1e9f;
    magnetX=startX=x;magnetY=startY=y;
    guideX=x-120;guideY=y-120;sweep=0;
    // Re-grip the visible pool while the crown is still melting.
    const int prior=anchor;
    moved=flickX=flickY=hold=still=wave=0;
    for(int i=0;i<bodies;i++){
      Mass &p=pool[i];
      float dx=p.x-x,dy=p.y-y,d=sqrtf(1+dx*dx+dy*dy);
      float gap=d-p.r+.13f*(44-p.r);
      if(crown>.14f?i==prior:gap<best){best=gap;caught=anchor=i;}
      float impulse=117*unit(1-d/120)/d;
      p.vx+=dx*impulse;p.vy+=dy*impulse;
    }
  }
  void release(){
    Mass &p=pool[caught];
    float dx=p.x-120,dy=p.y-120;
    if(hold<.28f&&moved<12){
      float k=218/sqrtf(1+dx*dx+dy*dy);
      p.vx=-dy*k;p.vy=dx*k;
      wave=0;
    }else{
      p.vx=.65f*p.vx+.56f*flickX;p.vy=.65f*p.vy+.56f*flickY;
      for(int i=0;i<bodies;i++)if(i!=caught){
        Mass &q=pool[i];float x=q.x-p.x,y=q.y-p.y;
        float k=166*crown/sqrtf(4+x*x+y*y);
        q.vx+=x*k;q.vy+=y*k;
      }
    }
    caught=-1;still=0;
  }
  void integrate(float dt,const Input& in){
    // Surface tension, a moving magnetic field, and a soft collision solve.
    clock+=dt;
    if(clock>=200*tau)clock-=200*tau; // Phase rates are multiples of .005 rad/s.
    if(wave<2)wave+=dt;
    energy+=(in.beat-energy)*fminf(1,dt*(in.beat>energy?23:5));
    if(hold<1)hold+=dt;
    if(caught>=0){
      const float mx=in.x-magnetX,my=in.y-magnetY;
      const float blend=unit(dt*33);
      const float vx=fminf(480,fmaxf(-480,mx*33)),vy=fminf(480,fmaxf(-480,my*33));
      flickX+=(vx-flickX)*unit(dt*16);flickY+=(vy-flickY)*unit(dt*16);
      magnetX+=mx*blend;magnetY+=my*blend;
      moved=fmaxf(moved,fabsf(startX-in.x)+fabsf(startY-in.y));
      still=fabsf(mx)+fabsf(my)<4?unit(still+dt):0;
    }
    if(still>.30f)orbitTime=0;
    orbitTime=fmaxf(0,orbitTime-dt);
    orbit+=(unit(orbitTime*1.08f)-orbit)*unit(dt*6);
    if(orbit<.0001f&&!orbitTime)orbit=0;
    rotor+=whirl*orbit*dt*(2.25f+energy*1.5f);
    if(rotor>tau)rotor-=tau;
    if(rotor<-tau)rotor+=tau;
    crown+=(unit((still-.32f)*1.8f)-crown)*unit(dt*8);
    for(int i=0;i<bodies;i++){
      auto &p=pool[i];
      const float a=clock*(.42f+.08f*(i%3))+(i<3?2.09f*i+.6f:2.4f*i);
      float d=(i<3?27:74)+sinf(2*a+clock*.47f)*16;
      float u=120+cosf(a)*d+in.tiltX*63,v=120+sinf(a)*d+in.tiltY*63;
      float spring=4.7f,drag=2.4f;
      if(i==caught){
        u=magnetX;v=magnetY;spring=281;drag=24;
      }else if(orbit>0){
        const float angle=rotor+i*(tau/bodies);
        const float radius=72+6*sinf(3*angle-4*rotor)+energy*6;
        const float lead=angle+whirl*.21f;
        u+=(120+radius*cosf(lead)+in.tiltX*16-u)*orbit;
        v+=(120+radius*sinf(lead)+in.tiltY*16-v)*orbit;
        spring+=139*orbit;drag+=13*orbit;
      }else if(caught>=0){
        float angle=clock*.6f+i*2.4f;
        float radial=pool[caught].r+p.r+13+4*sinf(angle*5);
        float pull=.27f+.55f*crown;
        u+=(magnetX+cosf(angle)*radial-u)*pull;
        v+=(magnetY+sinf(angle)*radial-v)*pull;
        spring+=7*crown;
      }
      p.vx+=dt*((u-p.x)*spring-drag*p.vx+energy*(p.x-120)*7);
      p.vy+=dt*((v-p.y)*spring-drag*p.vy+energy*(p.y-120)*7);
      for(int j=0;j<i;j++){
        auto &q=pool[j];
        const float dx=p.x-q.x,dy=p.y-q.y,s=p.r+q.r;
        const float n=dx*dx+dy*dy+.1f;
        if(n>1.65f*s*s)continue;
        const float sep=sqrtf(n),over=.81f*s-sep;
        const float f=dt*(over>0?54*over:-.55f*fmaxf(0,1.27f*s-sep))*(1-.9f*orbit)/sep;
        const float k=i==caught?.05f:(j==caught?.95f:q.r/s);
        p.vx+=dx*f*k;p.vy+=dy*f*k;
        q.vx-=dx*f*(1-k);q.vy-=dy*f*(1-k);
      }
    }
    for(int i=0;i<bodies;i++){
      Mass &p=pool[i];
      p.x+=dt*p.vx;p.y+=dt*p.vy;
      float wall=117-p.r*.93f;
      if(i==anchor)wall+=(44-wall)*crown;
      const float dx=p.x-120,dy=p.y-120;
      if(dx*dx+dy*dy>wall*wall){
        const float inv=1/sqrtf(dx*dx+dy*dy),nx=dx*inv,ny=dy*inv;
        p.x=120+nx*wall;p.y=120+ny*wall;
        const float v=fmaxf(0,nx*p.vx+ny*p.vy)*1.68f;
        p.vx-=v*nx;p.vy-=v*ny;
      }
    }
  }
  void step(const Input& in){
    if(in.down&&caught<0)press(in.x,in.y);
    else if(in.down)circle(in.x,in.y);
    if(!in.down&&caught>=0)release();
    const int steps=1+int(fminf(.1f,in.dt)*115);
    for(int i=0;i<steps;i++)integrate(in.dt/steps,in);
    count=0;
    spin=.18f*sinf(clock*.69f)+.19f*in.tiltX+flickX*(caught>=0?.00034f:0.f)+.29f*orbit*whirl;
    sn=sinf(spin);cs=cosf(spin);
    lean=.08f*cosf(clock*.7f)+.16f*in.tiltY;
    // Holding the magnet still draws the small wells into one pool. Ease
    // their centres as well as their radii, so even a flick during release
    // retains the last silhouette.
    const Mass &heart=pool[anchor];
    const float hub=heart.r+(46-heart.r)*crown;
    for(int i=0;i<bodies;i++){
      const Mass &p=pool[i];
      float r=(i==anchor?hub:p.r*(1-crown))*(1+.08f*energy);
      if(orbit>0)r+=((19+3.6f*sinf(i*tau*.25f+rotor*3)+2*energy)-r)*orbit;
      add(p.x+(heart.x-p.x)*crown,p.y+(heart.y-p.y)*crown,r);
    }
    for(int k=0;k<24;k++){
      const float a=6.283185f*k*.618f+clock*(.17f+.025f*(k%5));
      const float d=92+14*sinf(k*7.1f+clock*.83f);
      const float r=1.35f+3.9f*(.5f+.5f*sinf(k*4.2f));
      const float pull=unit(hold*2)*(caught>=0?.36f:0);
      float x=120+(magnetX-120)*pull+(d-47*pull)*cosf(a);
      float y=120+(magnetY-120)*pull+(d-47*pull)*sinf(a);
      const float angle=6.283185f*k/24-clock*.4f;
      if(crown>0){
        const float halo=90+6*sinf(clock*2+k*1.57f);
        x+=(heart.x+halo*cosf(angle)-x)*crown;
        y+=(heart.y+halo*sinf(angle)-y)*crown;
      }
      if(orbit>0){
        const float arc=k*(tau/24)-rotor*.6f;
        const float band=k%2?104+5*sinf(arc*4):35+5*sinf(arc*4+rotor);
        x+=(120+band*cosf(arc)-x)*orbit;y+=(120+band*sinf(arc)-y)*orbit;
      }
      add(x,y,r+(k%2?6-r:2-r)*crown);
    }
    if(caught>=0){
      for(int k=1;k<=5;k++){
        const float f=.16f*k;
        add(heart.x+(magnetX-heart.x)*f,heart.y+(magnetY-heart.y)*f,
            heart.r*(.62f-.4f*f)*unit((fabsf(heart.x-magnetX)+fabsf(heart.y-magnetY))/heart.r));
      }
    }
    if(crown>.01f)for(int i=0;i<12;i++){
      const float a=6.2831853f*i/12+clock*.52f;
      const float arm=19+6*sinf(a*4+clock*2.8f)+4*energy;
      for(int j=0;j<3;j++){
        const float r=(14-j*4.2f)*crown;
        const float distance=hub+arm*(.42f*j+.04f)*crown;
        const float u=a+j*.044f;
        add(heart.x+cosf(u)*distance,heart.y+sinf(u)*distance,r);
      }
    }
  }
  static uint32_t mix(uint32_t a,uint32_t b,int w){
    const uint32_t m=0xff00ff;
    // A*256 + (B-A)*w. The red and blue lanes stay disjoint at every
    // final weight, and unsigned arithmetic keeps the low 32 bits exact.
    const uint32_t rb=a&m,g=(a>>8)&255;
    return (((rb<<8)+((b&m)-rb)*w)>>8&m) | (((g<<8)+(((b>>8)&255)-g)*w)&0xff00);
  }
  template<int scale> static uint32_t reflection(float u,float v){
    const int n=Foundry::side;
    if(scale==1){
      // Clamp integer texel coordinates after rounding. Reflective slopes are
      // finite and the end texels land exactly at U,V = +/-1.
      const int a=int((n-2)*(.5f+.5f*u)+.5f);
      const int b=int((n-2)*(.5f+.5f*v)+.5f);
      const int x=a<0?0:a>n-2?n-2:a;
      const int y=b<0?0:b>n-2?n-2:b;
      return Foundry::mirror[y*n+x];
    }
    float x=(n-2)*(.5f+.5f*clamp(u,-1,1));
    float y=(n-2)*(.5f+.5f*clamp(v,-1,1));
    const auto *at=Foundry::mirror+int(y)*n+int(x);
    int fx=int((x-int(x))*256),fy=int((y-int(y))*256);
    return mix(mix(at[0],at[1],fx),mix(at[n],at[n+1],fx),fy);
  }
  // Ramp entries are mix(0x0e0819,0xfa4510,k). Reuse the exact
  // integer colours under each moving highlight.
  static inline uint32_t copper(int index){
    static const uint32_t wall[241]={
      0x0e0819,0x0e0818,0x0f0818,0x100818,0x110818,0x120918,0x130918,0x140918,
      0x150918,0x160a18,0x170a18,0x180a18,0x190a18,0x190b18,0x1a0b18,0x1b0b18,
      0x1c0b18,0x1d0c18,0x1e0c18,0x1f0c18,0x200c18,0x210d18,0x220d18,0x230d18,
      0x240d18,0x250d18,0x250e18,0x260e18,0x270e18,0x280e17,0x290f17,0x2a0f17,
      0x2b0f17,0x2c0f17,0x2d1017,0x2e1017,0x2f1017,0x301017,0x311117,0x311117,
      0x321117,0x331117,0x341217,0x351217,0x361217,0x371217,0x381217,0x391317,
      0x3a1317,0x3b1317,0x3c1317,0x3d1417,0x3d1417,0x3e1417,0x3f1417,0x401517,
      0x411517,0x421516,0x431516,0x441616,0x451616,0x461616,0x471616,0x481716,
      0x491716,0x491716,0x4a1716,0x4b1716,0x4c1816,0x4d1816,0x4e1816,0x4f1816,
      0x501916,0x511916,0x521916,0x531916,0x541a16,0x541a16,0x551a16,0x561a16,
      0x571b16,0x581b16,0x591b16,0x5a1b16,0x5b1c16,0x5c1c16,0x5d1c15,0x5e1c15,
      0x5f1c15,0x601d15,0x601d15,0x611d15,0x621d15,0x631e15,0x641e15,0x651e15,
      0x661e15,0x671f15,0x681f15,0x691f15,0x6a1f15,0x6b2015,0x6c2015,0x6c2015,
      0x6d2015,0x6e2115,0x6f2115,0x702115,0x712115,0x722115,0x732215,0x742215,
      0x752215,0x762215,0x772314,0x782314,0x782314,0x792314,0x7a2414,0x7b2414,
      0x7c2414,0x7d2414,0x7e2514,0x7f2514,0x802514,0x812514,0x822614,0x832614,
      0x842614,0x842614,0x852614,0x862714,0x872714,0x882714,0x892714,0x8a2814,
      0x8b2814,0x8c2814,0x8d2814,0x8e2914,0x8f2914,0x8f2914,0x902914,0x912a13,
      0x922a13,0x932a13,0x942a13,0x952b13,0x962b13,0x972b13,0x982b13,0x992b13,
      0x9a2c13,0x9b2c13,0x9b2c13,0x9c2c13,0x9d2d13,0x9e2d13,0x9f2d13,0xa02d13,
      0xa12e13,0xa22e13,0xa32e13,0xa42e13,0xa52f13,0xa62f13,0xa72f13,0xa72f13,
      0xa83013,0xa93013,0xaa3013,0xab3012,0xac3012,0xad3112,0xae3112,0xaf3112,
      0xb03112,0xb13212,0xb23212,0xb33212,0xb33212,0xb43312,0xb53312,0xb63312,
      0xb73312,0xb83412,0xb93412,0xba3412,0xbb3412,0xbc3512,0xbd3512,0xbe3512,
      0xbf3512,0xbf3512,0xc03612,0xc13612,0xc23612,0xc33612,0xc43712,0xc53712,
      0xc63711,0xc73711,0xc83811,0xc93811,0xca3811,0xca3811,0xcb3911,0xcc3911,
      0xcd3911,0xce3911,0xcf3a11,0xd03a11,0xd13a11,0xd23a11,0xd33a11,0xd43b11,
      0xd53b11,0xd63b11,0xd63b11,0xd73c11,0xd83c11,0xd93c11,0xda3c11,0xdb3d11,
      0xdc3d11,0xdd3d11,0xde3d11,0xdf3e11,0xe03e10,0xe13e10,0xe23e10,0xe23f10,
      0xe33f10,0xe43f10,0xe53f10,0xe63f10,0xe74010,0xe84010,0xe94010,0xea4010,
      0xeb4110};
    return wall[index];
  }

  template<int scale,typename Pixel>
#if defined(__XTENSA__) && defined(__GNUC__) && !defined(__clang__)
  // Keep the small hot loops and colour blends together when the firmware
  // is built for size. The integrator keeps its existing build flags.
  __attribute__((optimize("O2")))
#endif
  void paint(Pixel *out,int first,int end) const{
    constexpr int n=240*scale;
    constexpr float unit=1.f/scale;
    struct Surface {float value,nx,ny,ir;};
#if defined(__XTENSA__) || defined(ENCORE_LCD_COLUMNS)
    // Each worker owns its scratch. Splitting the LCD scanline leaves room
    // on the task stack for the caller without sharing any scanline state.
    constexpr int columns=scale==1?128:n;
#else
    constexpr int columns=n;
#endif
    Surface row[columns];
    const float reach=7+145*wave;
    const float waveRadius=reach*reach,waveWidth=1/(reach*14);
    const float amplitude=1-.625f*wave;
    const float cobalt=orbit*.89f;
    for(int j=first;j<end;j++){
      const float y=(j+.5f)*unit;
      // Exact first LCD sample inside the glass for the upper 120
      // scanlines. The lower half is reflected. The HD grids keep the
      // continuous circle test at the rim.
      static const uint8_t curve[120]={
        109,101,96,91,87,84,81,78,76,73,71,69,67,65,63,61,59,58,56,54,53,51,50,49,
        47,46,45,44,42,41,40,39,38,37,36,35,34,33,32,31,30,29,28,28,27,26,25,24,
        24,23,22,21,21,20,19,19,18,18,17,16,16,15,15,14,14,13,13,12,12,11,11,10,
        10,9,9,9,8,8,7,7,7,6,6,6,5,5,5,4,4,4,4,3,3,3,3,3,
        2,2,2,2,2,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0};
      const int margin=scale==1?curve[j<120?j:239-j]:0;
      for(int i=0;i<margin;i++)out[j*n+i]=out[j*n+n-1-i]=0;
      for(int lo=margin;lo<n-margin;lo+=columns){
        const int hi=lo+columns<n-margin?lo+columns:n-margin;
        // Heights only rise. A fresh pixel needs no normal until a bead
        // replaces it or starts a partial blend against the dry surface.
        for(int i=lo;i<hi;i++)row[i-lo].value=-40;
        for(int k=0;k<count;k++){
          const Bead &p=drops[k];
          if(y<p.top || y>p.bottom)continue;
          float dy=y-p.y,ir=p.ir;
          float reach=p.r2-dy*dy+49*p.r;
          if(reach<0)continue;
          float half=reach*invLength(reach+.000001f);
          int left=int((p.x-half)*scale),right=int((p.x+half)*scale+1);
          if(left<lo)left=lo;
          if(right>hi)right=hi;
          const float h=(p.r2-dy*dy)*(.5f*ir),w=p.fillet,px=p.x;
          for(int i=left;i<right;i++){
            Surface &s=row[i-lo];
            float dx=(i+.5f)*unit-px,d=h-.5f*ir*dx*dx;
            if(d>=s.value+w)s={d,dx*ir,dy*ir,ir};
            else if(d>s.value-w){
              if(s.value==-40){s.nx=s.ny=0;s.ir=1;}
              float t=.5f+.5f*(d-s.value)/w;
              s.value+=t*t*w;s.nx+=t*(dx*ir-s.nx);s.ny+=t*(dy*ir-s.ny);s.ir+=t*(ir-s.ir);
            }
          }
        }
        const float dy=y-120;
        const float b=dy+120-startY;
        const float crownLevel=crown,slope=lean,sine=sn,cosine=cs;
        const float ySquared=dy*dy;
        // Beyond this row the entire echo clamps to zero. Allow a unit
        // of squared-distance slack for roundoff at the edge of the ring.
        const bool ripple=wave<1.6f && b*b<=waveRadius+reach*14+1;
        for(int i=lo;i<hi;i++){
          const Surface &s=row[i-lo];
          const float dx=scale==1?float(i)-119.5f:(i+.5f)*unit-120,r=dx*dx+ySquared;
          auto &pix=out[j*n+i];
          if(scale!=1 && r>14400){pix=Pixel(0xff000000u);continue;}
          uint32_t c;
          float echo=0;
          if(ripple){
            const float a=(scale==1?float(i)+.5f:dx+120)-startX;
            const float ring=a*a+b*b;
            const float radial=1-fabsf(ring-waveRadius)*waveWidth;
            if(radial>0)echo=radial*amplitude;
          }
          if(s.value>=0){
            // At an isolated bead the gradient is already a unit vector. Only
            // the neck between wells needs renormalising.
            const float height=2*s.value*s.ir;
            const float len2=s.nx*s.nx+s.ny*s.ny+height;
            const float z=fabsf(len2-1)<.001f?1:invLength(len2>.001f?len2:.001f);
            const float ny=(s.ny*cosine-s.nx*sine)*z;
            c=reflection<scale>((s.nx*cosine+s.ny*sine)*z,ny+height*slope-.075f*echo);
            if(s.value<.68f)c=mix(c,0xffd5a0,int((.68f-s.value)*91));
          }else{
            const float line=dx*.63f+dy-18;
            const float lamp=1-line*line*.000064f-r*.000045f;
            const float fire=lamp>0?lamp:0;
            const float hot=fire*fire;
            c=copper(int(hot*240));
            if(crownLevel>.005f)c=mix(c,0x163eff,int(crownLevel*(26+fire*130)));
            if(cobalt>0){
              const float light=1-fabsf(r-4410)*.00019f;
              const float glow=light>0?light:0;
              c=mix(c,0x127dd6,int(cobalt*(23+glow*glow*171)));
            }
            if(echo>0)c=mix(c,0xffaf47,int(echo*echo*95));
            if(s.value>-14){
              c=mix(c,0x100716,int((14+s.value)*16));
              if(s.value>-2.2f){
                c=mix(c,0xff7419,int((2.2f+s.value)*42));
                if(s.value>-.6f)c=mix(c,0xffdfab,int((.6f+s.value)*164));
              }
            }
          }
          pix=scale==1?uint16_t(((c>>8)&0xf800)|((c>>5)&0x7e0)|((c>>3)&31)):rgba(c>>16,c>>8&255,c&255);
        }
      }
    }
  }
};
}
