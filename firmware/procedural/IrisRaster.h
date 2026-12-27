#pragma once

#include "EyeGeometry.h"
#include "IrisClip.h"
#include "IrisHighlights.h"
#include "MaterialRaster.h"

namespace wook {

// Reconstruct the painted iris, then draw its moving lens, lids and corneal
// reflections. The material-response pass uses the same geometry without light.
class IrisRaster {
 public:
  Rgba* responsePlane() { return spokes_.data(); }

  void draw(MaterialDisplay& optics,const EyeGeometry& eye,Rgba* output,Rgba* scratch,bool sampled=false) {
    for (int y=0;y<displaySide;++y) {
      auto* row=scratch+y*displaySide;
      optics.materialRow(y,row);
      for (int x=0;x<displaySide;++x) row[x]=throughCanvas(row[x]);
    }
    drawPigment(scratch,eye,output,false,sampled);
  }

  // The lens receives the unprojected pigment after the same Canvas
  // round trip for both the colour and material-response passes.
  void drawPigment(const Rgba* pigment,const EyeGeometry& eye,Rgba* output,bool properties=false,bool sampled=false) {
    surround(pigment,!eye.slit&&!eye.grains,properties);
    const bool lit=!properties&&gather();
    if (properties || lit) project(eye,lit);
    std::fill_n(output,pixels,Rgba{0,0,0,static_cast<uint8_t>(properties?0:255)});
    if (!properties && !lit) return;
    const int first=std::max(0,int(std::floor(120-eye.width-3)));
    const int last=std::min(displaySide,int(std::ceil(120+eye.width+3)));
    for (int x=first;x<last;++x) {
      const double u=x+.5-120,x0=std::max(-eye.width,std::min(eye.width,u));
      const double t=lidParameter(x0,eye.width);
      columns_[x]={lidHeight(eye,t),eye.height*3.96*(1-2*t)/lidSlope(t,eye.width)};
    }
    if (lit) {
      cornea(eye,output,first,last);
      if (eye.grains) dottedLids(eye,output,average(),sampled);
      else highlights_.lids(eye,output,average(),sampled);
    }
    const bool sampledLens=sampled;
    if (sampledLens) lens_.prepare(eye);
    const bool sampledGrains=lit&&sampledLens&&eye.grains;
    const auto read=[&](int sx,int sy){return iris_[sy*displaySide+sx];};
    const double scale=120.0/eye.radius;
    const double sourceEdge=std::nextafter(displaySide-1.0,0.0);
    for (int y=0;y<displaySide;++y) {
      const auto mask=sampledLens?lens_.at(y):IrisClip::Row{};
      for (int x=first;x<last;++x) {
        if (!properties&&!inDisplay(x,y)) continue;
        const double u=x+.5-120,v=y+.5-120,vx=x+.5-eye.x,vy=y+.5-eye.y;
        const auto& lid=columns_[x];
        auto& dest=output[y*displaySide+x];
        // The pigment plane is free after projection. Reuse its alpha for
        // the four clip bits needed by the later additive grain passes.
        const uint8_t samples=sampledLens?mask.samples(x):0;
        if (sampledGrains) spokes_[y*displaySide+x].a=samples;
        const double r=std::hypot(vx,vy);
        if (r>eye.radius+1||(!eye.slit&&r<eye.hole-1)||std::abs(v)>lid.h+std::abs(lid.slope)+1) continue;
        const double coverage=sampledLens?IrisClip::Row::coverageOf(samples):clip(eye,u,v,r,lid.h,lid.slope);
        if (coverage) {
          const double sx=119.5+vx*scale,sy=119.5+vy*scale;
          if (sampledLens) {
            if (std::abs(vx)>=eye.radius||std::abs(vy)>=eye.radius) continue;
            // The transformed image clamps its source texels and applies
            // coverage from the destination rectangle over the lens mask.
            const double area=unit(eye.radius+.5-std::abs(vx))*unit(eye.radius+.5-std::abs(vy));
            const double tx=std::max(0.0,std::min(sourceEdge,sx)),ty=std::max(0.0,std::min(sourceEdge,sy));
            if (properties) dest=sampleResponse(read,tx,ty,coverage*area);
            else over(dest,samplePigment(read,tx,ty),coverage*area);
          } else if (properties) dest=sampleResponse(read,sx,sy,coverage);
          else over(dest,samplePigment(read,sx,sy),coverage);
        }
      }
    }
    if (lit) {
      if (eye.grains) grains(eye,output,sampledGrains);
      else highlights_.cornea(eye,output,sampledLens?&lens_:nullptr);
    }
  }

 private:
  static constexpr int pixels=displaySide*displaySide,bins=48;
  std::array<Rgba,pixels> iris_,spokes_;
  IrisClip lens_;
  IrisHighlights highlights_;
  struct LidColumn { double h,slope; };
  std::array<LidColumn,displaySide> columns_;
  std::array<std::array<float,4>,bins> sectors_;
  std::array<float,4> mean_;

  static double unit(double v) { return std::min(1.0,std::max(0.0,v)); }

  template<class Read>
  static Rgba sampleResponse(const Read& read,double sx,double sy,double coverage) {
    const int x=std::floor(sx),y=std::floor(sy);
    if (x<0||y<0||x>=displaySide-1||y>=displaySide-1) return {};
    const double u=sx-x,v=sy-y;
    const double weights[]={(1-u)*(1-v),u*(1-v),(1-u)*v,u*v};
    const Rgba pixels[]={read(x,y),read(x+1,y),read(x,y+1),read(x+1,y+1)};
    double value[4]={};
    for (int i=0;i<4;++i) {
      const auto p=pixels[i];
      value[0]+=weights[i]*clampByte(p.r*p.a/255.0);
      value[1]+=weights[i]*clampByte(p.g*p.a/255.0);
      value[2]+=weights[i]*clampByte(p.b*p.a/255.0);
      value[3]+=weights[i]*p.a;
    }
    const auto alpha=clampByte(value[3]*coverage);
    if (!alpha) return {};
    const auto channel=[&](double c){return clampByte(clampByte(c*coverage)*255.0/alpha);};
    return {channel(value[0]),channel(value[1]),channel(value[2]),alpha};
  }

  static void over(Rgba& to,Rgba from,double opacity=1) {
    const double a=from.a*opacity/255,b=to.a*(1-a)/255;
    const double sum=a+b;
    if (!sum) return;
    to={clampByte((from.r*a+to.r*b)/sum),clampByte((from.g*a+to.g*b)/sum),
        clampByte((from.b*a+to.b*b)/sum),clampByte(sum*255)};
  }

  void surround(const Rgba* pigment,bool rotate,bool properties) {
    std::copy_n(pigment,pixels,spokes_.data());
    if (!rotate) return;
    const auto read=[&](int x,int y){return pigment[y*displaySide+x];};
    constexpr double sine=.86602540378443864676;
    const double sourceEdge=std::nextafter(displaySide-1.0,0.0);
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x) {
      const double u=x+.5-120,v=y+.5-120;
      if (u*u+v*v>121*121) continue;
      auto& out=spokes_[y*displaySide+x];
      for (const double sin : {sine,-sine}) {
        const double sx=119.5-u*.5+v*sin,sy=119.5-v*.5-u*sin;
        // Canvas clamps the bilinear taps to the image and applies a
        // one-pixel coverage ramp at its rotated rectangle boundary.
        double area=1,tx=sx,ty=sy;
        if (sx<0||sy<0||sx>=displaySide-1||sy>=displaySide-1) {
          area=unit(sx+1)*unit(displaySide-sx)*unit(sy+1)*unit(displaySide-sy);
          if (!area) continue;
          tx=std::max(0.0,std::min(sourceEdge,sx));
          ty=std::max(0.0,std::min(sourceEdge,sy));
        }
        if (properties) {
          const auto p=sampleResponse(read,tx,ty,area);
          out=overPremultiplied(out,{clampByte(p.r*p.a/255.0),clampByte(p.g*p.a/255.0),
                                    clampByte(p.b*p.a/255.0),p.a});
        } else over(out,samplePigment(read,tx,ty),area);
      }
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

  // The corneal reflection lags the pupil. Draw it and the material-tinted
  // whites before the iris so the lens and its existing clip stay untouched.
  void cornea(const EyeGeometry& eye,Rgba* output,int first,int last) const {
    const double size=eye.slit?std::min(5.0,eye.hole*.38):eye.hole*.203;
    const double gx=eye.x-.37*eye.hole+(120-eye.x)*(eye.slit?.028:.081);
    const double gy=eye.y-(eye.slit?25:eye.hole*.47)+(120-eye.y)*.078;
    const double red=48+.52*mean_[0],green=48+.52*mean_[1],blue=48+.52*mean_[2];
    for (int i=first;i<last;++i) {
      const double p=(i+.5-120)/eye.width,h=columns_[i].h;
      if (std::abs(p)>=1) continue;
      const double dx=i+.5-eye.x,edge=dx*dx-eye.radius*eye.radius,glint=i+.5-gx;
      const double side=.97-.66*p*p;
      const int start=std::max(0,int(std::ceil(119.5-h)));
      const int end=std::min(displaySide,int(std::ceil(119.5+h)));
      for (int j=start;j<end;++j) {
        const double v=j+.5-120,dy=j+.5-eye.y;
        const double outside=edge+dy*dy,lip=h-v,top=h+v;
        auto& pixel=output[j*displaySide+i];
        if (outside>0) {
          const double depth=unit(outside/(eye.radius*27));
          const double globe=std::max(.08,side-.43*v*v/14400);
          const double light=globe*(.48+.52*depth)*unit(top*.052)*unit(lip*.114);
          const double wet=std::max(0.0,1-.48*(lip-3.4)*(lip-3.4))*unit(top*.1)*globe*53;
          pixel={clampByte(red*light+wet),clampByte(green*light+wet),clampByte(blue*light+wet),255};
        } else {
          const double gyDist=j+.5-gy;
          if (std::abs(glint)>size*2.7||std::abs(gyDist)>size*1.65) continue;
          const double a=(glint+.37*gyDist)/size,b=gyDist/(size*.73),d=a*a+b*b;
          const double bead=unit(1-5*((a-1.58)*(a-1.58)+(b+.52)*(b+.52)));
          const double glow=unit(1-d*.218);
          const double spot=unit(std::max(0.0,2.4-1.94*d)+.32*glow*glow+bead);
          if (spot<=0) continue;
          const double light=spot*unit(std::min(top,lip)*.25);
          pixel={clampByte(233*light),clampByte(251*light),clampByte(255*light),255};
        }
      }
    }
  }

  static double azimuth(int x,int y) {
    return float((std::atan2(y+.5-120,x+.5-120)+tau*.5)*bins/tau);
  }

  // Match iris-light.js without storing a per-pixel fibre or collar map.
  static double wave(double t) {
    const double x=t-std::floor(t+.5);
    return x*(8-16*std::abs(x));
  }

  void project(const EyeGeometry& eye,bool lit) {
    // Project just the texture rows reachable through the moving lids.
    // Include the antialias samples outside the lid and both bilinear texels.
    const double half=.99*eye.height+.5;
    const double scale=120.0/eye.radius;
    const double center=119.5+(120-eye.y)*scale;
    const auto bound=[](int row){return std::max(0,std::min(displaySide,row));};
    const int top=bound(int(std::floor(center-half*scale)));
    const int bottom=bound(int(std::floor(center+half*scale))+2);
    for (int y=top;y<bottom;++y) for (int x=0;x<displaySide;++x) {
      auto& pixel=iris_[y*displaySide+x];
      const double dx=x+.5-120,dy=y+.5-120,r=std::hypot(dx,dy);
      const double q=float(r/120),c=float(dx/r),s=float(dy/r),inner=eye.innerRadius(c,s);
      if (q>1||q<inner-.03) { pixel={}; continue; }
      const double d=119*eye.sourceRadius(q,inner);
      const auto pigment=spokes_[int(120+s*d)*displaySide+int(120+c*d)];
      if (!lit) { pixel=throughCanvas(pigment); continue; }
      const double u=std::max(0.0,(q-inner)/(1-inner)),angle=azimuth(x,y),t=angle/bins;
      const double arch=wave(9*t+.15*wave(5*t));
      const double tuft=wave(26*t+.21*arch-.52*q);
      const double split=t+.0031*tuft+.0017*wave(43*t+.86*q);
      const double ray=wave(83*split+.38*q+.055*wave(7*t+2*q));
      const double thread=wave(171*split-1.13*q+.18*ray+.085*wave(22*t-3*q));
      const double grain=int(32767*(.32*tuft+.41*ray+.27*thread))/32767.0;
      const double collar=int(65535*(.31+.072*arch+.048*wave(17*t+.18*tuft)+.024*tuft+.013*thread))/65535.0;
      const double fold=u-collar,crest=std::max(0.0,1-16*std::abs(fold));
      const double shoulder=std::max(0.0,1-7*std::abs(fold+.036));
      const double valley=std::max(0.0,1-13*std::abs(fold-.066));
      const double ring=std::max(0.0,1-28*std::abs(u-.060-.011*grain));
      const double raised=crest*crest*(1.07+.52*grain)+.37*shoulder+.66*ring;
      const double limb=std::min(1.0,(1-q)*6.5);
      const double cut=.065+.935*limb*limb*(3-2*limb);
      const double film=pigment.a/255.0;
      double base,texture,shine=0;
      if (eye.slit) {
        base=.45+.57*grain+.29*grain*grain+1.08*raised;
        texture=film*(.81+.36*grain);
      } else if (!eye.grains) {
        const double caustic=std::max(0.0,s*.75+c*.54);
        const double arc=std::max(0.0,1-22*std::abs(q-.84+.045*c));
        base=.22+.16*grain+.19*u*u+.38*caustic+arc*caustic+.65*raised;
        shine=caustic*caustic*arc*106+ring*24;
        texture=film*(1.02+.13*grain);
      } else {
        base=.13+.14*grain+.57*raised;
        texture=film*1.06;
      }
      const double light=cut*(.87+.23*s+.06*c)*(1-.51*valley)*(.14+.86*std::min(1.0,u*27));
      const int bin=int(angle)%bins;
      const double blend=angle-std::floor(angle);
      const auto channel=[&](int i,int value) {
        const double tint=sectors_[bin][i]*(1-blend)+sectors_[(bin+1)%bins][i]*blend;
        return clampByte((base*tint*(1-film*.53)+texture*value+shine)*light);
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

  struct LidPoint { float x,y; };
  struct LidDash { LidPoint first,last,normal; };
  struct Span { double begin,end; };

  static double lidSpeed(const EyeGeometry& eye,double t) {
    return std::hypot(lidSlope(t,eye.width),eye.height*3.96*(1-2*t));
  }

  // Five-point quadrature integrates the speed along the cubic. Each
  // dash is short enough to approximate its centreline with a chord.
  static double lidDistance(const EyeGeometry& eye,double first,double last) {
    constexpr double points[]={.046910077030668,.230765344947158,.5,.769234655052842,.953089922969332};
    constexpr double weights[]={.118463442528095,.239314335249683,.284444444444444,.239314335249683,.118463442528095};
    const double delta=last-first;
    double sum=0;
    for (int i=0;i<5;++i) sum+=weights[i]*lidSpeed(eye,first+delta*points[i]);
    return delta*sum;
  }

  static double lidAdvance(const EyeGeometry& eye,double from,double distance) {
    double to=from+distance/lidSpeed(eye,from);
    for (int i=0;i<3;++i) {
      if (to>1&&lidDistance(eye,from,1)<=distance) return 1;
      to-= (lidDistance(eye,from,to)-distance)/lidSpeed(eye,to);
    }
    return std::min(1.0,to);
  }

  // Canvas places dashes using chord lengths from a half-pixel flatness
  // test. Interpolate the curve parameter inside each measured interval.
  struct LidMeasure {
    struct Knot { double t,d; };
    std::array<Knot,33> knots{};
    size_t size=1;
    const EyeGeometry& eye;
    LidMeasure(const EyeGeometry& eye):eye(eye) { split(0,1,5); }

    double ordinate(double t) const { return -lidHeight(eye,t); }
    double slope(double t) const { return -eye.height*3.96*(1-2*t); }

    void split(double from,double to,int depth) {
      const double x=lidX(from,eye.width),y=ordinate(from),u=lidX(to,eye.width),v=ordinate(to);
      const double dx=u-x,dy=v-y,step=to-from;
      const double bend=std::max({std::abs(step*lidSlope(from,eye.width)-dx),
                                  std::abs(step*lidSlope(to,eye.width)-dx),
                                  std::abs(step*slope(from)-dy),std::abs(step*slope(to)-dy)});
      if (depth&&bend>1.5) {
        const double mid=(from+to)*.5;
        split(from,mid,depth-1);
        split(mid,to,depth-1);
      } else {
        knots[size]={to,knots[size-1].d+std::hypot(dx,dy)};
        ++size;
      }
    }

    double at(double distance,size_t& cursor) const {
      while (cursor+1<size&&knots[cursor].d<distance) ++cursor;
      const auto& a=knots[cursor-1];
      const auto& b=knots[cursor];
      return std::min(1.0,a.t+(b.t-a.t)*(distance-a.d)/(b.d-a.d));
    }
  };

  static Span capsuleSpan(const LidDash& dash,double scan,double r) {
    Span span{displaySide,0};
    const auto add=[&](double x){span.begin=std::min(span.begin,x);span.end=std::max(span.end,x);};
    for (const auto p : {dash.first,dash.last}) {
      const double dy=scan-p.y;
      if (std::abs(dy)>=r) continue;
      const double rx=std::sqrt(r*r-dy*dy);
      add(p.x-rx);add(p.x+rx);
    }
    const double dy=double(dash.last.y)-dash.first.y;
    if (dy!=0) for (const double side : {-r,r}) {
      const double t=(scan-dash.first.y-side*dash.normal.y)/dy;
      if (t>0&&t<1) add(dash.first.x+t*(dash.last.x-dash.first.x)+side*dash.normal.x);
    }
    return span;
  }

  static void addSpan(Span span,float* coverage) {
    const int first=std::max(0,int(std::floor(span.begin)));
    const int last=std::min(displaySide,int(std::ceil(span.end)));
    for (int x=first;x<last;++x) coverage[x]+=std::min(span.end,x+1.0)-std::max(span.begin,double(x));
  }

  void dottedLids(const EyeGeometry& eye,Rgba* output,Rgba tint,bool sampled) {
    // The dash distance is measured from the left corner of each lid.
    // At the outer stroke width adjacent round caps can overlap.
    std::array<LidDash,112> dashes;
    size_t count=0;
    const LidMeasure measure(eye);
    size_t cursor=1;
    double start=0;
    for (double distance=0;start<1 && count<dashes.size();distance+=3.65) {
      if (sampled) start=measure.at(distance,cursor);
      if (start==1) break;
      const double end=sampled?measure.at(distance+.25,cursor):lidAdvance(eye,start,.25);
      const double x0=120+lidX(start,eye.width),y0=120-lidHeight(eye,start);
      const double x1=120+lidX(end,eye.width),y1=120-lidHeight(eye,end);
      const double dx=x1-x0,dy=y1-y0,length=std::hypot(dx,dy);
      if (length>0) dashes[count++]={{float(x0),float(y0)},{float(x1),float(y1)},{float(-dy/length),float(dx/length)}};
      if (!sampled) start=lidAdvance(eye,start,3.65);
    }
    shadeDashes(dashes.data(),count,eye.height,2,.16,false,tint,output,sampled);
    shadeDashes(dashes.data(),count,eye.height,.775,.85,false,tint,output,sampled);
    shadeDashes(dashes.data(),count,eye.height,2,.16,true,tint,output,sampled);
    shadeDashes(dashes.data(),count,eye.height,.775,.85,true,tint,output,sampled);
  }

  static Span octagonalSpan(const LidDash& dash,double scan,double r) {
    Span span{displaySide,0};
    const double diag=.7071067811865475;
    const double nx=dash.normal.x,ny=dash.normal.y;
    const LidPoint ends[]={dash.first,dash.last};
    double lastX=dash.first.x-r*nx,lastY=dash.first.y-r*ny;
    const auto push=[&](double x,double y) {
      if ((lastY>scan)!=(y>scan)) {
        const double hit=lastX+(x-lastX)*(scan-lastY)/(y-lastY);
        span.begin=std::min(span.begin,hit);
        span.end=std::max(span.end,hit);
      }
      lastX=x;lastY=y;
    };
    for (int end=0;end<2;++end) {
      const double sign=end?-1:1;
      const auto p=ends[end];
      push(p.x-r*nx*sign,p.y-r*ny*sign);
      push(p.x-r*(nx+ny)*diag*sign,p.y-r*(ny-nx)*diag*sign);
      push(p.x-r*ny*sign,p.y+r*nx*sign);
      push(p.x+r*(nx-ny)*diag*sign,p.y+r*(ny+nx)*diag*sign);
      push(p.x+r*nx*sign,p.y+r*ny*sign);
    }
    push(dash.first.x-r*nx,dash.first.y-r*ny);
    return span;
  }

  static void shadeDashes(const LidDash* dashes,size_t count,double height,double r,double opacity,
                          bool mirror,Rgba tint,Rgba* output,bool sampled) {
    const int samples=sampled?4:16;
    std::array<Span,112> spans;
    std::array<float,displaySide> coverage;
    std::array<const LidDash*,112> active;
    const int first=std::max(0,int(std::floor(120-.99*height-r)));
    const int last=int(std::ceil(120+r));
    for (int y=first;y<last;++y) {
      size_t candidates=0;
      for (size_t i=0;i<count;++i) {
        const auto& dash=dashes[i];
        if (y+1>=std::min(dash.first.y,dash.last.y)-r&&y<=std::max(dash.first.y,dash.last.y)+r)
          active[candidates++]=&dash;
      }
      if (!candidates) continue;
      coverage.fill(0);
      for (int j=0;j<samples;++j) {
        const double scan=y+(sampled?IrisClip::Row::sampleY(mirror?3-j:j):(j+.5)/samples);
        const auto accumulate=[&](Span span) {
          if (!sampled) {
            addSpan(span,coverage.data());
            return;
          }
          const double sampleX=IrisClip::Row::sampleX(j);
          const int start=std::max(0,int(std::ceil(span.begin-sampleX)));
          const int end=std::min(displaySide,int(std::ceil(span.end-sampleX)));
          for (int x=start;x<end;++x) ++coverage[x];
        };
        size_t used=0;
        for (size_t i=0;i<candidates;++i) {
          const auto span=sampled?octagonalSpan(*active[i],scan,r):capsuleSpan(*active[i],scan,r);
          if (span.end>span.begin) spans[used++]=span;
        }
        std::sort(spans.begin(),spans.begin()+used,[](Span a,Span b){return a.begin<b.begin;});
        Span combined{displaySide,0};
        for (size_t i=0;i<used;++i) {
          if (spans[i].begin>combined.end) {
            accumulate(combined);
            combined=spans[i];
          } else combined.end=std::max(combined.end,spans[i].end);
        }
        accumulate(combined);
      }
      const int row=mirror?displaySide-1-y:y;
      for (int x=0;x<displaySide;++x) if (coverage[x]>0&&inDisplay(x,row))
        over(output[row*displaySide+x],tint,opacity*coverage[x]/samples);
    }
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

  void grains(const EyeGeometry& eye,Rgba* output,bool sampled) const {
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
        const double conicEdge=radius<=.603553390593274?1:.414213562373095;
        for (int py=std::max(0,int(std::floor(y-radius)));py<std::min(displaySide,int(std::ceil(y+radius)));++py) {
          for (int px=std::max(0,int(std::floor(x-radius)));px<std::min(displaySide,int(std::ceil(x+radius)));++px) {
            const double u=px+.5-120,v=py+.5-120;
            if (!inDisplay(px,py)||std::abs(u)>=eye.width) continue;
            if (sampled) {
              const auto mask=spokes_[py*displaySide+px].a;
              if (!mask) continue;
              double coverage=0;
              // The accelerated canvas uses a distance ramp for circles
              // wider than two pixels. It tessellates the smaller conics
              // into octagons, with a single edge per quadrant for the
              // smallest grains.
              if (radius>1) {
                const double d=std::hypot(px+.5-x,py+.5-y);
                coverage=unit(radius+.5-d)*IrisClip::Row::coverageOf(mask);
              } else {
                for (int sample=0;sample<4;++sample) {
                  const double dx=std::abs(px+IrisClip::Row::sampleX(sample)-x);
                  const double dy=std::abs(py+IrisClip::Row::sampleY(sample)-y);
                  if ((mask&(1<<sample))&&std::max(dx,dy)+conicEdge*std::min(dx,dy)<radius)
                    coverage+=.25;
                }
              }
              if (coverage) IrisHighlights::addLight(output[py*displaySide+px],colour,strength,coverage,true);
              continue;
            }
            const double slope=lidParameter(u,eye.width);
            const double h=lidHeight(eye,slope);
            const double boundary=eye.height*3.96*(1-2*slope)/lidSlope(slope,eye.width);
            const double coverage=clip(eye,u,v,std::hypot(120+u-eye.x,120+v-eye.y),h,boundary);
            if (!coverage) continue;
            constexpr int samples=16;
            double area=0;
            for (int row=0;row<samples;++row) {
              const double dy=py+(row+.5)/samples-y;
              if (std::abs(dy)>=radius) continue;
              const double dx=std::sqrt(radius*radius-dy*dy);
              area+=std::max(0.0,std::min(px+1.0,x+dx)-std::max(double(px),x-dx));
            }
            IrisHighlights::addLight(output[py*displaySide+px],colour,strength*area/samples*coverage,1,false);
          }
        }
      }
    }
  }

};

}  // namespace wook
