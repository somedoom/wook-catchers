// Original woodblock shapes for Paper Sun. Work in pendant pixels, draw the
// separate sheets at 3x and flatten opaque runs with their day and night inks.
// From firmware/encore:
// clang++ -std=c++17 -O2 -ffp-contract=off papersun/tools/Woodblock.cpp -o /tmp/print-sun
// /tmp/print-sun > papersun/Sheets.h
#if !defined(ARDUINO)
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>

namespace {
using namespace std;
struct Ink {int day,night;};
constexpr Ink inks[]={
  {0,0},                     // clear
  {0x07142a,0x010b1b},       // 1 ink
  {0x0c2039,0x06152b},       // 2 ink blue
  {0x10334b,0x0b2648},       // 3 pine
  {0x165069,0x0d395b},       // 4 tide
  {0x2c7480,0x19506e},       // 5 water
  {0x519294,0x276a85},       // 6 sea glass
  {0x9eb7a2,0x5993aa},       // 7 mist
  {0xfdd590,0xf1bd76},       // 8 flax
  {0xeeb44b,0xe2a14a},       // 9 gold
  {0xffedaf,0xffda87},       // 10 foil
  {0xfff0d3,0xc5e9fb},       // 11 ivory
  {0xa06940,0x765047},       // 12 gilt shadow
  {0x9a1730,0x7e1844},       // 13 red
  {0xd81d2b,0xd52d55},       // 14 cinnabar
  {0xfc472a,0xff4b50},       // 15 vermilion
  {0xff7651,0xed6383},       // 16 pink
  {0xffab83,0xf999ae},       // 17 blush
  {0xffd6b4,0xf9cada},       // 18 sakura
  {0x403031,0x241c2e},       // 19 wood
  {0x87422f,0x59324a},       // 20 redwood
  {0x142237,0x0c172d},       // 21 blue shadow
  {0xa96146,0x53436c},       // 22 mountain shadow
  {0xd08d5e,0x706181},       // 23 mountain light
  {0xe9a371,0x8d7596},       // 24 mountain plane
  {0xf4bd89,0xb184a0},       // 25 mountain mist
  {0x365b72,0x223161},       // 26 indigo shadow
  {0x588096,0x405589},       // 27 indigo
  {0x7e9ba3,0x5576a7},       // 28 indigo light
  {0xcbd5b8,0x84b4d3},       // 29 snow
  {0x868576,0x675476},       // 30 fog
  {0x376068,0x1a375c},       // 31 pine haze
  {0x142940,0x081b33},       // 32 blueleaf
  {0x1d4154,0x0f2d4c},       // 33 teal
  {0x635139,0x524052},       // 34 aged metal
  {0x75502d,0x815035},       // 35 bronze
  {0xffea9b,0xffefb4},       // 36 flame
  {0xb6372d,0xe2474c},       // 37 temple
  {0xe05635,0xff865a},       // 38 temple light
  {0xffebba,0x77a6c0},       // 39 distant cloud
  {0xdab691,0x6280a2},       // 40 distant cloud shade
  {0x265065,0x14364c},       // 41 wave
  {0x1b3a50,0x10283c},       // 42 wave dark
  {0x020e23,0x01081a}        // 43 foreground
};
struct P {
  double x,y;
  P operator+(P q)const{return {x+q.x,y+q.y};}
  P operator-(P q)const{return {x-q.x,y-q.y};}
  P operator*(double a)const{return {x*a,y*a};}
};
uint32_t state=423347;
double randomUnit(){state=state*1664525u+1013904223u;return (state>>8)/16777216.;}
double range(double a,double b){return a+(b-a)*randomUnit();}
double sq(double x){return x*x;}
double gaussian(double x){return exp(-x*x);}
constexpr double tau=6.283185307179586;
constexpr int S=3;
struct Paper {
  int x0,y0,w,h;
  vector<uint8_t> image;
  Paper(int x,int y,int width,int height):x0(x),y0(y),w(width*S),h(height*S),image(w*h){}
  void line(int row,double x,double y,int colour){
    if(row<0||row>=h)return;
    int a=clamp(int((x-x0)*S+.5),0,w),b=clamp(int((y-x0)*S+.5),0,w);
    if(b>a)fill(image.begin()+row*w+a,image.begin()+row*w+b,colour);
  }
  void rect(double x,double y,double a,double b,int c){
    for(int j=int((y-y0)*S+.5);j<int((b-y0)*S+.5);j++)line(j,x,a,c);
  }
  void oval(P p,double a,double b,double theta,int ink){
    double u=cos(theta),v=sin(theta);
    double r=sqrt(sq(a*v)+sq(b*u)),t=(a*a-b*b)*u*v/(r*r);
    for(int j=int((p.y-r-y0)*S+.5);j<int((p.y+r-y0)*S+.5);j++){
      double y=y0+(j+.5)/S-p.y,d=a*b/r*sqrt(max(0.,1-sq(y/r)));
      line(j,p.x+t*y-d,p.x+t*y+d,ink);
    }
  }
  void dot(P p,double r,int c){oval(p,r,r,0,c);}
  void poly(initializer_list<P> points,int ink){
    auto p=points.begin();int n=int(points.size());
    double top=1e4,bottom=-1e4;
    for(P v:points){top=min(top,v.y);bottom=max(bottom,v.y);}
    vector<double> span;
    for(int j=max(0,int((top-y0)*S+.5));j<min(h,int((bottom-y0)*S+.5));j++){
      double y=y0+(j+.5)/S;
      span.clear();
      for(int i=0;i<n;i++){
        P a=p[i],b=p[(i+1)%n];
        if((a.y<=y)==(b.y<=y))continue;
        span.push_back(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y));
      }
      sort(span.begin(),span.end());
      for(int i=0;i+1<int(span.size());i+=2)line(j,span[i],span[i+1],ink);
    }
  }
  void stem(P a,P b,double r,double s,int ink){
    P delta=b-a;
    double len=hypot(delta.x,delta.y);
    if(len<.001)return;
    P d=P{delta.y,-delta.x}*(1/len);
    poly({a-d*r,b-d*s,b+d*s,a+d*r},ink);
    if(r>.28)dot(a,r,ink);
    if(s>.28)dot(b,s,ink);
  }
  void brush(P a,P b,P c,P d,double r,double q,int ink,int segments=18){
    P prev=a;
    for(int i=1;i<=segments;i++){
      double t=double(i)/segments,v=1-t;
      P cur=a*(v*v*v)+b*(3*v*v*t)+c*(3*v*t*t)+d*(t*t*t);
      stem(prev,cur,r+(q-r)*(i-1)/segments,r+(q-r)*t,ink);
      prev=cur;
    }
  }
  template<class F> void profile(F y,int ink,double base){
    for(int i=0;i<w;i++){
      int start=max(0,int((y(x0+(i+.5)/S)-y0)*S+.5));
      for(int j=start;j<min(h,int((base-y0)*S+.5));j++)image[j*w+i]=ink;
    }
  }
  template<class F> void trim(F y,int ink,double dy,double thickness){
    for(int i=0;i<w;i++){
      double x=x0+(i+.5)/S;
      int start=max(0,int((y(x)+dy-y0)*S+.5));
      for(int j=start;j<min(h,int((y(x)+dy+thickness-y0)*S+.5));j++)image[j*w+i]=ink;
    }
  }
  // Each nonempty run is [first column, end column, ink]. A row index
  // allows a display worker to jump directly to the part it owns.
  void emit(const char *name){
    emit(name,false);
    emit(name,true);
  }
  void emit(const char *name,bool lcd){
    const char *suffix=lcd?"LCD":"";
    vector<unsigned> words;
    vector<unsigned> rows;
    int scale=lcd?3:1;
    for(int j=scale/2;j<h;j+=scale){
      rows.push_back(words.size());
      for(int i=scale/2;i<w;){
        int ink=image[j*w+i],z=i+scale;
        while(z<w&&image[j*w+z]==ink)z+=scale;
        if(ink)words.push_back((unsigned(i/scale)<<20)|((z/scale)<<8)|ink);
        i=z;
      }
    }
    rows.push_back(words.size());
    if(words.size()>65535)abort();
    fprintf(stderr,"%s%s %lu runs, %lu bytes\n",name,suffix,words.size(),4*words.size()+2*rows.size());
    printf("static constexpr uint32_t %s%sRuns[]={\n",name,suffix);
    for(unsigned i=0;i<words.size();i++)printf("%uu,%s",words[i],i%12==11?"\n":"");
    printf("\n};\nstatic constexpr uint16_t %s%sRows[]={\n",name,suffix);
    for(unsigned i=0;i<rows.size();i++)printf("%u,%s",rows[i],i%20==19?"\n":"");
    printf("\n};\nstatic constexpr Sheet %s%s={%d,%d,%d,%s%sRows,%s%sRuns};\n",name,suffix,x0,y0,h/scale,name,suffix,name,suffix);
  }
};
void flower(Paper &p,P o,double r,int shade){
  double offset=range(0,6);
  const int hues[][3]={{13,14,15},{14,15,16},{15,17,18},{17,18,11}};
  const auto &ink=hues[shade];
  for(int i=0;i<5;i++){
    double a=offset+tau*i/5;
    P u={cos(a),sin(a)},v={-u.y,u.x};
    P c=o+u*(r*.56);
    p.oval(c+P{r*.09,r*.17},r*.48,r*.39,a,13);
    for(int s:{-1,1}){
      p.oval(c+v*(s*r*.16),r*.47,r*.245,a+.16*s,ink[s<0?1:2]);
    }
    p.poly({o,c+v*(.19*r),c+u*(.27*r)},ink[0]);
    if(r>3.2)p.stem(o,c+v*(.1*r),.13,.08,10);
  }
  p.dot(o,.3*r,13);
  for(int i=0;i<7;i++){
    double a=offset+i*tau/7;
    p.dot(o+P{cos(a),sin(a)}*(.24*r),max(.23,.055*r),10);
  }
  p.dot(o,.11*r,9);
}
void twig(Paper &p,P a,P b,double r,int blossoms){
  P d=b-a,n=P{-d.y,d.x}*(1/hypot(d.x,d.y));
  P c=a+d*.39+n*range(-5,5),e=a+d*.68+n*range(-8,8);
  p.brush(a,c,e,b,r,r*.22,1);
  P offset={0,-r*.72};
  if(r>1.5)p.brush(a+offset,c+offset,e+offset*.5,b,r*.19,.07,20);
  for(int i=0;i<blossoms;i++){
    double t=(.38+.62*double(i+1)/blossoms),v=1-t;
    P at=a*(v*v*v)+c*(3*v*v*t)+e*(3*v*t*t)+b*(t*t*t);
    P end=at+n*range(3.8,11)*(i&1?1:-1)+d*range(.02,.14);
    p.stem(at,end,.57,.29,1);
    double theta=atan2(end.y-at.y,end.x-at.x);
    p.oval(at+(end-at)*.55,2.6,.82,theta+.68,34);
    p.oval(at+(end-at)*.33,2.33,.73,theta-.62,4);
    flower(p,end,range(2.2,4.7),i%4);
    if(i%3==1)flower(p,at,range(1.9,4.3),i%3);
    if(i%2==0)p.dot(end+P{2.8,3.1},1.07,15);
  }
}
void upper(){
  Paper p(-18,-19,156,119);
  p.brush({-15,83},{6,44},{30,48},{61,16},7,3.2,1);
  p.brush({-15,80},{6,41},{30,46},{61,14},1.74,.33,20);
  p.brush({12,58},{23,38},{56,35},{68,13},.54,.07,9);
  twig(p,{47,29},{94,-19},3.9,4);
  twig(p,{49,27},{105,24},2.5,6);
  twig(p,{4,64},{56,55},2.9,5);
  twig(p,{17,52},{37,78},1.5,4);
  twig(p,{40,36},{70,42},1.64,4);
  twig(p,{61,19},{91,32},.77,4);
  twig(p,{21,51},{11,81},1.64,3);
  flower(p,{37,48},6.1,1);
  flower(p,{55,31},5.25,2);
  flower(p,{69,19},5.8,0);
  p.emit("canopy");
}
void distant(){
  Paper p(-32,65,304,96);
  auto ridge=[](double x){
    return 124-30*gaussian((x-45)*.031)-22*gaussian((x-195)*.032)-12*gaussian((x-93)*.055)
      +1.28*sin(x*.27)+.76*sin(x*.57)+.33*sin(x*1.38);
  };
  p.profile(ridge,24,160);
  for(int i=0;i<120;i++){
    double x=range(-32,272),y=ridge(x);
    p.poly({{x,y},{x+range(-9,4),y+12},{x+range(-1,19),y+24}},i%3?23:25);
  }
  p.trim(ridge,8,0,.74);
  auto near=[](double x){
    return 135-13*gaussian((x-2)*.04)-23*gaussian((x-138)*.04)-24*gaussian((x-246)*.049)
      +2*sin(x*.128)+.91*sin(x*.61);
  };
  p.profile(near,23,160);
  p.trim(near,25,0,.86);
  p.emit("farHills");
}
void mountain(){
  Paper p(-42,80,324,83);
  auto ridge=[](double x){
    double dx=x-68,d=fabs(dx);
    return 142-54*exp(-pow(max(0.,d-6)/38,1.28))
      +.65*sin(x*.3)+.35*sin(x*.88);
  };
  p.profile(ridge,27,162);
  for(int i=0;i<130;i++){
    double x=range(-3,134),y=ridge(x),sign=x>68?1:-1;
    double reach=range(6,48);
    p.poly({{x,y+.1},{x+reach*sign,y+58},{x+(reach+range(1,11))*sign,y+58}},i%4==0?28:26);
  }
  auto snow=[&](double x){
    double d=abs(x-68);
    return ridge(x)+max(0.,14-d*.49+2*sin(x*.71)+2.54*sin(x*.4));
  };
  for(int i=0;i<p.w;i++){
    double x=p.x0+(i+.5)/S;
    if(x<31 || x>103)continue;
    int a=int((ridge(x)-p.y0)*S),b=int((snow(x)-p.y0)*S);
    for(int j=a;j<b;j++)p.image[j*p.w+i]=x<68?11:29;
  }
  for(int i=0;i<17;i++){
    double x=range(48,91),y=snow(x);
    double sign=x<68?-1:1;
    p.poly({{x,y-1},{x+range(2,7)*sign,y+range(1,4)},{x+sign*range(1,3),y-1}},x<68?11:29);
  }
  p.trim(ridge,10,0,.54);
  p.trim(ridge,8,1.3,.28);
  for(int i=0;i<24;i++){
    double x=range(-21,189),y=range(126,149);
    p.rect(x,y,x+range(7,41),y+range(.4,2.1),i%4?29:40);
  }
  for(int i=0;i<21;i++){
    double x=range(8,145),y=range(115,131);
    if(y<ridge(x)+1)continue;
    p.rect(x,y,x+range(4,16),y+.46,i%4?28:8);
  }
  p.emit("snow");
}
void pine(Paper &p,P base,double h,int ink,bool gild=false){
  double r=h*.09;
  p.stem(base,base-P{0,h},r*.68,.08,ink);
  for(int i=0;i<7;i++){
    double t=double(i)/7;
    P v=base-P{0,h*(1-.62*t)};
    double span=h*(.066+.235*t);
    p.poly({v,{v.x+span,v.y+h*.28},{v.x,v.y+h*.207},
             {v.x-span*range(.8,1.21),v.y+h*.26}},ink);
    if(gild && i%2==0)p.stem(v,{v.x-span,v.y+h*.26},.13,.22,9);
  }
}
void temple(Paper &p,double x,double y,double k){
  auto v=[&](double i,double j){return P{x+i*k,y+j*k};};
  p.stem(v(0,-52),v(0,-21),.36,.14,1);
  p.dot(v(0,-52),.73,10);
  for(int r=0;r<6;r++){
    p.oval(v(0,-49+r),.82+.22*r,.32,0,9);
  }
  for(int n=0;n<4;n++){
    double w=14-1.5*n,t=-n*8.8;
    p.poly({v(-w*.66,t),v(w*.66,t),v(w*.66,t-7),v(-w*.66,t-7)},37);
    for(int i=-2;i<=2;i++){
      p.stem(v(i*.28*w,t),v(i*.28*w,t-7),.52,.52,1);
      if(i<2)p.stem(v((i+.45)*.28*w,t-.98),v((i+.45)*.28*w,t-5.4),.49,.49,36);
    }
    p.stem(v(-w*.76,t),v(w*.76,t),.91,.91,1);
    p.stem(v(-w*.76,t-.23),v(w*.76,t-.23),.26,.26,10);
    p.poly({v(-w,t-10),v(-.72*w,t-9.6),v(-.4*w,t-11),v(0,t-15),
            v(.4*w,t-11),v(.72*w,t-9.6),v(w,t-10),v(.73*w,t-6.8),v(0,t-6.1),v(-.73*w,t-6.8)},1);
    for(int sign:{-1,1}){
      p.brush(v(sign*w,t-10),v(.73*sign*w,t-8),v(.23*sign*w,t-11),v(0,t-15),.36,.31,9);
      p.dot(v(sign*w,t-10),.47,10);
    }
  }
}
void foothills(){
  Paper p(-48,78,336,95);
  auto hazy=[](double x){return 150-26*gaussian((x-219)*.029)-29*gaussian(x*.025)
    -9*gaussian((x-136)*.049)+.9*sin(x*.28);};
  p.profile(hazy,5,165);
  for(int i=-36;i<282;i+=2)pine(p,{double(i),hazy(i)+2},range(3,11),5);
  p.trim(hazy,6,1,.57);
  auto coast=[](double x){return 163-32*gaussian((x-260)*.025)-18*gaussian((x-191)*.046)
    -32*gaussian((x-2)*.022)-11*gaussian((x-69)*.04)+.73*sin(x*.33);};
  double x=196;
  temple(p,x,coast(x)+1,.9);
  for(int i=-46;i<287;i+=2){
    if(abs(i-194)<10||abs(i-122)<24)continue;
    double h=range(4,16)*(.54+.57*gaussian((i-193)*.05));
    pine(p,{double(i),coast(i)+2},h,3,i%5==0);
  }
  p.profile(coast,3,163);
  p.trim(coast,10,0,.54);
  p.trim(coast,4,2,1.7);
  p.rect(-47,161,287,161.6,7);
  p.rect(-47,162,287,162.4,4);
  for(int i=0;i<21;i++){
    double a=range(-40,251),y=range(161,165);
    p.rect(a,y,a+range(5,28),y+.51,i%2?6:8);
  }
  for(int i=0;i<27;i++){
    double x=range(65,162),y=range(145,156);
    if(y>coast(x)-1)continue;
    p.rect(x,y,x+range(4,14),y+.61,i%3?6:7);
  }
  p.emit("grove");
}
void nearBank(){
  Paper p(-48,130,336,110);
  auto near=[](double x){
    return 184-37*gaussian((x-1)*.021)-13*gaussian((x-68)*.044)-27*gaussian((x-227)*.022)-14*gaussian((x-190)*.065)
      +1.36*sin(.187*x);
  };
  auto bottom=[](double x){return 186-13*gaussian((x+29)*.012)-10*gaussian((x-230)*.019)+.65*sin(.15*x);};
  for(int s:{-1,1}){
    double centre=s<0?18:218;
    for(int i=0;i<33;i++){
      double x=centre+range(-36,33);
      pine(p,{x,near(x)+1},range(4,21),2,i%6==0);
    }
  }
  for(int i=0;i<p.w;i++){
    double x=p.x0+(i+.5)/S,y=near(x);
    double b=bottom(x);
    if(x>108&&x<148)continue;
    y+=max(0.,x-72)*max(0.,187-x)*.006;
    if(x>108)y+=max(0.,187-x)*.64;
    b=min(b,y+40.);
    if(y>b)continue;
    for(int j=max(0,int((y-p.y0)*S));j<min(p.h,int((b-p.y0)*S));j++)p.image[j*p.w+i]=2;
  }
  for(int i=0;i<105;i++){
    double x=range(-22,245);
    if(x>66&&x<187)continue;
    double y=bottom(x)-range(-1,3);
    p.rect(x,y,x+range(3,14),y+.91,range(0,1)>.84?9:3);
  }
  // Rooted outcrops prevent a straight cliff where the headlands taper off.
  for(int sign:{-1,1}){
    const auto shore=[&](double u){return sign<0?u:256-u;};
    for(int i=0;i<24;i++){
      double t=4.*i/96,x=shore(range(42,73)+t*6);
      double y=bottom(x)-1;
      p.oval({x,y},range(5,14),range(1,3),0,2);
    }
    for(int i=0;i<18;i++){
      double x=shore(range(35,82)),y=bottom(x)+range(0.,2.1);
      p.rect(x,y,x+range(2,14),y+.52,i%4?3:9);
    }
  }
  p.emit("bank");
}
void wave(Paper &p){
  for(int k=0;k<5;k++)for(int i=-2;i<14;i++){
    double x=22*i+(k%2)*11,y=216+7*k+12*sin(x*.026);
    if(y<216&&x>63&&x<151)continue;
    p.oval({x,y},11,10,0,k%2?2:21);
    for(int j=0;j<5;j++){
      int c=!j?(k==1?9:5):j%2?41:42;
      p.oval({x,y},11-j*1.83,10-j*1.62,0,c);
      p.oval({x,y+.53},10.8-j*1.83,9.77-j*1.62,0,k%2?2:21);
    }
  }
}
void frame(){
  Paper p(-48,134,336,130);
  wave(p);
  auto left=[](double x){return 176+max(0.,x)*.61+3.2*sin(.093*x);};
  auto right=[](double x){return 170+max(0.,240-x)*.65+2*sin(.164*x);};
  auto border=[&](double x){return min(left(x),right(x));};
  p.profile(border,43,260);
  p.trim(border,9,0,.77);
  p.trim(border,34,2,.42);
  p.brush({-5,217},{22,211},{33,192},{59,196},4,1.46,1);
  p.brush({5,215},{25,205},{33,192},{59,195},1.5,.47,20);
  twig(p,{43,195},{91,219},2.1,9);
  twig(p,{53,196},{84,185},1.5,7);
  twig(p,{28,203},{39,163},2,7);
  twig(p,{55,202},{54,226},1,4);
  flower(p,{57,192},6,1);flower(p,{71,194},5.3,0);
  flower(p,{36,186},5.8,2);flower(p,{51,203},5.3,3);
  for(int i=0;i<28;i++){
    double x=range(175,240),y=right(x)+range(1,12);
    double a=range(-2.71,-1.31),len=range(11,30);
    P v={x,y},d={cos(a),sin(a)};
    p.brush(v,v+P{-4,-7},v+d*(len*.6),v+d*len,.53,.19,1);
    p.oval(v+d*len,range(1.7,4.6),.51,a,i%3==0?9:12);
    P q=v+d*(len*.37);
    p.oval(q,5.92,1,a-.43,2);
    p.stem(q,q+d*4,.27,.08,9);
  }
  for(int i=0;i<144;i++){
    double x=range(24,224),y=border(x)+range(1.7,17);
    p.oval({x,y},range(.27,1.32),range(.16,.72),x,i%4?3:9);
  }
  p.emit("frame");
}
void fibers(){
  // Short silk and bark filaments are blended with a fine, looping grain.
  // Layer placement is continuous at tile boundaries.
  constexpr int G=192;
  double tex[G][G];
  for(auto &row:tex)for(double &v:row)v=range(-4,4)+range(-3,3);
  for(int i=0;i<6100;i++){
    double x=range(0,G),y=range(0,G),a=range(0,tau),len=range(2,11);
    double c=range(-4.7,5.2),dx=cos(a),dy=.63*sin(a);
    for(int j=0;j<len;j++){
      tex[(int(y)+G)%G][(int(x)+G)%G]+=c;
      x+=dx;y+=dy;
    }
  }
  puts("static constexpr int8_t fibers[192][192]={");
  for(auto &row:tex){
    putchar('{');
    for(double v:row)printf("%d,",int(lround(clamp(v,-15.,15.))));
    puts("},");
  }
  puts("};");
  // On the LCD each fibre is at most one 565 step. Encode the visible
  // fibres, preserving the same screen-space seed and threshold as HD.
  vector<unsigned> rows,columns;
  for(auto &row:tex){
    for(int sign:{-1,1}){
      rows.push_back(columns.size());
      for(int i=0;i<240;i++)if(sign*lround(row[i%G])>5)columns.push_back(i);
    }
  }
  rows.push_back(columns.size());
  puts("static constexpr uint16_t grainIndex[]={");
  for(unsigned v:rows)printf("%u,",v);
  puts("};\nstatic constexpr uint8_t grainX[]={");
  for(unsigned i=0;i<columns.size();i++)printf("%u,%s",columns[i],i%24==23?"\n":"");
  puts("};");
}
}
int main(){
  puts("// Generated by papersun/tools/Woodblock.cpp. Independent cut-paper sheets.\n#pragma once\n#include <stdint.h>\nnamespace Encore { namespace Paper {");
  puts("struct Sheet {int x,y,height;const uint16_t *rows;const uint32_t *runs;};");
  puts("static constexpr uint32_t inks[][2]={");
  for(auto ink:inks)printf("  {0x%06x,0x%06x},\n",ink.day,ink.night);
  puts("};");
  distant();mountain();foothills();nearBank();frame();upper();fibers();
  puts("static constexpr int16_t sine[513]={");
  for(int i=0;i<=512;i++)printf("%ld,%s",lround(sin(i*tau/512)*32767),i%16==15?"\n":"");
  puts("};");
  puts("}}");
}
#endif
