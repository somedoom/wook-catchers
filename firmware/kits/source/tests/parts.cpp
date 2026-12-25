#include <cassert>
#include <cstdio>
#include <string>
#include <cstdint>
#include "../Chumbii/Navigation.h"
#include "../Chumbii/Protocol.h"
#include "../Chumbii/Ocean.h"
#if INCLUDE_OUROBOROS
struct GFXcanvas16 {
 void fillScreen(int){} void drawPixel(int,int,int){} void drawCircle(int,int,int,int){}
 void fillCircle(int,int,int,int){} void drawLine(int,int,int,int,int){}
 void fillTriangle(int,int,int,int,int,int,int){} void setTextSize(int){} void setTextColor(int){}
 void setCursor(int,int){} void print(int){} void print(const char*){}
};
#include "../Chumbii/Ouroboros.h"
#endif
int main(int argc,char **argv){
  Navigation nav;
  assert(nav.count()==INCLUDE_CHUMBII+INCLUDE_ORBIT+INCLUDE_OUROBOROS);
  if(!nav.count()){
    nav.button(true,60);nav.button(true,100);nav.button(false,150);nav.button(false,190);
    assert(nav.hold(920)==Navigation::None && nav.menu);
  }
  nav.saved=3;
  for(int i=0;i<Navigation::Saved;i++){
    nav.row=i;nav.choose(0);assert(nav.selected==i && !nav.menu);nav.hold(22);
  }
  nav.row=Navigation::Saved;nav.choose(0);assert(nav.page==Navigation::Library);
#if INCLUDE_OUROBOROS
  Serpent serpent;
  serpent.update(33,false,0,0);
  serpent.update(66,true,120+serpent.chain[0].x,120+serpent.chain[0].y);
  serpent.update(99,true,120,120);assert(serpent.state==Serpent::Pull);
  for(int i=4;i<65;i++)serpent.update(i*33,false,0,0);
  assert(serpent.score>=1 && serpent.state==Serpent::Swim);
  // A tight circular coil with the tail crossing the snout.
  serpent.angle=1.570796f;
  serpent.count=32;
  for(int i=0;i<32;i++)serpent.chain[i]=serpent.direction(-i*.2f)*20;
  assert(serpent.bitten());
  serpent.step(0);assert(serpent.state==Serpent::Return);
  for(int i=65;i<130;i++)serpent.update(i*33,false,0,0);
  assert(serpent.state==Serpent::Ring && serpent.best>=1);
#endif
#if INCLUDE_CHUMBII
  std::string line="CHUM2 122 deadbeef 33aa55 00ffff 334488 f84477 dddddd";
  char crc[6];snprintf(crc,sizeof crc," %04x",Preset::checksum(line.data(),line.size()));line+=crc;
  if(argc>1){
    char data[80];FILE *f=fopen(argv[1],"r");assert(f && fgets(data,sizeof data,f));fclose(f);
    line=std::string(data,58);
  }
  Preset active;Receiver rx;std::string saved;
  auto feed=[&](std::string value,bool ok=true){
    int r=0;
    for(char c:value)r=rx.receive(c,500,active,[&](const char *s){if(ok)saved=s;return ok;});
    return r;
  };
  assert(feed("CHUM1 059 123abcde\n")==1 && !active.parts);
  assert(feed(line+"\n",false)==-1 && active.hue==59);
  assert(feed(line+"\r\n")==1 && active.parts && saved==line);
  for(int i=0;i<58;i++){
    std::string wrong=line;wrong[i]=wrong[i]=='0'?'1':'0';
    assert(feed(wrong+"\n")==-1 && saved==line);
  }
  assert(feed(line+"xyz\n")==-1 && feed(line.substr(0,45)+"\n")==-1);
  Preset boot;assert(boot.decode(saved.data(),saved.size()) && boot.parts);
  // Intermediate alpha must never leak one RGB565 channel into another.
  for(int w=0;w<=256;w++){
    assert(Ocean::mix565(0xf800,0x001f,w)==(((31*(256-w)+128)/256)<<11 | (31*w+128)/256));
    assert(Ocean::mix565(0x07e0,0,w)==((63*(256-w)+128)/256)<<5);
  }
  Ocean o;o.configure(boot);
  const int mid[]={130,181,91,130,108};
  for(int i=0;i<5;i++){
    uint32_t v=std::stoul(line.substr(19+i*7,6),nullptr,16);
    assert(v==boot.rgb[i] && o.paint[i][mid[i]]==Ocean::rgb(v>>16,(v>>8)&255,v&255));
  }
  static uint16_t pix[57600],other[57600];
  for(int i=0;i<5;i++){
    Preset altered=boot;altered.rgb[i]^=0xffffff;
    Ocean a,b;a.configure(boot);b.configure(altered);
    a.draw(pix,.033f);b.draw(other,.033f);
    assert(memcmp(pix,other,sizeof pix));
  }
  for(int i=0;i<180;i++){
    o.draw(pix,1.f/30);
    if(argc>2 && i%30==0)fwrite(pix,2,57600,stdout);
  }
  o.burst=o.t;o.draw(pix,.03f);assert(!o.usingParts);
  o.t+=5;o.draw(pix,.03f);assert(o.usingParts);
#endif
}
