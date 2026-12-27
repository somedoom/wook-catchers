#include "../../firmware/procedural/InkOptics.h"
#include "../../firmware/procedural/InkPlume.h"
#include "../../firmware/procedural/MirrorTiles.h"
#include "../../firmware/procedural/MaterialTake.h"
#include "../../firmware/procedural/SceneRaster.h"
#include "../../firmware/procedural/MaterialTouchSession.h"

#include <cassert>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <iterator>
#include <memory>
#include <vector>

static bool fromMemory(const void* buffer, uint32_t offset, uint8_t* out, size_t size) {
  std::memcpy(out, static_cast<const uint8_t*>(buffer) + offset, size);
  return true;
}

static int mirror(int grid) {
  constexpr int side = wook::displaySide;
  std::vector<wook::Rgba> source(side * side);
  if (fread(source.data(), sizeof(wook::Rgba), source.size(), stdin) != source.size()) return 2;
  const wook::MirrorTiles effect(grid);
  const auto pixel = [&](int x, int y) { return source[y * side + x]; };
  for (int y = 0; y < side; ++y) {
    for (int x = 0; x < side; ++x) {
      const auto rgba = effect.sample(pixel, x, y);
      if (fwrite(&rgba, sizeof rgba, 1, stdout) != 1) return 2;
    }
  }
  return 0;
}

class WindingProbe : public wook::PathRaster {
 public:
  int run() {
    if (!prepare()) return 2;
    const Point corners[]={{24,24},{40,24},{40,40},{24,40}};
    Path doubled,cancelled;
    for (const auto p:corners) { doubled.add(p); cancelled.add(p); }
    for (int i=0;i<4;++i) {
      doubled.add(corners[i]);
      cancelled.add(corners[(4-i)%4]);
    }
    const Frame coordinates({0,0},0,1);
    fill(doubled,coordinates,rgba(0xffffff));
    fill(cancelled,Frame({32,0},0,1),rgba(0xffffff));
    Path mask;
    for (const Point p : {Point{10.5,28},{18,28},{18,36},{10.5,36}}) mask.add(p);
    if (!beginClip(mask,coordinates)) return 2;
    paint(10,32,rgba(0xff0000),1);
    paint(10,32,rgba(0x0000ff),1);
    endClip();
    if (!ready()) return 2;
    std::array<wook::Rgba,wook::displaySide> line{};
    row(32,line.data(),nullptr,0);
    const auto edge=line[10];
    // Chrome software Canvas. A translucent reef tip (#ff4762cb) covering
    // 128/255 of an opaque #c19d74 pixel must premultiply before coverage.
    auto swatch=rgba(0xc19d74);
    over(swatch,rgba(0xff4762,0xcb),128./255);
    if (swatch.r!=218 || swatch.g!=122 || swatch.b!=108 || swatch.a!=255) return 4;
    // Two half-covered paints retain the red contribution from the first draw.
    return line[32].a==255 && line[64].a==0 &&
           edge.r==85 && edge.g==0 && edge.b==170 && edge.a==192 ? 0 : 3;
  }
};

class ScreenGradientProbe : public wook::PathRaster {
 public:
  ScreenGradientProbe() : PathRaster(true) {}

  int run() {
    if (!prepare()) return 2;
    Path rect;
    for (const Point p : {Point{0,0},{120,0},{120,8},{0,8}}) rect.add(p);
    fillShade(rect,Frame({0,0},0,1),[](Point p){
      const double t=1-p.x/120,alpha=.4352*t;
      return ScreenGradient{71*t*alpha,177*t*alpha,243*t*alpha,255*alpha};
    });
    if (!ready()) return 2;
    for (int y=0;y<8;++y) {
      std::array<wook::Rgba,wook::displaySide> line{};
      row(y,line.data(),nullptr,18);
      for (const auto pixel : line) {
        const auto opaque=wook::onBlack(pixel);
        if (fwrite(&opaque,sizeof opaque,1,stdout)!=1) return 3;
      }
    }
    return 0;
  }
};

static int irisPigment(int mode,char** settings) {
  constexpr int pixels=wook::displaySide*wook::displaySide;
  std::vector<wook::Rgba> input(pixels),output(pixels);
  if (fread(input.data(),sizeof(wook::Rgba),pixels,stdin)!=pixels) return 2;
  wook::EyeState pose;
  pose.x=std::atof(settings[0]);pose.y=std::atof(settings[1]);
  pose.blink=std::atof(settings[2]);pose.focus=std::atof(settings[3]);
  pose.scatter=std::atof(settings[4]);
  const double time=std::atof(settings[5]);
  auto iris=std::unique_ptr<wook::IrisRaster>(new wook::IrisRaster);
  iris->drawPigment(input.data(),wook::EyeGeometry(pose,time,mode),output.data(),false,std::atoi(settings[6])!=0);
  return fwrite(output.data(),sizeof(wook::Rgba),pixels,stdout)==pixels?0:2;
}

static void paintSoap(const wook::MaterialReplay& player, wook::Rgba* pixels) {
  wook::MaterialDisplay optics(player);
  std::vector<wook::Rgba> scratch(wook::displaySide*wook::displaySide);
  wook::drawRaster(optics,pixels,scratch.data());
}

static int material(wook::Source source, const char* command, bool display = false) {
  wook::MaterialParticles::Workspace work;
  auto bed=std::unique_ptr<wook::IrisBed>(new wook::IrisBed);
  auto bloom=std::unique_ptr<wook::BloomBed>(new wook::BloomBed);
  wook::MaterialReplay player(source,work,bed.get(),bloom.get(),true);
  const auto result = player.open();
  if (result != wook::MaterialReplay::Result::Ok) return 10 + static_cast<int>(result);
  if (std::strcmp(command, "material-tints") == 0) {
    wook::Tick tick{};
    while (player.next(tick)) {
      const auto& dish = player.soap();
      printf("%u",tick.index);
      for (size_t i = 0; i < dish.filmCount(); ++i) printf(" %u",player.tintAt(dish.films()[i].tint));
      printf(" -1");
      for (size_t i = 0; i < dish.burstCount(); ++i) printf(" %u",player.tintAt(dish.bursts()[i].tint));
      puts("");
    }
    return 0;
  }
  const bool visible=std::strcmp(command,"material-visible-state")==0;
  if (visible || std::strcmp(command, "material-state") == 0) {
    wook::Tick tick{};
    while (player.next(tick)) {
      const auto& dish = visible?player.visibleSoap():player.soap();
      printf("%u %u %u %zu %zu\n", tick.index, player.mode(), player.grid(),
             dish.filmCount(), dish.burstCount());
      for (size_t i = 0; i < dish.filmCount(); ++i) {
        const auto& b = dish.films()[i];
        printf("f %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
               b.x,b.y,b.r,b.vx,b.vy,b.age,b.axis,b.squash);
      }
      for (size_t i = 0; i < dish.burstCount(); ++i) {
        const auto& b = dish.bursts()[i];
        printf("b %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
               b.x,b.y,b.r,b.phase,b.age,b.vx,b.vy,b.duration);
      }
      const auto& particles=visible?player.visibleParticles():player.particles();
      for (size_t i=0; i<particles.size(); ++i) {
        const auto& b=particles.bodies()[i];
        if (b.material==6)
          printf("l %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.lava.warmth,b.lava.travelX,b.lava.travelY);
        else if (b.material==13) {
          const auto& p=particles.plasma(b);
          int previous=-1,ordinal=0;
          for (size_t j=0;j<particles.size();++j) {
            const auto& target=particles.bodies()[j];
            if (target.material!=13) continue;
            if (target.plasmaSlot==p.previous) {previous=ordinal;break;}
            ++ordinal;
          }
          printf("p %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %d %d\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.phase,p.age,p.power,p.focusX,p.focusY,p.density,
                 p.hasArc?p.arcX:0,p.hasArc?p.arcY:0,p.hasArc?p.arcDistance:0,int(p.hasArc),
                 previous);
        }
        else if (b.material==10) {
          const auto& moss=particles.moss(b);
          printf("m %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
                 b.x,b.y,b.r,b.vx,b.vy,moss.ax,moss.ay,moss.age,moss.press,moss.squash,moss.rate,moss.charge);
        } else if (b.material==18) {
          const auto& jelly=particles.jelly(b);
          printf("u %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.phase,jelly.age,jelly.size,jelly.angle,jelly.turn,jelly.spin,
                 jelly.swim,jelly.period,jelly.pitch,jelly.hue,player.jellyGlow());
          for (int j=0;j<jelly.count;++j) for (const auto& node : jelly.arms[j].nodes) {
            const auto n=node.get(jelly.stable);
            printf("n %.12g %.12g %.12g %.12g\n",n.x,n.y,n.px,n.py);
          }
        } else if (b.material==20) {
          const auto& polyp=particles.anemone(b);
          printf("a %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %lu %u %u %u\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.phase,polyp.age,polyp.size,polyp.beat,polyp.rotation,polyp.tilt,
                 polyp.recoil,polyp.flash,static_cast<unsigned long>(polyp.seed),
                 unsigned(polyp.form),unsigned(polyp.colourway),unsigned(polyp.count));
          for (int j=0;j<polyp.count;++j) {
            const auto& joint=polyp.joints[j];
            printf("j %.10g %.10g %.10g %.10g %.10g %.10g\n",joint.swing,joint.speed,joint.tip,
                   joint.tipSpeed,joint.drawIn,joint.impact);
          }
        } else if (b.material==19) {
          const auto& fish=particles.koi(b);
          printf("k %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %lu %u %u\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.phase,fish.age,fish.angle,fish.size,fish.beat,fish.speed,fish.turn,
                 fish.schoolX,fish.schoolY,static_cast<unsigned long>(fish.markings),unsigned(fish.coat),
                 unsigned(fish.wrap));
        } else if (b.material==17)
          printf("s %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.foam.age,b.foam.warmth,b.foam.angle,b.foam.aspect);
        else
          printf("g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.foil.age,b.foil.angle,b.foil.spin);
      }
    }
    return 0;
  }
  const bool all=std::strcmp(command,"material-screens")==0;
  const unsigned at = std::strtoul(command, nullptr, 10);
  wook::Tick tick{};
  std::unique_ptr<wook::SceneRaster> surface;
  std::vector<wook::Rgba> buffer,scratch;
  if (display && player.settings().version>=14) {
    surface.reset(new wook::SceneRaster);
    buffer.resize(wook::displaySide*wook::displaySide);
    scratch.resize(buffer.size());
  }
  while (player.next(tick,[&](const wook::MaterialReplay& scene) {
    if (surface) surface->remember(&scene,buffer.data(),scratch.data());
  },[&](const wook::MaterialReplay& scene,wook::Op op,uint32_t a,uint32_t b) {
    if (surface) surface->sample(scene,op,a,b,buffer.data(),scratch.data());
  })) {
    if (!all && tick.index != at) continue;
    if (display) {
      std::vector<wook::Rgba> pixels(wook::displaySide * wook::displaySide);
      if (surface) {
        wook::MaterialDisplay optics(player);
        surface->draw(player,optics,pixels.data(),scratch.data());
      } else paintSoap(player,pixels.data());
      if (fwrite(pixels.data(),sizeof(wook::Rgba),pixels.size(),stdout)!=pixels.size()) return 2;
      if (all) continue;
      return 0;
    }
    const wook::MaterialDisplay flat(player);
    wook::Rgba row[wook::displaySide];
    for (int y = 0; y < wook::displaySide; ++y) {
      flat.materialFilmRow(y,row);
      if (fwrite(row, sizeof(wook::Rgba), wook::displaySide, stdout) != wook::displaySide) return 2;
    }
    return 0;
  }
  return all?0:2;
}


static int materialProfile(wook::Source source,unsigned at) {
  constexpr int side=wook::displaySide;
  wook::MaterialParticles::Workspace work;
  auto bed=std::unique_ptr<wook::IrisBed>(new wook::IrisBed);
  auto bloom=std::unique_ptr<wook::BloomBed>(new wook::BloomBed);
  wook::MaterialReplay player(source,work,bed.get(),bloom.get(),true);
  const auto result=player.open();
  if (result!=wook::MaterialReplay::Result::Ok) return 10+static_cast<int>(result);
  wook::Tick tick{};
  auto surface=std::unique_ptr<wook::SceneRaster>(new wook::SceneRaster);
  std::vector<wook::Rgba> raw(side*side),scratch(side*side);
  while (player.next(tick,[](const wook::MaterialReplay&){},
         [&](const wook::MaterialReplay& scene,wook::Op op,uint32_t a,uint32_t b){
    surface->sample(scene,op,a,b,raw.data(),scratch.data());
  })) {
    if (tick.index!=at) continue;
    wook::MaterialDisplay screen(player);
    if (screen.usesProjection()) {
      for (int y=0; y<side; ++y) screen.materialRow(y,scratch.data()+y*side);
      screen.profile([&](int x,int y){return wook::throughCanvas(scratch[y*side+x]);});
    }
    wook::MaterialResponseMap map;
    surface->response(player,screen,scratch.data(),map);
    const auto& bytes=map.bytes();
    return fwrite(bytes.data(),1,bytes.size(),stdout)==bytes.size()?0:2;
  }
  return 2;
}

static int irisTouchFrame(wook::Source source) {
  auto beds=std::unique_ptr<wook::IrisBed[]>(new wook::IrisBed[2]);
  auto blooms=std::unique_ptr<wook::BloomBed[]>(new wook::BloomBed[2]);
  wook::MaterialTake take(source,&beds[0],&beds[1],&blooms[0],&blooms[1],true);
  wook::MixFrame mix{};
  if (take.open()!=wook::MaterialReplay::Result::Ok || !take.frame(0,mix)) return 2;
  const auto& current=take.outgoing();
  const auto& frame=mix.second!=wook::MixFrame::noFrame&&mix.mix>.5?take.incoming():current;
  if (frame.mode()!=5) return 2;
  wook::IrisFrame iris;
  iris.capture(frame);
  printf("%.17g %.17g %.17g\n",iris.x,iris.y,iris.radius);
  for (size_t i=0;i<iris.count;++i) {
    const auto& s=iris.shapes[i];
    printf("%.9g %.9g %.9g %.9g %u\n",s.x,s.y,s.rx,s.ry,s.material);
  }
  puts("end");
  auto surface=std::unique_ptr<wook::SceneRaster>(new wook::SceneRaster);
  std::vector<wook::Rgba> scratch(wook::displaySide*wook::displaySide);
  wook::MaterialResponseMap profile;
  wook::MaterialDisplay optics(frame);
  surface->response(frame,optics,scratch.data(),profile);
  const auto& bytes=profile.bytes();
  return fwrite(bytes.data(),1,bytes.size(),stdout)==bytes.size()?0:2;
}

static int bloomTouchFrame(wook::Source source) {
  auto beds=std::unique_ptr<wook::IrisBed[]>(new wook::IrisBed[2]);
  auto blooms=std::unique_ptr<wook::BloomBed[]>(new wook::BloomBed[2]);
  auto surfaces=std::unique_ptr<wook::SceneRaster[]>(new wook::SceneRaster[2]);
  constexpr size_t pixels=wook::displaySide*wook::displaySide;
  std::vector<wook::Rgba> scratch(pixels),stage(pixels);
  wook::MaterialTake take(source,&beds[0],&beds[1],&blooms[0],&blooms[1],true);
  if (take.open()!=wook::MaterialReplay::Result::Ok) return 2;
  wook::MixFrame mix{};
  if (!take.frame(0,mix,[&](size_t cursor,const wook::MaterialReplay* scene) {
    surfaces[cursor].remember(scene,stage.data(),scratch.data());
  },[&](size_t cursor,const wook::MaterialReplay& scene,wook::Op op,uint32_t a,uint32_t b) {
    surfaces[cursor].sample(scene,op,a,b,stage.data(),scratch.data());
  })) return 2;
  const size_t cursor=mix.second!=wook::MixFrame::noFrame&&mix.mix>.5?1:0;
  const auto& frame=cursor?take.incoming():take.outgoing();
  if (frame.mode()!=4 || !surfaces[cursor].ready()) return 2;
  const auto pose=frame.bloom()->pose();
  for (size_t i=0;i<pose.count;++i) {
    const auto& ring=pose.rings[i];
    printf("%.17g %.17g %.17g\n",ring.inner,ring.outer,ring.phase);
  }
  puts("end");
  wook::MaterialResponseMap profile;
  wook::MaterialDisplay optics(frame);
  surfaces[cursor].response(frame,optics,scratch.data(),profile);
  const auto& bytes=profile.bytes();
  return fwrite(bytes.data(),1,bytes.size(),stdout)==bytes.size()?0:2;
}

static int materialSeams(wook::Source source) {
  auto beds=std::unique_ptr<wook::IrisBed[]>(new wook::IrisBed[2]);
  auto blooms=std::unique_ptr<wook::BloomBed[]>(new wook::BloomBed[2]);
  wook::MaterialTake take(source,&beds[0],&beds[1],&blooms[0],&blooms[1],true);
  if (take.open()!=wook::MaterialReplay::Result::Ok) return 2;
  for (uint16_t i=0;i<take.frames();++i) {
    wook::MixFrame frame{};
    if (!take.frame(i,frame)) return 2;
    printf("%u %u %.14g\n",frame.first,frame.second,frame.mix);
  }
  return 0;
}

static int materialMix(wook::Source source, int argc, char** argv) {
  auto beds=std::unique_ptr<wook::IrisBed[]>(new wook::IrisBed[2]);
  auto blooms=std::unique_ptr<wook::BloomBed[]>(new wook::BloomBed[2]);
  wook::MaterialTake take(source,&beds[0],&beds[1],&blooms[0],&blooms[1],true);
  const auto result = take.open();
  if (result != wook::MaterialReplay::Result::Ok) return 10 + static_cast<int>(result);
  constexpr size_t pixels = wook::displaySide * wook::displaySide;
  std::vector<wook::Rgba> a(pixels), b(pixels), staging(pixels), scratch(pixels);
  std::vector<wook::SceneRaster> surfaces(2);
  for (int arg = 2; arg < argc; ++arg) {
    const unsigned at = std::strtoul(argv[arg], nullptr, 10);
    if (at >= take.frames()) return 2;
    wook::MixFrame blend{};
    if (!take.frame(at,blend,[&](size_t cursor,const wook::MaterialReplay* scene) {
      surfaces[cursor].remember(scene,staging.data(),scratch.data());
    },[&](size_t cursor,const wook::MaterialReplay& scene,wook::Op op,uint32_t a,uint32_t b){
      surfaces[cursor].sample(scene,op,a,b,staging.data(),scratch.data());
    })) return 2;
    wook::MaterialDisplay outgoing(take.outgoing());
    surfaces[0].draw(take.outgoing(),outgoing,a.data(),scratch.data());
    if (blend.second != wook::MixFrame::noFrame) {
      wook::MaterialDisplay incoming(take.incoming());
      surfaces[1].draw(take.incoming(),incoming,b.data(),scratch.data());
    }
    const auto first = [&](int x,int y) { return a[y*wook::displaySide+x]; };
    const auto second = [&](int x,int y) { return b[y*wook::displaySide+x]; };
    const auto& settings = take.outgoing().settings();
    const wook::ColourGrade finish(settings.finishGrade);
    for (int y = 0; y < wook::displaySide; ++y) {
      for (int x = 0; x < wook::displaySide; ++x) {
        const auto rgba = finish.apply(wook::mixPixel(settings.blend, blend.mix, x, y, first, second));
        if (fwrite(&rgba,sizeof rgba,1,stdout) != 1) return 2;
      }
    }
  }
  return 0;
}

static int kaleidoscope(int folds, double artTime) {
  constexpr size_t pixels = wook::displaySide*wook::displaySide;
  std::vector<wook::Rgba> source(pixels);
  if (fread(source.data(),sizeof(wook::Rgba),pixels,stdin) != pixels) return 2;
  const auto read = [&](int x,int y) { return source[y*wook::displaySide+x]; };
  wook::Kaleidoscope effect(folds, artTime);
  effect.profile(read);
  for (int y = 0; y < wook::displaySide; ++y)
    for (int x = 0; x < wook::displaySide; ++x) {
      const auto pixel = effect.sample(read,x,y);
      if (fwrite(&pixel,sizeof pixel,1,stdout) != 1) return 2;
    }
  return 0;
}

static int mixer(const char* kind, int style, double amount) {
  constexpr size_t pixels = wook::displaySide * wook::displaySide;
  if (std::strcmp(kind, "timeline") == 0) {
    wook::LoopTimeline timeline;
    int count = 0;
    if (!(std::cin >> count) || count <= 0 || count > wook::Loop::maxTicks) return 2;
    for (int i = 0; i < count; ++i) {
      unsigned length = 0;
      if (!(std::cin >> length) || length > wook::Loop::maxTicks || !timeline.append(length)) return 2;
    }
    std::vector<double> phases((std::istream_iterator<double>(std::cin)), {});
    timeline.build([&](uint16_t index, double& phase) {
      if (index >= phases.size() || phases[index] < 0) return false;
      phase = phases[index];
      return true;
    });
    for (uint16_t i = 0; i < timeline.frames(); ++i) {
      wook::MixFrame frame{};
      if (!timeline.get(i, frame)) return 2;
      printf("%u %u %.14g\n", frame.first, frame.second, frame.mix);
    }
    return 0;
  }
  std::vector<wook::Rgba> a(pixels), b(pixels);
  if (fread(a.data(), sizeof(wook::Rgba), pixels, stdin) != pixels ||
      fread(b.data(), sizeof(wook::Rgba), pixels, stdin) != pixels) return 2;
  const auto first = [&](int x,int y) { return a[y*wook::displaySide+x]; };
  const auto second = [&](int x,int y) { return b[y*wook::displaySide+x]; };
  for (int y = 0; y < wook::displaySide; ++y) {
    for (int x = 0; x < wook::displaySide; ++x) {
      const auto rgba = wook::mixPixel(style, amount, x, y, first, second);
      if (fwrite(&rgba,sizeof rgba,1,stdout) != 1) return 2;
    }
  }
  return 0;
}

static int touch(int mode,int grid,bool mixed,double phase=0) {
  constexpr int side = wook::displaySide;
  std::vector<wook::Rgba> source(2*side*side);
  if (fread(source.data(),sizeof(wook::Rgba),source.size(),stdin) != source.size()) return 2;
  wook::MaterialResponseMap map;
  wook::TouchResponse profile;
  if (mixed) {
    auto& bytes=map.bytes();
    if (fread(bytes.data(),1,bytes.size(),stdin)!=bytes.size()) return 2;
    profile.map=&map;
  }
  int frame=0;
  const auto pixel = [&](int x,int y) { return source[frame*side*side+y*side+x]; };
  wook::MaterialTouchSession response;
  const auto view = [phase](int mode, int value) -> wook::TouchView {
    if (mode==2) return {wook::MaterialTouch::Mode::Kaleidoscope,1,static_cast<uint8_t>(value)};
    if (mode==1) return {wook::MaterialTouch::Mode::Mirror,static_cast<uint8_t>(value),10};
    return wook::TouchView::recorded(mode==0?20:mode,1,static_cast<uint8_t>(value),phase);
  };
  response.follow(view(mode,grid),0);
  char command;
  double now;
  while (std::cin >> command >> now) {
    if (command == 's' || command == 'm') {
      wook::TouchPoint point{};
      if (!(std::cin >> point.x >> point.y)) return 2;
      if (command == 's') response.start(point,now);
      else response.move(point,now);
    } else if (command == 'i') {
      if (now != 0 && now != 1) return 2;
      frame=int(now);
    } else if (command == 'v') {
      int mode, value;
      if (!(std::cin >> mode >> value)) return 2;
      response.follow(view(mode,value),now);
    } else if (command == 'e' || command == 'c') {
      response.end(now,command == 'c');
    } else if (command == 'f' || command == 'p') {
      double dt;
      if (!(std::cin >> dt)) return 2;
      response.advance(now,dt,profile,profile);
      if (command == 'f') continue;
      for (int y = 0; y < side; ++y)
        for (int x = 0; x < side; ++x) {
          const auto sample = response.sample(pixel,x,y);
          if (fwrite(&sample,sizeof sample,1,stdout) != 1) return 2;
        }
    } else return 2;
  }
  return 0;
}

static int inkFields() {
  auto ink=std::unique_ptr<wook::InkPlume>(new wook::InkPlume);
  constexpr int side=wook::displaySide, count=side*side;
  std::vector<float> height(count);
  std::vector<uint8_t> ids(count);
  std::vector<uint32_t> tints(count);
  std::vector<wook::Rgba> pixels(count);
  struct Tracer { double x=111,y=115,r=3.25,vx=11,vy=-7; } tracer;
  const auto flow=[](double x,double y) { return wook::InkPlume::Point{(120-y)*.45,(x-120)*.45}; };
  const auto current=[](double x,double y) { return wook::InkPlume::Point{(y-120)*.19,(120-x)*.27}; };
  double elapsed=0;
  const auto colour=[&](wook::PaintTint tint) {
    if (!tint.track) return tint.solid;
    const int at=int(std::floor((tint.offset+elapsed)*256+.5));
    const int phase=(at%512+512)%512;
    return phase<256?0x1ca41fbU:0x155f2a1U;
  };
  char action;
  while (std::cin>>action) {
    if (action=='e') {
      wook::Deposit deposit{};
      unsigned track;
      uint32_t solid;
      double offset;
      if (!(std::cin>>deposit.x>>deposit.y>>deposit.pressure>>deposit.scale>>deposit.seed>>track>>solid>>offset)) return 2;
      wook::PaintTint tint(solid);
      tint.track=track;
      tint.offset=offset;
      ink->emit(deposit,tint,track?2:0);
    } else if (action=='s') {
      double x,y,dx,dy,size;
      if (!(std::cin>>x>>y>>dx>>dy>>size)) return 2;
      ink->stir(x,y,dx,dy,size);
    } else if (action=='t') {
      unsigned mode;
      bool mixed;
      if (!(std::cin>>mode>>mixed)) return 2;
      elapsed+=.02;
      ink->advance(wook::materialStep,mode,mode!=20,mixed,flow,current);
      if (mixed) ink->couple(tracer,4);
    } else if (action=='r') {
      ink->clear();
      tracer={};
      elapsed=0;
    } else if (action=='p') {
      std::fill(height.begin(),height.end(),0);
      std::fill(ids.begin(),ids.end(),0);
      std::fill(tints.begin(),tints.end(),0);
      ink->paint(height.data(),ids.data(),tints.data(),colour);
      for (int i=0;i<count;++i) {
        const int x=i%side,y=i/side;
        const wook::Rgba base{uint8_t(x),uint8_t(y),uint8_t((x+y)%256),255};
        pixels[i]=x&&y&&x<side-1&&y<side-1?wook::shadeInk(height[i],tints[i],base):wook::Rgba{};
      }
      const double velocities[]={tracer.vx,tracer.vy};
      if (fwrite(height.data(),sizeof(float),count,stdout)!=count ||
          fwrite(ids.data(),1,count,stdout)!=count ||
          fwrite(tints.data(),sizeof(uint32_t),count,stdout)!=count ||
          fwrite(pixels.data(),sizeof(wook::Rgba),count,stdout)!=count ||
          fwrite(velocities,sizeof(double),2,stdout)!=2) return 2;
    } else return 2;
  }
  return 0;
}

static int meltPigment(int argc, char** argv) {
  constexpr int side=wook::displaySide, pixels=side*side;
  std::vector<wook::Rgba> source(pixels),output(pixels);
  if (fread(source.data(),sizeof(wook::Rgba),pixels,stdin)!=pixels) return 2;
  for (auto& pixel : source) pixel=wook::throughCanvas(pixel);
  auto raster=std::unique_ptr<wook::PixelMeltRaster>(new wook::PixelMeltRaster);
  raster->sample(source.data(),60u<<18|60u<<12,0);
  for (int i=2;i<argc;++i) {
    raster->draw(output.data(),std::strtoul(argv[i],nullptr,10),true);
    if (fwrite(output.data(),sizeof(wook::Rgba),pixels,stdout)!=pixels) return 2;
  }
  return 0;
}

static int displayFade(int argc,char** argv) {
  constexpr int pixels=wook::displaySide*wook::displaySide;
  std::vector<wook::Rgba> frozen(pixels),base(pixels),output(pixels);
  if (fread(frozen.data(),sizeof(wook::Rgba),pixels,stdin)!=pixels ||
      fread(base.data(),sizeof(wook::Rgba),pixels,stdin)!=pixels) return 2;
  auto fade=std::unique_ptr<wook::LiveFadeRaster>(new wook::LiveFadeRaster);
  fade->remember({},frozen.data());
  for (const bool expand : {false,true}) {
    for (int i=2;i<argc;++i) {
      wook::DisplayFade display;
      display.expand=expand;
      display.progress=std::strtoul(argv[i],nullptr,10)/65535.0;
      output=base;
      fade->blend(display,output.data());
      if (fwrite(output.data(),sizeof(wook::Rgba),pixels,stdout)!=pixels) return 2;
    }
  }
  return 0;
}

int main(int argc, char** argv) {
  if (argc>=3 && std::strcmp(argv[1],"display-fade")==0) return displayFade(argc,argv);
  if (argc>=3 && std::strcmp(argv[1],"melt-pigment")==0) return meltPigment(argc,argv);
  if (argc==2 && std::strcmp(argv[1],"path-winding")==0) return WindingProbe().run();
  if (argc==2 && std::strcmp(argv[1],"screen-gradient")==0) return ScreenGradientProbe().run();
  if (argc==10 && std::strcmp(argv[1],"iris-pigment")==0) return irisPigment(std::atoi(argv[2]),argv+3);
  if (argc==2 && std::strcmp(argv[1],"ink-fields")==0) return inkFields();
  if (argc == 4 && std::strcmp(argv[1], "touch") == 0) return touch(std::atoi(argv[2]),std::atoi(argv[3]),false);
  if ((argc == 4 || argc == 5) && std::strcmp(argv[1], "touch-mixed") == 0)
    return touch(std::atoi(argv[2]),std::atoi(argv[3]),true,argc==5?std::atof(argv[4]):0);
  if (argc == 4 && std::strcmp(argv[1], "kaleidoscope") == 0) return kaleidoscope(std::atoi(argv[2]), std::atof(argv[3]));
  if (argc == 2 && std::strcmp(argv[1], "palette") == 0) {
    unsigned first, second; double amount;
    while (std::cin >> first >> second >> amount) printf("%u\n", wook::palette::mix(first, second, amount) & 0xffffff);
    return 0;
  }
  if (argc == 2 && std::strcmp(argv[1], "timeline") == 0) return mixer(argv[1], 0, 0);
  if (argc == 4 && std::strcmp(argv[1], "mix") == 0) return mixer(argv[1], std::atoi(argv[2]), std::atof(argv[3]));
  const bool materialOnly = (argc >= 2 && std::strncmp(argv[1], "material-", 9) == 0);
  const bool brushOnly = argc == 2 && std::strcmp(argv[1], "brush") == 0;
  if (argc == 2 && !brushOnly && !materialOnly) return mirror(std::atoi(argv[1]));
  std::vector<uint8_t> file(std::istreambuf_iterator<char>{std::cin}, {});
  const wook::Source source{file.data(), static_cast<uint32_t>(file.size()), fromMemory};
  if (materialOnly && argc==3 && std::strcmp(argv[1], "material-profile")==0) return materialProfile(source,std::strtoul(argv[2],nullptr,10));
  if (materialOnly && std::strcmp(argv[1], "material-iris-touch-frame") == 0) return irisTouchFrame(source);
  if (materialOnly && std::strcmp(argv[1], "material-bloom-touch-frame") == 0) return bloomTouchFrame(source);
  if (materialOnly && std::strcmp(argv[1], "material-seams") == 0) return materialSeams(source);
  if (materialOnly && std::strcmp(argv[1], "material-mix") == 0) return materialMix(source, argc, argv);
  if (materialOnly) return (argc == 2 || argc == 3) ?
                      material(source, argc == 3 ? argv[2] : argv[1], (std::strcmp(argv[1],"material-screen")==0 || std::strcmp(argv[1],"material-screens")==0)) : 2;
  wook::Loop loop(source);
  const auto error = loop.open();
  if (error != wook::Error::Ok) return static_cast<int>(error);
  const auto& settings = loop.settings();
  if (brushOnly) {
    wook::Brush brush;
    brush.start(settings);
    wook::Tick tick{};
    while (loop.next(tick, [&](wook::Cue cue) {
      brush.apply(cue, [&](wook::Deposit d) {
        printf("%u %u %u %.12g %.12g %.12g %.12g %.12g %.12g %.12g %u\n",
               tick.index, d.seed, d.material, d.x, d.y, d.pressure, d.scale,
               d.dx, d.dy, d.paletteAlongStroke, d.held);
      });
    })) {}
    printf("%.12g\n", brush.phase());
    return 0;
  }
  printf("%u %u %u %u\n", settings.version, settings.mode, settings.material, loop.ticks());
  // A rewind must generate the same ordered native events and clip boundaries.
  for (int pass = 0; pass < 2; ++pass) {
    wook::Tick tick{};
    uint16_t seen = 0;
    while (loop.next(tick, [&](wook::Cue cue) {
      printf("%u %u %u %u %u\n", tick.index, uint8_t(cue.op), cue.a, cue.b, cue.c);
    })) {
      assert(tick.index == seen++);
      if (tick.inClip == 0) printf("clip %u %u %u\n", tick.index, tick.clip, tick.clipLength);
    }
    assert(seen == loop.ticks());
    puts("end");
    loop.rewind();
  }
}
