#pragma once

#include "MaterialParticles.h"
#include "Pixels.h"

namespace wook {

// A scanline version of lava.js. Only the adjacent density rows and the
// current row's heat, advection and tint are needed to shade the surface.
class LavaOptics {
 public:
  LavaOptics(const MaterialParticles& particles,double time,bool lamp,const uint32_t* colours)
      : particles_(particles),colours_(colours),time_(time),lamp_(lamp) {}

  void row(int y,Rgba* pixels,uint8_t* ids) const {
    if (!particles_.lavaCount()||y<=0||y>=displaySide-1) return;
    for (int x=1; x<displaySide-1; x+=tileWidth) tile(y,x,pixels,ids);
  }

 private:
  static constexpr int tileWidth=80;
  struct Layer { float heat,shiftX,shiftY,dyed,red,green,blue; };
  const MaterialParticles& particles_;
  const uint32_t* colours_;
  double time_;
  bool lamp_;

  void tile(int y,int start,Rgba* pixels,uint8_t* ids) const {
    const int end=std::min(start+tileWidth-1,displaySide-2);
    const int haloStart=start-1,haloEnd=end+1;
    float density[3][tileWidth+2]{};
    Layer layer[tileWidth]{};

    for (size_t i=0; i<particles_.size(); ++i) {
      const auto& b=particles_.bodies()[i];
      if (b.material!=6) continue;
      const double speed=std::hypot(b.vx,b.vy),stretch=1+std::min(.54,speed*.006);
      const double radius=b.r*(lamp_?2.38:2.86),reach=radius*stretch;
      const int top=std::max(1,int(std::floor(b.y-reach)));
      const int bottom=std::min(displaySide-2,int(std::ceil(b.y+reach)));
      if (y+1<top||y-1>bottom) continue;
      const int left=std::max(std::max(1,haloStart),int(std::floor(b.x-reach)));
      const int right=std::min(std::min(displaySide-2,haloEnd),int(std::ceil(b.x+reach)));
      if (left>right) continue;
      const double nx=speed?b.vx/speed:1,ny=speed?b.vy/speed:0;
      for (int row=std::max(top,y-1); row<=std::min(bottom,y+1); ++row) {
        const double dy=row-b.y;
        float* values=density[row-y+1];
        for (int x=left; x<=right; ++x) {
          const double dx=x-b.x;
          const double u=(nx*dx+ny*dy)/(radius*stretch),v=(nx*dy-ny*dx)*stretch/radius;
          const double falloff=1-u*u-v*v;
          if (falloff<=0) continue;
          const double weight=falloff*falloff*falloff;
          values[x-haloStart]+=weight;
          if (row!=y||x<start||x>end) continue;
          auto& p=layer[x-start];
          p.heat+=b.lava.warmth*weight;
          p.shiftX+=b.lava.travelX*weight;p.shiftY+=b.lava.travelY*weight;
          const uint32_t tint=colours_[i];
          if (tint) {
            p.dyed+=weight;
            p.red+=(tint>>16&255)*weight;
            p.green+=(tint>>8&255)*weight;
            p.blue+=(tint&255)*weight;
          }
        }
      }
    }
    for (int x=start; x<=end; ++x) {
      const int i=x-haloStart;
      const double d=density[1][i];
      if (d<.012) continue;
      // The original gradient subtracts Float32 values as JS numbers.
      const double dx=double(density[1][i-1])-density[1][i+1];
      const double dy=double(density[0][i])-density[2][i];
      if (shade(pixels[x],layer[x-start],x,y,d,cap(.48-1.7*dx-2.6*dy))&&ids) ids[x]=6;
    }
  }

  static double cap(double value) { return std::max(0.0,std::min(1.0,value)); }

  bool shade(Rgba& pixel,const Layer& p,int px,int py,double density,double light) const {
    const double hot=cap(p.heat/density);
    const double x=px-p.shiftX/density*.67,y=py-p.shiftY/density*.72;
    const double edge=cap((density-.27)*12);
    const double depth=1-std::exp(-std::max(0.0,density-.26)*1.5);
    const double halo=(1-edge)*std::pow(cap(density*3.3),1.7);
    double emission,glint,r,g,b;
    if (lamp_) {
      const double spine=std::sin(x*.086+.75*std::sin(y*.067+time_)+time_*.21);
      emission=cap(.19+hot*.39+depth*.34+.1*spine);
      glint=82*std::pow(1-depth,3)*light+32*std::pow(light,4);
      r=104+162*emission;g=9+202*std::pow(emission,3);b=38+139*std::pow(1-hot,2);
    } else {
      const double fold=std::sin(.101*x+.064*y+1.27*std::sin(y*.073+time_*.4)+.41*std::cos(.174*x));
      const double crease=std::sin(.215*y+fold*1.87+.57*std::cos(x*.26+y*.12)+time_*.32);
      const double fracture=std::sin(.167*x-.088*y+.87*crease+fold);
      const double seam=std::exp(-12*std::min(crease*crease,fracture*fracture*1.4));
      const double molten=cap((hot-.44)*1.36+.29*fold+.17*crease+depth*.21);
      const double crust=cap(.14+hot*.42+.18*fold+.1*fracture);
      emission=cap(.07+molten*.74+seam*(1-.64*molten)*(.42+.36*hot)+.09*light);
      emission*=.68+.32*cap(depth*4);
      glint=11*light*crust+7*(1-hot);
      r=20+235*cap(emission*1.76-.24);
      g=6+234*std::pow(emission,2.95);b=20+118*std::pow(emission,6);
    }
    if (p.dyed) {
      const double colour=p.dyed/density,radiance=.15+1.27*emission;
      r=r*(1-colour)+p.red/density*radiance;
      g=g*(1-colour)+p.green/density*radiance;
      b=b*(1-colour)+p.blue/density*radiance;
      glint+=colour*85*std::pow(emission,4);
    }
    const double opacity=edge+.56*halo,behind=pixel.a/255.0*(1-opacity);
    const double alpha=opacity+behind,glow=halo*(.5+.5*hot),weight=edge+glow*.38;
    pixel={clampByte(((r+glint)*weight+pixel.r*behind)/alpha),
           clampByte(((g+glint)*weight+pixel.g*behind)/alpha),
           clampByte(((b+glint)*weight+pixel.b*behind)/alpha),
           clampByte(alpha*255)};
    return opacity>behind;
  }
};

} // namespace wook
