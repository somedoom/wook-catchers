#include "../../firmware/procedural/MirrorTiles.h"
#include "../../firmware/procedural/SoapTake.h"

#include <cassert>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <iterator>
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

static int soap(wook::Source source, const char* command, bool display = false) {
  wook::SoapReplay player(source);
  const auto result = player.open();
  if (result != wook::SoapReplay::Result::Ok) return 10 + static_cast<int>(result);
  if (std::strcmp(command, "soap-state") == 0) {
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
    }
    return 0;
  }
  const unsigned at = std::strtoul(command, nullptr, 10);
  wook::Tick tick{};
  while (player.next(tick)) {
    if (tick.index != at) continue;
    const wook::SoapOptics film(player.soap());
    const wook::SoapDisplay screen(player);
    wook::Rgba row[wook::displaySide], upper[wook::displaySide], lower[wook::displaySide];
    for (int y = 0; y < wook::displaySide; ++y) {
      if (!display) film.row(y, row, wook::studioSoftbox);
      else if (screen.usesMirror()) screen.mirrorRow(y, row, upper, lower);
      else screen.freeRow(y, row);
      if (fwrite(row, sizeof(wook::Rgba), wook::displaySide, stdout) != wook::displaySide) return 2;
    }
    return 0;
  }
  return 2;
}

static void paintSoap(const wook::SoapReplay& player, wook::Rgba* pixels) {
  const wook::SoapDisplay screen(player);
  wook::Rgba upper[wook::displaySide], lower[wook::displaySide];
  for (int y = 0; y < wook::displaySide; ++y) {
    auto* row = pixels + y * wook::displaySide;
    if (screen.usesMirror()) screen.mirrorRow(y, row, upper, lower);
    else screen.freeRow(y, row);
  }
}

static int soapMix(wook::Source source, int argc, char** argv) {
  wook::SoapTake take(source);
  const auto result = take.open();
  if (result != wook::SoapReplay::Result::Ok) return 10 + static_cast<int>(result);
  constexpr size_t pixels = wook::displaySide * wook::displaySide;
  std::vector<wook::Rgba> a(pixels), b(pixels);
  for (int arg = 2; arg < argc; ++arg) {
    const unsigned at = std::strtoul(argv[arg], nullptr, 10);
    if (at >= take.frames()) return 2;
    wook::MixFrame blend{};
    if (!take.frame(at, blend)) return 2;
    paintSoap(take.outgoing(), a.data());
    if (blend.second != wook::MixFrame::noFrame) paintSoap(take.incoming(), b.data());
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

int main(int argc, char** argv) {
  if (argc == 2 && std::strcmp(argv[1], "timeline") == 0) return mixer(argv[1], 0, 0);
  if (argc == 4 && std::strcmp(argv[1], "mix") == 0) return mixer(argv[1], std::atoi(argv[2]), std::atof(argv[3]));
  const bool soapOnly = (argc >= 2 && std::strncmp(argv[1], "soap", 4) == 0);
  const bool brushOnly = argc == 2 && std::strcmp(argv[1], "brush") == 0;
  if (argc == 2 && !brushOnly && !soapOnly) return mirror(std::atoi(argv[1]));
  std::vector<uint8_t> file(std::istreambuf_iterator<char>{std::cin}, {});
  const wook::Source source{file.data(), static_cast<uint32_t>(file.size()), fromMemory};
  if (soapOnly && std::strcmp(argv[1], "soap-mix") == 0) return soapMix(source, argc, argv);
  if (soapOnly) return (std::strcmp(argv[1], "soap-state") == 0 || argc == 3) ?
                      soap(source, argc == 3 ? argv[2] : argv[1], std::strcmp(argv[1], "soap-screen") == 0) : 2;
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
