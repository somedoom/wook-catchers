// SIMD scan conversion for an isolated glowing school viewed against black.
// Each optical primitive uses four horizontal pixels, pre-multiplied and
// accumulated before one conversion to RGBA. All dimensions in display pixels.
namespace school {
// Every vector starts on a multiple of four. It stays inside the current
// row, even when the shape itself extends beyond the edge of the dish.
static_assert(size%4==0,"Round displays need whole SIMD rows");
using V = float __attribute__((vector_size(16)));
using I = unsigned __attribute__((vector_size(16)));
inline V vf(float x){return V{x,x,x,x};}
inline V abs(V a){return V(wasm_f32x4_abs(v128_t(a)));}
inline V sq(V a){return a*a;}
inline V lo(V a,V b){return V(wasm_f32x4_pmin(v128_t(a),v128_t(b)));}
inline V hi(V a,V b){return V(wasm_f32x4_pmax(v128_t(a),v128_t(b)));}
inline V unit(V a){return hi(vf(0),lo(vf(1),a));}
inline V pos(V a){return hi(vf(0),a);}
inline V sqrt(V a){return V(wasm_f32x4_sqrt(v128_t(a)));}
inline V pick(V a,V b,v128_t mask){return V(wasm_v128_bitselect(v128_t(a),v128_t(b),mask));}
inline V load(const float *p){return V(wasm_v128_load(p));}
inline void store(float *p,V a){wasm_v128_store(p,v128_t(a));}
inline I toByte(V a){return I(wasm_u32x4_trunc_sat_f32x4(v128_t(lo(vf(255),a+vf(.5f)))));}

// Four planes let one instruction blend neighbouring pixels. Keep the
// alpha plane through the last glint, even though the output is opaque.
alignas(16) static float red[area],green[area],blue[area],alpha[area];
EXPORT(black) void clear(){
  __builtin_memset(red,0,sizeof red);
  __builtin_memset(green,0,sizeof green);
  __builtin_memset(blue,0,sizeof blue);
  __builtin_memset(alpha,0,sizeof alpha);
}
EXPORT(resolve) void resolve(){
  for(int i=0;i<area;i+=4){
    I p=toByte(load(red+i)) | (toByte(load(green+i))<<8) | (toByte(load(blue+i))<<16);
    wasm_v128_store(image+i,v128_t(p|0xff000000u));
  }
}

struct Hue {
  float r,g,b,a;
  explicit Hue(unsigned c,float k=1.f/255):r((c>>16&255)*k),g((c>>8&255)*k),b((c&255)*k),a(255*k){}
};
// Screen blend with a premultiplied source and destination. Working in
// this form removes the alpha division and rounding after every stroke.
inline void add(float* p,V light){
  const V before=load(p);
  store(p,before+(vf(255)-before)*light);
}
inline void scatter(int i,Hue c,V k){
  add(red+i,c.r*k);add(green+i,c.g*k);add(blue+i,c.b*k);add(alpha+i,c.a*k);
}
inline void pencil(int i,Hue c,float a){
  red[i]+=(255-red[i])*c.r*a;
  green[i]+=(255-green[i])*c.g*a;
  blue[i]+=(255-blue[i])*c.b*a;
  alpha[i]+=(255-alpha[i])*a;
}
inline V xs(float x){return V{.5f,1.5f,2.5f,3.5f}-x;}
inline int begin(float x){return start(x)&~3;}
EXPORT(lumen) void lumen(float x,float y,float r,unsigned colour,float a,float cutoff){
  const int left=begin(x-r),right=end(x+r),bottom=end(y+r);
  const float inv=1/(r*r);
  const Hue c(colour,a/255);
  for(int py=start(y-r);py<=bottom;py++){
    const float dy=py+.5f-y,slice=1-dy*dy*inv;
    if(slice<cutoff)continue;
    const float reach=r*__builtin_sqrtf(slice-cutoff);
    const int l=max(left,begin(x-reach)),z=min(right,end(x+reach));
    V u=xs(x-l);
    for(int px=l;px<=z;px+=4,u+=4.f){
      const V v=vf(slice)-sq(u)*inv;
      scatter(py*size+px,c,pick(sq(v)*v,vf(0),v>=vf(cutoff)));
    }
  }
}
EXPORT(spot) void spot(float x,float y,float r,unsigned colour,float a){
  const float outer=r+.5f,weight=min(1.f,2*r);
  const int l=begin(x-outer),z=end(x+outer),bottom=end(y+outer);
  const Hue c(colour,a/255);
  for(int py=start(y-outer);py<=bottom;py++){
    V u=xs(x-l);
    const float dy=py+.5f-y;
    for(int px=l;px<=z;px+=4,u+=4.f){
      const V coverage=lo(vf(weight),pos(vf(outer)-sqrt(sq(u)+dy*dy)));
      scatter(py*size+px,c,coverage);
    }
  }
}

// The finest lines illuminate only two neighbours at each step. A scalar
// walk along the longer axis preserves the taper at subpixel widths.
static void filament(float x,float y,float dx,float dy,float w,float r,Hue c,float a){
  const bool steep=absolute(dy)>absolute(dx);
  float along=steep?y:x,other=steep?x:y,length=steep?dy:dx,rise=steep?dx:dy;
  if(length<0){
    along+=length;other+=rise;length=-length;rise=-rise;
    const float t=r;r=w;w=t;
  }
  const float stop=along+length,slope=rise/length,gain=2*a*__builtin_sqrtf(1+slope*slope);
  const int step=steep?1:size;
  for(int i=start(along);i<=end(stop);i++){
    const float f=i+.5f-along,offset=other+slope*f-.5f;
    const int base=int(__builtin_floorf(offset));
    if(base<0||base>=size-1)continue;
    const float frac=offset-base;
    const int b=steep?i*size+base:base*size+i;
    const float alpha=min(1.f,gain*(w+(r-w)*float(::unit(f/length)))*min(min(1.f,length),min(i+1-along,stop-i)));
    pencil(b,c,alpha*(1-frac));
    pencil(b+step,c,alpha*frac);
  }
}
EXPORT(thread) void thread(float x,float y,float ex,float ey,float w,float r,unsigned colour,float a){
  const float dx=ex-x,dy=ey-y,ext=max(w,r)+.5f,f=dx*dx+dy*dy,inv=f>1e-6f?1/f:0;
  if(ext<=1.05f&&f>.2f)return filament(x,y,dx,dy,w,r,Hue(colour),a);
  const Hue c(colour,a/255);
  const int l=begin(min(x,ex)-ext),z=end(max(x,ex)+ext),bottom=end(max(y,ey)+ext);
  for(int py=start(min(y,ey)-ext);py<=bottom;py++){
    V u=xs(x-l);
    const float v=py+.5f-y;
    for(int px=l;px<=z;px+=4,u+=4.f){
      const V t=unit((u*dx+v*dy)*inv),rad=w+t*(r-w);
      const V d=sqrt(sq(u-t*dx)+sq(vf(v)-t*dy));
      const V coverage=lo(lo(vf(1),rad*2.f),pos(rad+.5f-d));
      scatter(py*size+px,c,coverage);
    }
  }
}

inline void doubleLight(float *plane,float back,float front,V fringe,V core){
  const V outer=fringe*back;
  add(plane,outer+core*front*(vf(1)-outer));
}
EXPORT(ribbon) void ribbon(float x,float y,float ex,float ey,float w,
                         unsigned outer,unsigned inner,float glow,float power){
  const float dx=ex-x,dy=ey-y,inv=1/max(1e-6f,dx*dx+dy*dy);
  const float edge=w+.5f,core=.32f*w+.5f;
  const int x0=begin(min(x,ex)-w),x1=end(max(x,ex)+w),y1=end(max(y,ey)+w);
  const Hue b(outer,glow/255),f(inner,power/255);
  for(int py=start(min(y,ey)-w);py<=y1;py++){
    const float v=py+.5f-y;
    V u=xs(x-x0);
    for(int px=x0;px<=x1;px+=4,u+=4.f){
      const V t=unit((u*dx+v*dy)*inv);
      const V d=sqrt(sq(u-t*dx)+sq(vf(v)-t*dy));
      const V a=unit(vf(edge)-d);
      const V c=lo(vf(min(1.f,.64f*w)),pos(vf(core)-d));
      const int i=py*size+px;
      doubleLight(red+i,b.r,f.r,a,c);
      doubleLight(green+i,b.g,f.g,a,c);
      doubleLight(blue+i,b.b,f.b,a,c);
      doubleLight(alpha+i,glow,power,a,c);
    }
  }
}

// The specular term on the bell can exceed white. Clip in premultiplied
// space at the combined alpha to retain the translucent silhouette.
inline void glassChannel(float *target,V tint,V mask,V intensity){
  const V old=load(target);
  store(target,lo(mask,old+(vf(255)-old)*tint*intensity));
}
EXPORT(glass) void glass(float x,float y,float w,float h,float c,float s,float depth,
                        float roll,float strength,float charge,unsigned main,unsigned accent){
  const float reach=max(h,w)+2;
  const int left=begin(x-reach),right=end(x+reach),bottom=end(y+reach);
  const Hue m(main),a(accent);
  for(int py=start(y-reach);py<=bottom;py++){
    const float dy=py+.5f-y;
    V dx=xs(x-left);
    for(int px=left;px<=right;px+=4,dx+=4.f){
      const V u=(dx*c+dy*s)*(1/w),v=vf(dy*c)-dx*s;
      const auto lower=v>vf(0);
      const V z=v*pick(vf(1/depth),vf(1/h),lower);
      const V d2=sq(u)+sq(z);
      const v128_t inside=v128_t(d2<=vf(1.35f));
      if(!wasm_v128_any_true(inside))continue;
      const V d=sqrt(d2),edgeAlpha=unit(.5f+(1.f-d)*pick(vf(depth),vf(w),lower));
      const V coverage=pick(edgeAlpha,vf(0),inside&v128_t(edgeAlpha>=vf(.01f)));
      const V edge=pos(1.f-abs(d-.946f)*17.f),soft=pos(1.f-abs(d-.81f)*7.4f);
      const V rim=pos(1.f-abs(v+sqrt(pos(1.f-u*u))*depth)*.65f);
      const V glint=pos(1.f-abs((u+.4f+roll)*.8f)*1.86f)*pos(1.f-abs(z+.73f-sq(u+.42f)*.77f)*8.f);
      const V warm=unit(.51f+.4f*u+.17f*z+.31f*rim);
      const V k=coverage*unit((.19f+.25f*d2+.18f*soft+.29f*rim+.69f*edge+.19f*charge)*strength);
      const V white=(191.f*edge+86.f*rim+211.f*glint+31.f*soft)*(1.f/255);
      const int i=py*size+px;
      add(alpha+i,k);
      const V mask=load(alpha+i);
      glassChannel(red+i,m.r+(a.r-m.r)*warm+white,mask,k);
      glassChannel(green+i,m.g+(a.g-m.g)*warm+white,mask,k);
      glassChannel(blue+i,m.b+(a.b-m.b)*warm+white,mask,k);
    }
  }
}
}
