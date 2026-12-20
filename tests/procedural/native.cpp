#include "../../firmware/procedural/MirrorTiles.h"
#include "../../firmware/procedural/Brush.h"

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

int main(int argc, char** argv) {
  const bool brushOnly = argc == 2 && std::strcmp(argv[1], "brush") == 0;
  if (argc == 2 && !brushOnly) return mirror(std::atoi(argv[1]));
  std::vector<uint8_t> file(std::istreambuf_iterator<char>{std::cin}, {});
  const wook::Source source{file.data(), static_cast<uint32_t>(file.size()), fromMemory};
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
