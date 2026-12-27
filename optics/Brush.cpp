// Studio's optional CPU path for the small hot loops in lit-brush.js.
// Geometry, species, colour, motion and all controls stay with the scene.
// The JS fallback also acts as the pixel oracle in tests/prism.py.
#include <wasm_simd128.h>
#define EXPORT(name) extern "C" __attribute__((export_name(#name)))
using Byte = unsigned char;
constexpr int size = 240, area = size*size;
struct Pixel { Byte r,g,b,a; };
struct RGB {
  double r,g,b;
  explicit RGB(unsigned colour) : r(colour>>16&255), g(colour>>8&255), b(colour&255) {}
  RGB(double x,double y,double z) : r(x),g(y),b(z) {}
};
static Pixel image[area];
static Byte material[area], pen;
EXPORT(pixels) Pixel* pixels(){return image;}
EXPORT(ids) Byte* ids(){return material;}
EXPORT(use) void use(Byte id){pen=id;}

template<typename T> static inline T min(T a,T b){return a<b?a:b;}
template<typename T> static inline T max(T a,T b){return a>b?a:b;}
static inline double sq(double v){return v*v;}
static inline double root(double v){return __builtin_sqrt(v);}
static inline double absolute(double v){return __builtin_fabs(v);}
static inline double unit(double v){return min(1.,max(0.,v));}
static inline int start(double x){return max(0,int(__builtin_floor(x)));}
static inline int end(double x){return min(size-1,int(__builtin_floor(x)));}

// One vector holds straight RGBA. Round to even on coverage writes,
// matching Uint8ClampedArray, and round to nearest on accumulated light.
static inline v128_t unpack(Pixel &p){
  const auto bytes=wasm_v128_load32_zero(&p);
  const auto half=wasm_u16x8_extend_low_u8x16(bytes);
  const auto vec=wasm_u32x4_extend_low_u16x8(half);
  return wasm_f32x4_convert_u32x4(vec);
}
static inline void pack(Pixel &p,v128_t out,bool nearest){
  auto v=wasm_u32x4_trunc_sat_f32x4(nearest?wasm_f32x4_nearest(out):wasm_f32x4_add(out,wasm_f32x4_splat(.5f)));
  auto w=wasm_u16x8_narrow_i32x4(v,v);
  auto b=wasm_u8x16_narrow_i16x8(w,w);
  wasm_v128_store32_lane(&p,b,0);
}
static inline void cover(int i,RGB c,double a){
  if(a<.001)return;
  Pixel& p=image[i];
  const auto colour=wasm_f32x4_make(c.r,c.g,c.b,255);
  if(!p.a||a>.998){
    material[i]=pen;
    pack(p,wasm_f32x4_replace_lane(colour,3,a*255),true);
    return;
  }
  const double left=p.a*(1-a),alpha=255*a+left,k=255*a/alpha;
  if(255*a>left*.45)material[i]=pen;
  const auto prev=unpack(p);
  const auto diff=wasm_f32x4_sub(colour,prev);
  const auto out=wasm_f32x4_add(prev,wasm_f32x4_mul(diff,wasm_f32x4_splat(k)));
  pack(p,wasm_f32x4_replace_lane(out,3,alpha),true);
}
static inline void light(int i,RGB c,double a){
  if(a<.001)return;
  Pixel& p=image[i];
  if(255*a>p.a*.45)material[i]=pen;
  if(!p.a){
    pack(p,wasm_f32x4_make(c.r,c.g,c.b,255*a),true);
    return;
  }
  const auto colour=wasm_f32x4_make(c.r,c.g,c.b,255);
  const double alpha=p.a+a*(255-p.a),inv=1/alpha;
  const double gain=255*a*inv,base=p.a*inv,mask=base*a/255;
  const auto prev=unpack(p);
  const auto k=wasm_f32x4_sub(wasm_f32x4_splat(base),wasm_f32x4_mul(wasm_f32x4_splat(mask),colour));
  const auto out=wasm_f32x4_add(wasm_f32x4_mul(prev,k),wasm_f32x4_mul(wasm_f32x4_splat(gain),colour));
  pack(p,wasm_f32x4_replace_lane(out,3,alpha),false);
}

// Pass the cutoff as a scalar. It is constant over the whole primitive.
EXPORT(halo) void halo(double x,double y,double r,unsigned colour,double a,double cutoff){
  const int x0=start(x-r),x1=end(x+r),y1=end(y+r);
  const RGB c(colour);
  const double inv=1/(r*r);
  for(int v=start(y-r);v<=y1;v++){
    const double slice=1-sq(v+.5-y)*inv;
    if(slice<cutoff)continue;
    const double reach=r*root(slice-cutoff);
    const int last=min(x1,end(x+reach));
    for(int u=max(x0,start(x-reach));u<=last;u++){
      const double e=slice-sq(u+.5-x)*inv;
      if(e>=cutoff)light(v*size+u,c,a*e*e*e);
    }
  }
}

EXPORT(dot) void dot(double x,double y,double r,unsigned colour,double a,int bright){
  const int x0=start(x-r-.5),x1=end(x+r+.5),y1=end(y+r+.5);
  const double limit=sq(r+.5);
  const RGB c(colour);
  for(int v=start(y-r-.5);v<=y1;v++){
    const double q=sq(v+.5-y);
    for(int u=x0;u<=x1;u++){
      const double l=sq(u+.5-x)+q;
      if(l>=limit)continue;
      const double alpha=min(min(1.,2*r),r+.5-root(l))*a;
      if(bright)light(v*size+u,c,alpha);
      else cover(v*size+u,c,alpha);
    }
  }
}

EXPORT(pearl) void pearl(double x,double y,double r,unsigned colour,double a){
  const int x0=start(x-r-.5),x1=end(x+r+.5),y1=end(y+r+.5);
  const double limit=sq(r+.5),inv=1/max(.65,r);
  const RGB c(colour);
  for(int v=start(y-r-.5);v<=y1;v++){
    const double dy=v+.5-y;
    for(int u=x0;u<=x1;u++){
      const double dx=u+.5-x,l=dx*dx+dy*dy;
      if(l>=limit)continue;
      const double d=root(l),alpha=min(min(1.,2*r),r+.5-d)*a;
      const double nx=dx*inv,ny=dy*inv;
      const double bead=max(0.,1-3.8*(sq(nx+.27)+sq(ny+.31)));
      const double rim=max(0.,1-absolute(d*inv-.78)*4);
      const double gain=.72-.26*ny-.17*nx+.41*rim,spec=bead*bead*185+rim*42;
      cover(v*size+u,{c.r*gain+spec,c.g*gain+spec,c.b*gain+spec},alpha);
    }
  }
}

EXPORT(leaf) void leaf(double x,double y,double ex,double ey,double w,unsigned colour,unsigned vein){
  const double dx=ex-x,dy=ey-y,length=root(dx*dx+dy*dy);
  if(!length||w<=0)return;
  const double u=dx/length,v=dy/length,reach=w*1.4+.5;
  const RGB c(colour),rib(vein);
  const int x0=start(min(x,ex)-reach),x1=end(max(x,ex)+reach),y1=end(max(y,ey)+reach);
  for(int py=start(min(y,ey)-reach);py<=y1;py++){
    const double oy=py+.5-y;
    for(int px=x0;px<=x1;px++){
      const double ox=px+.5-x,t=(ox*u+oy*v)/length;
      if(t<0||t>1)continue;
      const double arch=4*t*(1-t),k=w*(.19+.81*arch);
      const double across=oy*u-ox*v+w*.34*arch,d=absolute(across);
      if(d>k+.5)continue;
      const double gain=.99-.48*across/k-.29*d/k,line=max(0.,.72-absolute(across+.17*k))*arch;
      cover(py*size+px,{c.r*gain+rib.r*line,c.g*gain+rib.g*line,c.b*gain+rib.b*line},min(1.,k+.5-d));
    }
  }
}

static void filament(double x,double y,double dx,double dy,double w,double r,RGB c,double a){
  const bool steep=absolute(dy)>absolute(dx);
  double along=steep?y:x,other=steep?x:y,length=steep?dy:dx,rise=steep?dx:dy;
  if(length<0){
    along+=length;other+=rise;length=-length;rise=-rise;
    const double t=r;r=w;w=t;
  }
  const double last=along+length,slope=rise/length,gain=2*a*root(1+slope*slope);
  const int step=steep?1:size;
  for(int i=start(along);i<=end(last);i++){
    const double f=i+.5-along,offset=other+slope*f-.5;
    const int base=int(__builtin_floor(offset));
    if(base<0||base>=size-1)continue;
    const double frac=offset-base;
    const int b=steep?i*size+base:base*size+i;
    const double alpha=min(1.,gain*(w+(r-w)*unit(f/length))*min(min(1.,length),min(i+1-along,last-i)));
    light(b,c,alpha*(1-frac));
    light(b+step,c,alpha*frac);
  }
}

EXPORT(stroke) void stroke(double x,double y,double ex,double ey,double w,double r,
                           unsigned colour,double a,double relief,int bright){
  const double dx=ex-x,dy=ey-y,extent=max(w,r)+.5;
  const double f=dx*dx+dy*dy,inv=f>1e-6?1/f:0;
  const RGB c(colour);
  if(bright&&extent<=1.05&&f>.2)return filament(x,y,dx,dy,w,r,c,a);
  const int x0=start(min(x,ex)-extent),x1=end(max(x,ex)+extent),y1=end(max(y,ey)+extent);
  const double slope=absolute(dy)>extent*2?dx/dy:0,reach=extent*(1+absolute(slope));
  for(int v=start(min(y,ey)-extent);v<=y1;v++){
    const double py=v+.5-y,cx=x+py*slope;
    const int first=slope?max(x0,start(cx-reach)):x0,last=slope?min(x1,end(cx+reach)):x1;
    for(int u=first;u<=last;u++){
      const double px=u+.5-x,t=unit((px*dx+py*dy)*inv),rad=w+t*(r-w);
      const double d2=sq(px-t*dx)+sq(py-t*dy);
      if(d2>=sq(rad+.5))continue;
      const double d=root(d2),alpha=min(min(1.,2*rad),rad+.5-d)*a;
      const int i=v*size+u;
      if(bright)light(i,c,alpha);
      else if(relief){
        const double ir=1/max(.75,rad),lit=(.53*(px-t*dx)+.79*(py-t*dy))*ir;
        const double gain=1-relief*(.5*lit+.34*d*ir);
        const double gloss=relief*max(0.,1-absolute(lit+.28)*2.8)*68;
        cover(i,{c.r*gain+gloss,c.g*gain+gloss,c.b*gain+gloss},alpha);
      }else cover(i,c,alpha);
    }
  }
}

EXPORT(cord) void cord(double x,double y,double ex,double ey,double w,
                       unsigned outer,unsigned inner,double glow,double power){
  const double dx=ex-x,dy=ey-y,inv=1/max(1e-6,dx*dx+dy*dy);
  const double edge=w+.5,core=.32*w+.5;
  const int x0=max(0,int(__builtin_ceil(min(x,ex)-edge-.5))),x1=end(max(x,ex)+edge-.5);
  const int y0=max(0,int(__builtin_ceil(min(y,ey)-edge-.5))),y1=end(max(y,ey)+edge-.5);
  const RGB b(outer),f(inner);
  for(int v=y0;v<=y1;v++){
    const double py=v+.5-y;
    for(int u=x0;u<=x1;u++){
      const double px=u+.5-x,t=unit((px*dx+py*dy)*inv);
      const double d2=sq(px-t*dx)+sq(py-t*dy);
      if(d2>=edge*edge)continue;
      const double d=root(d2),a=min(1.,edge-d)*glow;
      const double c=max(0.,min(min(1.,.64*w),core-d))*power;
      if(!c)light(v*size+u,b,a);
      else{
        const double alpha=a+c-a*c,k=1/alpha,q=a*c/255;
        light(v*size+u,{(b.r*a+f.r*c-b.r*f.r*q)*k,(b.g*a+f.g*c-b.g*f.g*q)*k,
                        (b.b*a+f.b*c-b.b*f.b*q)*k},alpha);
      }
    }
  }
}

// A dome is shaded as one primitive, so no individual pixel crosses the
// JS boundary. The separate live arm chains and canals use the same pen.
EXPORT(dome) void dome(double x,double y,double w,double h,double c,double s,double depth,
                       double roll,double strength,double charge,unsigned main,unsigned accent){
  const double reach=max(h,w)+2;
  const int left=start(x-reach),right=end(x+reach),bottom=end(y+reach);
  const RGB m(main),a(accent);
  for(int py=start(y-reach);py<=bottom;py++){
    const double dy=py+.5-y;
    for(int px=left;px<=right;px++){
      const double dx=px+.5-x,u=(dx*c+dy*s)/w,v=dy*c-dx*s,z=v/(v>0?depth:h);
      const double d2=u*u+z*z;
      if(d2>1.35)continue;
      const double d=root(d2),coverage=unit(.5+(1-d)*(v>0?depth:w));
      if(coverage<.01)continue;
      const double edge=max(0.,1-absolute(d-.946)*17),soft=max(0.,1-absolute(d-.81)*7.4);
      const double rim=max(0.,1-absolute(v+root(max(0.,1-u*u))*depth)*.65);
      const double glint=max(0.,1-absolute((u+.4+roll)*.8)*1.86)*
                         max(0.,1-absolute(z+.73-sq(u+.42)*.77)*8);
      const double warm=unit(.51+.4*u+.17*z+.31*rim);
      const double k=unit((.19+.25*d2+.18*soft+.29*rim+.69*edge+.19*charge)*strength);
      const double white=191*edge+86*rim+211*glint+31*soft;
      light(py*size+px,{m.r+(a.r-m.r)*warm+white,m.g+(a.g-m.g)*warm+white,
                        m.b+(a.b-m.b)*warm+white},coverage*k);
    }
  }
}

#include "Lens.h"

#include "School.h"
