#pragma once
#include <stdint.h>

#include "Packs.h"
struct Navigation {
  enum Scene { Pet=INCLUDE_CHUMBII?0:-1,
#if INCLUDE_ORBIT
    Orbit,
#endif
#if INCLUDE_OUROBOROS
    Ouroboros,
#endif
    Saved };
  enum Page { Home, Library, Options, Replace, Confirm };
  enum Action { None, Colour, Call, Changed, Remove };
  Page page=Home;
  int saved=0,slot=0,row=0;
  Scene selected=Scene(0);
  bool menu=true, raw=false, pressed=false, consumed=false, finger=false;
  uint32_t edge=0, start=0, epoch=0;
  static constexpr int stride=37, left=36;
  int count()const{
    if(page==Library)return saved+1;
    if(page==Options)return 4;
    if(page==Confirm)return 2;
    if(page==Replace)return 1;
    return Saved+(saved?1:0);
  }
  int step()const{return stride;}
  int firstRow()const{return 42+(4-count())*18;}
  Action open(Scene s,uint32_t now){
    selected=s;page=Home;row=s;menu=false;epoch=now;
    return Changed;
  }
  Action choose(uint32_t now){
    if(page==Home){
      if(row!=Saved)return open(Scene(row),now);
      page=Library;row=slot;
    }else if(page==Library){
      if(row==saved){page=Home;row=Saved;}
      else {slot=row;page=Options;row=0;}
    }else if(page==Options){
      if(row==0)return open(Saved,now);
      if(row==1){page=Replace;row=0;}
      else if(row==2){page=Confirm;row=0;}
      else {page=Library;row=slot;}
    }else if(page==Confirm && row==1){
      page=Options;row=0;return Remove;
    }else {page=Options;row=0;}
    return Changed;
  }
  Action hold(uint32_t now){
    consumed=true;
    if(menu)return count()?choose(now):None;
    menu=true;page=selected==Saved?Library:Home;
    row=selected==Saved?slot:int(selected);
    return Changed;
  }
  Action button(bool low,uint32_t now){
    if(raw!=low){raw=low;edge=now;}
    if(raw!=pressed && now-edge>=25){
      pressed=raw;
      if(pressed){start=edge;consumed=false;}
      else if(!consumed){
        if(edge-start>=(menu?550u:1400u))return hold(now);
        if(menu){if(count())row=(row+1)%count();return None;}
        if(selected==Pet)return edge-start>=650?Call:Colour;
        if(selected==Saved && slot+1<saved){slot++;return open(Saved,now);}
        // Cycle only installed extras and recordings. Core can have no extras.
        slot=0;
        int next=selected+1;
        if(next>=(Saved+(saved?1:0)))next=INCLUDE_CHUMBII?1:0;
        return open(Scene(next),now);
      }
    }
    if(pressed && raw && !consumed && now-start>=(menu?550u:1400u))return hold(now);
    return None;
  }
  Action touch(bool down,int x,int y,uint32_t now){
    bool first=down && !finger;
    finger=down;
    if(!menu || !first || pressed || raw || x<left || x>=240-left || y<firstRow())return None;
    int hit=(y-firstRow())/step();
    if(hit>=count() || (y-firstRow())%step()>=step()-4)return None;
    row=hit;return choose(now);
  }
};
