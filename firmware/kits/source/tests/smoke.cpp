#include <cassert>
#include <cstdio>
#include <string>
#include "../Chumbii/Protocol.h"
#include "../Chumbii/Ocean.h"

int main(){
  Receiver rx; Preset p;
  std::string saved;
  auto feed=[&](std::string s,bool ok=true){
    int r=0;
    for(char c:s)r=rx.receive(c,2000,p,[&](char *value){if(ok)saved=value;return ok;});
    return r;
  };
  assert(!rx.ready(1599) && rx.ready(1600));
  assert(feed("CHUM1 237 deadbeef\n")==1 && p.hue==237 && p.seed==0xdeadbeef);
  assert(feed("CHUM1 360 deadbeef\n")==-1);
  assert(feed("CHUM1 359 badcafe0\n",false)==-1 && p.hue==237);
  assert(feed("CHUM1 123 ffffffg0\n")==-1);
  assert(feed(std::string(80,'x')+"CHUM1 099 12345678\n")==-1);
  assert(feed("CHUM1 000 00000000\r\n")==1);
  Preset boot;
  assert(boot.decode(saved.data(),saved.size()) && !boot.hue && !boot.seed);
  Ocean o; uint16_t pixels[57600];
  o.configure(0,0x41290);
  for(int frame=0;frame<600;frame++){
    if(frame==121 || frame==128)o.touch(o.pos.x,o.pos.y);
    if(frame==122 || frame==129)o.release();
    if(frame==129)assert(o.t-o.burst<.2);
    if(frame>=180 && frame<225){
      float phi=(frame-180)*.15f;
      o.touch(o.pos.x+42*cosf(phi),o.pos.y+42*sinf(phi));
    }
    if(frame==225){assert(o.spin);o.release();}
    if(frame==275)o.call();
    if(frame>=340)o.touch(frame%240,239-frame%240);
    o.draw(pixels,1/30.f);
    if(frame<120)fwrite(pixels,2,57600,stdout);
    for(auto &strand:o.thread)for(auto &pt:strand)assert(std::isfinite(pt.x)&&std::isfinite(pt.y));
  }
}
