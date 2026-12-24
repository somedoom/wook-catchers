// Navi. The pendant and Studio both render these RGB565
// pixels. The caller owns the 240 by 240 back buffer, its clock and its input.
#pragma once
#include <stdint.h>

class WookLights {
  using Color = uint16_t;
  Color *frame = nullptr;
  uint32_t last = 0;
  bool started = false, held = false;
  float time = 0, targetX = 120, targetY = 120, age = 10;
  float x = 120, y = 110, vx = 0, vy = 0;
  float beat = 0, charge = 0;
  struct Wave {float x, y, age, energy;};
  Wave ripples[4] = {};
  int next = 0;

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
  static constexpr Color color(unsigned c) {
    return ((c>>8)&0xf800u)|((c>>5)&0x7e0u)|((c>>3)&31u);
  }
  // Keep red and blue in one lane. Alpha ranges from 0 to 32 inclusive.
  static Color mix(Color a, Color b, int alpha) {
    uint32_t rb=(a&0xf81fu)*(32-alpha)+(b&0xf81fu)*alpha;
    uint32_t g=(a&0x7e0u)*(32-alpha)+(b&0x7e0u)*alpha;
    return ((rb>>5)&0xf81fu)|((g>>5)&0x7e0u);
  }
  void dot(int u, int v, Color c) {
    if(unsigned(u)<240 && unsigned(v)<240) frame[v*240+u]=c;
  }
  void blend(int u, int v, Color c, int a) {
    if(unsigned(u)<240 && unsigned(v)<240){
      Color &p=frame[v*240+u];
      p=mix(p,c,a);
    }
  }
  void line(float ax,float ay,float bx,float by,Color c) {
    float dx=bx-ax,dy=by-ay;
    bool across=absf(dx)>absf(dy);
    int steps=int(absf(across?dx:dy)+1);
    float inc=1.f/steps;
    for(int i=0;i<=steps;i++){
      float u=ax+dx*(i*inc),v=ay+dy*(i*inc);
      int a=rounded(across?u:v);
      float b=across?v:u;
      int lo=rounded(b-.5f),w=int((b-lo)*32);
      if(across){blend(a,lo,c,32-w);blend(a,lo+1,c,w);}
      else {blend(lo,a,c,32-w);blend(lo+1,a,c,w);}
    }
  }
  void halo(int cx,int cy,int radius,Color c,int strength) {
    // Quadratic falloff, one integer scale per glow.
    int scale=32768/(radius*radius);
    for(int v=-radius;v<=radius;v++){
      int j=cy+v;
      if(unsigned(j)>=240)continue;
      int h=radius*radius-v*v;
      for(int u=-radius;u<=radius;u++){
        int r=h-u*u;
        if(r>0){
          int l=r*scale>>7;
          blend(cx+u,j,c,(l*l*strength)>>16);
        }
      }
    }
  }
  void glint(float u,float v,int r,Color c) {
    int i=rounded(u),j=rounded(v);
    if(r>1)halo(i,j,r*2,c,12);
    for(int k=-r;k<=r;k++){
      int a=32-24*(k<0?-k:k)/r;
      blend(i+k,j,c,a);blend(i,j+k,c,a);
    }
    dot(i,j,color(0xfffdeb));
  }
  void burst(float amount) {
    ripples[next]={targetX,targetY,0,amount};
    next=(next+1)&3;
  }
  float turn=0,focus=0,flutter=0,accent=0,music=0,pace=0,orbit=0,roll=0;
  int tint=0,phrase=0;
  float phase=0;
  void woodland(){
    Color ramp[40];
    for(int n=0;n<40;n++)ramp[n]=n<16?mix(color(0x030d19),color(0x10424a),2*n):
                                     mix(color(0x10424a),color(0x89bb7f),n-16);
    float breeze=3*wave(time*.102f);
    auto canopy=[&](int first,int lastRow){
      for(int j=first;j<lastRow;j++){
        float a=29+j*.18f+7*wave(j*.004f);
        float b=87-j*.058f+3*wave(j*.007f);
        float c=194-j*.09f+7*wave(j*.005f);
        float d=221-j*.4f+breeze;
        float floor=clip(1-(j-158)*.013f,.09f,1);
        int prev=0;
        Color *row=frame+j*240;
        for(int i=0;i<=240;i+=8){
          float light=22-absf(i-125)*.105f;
          light-=clip(17-absf(i-a)*.87f,0,14)+clip(10-absf(i-b)*.79f,0,9);
          light-=clip(20-absf(i-c)*.95f,0,16)+clip(11-absf(i-217+j*.06f),0,10);
          light+=clip(18-absf(i-d+33)*.73f,0,14)+clip(9-absf(i-d+78)*.83f,0,7);
          int level=int(clip(light*floor,0,38)*32);
          if(i)for(int k=0;k<8;k++)row[i-8+k]=ramp[(prev*8+(level-prev)*k+((j+k*3)&3)*64)>>8];
          prev=level;
        }
      }
    };
    // An optional synchronous row scheduler can share the expensive
    // background. Finish every strip before compositing overlapping lights.
#ifdef WOOK_LIGHT_STRIPS
    WOOK_LIGHT_STRIPS(240,24,canopy);
#else
    canopy(0,240);
#endif
    // Out-of-focus lights in the canopy and the moss below.
    for(int n=1;n<=53;n++){
      uint32_t h=hash(n*7);
      int i=(h&255)+int(breeze*(n%3-1));
      int j=(h>>8)&255;
      if(n<33)j=j%75+(n%2?158:-8);
      halo(i,j,6+int((h>>24)&15),n%3?color(0x76bc58):color(0xdde375),3+n%7);
    }
    for(int i=1;i<=34;i++){
      uint32_t h=hash(179*i);
      float t=i*.213f;
      float u=(h&255)+9*wave(time*.13f+t);
      float v=((h>>12)&255)+9*wave(time*.09f-t);
      float f=.5f+.5f*wave(t+time*(.16f+.04f*(i%4)));
      if(f>.5f)halo(rounded(u),rounded(v),6,color(0xb2f366),int(16*f-7));
      blend(rounded(u),rounded(v),color(0xfffb9a),int(31*f));
    }
  }
  static Color fairyColor(float t){
    static constexpr Color shades[]={color(0xffa6fb),color(0xc5afff),color(0x75e6ff),
                                     color(0x94ffe3),color(0xffdc8b),color(0xffa6fb)};
    t=(t-int(t))*5;
    int n=int(t);
    return mix(shades[n],shades[n+1],int((t-n)*32));
  }
  // Tip coordinates and projected half-widths, sampled from the supplied
  // flap sequence at 16 Hz. Four columns trace upper L/R and lower L/R.
  // Interpolate continuously through edge-on tucks and overlapping sweeps.
  static float feather(float phase,int n){
    static constexpr int8_t pose[][12]={
      {-25,-59, 3, 22,-64,13,   6,36,3, 30,29,10},
      {-24,-59, 4, 13,-60,15,   2,36,4, 26,30,10},
      {-45,-60, 7, 24,-78,13,  -6,38,4, 29,29,10},
      {-77,-42,11, 42,-80,17, -11,39,6, 34,24,10},
      {-64,-54,12, 42,-74,17, -11,37,5, 33,24,10},
      {-21,-55, 3, 17,-63,15,   1,35,2, 25,30, 9},
      {-18,-49, 4, 24,-66,16,   0,34,3, 27,30,10},
      {-42,-62, 8, 60,-66,18, -14,38,6, 28,27,10},
      {-60,-69,18, 50,-42, 6, -36,22,9,  4,37, 3},
      {-57,-68,18,-18,-66,17, -38,18,9,-14,34, 7},
      { 39,-49,14, 66,-39,18,   1,32,4, 31,25,10},
      { 56,-62,14, 77,-34,18,   0,34,3, 33,24,10},
      { 10,-80, 8, 64,-46,17, -20,35,5, 22,32,11},
      {-28,-61,10, 14,-64, 4, -32,23,8,  9,35, 4},
      {-47,-54,11,  4,-54, 4, -25,28,7, 15,34, 4},
      { -9,-56, 5, 31,-56,13,  -4,35,4, 28,27, 9},
      {-69,-43,12, 36,-80,14, -16,35,6, 32,25, 9},
      {-72,-48,14, 41,-75,16, -20,34,6, 29,27,10},
      {-41,-58,12, 20,-64,15, -15,37,6, 21,31, 9},
      {-24,-51, 8,  4,-55,13,  -3,34,6, 20,31, 9}
    };
    int i=int(phase);
    float f=phase-i;
    float a=pose[(i+19)%20][n],b=pose[i][n],c=pose[(i+1)%20][n],d=pose[(i+2)%20][n];
    return b+.5f*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  }
  void opal(int k,float scale,float ca,float sa,Color shade){
    float dx=feather(beat,k*3),dy=feather(beat,k*3+1);
    float X=(dx*ca-dy*sa)*scale,Y=(dy*ca+dx*sa)*scale;
    float width=clip(feather(beat,k*3+2)*scale,1.5f,22);
    float len2=X*X+Y*Y,inv=1/len2;
    float unit=1/root(len2),side=(k==0 || k==3)?-unit:unit;
    float ax=-Y*side,ay=X*side;
    Color mint=mix(color(0x9cffe6),shade,9),pink=mix(color(0xffd9f9),shade,11);
    Color pearl=color(0xfffbff);
    // Scan the rotated bounding ellipse. Inward taper and vein paths
    // share coordinates, so a bank never stretches the membrane.
    float half2=width*width,height2=.25f*Y*Y+ay*ay*half2;
    float height=root(height2),slope=(.25f*X*Y+ax*ay*half2)/height2;
    float radius=.5f*width/(unit*height),centre=x+.5f*X;
    float gain=1/width;
    for(int v=rounded(y+Y*.5f-height);v<=rounded(y+Y*.5f+height);v++){
      float h=v-y-Y*.5f;
      if(h*h>=height2 || unsigned(v)>=240)continue;
      float w=radius*root(1-h*h/height2);
      int lo=rounded(centre+slope*h-w),hi=rounded(centre+slope*h+w);
      float t=((lo-x)*X+(v-y)*Y)*inv,b=((lo-x)*ax+(v-y)*ay)*gain;
      float shimmer=time*.37f+v*.013f+dx*.008f;
      Color p=mix(mint,pink,16+int(15*wave(shimmer)));
      Color q=mix(color(0xc8fbff),color(0xffe9bc),16+int(15*wave(1.7f*shimmer)));
      for(int u=lo;u<=hi;u++,t+=X*inv,b+=ax*gain){
        float f=b*(1.74f-.74f*t);
        float depth=(4*t*(1-t)-f*f)*width;
        if(depth<=0)continue;
        Color ink=mix(p,q,int(16+15*f));
        int edge=int(clip(45-11*depth,0,32));
        blend(u,v,mix(ink,pearl,edge),24+edge/4);
      }
    }
    struct Vein {int8_t from,u,to,v,bend;};
    static constexpr Vein veins[]={
      {15,-12,56,-9,35},{56,-9,95,25,-41},{28,-95,56,-9,-21},
      {41,98,56,-9,34},{50,-97,71,-23,-17},{62,97,77,-16,42},
      {69,-97,84,-9,-29},{80,99,90,8,17},{85,-95,96,12,-4},
      {19,78,37,20,13},{38,21,55,68,60},{57,-6,74,46,25},
      {56,-63,69,-17,25},{77,-49,85,-96,-19},{89,53,96,80,14}
    };
    for(unsigned branch=0;branch<(k<2?15u:6u);branch++){
      const Vein &z=veins[branch];
      float prevU=0,prevV=0;
      for(int j=0;j<=6;j++){
        float s=j*(1.f/6),f=(z.from+(z.to-z.from)*s)*.01f;
        float w=width*root(4*f*(1-f))/(1.74f-.74f*f);
        float arc=clip((z.u+(z.v-z.u)*s+4*s*(1-s)*z.bend)*.01f,-1,1);
        float u=x+X*f+ax*arc*w;
        float v=y+Y*f+ay*arc*w;
        if(j)line(prevU,prevV,u,v,pearl);
        prevU=u;prevV=v;
      }
    }
  }
  void navi(){
    woodland();
    float sparkle=clip(accent+music+focus*.26f,0,1);
    float fromCentre=root((x-120)*(x-120)+(y-132)*(y-132));
    float scale=1.04f+.05f*wave(time*.21f)+sparkle*.06f-clip((fromCentre-26)*.006f,0,.34f);
    float yaw=turn+roll+.066f*wave(.19f*time+.19f);
    float hue=.051f*time+.2f*tint+.13f*music;
    Color shade=fairyColor(hue);
    int u=rounded(x),v=rounded(y);
    halo(u,v,81,shade,10+int(6*sparkle));
    halo(u,v,53,color(0xb49afc),16);
    float ca=wave(.25f+yaw*.159155f),sa=wave(yaw*.159155f);
    for(int k=3;k>=0;k--)opal(k,scale,ca,sa,shade);
    float radius=(22+2*sparkle+wave(time*.76f))*scale;
    halo(u,v,49,shade,24);
    halo(u,v,36,color(0xfff4ff),32);
    // A fine uneven edge glows around the white centre. Vary just the
    // outer fibres, never the centre, to avoid a harsh flashing disc.
    int extent=rounded(radius+4);
    float r2=radius*radius;
    Color rim=mix(shade,color(0xfffcff),21);
    Color white=color(0xffffff);
    for(int j=-extent;j<=extent;j++)for(int i=-extent;i<=extent;i++){
      int q=i*i+j*j;
      if(q<r2*.71f){dot(u+i,v+j,white);continue;}
      float fluff=((hash((i+32)*67+j+32)>>24)-128.f)*.49f;
      int a=int(clip((r2+112+fluff-q)*.16f,0,32));
      if(a)blend(u+i,v+j,mix(rim,white,int(clip((r2-q)*.26f,0,32))),a);
    }
    for(int i=1;i<=64;i++){
      float spin=i*.618f+.107f*time;
      float life=i*.176f+time*(.31f+.096f*(i%4));
      life-=int(life);
      float d=radius+2+life*life*(16+24*sparkle);
      float px=x+d*wave(spin)-vx*(.16f*life*life);
      float py=y+d*wave(spin+.25f)+life*6-vy*(.16f*life*life);
      Color ink=i%2?white:shade;
      if(i%14==0 && life<.38f)glint(px,py,2,ink);
      else blend(rounded(px),rounded(py),ink,int(32-31*life));
    }
    for(const auto &w:ripples)if(w.energy && w.age<1){
      float k=1-w.age;
      for(int i=0;i<14;i++){
        float a=i*.07142857f+w.age*.173f;
        float d=(3+(1-k*k)*(10+i*1.6f))*w.energy;
        float px=w.x+wave(a)*d,py=w.y+wave(a+.25f)*d-14*w.age;
        if(i%3==0 && k>.45f)glint(px,py,2,shade);
        else blend(rounded(px),rounded(py),white,int(k*31));
      }
    }
    if(held){
      halo(rounded(targetX),rounded(targetY),11,shade,19);
      glint(targetX,targetY,3,shade);
    }
  }
  // Six four-beat phrases adapted from the supplied performance. The core
  // position and wing direction use separate scales. All meet at rest.
  static void dance(float phase,int which,float &x,float &y,float &angle){
    static constexpr int8_t poses[6][33][3]={
      { // Bob
        {0,0,0},{0,0,5},{-2,3,10},{-5,9,-15},{-8,14,-50},{-7,14,-35},{-4,10,12},{0,4,53},{5,2,71},{10,4,75},{13,9,77},
        {15,14,80},{16,15,81},{14,13,81},{11,9,81},{7,4,78},{2,1,68},{-3,3,51},{-6,8,39},{-8,13,32},{-8,14,22},{-6,12,18},
        {-4,8,33},{0,2,53},{5,0,49},{8,3,17},{11,8,5},{13,12,32},{14,13,65},{8,9,59},{3,3,32},{1,0,9},{0,0,0},
      },
      { // Side step
        {0,0,0},{0,0,-9},{0,0,-21},{-4,2,-4},{-12,6,32},{-21,9,24},{-24,11,-23},{-29,12,-57},{-34,12,-41},{-37,11,9},{-39,9,56},
        {-41,8,78},{-42,7,81},{-43,6,81},{-45,4,81},{-48,3,81},{-47,3,81},{-48,1,81},{-46,2,81},{-43,6,81},{-37,12,78},{-30,14,68},
        {-24,16,45},{-17,17,19},{-12,17,-6},{-7,16,-29},{-3,12,-51},{0,7,-69},{2,4,-75},{2,2,-59},{0,1,-32},{0,0,-9},{0,0,0},
      },
      { // Dip
        {0,0,0},{0,0,8},{0,3,27},{0,9,48},{0,15,66},{1,17,70},{2,17,66},{3,17,56},{3,16,46},{4,16,39},{5,17,34},
        {6,19,24},{8,22,11},{10,26,1},{13,29,-3},{15,32,-4},{16,34,-4},{17,34,-4},{19,33,1},{20,31,10},{20,28,21},{20,26,28},
        {20,24,35},{20,23,45},{19,23,56},{19,22,61},{18,22,61},{16,21,60},{13,18,61},{8,11,47},{3,4,24},{0,1,6},{0,0,0},
      },
      { // Glide
        {0,0,0},{0,0,6},{-2,3,23},{-8,4,49},{-15,-2,73},{-21,-3,78},{-27,0,78},{-32,4,79},{-37,1,80},{-42,-6,78},{-45,-9,63},
        {-48,-4,14},{-49,0,-42},{-48,-1,-48},{-47,-8,4},{-48,-11,56},{-47,-7,73},{-47,-1,70},{-47,-2,66},{-49,-9,49},{-49,-12,17},{-48,-8,-7},
        {-47,-2,-23},{-44,-3,-33},{-41,-9,-31},{-38,-12,-24},{-33,-7,-22},{-26,-1,-31},{-20,0,-48},{-11,-4,-49},{-4,-4,-31},{-1,-1,-9},{0,0,0},
      },
      { // Spring
        {0,0,0},{0,0,-6},{-2,4,-7},{-4,14,-12},{-6,24,9},{-7,30,54},{-6,32,28},{-5,31,-39},{-4,28,-62},{-2,25,-63},{1,19,-76},
        {4,12,-81},{7,4,-77},{10,1,-68},{13,2,-68},{15,8,-67},{16,12,-64},{16,13,-74},{17,12,-80},{17,12,-81},{17,17,-81},{16,24,-81},
        {14,30,-81},{13,32,-81},{12,28,-81},{12,18,-81},{13,11,-80},{11,12,-56},{8,17,18},{5,14,32},{2,5,-10},{0,1,-8},{0,0,0},
      },
      { // Turn
        {0,0,0},{0,0,8},{0,2,30},{-3,1,51},{-7,-5,59},{-9,-10,66},{-9,-11,77},{-7,-9,77},{-2,-4,61},{7,2,24},{19,5,-22},
        {25,1,-57},{27,-1,-73},{29,1,-78},{31,5,-76},{37,3,-70},{43,-4,-68},{45,-9,-73},{47,-10,-79},{47,-9,-76},{48,-7,-64},{47,-3,-50},
        {43,9,-48},{32,23,-47},{20,32,-4},{11,33,54},{4,30,52},{-1,27,13},{-3,22,20},{-3,13,45},{-1,4,29},{0,0,3},{0,0,0},
      },
    };
    float p=clip(phase,0.f,1.f)*32;
    int i=p>=32?31:int(p);
    const auto *a=poses[unsigned(which)%6][i],*b=poses[unsigned(which)%6][i+1];
    float f=p-i;
    x=a[0]+f*(b[0]-a[0]);
    y=a[1]+f*(b[1]-a[1]);
    angle=.01f*(a[2]+f*(b[2]-a[2]));
  }

  void fly(float dt){
    focus+=((held?1.f:0.f)-focus)*dt*3.5f;
    accent=clip(accent-dt*1.65f,0,1);
    orbit+=dt*(.24f+.107f*pace);
    if(orbit>=1)orbit-=1;
    // The wing stroke has its own 16 Hz pose track. Steer the slower
    // four-beat motion toward the detected beat without skipping poses.
    beat+=dt*(15.6f+1.2f*wave(time*.32f)+1.6f*focus+2.4f*music+2*accent);
    if(beat>=20)beat-=20;
    float rate=.35f;
    if(pace>0){
      float error=phase-(4*flutter-int(4*flutter));
      error-=rounded(error);
      rate=pace*clip(.50f+error,.25f,.78f);
    }
    flutter+=dt*rate;
    if(flutter>=1){flutter-=1;phrase=(phrase+1)%6;}
    float motionX,motionY,lean;
    dance(flutter,phrase,motionX,motionY,lean);
    float idleX=120+motionX*.90f+wave(time*.076f)*8;
    float idleY=132+motionY*.90f+wave(time*.37f)*7;
    float attention=held?1.f:clip((1.27f-age)*1.5f,0,1);
    float tx=targetX+focus*42*wave(orbit);
    float ty=targetY+focus*37*wave(orbit+.25f);
    float dx=tx-120,dy=ty-123;
    float d2=dx*dx+dy*dy;
    float shrink=d2>72*72?72/root(d2):1;
    tx=idleX+(120+dx*shrink-idleX)*attention;
    ty=idleY+(123+dy*shrink-idleY)*attention-6*accent-6*music;
    float speed=10-3*attention+accent*2+pace;
    vx+=((tx-x)*speed-2*vx)*speed*dt;
    vy+=((ty-y)*speed-2*vy)*speed*dt;
    x+=vx*dt;y+=vy*dt;
    turn+=(clip(-vx*.0036f,-.44f,.44f)-turn)*dt*6;
    roll+=(lean*(1-.75f*attention)-roll)*dt*17;
  }
  void step(float dt) {
    time+=dt;
    // Wrap only after an integral number of revolutions of the idle waveforms.
    if(time>=1000)time-=1000;
    if(age<10)age+=dt;
    for(auto &w:ripples)if(w.energy && w.age<=1.65f)w.age+=dt;
    charge=clip(charge+dt*(held?1.14f:-1.82f),0,1);
    fly(dt);
  }
public:
  void reset() {
    started=held=false;
    x=targetX=targetY=120;y=136;
    turn=roll=focus=flutter=accent=music=pace=phase=orbit=0;
    tint=phrase=0;
    time=charge=vx=vy=0;beat=2;age=10;next=0;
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
        accent=1;tint=(tint+1)%5;
      }
      age=0;
    }else if(held){
      if(charge>.12f)burst(.95f+charge*.6f);
      age=0;
    }
    held=down;
  }
  void draw(uint16_t *pixels, uint32_t nowMs) {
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
    frame=pixels;
    navi();
    frame=nullptr;
  }
};
