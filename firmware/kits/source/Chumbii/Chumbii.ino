#include <Wire.h>
#include <SPI.h>
#include <Preferences.h>
@@if lcd
#include <Adafruit_GC9A01A.h>
@@else
#include "Panel.h"
@@end
#include "Protocol.h"
#include "Ocean.h"
#include "Display.h"
#include "Player.h"
#include "Extras.h"
#if INCLUDE_ORBIT
OrbitSystem planets;
#endif
Player player;

@@if lcd
Adafruit_GC9A01A lcd(&SPI,8,9,14);
@@else

@@end
Preferences nv;
Receiver rx;
Preset active;
Ocean ocean;
uint16_t *frame;
bool storage;
uint32_t tick, touchAt;
Navigation nav;
GFXcanvas16 *screen;
bool waitForLift=false;
int ringX=0,ringY=0;
volatile bool touchIRQ=false;
void IRAM_ATTR touched(){touchIRQ=true;}

bool savePreset(const char* text){
  if(!storage)return false;
  char saved[Preset::length+1]={};
  if(nv.getString("preset",saved,sizeof saved) && !strcmp(saved,text))return true;
  if(nv.putString("preset",text)!=strlen(text))return false;
  return nv.getString("preset",saved,sizeof saved) && !strcmp(saved,text);
}

void serialTask(uint32_t now){
  if(player.expected){
    unsigned priorRevision=player.revision;
    player.pump(nv);
    if(player.revision!=priorRevision){
      nav.saved=player.count;nav.slot=player.slot;
      nav.open(Navigation::Saved,now);
      ocean.release();waitForLift=nav.finger;
    }
    rx.last=millis();return;
  }
  for(int i=0;i<96 && Serial.available();i++){
    char c=Serial.read();
    if(c=='\n' && rx.used==9 && !memcmp(rx.buf,"LOOP1 ",6)){
      unsigned frames=0;
      for(int j=6;j<9;j++){
        if(rx.buf[j]<'0'||rx.buf[j]>'9'){frames=0;break;}
        frames=10*frames+rx.buf[j]-'0';
      }
      rx.used=0;rx.last=now;player.begin(frames,nav.page==Navigation::Replace?nav.slot:-1);
      if(nav.page==Navigation::Replace){nav.page=Navigation::Options;nav.row=0;}
      if(!player.expected && player.count==3){
        screen->fillScreen(0x0864);label(*screen,"Library full",86,2,0xfda9);
        label(*screen,"My loops > Replace",124,1,0xffff);
@@if lcd
        lcd.drawRGBBitmap(0,0,frame,240,240);
@@else
        panel::draw(frame);
@@end
        delay(1800);
      }
      return;
    }
#if INCLUDE_CHUMBII
    int result=rx.receive(c,now,active,savePreset);
    if(result>0){
      if(storage)player.select(false,nv);
      nav.open(Navigation::Pet,now);
      ocean.release();waitForLift=nav.finger;
      ocean.configure(active);
      Serial.print("SAVED "); Serial.println(rx.buf);
    }else if(result<0)Serial.println("ERROR");
#else
    if(c=='\n'){rx.used=0;Serial.println("ERROR");}
    else if(rx.used<sizeof(rx.buf))rx.buf[rx.used++]=c;
    rx.last=now;
#endif
  }
  if(rx.ready(now))Serial.println(INCLUDE_CHUMBII?"READY CHUM2":"READY LOOP1");
}

void handleMenu(Navigation::Action action){
  if(action==Navigation::Remove && player.removeSlot(nav.slot,nv)){
    nav.saved=player.count;nav.slot=nav.row=0;
    nav.page=nav.saved?Navigation::Library:Navigation::Home;
  }
  if(action==Navigation::Changed || action==Navigation::Remove){
    ocean.release();
    if(!nav.menu && storage)player.select(nav.selected==Navigation::Saved,nv,nav.slot);
    waitForLift=nav.finger;
  }
}

void inputs(uint32_t now){
  Navigation::Action action=nav.button(digitalRead(0)==LOW,now);
  if(action==Navigation::Colour)ocean.hue=(ocean.hue+45)%360;
  if(action==Navigation::Call)ocean.call();
  handleMenu(action);
@@if cst816
  if(touchIRQ || (now-touchAt>=12 && (nav.finger || digitalRead(5)==LOW)) || now-touchAt>=40){
@@elif cst820
  if(touchIRQ || (now-touchAt>=12 && (nav.finger || digitalRead(panel::irq)==LOW)) || now-touchAt>=40){
@@elif ft3168
  if(now-touchAt>=12){
@@elif cst9217
  if(touchIRQ || (now-touchAt>=12 && digitalRead(panel::irq)==LOW)){
@@end
    touchIRQ=false;touchAt=now;
@@if cst9217
    // CST9217 report at D000. Acknowledge the complete packet.
    const uint8_t ack[]={0xd0,0x00,0xab};
    Wire.beginTransmission(0x5a);Wire.write(ack,2);
    if(!Wire.endTransmission(false) && Wire.requestFrom(0x5a,15)==15){
      uint8_t data[15];
      for(auto &v:data)v=Wire.read();
      Wire.beginTransmission(0x5a);Wire.write(ack,3);
      if(Wire.endTransmission() || data[6]!=0xab)return;
      int count=data[5]&0x7f;
      bool down=count && count<=2 && (data[0]&15)==6;
      int x=(data[1]<<4)|(data[3]>>4),y=(data[2]<<4)|(data[3]&15);
@@else
    Wire.beginTransmission(@@touch_address@@);Wire.write(2);
    if(!Wire.endTransmission(false) && Wire.requestFrom(@@touch_address@@,5)==5){
      int count=Wire.read()&15, hi=Wire.read();
      int x=((hi&15)<<8)|Wire.read();
      int y=Wire.read()&15; y=(y<<8)|Wire.read();
      bool down=count && (hi>>6)!=1;
@@end
      if(!down)waitForLift=false;
      if(down && (x>=@@pixels@@ || y>=@@pixels@@))return;
@@if ft3168
      if(down){x=panel::source[x];y=panel::source[y];}
@@elif amoled
      if(down){x=panel::source[465-x];y=panel::source[465-y];}
@@end
      handleMenu(nav.touch(down,x,y,now));
      if(!down)ocean.release();
      else if(!waitForLift && !nav.menu){
        if(nav.selected==Navigation::Pet)ocean.touch(x,y);
        else {ringX=x;ringY=y;}
      }
    }else ocean.release();
  }
}

void setup(){
  Serial.begin(115200);
@@if lcd
  pinMode(0,INPUT_PULLUP);pinMode(2,OUTPUT);digitalWrite(2,LOW);
  SPI.begin(10,12,11,9);lcd.begin(40000000);
  // Waveshare's final GC9A01 MADCTL value matches the raw CST816S coordinates.
  uint8_t orientation=0x08;lcd.sendCommand(0x36,&orientation,1);
@@else
  pinMode(0,INPUT_PULLUP);
  panel::begin();
@@end
  screen=new GFXcanvas16(240,240);
  frame=screen?screen->getBuffer():nullptr;
@@if lcd
  if(!frame){lcd.fillScreen(0xF800);digitalWrite(2,HIGH);while(true)delay(500);}
  pinMode(13,OUTPUT);digitalWrite(13,LOW);delay(12);digitalWrite(13,HIGH);delay(100);
  Wire.begin(6,7,400000);Wire.setTimeOut(8);
  pinMode(5,INPUT_PULLUP);attachInterrupt(5,touched,FALLING);
  Wire.beginTransmission(0x15);Wire.write(0xFE);Wire.write(1);Wire.endTransmission();
@@else
  if(!frame)while(true)delay(500);
@@if ft3168

@@else
  pinMode(panel::irq,INPUT_PULLUP);attachInterrupt(panel::irq,touched,FALLING);
@@end
@@end
  storage=nv.begin("chumbii",false);
  if(storage){
    player.init(nv,frame);
    nav.saved=player.count;nav.slot=player.slot;
    if(player.playing)nav.row=Navigation::Saved;
#if INCLUDE_CHUMBII
    char p[Preset::length+1]={};
    if(nv.getString("preset",p,sizeof p))active.decode(p,strlen(p));
#endif
  }
#if INCLUDE_CHUMBII
  ocean.configure(active);
#endif
  tick=millis()-33;
}

void loop(){
  uint32_t now=millis();
  serialTask(now);
  if(player.expected){delay(1);return;}
  inputs(now);
  if(now-tick<(!nav.menu && player.playing?4u:33u)){delay(1);return;}
  float dt=fminf(.067f,(now-tick)*.001f); tick=now;
  if(nav.menu)home(*screen,nav);
  else if(nav.selected==Navigation::Saved){
    if(!player.show(now)){
      if(!player.playing){
        nav.page=Navigation::Library;nav.row=nav.slot;nav.menu=true;
        ocean.release();
      }
      delay(1);return;
    }
    if(nav.finger && !waitForLift){
      int radius=8+(now/16)%46;
      for(int i=0;i<240;i++){
        float angle=i*.02618f;
        int x=ringX+radius*cosf(angle),y=ringY+radius*sinf(angle);
        if((unsigned)x<240 && (unsigned)y<240)frame[y*240+x]|=0x630c;
      }
    }
  }
#if INCLUDE_CHUMBII
  else if(nav.selected==Navigation::Pet)ocean.draw(frame,dt);
#endif
#if INCLUDE_ORBIT
  else if(nav.selected==Navigation::Orbit)planets.draw(*screen,now-nav.epoch,nav.finger && !waitForLift,ringX,ringY);
#endif
#if INCLUDE_OUROBOROS
  else if(nav.selected==Navigation::Ouroboros)serpent.draw(*screen,now-nav.epoch,nav.finger && !waitForLift,ringX,ringY);
#endif
  if(nav.pressed && nav.raw && !nav.consumed && now-nav.start>=250){
    uint32_t held=now-nav.start;
    screen->fillRoundRect(60,102,120,36,16,0x0864);
    const char *hint=nav.menu?"Open":"Menu";
    if(!nav.menu && nav.selected==Navigation::Pet)hint=held<650?"Colour":"Call";
    label(*screen,hint,109,2,0xffff);
    screen->drawFastHLine(75,129,90*held/(nav.menu?550:1400),0xfda9);
  }
@@if lcd
  lcd.startWrite();lcd.setAddrWindow(0,0,240,240);
  lcd.writePixels(frame,57600);lcd.endWrite();
  digitalWrite(2,HIGH);
@@else
  panel::draw(frame);
@@end
  delay(1);
}
