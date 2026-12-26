#pragma once

#include "Palette.h"
#include "WookLoop.h"

namespace wook {

// Read the bounded checkpoint payload in place. Only the renderer's simulation
// state is restored, and the source is never copied into RAM.
class CheckpointReader {
 public:
  explicit CheckpointReader(const Loop& loop) : loop_(loop) {}

  bool good() const { return good_; }
  bool done() const { return good_ && offset_ == loop_.checkpointSize(); }

  uint8_t byte() { return bits<1>(); }
  uint16_t word() { return bits<2>(); }
  uint32_t rgb() {
    const uint32_t r = byte(), g = byte(), b = byte();
    return r << 16 | g << 8 | b;
  }
  uint32_t integer() { return bits<4>(); }

  double number(double limit = 1e6) {
    static_assert(sizeof(double) == 8, "SNP1 uses binary64");
    const uint64_t raw = bits<8>();
    double value;
    std::memcpy(&value, &raw, sizeof value);
    if (!std::isfinite(value) || std::abs(value) > limit) {
      good_ = false;
      return 0;
    }
    return value;
  }

  template<class... D>
  void numbers(D&... fields) {
    const int readInOrder[] = {0, ((fields = number()), 0)...};
    (void) readInOrder;
  }

  float velocity() { return scalar(155); }

  float scalar(double limit) {
    static_assert(sizeof(float) == 4, "SNP1 uses binary32");
    const uint32_t raw = integer();
    float value;
    std::memcpy(&value, &raw, sizeof value);
    if (!std::isfinite(value) || std::abs(value) > limit) {
      good_ = false;
      return 0;
    }
    return value;
  }

  uint16_t trackIndex() { return loop_.taggedCheckpoint()?word():byte(); }
  void trackCount(uint16_t count) { tracks_ = count; }

  PaintTint tint() {
    PaintTint tint;
    tint.track = trackIndex();
    if (tint.track) {
      tint.offset = number(8);
      if (tint.track > tracks_ || tint.offset < 0) good_ = false;
    } else {
      tint.solid = integer();
      if (tint.solid && (tint.solid < 0x1000000 || tint.solid > 0x1ffffff)) good_ = false;
    }
    return tint;
  }

 private:
  const Loop& loop_;
  uint32_t offset_ = 0;
  bool good_ = true;
  uint16_t tracks_ = 0;

  template<size_t Count>
  uint64_t bits() {
    uint8_t raw[Count];
    if (!good_ || !loop_.readCheckpoint(offset_, raw, Count)) {
      good_ = false;
      return 0;
    }
    uint64_t value = 0;
    for (size_t i = 0; i < Count; ++i) value |= uint64_t(raw[i]) << (8*i);
    offset_ += Count;
    return value;
  }
};

}  // namespace wook
