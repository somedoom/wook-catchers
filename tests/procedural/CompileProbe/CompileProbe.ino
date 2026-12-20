#include "MirrorTiles.h"
#include "Brush.h"

static const uint8_t recording[] = {
  87,79,79,75, 9,12,0,7,4,10,100,0, 2,0,0,0,
  0,0,0,0, 0,0,0,0, 1,0,0,0,
  1,0,0,0, 2,0,0,0, 21,3,0,0, 1,120,120,128,
  0,100,100,0,100,100
};

static bool readRecording(const void* source, uint32_t offset, uint8_t* out, size_t size) {
  memcpy(out, static_cast<const uint8_t*>(source) + offset, size);
  return true;
}

void setup() {
  Serial.begin(115200);
  wook::Loop player({recording, sizeof(recording), readRecording});
  wook::Tick tick{};
  uint8_t grid = 2;
  if (player.open() == wook::Error::Ok) {
    wook::Brush brush;
    brush.start(player.settings());
    player.next(tick, [&](wook::Cue cue) {
      brush.apply(cue, [](wook::Deposit d) { Serial.println(d.seed); });
      if (cue.op == wook::Op::Grid) grid = cue.a;
    });
  }
  wook::MirrorTiles optics(grid);
  const wook::Rgba pixel = optics.sample([](int x, int y) {
    return wook::Rgba{uint8_t(x), uint8_t(y), 37, 255};
  }, 109, 127);
  Serial.println(pixel.r);
}

void loop() {}
