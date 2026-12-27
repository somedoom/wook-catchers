// One Wasm module per performance, using exactly the same scene as the pendant.
// No clock, microphone, storage or network access inside a scene.
#include "Encore.h"
#if ENCORE_SCENE == 1
#include "NightShift.h"
#include "nightshift/Guide.h"
static Encore::NightShift scene;
extern "C" unsigned guide(int side){
  return Encore::NightArt::circuit(scene,(side>0)-(side<0));
}
#elif ENCORE_SCENE == 2
#include "PaperSun.h"
static Encore::PaperSun scene;
#elif ENCORE_SCENE == 3
#include "Quicksilver.h"
static Encore::Quicksilver scene;
#else
#error "Unknown performance"
#endif

static union {uint16_t lcd[240*240];uint32_t hd[720*720];} screen;
extern "C" {
// These modules are freestanding, with the bulk-memory instructions enabled.
void *memcpy(void *d,const void *s,unsigned n){
  return __builtin_memcpy(d,s,n);
}
void *memmove(void *d,const void *s,unsigned n){
  return __builtin_memmove(d,s,n);
}
void *memset(void *d,int c,unsigned n){
  return __builtin_memset(d,c,n);
}
void advance(uint32_t ms,float dt,float x,float y,int pressed,float tiltX,float tiltY,float beat){
  scene.step({ms,dt,x,y,pressed!=0,tiltX,tiltY,beat});
}
void *render(int scale){
  if(scale==1){scene.paint<1>(screen.lcd,0,240);return screen.lcd;}
  if(scale==2)scene.paint<2>(screen.hd,0,480);
  else scene.paint<3>(screen.hd,0,720);
  return screen.hd;
}
}
