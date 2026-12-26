#pragma once
#include <Adafruit_GFX.h>
#include "Navigation.h"
#include "Ocean.h"

inline void label(GFXcanvas16 &g,const char *s,int y,int size,uint16_t ink){
  g.setTextSize(size);
  g.setTextColor(ink);
  g.setCursor(121-int(strlen(s))*3*size,y);
  g.print(s);
}

inline void home(GFXcanvas16 &g,const Navigation &nav){
  const char *names[]={
#if INCLUDE_CHUMBII
    "Chumbii",
#endif
#if INCLUDE_ORBIT
    "Orbit",
#endif
#if INCLUDE_OUROBOROS
    "Ouroboros",
#endif
    "My loops"};
  const uint16_t gold=0xfda9, navy=0x0864;
  g.fillScreen(navy);
  g.drawCircle(120,120,116,0x5347);
  if(!nav.count()){
    label(g,"My loops",82,2,gold);
    label(g,"Send a loop from",119,1,0xffff);
    label(g,"Wook Studio via USB",134,1,0xffff);
    return;
  }
  const char *loops[]={"Loop 1","Loop 2","Loop 3"};
  const char *actions[]={"Play","Replace","Delete","Back"};
  if(nav.page==nav.Options || nav.page==nav.Replace || nav.page==nav.Confirm)
    label(g,loops[nav.slot],22,1,gold);
  if(nav.page==nav.Replace)label(g,"Send new loop via USB",56,1,0xffff);
  if(nav.page==nav.Confirm)label(g,"Delete this loop?",47,1,gold);
  if(nav.page==nav.Library)label(g,"My loops",22,1,gold);
  g.setTextSize(2);
  for(int i=0;i<nav.count();i++){
    int y=nav.firstRow()+i*nav.step();
    bool focus=i==nav.row;
    uint16_t ink=focus?navy:0xffff;
    g.fillRoundRect(nav.left,y,240-2*nav.left,nav.step()-4,14,focus?gold:0x11ea);
    g.setCursor(75,y+(nav.step()-18)/2);g.setTextColor(ink);const char *name=nav.page==nav.Home?names[i]:"";
    if(nav.page==nav.Library)name=i==nav.saved?"Back":loops[i];
    if(nav.page==nav.Options)name=actions[i];
    if(nav.page==nav.Confirm)name=i?"Delete":"Cancel";
    if(nav.page==nav.Replace)name="Cancel";
    g.print(name);
    int x=54,c=y+(nav.step()-4)/2;
    if(nav.page!=nav.Home){
      if(!strcmp(name,"Back") || !strcmp(name,"Cancel"))
        g.fillTriangle(x+5,c-7,x+5,c+7,x-5,c,ink);
      else g.fillTriangle(x-5,c-8,x-5,c+8,x+8,c,ink);
    }else if(i==nav.Pet){
      g.fillCircle(x,c-2,7,ink);
      for(int k=-4;k<=4;k+=4)g.drawFastVLine(x+k,c,9,ink);
    }
#if INCLUDE_OUROBOROS
    else if(i==nav.Ouroboros){
      g.drawCircle(x,c,8,ink);g.fillCircle(x+5,c-6,4,ink);
    }
#endif
#if INCLUDE_ORBIT
    else if(i==nav.Orbit){
      g.drawCircle(x,c,8,ink);g.fillCircle(x+6,c-5,3,ink);
    }
#endif
    else if(i==nav.Saved){
      g.fillTriangle(x-5,c-8,x-5,c+8,x+8,c,ink);

    }
    if(focus)g.fillTriangle(185,c-5,185,c+5,191,c,ink);
  }
  label(g,"Tap next   Hold open",192,1,0xffff);
  if(nav.page==nav.Home)label(g,"Hold 1.4s to return",205,1,gold);
}
