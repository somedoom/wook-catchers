#pragma once

#include "MaterialMotion.h"
#include <algorithm>
#include <array>

namespace wook {

// Closed-dish branch of Studio's current.js. Float stores match the
// Float32Array assignment points in the browser reference.
class MaterialWake {
 public:
  static constexpr int side=26;
  using Field=std::array<float,side*side>;
  struct Workspace {
    Field u{},v{},mass{},mx{},my{};
    void clearFeed() { mass.fill(0); mx.fill(0); my.fill(0); }
  };

  template<class Reader>
  bool restore(Reader& reader) {
    for (int y = 1; y < side-1; ++y) for (int x = 1; x < side-1; ++x) {
      const int i = y*side+x;
      u_[i] = reader.velocity();
      v_[i] = reader.velocity();
      if (!reader.good() || (std::hypot(x-12.5,y-12.5) >= 12.5 && (u_[i] || v_[i])))
        return false;
    }
    return true;
  }

  void clear() { u_.fill(0);v_.fill(0); }

  void stir(Workspace& work,double x, double y, double dx, double dy, double scale) {
    feed(work, x, y, std::max(-160.0, std::min(160.0, dx*18)),
         std::max(-160.0, std::min(160.0, dy*18)), 18*scale, 5);
  }

  template <class Body>
  void collect(Workspace& work,const Body& b,double weight) {
    feed(work,b.x,b.y,b.vx,b.vy,b.r,std::min(2.0,b.r*b.r/55)*weight);
  }

  void advance(Workspace& work) {
    for (int y=1; y<side-1; ++y) {
      for (int x=1; x<side-1; ++x) {
        const double a=x-12.5, b=y-12.5, r=std::hypot(a,b);
        if (r>=12.5) continue;
        const int i=y*side+x;
        const double px=x-u_[i]*materialStep/10, py=y-v_[i]*materialStep/10;
        double vx=transport(u_,i,px,py), vy=transport(v_,i,px,py);
        const double gain=.36/(1+double(work.mass[i]));
        vx+=gain*(work.mx[i]-work.mass[i]*vx);
        vy+=gain*(work.my[i]-work.mass[i]*vy);
        const double nx=a/r, ny=b/r, edge=std::max(0.0,std::min(1.0,r-10.8));
        const double wall=edge*(vx*nx+vy*ny);
        work.u[i]=std::max(-155.0,std::min(155.0,vx-wall*nx));
        work.v[i]=std::max(-155.0,std::min(155.0,vy-wall*ny));
      }
    }
    u_=work.u;
    v_=work.v;
    work.clearFeed();
  }

  MaterialVelocity sampleAt(double px,double py) const {
    const double x=std::max(.5,std::min(24.5,px/10+.5));
    const double y=std::max(.5,std::min(24.5,py/10+.5));
    return {sample(u_,x,y),sample(v_,x,y),true};
  }

  template <class Body>
  void move(Body& b,bool light=false) const {
    const auto velocity=sampleAt(b.x,b.y);
    const double gain=materialStep*(b.r<4||light?8:3.6);
    b.vx+=gain*(velocity.x-b.vx);
    b.vy+=gain*(velocity.y-b.vy);
  }

  static void feed(Workspace& work,double x,double y,double vx,double vy,double radius,double weight) {
    const double a=x/10+.5,b=y/10+.5,r=1.8+radius/10;
    for (int j=std::max(1,int(std::ceil(b-r))); j<=std::min(double(side-2),b+r); ++j) {
      for (int k=std::max(1,int(std::ceil(a-r))); k<=std::min(double(side-2),a+r); ++k) {
        const double dx=k-a,dy=j-b, f=1-(dx*dx+dy*dy)/(r*r);
        if (f<=0) continue;
        const int i=j*side+k;
        const double w=f*f*weight;
        work.mass[i]+=w;
        work.mx[i]+=w*vx;
        work.my[i]+=w*vy;
      }
    }
  }

 private:
  Field u_{},v_{};

  static double sample(const Field& field,double x,double y) {
    const int ix=x,iy=y,i=iy*side+ix;
    const double a=x-ix,b=y-iy;
    return (field[i]*(1-a)+field[i+1]*a)*(1-b)+(field[i+side]*(1-a)+field[i+side+1]*a)*b;
  }

  static double transport(const Field& field,int i,double x,double y) {
    const double spread=double(field[i-1])+field[i+1]+field[i-side]+field[i+side];
    return .974*(.72*sample(field,x,y)+.07*spread);
  }
};

}  // namespace wook
