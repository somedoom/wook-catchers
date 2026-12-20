#include "SoapTake.h"

static const uint8_t recording[] = {
  87,79,79,75, 9,12,0,7,2,10,100,0, 2,0,0,0,
  0,0,0,0, 0,0,0,0, 1,0,0,0,
  1,0,0,0, 2,0,0,0, 21,3,0,0, 1,120,120,128,
  0,100,100,0,100,100
};

static bool readRecording(const void* source, uint32_t offset, uint8_t* out, size_t size) {
  memcpy(out, static_cast<const uint8_t*>(source) + offset, size);
  return true;
}

static wook::SoapTake take({recording, sizeof(recording), readRecording});
static wook::Rgba scan[wook::displaySide], upper[wook::displaySide], lower[wook::displaySide];

void setup() {
  Serial.begin(115200);
  wook::MixFrame blend{};
  if (take.open() != wook::SoapReplay::Result::Ok || !take.frame(0, blend)) return;
  static const wook::SoapDisplay optics(take.outgoing());
  if (optics.usesMirror()) optics.mirrorRow(127, scan, upper, lower);
  else optics.freeRow(127, scan);
  Serial.println(scan[109].r);
}

void loop() {}
