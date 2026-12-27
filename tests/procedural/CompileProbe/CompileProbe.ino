#include "IrisRaster.h"
#include "MaterialTake.h"
#include "MaterialTouchSession.h"

static const uint8_t recording[] = {
  87,79,79,75, 9,12,0,0,4,10,100,0, 2,0,0,0,
  0,0,0,0, 0,0,0,0, 1,0,0,0,
  1,0,0,0, 7,0,0,0,
  16,2,125,0, 17,255,157,50, 17,39,206,233, 18,0,128,0, 1,120,120,128, 4,2,0,0, 1,108,121,135,
  0,100,100,0,100,100
};

static bool readRecording(const void* source, uint32_t offset, uint8_t* out, size_t size) {
  memcpy(out, static_cast<const uint8_t*>(source) + offset, size);
  return true;
}

static wook::MaterialTake take({recording, sizeof(recording), readRecording});
static wook::Rgba scan[wook::displaySide], pigment[wook::displaySide];
static wook::MaterialTouchSession touch;
static wook::MaterialResponseMap response;

void setup() {
  Serial.begin(115200);
  wook::MixFrame blend{};
  if (take.open() != wook::MaterialReplay::Result::Ok || !take.frame(0, blend)) return;
  static wook::MaterialDisplay optics(take.outgoing());
  optics.materialRow(127,pigment);
  const auto read = [](int x,int y) { return y==127?pigment[x]:wook::Rgba{}; };
  optics.profile(read);
  optics.projectedRow(127,scan,read);
  touch.follow(wook::TouchView::recorded(take.outgoing().mode(),take.outgoing().grid(),
                                        take.outgoing().folds(),optics.projectionPhase()),0);
  touch.start({109,127},0);
  optics.responseRow(127,pigment);
  const auto coverage=[](int x,int y){return y==127?pigment[x]:wook::Rgba{};};
  optics.responseProfile(coverage);
  response.record([&](int x,int y){return optics.responseAt(x,y,coverage);});
  wook::TouchResponse profile;
  profile.map=&response;
  touch.advance(400,16,profile);
  const auto frame = [](int x,int y) { return y==127?scan[x]:wook::Rgba{0,0,0,255}; };
  static wook::IrisClip iris;
  iris.prepare(wook::EyeGeometry(take.outgoing().eye(),take.outgoing().artTime(),5));
  const auto pupilEdge=iris.at(127);
  Serial.println(touch.sample(frame,109,127).r + pupilEdge.coverage(103));
}

void loop() {}
