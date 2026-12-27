#pragma once

#include "MaterialParticles.h"
#include "PathRaster.h"

namespace wook {

class JellyRaster : public PathRaster {
 public:
  template<class Colour>
  JellyRaster(const MaterialParticles& particles,double beat,const Colour& colourAt) : PathRaster(true) {
    if (!particles.jellyCount()||!prepare()) return;
    for (size_t i=0;i<particles.size();++i) {
      const auto& b=particles.bodies()[i];
      if (b.material==18) draw(b,particles.jelly(b),colourAt(b.tint()),beat);
      if (failed_) break;
    }
    finish();
  }

  void row(int y,Rgba* out,uint8_t* ids) const { PathRaster::row(y,out,ids,18); }

 private:
  static Rgba hsl(double hue,double light) {
    hue=std::fmod(hue+360,360)/30;
    const auto component=[&](double offset) {
      const double k=std::fmod(offset+hue,12);
      return clampByte(255*(light-std::min(light,1-light)*std::max(-1.0,std::min(1.0,std::min(k-3,9-k)))));
    };
    return {component(0),component(8),component(4),255};
  }

  static Rgba opacity(Rgba color,double alpha) { color.a=clampByte(alpha*255);return color; }

  static ScreenGradient gradient(Rgba a,Rgba b,double t,double strength) {
    const auto channel=[&](uint8_t from,uint8_t to){return from+(to-from)*t;};
    const double alpha=channel(a.a,b.a)*strength;
    return {channel(a.r,b.r)*alpha/255,channel(a.g,b.g)*alpha/255,
            channel(a.b,b.b)*alpha/255,alpha};
  }

  static double pulse(double beat) { return std::pow(.5+.5*std::cos(tau*beat),1.75); }

  void halo(Point centre,double radius,const Frame& frame,Rgba colour,double strength) {
    Path circle;
    for (int j=0;j<32;++j) {
      const double a=tau*j/32;
      circle.add(centre+Point{radius*std::cos(a),radius*std::sin(a)});
    }
    fillShade(circle,frame,[&](Point p){
      const auto d=frame.local(p)-centre;
      const double q=1-jellyUnit(std::hypot(d.x,d.y)/radius);
      return gradient({},colour,q,strength);
    });
  }

  void tentacles(const JellyState& jelly,double r,double beat,double light,Rgba main,Rgba accent,Rgba ice) {
    const Frame coordinates({0,0},0,1);
    constexpr int parts=JellyState::segments;
    for (int i=0;i<jelly.count;++i) {
      const auto& arm=jelly.arms[i];
      const auto node=[&](int j){return arm.nodes[j].get(jelly.stable);};
      const bool thick=std::abs(arm.side)<.34;
      const Point start{node(0).x,node(0).y},end{node(parts).x,node(parts).y},line=end-start;
      const double length=line.x*line.x+line.y*line.y;
      Path path;
      path.add(start);
      for (int j=1;j<parts;++j) {
        const auto a=node(j),n=node(j+1);
        path.quad({a.x,a.y},{(double(a.x)+n.x)*.5,(double(a.y)+n.y)*.5},4);
      }
      path.add(end);
      const auto& outline=strokeOutline(path,r*(thick?.19:.066),false,true,true);
      fillShade(outline,coordinates,[&](Point p){
        const auto delta=p-start;
        const double t=length?jellyUnit((delta.x*line.x+delta.y*line.y)/length):0;
        const double strength=.19+.37*light;
        return t<.56?gradient(main,accent,t/.56,strength):gradient(accent,{},(t-.56)/.44,strength);
      });
      stroke(path,coordinates,std::max(.35,r*(thick?.048:.024)),opacity(thick?ice:main,.23+.37*light),false,true,true);
      for (int j=1;j<=parts;++j) {
        const auto n=node(j);
        const double f=double(j)/parts,wave=pulse(beat-(.71+.18*std::cos(arm.phase))*f+.085*std::sin(arm.phase));
        if (thick) {
          const double radius=r*.09*(1-.5*f);
          oval({n.x+std::sin(arm.phase+j*2.3-jelly.age*3)*r*.06,n.y},radius,radius,coordinates,
               opacity(accent,(.14+.36*wave)*(1-.68*f)));
        }
        if (wave>.52&&std::sin(j*17+arm.phase)>.05) {
          const double radius=std::max(.34,r*.038*wave);
          oval({n.x,n.y},radius,radius,coordinates,opacity(ice,wave*.78));
        }
      }
    }
  }

  static void fringe(Path& path,double w,double depth,double r,double phase,double turn,int sign,bool reverse=false) {
    for (int j=0;j<=40;++j) {
      const double a=tau*.5*(reverse?40-j:j)/40.0;
      path.add({w*std::cos(a),std::sin(a)*(sign*depth+r*.06*std::cos(10*a+phase)+turn*r*.07*std::cos(a))});
    }
  }

  struct GonadFrame {
    const Frame& bell;
    Point centre;
    double c,s;
    Point place(Point p) const {
      return bell.place(centre+Point{c*p.x-s*p.y,(s*p.x+c*p.y)*.56});
    }
  };

  void horseshoes(const Frame& bell,double w,double h,double depth,double r,double phase,double light,Rgba accent,Rgba ice) {
    for (int i=0;i<4;++i) {
      const double a=i*tau*.25+phase,c=std::cos(a),s=std::sin(a);
      const GonadFrame frame{bell,{.32*w*c,-.32*h+.34*depth*s},c,s};
      Path lens;
      for (int j=0;j<=24;++j) {
        const double angle=.6+j*(tau-1.2)/24,u=w*.19*std::cos(angle),v=w*.21*std::sin(angle);
        lens.add({u,v});
      }
      stroke(lens,frame,.093*r,opacity(accent,.37+.5*light),false,true,true);
      stroke(lens,frame,.028*r,opacity(ice,.37+.5*light),false,true,true);
    }
  }

  static double glassPosition(Point p,double w,double h) {
    const Point start{-.14*w,-.18*h},offset{.14*w,-.04*h},d=p-start;
    const double a=(1.1*w)*(1.1*w)-offset.x*offset.x-offset.y*offset.y;
    const double b=offset.x*d.x+offset.y*d.y;
    const double c=d.x*d.x+d.y*d.y;
    return jellyUnit((std::sqrt(b*b+a*c)-b)/a);
  }

  void draw(const Particle& b,const JellyState& jelly,uint32_t tint,double beat) {
    const JellyBell shape(b.r,jelly.swim);
    const double w=shape.span,h=shape.height,r=b.r,top=-h;
    const double depth=w*(jelly.pitch+.055*std::sin(jelly.age*1.4+b.phase));
    const double hue=jelly.hue+10*std::sin(jelly.age*.65+b.phase),light=pulse(beat);
    const auto main=tint?rgba(tint):hsl(hue,.65),accent=tint?main:hsl(hue+66,.73),ice=rgba(tint?0xfffaff:0xd9fff9);
    halo({b.x,b.y},2.35*r,Frame({0,0},0,1),main,.042+.51*light);
    tentacles(jelly,r,beat,light,main,accent,ice);
    const Frame body({b.x,b.y},jelly.angle,1),bell(body.place({0,shape.lip}),jelly.angle,1);
    Path farRim;
    fringe(farRim,w,depth,r,b.phase,jelly.turn,-1);
    stroke(farRim,bell,std::max(.45,r*.045),opacity(accent,.42+.38*light),false,true,true);
    horseshoes(bell,w,h,depth,r,b.phase+jelly.age*.14,light,accent,ice);

    Path hull;
    hull.add({-w,0});
    hull.cubic({-w*(1.04+shape.curl-.075*jelly.turn),-.53*h},{-.64*w,top},{0,top});
    hull.cubic({.64*w,top},{w*(1.04+shape.curl+.075*jelly.turn),-.53*h},{w,0});
    // Keep the diameter and returning rim in the same stroked bell path.
    fringe(hull,w,depth,r,b.phase,jelly.turn,1,true);
    fillShade(hull,bell,[&](Point p){
      const double t=glassPosition(bell.local(p),w,h);
      const double strength=.19+.43*light;
      if (t<.46) return gradient(accent,main,t/.46,strength);
      return t<.82?gradient(main,accent,(t-.46)/.36,strength):gradient(accent,ice,(t-.82)/.18,strength);
    });
    const double outlineWidth=std::max(.6,r*.054);
    const auto outline=opacity(main,.4+.59*light);
    stroke(hull,bell,outlineWidth,outline,true,false,true);
    if (!beginClip(hull,bell)) return;
    for (int i=0;i<17;++i) {
      const double a=tau*.5*i/16,x=std::cos(a)*w;
      Path rib;
      rib.add({x*.09,top+.06*h});
      rib.cubic({x*.61,top},{x*(1.02+shape.curl),-.46*h},{x,depth*std::sin(a)+.07*r},12);
      stroke(rib,bell,std::max(.3,r*(i%4?.016:.032)),opacity(i%2?accent:ice,(i%2?.18:.28)+.24*light),false,true,true);
    }
    for (int j=0;j<26;++j) {
      const double a=b.phase+j*2.399963,q=std::sqrt((j+.5)/26);
      const double radius=r*(.011+.013*(.5+.5*std::sin(7*a)));
      oval({w*q*std::cos(a),h*(-.34+.64*q*std::sin(a))},radius,radius,bell,
           opacity(j%3?ice:main,(.22+.53*light)*(.69+.3*std::sin(a+jelly.age*1.9))));
    }
    halo({-.31*w,-.76*h},.54*r,bell,ice,.17+.32*light);
    endClip();
    Path nearRim;
    fringe(nearRim,w,depth,r,b.phase,jelly.turn,1);
    stroke(nearRim,bell,std::max(.55,r*.046),opacity(ice,.51+.45*light),false,true,true);
    Path shine;
    shine.add({-.79*w,-.46*h});shine.quad({-.56*w,-.91*h},{-.16*w,-.93*h},16);
    stroke(shine,bell,r*.058,opacity(ice,.48+.43*light),false,true,true);
  }
};

}  // namespace wook
