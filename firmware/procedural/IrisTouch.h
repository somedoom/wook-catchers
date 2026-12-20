#pragma once

#include "EyeGeometry.h"
#include "MaterialTouch.h"

namespace wook {

struct IrisFrame {
  struct Shape { float x,y,rx,ry; uint8_t material; };
  std::array<Shape,496> shapes{};
  size_t count=0;
  double x=120,y=120,radius=72;

  template<class Replay>
  void capture(const Replay& scene) {
    const EyeGeometry eye(scene.eye(),scene.artTime(),scene.mode());
    x=eye.x;y=eye.y;radius=eye.radius;count=0;
    const auto& soap=scene.visibleSoap();
    for (size_t i=0;i<soap.filmCount();++i) add(eye,soap.films()[i],2);
    const auto& pigment=scene.visibleParticles();
    for (size_t i=0;i<pigment.size();++i)
      if (pigment.bodies()[i].material==4) add(eye,pigment.bodies()[i],4);
  }

 private:
  template<class Body>
  void add(const EyeGeometry& eye,const Body& body,uint8_t material) {
    const double u=body.x-120,v=body.y-120,d=std::max(1.0,std::hypot(u,v));
    const double scale=(eye.radius-eye.hole)/120,irisRadius=eye.hole+d*scale;
    const double px=x+u*irisRadius/d,py=y+v*irisRadius/d,extent=body.r*scale;
    if (std::abs(py-120)>eye.height+extent || count>=shapes.size()) return;
    shapes[count++]={float(px),float(py),float(extent+1.4),
                     float(std::min(13.0,body.r*irisRadius/d+1.4)),material};
  }
};

// The motion field carries each captured film or grain as a unit. Pixel
// ownership and the additive light buffer are caller-supplied raster scratch.
class IrisTouch {
 public:
  struct Workspace {
    std::array<int16_t,displaySide*displaySide> owner;
    std::array<float,displaySide*displaySide> score;
    std::array<float,displaySide*displaySide*3> light;
  };

  void reset() {
    nodes_.fill(Node{});
    finger_=active_=dragging_=waiting_=rendered_=hasFrame_=false;
    last_=0;
  }

  void remember(const IrisFrame* frame) {
    hasFrame_=frame&&frame->count;
    if (hasFrame_) frame_=*frame;
  }

  void start(TouchPoint point,double now) {
    if (waiting_) release(now,true);
    finger_=true;
    point_=origin_=point;
    since_=now;
    travel_=0;
    dragging_=waiting_=rendered_=false;
  }

  void move(TouchPoint point,double now) {
    if (!finger_ || waiting_) return;
    travel_=std::max(travel_,std::hypot(point.x-origin_.x,point.y-origin_.y));
    dragging_=dragging_||travel_>5;
    if (dragging_) { lastMove_=now;rendered_=false; }
    point_=point;
  }

  void end(double now,bool cancel) {
    if (!cancel&&dragging_&&(!rendered_||now-lastMove_<80)) {
      waiting_=true;
      releaseAt_=lastMove_+80;
    } else release(now,cancel);
  }

  void advance(double now) {
    if (waiting_) {
      if (!rendered_) releaseAt_=std::max(releaseAt_,now+48);
      if (now>=releaseAt_) release(now,false);
    }
    rendered_=true;
    const double age=finger_?now-since_:0;
    const double pull=finger_?std::min(1.0,std::max(0.0,std::max((age-holdDelay)/320,travel_/55))):0;
    const double dt=std::max(0.0,std::min(.04,(now-last_)/1000));
    last_=now;
    if (!active_&&!pull) return;
    const double damping=std::exp(-dt*13);
    double peak=0;
    for (int i=0;i<cells*cells;++i) {
      auto& node=nodes_[i];
      double tx=0,ty=0;
      if (pull) {
        const double x=point_.x-(i%cells*2+1),y=point_.y-(i/cells*2+1),noise=variation(i);
        const double attraction=pull*(hasFrame_?.42+.28*noise:.58+.34*noise)*std::exp(-(x*x+y*y)/9200);
        tx=x*attraction;
        ty=y*attraction;
      }
      node.vx=float((node.vx+(tx-node.dx)*100*dt)*damping);
      node.vy=float((node.vy+(ty-node.dy)*100*dt)*damping);
      node.dx=float(node.dx+node.vx*dt);
      node.dy=float(node.dy+node.vy*dt);
      peak=std::max(peak,std::max(std::abs(double(node.dx))+std::abs(node.dy),
                                (std::abs(double(node.vx))+std::abs(node.vy))*.05));
    }
    active_=peak>.035||pull>0;
    if (!active_) nodes_.fill(Node{});
  }

  void draw(const Rgba* source,Rgba* dest,const TouchResponse& profile,Workspace& work) const {
    std::copy_n(source,pixels,dest);
    if (!active_) return;
    work.light.fill(0);
    if (hasFrame_) group(work);
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x) {
      const int pixel=y*displaySide+x,owner=hasFrame_?work.owner[pixel]:-1;
      if (hasFrame_&&owner<0) {
        const double dx=x-frame_.x,dy=y-frame_.y;
        if (dx*dx+dy*dy>frame_.radius*frame_.radius) continue;
      }
      int cell=(y/2)*cells+x/2;
      if (owner>=0) {
        const auto& shape=frame_.shapes[owner];
        const int cx=int(binding(shape.x,0,displaySide-1)),cy=int(binding(shape.y,0,displaySide-1));
        cell=(cy/2)*cells+cx/2;
      }
      const double dx=nodes_[cell].dx,dy=nodes_[cell].dy,shift=std::abs(dx)+std::abs(dy);
      if (shift<.02) continue;
      const auto traits=at(profile,x,y);
      const double travelScale=owner<0?traits.travel:frame_.shapes[owner].material==2?.9:1.22;
      const double lift=owner<0?traits.lift:0;
      double px=x+dx*travelScale,py=y+dy*travelScale-lift*std::min(8.0,shift);
      const double distance=std::hypot(dx,dy);
      const double travel=std::min(1.0,distance/18);
      if (owner>=0) {
        const auto& shape=frame_.shapes[owner];
        if (shape.material==2) py-=travel*6;
        else {
          const double angle=travel*(variation(cell)-.5)*2.6,u=x-shape.x,v=y-shape.y;
          const double c=std::cos(angle)-1,s=std::sin(angle);
          px+=u*c-v*s;
          py+=u*s+v*c;
        }
      }
      const auto src=source[pixel];
      const double rgb[]={double(src.r),double(src.g),double(src.b)};
      const int ix=std::floor(px),iy=std::floor(py);
      const bool inside=ix>=0&&iy>=0&&ix<displaySide-1&&iy<displaySide-1;
      const double fx=px-ix,fy=py-iy;
      const double opacity=owner<0?1:1-.32*std::min(1.0,distance/28);
      for (int ch=0;ch<3;++ch) {
        work.light[pixel*3+ch]=float(work.light[pixel*3+ch]-rgb[ch]);
        if (!inside) continue;
        auto* a=work.light.data()+(iy*displaySide+ix)*3+ch;
        const double light=rgb[ch]*opacity;
        a[0]=float(a[0]+light*(1-fx)*(1-fy));
        a[3]=float(a[3]+light*fx*(1-fy));
        a[displaySide*3]=float(a[displaySide*3]+light*(1-fx)*fy);
        a[displaySide*3+3]=float(a[displaySide*3+3]+light*fx*fy);
      }
    }
    for (int i=0;i<pixels;++i) {
      const auto* value=work.light.data()+i*3;
      auto& p=dest[i];
      p={clampByte(p.r+double(value[0])),clampByte(p.g+double(value[1])),clampByte(p.b+double(value[2])),p.a};
    }
  }

 private:
  static constexpr int cells=displaySide/2,pixels=displaySide*displaySide;
  static constexpr int holdDelay=250;
  struct Node { float dx,dy,vx,vy; };
  std::array<Node,cells*cells> nodes_{};
  IrisFrame frame_;
  TouchPoint point_{},origin_{};
  double last_=0,since_=0,travel_=0,lastMove_=0,releaseAt_=0;
  bool finger_=false,active_=false,hasFrame_=false,dragging_=false,rendered_=false,waiting_=false;

  static double variation(int i) { return float(uint32_t(i+1)*2654435761u/4294967296.0); }

  static MaterialTraits at(const TouchResponse& profile,int x,int y) {
    if (!profile.map) return profile.uniform;
    const auto* v=profile.map->bytes().data()+(y/6*40+x/6)*3;
    return v[0]?MaterialTraits{v[0]/150.0,v[1]/120.0-1,v[2]/240.0}:MaterialTraits{1,0,0};
  }

  void release(double now,bool cancel) {
    if (finger_&&!cancel&&now-since_<holdDelay&&travel_<10) {
      for (int i=0;i<cells*cells;++i) {
        const double x=i%cells*2+1-point_.x,y=i/cells*2+1-point_.y,noise=variation(i);
        const double r=std::hypot(x,y),kick=(160+260*noise)*std::exp(-r*r/3900);
        const double theta=std::atan2(y,x)+(noise-.5)*1.2;
        nodes_[i].vx=float(nodes_[i].vx+kick*std::cos(theta));
        nodes_[i].vy=float(nodes_[i].vy+kick*std::sin(theta));
      }
      active_=true;
      last_=now;
    }
    finger_=waiting_=dragging_=false;
  }

  void group(Workspace& work) const {
    work.owner.fill(-1);
    work.score.fill(1);
    for (size_t i=0;i<frame_.count;++i) {
      const auto& s=frame_.shapes[i];
      const double angle=std::atan2(s.y-frame_.y,s.x-frame_.x),c=std::cos(angle),sin=std::sin(angle);
      const int reach=std::ceil(std::max(s.rx,s.ry));
      for (int y=std::max(0,int(std::floor(s.y-reach)));y<=std::min(displaySide-1,int(s.y+reach));++y) {
        for (int x=std::max(0,int(std::floor(s.x-reach)));x<=std::min(displaySide-1,int(s.x+reach));++x) {
          const double u=x-double(s.x),v=y-double(s.y);
          const double dx=(u*c+v*sin)/s.rx,dy=(v*c-u*sin)/s.ry,score=dx*dx+dy*dy;
          const int j=y*displaySide+x;
          if (score<work.score[j]) { work.score[j]=float(score);work.owner[j]=i; }
        }
      }
    }
  }
};

}  // namespace wook
