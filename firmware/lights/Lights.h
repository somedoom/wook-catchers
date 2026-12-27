// Both targets integrate motion in 240-unit space. Only the final sampling
// grid changes. Background geometry is cached in the browser build.
#pragma once
#include <stdint.h>

class WookLights {
  uint32_t last=0;
  bool started=false,held=false;
  float time=0,targetX=120,targetY=120,age=10;
  float x=120,y=136,vx=0,vy=0;
  float beat=.15f,charge=0;
  struct Wave {float x,y,age,energy;};
  Wave ripples[4]={};
  int next=0;
  float turn=0,focus=0,flutter=0,accent=0,music=0,pace=0,orbit=0,roll=0;
  float phase=0,energy=0,strokeRate=.78f;
  int tint=0,phrase=0,half=0;
  float progress=1,turnRate=0,barrel=0,windup=0,drive=0;
  float tapX=0,tapY=0,tapAge=1;
  int direction=1;
  void startRoll(int sign){
    if(progress<1)return;
    // Keep the launch tempo through the exit. Very fast songs get
    // eight beats instead of four so the flourish stays legible.
    turnRate=pace>0?clip(pace*(pace>1.2f?.25f:.5f),.32f,.5f):.40f;
    progress=0;
    direction=sign;
  }
  float bank()const{return turn+roll+.045f*wave(.19f*time+.19f)+barrel*6.2831853f;}
  static float clip(float n, float lo, float hi) {return n<lo?lo:n>hi?hi:n;}
  static float absf(float n) {return n<0?-n:n;}
  static int rounded(float v) {return int(v + 512.5f) - 512;}
  static float root(float v) {return __builtin_sqrtf(v);}
  // Sine approximation in revolutions. The maximum error is below .0011.
  static float wave(float t) {
    t -= int(t);
    if(t>.5f)t-=1;
    if(t<-.5f)t+=1;
    float v=8*t*(1-2*absf(t));
    return v*(.775f+.225f*absf(v));
  }
  static uint32_t hash(uint32_t n) {
    n*=0x9e3779b9u;n^=n>>16;n*=0x85ebca6bu;return n^(n>>13);
  }
  static float unit(float x){return clip(x,0,1);}
  static float smooth(float x){x=unit(x);return x*x*(3-2*x);}
  static float lag(float rate,float dt){return rate*dt/(1+rate*dt);}
  void burst(float amount){
    ripples[next]={targetX,targetY,0,amount};
    next=(next+1)&3;
  }
  // Each arc starts and ends with zero offset and velocity. Its envelope
  // spans two bars. Keep the small vertical lift on individual accents.
  void dance(float &dx,float &dy,float &lean)const{
    const float p=.5f*(half+flutter);
    const float envelope=.5f-.5f*wave(p+.25f);
    const float sweep=wave(p),sway=wave(p*2);
    switch(phrase){
      case 0: dx=-17*sweep;dy=11*wave(2*p-.19f);lean=-.10f*sweep;break;
      case 1: dx=-42;dy=12*sway;lean=-.19f*sweep;break;
      case 2: dx=23+15*sweep;dy=29;lean=.19f*sway;break;
      case 3: dx=-34;dy=-8+6*sweep;lean=-.20f*sweep;break;
      case 4: dx=14*sweep;dy=7-16*wave(2*p+.20f);lean=-.14f;break;
      default: dx=31+12*sweep;dy=-12*sweep;lean=.19f*sweep;break;
    }
    dx*=envelope;dy*=envelope;lean*=envelope;
  }
  void fly(float dt){
    focus+=((held?1.f:0.f)-focus)*lag(4.5f,dt);
    accent=unit(accent-dt*1.65f);
    energy+=(music-energy)*lag(music>energy?9.f:3.6f,dt);
    // Advance a continuous beat clock, correcting phase gradually.
    float rate=.35f;
    if(pace>0){
      float error=phase-(4*flutter-int(4*flutter));
      error-=rounded(error);
      rate=pace*clip(.50f+error,.25f,.78f);
    }
    flutter+=dt*rate;
    if(progress<1){
      progress=unit(progress+dt*turnRate);
      float f=smooth(progress);
      // Depart and arrive with the same tangent. A small opposing bank
      // loads the downstroke, then the whole body goes through inverted.
      barrel=direction*(f-.012f*wave(progress*2)*wave(progress*.5f));
      windup=wave(.5f*progress);
      windup*=windup;
      if(progress>=1)barrel=windup=0;
    }
    if(flutter>=1){
      flutter-=1;
      half^=1;
      if(!half)phrase=(phrase+1)%6;
      else if(!held && age>1.4f && (phrase==0 || phrase==3))
        startRoll(phrase==0?1:-1);
    }
    // Wings breathe on a separate oscillator. A transient never jumps
    // the hinge to a different angle, even on a late frame or tempo cut.
    // Gather, push, glide. The two-bar arc sets the intensity of each
    // stroke. An isolated kick can brighten her without flinging a tip.
    float intent=.5f+.5f*wave(.5f*(half+flutter)+.06f);
    drive+=(unit(intent+.38f*focus+.32f*energy-.48f*windup)-drive)*lag(5.f,dt);
    float desired=.59f+.63f*drive+.065f*energy+.08f*focus;
    if(pace>0)desired+=clip(.15f*(pace-1.f),-.06f,.075f);
    strokeRate+=(desired-strokeRate)*lag(3.f,dt);
    beat+=dt*strokeRate;
    if(beat>=1)beat-=1;
    orbit+=dt*(.245f+.045f*energy);
    if(orbit>=1)orbit-=1;

    float mx,my,lean;
    dance(mx,my,lean);
    // A small corkscrew around the course she's already flying.
    mx+=direction*21*wave(barrel*direction)*windup;
    my-=19*windup;
    float idleX=120+mx+5*wave(time*.076f);
    float idleY=127+my+4*wave(time*.19f)+1.7f*drive*wave(beat-.12f);
    // At the beat the spring is already moving upward. Keep the lift
    // small and ease it away when the detector loses the pulse.
    float lift=energy*(3.5f+5.f*wave(flutter*4+.43f));
    float attention=held?1.f:smooth((1.30f-age)/.83f);
    float dx=targetX-120+focus*40*wave(orbit);
    float dy=targetY-123+focus*35*wave(orbit+.25f);
    float d2=dx*dx+dy*dy;
    float shrink=d2>72*72?72/root(d2):1;
    float tx=idleX+(120+dx*shrink-idleX)*attention;
    float ty=idleY+(123+dy*shrink-idleY)*attention-5*accent-lift;
    float speed=7.1f+1.7f*attention;
    vx+=((tx-x)*speed-2*vx)*speed*dt;
    vy+=((ty-y)*speed-2*vy)*speed*dt;
    x+=vx*dt;y+=vy*dt;
    turn+=(clip(vx*.0036f,-.22f,.22f)-turn)*lag(5.f,dt);
    roll+=(lean*(1-.75f*attention)-roll)*lag(4.f,dt);
  }
  float size()const{
    float fromCentre=root((x-120)*(x-120)+(y-132)*(y-132));
    return 1.025f-.096f*windup+.027f*wave(time*.21f)+.025f*energy-.33f*smooth((fromCentre-20)/55);
  }
  struct Wing {float dx,dy,width,depth;};
  Wing wing(int k)const{
    const bool lower=k>=2;
    const float side=(k&1)?1.f:-1.f;
    // Each blade sweeps out of the screen plane around its own hinge.
    // A fast power stroke is followed by a longer gliding recovery.
    const float cycle=beat-(lower?.102f:0.f);
    const float stroke=wave(cycle+.052f*wave(cycle-.08f));
    const float reach=.5f-.5f*stroke;
    const float spread=(lower?.90f:.80f)+(.075f+.10f*drive)*stroke;
    const float yaw=.076f*wave(.148f*time+.10f)+turn*.13f+.057f*wave(barrel);
    float hinge=.023f+(.085f+.038f*drive)*reach+side*yaw;
    if(lower)hinge*=.86f;
    // Keep a narrow edge visible when a blade passes behind the core.
    if(hinge>.19f)hinge=.19f+(hinge-.19f)/(1+16*(hinge-.19f));
    const float c=wave(hinge+.25f),d=wave(hinge);
    const float u=wave(spread*.159155f),v=wave(spread*.159155f+.25f);
    const float tuck=smooth((hinge-.065f)*6.5f);
    const float pitch=lower?.13f+.16f*tuck:.22f+.23f*tuck;
    float lateral=side*u*c;
    float vertical=(lower?1.f:-1.f)*(v*root(1-pitch*pitch)-pitch*u*d);
    const float depth=u*d+pitch*v;
    float scale=size()/(1+.19f*depth);
    float len=scale*(lower?49:94);
    // Project the remaining chord normal to the shaft. The thin edge
    // leads the shaft through the hinge, as on a folding wing.
    float chord=wave(hinge+.25f+.021f*wave(cycle-.075f));
    float width=scale*(lower?11.4f:19.8f)*(.065f+.935f*absf(chord));
    float angle=bank()*.159155f,cs=wave(angle+.25f),sn=wave(angle);
    float du=cs*lateral-sn*vertical,dv=sn*lateral+cs*vertical;
    // A blade folds in a little earlier at the edge of the glass. Blend
    // into the limit over ten pixels, without reversing the hinge.
    float dx=x-120,dy=y-120,axis=du*du+dv*dv;
    float dot=du*dx+dv*dy;
    float gap=114*114-dx*dx-dy*dy;
    if((len+10)*(axis*(len+10)+2*dot)>gap){
      float bound=(root(dot*dot+axis*gap)-dot)/axis;
      float blend=unit((10-absf(len-bound))*.1f);
      float folded=(bound<len?bound:len)-2.5f*blend*blend;
      width*=folded/len;len=folded;
    }
    return {len*du,len*dv,width,depth};
  }
  void step(float dt) {
    time+=dt;
    // Wrap only after an integral number of revolutions of the idle waveforms.
    if(time>=1000)time-=1000;
    if(age<10)age+=dt;
    if(tapAge<1)tapAge+=dt;
    for(auto &w:ripples)if(w.energy && w.age<=1.65f)w.age+=dt;
    charge=clip(charge+dt*(held?1.14f:-1.82f),0,1);
    fly(dt);
  }
public:
  void reset() {
    started=held=false;
    progress=tapAge=1;turnRate=barrel=windup=drive=0;direction=1;
    x=targetX=targetY=120;y=136;
    turn=roll=focus=flutter=accent=music=pace=phase=orbit=0;
    tint=phrase=0;
    time=charge=vx=vy=0;beat=.15f;energy=0;strokeRate=.78f;half=0;age=10;next=0;
    for(auto &w:ripples)w.energy=0;
  }
  void listen(float pulse,unsigned periodMs,unsigned beatAgeMs){
    pace=periodMs>=270 && periodMs<=1000 ? 500.f/periodMs : 0;
    phase=pace ? float(beatAgeMs%periodMs)/periodMs : 0;
    float onBeat=pace ? clip(1-(beatAgeMs%periodMs)*.007f,0,1) : 0;
    music=clip(pulse+.42f*onBeat,0,1);
  }
  void touch(bool down,int px,int py) {
    if(down) {
      targetX=clip(float(px),0,239);
      targetY=clip(float(py),0,239);
      if(!held){
        charge=0;burst(1);
        float dx=targetX-tapX,dy=targetY-tapY;
        if(tapAge<.38f && dx*dx+dy*dy<34*34){
          startRoll(targetX<120?-1:1);
          tapAge=1;
        }else{
          tint=(tint+1)%5;tapAge=0;tapX=targetX;tapY=targetY;
        }
        accent=1;
      }
      age=0;
    }else if(held){
      if(charge>.12f)burst(.95f+charge*.6f);
      age=0;
    }
    held=down;
  }
private:
  void advance(uint32_t nowMs) {
    uint32_t elapsed=started?nowMs-last:0;
    last=nowMs;started=true;
    // Accept millis() overflow. Long suspensions do not trigger catch-up storms.
    if(elapsed>120)elapsed=120;
    // listen() timestamps the end of this frame. Compare the dancer with
    // the beat at the start of each substep so a slow draw can't lead it.
    const float endPhase=phase;
    while(elapsed){
      uint32_t interval=elapsed>16?16:elapsed;
      if(pace>0)phase=endPhase-elapsed*.002f*pace;
      step(interval*.001f);
      elapsed-=interval;
    }
    phase=endPhase;
  }

  // The firmware instantiates only the first size. A larger browser canvas
  // rasterises the same geometry directly into its own RGBA output buffer.
  template<int S,typename Color> struct Paint {
    const WookLights &s;
    Color *frame;
    static constexpr int N=240*S;
    static constexpr Color color(uint32_t c){
      return S==1 ? Color(((c>>8)&0xf800u)|((c>>5)&0x7e0u)|((c>>3)&31u))
                  : Color(0xff000000u|(c>>16)|(c&0xff00u)|((c&255u)<<16));
    }
    static Color mix(uint32_t a,uint32_t b,uint32_t w){
      // Unpack to independent lanes with eight bits of blend precision.
      if(S==1){
        uint32_t r=(a>>11)*(256-w)+(b>>11)*w+128;
        uint32_t g=(a&2016)*(256-w)+(b&2016)*w+4096;
        uint32_t bl=(a&31)*(256-w)+(b&31)*w+128;
        return Color(((r>>8)<<11)|((g>>8)&2016)|(bl>>8));
      }
      uint32_t rb=(a&0xff00ff)*(256-w)+(b&0xff00ff)*w+0x800080;
      uint32_t g=(a&0xff00)*(256-w)+(b&0xff00)*w+0x8000;
      return Color(0xff000000u|((rb>>8)&0xff00ff)|((g>>8)&0xff00));
    }
    static float px(float world){return S*world+(S-1)*.5f;}
    void blend(int i,int j,Color c,int opacity){
      if(unsigned(i)>=N || unsigned(j)>=N || opacity<=0)return;
      Color &dst=frame[j*N+i];
      dst=opacity>=256?c:mix(dst,c,opacity);
    }
    void halo(float x,float y,float radius,Color c,int opacity,int first=0,int last=N){
      // Evaluate a smooth squared falloff at pixel centres. Walk only
      // the inner span of each row, with no per-pixel square roots.
      x=px(x);y=px(y);radius*=S;
      float r2=radius*radius,inv=1.f/r2;
      int top=rounded(y-radius),bottom=rounded(y+radius);
      for(int j=top<first?first:top;j<=bottom && j<last;j++){
        float h=j-y,q=r2-h*h;
        if(q<=0)continue;
        int span=int(root(q)),u=rounded(x);
        int lo=u-span,hi=u+span;
        for(int i=lo<0?0:lo;i<=hi && i<N;i++){
          float d=i-x,a=(q-d*d)*inv;
          if(a<0)a=0;
          Color &dst=frame[j*N+i];
          dst=mix(dst,c,int(opacity*a*a+.5f));
        }
      }
    }
    // Integrate a subpixel particle over its footprint. It can move a
    // fraction of a pixel without blinking between adjacent columns.
    void mote(float x,float y,float radius,Color c,int brightness,int first=0,int last=N){
      x=px(x);y=px(y);
      float r=radius*S+.55f;
      int d=int(r+.5f),cx=rounded(x),cy=rounded(y);
      const float inv=1.f/(r*r);
      for(int j=cy-d<first?first:cy-d;j<=cy+d && j<last;j++){
        float dy=j-y;
        for(int i=cx-d;i<=cx+d;i++){
          float dx=i-x,a=1-(dx*dx+dy*dy)*inv;
          if(a>0)blend(i,j,c,int(a*a*brightness));
        }
      }
    }
    void glint(float x,float y,int r,Color c){
      halo(x,y,r*2.6f,c,72);
      for(int k=-r;k<=r;k++){
        float a=float(k)/r;
        int o=int(175-150*absf(a));
        mote(x+k,y,.68f,c,o);
        mote(x,y+k,.68f,c,o);
      }
      mote(x,y,1.15f,color(0xfffdeb),375);
    }
    void burstField(){
      const Color white=color(0xffffff);
      for(const auto &w:s.ripples)if(w.energy && w.age<1){
        float k=1-w.age;
        for(int i=0;i<14;i++){
          float a=i*.07142857f+w.age*.173f;
          float d=(3+(1-k*k)*(10+i*1.6f))*w.energy;
          float x=w.x+wave(a)*d,y=w.y+wave(a+.25f)*d-14*w.age;
          mote(x,y,.7f+k*.48f,white,int(k*270));
        }
      }
      if(s.held){
        halo(s.targetX,s.targetY,11,color(0xc9faff),144);
        glint(s.targetX,s.targetY,3,white);
        blend(rounded(px(s.targetX)),rounded(px(s.targetY)),white,256);
      }
    }
    // The canopy is stationary. Draw its layers once at display resolution,
    // then light the moving dust and wings in front of them every frame.
    // A tapered blade with a raised midrib. Shape and illumination share
    // one local coordinate system, right down to subpixel blades.
    void blade(float x,float y,float dx,float dy,float width,Color front,Color back){
      float len=root(dx*dx+dy*dy);
      if(len<.01f)return;
      const float nx=-dy/len,ny=dx/len;
      const int steps=int(len*S*1.25f)+1;
      for(int i=0;i<steps;i++){
        const float t=(i+.5f)/steps;
        const float w=width*smooth(4*t*(1-t));
        const float arc=t*(1-t)*width*1.7f;
        const float u=px(x+t*dx+arc*nx),v=px(y+t*dy+arc*ny);
        for(int j=-rounded(S*w);j<=rounded(S*w);j++)
          blend(rounded(u+nx*j),rounded(v+ny*j),j<0?back:front,194);
      }
    }
    void grove(){
      // A gap between the trunks opens toward a violet forest floor.
      for(int j=0;j<N;j++){
        const float v=(j+.5f)/S;
        const float haze=smooth((v-116)*.009f);
        const float ground=187+4*wave(v*.052f);
        for(int i=0;i<N;i++){
          float u=(i+.5f)/S;
          float x=u+v*.21f;
          float shaft=.5f+.5f*wave(x*.025f+.24f*wave(x*.035f));
          float sun=unit(1-absf(u-135+v*.27f)*.0072f);
          float glow=unit((.45f+.30f*shaft*shaft+.18f*wave(x*.009f))*sun*(1-haze));
          Color c=mix(color(0x080e26),color(0x168f99),int(255*glow));
          c=mix(c,color(0x614394),int(112*haze));
          // Dark trees on both banks. Their lit edge faces the opening.
          for(int k=0;k<10;k++){
            const float sgn=k%2?1.f:-1.f;
            float axis=120+sgn*(26+(k/2)*18+.075f*(170-v)+
                            (2+k*.41f)*wave(v*.003f+k*.117f));
            float width=(3.5f+.8f*k)*(1+smooth((v-132)*.014f));
            float side=(u-axis)*sgn;
            float leaf=smooth((width+4-absf(side))/(5.5f-.37f*k));
            if(leaf>0){
              float detail=unit(.46f+.31f*wave(u*.23f+v*.005f)+.20f*wave(v*.02f));
              Color bark=mix(color(0x090e28),color(0x187a82),int(70*detail));
              float light=smooth((.8f-absf(side/width+.71f))*.95f);
              bark=mix(bark,color(0x3dc8b9),int(98*light*sun));
              float base=1-smooth((v-(ground-41+k*4))*.045f);
              c=mix(c,bark,int((78+16*k)*leaf*base));
            }
          }
          float fern=wave(u*.011f)*6+wave(u*.026f)*3;
          float rim=unit(1-absf(x-161)*.012f);
          float level=v-180+absf(u-120)*.27f+fern;
          c=mix(c,color(0x091634),int(210*smooth(level*.045f)));
          c=mix(c,color(0x7058b1),int(95*rim*smooth(1-absf(level-8)*.022f)));
          float bankV=v-201+absf(u-128)*.33f+5*wave(u*.015f);
          c=mix(c,color(0x080a1d),int(251*smooth(bankV*.15f)));
          const float lit=unit(1-v*.0057f)*sun*sun;
          float ray=shaft*shaft*shaft*(.54f+.37f*unit(.5f+wave(x*.08f)));
          float flecks=wave(u*.15f+v*.27f)*wave(u*.024f-v*.041f);
          c=mix(c,color(0x6dbfb5),int(9*(.5f+.5f*flecks)));
          c=mix(c,color(0x99ffd2),int(lit*(42+119*ray)));
          frame[j*N+i]=c;
        }
      }
      // Hanging vines at several depths, opening onto the shaft of light.
      for(int k=0;k<23;k++){
        float x=k%2?15+(hash(41*k)%83):148+(hash(41*k)%85);
        float extent=15+(hash(37*k)%59);
        float drift=(x>120?-1:1)*(5+k%16);
        Color twig=k%3?color(0x091631):color(0x0e414e);
        float u=x;
        for(int i=1;i<=int(extent);i++){
          float v=x+drift*smooth(i/extent)+3*wave(i*.015f+.17f*k);
          vein(px(u),px(i-1),px(v),px(i),S*.54f,twig);
          if(i%7==1){
            float dx=2+((i+k)%5);
            blade(v,i,((i+k)%2?1:-1)*dx,4+(k%6),dx*.37f,
                  k%3?color(0x116366):color(0x184556),twig);
          }
          u=v;
        }
      }
      for(int k=0;k<540;k++){
        uint32_t h=hash(k+853);
        float x=h&255, y=(h>>10)&63;
        bool low=k>310;
        if(low)y=182-absf(x-128)*.18f+(y-18)*.76f;
        else y+=absf(x-133)*.25f-39;
        float r=.45f+(h>>23)*.015f;
        Color stain=low?(k%3?color(0x0da694):color(0xab70ef)):
                          (k%4?color(0xa2df7a):color(0x3dab80));
        halo(x,y,r,stain,25+int(h%85));
        if(r>4.5f)mote(x,y,.6f,stain,95);
      }
      // Fan-shaped fern fronds frame the lower corners. Their leaves sit
      // behind the entire flight, including at the extremes of a roll.
      for(int i=0;i<44;i++){
        uint32_t h=hash(71*i);
        float x=h&255;
        if(absf(x-120)<34)x+=x<120?-33:33;
        const float sign=x<120?1.f:-1.f;
        float y=218-absf(x-120)*.28f+int((h>>10)&15);
        float len=8+int((h>>16)&31)*.63f+absf(x-120)*.33f;
        float bend=sign*(4+int((h>>21)&15));
        Color leaf=mix(color(0x07132b),i%4?color(0x15675e):color(0x45377a),h%177);
        for(int j=1;j<=13;j++){
          float a=j/13.f,prev=(j-1)/13.f;
          float u=x+bend*a*a,v=y-len*a;
          vein(px(x+bend*prev*prev),px(y-len*prev),px(u),px(v),S*.53f,leaf);
          float m=len*(.025f+.11f*wave(a*.5f));
          for(int b=-1;b<=1;b+=2){
            blade(u,v,(b+.41f*sign)*m,-m*(1.7f-.52f*b*sign),1.35f-.75f*a,
                  mix(leaf,color(0x21b2a0),int(62*a)),leaf);
          }
          if(j>10&&i%4==2)mote(u,v,.6f,color(0x4be0c5),159);
        }
      }
      // Bioluminescent cups pick up the same violet as the distant moss.
      for(int i=1;i<=36;i++){
        const uint32_t h=hash(719*i);
        float x=(h&255);
        float y=218-absf(x-120)*.33f-int(h>>28);
        float r=1.4f+.24f*((h>>9)&15),v=y-2.8f*r;
        Color cap=i%3?color(0xb284ff):color(0x46fff1);
        halo(x,v,r*3,cap,78);
        vein(px(x),px(y),px(x-.72f),px(v),S*.72f,mix(color(0x131639),cap,104));
        for(int a=-int(r*S);a<=int(r*S);a++){
          float b=root(unit(1-a*a/(r*r*S*S)));
          int lo=rounded(px(v)-.77f*b*r*S),hi=rounded(px(v)+.18f*b*r*S);
          for(int j=lo;j<=hi;j++)
            blend(rounded(px(x))+a,j,mix(cap,color(0x2e1762),int(192.f*(j-lo)/(hi-lo+1))),201);
          blend(rounded(px(x))+a,hi,color(0xffebfd),190);
        }
        mote(x-.3f*r,v-.55f*r,.45f,color(0xfaffce),240);
      }
    }
    void woodland(float sparkle,Color shade){
#if defined(ARDUINO)
      grove();
#else
      // Saved background only, no animation poses. Both buffers are
      // constant-sized so a JS view into the module stays valid.
      static Color base[N*N];
      static bool ready=false;
      if(!ready){
        Paint layer{s,base};
        layer.grove();
        ready=true;
      }
      for(int i=0;i<N*N;i++)frame[i]=base[i];
#endif
      float breeze=3*wave(s.time*.102f);
      for(int i=1;i<=91;i++){
        uint32_t h=hash(179*i);
        float a=i*.213f;
        float u=(h&255)+8*wave(s.time*.13f+a)+breeze;
        float v=((h>>12)&255)+9*wave(s.time*.09f-a);
        float f=.5f+.5f*wave(a+s.time*(.16f+.04f*(i%4)));
        float xu=s.targetX-u,yv=s.targetY-v;
        float near=unit(1-(xu*xu+yv*yv)/3300)*s.charge;
        u+=.48f*near*yv;
        v-=.48f*near*xu;
        f=unit(f+.45f*near);
        const Color pollen=i%4?color(0xaaff8a):color(0xffb5f5);
        if(f>.56f)halo(u,v,4+(i&3),pollen,int(160*f-89));
        mote(u,v,.49f+.16f*(i%5),i%3?color(0xffef84):pollen,int(313*f));
        if(i%7==0&&f>.975f)glint(u,v,2,pollen);
      }
      halo(s.x,s.y,67,shade,40+int(40*sparkle));
      halo(s.x,s.y,50,color(0x8164ff),72);
    }
    static Color fairyColor(float t){
      static constexpr Color shades[]={color(0xffa6fb),color(0xc5afff),color(0x75e6ff),
                                       color(0x94ffe3),color(0xffdc8b),color(0xffa6fb)};
      t=(t-int(t))*5;
      int n=int(t);
      return mix(shades[n],shades[n+1],int((t-n)*256));
    }
    // Draw a tapered vein with fractional coverage across both axes.
    // Splitting a curve never rounds its endpoints to whole pixels.
    void vein(float x0,float y0,float x1,float y1,float width,Color c){
      bool steep=absf(y1-y0)>absf(x1-x0);
      float a=steep?y0:x0,b=steep?y1:x1;
      float v=steep?x0:y0,w=steep?x1:y1;
      if(b<a){float t=a;a=b;b=t;t=v;v=w;w=t;}
      if(b-a<.001f)return;
      float slope=(w-v)/(b-a);
      float r=width*root(1+slope*slope);
      int lo=rounded(a),hi=rounded(b);
      for(int i=lo;i<=hi;i++){
        float cover=unit(b-i+.5f)+unit(i-a+.5f)-1;
        float mid=v+(clip(float(i),a,b)-a)*slope;
        for(int j=rounded(mid-r);j<=rounded(mid+r);j++){
          float d=j-mid;
          float alpha=unit(r+.5f-d)+unit(r+.5f+d)-1;
          blend(steep?j:i,steep?i:j,c,int(alpha*unit(cover*1.32f)*255+.5f));
        }
      }
    }
    void membrane(int k,Color shade){
      const Wing wing=s.wing(k);
      const float x=px(s.x),y=px(s.y),X=wing.dx*S,Y=wing.dy*S,width=wing.width*S;
      float len2=X*X+Y*Y,inv=1/len2;
      float norm=1/root(len2),side=(k==0 || k==3)?-norm:norm;
      float ax=-Y*side,ay=X*side;
      Color mint=mix(color(0x24ffcb),shade,39),pink=mix(color(0xd26cff),shade,59);
      float away=smooth((wing.depth-.24f)*1.38f);
      Color pearl=mix(color(0xfffbff),color(0x829eb8),int(180*away));
      mint=mix(mint,color(0x398697),int(168*away));
      pink=mix(pink,color(0x8871c4),int(144*away));
      const float half2=width*width,height2=.25f*Y*Y+ay*ay*half2;
      float height=root(height2),slope=(.25f*X*Y+ax*ay*half2)/height2;
      float radius=.5f*width/(norm*height),centre=x+.5f*X;
      float gain=1/width;
      const float fringe=1.05f;
      for(int v=rounded(y+.5f*Y-height)-1;v<=rounded(y+.5f*Y+height)+1;v++){
        if(unsigned(v)>=N)continue;
        float h=clip(v-y-.5f*Y,-height,height);
        float w=radius*root(unit(1-h*h/height2));
        int lo=rounded(centre+slope*h-w)-2,hi=rounded(centre+slope*h+w)+2;
        float t=((lo-x)*X+(v-y)*Y)*inv,b=((lo-x)*ax+(v-y)*ay)*gain;
        float shimmer=s.time*.16f+v*(.012f/S)+wing.dx*.006f;
        Color p=mix(mint,pink,128+int(122*wave(shimmer)));
        Color q=mix(color(0x5aaaff),color(0xffba6e),128+int(122*wave(1.7f*shimmer)));
        for(int u=lo;u<=hi;u++,t+=X*inv,b+=ax*gain){
          // The implicit wing surface is also the vein coordinate system.
          // Estimate its pixel distance from the local gradient at the rim.
          float taper=1.72f-.72f*t, f=b*taper;
          float surface=4*t*(1-t)-f*f;
          if(surface<-.38f)continue;
          float coverage=1,rim=0;
          if(surface<.74f){
            float du=(4-8*t+1.44f*b*f)*norm,dv=2*f*taper*gain;
            float distance=surface/root(du*du+dv*dv+1.e-10f);
            coverage=unit(.5f+distance/fringe);
            if(!coverage)continue;
            rim=unit(1.34f*S+.5f-distance);
          }
          // Thin-film highlights follow the local curve through the fold.
          Color ink=mix(p,q,int(128+118*clip(f,-1,1)));
          const float shine=unit(1-absf(f+.48f-.53f*t)*3.f);
          // Reflected folds change colour with the angle to the light.
          float film=.5f+.5f*wave(1.28f*t+.33f*f+s.time*.16f+.24f*k);
          Color inner=mix(color(0x6231c8),color(0x27d3cc),int(film*251));
          ink=mix(ink,inner,int(119*unit(surface*1.3f)));
          ink=mix(ink,pearl,int(121*shine*shine+38*film));
          blend(u,v,mix(ink,pearl,int(rim*256)),int(coverage*(213+43*rim-61*away)));
        }
      }
      struct Vein {int8_t from,u,to,v,bend;};
      static constexpr Vein veins[]={
        {13,0,42,8,11},{42,8,70,-9,-8},{70,-9,99,0,11},
        {31,14,45,100,11},{42,8,61,100,20},{37,12,52,-100,-18},
        {49,-2,68,-100,-6},{56,-8,78,100,15},{70,-9,85,-100,-8},
        {77,1,93,100,9},{60,-57,74,-100,9},{67,56,70,100,-3},
        {79,-62,92,-100,4},{84,39,86,100,6},{49,55,51,100,6}
      };
      for(int branch=0;branch<(k<2?15:7);branch++){
        const Vein &z=veins[branch];
        float prevU=0,prevV=0;
        int segments=S==1?6:11;
        for(int j=0;j<=segments;j++){
          float progress=float(j)/segments;
          float f=(z.from+(z.to-z.from)*progress)*.01f;
          float w=width*root(4*f*(1-f))/(1.72f-.72f*f);
          float arc=clip((z.u+(z.v-z.u)*progress+4*progress*(1-progress)*z.bend)*.01f,-1,1);
          float u=x+X*f+ax*arc*w,v=y+Y*f+ay*arc*w;
          float weight=(branch<3?.92f:branch<9?.71f:.47f)*(1-.27f*f);
          if(j)vein(prevU,prevV,u,v,weight*S*(1-.42f*away),pearl);
          prevU=u;prevV=v;
        }
      }
    }
    void paint(){
      float sparkle=unit(s.accent+s.music+s.focus*.26f);
      Color shade=fairyColor(.037f*s.time+.2f*s.tint+.105f*s.energy);
      float x=s.x,y=s.y;
      woodland(sparkle,shade);
      for(int k=3;k>=0;k--)membrane(k,shade);
      float radius=(19.4f+1.6f*s.energy+.6f*wave(s.time*.55f))*s.size();
      halo(x,y,radius*2.19f,shade,188);
      halo(x,y,radius*1.68f,color(0xffedff),180);
      // A soft luminous core and a cloud of separate, floating pinpricks.
      Color white=color(0xffffff);
      int extent=rounded((radius+4)*S);
      float cx=px(x),cy=px(y),r2=radius*radius*S*S;
      float soften=1.f/(radius*12*S*S);
      for(int j=rounded(cy)-extent;j<=rounded(cy)+extent;j++){
        float dy=j-cy;
        for(int i=rounded(cx)-extent;i<=rounded(cx)+extent;i++){
          float dx=i-cx;
          float a=smooth(.5f+(r2-dx*dx-dy*dy)*soften*1.9f);
          if(a>0){
            const float heat=unit((dx*dx+dy*dy)/r2);
            const float edge=smooth((heat-.105f)*1.7f);
            Color light=mix(white,mix(shade,color(0x7833c9),100),int(218*edge));
            light=mix(light,white,int(224*smooth((heat-.806f)*6.3f)));
            blend(i,j,light,int(256*a));
          }
        }
      }
      const float spin=s.time*.13f+s.roll*.14f;
      for(int i=0;i<29;i++){
        float a=i*.03448276f+spin,d=radius*(1.04f+.081f*wave(3*a+spin));
        mote(x+d*wave(a),y+d*wave(a+.25f),i%5?.61f:1.23f,white,237);
      }
      glint(x-radius*.58f,y-radius*.43f,3,white);
      for(int i=0;i<112;i++){
        uint32_t bits=hash(i+47);
        float spin=i*.618034f+s.barrel+(.036f+.011f*(i%4))*s.time;
        float life=(bits&255)/256.f+s.time*(.23f+.059f*(i%4));
        life-=int(life);
        float d=radius-1+life*life*(14+((bits>>16)&31)+8*s.energy);
        float a=x+d*wave(spin)-s.vx*(.09f*life*life);
        float b=y+d*wave(spin+.25f)+life*5-s.vy*(.09f*life*life);
        int brightness=int(336*(1-life*life));
        float r=.50f+.37f*((bits>>8)&255)/255.f+.14f*sparkle;
        if(i%13==0){
          if(brightness>260)glint(a,b,2,shade);
          halo(a,b,3.4f,shade,brightness/5);
          r+=.28f;
        }
        mote(a,b,r,i%3?white:shade,brightness);
      }
      if(s.windup>0){
        // A short wake of pinpoints along the arc, tapering on recovery.
        for(int k=0;k<36;k++){
          float lag=k/36.f;
          float a=s.barrel-s.direction*.41f*lag;
          float d=radius+7+lag*31+4*wave(k*.382f);
          float weight=(1-lag)*s.windup;
          mote(x+d*wave(a),y-d*wave(a+.25f),.52f+1.02f*weight,
               k%3?white:shade,int(300*weight));
        }
      }
      burstField();
    }
  };
public:
  void draw(uint16_t *pixels,uint32_t nowMs){
    advance(nowMs);
    Paint<1,uint16_t>{*this,pixels}.paint();
  }
  template<int S> void drawHD(uint32_t *pixels,uint32_t nowMs){
    advance(nowMs);
    Paint<S,uint32_t>{*this,pixels}.paint();
  }
};
