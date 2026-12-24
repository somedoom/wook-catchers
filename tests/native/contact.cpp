#include "Ocean.h"
#include <cassert>
#include <cstdio>
#include <cstdlib>

static Ocean o;
static uint16_t frame[57600];

int main(){
  Preset p;
  p.seed=0x7148;
  o.configure(p);
  float shortest=10, longest=0, largestSpread=0;
  int wetInner=0,wetOuter=0;
  for(int f=0;f<420;f++){
    o.release();
    o.draw(frame,1/30.f);
    Point centre={};
    float arc=0, spread=0;
    for(int i=36;i<40;i++){
      centre=centre+o.thread[i][12]*.25f;
      for(int j=1;j<=12;j++)arc+=(o.thread[i][j]-o.thread[i][j-1]).length();
    }
    for(int i=36;i<40;i++)spread+=(o.thread[i][12]-centre).length()*.25f;
    largestSpread=fmaxf(largestSpread,spread/o.scale);
    shortest=fminf(shortest,arc/(4*o.scale));
    longest=fmaxf(longest,arc/(4*o.scale));
    if(f%8==0){
      // Shift the strand away from the fold in physical depth.
      // Only the points that brush a moving fold should pick up drag.
      decltype(o.innerSpeed) inner;
      decltype(o.outerSpeed) outer;
      memcpy(inner,o.innerSpeed,sizeof inner);
      memcpy(outer,o.outerSpeed,sizeof outer);
      o.settleFilamentContact(Ocean::dt60);
      for(int i=0;i<8;i++){
        for(int j=1;j<=o.physicsSpans(40+i);j++){
          const int node=o.innerStart(i)+j;
          if((o.innerSpeed[node]-inner[node]).length()>.0001f)wetInner++;
          o.innerPosition[node].z+=8;
        }
      }
      for(int i=0;i<36;i++){
        for(int j=1;j<=o.physicsSpans(i);j++){
          if((o.outerVelocity(i)[j]-outer[o.outerOffset[i]+j]).length()>.0001f)wetOuter++;
          o.outerPoints(i)[j].z+=8;
        }
      }
      memcpy(o.innerSpeed,inner,sizeof inner);
      memcpy(o.outerSpeed,outer,sizeof outer);
      o.settleFilamentContact(Ocean::dt60);
      for(int i=0;i<8;i++){
        for(int j=1;j<=o.physicsSpans(40+i);j++){
          const int node=o.innerStart(i)+j;
          assert((o.innerSpeed[node]-inner[node]).length()<.0001f);
          o.innerPosition[node].z-=8;
        }
      }
      for(int i=0;i<36;i++){
        for(int j=1;j<=o.physicsSpans(i);j++){
          assert((o.outerVelocity(i)[j]-outer[o.outerOffset[i]+j]).length()<.0001f);
          o.outerPoints(i)[j].z-=8;
        }
      }
      memcpy(o.innerSpeed,inner,sizeof inner);
      memcpy(o.outerSpeed,outer,sizeof outer);
    }
  }
  // Freeze the arm path and advance only the free-edge phase. Each
  // margin should ripple without detaching the opposite seam.
  for(int arm=0;arm<4;arm++){
    float loose=0,sewn=0;
    const double now=o.t;
    for(int k=20;k<=80;k++){
      int j=1+(k-1)/8;
      float h=((k-1)%8+1)/8.f;
      auto a=o.sheet(arm,j,h);
      o.t=now+.25;
      auto b=o.sheet(arm,j,h);
      o.t=now;
      Point delta=b.centre-a.centre,width=b.halfWidth-a.halfWidth;
      loose+=(delta+width).length();
      sewn+=(delta-width).length();
    }
    printf("arm %d, free margin %.3f px, seam %.3f px\n",arm,loose/61,sewn/61);
    assert(loose>sewn*3 && loose/61>.15f && loose/61<4.f);
  }
  // Compare in body units so camera scale cannot mask beat shortening.
  // The 420-frame Studio WebGPU quiet-swim trace spans 4.57–6.90
  // body units in projected arm length and 1.05 in maximum spread.
  // Allow the small difference between its middle lattice column and
  // the pendant spine. Keep the physical reach and spread bounded.
  assert(shortest>4.35f && longest<7.00f);
  assert(largestSpread<1.12f);
  assert(wetInner>0 && wetOuter>0);
  printf("PASS %d inner and %d outer strand contacts and zero impulse in the separated paths\n",wetInner,wetOuter);
  // The exact coverage guard and conservative tile depth must agree
  // for rear, ambiguous, and clearly foreground strand taps.
  int covered=0,foreground=0;
  o.pass=Ocean::Thread;
  for(int n=0;n<57600;n++){
    if(!(o.frameScratch.coverage.bits[n/8]&(1<<(n%8))))continue;
    covered++;
    const int x=n%240,y=n/240;
    const int8_t z=o.foldDepth[(y>>2)*60+(x>>2)];
    assert(z>=-127);
    const auto before=frame[n];
    o.layerDepth=-127;
    o.tap(x,y,255,1);
    assert(frame[n]==before);
    o.layerDepth=z;
    o.tap(x,y,255,200);
    assert(frame[n]==before);
    if(z<=123){
      o.layerDepth=int8_t(z+4);
      assert(!o.behindFold(x,y,n));
      o.tap(x,y,255,1);
      o.tap(x,y,255,200);
      if(frame[n]!=before)foreground++;
    }
  }
  assert(covered>0 && foreground>0);
  printf("PASS %d rear and ambiguous pixels blocked, %d clear foreground pixels drawn\n",covered,foreground);
  memset(frame,0,sizeof frame);
  memset(o.frameScratch.coverage.bits,0,sizeof o.frameScratch.coverage.bits);
  memset(o.foldDepth,0x80,sizeof o.foldDepth);
  memset(o.threadLight,0,sizeof o.threadLight);
  o.pass=Ocean::Thread;
  const int px=120,py=120,at=py*240+px,tile=(py>>3)*30+(px>>3);
  o.layerDepth=20;
  o.markFold(px,py,at);
  o.layerDepth=19;
  o.tap(px,py,255,200);
  assert(o.threadLight[tile]==0);
  o.layerDepth=26;
  for(int i=0;i<5;i++)o.tap(px,py,255,200);
  assert(o.threadLight[tile]==255);
  o.scatterTissue<false,64>(o.ink(Preset::Tentacles,180));
  const unsigned near=frame[at+1],far=frame[at+14];
  assert(near>far && far>0);
  assert(frame[at+30]==0);
  puts("PASS a hidden strand deposits no glow and visible bloom falls off locally");
  memset(frame,0,sizeof frame);
  memset(o.threadLight,0,sizeof o.threadLight);
  o.pass=Ocean::Fabric;
  o.layerDepth=20;
  for(int i=0;i<12;i++)o.tap(px,py,255,200);
  assert(o.threadLight[tile]==255);
  o.scatterTissue<true,78>(o.ink(Preset::Curls,130));
  assert(o.threadLight[tile+3]>0 && frame[at]>0 && frame[at+55]==0);
  puts("PASS the same buffer produces the wider ruffle glow");

  printf("PASS 420 idle frames, length %.3f to %.3f, max spread %.3f\n",
         shortest,longest,largestSpread);
}
