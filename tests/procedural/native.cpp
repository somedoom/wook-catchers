#include "../../firmware/procedural/MirrorTiles.h"
#include "../../firmware/procedural/MaterialTake.h"
#include "../../firmware/procedural/LiveFadeRaster.h"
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

static void paintSoap(const wook::MaterialReplay& player, wook::Rgba* pixels) {
  wook::MaterialDisplay optics(player);
  std::vector<wook::Rgba> scratch(wook::displaySide*wook::displaySide);
  wook::drawRaster(optics,pixels,scratch.data());
}

static int material(wook::Source source, const char* command, bool display = false) {
  wook::MaterialParticles::Workspace work;
  wook::MaterialReplay player(source,work);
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
  if (std::strcmp(command, "material-state") == 0) {
    wook::Tick tick{};
    while (player.next(tick)) {
      const auto& dish = player.soap();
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
      const auto& particles=player.particles();
      for (size_t i=0; i<particles.size(); ++i) {
        const auto& b=particles.bodies()[i];
        if (b.material==6)
          printf("l %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.lava.warmth,b.lava.travelX,b.lava.travelY);
        else
          printf("g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",
                 b.x,b.y,b.r,b.vx,b.vy,b.foil.age,b.foil.angle,b.foil.spin);
      }
    }
    return 0;
  }
  const unsigned at = std::strtoul(command, nullptr, 10);
  wook::Tick tick{};
  std::unique_ptr<wook::LiveFadeRaster> fade;
  std::vector<wook::Rgba> buffer,scratch;
  if (display && player.settings().version>=14) {
    fade.reset(new wook::LiveFadeRaster);
    buffer.resize(wook::displaySide*wook::displaySide);
    scratch.resize(buffer.size());
  }
  while (player.next(tick,[&](const wook::MaterialReplay& scene) {
    if (fade) fade->remember(&scene,buffer.data(),scratch.data());
  })) {
    if (tick.index != at) continue;
    if (display) {
      std::vector<wook::Rgba> pixels(wook::displaySide * wook::displaySide);
      paintSoap(player, pixels.data());
      if (fade) fade->blend(player.displayFade(),pixels.data());
      return fwrite(pixels.data(), sizeof(wook::Rgba), pixels.size(), stdout) == pixels.size() ? 0 : 2;
    }
    const wook::MaterialDisplay flat(player);
    wook::Rgba row[wook::displaySide];
    for (int y = 0; y < wook::displaySide; ++y) {
      flat.materialFilmRow(y,row);
      if (fwrite(row, sizeof(wook::Rgba), wook::displaySide, stdout) != wook::displaySide) return 2;
    }
    return 0;
  }
  return 2;
}


static int materialProfile(wook::Source source,unsigned at) {
  constexpr int side=wook::displaySide;
  wook::MaterialParticles::Workspace work;
  wook::MaterialReplay player(source,work);
  const auto result=player.open();
  if (result!=wook::MaterialReplay::Result::Ok) return 10+static_cast<int>(result);
  wook::Tick tick{};
  while (player.next(tick)) {
    if (tick.index!=at) continue;
    wook::MaterialDisplay screen(player);
    std::vector<wook::Rgba> scratch(side*side);
    if (screen.usesProjection()) {
      for (int y=0; y<side; ++y) screen.materialRow(y,scratch.data()+y*side);
      screen.profile([&](int x,int y){return wook::throughCanvas(scratch[y*side+x]);});
    }
    wook::MaterialResponseMap map;
    wook::rasterResponse(screen,scratch.data(),map);
    const auto& bytes=map.bytes();
    return fwrite(bytes.data(),1,bytes.size(),stdout)==bytes.size()?0:2;
  }
  return 2;
}

static int materialMix(wook::Source source, int argc, char** argv) {
  wook::MaterialTake take(source);
  const auto result = take.open();
  if (result != wook::MaterialReplay::Result::Ok) return 10 + static_cast<int>(result);
  constexpr size_t pixels = wook::displaySide * wook::displaySide;
  std::vector<wook::Rgba> a(pixels), b(pixels), staging(pixels), scratch(pixels);
  std::vector<wook::LiveFadeRaster> fades(2);
  for (int arg = 2; arg < argc; ++arg) {
    const unsigned at = std::strtoul(argv[arg], nullptr, 10);
    if (at >= take.frames()) return 2;
    wook::MixFrame blend{};
    if (!take.frame(at,blend,[&](size_t cursor,const wook::MaterialReplay* scene) {
      fades[cursor].remember(scene,staging.data(),scratch.data());
    })) return 2;
    paintSoap(take.outgoing(), a.data());
    fades[0].blend(take.outgoing().displayFade(),a.data());
    if (blend.second != wook::MixFrame::noFrame) {
      paintSoap(take.incoming(),b.data());
      fades[1].blend(take.incoming().displayFade(),b.data());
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

int main(int argc, char** argv) {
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
  if (materialOnly && std::strcmp(argv[1], "material-mix") == 0) return materialMix(source, argc, argv);
  if (materialOnly) return (argc == 2 || argc == 3) ?
                      material(source, argc == 3 ? argv[2] : argv[1], std::strcmp(argv[1], "material-screen") == 0) : 2;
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
