#pragma once

#include "Brush.h"
#include "MaterialMotion.h"
#include "Palette.h"
#include <array>
#include <memory>
#include <new>

namespace wook {

// Ink transports dye and palette phase through the same circular water tank.
class InkPlume {
 public:
  static constexpr int side=112;
  static constexpr int cellCount=side*side;
  static constexpr double cell=240.0/side;
  static constexpr double step=1.0/30;

  struct Point { double x,y; };

  bool wet() const { return wet_; }
  bool ready() const { return !failed_; }

  void clear() {
    for (auto* grid:{&u_,&v_,&uNext_,&vNext_,&dye_,&next_,&pressure_,&pNext_,&curl_,&div_,&transport_})
      grid->fill(0);
    wet_=false;
    failed_=false;
    clock_=0;
    firstLine_=lineCount_=0;
    for (size_t i=0;i<layerCount_;++i) layers_[i].reset();
    layerCount_=0;
  }

  template<class Use>
  void tints(const Use& use) const {
    for (size_t i=0;i<layerCount_;++i) use(layers_[i]->tint);
    for (size_t i=0;i<lineCount_;++i) use(lineAt(i).tint);
  }

  void emit(const Deposit& d,PaintTint tint,unsigned stops) {
    MaterialRandom random(d.seed);
    wet_=true;
    auto* layer=pigment(tint,stops);
    if (failed_) return;
    const double angle=stops?tau*tint.offset/stops:0;
    const Point phase{std::cos(angle),std::sin(angle)};
    const double r=(6.6+4*d.pressure)*d.scale,lean=random.next()-.5;
    brush(d.x,d.y,r,[&](int i,double dx,double dy,double w) {
      const double rib=.78+.22*std::cos(11*dx+2*dy+lean);
      inject(i,2.1*w*w*rib,layer,phase);
      v_[i]=bound(v_[i]+(15+13*d.pressure)*w,-56,56);
      u_[i]=u_[i]+lean*5*w;
    });
    for (int k=0;k<3;++k) {
      const double a=(random.next()-.5)*.85,tail=.45+k*.46;
      brush(d.x+r*(lean*.42+a)*tail,d.y-r*tail,r*(.53-.1*k),[&](int i,double,double,double w) {
        inject(i,w*w*(.80-k*.18),layer,phase);
      });
    }
    for (int sign:{-1,1}) {
      const double power=-(12+14*random.next())*sign;
      const double x=d.x+sign*r*(.59+.41*random.next());
      const double y=d.y+r*(random.next()*.6-.12);
      const double radius=r*(1.28+random.next()*.55);
      brush(x,y,radius,[&](int i,double dx,double dy,double w) {
        u_[i]=bound(u_[i]-power*dy*w,-58,58);
        v_[i]=bound(v_[i]+power*dx*w,-58,58);
      });
    }
    for (int n=0;n<4;++n) {
      const int sign=n%2?1:-1;
      const double offset=random.next()*.5,arc=.7+random.next()*.55;
      auto& line=appendLine();
      line.age=0;
      line.tint=tint;
      for (size_t j=0;j<line.points.size();++j) {
        const double k=double(j)/(line.points.size()-1);
        line.points[j]={
          (d.x+r*(lean*.28+sign*(.14+offset+.42*std::sin(k*tau*.5*arc)))*k)/cell,
          (d.y+r*(1.03-2.7*k+.19*std::sin(k*tau+offset)))/cell
        };
      }
      line.weight=.55+random.next()*.35;
    }
  }

  void stir(double x,double y,double dx,double dy,double size) {
    if (!wet_) return;
    brush(x,y,21*size,[&](int i,double,double,double w) {
      u_[i]=bound(u_[i]+dx*1.75*w,-58,58);
      v_[i]=bound(v_[i]+dy*1.75*w,-58,58);
    });
  }

  template<class Feed>
  void share(const Feed& feed) const {
    if (!wet_) return;
    for (int y=2;y<side;y+=5) for (int x=2;x<side;x+=5) {
      const int i=y*side+x;
      if (dye_[i]>.015)
        feed((x+.5)*cell,(y+.5)*cell,u_[i]*cell,v_[i]*cell,5,std::min(.8,double(dye_[i])));
    }
  }

  template<class Body>
  void couple(Body& b,uint8_t material,double* warmth=nullptr) {
    if (!wet_) return;
    const double x=b.x/cell-.5,y=b.y/cell-.5,density=sample(dye_,x,y);
    if (density<.002 && std::hypot(b.vx,b.vy)<3) return;
    const double dx=b.vx-sample(u_,x,y)*cell,dy=b.vy-sample(v_,x,y)*cell;
    const bool light=b.r<4||material==17;
    const double wetness=std::min(1.0,density*3);
    const double gain=wetness*materialStep*(light?8:3.5);
    b.vx-=dx*gain;
    b.vy-=dy*gain;
    if (warmth) *warmth*=1-wetness*materialStep*.7;
    const double lift=material==6||material==13?35:material==2?12:0;
    const double drag=(light?1.7:6)*materialStep/cell;
    brush(b.x,b.y,std::max(4.0,1.6*b.r),[&](int i,double ox,double oy,double w) {
      const double radial=(dx*ox+dy*oy)*.68;
      u_[i]=bound(u_[i]+(dx+ox*radial)*w*drag,-58,58);
      v_[i]=bound(v_[i]+(dy+oy*radial-lift)*w*drag,-58,58);
    });
  }

  template<class Flow,class Current>
  void advance(double dt,uint8_t mode,bool hasFlow,bool mixed,const Flow& flow,const Current& current) {
    if (!wet_) return;
    clock_+=dt;
    if (clock_+1e-9<step) return;
    clock_-=step;
    const auto* tank=geometry();
    if (!tank) {failed_=true;return;}
    for (const int i:*tank) {
      const double x=i%side-u_[i]*step,y=i/side-v_[i]*step;
      uNext_[i]=sample(u_,x,y)*.993;
      vNext_[i]=sample(v_,x,y)*.993+step*29*std::min(1.55,double(dye_[i]));
      const double px=(i%side+.5)*cell,py=(i/side+.5)*cell;
      if (mixed && dye_[i]>.002) {
        const auto f=current(px,py);
        uNext_[i]=uNext_[i]+(f.x/cell-uNext_[i])*step*2;
        vNext_[i]=vNext_[i]+(f.y/cell-vNext_[i])*step*2;
      }
      if (hasFlow) {
        const auto f=flow(px,py);
        const double drag=mode==3?1:mode==2||mode==1?0:.55;
        uNext_[i]=uNext_[i]+(f.x/cell-drag*uNext_[i])*step*3.6;
        vNext_[i]=vNext_[i]+(f.y/cell-drag*vNext_[i])*step*3.6;
      }
    }
    projectVelocity(*tank);
    transportDye(*tank);
    moveLines();
  }

  template<class Colour>
  bool paint(float* height,uint8_t* ids,uint32_t* tints,const Colour& colourAt) {
    if (!wet_) return false;
    if (layerCount_ && tints) resolveColours(colourAt);
    for (int y=0;y<240;++y) for (int x=0;x<240;++x) {
      const double gx=(x+.5)/cell-.5,gy=(y+.5)/cell-.5;
      const double density=sample(dye_,gx,gy);
      if (density<.002) continue;
      const int i=y*240+x;
      height[i]=density*3.7;
      ids[i]=5;
      if (layerCount_ && tints) {
        const double tinted=sample(colour_[0],gx,gy),mix=std::min(1.0,tinted/density);
        if (mix<=.015) continue;
        constexpr int natural[]={129,81,197};
        uint32_t packed=0x1000000;
        for (int k=0;k<3;++k) {
          const double c=255*sample(colour_[k+1],gx,gy)/tinted;
          packed|=uint32_t(clampByte(c*mix+natural[k]*(1-mix)))<<(16-8*k);
        }
        tints[i]=packed;
      }
    }
    for (size_t n=0;n<lineCount_;++n) paintLine(lineAt(n),height,ids,tints,colourAt);
    return true;
  }

  struct Paint {
    std::array<float,240*240> height;
    std::array<uint8_t,240*240> ids;
    std::array<uint32_t,240*240> tints;
  };

  template<class Colour>
  const Paint* prepare(const Colour& colourAt) {
    if (!paint_) paint_.reset(new(std::nothrow) Paint);
    if (!paint_) {failed_=true;return nullptr;}
    paint_->height.fill(0);
    paint_->ids.fill(0);
    paint_->tints.fill(0);
    paint(paint_->height.data(),paint_->ids.data(),paint_->tints.data(),colourAt);
    return paint_.get();
  }

 private:
  using Grid=std::array<float,cellCount>;
  using Phases=std::array<Grid,3>;

  struct Tank {
    std::array<uint16_t,cellCount> cells;
    size_t count=0;
    const uint16_t* begin() const { return cells.data(); }
    const uint16_t* end() const { return cells.data()+count; }
    Grid wall{},nx{},ny{};
    Tank() {
      constexpr double center=(side-1)*.5;
      for (int y=1;y<side-1;++y) for (int x=1;x<side-1;++x) {
        const double dx=x-center,dy=y-center,r=std::hypot(dx,dy);
        if (r>side*.5-1.6) continue;
        const int i=y*side+x;
        cells[count++]=i;
        wall[i]=bound(r-(side*.5-4.1),0,1);
        nx[i]=dx/r;
        ny[i]=dy/r;
      }
    }
  };

  struct Layer {
    PaintTint tint;
    unsigned stops;
    std::unique_ptr<Phases> values,scratch;
  };

  struct Line {
    std::array<Point,20> points;
    PaintTint tint;
    double age,weight;
  };

  Grid u_{},v_{},uNext_{},vNext_{},dye_{},next_{},pressure_{},pNext_{},curl_{},div_{},transport_{};
  std::array<Grid,4> colour_;
  std::array<std::unique_ptr<Layer>,PaletteBank::capacity> layers_;
  size_t layerCount_=0;
  std::array<Line,96> lines_;
  std::unique_ptr<Paint> paint_;
  size_t firstLine_=0,lineCount_=0;
  bool wet_=false,failed_=false;
  double clock_=0;

  static const Tank* geometry() {
    static const auto* const tank=new(std::nothrow) Tank;
    return tank;
  }

  static double bound(double value,double low,double high) {
    return std::max(low,std::min(high,value));
  }

  static double sample(const Grid& a,double x,double y) {
    x=bound(x,0,side-1.001);
    y=bound(y,0,side-1.001);
    const int ix=int(x),iy=int(y),i=iy*side+ix;
    const double fx=x-ix,fy=y-iy;
    return (a[i]+(double(a[i+1])-a[i])*fx)*(1-fy)+
           (a[i+side]+(double(a[i+side+1])-a[i+side])*fx)*fy;
  }

  template<class Apply>
  static void brush(double x,double y,double r,const Apply& apply) {
    x=x/cell-.5;
    y=y/cell-.5;
    r=std::max(1.2,r/cell);
    for (int row=std::max(1,int(std::floor(y-r)));row<=std::min(double(side-2),y+r);++row)
      for (int col=std::max(1,int(std::floor(x-r)));col<=std::min(double(side-2),x+r);++col) {
        const double dx=(col-x)/r,dy=(row-y)/r,w=1-dx*dx-dy*dy;
        if (w>0) apply(row*side+col,dx,dy,w);
      }
  }

  Layer* pigment(PaintTint tint,unsigned stops) {
    if (!tint.track && !tint.solid) return nullptr;
    for (size_t i=0;i<layerCount_;++i) {
      const auto& layer=layers_[i];
      if (layer->tint.track==tint.track && layer->tint.solid==tint.solid) return layer.get();
    }
    if (layerCount_==layers_.size()) {failed_=true;return nullptr;}
    auto values=std::unique_ptr<Phases>(new(std::nothrow) Phases{});
    auto scratch=std::unique_ptr<Phases>(new(std::nothrow) Phases{});
    if (!values||!scratch) {failed_=true;return nullptr;}
    tint.offset=0;
    auto& layer=layers_[layerCount_];
    layer.reset(new(std::nothrow) Layer{tint,stops,std::move(values),std::move(scratch)});
    if (!layer) {failed_=true;return nullptr;}
    ++layerCount_;
    return layer.get();
  }

  void inject(int i,double amount,Layer* layer,Point phase) {
    const double total=dye_[i]+amount,kept=std::min(4.0,total),ratio=kept/total;
    dye_[i]=kept;
    if (layer) {
      auto& value=*layer->values;
      value[0][i]=value[0][i]+amount;
      value[1][i]=value[1][i]+amount*phase.x;
      value[2][i]=value[2][i]+amount*phase.y;
    }
    if (ratio<1) for (size_t k=0;k<layerCount_;++k)
      for (auto& grid:*layers_[k]->values) grid[i]=grid[i]*ratio;
  }

  void projectVelocity(const Tank& tank) {
    for (const int i:tank)
      curl_[i]=.5*(double(vNext_[i+1])-vNext_[i-1]-uNext_[i+side]+uNext_[i-side]);
    for (const int i:tank) {
      const double dx=.5*(std::abs(double(curl_[i+1]))-std::abs(double(curl_[i-1])));
      const double dy=.5*(std::abs(double(curl_[i+side]))-std::abs(double(curl_[i-side])));
      const double strength=step*7*curl_[i]/(.08+std::hypot(dx,dy));
      uNext_[i]=uNext_[i]+dy*strength;
      vNext_[i]=vNext_[i]-dx*strength;
    }
    for (const int i:tank)
      div_[i]=.5*(double(uNext_[i+1])-uNext_[i-1]+vNext_[i+side]-vNext_[i-side]);
    Grid* pressure=&pressure_;
    Grid* next=&pNext_;
    for (int pass=0;pass<12;++pass) {
      const auto& p=*pressure;
      for (const int i:tank)
        (*next)[i]=(double(p[i-1])+p[i+1]+p[i-side]+p[i+side]-div_[i])*.25;
      std::swap(pressure,next);
    }
    for (const int i:tank) {
      double a=uNext_[i]-.5*(double((*pressure)[i+1])-(*pressure)[i-1]);
      double b=vNext_[i]-.5*(double((*pressure)[i+side])-(*pressure)[i-side]);
      const double normal=(a*tank.nx[i]+b*tank.ny[i])*tank.wall[i];
      a-=normal*tank.nx[i];
      b-=normal*tank.ny[i];
      u_[i]=bound(a,-58,58);
      v_[i]=bound(b,-58,58);
      transport_[i]=sample(dye_,i%side-u_[i]*step,i/side-v_[i]*step);
    }
  }

  void transportDye(const Tank& tank) {
    double peak=0,mass=0,before=0;
    for (const int i:tank) {
      const int x=i%side,y=i/side;
      const double dx=u_[i]*step,dy=v_[i]*step;
      const double reverse=sample(transport_,x+dx,y+dy);
      const int j=int(bound(y-dy,0,side-1.001))*side+int(bound(x-dx,0,side-1.001));
      const auto limits=std::minmax({dye_[j],dye_[j+1],dye_[j+side],dye_[j+side+1]});
      const double corrected=bound(transport_[i]+.47*(dye_[i]-reverse),limits.first,limits.second);
      const double nearby=.25*(double(transport_[i-1])+transport_[i+1]+transport_[i-side]+transport_[i+side]);
      next_[i]=.9994*(.992*corrected+.008*nearby);
      peak=std::max(double(next_[i]),peak);
      mass+=next_[i];
      before+=dye_[i];
    }
    const double retention=mass?std::min(1.035,before*.9994/mass):1;
    for (const int i:tank) next_[i]=next_[i]*retention;
    moveColours(tank);
    dye_.swap(next_);
    wet_=peak>.003;
  }

  void moveColours(const Tank& tank) {
    size_t retained=0;
    for (size_t index=0;index<layerCount_;++index) {
      auto& layer=layers_[index];
      double peak=0;
      const auto& source=*layer->values;
      auto& channels=*layer->scratch;
      for (const int i:tank) {
        if (next_[i]<.001 || transport_[i]<.0001) {
          channels[0][i]=channels[1][i]=channels[2][i]=0;
          continue;
        }
        const double x=i%side-u_[i]*step,y=i/side-v_[i]*step,ratio=double(next_[i])/transport_[i];
        for (size_t k=0;k<channels.size();++k) channels[k][i]=sample(source[k],x,y)*ratio;
        peak=std::max(peak,double(channels[0][i]));
      }
      if (peak<.0001) layer.reset();
      else {
        layer->scratch.swap(layer->values);
        if (retained!=index) layers_[retained]=std::move(layer);
        ++retained;
      }
    }
    layerCount_=retained;
  }

  template<class Colour>
  void resolveColours(const Colour& colourAt) {
    const auto* tank=geometry();
    if (!tank) {failed_=true;return;}
    for (auto& channel:colour_) channel.fill(0);
    for (size_t index=0;index<layerCount_;++index) {
      const auto& layer=layers_[index];
      const auto& values=*layer->values;
      for (const int i:*tank) {
        const double mass=values[0][i];
        if (mass<.0001) continue;
        auto tint=layer->tint;
        tint.offset=std::atan2(double(values[2][i]),double(values[1][i]))*layer->stops/tau;
        const uint32_t rgb=colourAt(tint);
        colour_[0][i]=colour_[0][i]+mass;
        for (int k=0;k<3;++k) colour_[k+1][i]=colour_[k+1][i]+mass*(rgb>>(16-8*k)&255)/255;
      }
    }
  }

  Line& lineAt(size_t index) { return lines_[(firstLine_+index)%lines_.size()]; }
  const Line& lineAt(size_t index) const { return lines_[(firstLine_+index)%lines_.size()]; }

  void dropLine() {
    firstLine_=(firstLine_+1)%lines_.size();
    --lineCount_;
  }

  Line& appendLine() {
    if (lineCount_==lines_.size()) dropLine();
    return lineAt(lineCount_++);
  }

  void moveLines() {
    while (lineCount_ && lineAt(0).age+step>7) dropLine();
    for (size_t i=0;i<lineCount_;++i) {
      auto& line=lineAt(i);
      line.age+=step;
      for (auto& p:line.points) {
        const double x=sample(u_,p.x,p.y),y=sample(v_,p.x,p.y);
        p.x=bound(p.x+step*x,1,side-2);
        p.y=bound(p.y+step*y,1,side-2);
      }
    }
  }

  template<class Colour>
  static void paintLine(const Line& line,float* height,uint8_t* ids,uint32_t* tints,const Colour& colourAt) {
    const uint32_t rgb=tints?colourAt(line.tint):0;
    const double gain=line.weight*std::exp(-line.age*.46);
    for (size_t j=1;j<line.points.size();++j) {
      const auto& p=line.points[j-1];
      const auto& q=line.points[j];
      const double dx=(q.x-p.x)*cell,dy=(q.y-p.y)*cell,length=std::hypot(dx,dy);
      if (length>16) continue;
      const int steps=std::max(1,int(std::ceil(length)));
      const double strength=gain*std::min(1.0,length)/std::max(1.0,length/3);
      for (int k=0;k<steps;++k) {
        const double x=p.x*cell+.5+dx*k/steps,y=p.y*cell+.5+dy*k/steps;
        if (x<0 || y<0 || x>=239 || y>=239) continue;
        const int ix=int(x),iy=int(y),i=iy*240+ix;
        const double fx=x-ix,fy=y-iy;
        height[i]=height[i]+strength*(1-fx)*(1-fy);
        height[i+1]=height[i+1]+strength*fx*(1-fy);
        height[i+240]=height[i+240]+strength*(1-fx)*fy;
        height[i+241]=height[i+241]+strength*fx*fy;
        for (const int at:{i,i+1,i+240,i+241}) {
          ids[at]=5;
          if (rgb&&!tints[at]) tints[at]=rgb;
        }
      }
    }
  }
};

}  // namespace wook
