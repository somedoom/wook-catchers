#include "SoapTake.h"
#include "SoapTouchSession.h"

static const uint8_t recording[] = {
  87,79,79,75, 9,12,0,0,2,10,100,0, 2,0,0,0,
  0,0,0,0, 0,0,0,0, 1,0,0,0,
  1,0,0,0, 5,0,0,0,
  16,2,125,0, 17,255,157,50, 17,39,206,233, 18,0,128,0, 1,120,120,128,
  0,100,100,0,100,100
};

static bool readRecording(const void* source, uint32_t offset, uint8_t* out, size_t size) {
  memcpy(out, static_cast<const uint8_t*>(source) + offset, size);
  return true;
}

static wook::SoapTake take({recording, sizeof(recording), readRecording});
static wook::Rgba scan[wook::displaySide], pigment[wook::displaySide];
static wook::SoapTouchSession touch;

void setup() {
  Serial.begin(115200);
  wook::MixFrame blend{};
  if (take.open() != wook::SoapReplay::Result::Ok || !take.frame(0, blend)) return;
  static wook::SoapDisplay optics(take.outgoing());
  optics.materialRow(127,pigment);
  const auto read = [](int x,int y) { return y==127?pigment[x]:wook::Rgba{}; };
  optics.profile(read);
  optics.kaleidoscopeRow(127,scan,read);
  touch.follow({wook::SoapTouch::Mode::Kaleidoscope,1,10},0);
  touch.start({109,127},0);
  touch.advance(400,16);
  const auto frame = [](int x,int y) { return y==127?scan[x]:wook::Rgba{0,0,0,255}; };
  Serial.println(touch.sample(frame,109,127).r);
}

void loop() {}
