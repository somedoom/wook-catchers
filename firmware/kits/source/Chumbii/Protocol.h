#pragma once
#include <stdint.h>
#include <string.h>

struct Preset {
  static constexpr unsigned length=58;
  int hue=0;
  uint32_t seed=0x7148;
  enum Part { Bell, Rim, Underside, Curls, Tentacles, Count };
  uint32_t rgb[Count]={};
  bool parts=false;

  static uint16_t checksum(const char *p,size_t n){
    uint16_t crc=0xffff;
    for(size_t i=0;i<n;i++){
      crc^=uint16_t(uint8_t(p[i]))<<8;
      for(int b=0;b<8;b++)crc=uint16_t((crc<<1)^((crc&0x8000)?0x1021:0));
    }
    return crc;
  }
  static bool hex(const char *p,int n,uint32_t &out){
    out=0;
    while(n--){
      char c=*p++;
      if(c>='0'&&c<='9')out=out*16+(c-'0');
      else if(c>='a'&&c<='f')out=out*16+(c-'a'+10);
      else return false;
    }
    return true;
  }
  bool decode(const char *p,size_t n){
    Preset next;
    next.parts=n==length && !memcmp(p,"CHUM2 ",6);
    if(!next.parts && (n!=18 || memcmp(p,"CHUM1 ",6)))return false;
    for(int i=6;i<9;i++){
      if(p[i]<'0'||p[i]>'9')return false;
      next.hue=10*next.hue+p[i]-'0';
    }
    if(next.hue>359 || p[9]!=' ' || !hex(p+10,8,next.seed))return false;
    if(next.parts){
      for(int i=0;i<Count;i++)
        if(p[18+7*i]!=' ' || !hex(p+19+7*i,6,next.rgb[i]))return false;
      uint32_t crc;
      if(p[53]!=' ' || !hex(p+54,4,crc) || crc!=checksum(p,53))return false;
    }
    *this=next;
    return true;
  }
};

struct Receiver {
  char buf[Preset::length+2]={};
  unsigned used=0;
  uint32_t last=0;
  bool ready(uint32_t now) {
    if(used && now-last>1000) used=0;
    if(used || now-last<1600)return false;
    last=now; return true;
  }
  template<class Store> int receive(char c,uint32_t now,Preset &active,Store save) {
    last=now;
    if(c!='\n'){
      if(used<sizeof(buf))buf[used++]=c;
      return 0;
    }
    unsigned n=used; used=0;
    if(n && buf[n-1]=='\r') --n;
    Preset candidate;
    if(!candidate.decode(buf,n))return -1;
    buf[n]=0;
    if(!save(buf))return -1;
    active=candidate;
    return 1;
  }
};
