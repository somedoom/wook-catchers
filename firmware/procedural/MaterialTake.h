#pragma once

#include "MaterialDisplay.h"

namespace wook {

// Keep one simulation cursor on each side of the seam. The next incoming
// clip can already be moving while the outgoing clip finishes. Seeking or
// wrapping resets only the cursor that needs to move backwards.
class MaterialTake {
 public:
  explicit MaterialTake(Source source,IrisBed* first=nullptr,IrisBed* second=nullptr,
                        BloomBed* bloomFirst=nullptr,BloomBed* bloomSecond=nullptr,bool ink=false)
      : first_(source,work_,first,bloomFirst,ink), second_(source,work_,second,bloomSecond,ink) {}
  MaterialTake(const MaterialTake&) = delete;
  MaterialTake& operator=(const MaterialTake&) = delete;

  MaterialReplay::Result open() {
    ready_ = false;
    timeline_.clear();
    const auto result = first_.player.open(&timeline_);
    if (result != MaterialReplay::Result::Ok) return result;
    const auto other = second_.player.open();
    if (other != MaterialReplay::Result::Ok) return other;
    first_.current = second_.current = MixFrame::noFrame;
    timeline_.build([](uint16_t, double&) { return false; });
    ready_ = true;
    return MaterialReplay::Result::Ok;
  }

  bool frame(uint16_t position, MixFrame& mix) {
    return frame(position,mix,[](size_t,const MaterialReplay*){});
  }

  // The caller owns transition surfaces, so the loop reader remains usable
  // on a target which supplies pixels differently from the browser viewer.
  template<class Present>
  bool frame(uint16_t position,MixFrame& mix,const Present& present) {
    return frame(position,mix,present,[](size_t,const MaterialReplay&,Op,uint32_t,uint32_t){});
  }

  template<class Present,class Sample>
  bool frame(uint16_t position,MixFrame& mix,const Present& present,const Sample& sample) {
    if (!ready_ || !timeline_.get(position,mix) ||
        !first_.seek(mix.first,[&](const MaterialReplay* scene){present(0,scene);},
                     [&](const MaterialReplay& scene,Op op,uint32_t a,uint32_t b){sample(0,scene,op,a,b);})) return false;
    return mix.second==MixFrame::noFrame ||
           second_.seek(mix.second,[&](const MaterialReplay* scene){present(1,scene);},
                        [&](const MaterialReplay& scene,Op op,uint32_t a,uint32_t b){sample(1,scene,op,a,b);});
  }

  uint16_t frames() const { return ready_ ? timeline_.frames() : 0; }
  const MaterialReplay& outgoing() const { return first_.player; }
  const MaterialReplay& incoming() const { return second_.player; }

 private:
  struct Cursor {
    Cursor(Source source,MaterialParticles::Workspace& work,IrisBed* iris,BloomBed* bloom,bool ink)
        : player(source,work,iris,bloom,ink) {}
    MaterialReplay player;
    uint16_t current = MixFrame::noFrame;

    template<class Present,class Sample>
    bool seek(uint16_t target,const Present& present,const Sample& sample) {
      if (current != MixFrame::noFrame && target < current) {
        player.rewind();
        current = MixFrame::noFrame;
        present(nullptr);
      }
      Tick tick{};
      while (current != target) {
        if (!player.next(tick,[&](const MaterialReplay& scene){present(&scene);},sample)) return false;
        current = tick.index;
      }
      return true;
    }
  };
  LoopTimeline timeline_;
  MaterialParticles::Workspace work_;
  Cursor first_, second_;
  bool ready_ = false;
};

}  // namespace wook
