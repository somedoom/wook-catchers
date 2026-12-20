#pragma once

#include "MaterialParticles.h"
#include "Pixels.h"

namespace wook {

// Draw the channels into a premultiplied additive layer. They are generated
// from the pole states at each draw, along with their moving forks and sparks.
class PlasmaRaster {
 public:
  template<class Colour>
  PlasmaRaster(const MaterialParticles& particles,const Colour& colourAt) {
    if (!particles.plasmaCount()) return;
    scratch_.reset(new(std::nothrow) Scratch{});
    if (!scratch_) { failed_=true;return; }
    auto& poles=scratch_->poles;
    size_t count=0;
    for (size_t i=0;i<particles.size();++i)
      if (particles.bodies()[i].material==13) poles[count++]=&particles.bodies()[i];
    for (size_t i=0;i<count;++i) {
      const auto& b=*poles[i];
      auto tint=b.tint();
      const uint32_t root=colourAt(tint);
      tint.offset+=1;
      const uint32_t tip=tint.track?colourAt(tint):root;
      paint(b,particles,poles.data(),i,count,root?root:0x5665ff,tip?tip:0xff398d);
    }
  }

  bool ready() const { return !failed_; }

  void row(int y,Rgba* out,uint8_t* ids) const {
    if (!scratch_) return;
    for (int x=0;x<displaySide;++x) {
      const auto arc=scratch_->plane[y*displaySide+x];
      if (!arc.a) continue;
      auto& pixel=out[x];
      if (ids && arc.a>pixel.a*.45) ids[x]=13;
      pixel=overPremultiplied(pixel,arc);
    }
  }

 private:
  struct Point { double x,y; };
  struct Region { int left=displaySide,top=displaySide,right=0,bottom=0; };
  struct Scratch {
    std::array<Rgba,displaySide*displaySide> plane;
    std::array<float,displaySide*displaySide> distance;
    std::array<const Particle*,MaterialParticles::capacity> poles;
  };
  std::unique_ptr<Scratch> scratch_;
  bool failed_=false;

  static double unit(double value) { return std::max(0.0,std::min(1.0,value)); }

  static Rgba color(uint32_t tint) { return {uint8_t(tint>>16),uint8_t(tint>>8),uint8_t(tint),255}; }

  static Rgba mix(Rgba a,Rgba b,double t) {
    const auto channel=[&](uint8_t x,uint8_t y){return clampByte(x+(y-x)*t);};
    return {channel(a.r,b.r),channel(a.g,b.g),channel(a.b,b.b),255};
  }

  static Region bounds(Point a,Point b,double pad) {
    Region r;
    const auto edge=[](double value) {return std::max(0,std::min(displaySide,int(value)));};
    r.left=edge(std::floor(std::min(a.x,b.x)-pad));
    r.top=edge(std::floor(std::min(a.y,b.y)-pad));
    r.right=edge(std::ceil(std::max(a.x,b.x)+pad));
    r.bottom=edge(std::ceil(std::max(a.y,b.y)+pad));
    return r;
  }

  void add(int x,int y,Rgba ink,double opacity) {
    const auto coverage=clampByte(unit(opacity)*255);
    auto& dst=scratch_->plane[y*displaySide+x];
    const auto channel=[&](uint8_t before,uint8_t value) {
      return uint8_t(std::min(255,int(before)+clampByte(value*coverage/255.0)));
    };
    dst={channel(dst.r,ink.r),channel(dst.g,ink.g),channel(dst.b,ink.b),channel(dst.a,255)};
  }

  void glow(Point p,double radius,Rgba tint,double opacity) {
    if (radius<=0) return;
    const auto region=bounds(p,p,radius);
    constexpr double stop=98.0/255;
    const double r2=radius*radius;
    for (int y=region.top;y<region.bottom;++y) for (int x=region.left;x<region.right;++x) {
      const double dx=x+.5-p.x,dy=y+.5-p.y,squared=dx*dx+dy*dy;
      if (squared>=r2) continue;
      const double t=std::sqrt(squared)/radius;
      const double ramp=t<.28?1+(stop-1)*t/.28:stop*(1-t)/.72;
      add(x,y,tint,ramp*opacity);
    }
  }

  template<size_t N>
  Region mark(const std::array<Point,N>& points,size_t count,double radius,bool forks=false) {
    Region region;
    const double pad=radius+.707107;
    for (size_t i=1;i<count;++i) {
      if (forks&&i%7==0) continue;
      const auto local=bounds(points[i-1],points[i],pad);
      region.left=std::min(region.left,local.left);region.top=std::min(region.top,local.top);
      region.right=std::max(region.right,local.right);region.bottom=std::max(region.bottom,local.bottom);
    }
    for (int y=region.top;y<region.bottom;++y)
      std::fill(scratch_->distance.begin()+y*displaySide+region.left,
                scratch_->distance.begin()+y*displaySide+region.right,float(pad*pad));
    for (size_t i=1;i<count;++i) {
      if (forks&&i%7==0) continue;
      const auto a=points[i-1],b=points[i];
      const double dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
      if (length<1e-12) continue;
      const auto local=bounds(a,b,pad);
      for (int y=local.top;y<local.bottom;++y) for (int x=local.left;x<local.right;++x) {
        const double px=x+.5-a.x,py=y+.5-a.y,t=unit((px*dx+py*dy)/length);
        const double sx=px-t*dx,sy=py-t*dy;
        auto& dist=scratch_->distance[y*displaySide+x];
        dist=std::min(dist,float(sx*sx+sy*sy));
      }
    }
    return region;
  }

  void stroke(Region region,Point a,Point b,double width,double opacity,Rgba root,Rgba tip) {
    const double dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
    const double radius=width*.5,edge=radius+.707107;
    const double limit=edge*edge;
    for (int y=region.top;y<region.bottom;++y) for (int x=region.left;x<region.right;++x) {
      const double squared=scratch_->distance[y*displaySide+x];
      if (squared>=limit) continue;
      const double distance=std::sqrt(squared);
      // Thin cores share the same centerline as their wider halos.
      const double coverage=unit(std::min(width,radius+.5-distance));
      if (!coverage) continue;
      const double t=((x+.5-a.x)*dx+(y+.5-a.y)*dy)/length;
      add(x,y,mix(root,tip,unit((t-.36)/.54)),opacity*coverage);
    }
  }

  template<size_t N>
  void hairline(const std::array<Point,N>& points,size_t count,Point origin,Point end,
                double opacity,Rgba root,Rgba tip,bool forks=false) {
    const double dx=end.x-origin.x,dy=end.y-origin.y,length=dx*dx+dy*dy;
    const bool gradient=root.r!=tip.r||root.g!=tip.g||root.b!=tip.b;
    const auto subpixel=[](double value){return std::trunc(value*64)/64;};
    // Each segment of a Canvas hairline shares its ink between two pixels
    // along the minor axis. Separate segments can add light at a crossing.
    for (size_t i=1;i<count;++i) {
      if (forks&&i%7==0) continue;
      auto a=points[i-1],b=points[i];
      const bool starts=forks?i%7==1:i==1;
      const bool ends=forks?i%7==6:i+1==count;
      if (starts||ends) {
        const double lx=b.x-a.x,ly=b.y-a.y,span=std::hypot(lx,ly);
        if (!span) continue;
        // A unit-width round cap contributes the area of a half disk.
        const double cap=tau/(16*span);
        if (starts) a={a.x-lx*cap,a.y-ly*cap};
        if (ends) b={b.x+lx*cap,b.y+ly*cap};
      }
      a={subpixel(a.x),subpixel(a.y)};
      b={subpixel(b.x),subpixel(b.y)};
      const bool horizontal=std::abs(b.x-a.x)>std::abs(b.y-a.y);
      if (!horizontal) {std::swap(a.x,a.y);std::swap(b.x,b.y);}
      if (a.x>b.x) std::swap(a,b);
      if (a.x==b.x) continue;
      const double slope=(b.y-a.y)/(b.x-a.x);
      const int firstMajor=std::max(0,int(std::floor(a.x)));
      const int lastMajor=std::min(displaySide,int(std::ceil(b.x)));
      for (int major=firstMajor;major<lastMajor;++major) {
        const double along=std::min(b.x,major+1.)-std::max(a.x,double(major));
        const double minor=a.y+slope*(major+.5-a.x)-.5;
        const int first=int(std::floor(minor));
        for (int sample=0;sample<2;++sample) {
          const int x=horizontal?major:first+sample,y=horizontal?first+sample:major;
          if (x<0||x>=displaySide||y<0||y>=displaySide) continue;
          const double coverage=along*(sample?minor-first:first+1-minor);
          auto colour=root;
          if (gradient) {
            const double t=((x+.5-origin.x)*dx+(y+.5-origin.y)*dy)/length;
            colour=mix(root,tip,unit((t-.36)/.54));
          }
          add(x,y,colour,opacity*coverage);
        }
      }
    }
  }

  void streamer(Point from,Point to,double t,double size,double seed,double strength,bool bridge,Rgba root,Rgba tip) {
    const double dx=to.x-from.x,dy=to.y-from.y,d=std::hypot(dx,dy);
    if (d<3) return;
    const double nx=-dy/d,ny=dx/d,width=(bridge?1.6:1)*std::sqrt(size);
    std::array<Point,513> path;
    std::array<Point,14> forks;
    size_t forkCount=0;
    const int steps=std::min(512,int(std::ceil(d/1.7)));
    const double pulse=std::fmod(t*1.25+seed,1.0);
    Point spark=from;
    path[0]=from;
    for (int i=1;i<=steps;++i) {
      const double u=double(i)/steps,w=std::sin(tau*.5*u);
      const double offset=w*std::min(d,78.0)*(.18*std::sin(5*u+seed+t*3)+.069*std::sin(13*u-seed-t*5)+
                         .035*std::sin(23*u+seed*3+t*7)+.017*std::sin(54*u-t*11+seed));
      const Point p{from.x+u*dx+nx*offset,from.y+u*dy+ny*offset};
      path[i]=p;
      if (bridge&&i==int(std::ceil(steps*pulse))) spark=p;
      if (i==int(std::floor(steps*(.5+.18*std::cos(seed)))) || i==int(std::floor(steps*.78))) {
        const int side=std::sin(seed+u*10)>0?1:-1;
        forks[forkCount++]=p;
        for (int j=1;j<=6;++j) {
          const double a=j*.041;
          const double split=side*d*a*(.74+.27*std::sin(t*4+seed+j*.65))+.55*std::sin(j*5);
          forks[forkCount++]={p.x+a*dx+nx*split,p.y+a*dy+ny*split};
        }
      }
    }
    if (forkCount) {
      const double forkWidth=.75*width;
      if (forkWidth<=1) hairline(forks,forkCount,from,to,forkWidth*strength*.55,root,tip,true);
      else stroke(mark(forks,forkCount,forkWidth*.5,true),from,to,forkWidth,strength*.55,root,tip);
    }
    const auto region=mark(path,steps+1,4*width);
    const auto paint=[&](double spread,double opacity,Rgba start,Rgba end) {
      const double weight=spread*width;
      if (weight<=1) hairline(path,steps+1,from,to,weight*opacity*strength,start,end);
      else stroke(region,from,to,weight,opacity*strength,start,end);
    };
    paint(8,.074,root,tip);
    paint(4,.17,root,tip);
    paint(1.8,.74,root,tip);
    const auto core=color(0xfff6ff);
    paint(.66,.92,core,core);
    glow(to,7*width,tip,strength*.81);
    if (bridge) glow(spark,5*width,root,strength*.64);
  }

  void paint(const Particle& b,const MaterialParticles& particles,const Particle* const* poles,
             size_t index,size_t total,uint32_t rootTint,uint32_t tipTint) {
    const auto root=color(rootTint),tip=color(tipTint);
    const auto& pole=particles.plasma(b);
    const Point origin{b.x,b.y};
    const double t=pole.age,s=pole.size,p=b.phase;
    const double birth=.23+.77*(1-std::exp(-t*11));
    const double count=b.site!=255?2:2+10/(1+2*pole.density);
    const double radius=(34+39/(1+pole.density))*s*birth;
    const double dx=pole.focusX-b.x,dy=pole.focusY-b.y;
    const double pull=pole.power*std::min(1.0,std::hypot(dx,dy)/16);
    glow(origin,radius*.81,root,.33);
    for (int j=0;j<count;++j) {
      const double seed=p+j*17.22;
      const double a=p+j*2.399963+t*.25+.26*std::sin(t*1.8+seed)+.16*std::cos(t*2.7+seed*3);
      const double wave=.5+.5*std::sin(t*(2.7+.57*std::sin(seed))+seed);
      const double r=radius*(.55+.34*wave+.12*std::sin(seed))*(1+.28*pole.power);
      const double k=j<3?pull:0;
      const Point end{b.x+r*std::cos(a)*(1-k)+dx*k,b.y+r*std::sin(a)*(1-k)+dy*k};
      streamer(origin,end,t,s,seed,std::min(1.0,count-j)*(.36+.55*wave+.09*pole.power),false,root,tip);
    }
    const Particle* target=nullptr;
    double limit=108*s;
    for (size_t j=0;j<total;++j)
      if (poles[j]->plasmaSlot==pole.previous) { target=poles[j];break; }
    if (!target || std::hypot(b.x-target->x,b.y-target->y)>limit) {
      target=nullptr;
      for (size_t j=0;j<index;++j) {
        const auto* other=poles[j];
        const double d=std::hypot(other->x-b.x,other->y-b.y);
        if (d<limit) {limit=d;target=other;}
      }
    }
    if (target) streamer(origin,{target->x,target->y},t,s,p+2,.84,true,root,tip);
    if (pole.hasArc) streamer(origin,{pole.arcX,pole.arcY},t,s,p+7,.93,true,root,tip);
    const double r=(6+2*std::sin(t*4+p)+3*pole.power)*s;
    glow(origin,r*2.6,tip,.62);
    glow(origin,r,root,.95);
    glow(origin,r*.56,color(0xfffeff),1);
  }
};

}  // namespace wook
