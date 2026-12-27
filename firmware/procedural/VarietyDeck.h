#pragma once

#include "MaterialMotion.h"
#include <array>

namespace wook {

// Seeded shuffle shared by the two reef materials.
template<uint8_t count>
struct VarietyDeck {
  static constexpr uint8_t none=255,capacity=count;
  std::array<uint8_t,count> entries{};
  uint8_t size=0,last=none;

  uint8_t next(MaterialRandom& random) {
    if (!size) {
      for (uint8_t i=0;i<count;++i) entries[i]=i;
      for (int i=count-1;i>0;--i) std::swap(entries[i],entries[int(random.next()*(i+1))]);
      if (entries.back()==last) std::rotate(entries.rbegin(),entries.rbegin()+1,entries.rend());
      size=count;
    }
    return last=entries[--size];
  }

  template<class Reader>
  bool restore(Reader& reader) {
    size=reader.byte();
    last=reader.byte();
    if (size>=count || (last>=count && (size || last!=none))) return false;
    uint32_t seen=last==none?0:1u<<last;
    for (int i=0;i<size;++i) {
      const auto id=reader.byte();
      if (id>=count || (seen&(1u<<id))) return false;
      seen|=1u<<id;
      entries[i]=id;
    }
    return reader.good();
  }
};

}  // namespace wook
