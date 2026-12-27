@@if cst820
#define MODEL_143C @@model_143c@@
@@end
#pragma once
#include <driver/spi_master.h>
// Waveshare @@chip@@. Send horizontal strips directly from the original RGB565 canvas.
namespace panel {
@@if cst820
#if MODEL_143C
constexpr int cs=15, clk=14, d0=9, reset=13, touchReset=16, irq=17, gap=8;
#else
constexpr int cs=10, clk=11, d0=12, reset=8, touchReset=7, irq=6, gap=6;
#endif
@@else
constexpr int @@pins@@;
@@end
constexpr int width=466, rows=8;
static spi_device_handle_t dev;
static DMA_ATTR uint16_t strip[rows*width];
static uint8_t source[width];
inline void send(uint8_t reg,const void *data=nullptr,size_t bytes=0,bool pixels=false){
  spi_transaction_t tx={};
  tx.cmd=pixels?0x32:0x02;
  tx.addr=uint32_t(reg)<<8;
  tx.length=bytes*8;
  tx.tx_buffer=data;
  if(pixels)tx.flags=SPI_TRANS_MODE_QIO;
  ESP_ERROR_CHECK(spi_device_polling_transmit(dev,&tx));
}
inline void set(uint8_t reg,uint8_t value){send(reg,&value,1);}
inline void range(uint8_t reg,int a,int b){
  uint8_t bounds[]={uint8_t(a>>8),uint8_t(a),uint8_t(b>>8),uint8_t(b)};
  send(reg,bounds,4);
}
inline void begin(){
  for(int i=0;i<width;i++) source[i]=(i*240+120)/width;
  spi_bus_config_t bus={};
  bus.sclk_io_num=clk;
  bus.data0_io_num=d0;bus.data1_io_num=d0+1;
  bus.data2_io_num=d0+2;bus.data3_io_num=d0+3;
  bus.data4_io_num=bus.data5_io_num=bus.data6_io_num=bus.data7_io_num=-1;
  bus.max_transfer_sz=sizeof strip;
  ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST,&bus,SPI_DMA_CH_AUTO));
  spi_device_interface_config_t cfg={};
  cfg.command_bits=8;cfg.address_bits=24;cfg.clock_speed_hz=40000000;
  cfg.spics_io_num=cs;cfg.queue_size=1;cfg.flags=SPI_DEVICE_HALFDUPLEX;
  ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST,&cfg,&dev));
  pinMode(reset,OUTPUT);digitalWrite(reset,HIGH);delay(20);
  digitalWrite(reset,LOW);delay(20);digitalWrite(reset,HIGH);delay(150);
@@if cst820
  set(0xfe,0);set(0xc4,0x80);set(0x3a,0x55);set(0x35,0);
  set(0x53,0x20);set(0x51,0xff);
#if MODEL_143C
  set(0x36,0xc0);
#endif
  set(0x63,0xff);range(0x2a,6,471);range(0x2b,0,465);
  send(0x11);delay(120);send(0x29);
  pinMode(touchReset,OUTPUT);digitalWrite(touchReset,LOW);delay(20);
  digitalWrite(touchReset,HIGH);delay(120);
  Wire.begin(47,48,400000);Wire.setTimeOut(8);
@@elif ft3168
  set(0x36,0);set(0x3a,0x55);send(0x11);delay(120);
@@if sh8601
  const uint8_t scan[]={1,0xd1};
  send(0x44,scan,2);set(0x35,0);set(0x53,0x20);delay(10);
@@else
  set(0xc4,0x80);set(0x53,0x20);delay(1);set(0x63,0xff);delay(1);
@@end
  set(0x51,0);delay(10);send(0x29);delay(10);set(0x51,255);
  Wire.begin(47,48,400000);Wire.setTimeOut(8);
  Wire.beginTransmission(0x38);Wire.write(0);Wire.write(0);Wire.endTransmission();
@@else
  send(0x11);delay(120);
  set(0xfe,0);set(0xc4,0x80);set(0x3a,0x55);set(0x53,0x20);
  set(0x63,0xff);send(0x29);set(0x51,200);set(0x58,0);delay(10);
  pinMode(touchReset,OUTPUT);digitalWrite(touchReset,LOW);delay(30);
  digitalWrite(touchReset,HIGH);delay(150);
  Wire.begin(15,14,400000);Wire.setTimeOut(8);
@@end
}
inline void draw(const uint16_t *frame){
  range(0x2a,gap,gap+width-1);
  for(int y=0;y<width;y+=rows){
    int n=width-y<rows?width-y:rows;
    for(int j=0;j<n;j++){
      const uint16_t *line=frame+240*source[y+j];
      for(int i=0;i<width;i++)strip[j*width+i]=__builtin_bswap16(line[source[i]]);
    }
    range(0x2b,y,y+n-1);
    send(0x2c,strip,n*width*2,true);
  }
}
}
