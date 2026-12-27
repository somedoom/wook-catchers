#include "../Chumbii/Player.h"
// Input is a sequence of uint32 little-endian lengths and JPEG payloads.
int main(){
 static uint16_t pixels[57600];
 Preferences nv; Player p;
 p.init(nv,pixels);
 unsigned frames=0,n=0,total=0;
 while(fread(&n,4,1,stdin)==1){
   assert(n && n<=Player::maxFrame && !fseek(stdin,n,SEEK_CUR));
   total+=n+4;frames++;
 }
 assert(frames && frames<=720);
 rewind(stdin);p.begin(frames);
 for(unsigned i=0;i<frames;i++){
   assert(fread(&n,4,1,stdin)==1);
   assert(fread(Serial.buf+8,1,n,stdin)==n);
   uint32_t crc=crc32_le(0,Serial.buf+8,n);
   memcpy(Serial.buf,&n,4);memcpy(Serial.buf+4,&crc,4);
   Serial.n=n+8;Serial.pos=0;p.pump(nv);assert(p.index==i+1);
 }
 assert(p.count==1 && p.clips[0].bytes<=total);
 Player r;r.init(nv,pixels);assert(r.current==frames);
 for(int pass=0;pass<2;pass++){
   rewind(stdin);
   for(unsigned i=0;i<frames;i++){
     assert(fread(&n,4,1,stdin)==1 && fread(Serial.buf,1,n,stdin)==n);
     memset(r.jpeg,0,sizeof r.jpeg);
     clockMs+=84;assert(r.show(clockMs));
     assert(!memcmp(r.jpeg,Serial.buf,n));
   }
 }
 printf("PASS %u frames twice after restart, %u -> %u bytes\n",frames,total,p.clips[0].bytes);
}
