#pragma once

#include "Pixels.h"
#include <algorithm>
#include <array>

namespace wook {

// These surfaces are built at playback time from procedural pigment. A file
// stores only the tile ranges and times at which Studio sampled the surface.
class PixelMeltRaster {
 public:
  void clear() { cells_.fill(Cell{}); }

  void sample(const Rgba* source,uint32_t bounds,uint32_t birth) {
    const int left=bounds&63,top=(bounds>>6)&63,right=(bounds>>12)&63,bottom=bounds>>18;
    for (int col=left;col<right;++col) for (int row=top;row<bottom;++row) {
      auto& cell=cells_[row*columns+col];
      if (cell.mass && cell.birth==birth) continue;
      const int x=col*tile,y=row*tile;
      unsigned mass=0,r=0,g=0,b=0;
      for (int dy=0;dy<tile;++dy) for (int dx=0;dx<tile;++dx) {
        const auto p=source[(y+dy)*displaySide+x+dx];
        mass+=p.a;r+=p.r*p.a;g+=p.g*p.a;b+=p.b*p.a;
      }
      if (!mass) continue;
      const auto average=[&](unsigned value){return uint8_t((value+mass/2)/mass);};
      cell={birth,{average(r),average(g),average(b),255},uint16_t(mass)};
      // The original texture is stored as premultiplied bytes by Canvas.
      for (int dy=0;dy<tile;++dy) {
        const int offset=(y+dy)*displaySide+x;
        std::transform(source+offset,source+offset+tile,texture_.data()+offset,premultiply);
      }
    }
  }

  // Output is premultiplied during composition. Opaque displays start black,
  // while the material-response plane keeps alpha until the final read.
  void draw(Rgba* output,uint32_t now,bool opaque) const {
    std::fill_n(output,pixels,Rgba{0,0,0,static_cast<uint8_t>(opaque?255:0)});
    for (int col=0;col<columns;++col) {
      const int x=col*tile;
      const double dx=x+tile/2.-displaySide/2.;
      double floor=displaySide/2.+std::sqrt(displaySide*displaySide/4.-dx*dx)-tile;
      const double rate=.5+.5*std::sin(col*27.21+std::sin(col*4.25));
      for (int row=columns-1;row>=0;--row) {
        const auto& cell=cells_[row*columns+col];
        if (!cell.mass) continue;
        const int py=row*tile;
        const double delay=310+rate*410+(displaySide-py)*.85;
        const double age=(double(now)-cell.birth)/100-delay;
        const double progress=std::max(0.0,std::min(1.0,age/220));
        if (progress<1) {
          const auto* source=texture_.data()+py*displaySide+x;
          const double opacity=std::lround((1-progress)*255)/255.0;
          for (int dy=0;dy<tile;++dy) for (int sx=0;sx<tile;++sx) {
            const int i=dy*displaySide+sx;
            over(output[py*displaySide+x+i],source[i],opacity,source[i].a*opacity/255);
          }
        }
        const int landing=std::max(py,int(std::floor(floor/tile))*tile);
        const double opacity=std::sqrt(cell.mass/double(tile*tile*255));
        floor-=tile*opacity*.53;
        if (!progress) continue;
        const double fall=std::max(0.0,age-175)/1000;
        const int y=std::min(landing,py+tile*int(std::floor(34*fall*fall)));
        const int trail=std::min(y-py,std::min(24,std::max(0,landing-y)));
        for (int d=tile;d<=trail;d+=tile)
          paint(output,x,y-d,cell.colour,opacity*.46*(1-d/double(trail+tile)));
        paint(output,x,y,cell.colour,opacity*progress);
      }
    }
  }

  static Rgba unpremultiply(Rgba pixel) {
    if (!pixel.a || pixel.a==255) return pixel;
    return {clampByte(pixel.r*255.0/pixel.a),clampByte(pixel.g*255.0/pixel.a),
            clampByte(pixel.b*255.0/pixel.a),pixel.a};
  }

 private:
  static constexpr int tile=4,columns=displaySide/tile,pixels=displaySide*displaySide;
  struct Cell { uint32_t birth; Rgba colour; uint16_t mass; };
  std::array<Cell,columns*columns> cells_{};
  std::array<Rgba,pixels> texture_;

  static uint8_t round255(unsigned product) { return uint8_t((product+127)/255); }

  static Rgba premultiply(Rgba colour) {
    return {round255(colour.r*colour.a),round255(colour.g*colour.a),round255(colour.b*colour.a),colour.a};
  }

  static void over(Rgba& dest,Rgba source,double colourScale,double coverage) {
    if (!coverage) return;
    const double rest=1-coverage;
    dest={clampByte(source.r*colourScale+dest.r*rest),clampByte(source.g*colourScale+dest.g*rest),
          clampByte(source.b*colourScale+dest.b*rest),clampByte(255*coverage+dest.a*rest)};
  }

  static void paint(Rgba* output,int x,int y,Rgba colour,double opacity) {
    for (int dy=0;dy<tile;++dy) for (int dx=0;dx<tile;++dx)
      over(output[(y+dy)*displaySide+x+dx],colour,opacity,opacity);
  }
};

}  // namespace wook
