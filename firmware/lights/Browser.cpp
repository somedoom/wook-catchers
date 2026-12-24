#include "Lights.h"

static WookLights scene;
static uint16_t screen[240 * 240];

extern "C" {
void select_scene(int){scene.reset();}
void touch(int down,int x,int y){scene.touch(down,x,y);}
void listen(float pulse,unsigned period,unsigned age){scene.listen(pulse,period,age);}
uint16_t* render(uint32_t now){
  scene.draw(screen,now);
  return screen;
}
}
