#pragma once

#include "MaterialParticles.h"
#include "PathRaster.h"

namespace wook {

class AnemoneRaster : public PathRaster {
 public:
  template<class Colour,class Stops>
  AnemoneRaster(const MaterialParticles& particles,const Colour& colourAt,const Stops& stopCount) {
    if (!particles.anemoneCount()||!prepare()) return;
    for (size_t i=0;i<particles.size();++i) {
      const auto& b=particles.bodies()[i];
      if (b.material!=20) continue;
      const auto& reef=particles.anemone(b);
      const auto& f=anemoneForm(reef.form);
      const auto tint=b.tint();
      const auto stops=stopCount(tint);
      std::array<Rgba,3> colours;
      for (unsigned j=0;j<colours.size();++j) {
        auto paint=tint;
        paint.offset+=stops*j/3;
        colours[j]=rgba(tint.solid||tint.track?colourAt(paint):f.colours[reef.colourway][j]);
      }
      draw(b,reef,f,colours);
      if (failed_) break;
    }
    finish();
  }

  void row(int y,Rgba* out,uint8_t* ids) const { PathRaster::row(y,out,ids,20); }

 private:
  using Form=AnemoneForm;
  static Point polar(double length,double angle) { return {length*std::cos(angle),length*std::sin(angle)}; }

  static Rgba opacity(Rgba color,uint8_t a) {
    color.a=a;
    return color;
  }

  static Rgba interpolate(Rgba a,Rgba b,double amount) {
    const auto mix=[&](uint8_t from,uint8_t to){return clampByte(from+(to-from)*amount);};
    return {mix(a.r,b.r),mix(a.g,b.g),mix(a.b,b.b),mix(a.a,b.a)};
  }

  // The halo remains a local radial gradient after the crown is flattened.
  void halo(const Frame& frame,Rgba body,Rgba tip,bool flash) {
    const auto start=flash?opacity(tip,0xc0):opacity(body,0x99),mid=opacity(body,0x48);
    const int x0=std::max(0,int(std::floor(frame.origin.x-30*frame.scale)));
    const int y0=std::max(0,int(std::floor(frame.origin.y-30*frame.scaleY)));
    const int x1=std::min(displaySide,int(std::ceil(frame.origin.x+30*frame.scale)));
    const int y1=std::min(displaySide,int(std::ceil(frame.origin.y+30*frame.scaleY)));
    for (int y=y0;y<y1;++y) for (int x=x0;x<x1;++x) {
      const auto p=frame.local({x+.5,y+.5});
      const double u=(std::hypot(p.x,p.y)-3)/27;
      if (u>=1) continue;
      const auto colour=u<.56?interpolate(start,mid,std::max(0.0,u/.56)):
                             interpolate(mid,opacity(body,0),(u-.56)/.44);
      paint(x,y,colour,1);
    }
  }

  void disc(const Frame& frame,const Particle& b,const AnemoneState& reef,const Form& f,
            Rgba root,Rgba body,Rgba tip) {
    const double r=f.disc;
    Path outline;
    for (int i=0;i<64;++i) {
      const double a=tau*i/64;
      const double edge=r*(1+(f.ruffled()?.14:.04)*std::sin(5*a+b.phase)+.04*std::cos(3*a-b.phase));
      outline.add(polar(edge,a));
    }
    if (!beginClip(outline,frame)) return;
    for (int y=clip_.top;y<clip_.bottom;++y) for (int x=clip_.left;x<clip_.right;++x) {
      const auto p=frame.local({x+.5,y+.5});
      const double u=std::min(1.0,std::hypot(p.x,p.y)/(r*1.12));
      paint(x,y,u<.43?interpolate(root,body,u/.43):interpolate(body,root,(u-.43)/.57),1);
    }
    const bool spokes=f.shape==Form::Spokes;
    const int count=spokes?36:24;
    for (int i=0;i<count;++i) {
      const double a=tau*i/count+reef.rotation;
      Path ray;
      ray.add(polar(2,a));
      ray.quad(polar(.56*r,a+.12),polar(r*(i%3==0?1.15:.8),a),6);
      detailStroke(ray,frame,spokes&&i%3==0?1.9:.72,i%2?opacity(root,0xc8):opacity(tip,0xcc),false,true);
      if (spokes) dot(polar(.79*r,a),.68,frame,tip);
    }
    endClip();
  }

  // All arms and their discs share the same axis-aligned crown transform.
  void dot(Point at,double radius,const Frame& frame,Rgba colour) {
    const auto p=frame.place(at);
    // Small Canvas dots land about 1/32 pixel inside the analytic ellipse.
    // Taper off for larger dots and where Studio already expands newborn tips.
    const double scale=std::sqrt(frame.scale*frame.scaleY);
    if (scale<=0) return;
    const double taper=std::max(0.,std::min(1.,5*std::min(scale-.3,2.5-radius*scale)));
    radius-=taper*std::min(radius*.25,1/(32*scale));
    const double rx=radius*frame.scale,ry=radius*frame.scaleY;
    int left=clipped_?clip_.left:0,top=clipped_?clip_.top:0;
    int right=clipped_?clip_.right:displaySide,bottom=clipped_?clip_.bottom:displaySide;
    left=std::max(left,int(std::floor(p.x-rx)));right=std::min(right,int(std::ceil(p.x+rx)));
    top=std::max(top,int(std::floor(p.y-ry)));bottom=std::min(bottom,int(std::ceil(p.y+ry)));
    if (left>=right||top>=bottom) return;
    constexpr int samples=16;
    auto& coverage=scratch_->coverage;
    for (int y=top;y<bottom;++y) {
      std::fill(coverage+left,coverage+right,0);
      for (int sub=0;sub<samples;++sub) {
        const double dy=(y+(sub+.5)/samples-p.y)/ry;
        if (std::abs(dy)>=1) continue;
        const double width=rx*std::sqrt(1-dy*dy),lo=p.x-width,hi=p.x+width;
        const int first=std::max(left,int(std::floor(lo))),last=std::min(right,int(std::ceil(hi)));
        for (int x=first;x<last;++x) coverage[x]+=std::min(hi,x+1.0)-std::max(lo,double(x));
      }
      for (int x=left;x<right;++x) if (coverage[x]>0) paint(x,y,colour,coverage[x]/samples);
    }
  }

  void arm(const Frame& frame,const Form& f,const AnemoneState& reef,double phase,
           const AnemoneArm& arm,const AnemoneJoint& joint,Rgba root,Rgba body,Rgba tip) {
    const double w=arm.width,a=arm.a,p=arm.phase,draw=joint.drawIn;
    const double length=arm.reach*(1-.68*draw)*(.94+.08*std::cos(p+reef.beat));
    const double curl=f.shape==Form::Curl?1.28*std::sin(p+reef.beat*.65):arm.curve;
    const double mid=a+joint.swing+curl*.79,end=mid+joint.tip*.8-curl*.72;
    const Point base{arm.x,arm.y};
    const auto middle=base+polar(length*.54,mid);
    const auto terminal=middle+polar(length*.46,end);
    if (draw>.06) dot(terminal,w*1.85,frame,opacity(tip,clampByte(255*std::min(.65,.72*draw))));
    if (f.shape==Form::Carpet) {
      dot(terminal,w*1.12,frame,root);
      dot(terminal,w*.87,frame,std::sin(5*a+phase)>0?body:tip);
      dot(terminal-Point{.43,.6},w*.4,frame,rgba(0xffffff,0x77));
      return;
    }
    const auto c1=base+polar(length*.26,a-curl),c2=middle+polar(length*.21,mid);
    Path path;
    path.add(base);path.cubic(c1,c2,terminal,12);
    detailStroke(path,frame,w*1.23,opacity(root,0xcb),false,true);
    detailStroke(path,frame,w*.92,arm.row<.42?tip:body,false,true);
    detailStroke(path,frame,w*.29,rgba(0xffffff,0x66),false,true);
    if (f.shape==Form::Bands||f.shape==Form::Beads||f.shape==Form::Plume) {
      const bool plume=f.shape==Form::Plume,bands=f.shape==Form::Bands;
      const int count=plume?4:5;
      for (int j=1;j<=count;++j) {
        const double u=double(j)/(count+1),v=1-u;
        const auto p=base*(v*v*v)+c1*(3*v*v*u)+c2*(3*v*u*u)+terminal*(u*u*u);
        if (f.shape==Form::Beads) {
          dot(p,w*(.99-.43*u),frame,body);
          dot(p-Point{.4,.48},w*.44,frame,tip);
        } else {
          const double angle=a*v+end*u,across=bands?w*.41:w*(1.35-u*.57);
          const auto forward=polar(plume?3.5:.75,angle),lateral=polar(across,angle+tau*.25);
          Path band;
          band.add(p+forward+lateral);
          band.quad(p,p+forward-lateral,6);
          // Short, sharply bent plume barbs lose more ink than a straight hairline.
          detailStroke(band,frame,bands?1.35:.78,(j%2&&bands)?root:tip,false,true,plume?.13:.05);
        }
      }
    }
    if (f.shape==Form::Curl) {
      const int side=arm.curve>0?1:-1;
      const double angle=end-side*tau*.25,r=2.6+.79*std::sin(p+reef.beat);
      const double sweep=side*tau*.5*(1.34+.45*std::cos(p+reef.beat));
      const auto centre=terminal-polar(r,angle);
      Path curlPath;
      for (int i=0;i<=18;++i) curlPath.add(centre+polar(r,angle+i*sweep/18));
      detailStroke(curlPath,frame,w*.61,tip,false,true);
    } else {
      const double radius=w*(f.shape==Form::Bulb?1.03:f.shape==Form::Plume?.68:f.shape==Form::Green?.53:.39);
      dot(terminal,radius*(1+.36*draw),frame,tip);
      dot(terminal-Point{.21*radius,.28*radius},radius*.42,frame,rgba(0xffffff,0xbe));
    }
  }

  void draw(const Particle& b,const AnemoneState& reef,const Form& f,const std::array<Rgba,3>& colours) {
    const double open=.17+.83*(1-std::exp(-reef.age*3.9));
    const double pulse=open*(1+.048*std::sin(reef.beat)-.26*reef.recoil);
    const Frame frame({b.x,b.y},0,pulse*reef.size,reef.tilt);
    const auto root=colours[0],body=colours[1],tip=colours[2];
    halo(frame,body,tip,reef.flash>.45);
    disc(frame,b,reef,f,root,body,tip);
    if (failed_) return;
    reef.arms(b.phase,[&](int i,const AnemoneArm& geometry){
      arm(frame,f,reef,b.phase,geometry,reef.joints[i],root,body,tip);
    });
    const double height=.61+.13*std::sin(reef.beat);
    const double c=std::cos(reef.rotation),s=std::sin(reef.rotation);
    const double radii[]={3.6,2.92,2.45,1.84};
    const Rgba mouth[]={root,tip,body,rgba(0x140e26)};
    for (int i=0;i<4;++i) {
      Path shape;
      for (int j=0;j<24;++j) {
        const auto p=polar(radii[i],j*tau/24);
        shape.add({c*p.x-s*p.y*height,s*p.x+c*p.y*height});
      }
      fill(shape,frame,mouth[i]);
    }
  }
};

}  // namespace wook
