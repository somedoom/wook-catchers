#pragma once

#include "Pixels.h"
#include <algorithm>
#include <array>
#include <cmath>

namespace wook {

struct MaterialTraits { double travel,lift,drift; };

inline MaterialTraits responseTraits(int id) {
  static constexpr MaterialTraits values[]={
    {.82,0,.13},{.44,-.42,.04},{1.12,.95,.18},{.69,-.14,.32},{1.34,.13,.82},
    {1.16,-.16,.64},{.63,.57,.21},{.74,-.08,.12},{1.04,0,.06},{1.42,.41,.73},
    {.71,.08,.23},{.35,-.33,.03},{.58,-.52,.1},{1.28,.22,.52},{1.38,.69,.55},
    {.38,0,.17},{1.21,-.38,.94},{.91,.77,.28},{.78,.62,.45},{1.23,.07,.76},{.53,.16,.47}
  };
  if (id<0||id>=int(sizeof(values)/sizeof(values[0]))) return {1,0,0};
  return values[id];
}

inline Rgba responsePixel(int material,uint8_t coverage) {
  const auto v=responseTraits(material);
  return {clampByte(v.travel*150),clampByte(120+v.lift*120),clampByte(v.drift*240),coverage};
}

// A six-pixel aggregate of the projected material layer, independent of
// color and sprite highlights. Identical encoding to Studio's recorder.
class MaterialResponseMap {
 public:
  static constexpr int step=6, side=displaySide/step;
  using Storage=std::array<uint8_t,side*side*3>;

  MaterialResponseMap() { bytes_.fill(0); }

  template <class Reader>
  void record(const Reader& projected) {
    for (int line=0; line<side; ++line) {
      for (int column=0; column<side; ++column) {
        unsigned mass=0,travel=0,lift=0,drift=0;
        for (int y=line*step; y<(line+1)*step; ++y) {
          for (int x=column*step; x<(column+1)*step; ++x) {
            const auto p=projected(x,y);
            mass+=p.a; travel+=p.r*p.a; lift+=p.g*p.a; drift+=p.b*p.a;
          }
        }
        const auto i=3*(line*side+column);
        bytes_[i]=mass?travel/mass:0;
        bytes_[i+1]=mass?lift/mass:120;
        bytes_[i+2]=mass?drift/mass:0;
      }
    }
  }

  Storage& bytes() { return bytes_; }
  const Storage& bytes() const { return bytes_; }

  MaterialTraits node(int column,int line,uint8_t grid) const {
    if (grid!=1) {
      const int copy=(grid-1)/2;
      const auto project=[&](int i) { return int(std::floor((copy*side+(copy%2?side-i:i))/double(grid)+.5)); };
      column=project(column);
      line=project(line);
    }
    int count=0,travel=0,lift=0,drift=0;
    for (int y=std::max(0,line-1); y<=std::min(side-1,line); ++y) {
      for (int x=std::max(0,column-1); x<=std::min(side-1,column); ++x) {
        const int i=3*(y*side+x);
        if (!bytes_[i]) continue;
        ++count;travel+=bytes_[i];lift+=bytes_[i+1];drift+=bytes_[i+2];
      }
    }
    if (!count) return {1,0,0};
    return {travel/(150.0*count),lift/(120.0*count)-1,drift/(240.0*count)};
  }

 private:
  Storage bytes_;
};

struct TouchResponse {
  MaterialTraits uniform={1.12,.95,.18};
  const MaterialResponseMap* map=nullptr;
  MaterialTraits node(int x,int y,uint8_t grid) const { return map?map->node(x,y,grid):uniform; }
};

}  // namespace wook
