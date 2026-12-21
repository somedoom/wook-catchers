#include "Ocean.h"
#include <cassert>
#include <cstdio>

static Ocean pet;

int main(){
  pet.configure(0,0x7148);
  const Point centre=pet.project({0,.38f},pet.ray(0));
  assert(pet.hitsBell(centre));
  assert(!pet.hitsBell({0,0}));
  assert(!pet.hitsBell({240,240}));
  pet.touch(centre.x,centre.y);
  pet.t=.08;
  pet.release();
  assert(pet.lastTap>0 && pet.burst<0);
  pet.t=.20;
  pet.touch(centre.x,centre.y);
  pet.cancelTouch();
  pet.release();
  assert(!pet.down && pet.lastTap<0 && pet.burst<0);
  pet.t=.28;
  pet.touch(centre.x,centre.y);
  pet.t=.32;
  pet.release();
  assert(pet.burst<0);
  pet.t=.45;
  pet.touch(centre.x,centre.y);
  pet.t=.48;
  pet.release();
  assert(pet.burst>0);
  pet.t=1;
  pet.touch(50,160);
  pet.t=1.1;
  pet.touch(80,160);
  const Point before=pet.vel;
  pet.cancelTouch();
  pet.release();
  assert(pet.vel.x==before.x && pet.vel.y==before.y);
  puts("PASS projected bell taps, cancelled taps, double tap and cancelled swipe");
}
