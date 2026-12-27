#pragma once

#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>

namespace wook {

// The stream is read in place from flash or a caller-owned buffer. The reader
// allocates no heap memory and completes validation before issuing any cues.
// Keep the source immutable from open() through playback.
struct Source {
  using Read = bool (*)(const void*, uint32_t, uint8_t*, size_t);
  const void* context;
  uint32_t size;
  Read read;
};

enum class Op : uint8_t {
  Wait, Stamp, Line, Origin, Material, Mode, Reset, Rim, Fold, Colour, Size,
  Gaze, Blink, EyePose, Tint, NaturalTint, Palette, Swatch, Phase, Pop, Tempo, Grid, Clock, Physics, BrushDetail, BrushFine, GripX, GripY, GripDx, GripDy, FocusX, FocusY, FootprintX, FootprintY, FootprintArea, Display, VortexHold, MeltDraw, MeltTiles, MeltBirth, EyeX, EyeY, EyeBlink, EyeFocus, IrisStart, IrisStep, IrisPop, IrisKick, IrisGlow, BloomOpen, BloomStroke, BloomTick, BloomDraw, BloomSeal, BloomPop, ReleasePaint, JellyGlow, JellySeam
};

struct Cue {
  Op op;
  uint8_t a, b, c;
  uint32_t wide() const { return uint32_t(a) | uint32_t(b) << 8 | uint32_t(c) << 16; }
};

struct Grade {
  uint8_t hue, saturation, brightness;
  constexpr Grade(uint8_t h = 0, uint8_t s = 100, uint8_t v = 100)
      : hue(h), saturation(s), brightness(v) {}
};

struct Settings {
  uint8_t version, blend, mode, material, folds, size;
  uint32_t seed;
  float phase, flowTime;
  Grade initialGrade, finishGrade;
  bool checkpointIsDisplay,hasPrelude;
  bool sampledIris() const { return version==28||version==30; }
  bool stableJellyMotion() const { return version>=29; }
};

struct Tick {
  uint16_t index, clip, inClip, clipLength;
};

enum class Error : uint8_t { Ok, Read, Length, Header, Clip, Command, Trailing };

class Loop {
 public:
  static constexpr uint8_t fps = 12;
  static constexpr uint16_t maxTicks = 720;
  static constexpr uint32_t maxBytes = 256 * 1024;

  explicit Loop(Source source) : source_(source) {}

  const Settings& settings() const { return settings_; }
  uint16_t ticks() const { return ticks_; }

  uint32_t checkpointSize() const { return checkpointSize_; }
  bool taggedCheckpoint() const { return taggedCheckpoint_; }
  bool readCheckpoint(uint32_t offset, uint8_t* output, size_t count) const {
    return ready_ && offset <= checkpointSize_ && count <= checkpointSize_ - offset &&
           source_.read(source_.context, checkpointOffset_ + offset, output, count);
  }

  Error open() {
    ready_ = false;
    ticks_ = 0;
    checkpointOffset_ = checkpointSize_ = 0;
    taggedCheckpoint_ = false;
    if (source_.size < headerSize + 8 || source_.size > maxBytes) return Error::Length;
    uint8_t h[headerSize];
    if (!read(0, h)) return Error::Read;
    auto& s = settings_;
    s = {};
    s.version = h[4]; s.blend = h[6]; s.mode = h[7]; s.material = h[8];
    s.folds = h[9]; s.size = s.version >= 3 ? h[10] : 100;
    s.checkpointIsDisplay = s.version<14 || h[11]==1;
    s.hasPrelude = s.version>=16 && h[11]==2;
    s.seed = le32(h + 12); s.phase = asFloat(h + 16); s.flowTime = asFloat(h + 20);
    const uint32_t clipCount = le32(h + 24);
    if (std::memcmp(h, "WOOK", 4) || !s.version || s.version > 30 ||
        h[5] != fps || s.blend > 2 || s.mode > 20 || !material(s.material) ||
        !fold(s.folds) || s.size < 25 || s.size > 250 || (!s.hasPrelude && h[11]>(s.version==14||s.version==15?1:0)) ||
        (s.version < 3 && h[10]) || !std::isfinite(s.phase) ||
        !std::isfinite(s.flowTime) || s.flowTime < 0) return Error::Header;
    uint32_t end = source_.size - (s.version >= 2 ? 6 : 0);
    if (s.version >= 11) {
      constexpr uint32_t footerSize = 8;
      constexpr uint32_t minimum = headerSize + 8 + 6 + footerSize;
      uint8_t footer[footerSize];
      if (source_.size <= minimum) return Error::Length;
      if (!read(source_.size - footerSize, footer)) return Error::Read;
      checkpointSize_ = le32(footer);
      taggedCheckpoint_ = s.version>=13&&!std::memcmp(footer+4,"SNP2",4);
      if ((!taggedCheckpoint_&&std::memcmp(footer+4,"SNP1",4)) || !checkpointSize_ ||
          checkpointSize_ > source_.size - minimum) return Error::Trailing;
      end -= footerSize + checkpointSize_;
      checkpointOffset_ = end + 6;
    }
    const uint16_t tickLimit=maxTicks+unsigned(s.hasPrelude);
    if (!clipCount || clipCount > tickLimit || clipCount > (end - headerSize) / 8 ||
        (s.hasPrelude && ((s.version<21 && s.mode!=9 && (s.mode!=4 || s.version<20)) || clipCount<2)))
      return Error::Clip;

    if (s.version>=18 && !taggedCheckpoint_) return Error::Trailing;
    uint32_t offset = headerSize;
    uint16_t total = 0;
    bool hasOrigin = false, hasPalette = false, hasFrozen = false;
    uint8_t mode = s.mode;
    uint32_t meltClock=0;
    bool bloom=false;
    uint32_t firstLength=0;
    int previousSeam=-1;
    for (uint32_t i = 0; i < clipCount; ++i) {
      uint8_t clip[8];
      if (end - offset < sizeof clip) return Error::Clip;
      if (!read(offset, clip)) return Error::Read;
      offset += sizeof clip;
      const uint32_t length = le32(clip), count = le32(clip + 4);
      const bool prelude=s.hasPrelude&&i==0;
      if (!length || total + length > tickLimit || (prelude && (length!=1 || !count)) ||
          count > (end - offset) / 4) return Error::Clip;
      total += length;
      if (!prelude && !firstLength) firstLength=length;
      if (previousSeam>int(length/3)) return Error::Command;
      int seam=-1;

      uint32_t at = 0, displayCount = 0;
      bool capturedDisplay = false,meltDraw=false,bloomFootprint=false;
      uint8_t swatches = 0;
      Op pendingGesture = Op::Wait;
      uint32_t footprintWidth=0,footprintHeight=0;
      bool rim = false, clockPending = false, brushDetail = false, brushFine = false, vortexHold = false;
      for (uint32_t j = 0; j < count; ++j, offset += 4) {
        Cue cue{};
        if (!readCue(offset, cue)) return Error::Read;
        const bool brushPoint = cue.op == Op::Origin || cue.op == Op::Stamp || cue.op == Op::Line;
        const bool detailCue = cue.op == Op::BrushDetail || cue.op == Op::BrushFine;
        if ((rim && cue.op != Op::Line && !detailCue) ||
            (brushDetail && !brushPoint && cue.op != Op::BrushFine) ||
            (cue.op == Op::BrushFine && (!brushDetail || brushFine)) ||
            (vortexHold && cue.op != Op::Stamp && !detailCue) ||
            (swatches && cue.op != Op::Swatch))
          return Error::Command;
        if (!detailCue) rim = false;
        brushDetail = detailCue;
        brushFine = cue.op == Op::BrushFine;
        if (!validCue(cue) || (capturedDisplay&&cue.op!=Op::Wait) ||
            (pendingGesture != Op::Wait && cue.op != pendingGesture))
          return Error::Command;
        const bool continuation = cue.op == Op::GripY || cue.op == Op::GripDx ||
                                  cue.op == Op::GripDy || cue.op == Op::FocusY ||
                                  cue.op == Op::FootprintY || cue.op == Op::FootprintArea;
        const bool eyeContinuation=cue.op==Op::EyeY || cue.op==Op::EyeBlink || cue.op==Op::EyeFocus || cue.op==Op::IrisKick;
        if ((continuation || eyeContinuation) && pendingGesture == Op::Wait) return Error::Command;
        if (cue.op==Op::MeltBirth && pendingGesture!=Op::MeltBirth) return Error::Command;
        pendingGesture = Op::Wait;
        if (cue.op!=Op::MeltTiles && cue.op!=Op::MeltBirth) meltDraw=false;
        switch (cue.op) {
          case Op::Wait:
            capturedDisplay = false;
            at += cue.wide();
            if (clockPending || !cue.wide() || at >= length || j + 1 == count)
              return Error::Command;
            break;
          case Op::Clock:
            if (clockPending) return Error::Command;
            clockPending = true;
            break;
          case Op::Physics:
            if (!clockPending) return Error::Command;
            clockPending = false;
            break;
          case Op::GripX:
            if (!clockPending) return Error::Command;
            pendingGesture = Op::GripY;
            break;
          case Op::GripY: pendingGesture = Op::GripDx; break;
          case Op::GripDx: pendingGesture = Op::GripDy; break;
          case Op::GripDy: pendingGesture = Op::Physics; break;
          case Op::FocusX: pendingGesture = Op::FocusY; break;
          case Op::FocusY: break;
          case Op::FootprintX:
            footprintWidth=cue.a==240?0:cue.b-cue.a+1;
            pendingGesture=Op::FootprintY;
            break;
          case Op::FootprintY:
            footprintHeight=cue.a==240?0:cue.b-cue.a+1;
            pendingGesture=Op::FootprintArea;
            break;
          case Op::FootprintArea:
            if ((footprintWidth==0)!=(footprintHeight==0) ||
                cue.wide()>footprintWidth*footprintHeight*255u) return Error::Command;
            bloomFootprint=mode==4;
            break;
          case Op::JellySeam:
            if (prelude||j||cue.a>length/3) return Error::Command;
            seam=cue.a;
            break;
          case Op::Display:
            if (prelude || clockPending || ((cue.a!=255||cue.b!=255)&&!hasFrozen) ||
                (i==0 && at==0 && s.checkpointIsDisplay && !(cue.c&2))) return Error::Command;
            if (cue.c&1) hasFrozen = true;
            if (cue.c&2) {
              capturedDisplay = true;
              ++displayCount;
            }
            break;
          case Op::Line:
            if (!hasOrigin) return Error::Command;
            break;
          case Op::Mode:
            if (prelude && s.version<21) return Error::Command;
            if (mode!=cue.a) bloom=false;
            mode=cue.a;
            break;
          case Op::BloomOpen:
            if (mode!=4 || bloom!=(cue.wide()!=0)) return Error::Command;
            bloom=true;
            break;
          case Op::BloomStroke: case Op::BloomSeal: case Op::BloomPop:
            if (mode!=4 || !bloom) return Error::Command;
            break;
          case Op::BloomDraw:
            if (mode!=4 || !bloom || !bloomFootprint || clockPending) return Error::Command;
            bloomFootprint=false;
            break;
          case Op::BloomTick:
            if (mode!=4 || !bloom || !clockPending) return Error::Command;
            pendingGesture=Op::Physics;
            break;
          case Op::EyeX:
            if ((mode!=5&&mode!=15&&mode!=16) || !clockPending) return Error::Command;
            pendingGesture=Op::EyeY;
            break;
          case Op::EyeY: pendingGesture=Op::EyeBlink; break;
          case Op::EyeBlink: pendingGesture=Op::EyeFocus; break;
          case Op::EyeFocus:
            if (mode==15) pendingGesture=Op::Physics;
            else if (mode==5) pendingGesture=Op::IrisKick;
            break;
          case Op::IrisKick:
            if (mode!=5 || !clockPending) return Error::Command;
            break;
          case Op::IrisGlow:
            if (mode!=5 || clockPending) return Error::Command;
            break;
          case Op::IrisStart:
            if (mode!=16 && (mode!=5 || s.version<19)) return Error::Command;
            break;
          case Op::IrisPop:
            if (mode!=16 && (mode!=5 || s.version<19)) return Error::Command;
            break;
          case Op::IrisStep:
            if ((mode!=16 && (mode!=5||s.version<19)) || !clockPending) return Error::Command;
            pendingGesture=Op::Physics;
            break;
          case Op::MeltDraw:
            if (mode!=9 || clockPending || cue.wide()<meltClock) return Error::Command;
            meltClock=cue.wide();
            meltDraw=true;
            break;
          case Op::MeltTiles:
            if (mode!=9 || !meltDraw) return Error::Command;
            pendingGesture=Op::MeltBirth;
            break;
          case Op::MeltBirth:
            if (cue.wide()>meltClock) return Error::Command;
            break;
          case Op::VortexHold:
            if (mode != 3) return Error::Command;
            vortexHold = true;
            break;
          case Op::Stamp: vortexHold = false; hasOrigin = true; break;
          case Op::Origin: hasOrigin = true; break;
          case Op::Rim: rim = true; break;
          case Op::Palette: swatches = cue.a; hasPalette = true; break;
          case Op::Swatch:
            if (!swatches) return Error::Command;
            --swatches;
            break;
          case Op::Reset:
            if (prelude) return Error::Command;
            mode=20;
            bloom=false;
            hasPalette=false;
            break;
          case Op::NaturalTint: hasPalette = false; break;
          case Op::Phase:
            if (!hasPalette) return Error::Command;
            break;
          default: break;
        }
      }
      if (rim || swatches || clockPending || brushDetail || vortexHold || pendingGesture != Op::Wait ||
          (s.version>=14 && !prelude && displayCount!=length) ||
          (s.version>=27 && !prelude && seam<0)) return Error::Command;
      previousSeam=seam;
    }
    if (previousSeam>int(firstLength/3)) return Error::Command;
    if (offset != end) return Error::Trailing;
    if (s.version >= 2) {
      uint8_t colours[6];
      if (!read(offset, colours)) return Error::Read;
      if (!grade(colours[1], colours[2]) || !grade(colours[4], colours[5]))
        return Error::Command;
      s.initialGrade = {colours[0], colours[1], colours[2]};
      s.finishGrade = {colours[3], colours[4], colours[5]};
    }
    ticks_ = total;
    ready_ = true;
    rewind();
    return Error::Ok;
  }

  // The renderer is responsible for resetting its seeded state at loop start.
  void rewind() {
    offset_ = headerSize;
    index_ = clip_ = inClip_ = length_ = commandTick_ = 0;
    remaining_ = 0;
  }

  // Call once per recording tick. The callback receives commands in file order
  // before the visual step and before the caller blends clips.
  template <class Apply>
  bool next(Tick& tick, Apply apply) {
    if (!ready_ || index_ >= ticks_) return false;
    if (inClip_ == length_) {
      uint8_t clip[8];
      if (!read(offset_, clip)) return invalidate();
      offset_ += sizeof clip;
      if (index_) ++clip_;
      inClip_ = commandTick_ = 0;
      const uint32_t length = le32(clip);
      remaining_ = le32(clip + 4);
      if (!length || length > uint32_t(ticks_ - index_) ||
          remaining_ > (source_.size - offset_) / 4) return invalidate();
      length_ = length;
    }
    tick = {index_, clip_, inClip_, length_};
    while (remaining_ && commandTick_ == inClip_) {
      Cue cue{};
      if (!readCue(offset_, cue) || !validCue(cue)) return invalidate();
      offset_ += 4;
      --remaining_;
      if (cue.op == Op::Wait) {
        if (!cue.wide() || cue.wide() >= uint32_t(length_ - commandTick_))
          return invalidate();
        commandTick_ += cue.wide();
      } else {
        apply(cue);
      }
    }
    ++index_;
    ++inClip_;
    return true;
  }

 private:
  static constexpr uint32_t headerSize = 28;
  Source source_;
  uint32_t checkpointOffset_ = 0, checkpointSize_ = 0;
  Settings settings_{};
  uint32_t offset_ = 0, remaining_ = 0;
  uint16_t ticks_ = 0, index_ = 0, clip_ = 0, inClip_ = 0, length_ = 0, commandTick_ = 0;
  bool ready_ = false, taggedCheckpoint_ = false;

  bool invalidate() { ready_ = false; return false; }

  template <size_t N>
  bool read(uint32_t offset, uint8_t (&out)[N]) const {
    return offset <= source_.size && N <= source_.size - offset &&
           source_.read && source_.read(source_.context, offset, out, N);
  }
  bool readCue(uint32_t offset, Cue& cue) const {
    uint8_t raw[4];
    if (!read(offset, raw)) return false;
    cue = {static_cast<Op>(raw[0]), raw[1], raw[2], raw[3]};
    return true;
  }
  static uint32_t le32(const uint8_t* p) {
    return uint32_t(p[0]) | uint32_t(p[1]) << 8 | uint32_t(p[2]) << 16 | uint32_t(p[3]) << 24;
  }
  static float asFloat(const uint8_t* p) {
    static_assert(sizeof(float) == sizeof(uint32_t), "WOOK uses 32-bit float");
    const uint32_t bits = le32(p);
    float result;
    std::memcpy(&result, &bits, sizeof result);
    return result;
  }
  static bool grade(uint8_t s, uint8_t v) { return s <= 200 && v >= 35 && v <= 180; }
  static bool fold(uint8_t value) {
    return value == 4 || value == 6 || value == 8 || value == 10 || value == 12 || value == 16;
  }
  bool material(uint8_t value) const {
    return value <= (settings_.version >= 10 ? 20 : settings_.version >= 8 ? 18 : 17);
  }
  bool displayCoordinate(uint8_t value) const {
    return value < 240 || (settings_.version >= 12 && value == 240);
  }
  bool validCue(Cue cue) const {
    static constexpr uint8_t since[] = {1,1,1,1,1,1,1,1,1,2,3,4,4,4,5,5,6,6,6,7,8,9,12,12,12,12,12,12,12,12,12,12,12,12,12,14,15,16,16,16,17,17,17,17,18,18,18,19,19,20,20,20,20,20,20,24,27,27};
    const auto code = static_cast<uint8_t>(cue.op);
    if (code >= sizeof since || since[code] > settings_.version) return false;
    const auto a = cue.a, b = cue.b, c = cue.c;
    switch (cue.op) {
      case Op::Wait: case Op::Tint: case Op::Swatch: case Op::Phase:
      case Op::BrushDetail: case Op::BrushFine: case Op::JellyGlow: return true;
      case Op::Origin: return displayCoordinate(a) && displayCoordinate(b) && !c;
      case Op::Stamp: case Op::Line: return displayCoordinate(a) && displayCoordinate(b);
      case Op::Material: return material(a) && !b && !c;
      case Op::Mode: return a <= 20 && !b && !c;
      case Op::Reset: case Op::Rim: case Op::NaturalTint: case Op::VortexHold: case Op::IrisStart: return !a && !b && !c;
      case Op::Fold: return fold(a) && !b && !c;
      case Op::Colour: return grade(b, c);
      case Op::Size: return a >= 25 && a <= 250 && !b && !c;
      case Op::Gaze: return a >= 77 && a <= 163 && b >= 91 && b <= 149 && c;
      case Op::EyePose: return a >= 77 && a <= 163 && b >= 91 && b <= 149 && !c;
      case Op::Blink: return b != 0;
      case Op::Palette: return a >= 2 && a <= 8 && b && !c;
      case Op::Pop: case Op::BloomPop:
        return c ? a < 240 && b < 240 : settings_.version >= 12 && a < b && b <= 56;
      case Op::Tempo: return a >= 40 && a <= 220 && !c;
      case Op::Grid: return a && a <= 6 && !b && !c;
      case Op::Clock: return cue.wide() <= 16000000;
      case Op::Physics: return a >= 1 && a <= 10 && b <= 1 && !c;
      case Op::GripX: case Op::GripY: case Op::FocusX: case Op::FocusY:
        return cue.wide() <= 240u * 65536;
      case Op::GripDx: case Op::GripDy: return cue.wide() <= 28u * 65536;
      case Op::FootprintX: case Op::FootprintY: return !c && (b<240 ? a<=b : a==240&&b==240);
      case Op::FootprintArea: return cue.wide() <= 240u*240*255;
      case Op::Display: return c<=7 && (c&3);
      case Op::MeltDraw: case Op::MeltBirth: return true;
      case Op::BloomOpen: return cue.wide()<114u*65536;
      case Op::BloomTick: return a<=10 && b<=3 && !c && (!(b&2)||!a);
      case Op::BloomDraw: return a<=1 && !b && !c;
      case Op::BloomStroke: case Op::BloomSeal: return !a && !b && !c;
      case Op::ReleasePaint: return a>=1 && a<=3 && !b && !c;
      case Op::JellySeam: return a<=16 && !b && !c;
      case Op::IrisStep: return a<=10 && !b && !c;
      case Op::IrisPop: return a<51 && !b && !c;
      case Op::IrisKick: case Op::IrisGlow: return cue.wide()<=2097152;
      case Op::EyeX: return cue.wide()>=77u*65536 && cue.wide()<=163u*65536;
      case Op::EyeY: return cue.wide()>=91u*65536 && cue.wide()<=149u*65536;
      case Op::EyeBlink: case Op::EyeFocus: return cue.wide()<=1048576;
      case Op::MeltTiles: {
        const auto bounds=cue.wide();
        const auto left=bounds&63,top=(bounds>>6)&63,right=(bounds>>12)&63,bottom=bounds>>18;
        return left<right && top<bottom && right<=60 && bottom<=60;
      }
    }
    return false;
  }
};

}  // namespace wook
