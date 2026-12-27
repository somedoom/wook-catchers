// Optional offline art source. Build with a host C++11 compiler, then pass a new Relief.h output path.
#include <stdint.h>
#include <initializer_list>
#include <algorithm>
#include <cstdlib>
#include <cstdio>
#include <cmath>
#include <cstring>
using namespace std;
typedef uint8_t U;
constexpr int W=128, H=80;
U img[3][H][W]{};
int sheet=0;
const uint32_t palette[3][16]={
 {0x000000,0x0c071c,0x20152b,0x4b2135,0x883e2c,0xc66b34,0xef9c4c,0xffd77b,0xfff9c5,0x123b66,0x22acc1,0x69ffff,0xff3153,0x962637,0xf57634,0xffd455},
 {0x000000,0x10071e,0x2d1535,0x602034,0x9e3023,0xd35b2c,0xfc943b,0xffd753,0xfffad7,0x174466,0x37abbe,0x6cffff,0xff2251,0xff2735,0xff5b0e,0xffba2b},
 {0x000000,0x090823,0x1c1642,0x46215b,0x8c2748,0xc53b56,0xf96936,0xffbc54,0xfff4a3,0x073372,0x0083ce,0x46fffa,0xff3390,0xfa0861,0xff60c8,0xffd4f7}
};
void put(int x,int y,int c){if(x>=0&&y>=0&&x<W&&y<H)img[sheet][y][x]=U(c);}
void line(int x,int y,int X,int Y,int c,int n=1){
 int a=abs(x-X),b=abs(y-Y),k=max(a,b);k=max(1,k);
 for(int i=0;i<=k;i++){
  int sx=lround(x+(X-x)*double(i)/k),sy=lround(y+(Y-y)*double(i)/k);
  for(int dy=0;dy<n;dy++)for(int dx=0;dx<n;dx++)put(sx+dx-n/2,sy+dy-n/2,c);
 }
}
void rect(int x,int y,int X,int Y,int c){for(int i=y;i<=Y;i++)for(int j=x;j<=X;j++)put(j,i,c);}
struct Point{int x,y;};
void poly(initializer_list<Point> P,int c){
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
  bool inside=false;auto b=*(P.end()-1);
  for(auto a:P){
   if((a.y>y)!=(b.y>y) && x<((b.x-a.x)*float(y-a.y))/(b.y-a.y)+a.x)inside=!inside;
   b=a;
  }
  if(inside)put(x,y,c);
 }
}
void circle(double x,double y,double r,int c){
 for(int u=int(x-r-1);u<=x+r+1;u++)for(int v=int(y-r-1);v<=y+r+1;v++)
 if((x-u)*(x-u)+(y-v)*(y-v)<=r*r)put(u,v,c);
}
void arc(double x,double y,double r,double a,double b,int c,int w=1){
 int n=max(3,int(abs(a-b)*r*3));
 for(int j=0;j<=n;j++){
   double z=a+(b-a)*j/n;
   int u=int(lround(x+r*cos(z))),v=int(lround(y+r*sin(z)));
   for(int k=0;k<w;k++)put(u,v+k,c);
 }
}
void lamp(int x,int y,int c){
 line(x-1,y,x+1,y,c);line(x,y-1,x,y+1,c);put(x,y,8);
}
void rod(int x,int y,int Y,int c=5){
 line(x,y,x,Y,1,5);line(x-1,y,x-1,Y,c-1);line(x,y,x,Y,c+1);line(x+1,y,x+1,Y,c-2);
 for(int j=y+3;j<=Y-2;j+=11){rect(x-2,j,x+2,j+2,1);rect(x-2,j,x+1,j,c+1);rect(x-2,j+1,x+1,j+1,c-2);}
}
void duct(int x,int y,int X,int c=5){
 rect(x,y-2,X,y+2,1);rect(x,y-1,X,y-1,c);rect(x,y,X,y,c-1);rect(x,y+1,X,y+1,c-2);
 for(int j=x+1;j<=X-2;j+=9){rect(j,y-2,j+1,y+2,2);rect(j,y-2,j,y+1,c-1);put(j,y-2,c+1);}
}
void truss(int x,int y,int X,int h){
 rect(x,y,X,y+h,1);line(x,y,X,y,5);line(x,y+1,X,y+1,3);line(x,y+h-1,X,y+h-1,4);
 for(int i=x+1;i<X-3;i+=6){
  line(i,y+h-2,i+3,y+2,4);line(i+3,y+2,i+6,y+h-2,3);
  put(i+3,y+2,6);put(i,y+h,6);
 }
}
void face(){
 // Riveted arcade and two chimneys.
 poly({{0,65},{0,35},{51,36},{60,53},{31,57},{12,64},{4,78}},1);
 line(0,75,11,62,4,3);line(0,73,11,60,1);line(10,62,38,55,6);line(4,71,14,61,5);
 for(int j=0;j<3;j++){
  arc(-13,81,35-6*j,-1.1,-.15,5-j);
  arc(-13,81,36-6*j,-1.1,-.15,2);
 }
 line(0,6,40,29,1);line(0,13,41,39,2,2);line(0,28,61,37,5);
 truss(0,36,45,8);
 for(int z=0;z<3;z++)duct(0,46+z*5,46);
 for(int x:{6,15}){
  int y=x==6?17:25;
  rod(x,y,49);rod(x+4,y+5,42);
  rect(x-3,y+3,x+3,y+22,1);
  rect(x-2,y+5,x+2,y+21,9);
  rect(x-1,y+6,x,y+21,10);line(x-1,y+6,x-1,y+18,11);
  for(int j=y+8;j<y+21;j+=5)line(x-2,j,x+2,j,2);
  rect(x-3,y+1,x+3,y+3,4);line(x-3,y+1,x+3,y+1,7);
  line(x,y,x,y-8,1);lamp(x,y-7,12);
 }
 // Clockwork side wheel wells.
 const int rim[]={1,5,6,4,1};
 for(int radius:{11,10,9,8,7})circle(27,44,radius,rim[11-radius]);
 circle(27,44,5,9);circle(27,44,4,1);
 for(int i=0;i<12;i++){
  double a=i*M_PI/6;
  put(lround(27+9*cos(a)),lround(44+9*sin(a)),7);
 }
 for(int j=0;j<5;j++)put(2+j*3,52,13+j%3);
 // Crown, keystone and pendant counterweight.
 poly({{41,20},{48,7},{56,6},{62,0},{64,0},{64,40}},1);
 line(48,8,56,7,6);line(56,8,62,2,7);
 line(48,11,60,10,4);line(50,12,60,11,5);
 line(56,74,62,78,1,3);rect(60,70,66,78,1);
 rect(62,71,63,78,5);rect(62,73,63,77,11);
 for(int j=0;j<4;j++)line(40+j*4,60,40+j*4,65+j,3+j);
 // Rose gold bezel and luminous blue enamel.
 const float cx=63.5f,cy=38.5f;
 for(int y=0;y<H;y++)for(int x=0;x<64;x++){
  double X=x-cx,Y=y-cy,r=sqrt(X*X+Y*Y),t=atan2(X,-Y);
  double f=cos(t*36),b=sin(t*12);
  if(r>31.6 && (r>34.2||f<-.35))continue;
  int c=1;
  if(r>31.7)c=r>33.6?1:4;
  else if(r>30.3)c=1;
  else if(r>29.2)c=Y<0?7:6;
  else if(r>27.7)c=b<-.35?4:b<.4?5:6;
  else if(r>26.5)c=2;
  else if(r>25.6)c=7;
  else if(r>24.3)c=3;
  else if(r>23.5)c=6;
  else if(r>17.1)c=1;
  else if(r>16.3)c=5;
  else if(r>14.8)c=2;
  else if(r>14.0)c=10;
  else if(r>12)c=9;
  else c=Y<0?9:2;
  if(r>18&&r<23.7&&cos(t*12)>.855)c=8;
  if(r>21&&r<23.7&&cos(t*48)>.3)c=7;
  if(r>12&&r<14&&cos(t*24)>.46)c=11;
  if(r>5.5&&r<12&&cos(t*12)>.82)c=10;
  if(r>27&&r<30&&cos(t*12)>.93)c=8;
  put(x,y,c);
 }
 for(int y:{17,58}){line(62,y,62,y+3,8);line(61,y,63,y,8);}
 circle(cx,cy,6.4,5);circle(cx,cy,5.3,1);circle(cx,cy,3.6,7);
}
void furnace(){
 // A rail with paired furnace stacks, cables and twin fireboxes.
 line(0,10,32,25,1);line(0,20,29,29,1);line(0,19,29,28,3);
 poly({{0,37},{29,36},{46,48},{66,48},{66,61},{39,70},{2,78}},1);
 truss(0,48,64,12);duct(0,62,64);line(0,68,54,66,4);line(0,70,38,68,6);
 for(int x:{4,12,46,52}){
  int top=x==4?8:x==12?20:x==46?5:12;
  rod(x,top,48);
  rect(x-2,top,x+2,top+3,1);rect(x-2,top,x+1,top+1,6);line(x-2,top,x+2,top,13+x%3);
  rect(x-1,top-2,x+1,top-1,13+x%3);
  line(x,top+5,x,top+27,12);
  for(int y=top+7;y<44;y+=4)line(x-2,y,x+2,y,1);
 }
 line(0,0,12,32,2);line(43,12,63,29,1);
 for(int x:{5,49}){
  rect(x-3,34,x+4,65,2);rect(x-2,35,x+2,64,1);
  rect(x-1,35,x+1,64,10);rect(x,36,x,60,11);
  for(int y=38;y<63;y+=5){line(x-2,y,x+2,y,2);put(x,y-1,8);}
 }
 // Furnace doors with a hot, stepped interior.
 int a=28;
 line(a,3,a,19,1);lamp(a,3,12);
 circle(a,29,14,1);
 for(int i=-10;i<=10;i++){
  int y=27-int(sqrt(121-i*i));
  line(a+i,y,a+i,50,3+(abs(i)%4==0));
  put(a+i,y,6);
  if(i%5==0)line(a+i,y+3,a+i,28,6);
 }
 for(int y:{27,55,69})duct(a-16,y,a+16,6);
 for(int x:{a-12,a+12})rod(x,26,70);
 const int rim[]={1,6,4,1};
 for(int radius:{11,10,9,8})circle(a,40,radius,rim[11-radius]);
 rect(a-11,40,a+11,65,1);
 rect(a-10,40,a+10,65,5);rect(a-9,40,a+9,65,3);
 rect(a-8,40,a+8,65,1);
 for(int y=34;y<64;y++)for(int x=-7;x<=7;x++){
  if(y<40 && (40-y)*(40-y)+x*x>49)continue;
  int flame=(2*x*x+y*17+x*21)&15;
  int c=13+(y/4+(x*x)/9)%3;
  if(y>54+flame/4&&abs(x)<5)c=8;
  if(y>49&&abs(x)<5&&flame>11)c=7;
  if(x%4==0||y==48||y==58)c=3;
  put(a+x,y,c);
 }
 for(int y:{27,66}){
  rect(a-8,y-1,a+8,y+1,1);
  for(int j=0;j<=5;j++)rect(a-8+j*3,y,a-7+j*3,y,13+j%3);
 }
 for(int j=-2;j<=2;j++){
   line(a+j*4,71,a+j*4,74,2,2);put(a+j*4,74,j%2?10:7);
 }
 // Central scrolled lintel.
 for(int y:{40,49,58})duct(56,y,64,6);
 circle(63.5,47,10.5,1);circle(63.5,47,9.5,5);circle(63.5,47,8.2,2);
 for(int j=0;j<5;j++)line(62-j,43+j,63,43+j,15-j%3);
 for(int j=0;j<4;j++)line(59+j,48+j,63,48+j,13+j%3);
 line(0,74,8,73,10);
}
void shrine(){
 // Overhead neon phoenix. Its wing tips stay open to the sky.
 line(0,10,44,34,2);line(0,12,44,36,9);
 line(12,0,38,50,1);
 line(0,60,42,65,9);line(0,62,42,67,10);
 line(0,65,28,73,3);
 for(int x:{3,9,15}){rod(x,46+x/3,65);lamp(x,44+x/3,12);}
 truss(0,53,58,7);
 for(int j=0;j<6;j++)rect(4+j*4,58,6+j*4,58,13+j%3);
 line(8,50,8,71,1);line(8,63,8,71,13);lamp(8,71,8);
 line(19,51,19,68,1);line(19,63,19,68,10);lamp(19,68,11);
 poly({{46,34},{32,26},{12,6},{3,4},{8,26},{19,40},{34,52},{51,62},{61,74},{64,79},{64,34}},1);
 // Layered swept wing.
 for(int j=0;j<6;j++){
   const int x=3+3*j,y=2+8*j,u=40+j*2,v=30+j*5;
   poly({{u,v},{x+13,y+8},{x,y},{x+4,y+11},{u-11,v+5},{u,v+6}},1);
   poly({{u,v+1},{x+13,y+9},{x+2,y+2},{x+6,y+10},{u-10,v+4},{u,v+4}},9);
   line(x+1,y+1,x+12,y+8,11);line(x+12,y+8,u,v,10);
   line(x+6,y+8,u-3,v+3,13+j%3);
   line(x+9,y+11,u-4,v+5,12);put(x+5,y+6,8);
 }
 for(int j=0;j<5;j++){
   int x=29+j*5,y=5+j*3,X=46+j*3,Y=43+j*2;
   poly({{x,y},{x+1,y+15},{X-4,Y+4},{X+3,Y},{x+8,y+15}},1);
   poly({{x+1,y+3},{x+3,y+13},{X-3,Y},{X+1,Y},{x+7,y+14}},4);
   line(x+1,y+1,X-2,Y-1,13+j%3,2);line(x+3,y+4,X,Y-5,8);line(x+6,y+10,X+1,Y-1,6);
 }
 // Crest and eye.
 poly({{62,27},{54,18},{51,26},{52,38},{39,40},{47,52},{55,60},{58,72},{63,79},{64,78},{64,21}},1);
 poly({{64,74},{54,54},{47,47},{43,40},{56,45},{59,32},{64,37}},10);
 line(46,43,54,49,11,2);line(54,49,61,64,11,2);
 line(55,40,60,52,1,3);line(55,39,61,54,13,2);
 line(52,26,61,38,14,3);line(54,19,61,31,12,2);
 line(63,20,63,37,7);lamp(63,19,8);
 circle(63.5,39.5,8.5,1);circle(63.5,39.5,7,5);circle(63.5,39.5,5.7,2);
 line(57,36,63,41,8,2);line(57,38,62,41,11);
 line(61,43,63,47,7,2);rect(63,42,63,48,8);
 line(60,53,63,58,15,2);line(62,63,63,69,15,2);put(63,76,11);
}

// Small cut brass vane. Its luminous inlay takes the colour of each
// hinge on the ship. Four bits per sample at the high display resolution.
static int feather(int x,int y){
  const double t=(x-42)/46.;
  const int top=1+int(floor(5*t*t-.3*max(0,x-65)));
  const int base=18-int(floor(4*t*t+.224*max(0,x-51)+.5*max(0,x-79)));
  const int a=y-top,b=base-y;
  if(a<0||b<0)return 0;
  if(!a||!b||x==0||x==87)return 1;
  if(a==1)return x<49?7:8;
  if(a==2)return x<49?6:7;
  if(b==1)return x<49?4:5;
  if(b==2||a==3)return 3;
  if(b==3)return x>56?6:4;
  if(a==4)return 2;
  const int diamond=10*abs(x-38)+19*abs(y-10);
  if(diamond<80)return diamond<40?8:6;
  if(x<23||x>64)return a<7?11:9;
  int seam=(x+y)%12;
  if(seam<2)return 4;
  if(seam==2)return 7;
  if(seam==3)return 3;
  if(a==5)return 9;
  return b==5?11:10;
}
int main(int argc,char**argv){
 if(argc!=2)return 1;
 face();sheet=1;furnace();sheet=2;shrine();
 FILE*f=fopen(argv[1],"w");
 if(!f)return 2;
 fprintf(f,"// Paired halves of the station clock, twin refinery and neon phoenix.\n// Each packed column is 80 pixels high. The high nibble is the lower pixel.\n#pragma once\n#include <stdint.h>\nnamespace Encore { namespace NightArt {\nstatic const uint8_t relief[3][64][40]={\n");
 for(int k=0;k<3;k++){
  fprintf(f," {\n");
  for(int x=0;x<64;x++){
    fprintf(f,"  {");
    for(int y=0;y<80;y+=2)fprintf(f,"%s%u",y?",":"",unsigned(img[k][y][x]+16*img[k][y+1][x]));
    fprintf(f,"},\n");
  }
  fprintf(f," },\n");
 }
 fprintf(f,"};\n// First and last painted rows. Leave three texels on either side for\n// horizontal ripples in the mirrored version of each ornament.\nstatic const uint8_t spanRows[3][64][2]={\n");
 for(int k=0;k<3;k++){
   fprintf(f," {\n");
   for(int x=0;x<64;x++){
     int lo=80,hi=0;
     for(int q=max(0,x-3);q<=min(63,x+3);q++)for(int y=0;y<80;y++)if(img[k][y][q]){
       lo=min(lo,y);hi=max(hi,y+1);
     }
     if(!(x%12))fprintf(f,"  ");
     fprintf(f,"{%d,%d},",lo,hi);
     if(x%12==11||x==63)fprintf(f,"\n");
   }
   fprintf(f," },\n");
 }
 fprintf(f,"};\nstatic const uint16_t metal[3][16]={\n");
 for(int k=0;k<3;k++){
  fprintf(f," {");
  for(int i=0;i<16;i++){
   uint32_t v=palette[k][i];fprintf(f,"0x%04x,",((v>>8)&0xf800)|((v>>5)&0x7e0)|((v>>3)&31));
  }
  fprintf(f,"},\n");
 }
 fprintf(f,"};\nstatic const uint8_t feather[880]={\n");
 for(int y=0;y<20;y++){
  fprintf(f," ");
  for(int x=0;x<88;x+=2)fprintf(f,"%d,",feather(x,y)+16*feather(x+1,y));
  fprintf(f,"\n");
 }
 fprintf(f,"};\n}}\n");
 return fclose(f)?3:0;
}
