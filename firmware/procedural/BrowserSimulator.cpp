#include "SceneRaster.h"
#include "MaterialTake.h"
#include "MaterialTouchSession.h"

#include <array>
#include <new>

namespace {

using namespace wook;
constexpr int side=displaySide;
using Raster=std::array<Rgba,side*side>;
static_assert(sizeof(Rgba)==4,"Canvas requires packed RGBA");

std::array<uint8_t,Loop::maxBytes> input;
Raster first,second,scratch,combined,output;
std::array<SceneRaster,2> surfaces;
std::array<IrisBed,2> beds;
using BloomBeds=std::array<BloomBed,2>;
alignas(BloomBeds) uint8_t bloomStorage[sizeof(BloomBeds)];
BloomBeds* blooms=nullptr;
MaterialResponseMap profile,previousProfile;
TouchResponse response,previousResponse;
IrisFrame irisFrame;
using IrisTouches=std::array<IrisTouch,2>;
alignas(IrisTouches) uint8_t irisTouchStorage[sizeof(IrisTouches)];
IrisTouches* irisTouches=nullptr;
IrisTouch::Workspace irisTouchScratch;
MaterialTouchSession gesture;
TouchView view{MaterialTouch::Mode::Free,1,10};
alignas(MaterialTake) uint8_t takeStorage[sizeof(MaterialTake)];
MaterialTake* take=nullptr;
uint16_t current=MixFrame::noFrame;
double gestureUntil=-1,tiltUntil=-1;
TouchPoint gravity{};
bool blended=false,heldMirror=false;

bool readInput(const void*,uint32_t offset,uint8_t* bytes,size_t count) {
  if (offset>input.size() || count>input.size()-offset) return false;
  std::memcpy(bytes,input.data()+offset,count);
  return true;
}

void selectTouchView(const MaterialReplay& scene,MaterialDisplay& optics,size_t cursor) {
  const auto next=TouchView::recorded(scene.mode(),scene.grid(),scene.folds(),optics.projectionPhase());
  if (current!=MixFrame::noFrame && next.mode!=view.mode) {
    previousResponse=response;
    if (response.map) {
      previousProfile=*response.map;
      previousResponse.map=&previousProfile;
    }
  }
  response=surfaces[cursor].response(scene,optics,scratch.data(),profile,true);
  view=next;
  view.pupil={scene.eye().x,scene.eye().y};
}

bool renderFrame(uint16_t frame) {
  MixFrame mix{};
  if (!take->frame(frame,mix,[](size_t cursor,const MaterialReplay* scene) {
    surfaces[cursor].remember(scene,combined.data(),scratch.data());
  },[](size_t cursor,const MaterialReplay& scene,Op op,uint32_t a,uint32_t b) {
    surfaces[cursor].sample(scene,op,a,b,combined.data(),scratch.data());
  })) return false;
  if (!surfaces[0].ready()||!surfaces[1].ready()) return false;
  const auto& primary=take->outgoing();
  MaterialDisplay optics(primary);
  if (!optics.ready()) return false;
  surfaces[0].draw(primary,optics,first.data(),scratch.data());
  const auto* viewed=&primary;
  blended=mix.second!=MixFrame::noFrame;
  if (blended) {
    MaterialDisplay incoming(take->incoming());
    if (!incoming.ready()) return false;
    surfaces[1].draw(take->incoming(),incoming,second.data(),scratch.data());
    if (mix.mix>.5) {
      viewed=&take->incoming();
      selectTouchView(*viewed,incoming,1);
    } else selectTouchView(primary,optics,0);
    const auto a=[](int x,int y){return first[y*side+x];};
    const auto b=[](int x,int y){return second[y*side+x];};
    if ((primary.mode()==15||primary.mode()==16) && take->incoming().mode()==primary.mode()) {
      const auto& eye=take->incoming().eye();
      view.pupil.x=primary.eye().x+(eye.x-primary.eye().x)*mix.mix;
      view.pupil.y=primary.eye().y+(eye.y-primary.eye().y)*mix.mix;
    }
    const uint8_t blend=primary.settings().blend;
    for (int y=0; y<side; ++y) for (int x=0; x<side; ++x)
      combined[y*side+x]=mixPixel(blend,mix.mix,x,y,a,b);
  } else selectTouchView(primary,optics,0);
  if (viewed->mode()==4) view.bloom=viewed->bloom()->pose();
  if (viewed->mode()==5) {
    irisFrame.capture(*viewed);
    view.irisFrame=&irisFrame;
  }
  if (!primary.ready() || (blended&&!take->incoming().ready())) return false;
  current=frame;
  return true;
}

} // namespace

extern "C" {

uint8_t* wook_input() { return input.data(); }
uint32_t wook_capacity() { return input.size(); }
const Rgba* wook_pixels() { return output.data(); }
const char* wook_source() { return WOOK_SOURCE_DIGEST; }

void wook_reset_touch() {
  if (irisTouches) {
    for (auto& touch : *irisTouches) touch.reset();
    gesture=MaterialTouchSession{&(*irisTouches)[0],&(*irisTouches)[1]};
  } else gesture=MaterialTouchSession{};
  previousResponse={};
  gestureUntil=tiltUntil=-1;heldMirror=false;gravity={};
}

int wook_open(uint32_t size) {
  if (take) take->~MaterialTake();
  take=nullptr;
  current=MixFrame::noFrame;
  if (!irisTouches && size>=5 && size<=input.size() && input[4]>=19)
    irisTouches=new(irisTouchStorage) IrisTouches;
  wook_reset_touch();
  for (auto& surface : surfaces) surface.clear();
  if (!size || size>input.size()) return int(MaterialReplay::Result::InvalidLoop);
  if (!blooms && size>=5 && input[4]>=20) blooms=new(bloomStorage) BloomBeds;
  take=new(takeStorage) MaterialTake({nullptr,size,readInput},&beds[0],&beds[1],
                                    blooms?&(*blooms)[0]:nullptr,blooms?&(*blooms)[1]:nullptr,true);
  return int(take->open());
}

uint32_t wook_frames() { return take?take->frames():0; }

uint32_t wook_mirror() {
  return current!=MixFrame::noFrame && MaterialTouch::flatMirror(view.mode);
}

uint32_t wook_fluid() {
  using Mode=MaterialTouch::Mode;
  return current!=MixFrame::noFrame &&
      (view.mode==Mode::Lava || view.mode==Mode::Free || view.mode==Mode::Vortex);
}

void wook_tilt(double x,double y,double now) {
  if (!std::isfinite(x)||!std::isfinite(y)||!std::isfinite(now)) return;
  if (gravity.x!=x||gravity.y!=y) tiltUntil=now+1900;
  gravity={binding(x,-1,1),binding(y,-1,1)};
}

void wook_touch(uint32_t kind,double x,double y,double now) {
  if (!take || current==MixFrame::noFrame || !std::isfinite(now) || now<0 ||
      !std::isfinite(x) || !std::isfinite(y) || x<0 || y<0 || x>side || y>side) return;
  gesture.follow(view,now);
  switch (kind) {
    case 0: gesture.start({x,y},now); break;
    case 1: gesture.move({x,y},now); break;
    case 2: gesture.end(now); break;
    case 3: gesture.end(now,true); break;
    default: return;
  }
  if (kind==0) heldMirror=wook_mirror();
  if (kind>=2) heldMirror=false;
  gestureUntil=kind<2?HUGE_VAL:now+1900;
}

int wook_render(uint32_t position,double now,double dt) {
  if (position>=wook_frames() || !std::isfinite(now) || !std::isfinite(dt) || now<0 || dt<0)
    return 0;
  // Keep the already mixed exposure, including a seam, until lift.
  if (!heldMirror && position!=current && !renderFrame(position)) return 0;
  const ColourGrade finish(take->outgoing().settings().finishGrade);
  const auto& base=blended?combined:first;
  if (now>gestureUntil&&!(wook_fluid()&&(gravity.x||gravity.y||now<tiltUntil))) {
    // The final grade still applies on a frame with no playback contact.
    for (size_t i=0; i<base.size(); ++i) output[i]=finish.apply(base[i]);
    return 1;
  }
  gesture.follow(view,now);
  gesture.advance(now,std::min(100.0,dt),response,previousResponse,gravity);
  if (gesture.needsIrisRaster()) {
    gesture.draw(base.data(),output.data(),scratch.data(),irisTouchScratch,response,previousResponse);
    for (auto& pixel : output) pixel=finish.apply(pixel);
    return 1;
  }
  const auto read=[&](int x,int y){return base[y*side+x];};
  for (int y=0; y<side; ++y) for (int x=0; x<side; ++x)
    output[y*side+x]=finish.apply(gesture.sample(read,x,y));
  return 1;
}

} // extern "C"
