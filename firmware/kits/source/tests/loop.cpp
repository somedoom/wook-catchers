#include "../Chumbii/Player.h"
int main(){
 static uint16_t image[57600]; Preferences nv; Player p;
 Serial.n=fread(Serial.buf,1,sizeof(Serial.buf),stdin);assert(Serial.n>8);
 auto frame=[&](Player &a){Serial.pos=0;a.pump(nv);};
 p.init(nv,image);p.begin(2);
 frame(p);assert(p.index==1 && !nv.stored);
 frame(p);assert(p.count==1 && p.playing && p.show(100));
 assert(p.clips[0].bytes==unsigned(Serial.n)); // one JPEG plus two 4-byte headers
 assert(p.show(200) && !memcmp(p.jpeg,Serial.buf+8,Serial.n-8));
 // Rebuild the original two full frame records to exercise legacy migration.
 auto legacy=banksMock[p.bank].mem;
 memcpy(legacy+Serial.n-4,legacy,Serial.n-4);
 // Simulate an upgrade from original firmware with one saved clip.
 nv.stored=false;nv.tag=4+p.bank;
 Player q;q.init(nv,image);assert(q.count==1 && q.playing && q.show(200));
 q.begin(1);frame(q);q.begin(3);for(int i=0;i<3;i++)frame(q);
 assert(q.count==3 && q.slot==2);
 q.begin(1);assert(!q.expected);
 auto check=[&](){
   Player r;r.init(nv,image);assert(r.count==3);
   for(unsigned i=0;i<3;i++){
     r.select(true,nv,i);assert(r.current==(i==0?2:i==1?1:3));
     for(unsigned j=0;j<r.current+1;j++){clockMs+=100;assert(r.show(clockMs));}
   }
 };
 check();
 q.begin(1,1);Serial.buf[4]^=1;frame(q);Serial.buf[4]^=1;assert(!q.expected);check();
 q.begin(2,0);frame(q);clockMs+=11000;q.pump(nv);assert(!q.expected);check();
 nv.fail=true;q.begin(1,2);frame(q);nv.fail=false;check();
 q.begin(2,1);frame(q);frame(q);
 Player r;r.init(nv,image);assert(r.slot==1 && r.current==2 && r.count==3);
 assert(r.removeSlot(1,nv));Player z;z.init(nv,image);assert(z.count==2 && z.clips[1].frames==3);
 assert(z.removeSlot(1,nv) && z.removeSlot(0,nv));
 Player empty;empty.init(nv,image);assert(!empty.count);
 puts("PASS USB JPEG, migration, library, replacement, reboot, deletion and interrupted writes");
}
