#pragma once

#include "EyeGeometry.h"
#include "MaterialRaster.h"

namespace wook {

// Reconstruct the painted iris, then draw its moving lens, lids and corneal
// reflections. The material-response pass uses the same geometry without light.
class IrisRaster {
 public:
  Rgba* responsePlane() { return spokes_.data(); }

  void draw(MaterialDisplay& optics,const EyeGeometry& eye,Rgba* output,Rgba* scratch,
            bool properties=false) {
    for (int y=0;y<displaySide;++y) {
      auto* row=scratch+y*displaySide;
      if (properties) optics.responseRow(y,row);
      else optics.materialRow(y,row);
      for (int x=0;x<displaySide;++x) row[x]=throughCanvas(row[x]);
    }
    surround(scratch,!eye.slit&&!eye.grains);
    const bool lit=!properties&&gather();
    if (properties || lit) project(eye,lit);
    std::fill_n(output,pixels,Rgba{0,0,0,static_cast<uint8_t>(properties?0:255)});
    if (!properties && !lit) return;
    double lidTravel=0,lastHeight=0,lastX=-eye.width;
    for (int x=0;x<displaySide;++x) {
      const double u=x+.5-120;
      if (std::abs(u)>eye.width+3) continue;
      const double x0=std::max(-eye.width,std::min(eye.width,u));
      const double t=lidParameter(x0,eye.width),h=lidHeight(eye,t);
      const double dh=eye.height*3.96*(1-2*t)/lidSlope(t,eye.width);
      const double normal=1/std::hypot(1.0,dh);
      lidTravel+=std::hypot(h-lastHeight,x0-lastX);
      lastHeight=h;lastX=x0;
      const double dash=std::fmod(lidTravel,3.65);
      const double dashDistance=dash<.25?0:std::min(dash-.25,3.65-dash);
      for (int y=0;y<displaySide;++y) {
        if (!properties&&!inDisplay(x,y)) continue;
        const double vx=x+.5-eye.x,vy=y+.5-eye.y,v=y+.5-120;
        auto& dest=output[y*displaySide+x];
        if (lit) {
          const double d=std::hypot((std::abs(v)-h)*normal,u-x0);
          const auto tint=average();
          if (eye.grains) {
            const double dotted=std::hypot(d,dashDistance);
            over(dest,tint,.16*unit(2.5-dotted));
            over(dest,tint,.85*unit(1.275-dotted));
          } else {
            over(dest,tint,.16*unit(3-d));
            over(dest,tint,(eye.slit?.48:.85)*unit(1.025-d));
          }
        }
        const double r=std::hypot(vx,vy);
        if (r>eye.radius+1||(!eye.slit&&r<eye.hole-1)||std::abs(v)>h+std::abs(dh)+1) continue;
        const double coverage=clip(eye,u,v,r,h,dh);
        if (!coverage) continue;
        const auto read=[&](int sx,int sy){return iris_[sy*displaySide+sx];};
        const double scale=120.0/eye.radius;
        over(dest,samplePigment(read,119.5+vx*scale,119.5+vy*scale),coverage);
        if (lit&&!eye.grains) reflections(dest,eye,x+.5-eye.x-(120-eye.x)*.45,y+.5-eye.y-(120-eye.y)*.45,coverage);
      }
    }
    if (lit&&eye.grains) grains(eye,output);
  }

 private:
  static constexpr int pixels=displaySide*displaySide,bins=48;
  std::array<Rgba,pixels> iris_,spokes_;
  std::array<std::array<float,4>,bins> sectors_;
  std::array<float,4> mean_;

  static double unit(double v) { return std::min(1.0,std::max(0.0,v)); }

  static void over(Rgba& to,Rgba from,double opacity=1) {
    const double a=from.a*opacity/255,b=to.a*(1-a)/255;
    const double sum=a+b;
    if (!sum) return;
    to={clampByte((from.r*a+to.r*b)/sum),clampByte((from.g*a+to.g*b)/sum),
        clampByte((from.b*a+to.b*b)/sum),clampByte(sum*255)};
  }

  static void lighter(Rgba& to,Rgba from,double opacity) {
    to.r=clampByte(to.r+from.r*opacity);
    to.g=clampByte(to.g+from.g*opacity);
    to.b=clampByte(to.b+from.b*opacity);
  }

  void surround(const Rgba* pigment,bool rotate) {
    std::copy_n(pigment,pixels,spokes_.data());
    if (!rotate) return;
    const auto read=[&](int x,int y){return pigment[y*displaySide+x];};
    constexpr double sine=.86602540378443864676;
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x) {
      const double u=x+.5-120,v=y+.5-120;
      if (u*u+v*v>121*121) continue;
      auto& out=spokes_[y*displaySide+x];
      for (const double sin : {sine,-sine})
        over(out,samplePigment(read,119.5-u*.5+v*sin,119.5-v*.5-u*sin));
    }
  }

  bool gather() {
    mean_.fill(0);
    for (auto& entry:sectors_) entry.fill(0);
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x) {
      const auto p=spokes_[y*displaySide+x];
      if (!p.a || !inDisplay(x,y)) continue;
      const double a=azimuth(x,y),w=p.a/255.0;
      auto& bin=sectors_[int(a)%bins];
      const double channels[]={p.r*w,p.g*w,p.b*w,w};
      for (int i=0;i<4;++i) {
        bin[i]=float(bin[i]+channels[i]);
        mean_[i]=float(mean_[i]+channels[i]);
      }
    }
    if (mean_[3]<.1) return false;
    for (int k=0;k<3;++k) mean_[k]=float(mean_[k]/std::max(1.0,double(mean_[3])));
    const double gain=std::min(2.2,193.0/std::max(1.0,double(std::max(mean_[0],std::max(mean_[1],mean_[2])))));
    const double weight=1+mean_[3]/double(bins)*.52;
    for (auto& entry:sectors_) for (int k=0;k<3;++k)
      entry[k]=float(gain*(entry[k]+weight*mean_[k])/(entry[3]+weight));
    return true;
  }

  Rgba average() const {
    return {clampByte(mean_[0]),clampByte(mean_[1]),clampByte(mean_[2]),255};
  }

  static double azimuth(int x,int y) {
    return float((std::atan2(y+.5-120,x+.5-120)+tau*.5)*bins/tau);
  }

  void project(const EyeGeometry& eye,bool lit) {
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x) {
      auto& pixel=iris_[y*displaySide+x];
      const double dx=x+.5-120,dy=y+.5-120,r=std::hypot(dx,dy);
      const double q=float(r/120),c=float(dx/r),s=float(dy/r),inner=eye.innerRadius(c,s);
      if (q>1||q<inner-.03) { pixel={}; continue; }
      const double d=119*eye.sourceRadius(q,inner);
      const auto pigment=spokes_[int(120+s*d)*displaySide+int(120+c*d)];
      if (!lit) { pixel=throughCanvas(pigment); continue; }
      const double u=std::max(0.0,(q-inner)/(1-inner)),a=std::atan2(s,c),angle=azimuth(x,y);
      const double branch=a+.012*std::sin(a*23+q*6)+.006*std::sin(a*39-q*12);
      const double fibre=float(.45*std::sin(branch*91+q*4)+.32*std::cos(branch*177-q*7)+.23*std::sin(a*43+q*2));
      const double caustic=std::max(0.0,s*.75+c*.54);
      const double arc=std::max(0.0,1-22*std::abs(q-.87+.045*c));
      const double tufts=std::sin(16*u+fibre*2.6+angle*.65);
      const double base=eye.grains?.08+.055*fibre:eye.slit ? (.55+.34*fibre+.13*tufts)*(1-.65*std::pow(q,6))+
                                   std::max(0.0,1-12*u)*.75 : .19+.1*fibre+.31*u*u+.45*caustic+arc*caustic;
      const double shine=eye.slit||eye.grains?0:caustic*caustic*arc*87+std::max(0.0,1-25*u)*65;
      const double film=pigment.a/255.0,light=(1-.64*std::pow(q,14))*(.96-.18*s);
      const double texture=film*(eye.grains?1.14:eye.slit?1.04+.3*fibre:1.19);
      const int bin=int(angle)%bins;
      const double blend=angle-std::floor(angle);
      const auto channel=[&](int i,int value) {
        const double tint=sectors_[bin][i]*(1-blend)+sectors_[(bin+1)%bins][i]*blend;
        return clampByte((base*tint*(1-film*.64)+texture*value+shine)*light);
      };
      pixel={channel(0,pigment.r),channel(1,pigment.g),channel(2,pigment.b),255};
    }
  }

  static double lidX(double t,double width) {
    const double inv=1-t;
    return width*(-inv*inv*inv-1.35*t*inv*inv+1.44*t*t*inv+t*t*t);
  }

  static double lidSlope(double t,double width) {
    const double inv=1-t;
    return 3*width*(.55*inv*inv+1.86*inv*t+.52*t*t);
  }

  static double lidHeight(const EyeGeometry& eye,double t) { return eye.height*3.96*t*(1-t); }

  static double lidParameter(double x,double width) {
    double t=(x+width)/(2*width);
    for (int i=0;i<5;++i) t=unit(t-(lidX(t,width)-x)/lidSlope(t,width));
    return t;
  }

  static double clip(const EyeGeometry& eye,double x,double y,double r,double h,double slope) {
    const double edge=std::abs(slope)*.5+.6;
    const double vx=120+x-eye.x,vy=120+y-eye.y;
    const double pupil=eye.radius*eye.innerRadius(r?vx/r:1,r?vy/r:0);
    if (std::abs(y)<h-edge && r<eye.radius-.72 && r>pupil+(eye.slit?4:.72)) return 1;
    if (r<pupil-(eye.slit?4:.72)) return 0;
    int count=0;
    for (int i=0;i<4;++i) {
      const double dx=(i-1.5)*.25,u=x+dx;
      if (std::abs(u)>=eye.width) continue;
      const double height=lidHeight(eye,lidParameter(u,eye.width));
      for (int j=0;j<4;++j) {
        const double v=y+(j-1.5)*.25;
        const double a=120+u-eye.x,b=120+v-eye.y;
        if (std::abs(v)<height && a*a+b*b<eye.radius*eye.radius && !eye.insidePupil(a,b)) ++count;
      }
    }
    return count/16.0;
  }

  void grains(const EyeGeometry& eye,Rgba* output) const {
    for (int band=0;band<6;++band) {
      const int count=52+band*13;
      const double turn=eye.time*(band%2?-.14:.19)+band*1.43;
      for (int i=0;i<count;++i) {
        const double a=turn+i*tau/count,seed=std::sin(i*78.31+band*11.41);
        const double wave=std::sin(a*7+band+eye.time*1.6);
        const double d=eye.hole+3+(eye.radius-eye.hole-7)*band/5+2*wave+seed*2+eye.scatter*seed*23;
        if (d<eye.hole||d>eye.radius) continue;
        const double x=eye.x+d*std::cos(a),y=eye.y+d*std::sin(a),radius=.72+.47*seed;
        const int bin=(int(std::floor((a/tau+.5)*bins))%bins+bins)%bins;
        const auto& light=sectors_[bin];
        const Rgba colour={clampByte(light[0]),clampByte(light[1]),clampByte(light[2]),255};
        const double strength=unit(.62+.48*seed+.18*wave);
        for (int py=std::max(0,int(std::floor(y-radius)));py<std::min(displaySide,int(std::ceil(y+radius)));++py) {
          for (int px=std::max(0,int(std::floor(x-radius)));px<std::min(displaySide,int(std::ceil(x+radius)));++px) {
            const double u=px+.5-120,v=py+.5-120;
            if (!inDisplay(px,py)||std::abs(u)>=eye.width) continue;
            const double slope=lidParameter(u,eye.width);
            const double h=lidHeight(eye,slope);
            const double boundary=eye.height*3.96*(1-2*slope)/lidSlope(slope,eye.width);
            const double coverage=clip(eye,u,v,std::hypot(120+u-eye.x,120+v-eye.y),h,boundary);
            if (!coverage) continue;
            int hits=0;
            for (int row=0;row<4;++row) for (int col=0;col<4;++col) {
              const double dx=px+(col+.5)*.25-x,dy=py+(row+.5)*.25-y;
              if (dx*dx+dy*dy<radius*radius) ++hits;
            }
            lighter(output[py*displaySide+px],colour,strength*hits/16*coverage);
          }
        }
      }
    }
  }

  static void reflections(Rgba& out,const EyeGeometry& eye,double x,double y,double clip) {
    const double r=eye.radius;
    const double radial=unit((r*.62-std::hypot(x+.34*r,y+.46*r))/(r*.62-1));
    lighter(out,{238,250,255,255},radial*(eye.slit?58:112)/255*clip);
    const auto arc=[&](double rad,double start,double end,double width,double alpha) {
      double angle=std::atan2(y,x);
      if (angle<0) angle+=tau;
      const double a=angle>=start&&angle<=end ? std::abs(std::hypot(x,y)-r*rad):
                     std::min(std::hypot(x-r*rad*std::cos(start),y-r*rad*std::sin(start)),
                              std::hypot(x-r*rad*std::cos(end),y-r*rad*std::sin(end)));
      lighter(out,{236,251,255,255},unit(width*.5+.5-a)*alpha*clip);
    };
    if (!eye.slit) {
      arc(.93,3.38,4.99,1.35,.83);
      arc(.93,5.07,5.27,1,.64);
      arc(.96,.12,1.51,2.1,.66);
      arc(.73,3.67,4.18,6,.4);
    }
    const double u=x+.33*r,v=y+.43*r;
    const double a=(u*std::cos(.63)-v*std::sin(.63))/(.115*r);
    const double b=(u*std::sin(.63)+v*std::cos(.63))/(.053*r);
    const double ell=unit(.5+(1-std::hypot(a,b))*.053*r);
    const double dot=unit(.5+.028*r-std::hypot(x+.16*r,y+.52*r));
    lighter(out,{255,255,255,255},ell*(217.0/255)*clip);
    lighter(out,{255,255,255,255},dot*(217.0/255)*clip);
  }
};

}  // namespace wook
