#pragma once

#include "SoapDisplay.h"

namespace wook {

// Keep one simulation cursor on each side of the seam. The next incoming
// clip can already be moving while the outgoing clip finishes. Seeking or
// wrapping resets only the cursor that needs to move backwards.
class SoapTake {
 public:
  explicit SoapTake(Source source) : first_(source), second_(source) {}

  SoapReplay::Result open() {
    ready_ = false;
    timeline_.clear();
    const auto result = first_.player.open(&timeline_);
    if (result != SoapReplay::Result::Ok) return result;
    const auto other = second_.player.open();
    if (other != SoapReplay::Result::Ok) return other;
    first_.current = second_.current = MixFrame::noFrame;
    timeline_.build([](uint16_t, double&) { return false; });
    ready_ = true;
    return SoapReplay::Result::Ok;
  }

  bool frame(uint16_t position, MixFrame& mix) {
    if (!ready_ || !timeline_.get(position, mix) || !first_.seek(mix.first)) return false;
    return mix.second == MixFrame::noFrame || second_.seek(mix.second);
  }

  uint16_t frames() const { return ready_ ? timeline_.frames() : 0; }
  const SoapReplay& outgoing() const { return first_.player; }
  const SoapReplay& incoming() const { return second_.player; }

 private:
  struct Cursor {
    explicit Cursor(Source source) : player(source) {}
    SoapReplay player;
    uint16_t current = MixFrame::noFrame;

    bool seek(uint16_t target) {
      if (current != MixFrame::noFrame && target < current) {
        player.rewind();
        current = MixFrame::noFrame;
      }
      Tick tick{};
      while (current != target) {
        if (!player.next(tick)) return false;
        current = tick.index;
      }
      return true;
    }
  };
  LoopTimeline timeline_;
  Cursor first_, second_;
  bool ready_ = false;
};

}  // namespace wook
