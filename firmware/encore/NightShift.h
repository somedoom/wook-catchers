#pragma once
#include "Encore.h"
#include "nightshift/Atlas.h"
#include "nightshift/World.h"
#include "nightshift/Transit.h"
#include "nightshift/Dragon.h"

namespace Encore {
struct NightShift : NightArt::Transit {
  // The nearest wall crosses several LCD strips. Reuse the same fixed
  // point texture interval instead of dividing again in each worker.
  float frontStep[planStrips?240:1];
  NightArt::Dragon dragon;
  void step(const Input& i){
    uint32_t prev=junctions;
    float held=charge;
    drive(i);camera();city();populate();
    dragon.follow(*this,junctions!=prev,clamp(i.dt,0,.1f),held);
    if(planStrips){
      for(int x=0;x<240;x++){
        skyline[x]=sky(x+.5f);
        const auto& face=rays[x].wall[0];
        frontStep[x]=face.zoom>0?65536.f*128/(face.zoom*face.height):0;
      }
      planRails();planLights();
    }
    const float target=chain<2?0:chain==2?.62f:1;
    vanes+=clamp(target-vanes,-i.dt*2.8f,i.dt*2.35f);
    wakeFast+=(px-wakeFast)*clamp(i.dt*12,0,1);
    wakeSlow+=(wakeFast-wakeSlow)*clamp(i.dt*6,0,1);
    seatRacer();
  }
  // A monotone atan approximation avoids 240 library calls on the LCD.
  static float azimuth(float x){
    float u=fabsf(x),v=u>1?1/u:u;
    float z=v*v;
    float a=v*(.999866f+z*(-.3302995f+z*(.180141f+z*(-.085133f+z*.0208351f))));
    if(u>1)a=1.570796327f-a;
    return x<0?-a:a;
  }
  Sky sky(float xf) const{
    using namespace NightArt;
    const float phi=wrap((azimuth((xf-120)/focal)+yaw)*224.09016f+176,1408);
    const int sx=minI(1407,maxI(0,int(phi)));
    const uint16_t air=tint(0xa1b0,tones[26*256+haze[208*1408+sx]],12);
    return {horizon+bank(xf),uint16_t(sx),air};
  }
  template<int S,typename P>
  void avenue(NightArt::Surface<S,P> d) const{
    using namespace NightArt;
    enum {W=240*S};
    for(int x=0;x<W;x++){
      int first=d.first,end=d.end;
      d.trim(x,first,end);
      if(first>=end)continue;
      const Sky col=S==1&&planStrips?skyline[x]:sky((x+.5f)/S);
      const float hz=col.hz;
      const int sx=col.sx;
      // At 1x, advancing one row advances two sky texels. The first
      // sample lands at floor(244 - 2*hz) = 244 - ceil(2*hz).
      const int whole=int(hz*2),level=whole+(whole<hz*2);
      const uint16_t air=col.air;
      const int cell=S==1?x*oversample+oversample/2:int((x+.5f)*oversample/S);
      const Sample *s=rays[cell].wall;
      int skyTop=end, mirrorBottom=first;
      for(int k=0;k<3&&s[k].zoom>0;k++){
        float h=s[k].zoom*s[k].height;
        float base=hz+s[k].zoom*cam;
        int ceilY=int((hz-s[k].top)*S+.5f),baseY=int(base*S+.5f);
        int mirrorY=int((base+h)*S+.5f);
        int y0=maxI(first,ceilY),y1=minI(skyTop,baseY);
        const int low=maxI(first,k==0?baseY:mirrorBottom);
        const int high=minI(end,mirrorY);
        skyTop=minI(skyTop,ceilY);
        mirrorBottom=maxI(mirrorY,mirrorBottom);
        if(y0>=y1&&low>=high){
          if(skyTop<=first&&mirrorBottom>=end)break;
          continue;
        }
        const int slot=s[k].u;
        const float step=S==1&&planStrips&&k==0?frontStep[x]:65536.f*128/(h*S);
        // Both workers advance the same integer phase from the global
        // roofline. Restarting floating-point UVs at a strip edge shimmers.
        const int delta=int(step);
        if(y0<y1){
          const uint16_t *tex=glass+slot;
          unsigned hazeLevel=unsigned(clamp(14.f-5*s[k].zoom,0,13));
          int v=int((ceilY+.5f-(hz-s[k].top)*S)*step)+(y0-ceilY)*delta;
          if(hazeLevel==0){
            for(int y=y0;y<y1;y++,v+=delta){
              d.out[y*W+x]=color<P>(tex[((v>>16)&127)*64]);
            }
          }else{
            const uint16_t mist=dim(air,hazeLevel);
            for(int y=y0;y<y1;y++,v+=delta){
              d.out[y*W+x]=color<P>(uint16_t(dim(tex[((v>>16)&127)*64],32-hazeLevel)+mist));
            }
          }
        }
        if(low<high){
          const uint16_t *face=glass+(slot&~63);
          int vv=int(((base+h)*S-baseY-.5f)*step)-(low-baseY)*delta;
          int glow=maxI(5,int(16-s[k].zoom*.57f));
          for(int y=low;y<high;y++,vv-=delta){
            const auto ripple=waves[y/S];
            int u=(slot+ripple.offset)&63;
            d.out[y*W+x]=color<P>(dim(face[u+((vv>>16)&127)*64],glow-2+ripple.gloss));
          }
        }
        if(skyTop<=first&&mirrorBottom>=end)break;
      }
      int skyEnd=minI(skyTop,int(hz*S+.5f));
      for(int y=first;y<skyEnd;y++){
        int sy=maxI(0,minI(243,S==1?244+2*y-level:int(243+((y+.5f)/S-hz)*2)));
        d.out[y*W+x]=color<P>(tones[(sy>>3)*256+haze[sy*1408+sx]]);
      }
      if(!s[0].zoom)mirrorBottom=int(hz*S+.5f);
      for(int y=maxI(first,mirrorBottom);y<end;y++){
        int yy=S==1?1+2*y-level:int(((y+.5f)/S-hz)*2);
        const auto ripple=waves[y/S];
        int u=maxI(0,minI(1407,sx+ripple.offset));
        int strength=maxI(3,24-yy/8)+ripple.gloss;
        int sy=maxI(0,minI(243,243-yy));
        d.out[y*W+x]=color<P>(dim(tones[256*(sy>>3)+haze[sy*1408+u]],strength));
      }
    }
  }

  enum Lane:uint8_t { Side,Edge,Route,Choice };
  struct Dash {
    Spot a,b;
    Lane lane;
    uint8_t first,end;
    float width() const{
      return lane==Edge?.057f:lane==Side?.029f:.023f;
    }
    float size() const{return NightArt::lesser(28,(a.q+b.q)*.5f);}
    template<typename D> void paint(D d) const{
      const float q=size(),w=width();
      const uint32_t ink=lane==Edge?0xff7821:lane==Side?0xff155d:lane==Choice?0xffac37:0x16acff;
      float strength=lane==Edge?202:lane==Side?176:lane==Choice?275:180;
      strength*=clamp((q-.58f)*1.76f,0,1);
      // Share one projection and depth test for the glow and centreline.
      d.line(a.x,a.y,b.x,b.y,.17f+w*q*4,ink,strength*.19f,
             a.q,b.q,false,.11f+w*q,strength);
    }
  };
  // A road is projected once for the LCD. Preserve drawing order and
  // replay just the dashes intersecting each strip. If a long view ever
  // exceeds this budget the direct path still paints every segment.
  enum { maxDashes=planStrips?160:1 };
  Dash dashes[maxDashes];
  int dashCount=0;
  void planRails(){
    dashCount=0;
    routes([&](Dash d){
      if(dashCount>maxDashes||d.size()<=.58f)return;
      const float pad=1.7f+d.width()*d.size()*4;
      int left=maxI(0,int(NightArt::lesser(d.a.x,d.b.x)-pad));
      int right=minI(240,int(NightArt::greater(d.a.x,d.b.x)+pad+1));
      int first=maxI(0,int(NightArt::lesser(d.a.y,d.b.y)-pad));
      int end=minI(240,int(NightArt::greater(d.a.y,d.b.y)+pad+1));
      if(first>=end)return;
      // Reject only when the closest building is in front of the entire
      // segment and covers its highest sample, including the glow.
      float nearest=NightArt::greater(d.a.q,d.b.q)+.03f;
      for(int x=left;x<right;x++){
        const auto &wall=rays[x].wall[0];
        if(wall.zoom>nearest&&wall.top>skyline[x].hz-first)continue;
        d.first=uint8_t(first);d.end=uint8_t(end);
        if(dashCount<maxDashes)dashes[dashCount]=d;
        ++dashCount;
        break;
      }
    });
  }
  template<typename Emit> void track(Emit emit,Point a,Point b,float h,Lane lane) const{
    if(a.z<1&&b.z<1)return;
    if(a.z<1){a.x+=(b.x-a.x)*((1-a.z)/(b.z-a.z));a.z=1;}
    if(b.z<1){b.x+=(a.x-b.x)*((1-b.z)/(a.z-b.z));b.z=1;}
    Spot l=project(a,h),r=project(b,h);
    l.y+=bank(l.x);r.y+=bank(r.x);
    if(NightArt::greater(l.x,r.x)<-8||NightArt::lesser(l.x,r.x)>248||NightArt::lesser(l.y,r.y)>248)return;
    emit(Dash{l,r,lane,0,240});
  }
  Point route(float z,float w) const{
    float fx=east(heading),fy=south(heading);
    float along=z,across=w;
    if(nextTurn&&z>street-radius){
      float angle=clamp((z-street+radius)*(.5f/radius),0,1)*1.570796327f;
      float r=radius-nextTurn*w;
      along=street-radius+sinf(angle)*r;
      across=nextTurn*(radius-cosf(angle)*r+NightArt::greater(0,z-street-radius));
    }else if(lastTurn&&z<radius){
      float angle=clamp((radius-z)*(.5f/radius),0,1)*1.570796327f;
      float r=radius-lastTurn*w;
      along=radius-sinf(angle)*r;
      across=lastTurn*(radius-cosf(angle)*r);
    }
    return view(fx*along-fy*across,fy*along+fx*across);
  }
  template<typename D> void road(D d) const{
    if(planStrips&&D::W==240&&dashCount<=maxDashes){
      for(int j=0;j<dashCount;j++){
        const auto &dash=dashes[j];
        if(dash.first<d.end&&dash.end>d.first)dash.paint(d);
      }
    }else routes([&](const Dash& dash){dash.paint(d);});
  }
  template<typename Emit> void routes(Emit emit) const{
    for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){
      float x=street*i,y=street*j;
      for(int k=0;k<2;k++){
        float ax=k?1:0,ay=k?0:1;
        if(fabsf((x-cx)*ay-(y-cy)*ax)>108)continue;
        Point a=view(x+48*ax,y+48*ay);
        if(a.z<-38||a.z>148)continue;
        for(int s=-1;s<=1;s+=2){
          for(int n=0;n<2;n++){
            float shift=s*(n?9.7f:6.35f);
            float bx=x+ay*shift,by=y-ax*shift;
            for(int m=0;m<6;m++){
              float z=12+m*12;
              track(emit,view(bx+z*ax,by+z*ay),view(bx+(z+11.4f)*ax,by+(z+11.4f)*ay),0,n?Edge:Side);
            }
          }
        }
      }
    }
    // Twin moving guide rails actually bend into the selected street.
    for(int sign=-1;sign<=1;sign+=2){
      float z=distance-wrap(distance+wind*4,6);
      for(int i=0;i<24;i++,z+=6){
        const float w=sign*2.3f;
        bool selected=(z<radius&&lastTurn?lastTurn:nextTurn)==sign;
        track(emit,route(z,w),route(z+5.35f,w),.03f,selected?Choice:Route);
      }
    }
  }

  // Reuse the same temporal phases in all ten LCD strips. The rain
  // cannot exceed 188 drops, with rain and boost both at their maximum.
  struct Vector {float x,y;};
  struct Drop {float phase,stretch,y;};
  Vector cogA[planStrips?24:1],cogB[planStrips?24:1];
  Vector burst[planStrips?28:1],thrust[planStrips?30:1];
  Vector wingArc[planStrips?14:1];
  // Cull before the row workers run. A compact record preserves the
  // random sequence number and drawing order of each remaining streak.
  struct Rain {float phase,stretch;uint8_t index,first,end;};
  Rain weather[planStrips?188:1];
  uint8_t rainCount=0;
  bool fixed=false;
  static Vector headingOf(float a){return {cosf(a),sinf(a)};}
  static Vector jet(int k){return headingOf((mix32(k*3511)&1023)*.00613592f);}
  static Vector wingDirection(float charge,int side,int j){
    return headingOf(side*(2.21f-j*(1.f/7)*charge*1.97f));
  }
  float rainY(unsigned key,float r,float phase) const{
    return horizon+(int(key>>23)-256)*.45f*r+phase*14;
  }
  Drop falling(unsigned key) const{
    float phase=wrap(wind*(.12f+.01f*(key&15))+.001f*((key>>4)%999),1);
    const float r=1/(1.9f-phase*1.66f);
    return {phase,r,rainY(key,r,phase)};
  }
  float intensity() const{return .37f+.85f*rain+boost*.68f;}
  void planLights(){
    if(distance<=54){
      for(int k=0;k<24;k++){
        float angle=k*.2617994f-t*.42f;
        cogA[k]=headingOf(angle);cogB[k]=headingOf(angle+.265f);
      }
    }
    if(lightning>0)for(int k=0;k<28;k++)burst[k]=headingOf(k*.2243995f+(1-lightning)*.62f);
    if(!fixed){
      for(int k=0;k<30;k++)thrust[k]=jet(k);
      fixed=true;
    }
    if(charge>0)for(int j=1;j<=7;j++){
      wingArc[j-1]=wingDirection(charge,-1,j);wingArc[j+6]=wingDirection(charge,1,j);
    }
    const int drops=48+int(intensity()*74);
    rainCount=0;
    for(int k=0;k<drops;k++){
      const auto key=mix32(k*9241u);
      const Drop drop=falling(key);
      if(drop.y<-5||drop.y>245)continue;
      const float x=(120-45*turn)+(int((key>>14)&255)-128)*drop.stretch;
      if(x<-5||x>245)continue;
      const float span=.018f+.082f*boost+.012f*drop.stretch;
      const float tip=drop.y+(drop.y-horizon)*span+1.2f;
      int first=maxI(0,int(NightArt::lesser(drop.y,tip)-2));
      int end=minI(240,int(NightArt::greater(drop.y,tip)+3));
      if(first>=end)continue;
      weather[rainCount++]={drop.phase,drop.stretch,uint8_t(k),uint8_t(first),uint8_t(end)};
    }
  }
  template<typename Surface> void gateRing(Surface d) const{
    if(distance>54)return;
    Point a=view(east(heading)*55-south(heading)*gateX,south(heading)*55+east(heading)*gateX);
    if(a.z<1)return;
    Spot g=project(a,3.2f);
    g.y+=bank(g.x);
    float r=g.q*2.13f;
    float w=clamp(r*.031f,.25f,2);
    bool aligned=fabsf(steer*5-gateX)<1.7f;
    uint32_t glow=aligned?0xffde54:0x19f9fe;
    cog(d,g.x,g.y,r,t*.42f,g.q,true);
    for(int k=0;k<24;k++){
      float angle=k*.2617994f-t*.42f;
      const Vector u=planStrips?cogA[k]:headingOf(angle);
      const Vector v=planStrips?cogB[k]:headingOf(angle+.265f);
      float x=g.x+r*.63f*u.x,y=g.y+r*.63f*u.y;
      d.line(x,y,g.x+r*.63f*v.x,g.y+r*.63f*v.y,w,glow,240,g.q,g.q);
      if(k%4==0){
        d.flare(x,y,1+w*3,1+w*3,glow,277,g.q);
        d.flare(x,y,2+w*10,2+w*10,glow,137,g.q);
      }
    }
    float k=wrap(1+t*.5f,1);
    d.flare(g.x,g.y,r*(.3f+k),r*(.3f+k),glow,aligned?99:48);
    d.flare(g.x,2*horizon+bank(g.x)*2-g.y+cam*g.q*2,r*.48f,r*1.7f,glow,104);
  }
  template<typename Surface> void shower(Surface d) const{
    float strength=intensity();
    float center=120-45*turn;
    int drops=planStrips?rainCount:48+int(strength*74);
    for(int k=0;k<drops;k++){
      float phase,r,y;
      uint32_t key;
      if(planStrips){
        const Rain& drop=weather[k];
        if(d.end<=drop.first*(Surface::W/240)||d.first>=drop.end*(Surface::W/240))continue;
        key=mix32(drop.index*9241u);
        phase=drop.phase;r=drop.stretch;
        y=rainY(key,r,phase);
      }else{
        key=mix32(k*9241u);
        const Drop drop=falling(key);
        phase=drop.phase;r=drop.stretch;y=drop.y;
        if(y<-5||y>245||d.outside(y-24,y+24))continue;
      }
      const float span=.018f+.082f*boost+.012f*r;
      const float tip=y+(y-horizon)*span+1.2f;
      if(!planStrips&&d.outside(NightArt::lesser(y,tip)-2,NightArt::greater(y,tip)+2))continue;
      const float x=center+(int((key>>14)&255)-128)*r;
      if(x<-5||x>245)continue;
      d.line(x,y,x+(x-center)*span,tip,.13f+.05f*r,
             key&4?0x7fcafa:0x96cfff,(16+28*phase)*strength);
    }
    // A caught wheel throws its teeth into a widening arc. The sparks
    // move away from the ship and merge with the accelerated rain.
    if(lightning>0){
      float age=1-lightning,r=12+age*113;
      float x=px+(120-px)*age,y=py-12-24*age;
      for(int k=0;k<28;k++){
        float angle=k*.2243995f+age*.62f;
        const Vector dir=planStrips?burst[k]:headingOf(angle);
        float cs=dir.x,sn=dir.y;
        float x0=x+r*cs,y0=y+r*.82f*sn;
        float ray=4+age*float(mix32(k*731u)&23);
        uint32_t ink=k%4==0?0x51ffff:0xffad38;
        d.line(x0,y0,x0+ray*cs,y0+ray*sn,.28f+lightning*.53f,ink,lightning*247);
        d.flare(x0,y0,5,5,ink,lightning*91);
      }
    }
    if(boost>.01f||lightning>.01f){
      float tone=boost+lightning;
      for(int k=0;k<30;k++){
        uint32_t key=mix32(k*3511);
        const Vector dir=planStrips?thrust[k]:jet(k);
        float a=dir.x,b=dir.y;
        float p=wrap(wind*.65f+((key>>10)&127)/128.f,1);
        float r=67+p*57;
        float y=horizon+r*b;
        if(d.outside(y-22,y+22))continue;
        d.line(center+r*a,y,center+(r+20)*a,horizon+(r+20)*b,.45f,
               k%3?0x44bfff:0xfa278f,tone*p*116);
      }
    }
  }
  // The second consecutive gate opens the brass feathers. The third
  // spreads them fully. Keep the last angle during a miss and fold inward.
  // Each spar pivots from the same point, behind the engine cowling.
  float vanes=0;
  struct Spread {
    float span,high,flex;
    explicit Spread(const NightShift& n){
      span=n.vanes*(2-n.vanes);
      high=clamp((n.vanes-.62f)/.38f,0,1);
      flex=high*(1+.16f*n.beat-.34f*n.charge);
    }
    float length(int j) const{return 6+(22-3*j+6*high)*span;}
    float rise(int j) const{return (-10+8*j)*span-(11-4*j)*flex;}
  };
  // During a low bank the outside wing can disappear behind the bezel.
  // Move only the drawing origin, after the flight and wake have advanced.
  void seatRacer(){
    const float x=px-120,y=py-120,r2=x*x+y*y;
    const bool open=vanes>.05f;
    if(r2<(open?56*56:89*89))return;
    // Transform the centre offset into ship space. Symmetry lets us test
    // just the outboard side against the same disc at any bank angle.
    const float lean=roll*.31f+turn*.34f;
    const float c=1.f/sqrtf(1+lean*lean),s=lean*c;
    const float a=fabsf(x*c+y*s),b=y*c-x*s;
    float inset=0;
    auto protect=[&](float u,float v){
      const float w=a+u,h=b+v;
      float excess=w*w+h*h-119.5f*119.5f;
      // Round the transition over two pixels either side of the limit.
      if(excess<=-476)return;
      if(excess<476)excess=(excess+476)*(excess+476)*(1.f/(4*476));
      // Solve |(1-inset) * centre + tip| = radius.
      const float dot=a*w+b*h;
      inset=NightArt::greater(inset,excess/(dot+sqrtf(dot*dot-r2*excess)));
    };
    if(r2>=89*89){
      // Outermost vertices of the opaque 160 x 76 hull at 2.8 texels/px.
      protect(27.55f,-1);protect(24,6.15f);protect(10.1f,11.15f);
    }
    if(open){
      const Spread shape(*this);
      for(int j=0;j<3;j++){
        const float u=shape.length(j),v=shape.rise(j);
        const float k=1.f/sqrtf(u*u+v*v),ox=-v*k,oy=u*k;
        // The 88 x 20 inlay tapers from the wide shoulder to an offset
        // point. Include both corners of the tip and the trailing edge.
        protect(17+u-3.73f*ox,-3+v-3.73f*oy);
        protect(17+u-1.90f*ox,-3+v-1.90f*oy);
        protect(17+.80f*u+3.4f*ox,-3+.80f*v+3.4f*oy);
      }
    }
    px-=x*inset;py-=y*inset;
  }

  template<int S,typename P> void deploy(NightArt::Surface<S,P> d,float c,float s) const{
    using namespace NightArt;
    if(vanes<=.05f || d.first>(py+46)*S)return;
    static const uint16_t metalInlay[3][12]={
      {0,0x0845,0x18cd,0x4906,0x89e5,0xc346,0xece9,0xfeaf,0xfffb,0x11f4,0x04fe,0x37ff},
      {0,0x0845,0x18cd,0x4906,0x89e5,0xc346,0xece9,0xfeaf,0xfffb,0x6873,0xb27f,0xe51f},
      {0,0x0845,0x18cd,0x4906,0x89e5,0xc346,0xece9,0xfeaf,0xfffb,0xa88b,0xf916,0xfbea}
    };
    const Spread shape(*this);
    const float span=shape.span;
    const float flow=charge+.56f*flourish;
    for(int side=-1;side<=1;side+=2){
      const float hx=px+side*c*17+s*3,hy=py+side*s*17-c*3;
      if(d.first>(hy+35)*S || d.end<(hy-48)*S)continue;
      for(int j=2;j>=0;j--){
        const float u=side*shape.length(j),v=shape.rise(j);
        const float dx=c*u-s*v,dy=s*u+c*v;
        const uint32_t ink=j==0?0x19fff8:j==1?0xc940ff:0xff3377;
        d.flare(hx+dx*.87f,hy+dy*.87f,6+flow*4,4+flow*2,ink,(94+flow*155)*span);
        d.flare(hx+dx,hy+dy,2.7f,2,ink,187*span);
        const int first=d.top(hy+lesser(dy,0)-5);
        const int last=d.top(hy+greater(dy,0)+6);
        if(last<=first)continue;
        const int l=d.left(hx+lesser(dx,0)-5);
        const int r=d.left(hx+greater(dx,0)+6);
        if(r<=l)continue;
        // Project onto and across the spar. Restart from absolute rows so
        // the two workers read the same 88 by 20 texture at their seam.
        const float iv=1/(dx*dx+dy*dy);
        const float xdir=dx*iv*88,ydir=dy*iv*88;
        const float k=side*sqrtf(iv)*2.7f;
        const int du=int(xdir*(65536.f/S)),dv=int(-dy*k*(65536.f/S));
        const uint16_t *palette=metalInlay[j];
        for(int y=first;y<last;y++){
          const float x0=(l+.5f)/S-hx,y0=(y+.5f)/S-hy;
          int tx=int((x0*xdir+y0*ydir)*65536);
          int ty=int(((y0*dx-x0*dy)*k+10)*65536);
          for(int x=l;x<r;x++,tx+=du,ty+=dv){
            if(unsigned(tx)>=88u*65536||unsigned(ty)>=20u*65536)continue;
            const int uv=(ty>>16)*44+(tx>>17);
            const unsigned index=(feather[uv]>>(((tx>>16)&1)*4))&15;
            if(index)d.out[y*240*S+x]=color<P>(palette[index]);
          }
        }
      }
    }
  }
  template<int S,typename P> void racer(NightArt::Surface<S,P> d) const{
    using namespace NightArt;
    // A fully banked ship fits inside 36 px. The extra feathers can rise
    // above it. The exhaust extends down the screen below both shapes.
    if(d.end<=(py-(vanes>.05f?60:36))*S)return;
    const float lean=roll*.31f+turn*.34f;
    const float c=1.f/sqrtf(1+lean*lean),s=lean*c;
    const float flare=clamp(boost+.36f*charge+.18f*beat,0,1);
    const float strength=1+flare*.36f;
    const unsigned hot=unsigned(clamp(flourish*5,0,1)*32);
    const uint32_t steam=0xff0000u|((142+hot*45/32)<<8)|(148-hot*87/32);
    const unsigned ion=unsigned(clamp(boost*6,0,1)*32);
    const uint32_t flame=((255-ion*191/32)<<16)|((16+ion*36/32)<<8)|(84+ion*116/32);
    const float banked=(wakeFast-px)*.53f;
    // The two ribbons remember recent steering. They leave the engine
    // bells at the same bank angle as the ship, then curl into the wake.
    for(int side=-1;side<=1;side+=2){
      float x0=px+c*side*14-s*4, y0=py+c*4+s*side*14;
      for(int y=d.top(y0-1);y<d.end;y++){
        float z=(y+.5f)/S-y0;
        float p=clamp(.015f*z,0,1);
        float center=x0+z*(side*.217f-s*.54f)
                     +p*((1-p)*banked+p*(wakeSlow-px)*.34f);
        float width=(12+z*.085f+charge*3+beat*2)*strength;
        float gain=strength/(1+.00124f*z*z);
        // At gain <= 1.36, the outer tenth of the ribbon contributes
        // at most 4 to the lamp strength, zero in all RGB565 channels.
        const float reach=sizeof(P)==2?.90f:.96f;
        float edge=width*reach;
        int l=d.left(center-edge),r=d.left(center+edge+1);
        d.trim(y,l,r);
        float inv=1/(width*S);
        for(int x=l;x<r;x++){
          float a=fabsf((x+.5f-center*S)*inv);
          if(a>=reach)continue;
          float m=1-a,b=m*m;
          float power=gain*b;
          P& pixel=d.out[y*240*S+x];
          const unsigned hot=int(331*power),fog=int(342*b*power),jet=int(flare*304*b*b);
          if(sizeof(P)==2){
            // Quantise each lamp separately as in light(). All terms add
            // positive energy, so the three saturations can happen once.
            unsigned r=(pixel>>11)+((flame>>16)*hot>>11)+(255*fog>>11)+(20*jet>>11);
            unsigned g=((pixel>>5)&63)+(((flame>>8)&255)*hot>>10)+(((steam>>8)&255)*fog>>10)+(229*jet>>10);
            unsigned blue=(pixel&31)+((flame&255)*hot>>11)+((steam&255)*fog>>11)+(255*jet>>11);
            pixel=P((r>31?31:r)<<11|(g>63?63:g)<<5|(blue>31?31:blue));
          }else{
            pixel=light(pixel,flame,hot);
            pixel=light(pixel,steam,fog);
            if(flare>0)pixel=light(pixel,0x14e5ff,jet);
          }
        }
      }
      if(flare+flourish>.04f){
        for(int j=0;j<13;j++){
          uint32_t key=mix32(j*127u+side);
          float p=wrap(wind*.78f+(key&1023)/1024.f,1.f);
          float z=65*p;
          float xx=x0+z*(side*.217f-s*.54f)+p*((1-p)*banked+p*(wakeSlow-px)*.34f)
                   +(int((key>>16)&31)-15)*(.3f+p);
          d.line(xx,y0+z,xx+side*.55f,y0+z+1+boost*2,.27f,
                 j&1?0xffbb66:0x2ddafa,(1-p)*139*(flare+flourish));
        }
      }
    }
    deploy(d,c,s);
    if(d.first>(py+36)*S)return;
    // Rotate in local space so the cockpit keeps its proportions in a turn.
    // Bound the 160 x 76 texture at 2.8 texels/px, including truncation.
    const float halfX=lesser(33,29*c+14*fabsf(s)+.1f);
    const float halfY=lesser(26,14*c+29*fabsf(s)+.1f);
    for(int y=d.top(py-halfY);y<d.top(py+halfY+1);y++){
      float ay=(y+.5f)/S-py;
      int l=d.left(px-halfX),r=d.left(px+halfX+1);
      d.trim(y,l,r);
      for(int x=l;x<r;x++){
        float ax=(x+.5f)/S-px;
        int u=int(80+(c*ax+s*ay)*2.8f),v=int(38+(c*ay-s*ax)*2.8f);
        if(u>=0&&u<160&&v>=0&&v<76){
          uint16_t ink=racerInk[NightArt::racer[v*160+u]];
          if(ink)d.out[y*240*S+x]=color<P>(ink);
        }
      }
    }
    for(int side=-1;side<=1;side+=2){
      float x=px+c*side*14-s*4,y=py+c*4+s*side*14;
      d.flare(x,y,16+tap*7,10+tap*3,0x32eaff,flare*157+tap*195);
      d.flare(x,y,12+flare*5,5+charge*7,0xff3454,113+charge*52);
      d.flare(x,y,8+charge*7,2+charge*2,0xfedb84,134+flare*123);
      float wingX=px+side*c*23+s*5,wingY=py+side*s*23-c*5;
      uint32_t wing=charge>.92f?0xffc128:0x20eaff;
      d.flare(wingX,wingY,8+charge*7,6+charge*3,wing,32+charge*145+tap*120);
      d.flare(wingX,wingY,5,2,0xffeeaf,charge*278+tap*142);
      if(charge>0){
        float x1=wingX,y1=wingY;
        for(int j=1;j<=7;j++){
          float z=j*(1.f/7);
          const Vector dir=planStrips?wingArc[side<0?j-1:j+6]:wingDirection(charge,side,j);
          float dx=25*dir.y,dy=6-14*dir.x;
          float x2=px+c*dx+s*dy,y2=py+s*dx-c*dy;
          d.line(x1,y1,x2,y2,.34f,wing,charge*(118+72*z));
          x1=x2;y1=y2;
        }
      }
    }
  }
  template<int S,typename P> void paint(P *out,int first,int end) const{
    NightArt::Surface<S,P> d={out,first,end,this};
    avenue(d);road(d);traffic(d);dragon.visit(d);gateRing(d);shower(d);racer(d);
    // The raw output is shareable as a round display, even before the
    // player surrounds it with the physical or browser bezel.
    if(S==1&&sizeof(P)==2){
      if(first>=end)return;
      // The right corner and the following left corner are contiguous.
      // Never clear beyond the row range owned by this worker.
      int left=d.rim(first);
      __builtin_memset(out+first*240,0,left*sizeof(P));
      for(int y=first;y<end;y++){
        int right=y+1<end?d.rim(y+1):0;
        if(left+right)__builtin_memset(out+(y+1)*240-left,0,(left+right)*sizeof(P));
        left=right;
      }
      return;
    }
    constexpr int radius=120*S;
    for(int y=first;y<end;y++){
      float dy=y+.5f-radius;
      int rim=S==1?d.rim(y):radius-int(sqrtf(radius*radius-dy*dy)+.5f);
      P *row=out+y*(2*radius);
      const P black=NightArt::color<P>(0);
      for(int x=0;x<rim;x++)row[x]=row[2*radius-x-1]=black;
    }
  }
};
}
