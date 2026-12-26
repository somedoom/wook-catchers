#pragma once
#include <TJpg_Decoder.h>
#include <esp_partition.h>
#include <Preferences.h>
#include <rom/crc.h>

static uint16_t *canvas;
static bool tile(int16_t x,int16_t y,uint16_t w,uint16_t h,uint16_t *data){
  if(x<0 || y<0 || x+w>240 || y+h>240)return false;
  for(int i=0;i<h;i++)memcpy(canvas+(y+i)*240+x,data+i*w,w*2);
  return true;
}

struct Player {
  static constexpr unsigned capacity=@@bank_c@@, maxFrame=32768;
  const esp_partition_t *banks[2]={};
  // Sector-aligned recordings. A single NVS blob commits the directory.
  struct Clip { uint32_t bank,start,bytes,frames; };
  Clip clips[3]={};
  unsigned count=0,slot=0,target=0,dest=0,offset=0,room=0,revision=0;
  uint8_t jpeg[maxFrame];
  uint32_t header[2],received=0,written=0,erased=0,deadline=0;
  unsigned expected=0,index=0,current=0,bank=0,cursor=0,playingIndex=0;
  bool playing=false,enabled=false;
  uint32_t last=0,firstSize=0;
  // Low 16 bits are JPEG length, high 16 are bytes borrowed from frame 0.
  // Existing records have a zero prefix. Never depend on the previous decode.
  bool readFrame(const esp_partition_t *part,unsigned base,unsigned pos,unsigned limit,
                 unsigned &len,unsigned &nextPos){
    uint32_t record;
    if(pos+4>limit || esp_partition_read(part,pos,&record,4)!=ESP_OK)return false;
    len=record&65535;
    unsigned prefix=record>>16;
    if(!len || len>maxFrame || prefix>len || pos+4+len-prefix>limit)return false;
    if(prefix && (base+4+prefix>pos ||
        esp_partition_read(part,base+4,jpeg,prefix)!=ESP_OK))return false;
    nextPos=pos+4+len-prefix;
    return len==prefix || esp_partition_read(part,pos+4,jpeg+prefix,len-prefix)==ESP_OK;
  }
  unsigned sharedBytes(const esp_partition_t *part,unsigned len){
    uint8_t chunk[256];
    unsigned n=0,limit=len<firstSize?len:firstSize;
    while(n<limit){
      unsigned size=limit-n;
      if(size>sizeof chunk)size=sizeof chunk;
      if(esp_partition_read(part,offset+4+n,chunk,size)!=ESP_OK)return 0;
      for(unsigned j=0;j<size;j++)if(chunk[j]!=jpeg[n+j])return n+j;
      n+=size;
    }
    return n;
  }
  void init(Preferences &nv,uint16_t *buf){
    canvas=buf; TJpgDec.setCallback(tile);
    banks[0]=esp_partition_find_first(ESP_PARTITION_TYPE_DATA,ESP_PARTITION_SUBTYPE_ANY,"bank0");
    banks[1]=esp_partition_find_first(ESP_PARTITION_TYPE_DATA,ESP_PARTITION_SUBTYPE_ANY,"bank1");
    enabled=banks[0] && banks[1] && banks[0]->size==capacity && banks[1]->size==capacity;
    if(!enabled)return;
    if(nv.isKey("library")){
      if(nv.getBytes("library",clips,sizeof clips)!=sizeof clips){enabled=false;return;}
      for(auto &c:clips){
        if(!c.frames)break;
        if(c.bank>1 || c.frames>720 || c.start%4096 || c.start>=capacity ||
           !c.bytes || c.bytes>capacity-c.start){enabled=false;count=0;return;}
        count++;
      }
    }else{
      // The original single recording begins at byte zero of its bank.
      uint32_t tag=nv.getUInt("loop",0);
      if(tag>>1){
        Clip c={tag&1,0,0,tag>>1};
        if(c.frames>720){enabled=false;return;}
        for(unsigned i=0;i<c.frames;i++){
          uint32_t len;
          if(c.bytes+4>capacity || esp_partition_read(banks[c.bank],c.bytes,&len,4)!=ESP_OK ||
             !len || len>maxFrame || c.bytes+4+len>capacity){enabled=false;return;}
          c.bytes+=4+len;
        }
        clips[count++]=c;
      }
    }
    unsigned prior=nv.getUInt("lastSlot",0);
    load(prior<count?prior:0);
    playing=current && nv.getBool("play",false);
  }
  void load(unsigned which){
    slot=which;bank=clips[slot].bank;current=clips[slot].frames;
    cursor=clips[slot].start;playingIndex=0;last=millis()-84;
  }
  void select(bool on,Preferences &nv,unsigned which=0){
    if(on && which<count){
      load(which);
      if(nv.getUInt("lastSlot",0)!=slot)nv.putUInt("lastSlot",slot);
    }
    playing=on && which<count;
    if(nv.getBool("play",false)!=playing)nv.putBool("play",playing);
  }
  bool removeSlot(unsigned which,Preferences &nv){
    if(which>=count)return false;
    Clip kept[3]={};
    unsigned n=0;
    for(unsigned i=0;i<count;i++)if(i!=which)kept[n++]=clips[i];
    if(nv.putBytes("library",kept,sizeof kept)!=sizeof kept)return false;
    memcpy(clips,kept,sizeof clips);count=n;
    load(0);select(false,nv);return true;
  }
  bool decode(unsigned n){
    uint16_t w=0,h=0;
    return TJpgDec.getJpgSize(&w,&h,jpeg,n)==JDR_OK && w==240 && h==240 &&
           TJpgDec.drawJpg(0,0,jpeg,n)==JDR_OK;
  }
  bool show(uint32_t now){
    if(now-last<83)return false;
    last=now;
    auto part=banks[bank];
    unsigned len,nextPos;
    auto &clip=clips[slot];
    if(!readFrame(part,clip.start,cursor,clip.start+clip.bytes,len,nextPos) || !decode(len)){
      playing=false;return false;
    }
    cursor=nextPos;
    if(++playingIndex==current){cursor=clips[slot].start;playingIndex=0;}
    return true;
  }
  void error(){
    expected=0;Serial.println("ERROR");
  }
  void next(){
    received=0;deadline=millis()+10000;
    Serial.print("NEXT "); Serial.print(index); Serial.print("\n");
  }
  // Choose the largest unused contiguous extent. Never erase a live slot,
  // including the one being replaced, before the new directory commits.
  void begin(unsigned frames,int replace=-1){
    target=replace<0?count:unsigned(replace);
    if(target>=3 || target>count){error();return;}
    room=0;
    for(unsigned b=0;b<2;b++){
      for(unsigned j=0;j<=count;j++){
        if(j && clips[j-1].bank!=b)continue;
        unsigned start=j?((clips[j-1].start+clips[j-1].bytes+4095)&~4095u):0;
        unsigned end=capacity;
        for(unsigned k=0;k<count;k++){
          auto &c=clips[k];
          if(c.bank==b && c.start>=start && c.start<end)end=c.start;
        }
        if(end-start>room){dest=b;offset=start;room=end-start;}
      }
    }
    if(!room){error();return;}
    if(!enabled || !frames || frames>720){error();return;}
    expected=frames;index=written=erased=0;next();
  }
  void pump(Preferences &nv){
    if(int32_t(millis()-deadline)>0){error();return;}
    while(Serial.available()){
      int c=Serial.read(); if(c<0)return;
      if(received<8)reinterpret_cast<uint8_t*>(header)[received]=c;
      else jpeg[received-8]=c;
      received++;
      if(received<8)continue;
      uint32_t len=header[0];
      if(!len || len>maxFrame || written+4>room){error();return;}
      if(received!=len+8)continue;
      auto part=banks[dest];
      if(crc32_le(0,jpeg,len)!=header[1] || !decode(len)){error();return;}
      if(!index)firstSize=len;
      unsigned prefix=index?sharedBytes(part,len):0;
      uint32_t record=(prefix<<16)|len;
      unsigned used=written+4+len-prefix;
      uint32_t end=(used+4095)&~4095u;
      unsigned checkLen,checkEnd;
      if(used>room ||
         (end>erased && esp_partition_erase_range(part,offset+erased,end-erased)!=ESP_OK) ||
         esp_partition_write(part,offset+written,&record,4)!=ESP_OK ||
         (prefix<len && esp_partition_write(part,offset+written+4,jpeg+prefix,len-prefix)!=ESP_OK) ||
         !readFrame(part,offset,offset+written,offset+used,checkLen,checkEnd) ||
         checkLen!=len || checkEnd!=offset+used || crc32_le(0,jpeg,len)!=header[1]){
        error();return;
      }
      erased=end;written=used;
      if(++index<expected){next();return;}
      Clip nextClips[3];
      memcpy(nextClips,clips,sizeof clips);
      nextClips[target]={dest,offset,written,expected};
      if(nv.putBytes("library",nextClips,sizeof clips)!=sizeof clips){error();return;}
      memcpy(clips,nextClips,sizeof clips);
      if(target==count)count++;
      revision++;expected=0;select(true,nv,target);
      Serial.print("SAVED LOOP1 "); Serial.print(current); Serial.print("\n");return;
    }
  }
};
