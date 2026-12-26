#pragma once

#include "Pixels.h"
#include <algorithm>

namespace wook {

// Distribute a one-pixel stroke between the two neighbouring pixel centres
// on its minor axis. The caller supplies the opacity and blend operation.
template<class Point,class Plot>
void rasterHairlineSegment(Point a,Point b,const Plot& plot) {
  const auto subpixel=[](double value){return std::trunc(value*64)/64;};
  a={subpixel(a.x),subpixel(a.y)};
  b={subpixel(b.x),subpixel(b.y)};
  const bool horizontal=std::abs(b.x-a.x)>std::abs(b.y-a.y);
  if (!horizontal) {std::swap(a.x,a.y);std::swap(b.x,b.y);}
  if (a.x>b.x) std::swap(a,b);
  if (a.x==b.x) return;
  const double slope=(b.y-a.y)/(b.x-a.x);
  const int firstMajor=std::max(0,int(std::floor(a.x)));
  const int lastMajor=std::min(displaySide,int(std::ceil(b.x)));
  for (int major=firstMajor;major<lastMajor;++major) {
    const double along=std::min(b.x,major+1.)-std::max(a.x,double(major));
    const double minor=a.y+slope*(major+.5-a.x)-.5;
    const int first=int(std::floor(minor));
    for (int sample=0;sample<2;++sample) {
      const int neighbour=first+sample;
      if (neighbour<0||neighbour>=displaySide) continue;
      const double coverage=along*(sample?minor-first:first+1-minor);
      if (horizontal) plot(major,neighbour,coverage);
      else plot(neighbour,major,coverage);
    }
  }
}

}  // namespace wook
