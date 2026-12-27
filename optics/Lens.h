// Same calibrated eye as iris-optics.js. The JS side provides the live
// pupil, sector colours, lid cut, and fibre profiles. Rasterize only the
// span actually visible in each column of the moving lid.
namespace lens {
constexpr int N=4096, bands=48;
struct Profiles {
  float wave[N],muscle[N],crypt[N],fibre[N],slit[N],edge[size],crease[size],colour[bands*4];
};
static Profiles data;
static double angles[N+1];
static Pixel input[area];
EXPORT(profiles) Profiles* profiles(){return &data;}
EXPORT(source) Pixel* source(){return input;}
EXPORT(azimuth) double* azimuth(){return angles;}

// Slope is in [0,1]. Reflect one octant of the tangent table into a full
// turn. The linear interpolation error is below 0.00001 of a fibre sample.
static inline double angle(double dx,double dy){
  const double u=absolute(dx),v=absolute(dy);
  if(u+v==0)return N*.5;
  const double t=N*min(u,v)/max(u,v);
  const int i=min(N-1,int(t));
  double a=angles[i]+(angles[i+1]-angles[i])*(t-i);
  if(u<v)a=N*.25-a;
  if(dx<0)a=N*.5-a;
  return dy<0?N*.5-a:N*.5+a;
}

static inline int wrap(double v){return int(v)&(N-1);}
static inline double peak(double x,double spread){return max(0.,1-absolute(x)*spread);}
static inline double channel(int k,int next,double weight){
  return data.colour[k]+weight*(data.colour[next]-data.colour[k]);
}
static inline void output(Pixel& p,double r,double g,double b){
  pack(p,wasm_f32x4_make(r,g,b,255),true);
}

EXPORT(lens) void draw(int mode,double x,double y,double r,double hole,double width,double height,
                       double focus,double pressure,double flash,double red,double green,double blue){
  const bool glass=mode==15,cat=mode==16,particles=mode==5;
  const double glint=cat?min(5.,hole*.44):hole*.21;
  const double gx=x-.36*hole+(120-x)*(cat?.028:.081);
  const double gy=y-(cat?25:hole*.46)+(120-y)*.078;
  const double offX=(120-x)*.47/r,offY=(120-y)*.47/r,inner=hole/r;
  const double scatter=particles?.68:glass?.41:.96,base=particles?.17:glass?.28:.48;
  for(int px=0;px<size;px++){
    const double h=height*data.edge[px];
    if(h<.1)continue;
    const int first=max(0,int(__builtin_ceil(119.5-h))),last=min(size,int(__builtin_ceil(119.5+h)));
    const double dx=(px+.5-x)/r,tx=dx-offX,p=(px+.5-120)/width;
    const double shadow=max(.01,.96-.67*p*p),left=px+.5-gx;
    const double crease=data.crease[px];
    for(int py=first;py<last;py++){
      const double v=py+.5-120,dy=(py+.5-y)/r,ty=dy-offY;
      const double q2=dx*dx+dy*dy,top=h+v,bottom=h-v;
      const double lower=unit(bottom*.32),upper=unit(top*.19),depth=upper*lower;
      Pixel& dst=image[py*size+px];
      if(q2>=1){
        const double rim=unit((q2-1)*r*.046),globe=shadow*max(.09,.91-.43*v*v/14400);
        const double dim=(.44+.56*rim)*unit(top*.063)*unit(bottom*.19)*globe;
        const double edge=peak(bottom-3.3,.77)*globe*upper;
        const double line=peak(rim-.36,5.)*globe;
        const double vein=peak(v-h*(.32+crease+absolute(p)*.29),.93)*rim;
        const double lowerVein=peak(v+h*(.29+crease-.49*absolute(p)),.76)*rim;
        output(dst,(red+13*vein+9*lowerVein)*dim+59*edge+9*line,
                   (green-11*vein-7*lowerVein)*dim+67*edge+15*line,
                   blue*dim+80*edge+23*line);
        continue;
      }
      const double az=angle(dx,dy);
      const int a=wrap(az);
      const double pupil=cat?data.slit[a]:inner,q=root(q2);
      if(q<=pupil){
        dst={0,0,0,255};
        const double vertical=py+.5-gy;
        if(absolute(left)>glint*2.7||absolute(vertical)>glint*1.7)continue;
        const double u=(left+.37*vertical)/glint,w=vertical/(glint*.73),d=u*u+w*w;
        const double bead=max(0.,1-5*(sq(u-1.58)+sq(w+.52))),halo=max(0.,1-d*.19);
        const double spot=unit(max(0.,2.31-1.83*d)+.32*halo*halo+bead)*depth;
        output(dst,223*spot,248*spot,255*spot);
        continue;
      }
      const double along=(q-pupil)/(1-pupil);
      const double sourceRadius=glass?along*(1-(.42+focus*.31)*(1-along*along)):along;
      const double stretch=119*sourceRadius/q;
      const Pixel src=input[int(120+dy*stretch)*size+int(120+dx*stretch)];
      const double film=src.a/255.,orient=az*bands/N;
      const int sector=int(orient),k=(sector%bands)*4,next=(k+4)%(bands*4);
      const double frac=orient-sector,arc=data.wave[wrap(7*a+q*2810)];
      const int hair=wrap(a+__builtin_floor(q*(cat?11:17)*data.crypt[a]+4.6*arc+.5));
      const double grain=.66*data.fibre[hair]+.24*data.crypt[a]+.27*data.fibre[wrap(hair+9+along*24)];
      const double fold=along-data.muscle[a],ridge=peak(fold,23),cleft=peak(fold-.061,14);
      const double flare=peak(along-.059-.018*grain,42),ring=peak(q-.879-.024*grain,51);
      const double wave=flash*peak(along-(1-flash),11),edge=unit((1-q)*7.1);
      const double limb=.059+.941*edge*edge*(3-2*edge),cut=.14+.86*min(1.,along*32);
      const double lip=(.24+.76*depth)*(.74+.26*unit(top*.071));
      const double key=limb*cut*lip*(.97+.19*dy+.068*dx)*(1-.5*cleft);
      const double warmth=cat?.24*(1-along)+.12*grain:.16*grain+.062*arc;
      const double fibres=base+scatter*(.58*grain+.18*grain*grain+.81*ridge+.83*flare)+.11*ring;
      const double pigment=max(.044,fibres+.28*wave)*(1-.61*film);
      const double paint=film*((particles?1.06:glass?.92:.85)+grain*(particles?.11:.26));
      const double front=tx*tx+ty*ty,arcLight=peak(front-.847,23),line=peak(front-.924,39);
      const double face=max(0.,1-2.25*(sq(tx+.32)+sq(ty+.46)));
      const double reflection=glass?arcLight*max(0.,-ty-.31*tx)*108+line*max(0.,ty+.19*tx)*78
                                  +face*face*38:face*face*(cat?26:17);
      const double spark=key*(12*ring+18*flare+29*wave+18*ridge*pressure)+reflection*lip;
      output(dst,key*(channel(k,next,frac)*pigment*(1+warmth)+src.r*paint)+.94*spark,
                 key*(channel(k+1,next+1,frac)*pigment+src.g*paint)+spark,
                 key*(channel(k+2,next+2,frac)*pigment*(1-warmth)+src.b*paint)+1.08*spark);
    }
  }
}
}
