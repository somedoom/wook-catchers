#pragma once

#include "MaterialWake.h"
#include "Soap.h"

namespace wook {

struct Flake {
  double x,y,r,vx,vy,angle,spin,phase,age;
  PaintTint tint;
};

class Glitter {
 public:
  static constexpr size_t capacity=440;
  static constexpr int gridSide=16;

  struct Workspace {
    MaterialWake::Workspace wake;
    std::array<int16_t,gridSide*gridSide> head,tail;
    std::array<int16_t,capacity> next;
  };

  const Flake* flakes() const { return flakes_.data(); }
  size_t size() const { return count_; }
  double time() const { return time_; }

  template<class Reader>
  bool restore(Reader& reader, double time, size_t count, bool wet) {
    if (count > capacity) return false;
    time_ = time;
    count_ = count;
    wet_ = wet;
    for (size_t i = 0; i < count; ++i) {
      auto& b = flakes_[i];
      reader.numbers(b.x,b.y,b.r,b.vx,b.vy,b.angle,b.spin,b.phase,b.age);
      b.tint = reader.tint();
      if (!reader.good() || b.r < .75 || b.r > 12) return false;
    }
    return !wet || wake_.restore(reader);
  }

  void clear() { count_=0; time_=0; wake_.clear(); wet_=false; }

  void emit(const Deposit& d,PaintTint tint) {
    MaterialRandom random(d.seed);
    for (int i=0; i<6; ++i) {
      const double phi=random.next()*tau, distance=d.scale*10*std::sqrt(random.next());
      const double r=std::max(.75,2.5*d.scale*(.62+.70*random.next())*(.84+.32*d.pressure));
      const double c=std::cos(phi), s=std::sin(phi);
      const double spin=(random.next()-.5)*4,phase=random.next()*tau;
      // Studio assigns warmth and aspect even though this species's foil
      // shader reads neither. Consume those draws to preserve the seed.
      random.next();
      random.next();
      if (count_==capacity) {
        for (size_t j=1; j<count_; ++j) flakes_[j-1]=flakes_[j];
        --count_;
      }
      flakes_[count_++]={d.x+c*distance,d.y+s*distance,r,
                         d.dx*1.1+c*43,d.dy*1.1+s*43,phi,spin,phase,0,tint};
    }
  }

  void stir(Workspace& work,double x,double y,double dx,double dy,double scale) {
    wake_.stir(work.wake,x,y,dx,dy,scale);
    for (size_t i=0; i<count_; ++i) {
      auto& b=flakes_[i];
      const double w=std::max(0.0,1-std::hypot(b.x-x,b.y-y)/(b.r+25*scale));
      if (!w) continue;
      b.vx=std::max(-120.0,std::min(120.0,b.vx+dx*w*2.7));
      b.vy=std::max(-120.0,std::min(120.0,b.vy+dy*w*2.7));
      b.spin=std::max(-7.0,std::min(7.0,b.spin+w*(dx-dy)*.13));
    }
  }

  void recoil(const SoapFilm& film) {
    for (size_t i=0; i<count_; ++i) {
      auto& f=flakes_[i];
      const double dx=f.x-film.x,dy=f.y-film.y,d=std::hypot(dx,dy);
      const double limit=film.r*2.4+f.r+10;
      if (!d||d>limit) continue;
      const double kick=52*std::min(1.0,film.r/9)*std::min(1.0,7/f.r)*(1-d/limit)/d;
      f.vx+=dx*kick; f.vy+=dy*kick;
    }
  }

  void step(Workspace& work,uint8_t mode,double flowTime,uint8_t folds,SoapFilm* films,size_t filmCount, const FlowGrip& grip = {}) {
    time_+=materialStep;
    if (count_&&filmCount) {
      for (size_t i=0; i<count_; ++i) wake_.collect(work.wake,flakes_[i],1);
      for (size_t i=0; i<filmCount; ++i) wake_.collect(work.wake,films[i],.36);
      wake_.advance(work.wake);
      for (size_t i=0; i<count_; ++i) wake_.move(flakes_[i]);
      for (size_t i=0; i<filmCount; ++i) wake_.move(films[i]);
      wet_=true;
    } else {
      if (wet_) wake_.clear();
      work.wake.clearFeed();
      wet_=false;
    }
    work.head.fill(none);
    const double drag=std::exp(-1.2*materialStep), gain=1-std::exp(-materialStep*7.6*.66);
    for (size_t i=0; i<count_; ++i) {
      auto& b=flakes_[i];
      modeCurrent(b,mode,flowTime,folds,gain,grip);
      b.age+=materialStep;
      const double force=18*std::sin(b.age*2.7+b.phase);
      b.angle+=(1.1+b.spin)*materialStep;
      b.vx=std::max(-135.0,std::min(135.0,(b.vx+force*materialStep)*drag));
      b.vy=std::max(-135.0,std::min(135.0,(b.vy+18*materialStep)*drag));
      b.x+=b.vx*materialStep;
      b.y+=b.vy*materialStep;
      const int gx=cell(b.x),gy=cell(b.y);
      neighbors(work,gx,gy,[&](Flake& a){contactFlakes(a,b);});
      insert(work,gx,gy,i);
    }
    for (size_t i=0; i<filmCount; ++i) {
      auto& b=films[i];
      neighbors(work,cell(b.x),cell(b.y),[&](Flake& a){contactFilm(a,b);});
    }
    for (size_t i=0; i<count_; ++i) wall(flakes_[i]);
  }

 private:
  static constexpr int origin=3, none=-1;
  std::array<Flake,capacity> flakes_;
  MaterialWake wake_;
  size_t count_=0;
  double time_=0;
  bool wet_=false;

  static int cell(double p) { return std::floor(p/32)+origin; }

  static void insert(Workspace& work,int x,int y,int16_t value) {
    if (x<0||y<0||x>=gridSide||y>=gridSide) return;
    const int slot=y*gridSide+x;
    work.next[value]=none;
    if (work.head[slot]==none) work.head[slot]=value;
    else work.next[work.tail[slot]]=value;
    work.tail[slot]=value;
  }

  template <class Contact>
  void neighbors(const Workspace& work,int x,int y,const Contact& contact) {
    for (int j=std::max(0,y-2); j<=std::min(gridSide-1,y+2); ++j)
      for (int i=std::max(0,x-2); i<=std::min(gridSide-1,x+2); ++i)
        for (int at=work.head[j*gridSide+i]; at!=none; at=work.next[at]) contact(flakes_[at]);
  }

  static void wall(Flake& b) {
    const double dx=b.x-120,dy=b.y-120,d=std::hypot(dx,dy),overlap=d+b.r-119;
    if (overlap<=0) return;
    const double nx=dx/d,ny=dy/d,normal=std::max(0.0,b.vx*nx+b.vy*ny)*1.12;
    b.x-=overlap*nx;
    b.y-=overlap*ny;
    b.vx-=normal*nx;
    b.vy-=normal*ny;
  }

  static void contactFlakes(Flake& a,Flake& b) {
    const double dx=b.x-a.x,dy=b.y-a.y,reach=a.r+b.r;
    const double target=.95*reach;
    if (std::abs(dx)>=target||std::abs(dy)>=target) return;
    const double d=std::hypot(dx,dy), overlap=target-d;
    if (overlap<=0) return;
    const double nx=d?dx/d:1,ny=d?dy/d:0,share=b.r*b.r/(a.r*a.r+b.r*b.r),push=overlap*.64;
    a.x-=nx*push*share; a.y-=ny*push*share;
    b.x+=nx*push*(1-share); b.y+=ny*push*(1-share);
    const double impulse=std::min(0.0,(b.vx-a.vx)*nx+(b.vy-a.vy)*ny);
    a.vx+=nx*impulse*share; a.vy+=ny*impulse*share;
    b.vx-=nx*impulse*(1-share); b.vy-=ny*impulse*(1-share);
  }

  static void contactFilm(Flake& a,SoapFilm& b) {
    const double dx=b.x-a.x,dy=b.y-a.y,reach=a.r+b.r;
    if (std::abs(dx)>=reach||std::abs(dy)>=reach) return;
    const double d=std::hypot(dx,dy), contact=1-d/reach;
    if (contact<=0) return;
    b.axis=std::atan2(dy,dx);
    b.squash=std::max(b.squash,std::min(.26,contact*.46));
    const double overlap=reach*.98-d;
    if (overlap<=0) return;
    const double nx=d?dx/d:1,ny=d?dy/d:0;
    const double aMass=a.r*a.r*.2,bMass=b.r*b.r*.08, share=bMass/(aMass+bMass);
    const double vx=b.vx-a.vx,vy=b.vy-a.vy,normal=std::min(0.0,vx*nx+vy*ny);
    const double impulse=normal*1.24, drag=.085, push=overlap*.58;
    const double ix=nx*impulse+drag*(vx-nx*normal), iy=ny*impulse+drag*(vy-ny*normal);
    a.x-=nx*push*share; a.y-=ny*push*share;
    b.x+=nx*push*(1-share); b.y+=ny*push*(1-share);
    a.vx+=ix*share; a.vy+=iy*share;
    b.vx-=ix*(1-share); b.vy-=iy*(1-share);
    a.spin+=drag*share*((ny*vx-nx*vy)/std::max(1.0,a.r)-a.spin);
  }
};

}  // namespace wook
