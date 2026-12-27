#pragma once
#include <stdint.h>
#ifdef __wasm__
#define ENCORE_MATH(name) __attribute__((import_module("math"),import_name(#name))) float name##f(float)
extern "C" {
ENCORE_MATH(sin); ENCORE_MATH(cos); ENCORE_MATH(exp); ENCORE_MATH(log);
ENCORE_MATH(atan); ENCORE_MATH(acos); ENCORE_MATH(asin); ENCORE_MATH(tan);
__attribute__((import_module("math"),import_name("pow"))) float powf(float,float);
__attribute__((import_module("math"),import_name("atan2"))) float atan2f(float,float);
__attribute__((import_module("math"),import_name("fmod"))) float fmodf(float,float);
inline float sqrtf(float x){return __builtin_sqrtf(x);}
inline float floorf(float x){return __builtin_floorf(x);}
inline float ceilf(float x){return __builtin_ceilf(x);}
inline float fabsf(float x){return __builtin_fabsf(x);}
inline float fminf(float x,float y){return x<y?x:y;}
inline float fmaxf(float x,float y){return x>y?x:y;}
inline long lroundf(float x){return long(x+(x<0?-.5f:.5f));}
inline float roundf(float x){return float(lroundf(x));}
}
#undef ENCORE_MATH
#else
#include <math.h>
#include <string.h>
#endif

namespace Encore {
struct Input {
  uint32_t ms; // Time in this scene. Starts at zero, may wrap.
  float dt;    // Seconds since last frame, capped to .1
  float x,y;   // Touch point in 240px space, retained during release
  bool down;
  float tiltX,tiltY; // -1..1, positive toward lower right
  float beat; // 0..1 smoothed mic hit level
};
inline uint16_t rgb565(unsigned r,unsigned g,unsigned b){
  return uint16_t((r&248)<<8 | (g&252)<<3 | b>>3);
}
inline uint32_t rgba(unsigned r,unsigned g,unsigned b){
  return 0xff000000u|(b<<16)|(g<<8)|r;
}
}
