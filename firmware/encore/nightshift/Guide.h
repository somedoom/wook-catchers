#pragma once
#include "World.h"

namespace Encore { namespace NightArt {
// Read-only driving lesson. The browser still has to present every sample to
// the ordinary touch handler. Joining halfway along a street is supported.
inline unsigned guide(const City& c){
  const float d=c.distance;
  const unsigned leg=c.junctions%8;
  if(d>=22&&d<53){
    // Trail into the gate, then lift just before it to spend the charge.
    float p=City::clamp((d-22)/30,0,1);
    float rise=City::smooth(p);
    const float gate=City::gate(c.blockX,c.blockY,c.heading);
    const float side=gate<0?-1.f:1.f;
    int x=int(120.5f+gate*18.2f+side*8*(1-rise));
    int y=int(leg%3==1?87+70*rise:164-84*rise);
    return unsigned(x|(y<<8));
  }
  if(d>=62&&d<77){
    // A distinct touch chooses the next turn and releases before lock.
    static const int route[8]={1,-1,-1,0,1,1,0,-1};
    int side=route[leg];
    int x=120+side*(78+int((d-62)*.75f));
    int y=leg%3==0?134:leg%3==1?102:156;
    return unsigned(x|(y<<8));
  }
  return 0;
}
// Optional circuit from a fresh start. Keep the fourth drag through the
// home bend. Arc back towards the next gate and lift under the dragon.
// These are normal inputs. No gesture skips a street or a collision test.
template<class Flight> inline unsigned circuit(const Flight& c,int side){
  if(!side)return guide(c);
  const float d=c.distance;
  const auto& dragon=c.dragon;
  if(dragon.face){
    if(dragon.age<1.66f){
      const float f=City::smooth(City::clamp(dragon.age/1.46f,0,1));
      const int x=int(120.5f+side*84*(1-f)+c.gateX*18.2f*f);
      const int y=int(127-54*f);
      return unsigned(x|(y<<8));
    }
    if(dragon.age<2.09f)return 0;
    return guide(c);
  }
  if(d>=62&&(d<77||side*dragon.turns==3)){
    int x=120+side*84;
    int y=side*dragon.turns==3?127:side*dragon.turns==2?161:108;
    return unsigned(x|(y<<8));
  }
  return guide(c);
}
}}
