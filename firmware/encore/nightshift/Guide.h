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
}}
