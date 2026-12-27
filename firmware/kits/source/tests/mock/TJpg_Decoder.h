#pragma once
#include <tjpgd.h>
#include <assert.h>
#include <stdio.h>
#include <zlib.h>
struct Input{const uint8_t *p; size_t n;};
using CB=bool(*)(int16_t,int16_t,uint16_t,uint16_t,uint16_t*);
static CB callback;
static int output(JDEC*,void* pixels,JRECT* r){
  return callback(r->left,r->top,r->right-r->left+1,r->bottom-r->top+1,(uint16_t*)pixels);
}
static size_t getBytes(JDEC* jd,uint8_t *buf,size_t n){
  auto &s=*(Input*)jd->device;
  if(n>s.n)n=s.n;
  if(buf)memcpy(buf,s.p,n);
  s.p+=n;s.n-=n;return n;
}
struct Decoder{
  JDEC jd={}; Input in; uint32_t pool[2048];
  void setCallback(CB f){callback=f;}
  JRESULT getJpgSize(uint16_t*w,uint16_t*h,uint8_t*p,unsigned n){
    in={p,n};auto r=jd_prepare(&jd,getBytes,pool,sizeof(pool),&in);*w=jd.width;*h=jd.height;return r;
  }
  JRESULT drawJpg(int,int,uint8_t*,unsigned){return jd_decomp(&jd,output,0);}
} TJpgDec;
static unsigned clockMs;
unsigned millis(){return clockMs;}
struct UART{
 uint8_t buf[33000];int n=0,pos=0;
 bool available(){return pos<n;}
 int read(){return buf[pos++];}
 void println(const char*s){puts(s);}
 void print(const char*s){fputs(s,stdout);}
 void print(unsigned n){::printf("%u",n);}
} Serial;
struct Preferences {
  unsigned tag=0;bool play=false;
  unsigned last=0; uint8_t blob[48]={}; bool stored=false,fail=false;
  bool isKey(const char*){return stored;}
  size_t getBytes(const char*,void *d,size_t n){assert(n==48);memcpy(d,blob,n);return n;}
  size_t putBytes(const char*,const void *d,size_t n){if(fail)return 0;assert(n==48);stored=true;memcpy(blob,d,n);return n;}
  unsigned getUInt(const char* k,unsigned){return strcmp(k,"loop")?last:tag;}
  int putUInt(const char*,unsigned t){last=t;return 4;}
  bool getBool(const char*,bool){return play;}
  void putBool(const char*,bool b){play=b;}
};
struct esp_partition_t{unsigned size=@@bank_c@@; uint8_t mem[@@bank_c@@];} banksMock[2];
const int ESP_PARTITION_TYPE_DATA=1, ESP_PARTITION_SUBTYPE_ANY=0, ESP_OK=0;
esp_partition_t* esp_partition_find_first(int,int,const char *s){return &banksMock[s[4]-'0'];}
int esp_partition_erase_range(const esp_partition_t*p,unsigned i,unsigned n){assert(i%4096==0 && n%4096==0 && i+n<=p->size);memset((void*)(p->mem+i),255,n);return 0;}
int esp_partition_write(const esp_partition_t*p,unsigned i,const void*d,unsigned n){assert(i+n<=p->size);memcpy((void*)(p->mem+i),d,n);return 0;}
int esp_partition_read(const esp_partition_t*p,unsigned i,void*d,unsigned n){assert(i+n<=p->size);memcpy(d,p->mem+i,n);return 0;}
unsigned crc32_le(unsigned c,const uint8_t*p,unsigned n){return crc32(c,p,n);}
