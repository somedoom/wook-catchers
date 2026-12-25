#pragma once
#include "Ocean.h"

// Native 240 px companion to the browser game. All trails use fixed storage.
struct Serpent {
  enum State : uint8_t { Ring, Pull, Swim, Return };
  static constexpr int length=140;
  static_assert(length<=255,"Chain length must fit count");
  // The first update calls reset before reading the current round.
  Point food,aim;
  int score,best=0;
  uint32_t last=0,rng=33;
  float phase,angle,age;
  State state;
  uint8_t count;
  bool grip,down=false,steer;
  Point chain[length];
  float random01(){rng=rng*1664525u+1013904223u;return (rng>>8)/16777216.f;}
  static Point direction(float a){return {cosf(a),sinf(a)};}
  void around(){
    count=length;
    for(int i=0;i<count;i++){
      float a=phase-i*(Ocean::tau-.11f)/(length-1);
      chain[i]=direction(a)*(103+3*sinf(a*5-phase*7)+1.3f*cosf(a*9+phase*8));
    }
    Point d=chain[0]-chain[2];angle=atan2f(d.y,d.x);
  }
  void reset(){
    state=Ring;score=0;grip=steer=false;food={};phase=-.92f;around();
  }
  void eat(){
    score++;if(score>best)best=score;
    for(int i=0;i<5 && count<length;i++){chain[count]=chain[count-1];count++;}
    float far=-1;
    for(int trial=0;trial<70;trial++){
      Point candidate=direction(random01()*Ocean::tau)*(sqrtf(random01())*91);
      float near=300;
      for(int i=0;i<count;i++)near=fminf(near,(chain[i]-candidate).length());
      if(near>far){far=near;food=candidate;}
      if(far>43)break;
    }
  }
  bool bitten(){return bitten(direction(angle));}
  bool bitten(Point forward){
    Point nose=chain[0]+forward*10.7f;
    for(int i=7;i<count;i++){
      Point d=chain[i]-chain[i-1],v=nose-chain[i-1];
      float u=Ocean::limit((d.x*v.x+d.y*v.y)/fmaxf(.001f,d.x*d.x+d.y*d.y),0,1);
      float q=(i-1+u)/count;
      if((v-d*u).length()<6.35f-4.46f*q*q*q*q*q)return true;
    }
    return false;
  }
  void step(float dt){
    Point h=chain[0];
    float goal=angle;
    if(state==Pull)goal=atan2f(-h.y,-h.x);
    else{
      float r=h.length();
      if(steer){
        Point d=aim-h;
        steer=d.length()>=10;
        if(steer)goal=atan2f(d.y,d.x);
      }
      if(r>93){
        float out=atan2f(h.y,h.x);
        if(cosf(goal-out)>-.14f)
          goal=out+(sinf(angle-out)>=0?1:-1)*(1.73f+Ocean::limit((r-93)/15,0,1)*.66f);
      }
    }
    float turn=atan2f(sinf(goal-angle),cosf(goal-angle)),limit=dt*(state==Pull?5.5f:4.6f);
    angle+=Ocean::limit(turn,-limit,limit);
    float speed=state==Pull?94:52+fminf(34,score*2.8f);
    Point a=direction(angle);
    h=h+a*(speed*dt);
    float r=h.length();if(r>107)h=h*(107/r);
    chain[0]=h;
    for(int i=1;i<count;i++){
      Point delta=chain[i]-chain[i-1];
      float distance=delta.length();
      if(distance>4.55f)delta=delta*(4.55f/distance);
      chain[i]=chain[i-1]+delta;
    }
    if(state==Pull){
      count=int(Ocean::limit(27+(r-32)*1.55f,27,length));
      if(r<=32){state=Swim;count=27;}
      else return;
    }
    Point f=food-h;
    if((f-a*Ocean::limit(f.x*a.x+f.y*a.y,-5,11)).length()<21.5f)eat();
    if(bitten(a)){state=Return;age=0;}
  }
  void update(uint32_t ms,bool touch,int x,int y){
    if(!last || ms<last)reset();
    float dt=fminf(.067f,(ms-last)*.001f);
    last=ms;
    Point p={float(x-120),float(y-120)};
    if(state==Ring){
      phase+=.255f*dt;around();
      if(touch && !down)grip=(p-chain[0]).length()<26;
      if(grip && touch && p.length()<86)state=Pull;
    }else if(state==Return){
      age+=dt;if(age>1.6f)reset();
    }else{
      if(touch && state==Swim){steer=true;aim=p;}
      for(int i=0;i<4 && (state==Pull||state==Swim);i++)step(dt*.25f);
    }
    if(!touch)grip=false;
    down=touch;
  }
  void draw(GFXcanvas16 &g,uint32_t ms,bool touch,int x,int y){
    update(ms,touch,x,y);
    g.fillScreen(0x1085);
    static const uint16_t inks[]={0xee69,0xfe67,0x8e87,0x27ad,0x267e,0x5bdc,0xb29f,0xf315};
    for(int i=0;i<120;i++)g.drawPixel((i*79)%240,(i*127+i*i*17)%240,0x526d);
    float t=ms*.001f,pulse=4*sinf(t+score);
    for(int k=0;k<4;k++){
      float r=17+23*k+pulse;
      int radius=int(r*.37f);
      uint16_t edge=inks[(k+score)%8];
      for(int j=0;j<12;j++){
        float a=j*Ocean::tau/12+(k%2?1:-1)*t*.12f;
        Point p=direction(a)*r;
        Point q=direction(a+.7854f)*(r+24);
        g.drawLine(120+p.x,120+p.y,120+q.x,120+q.y,0x49cd);
        g.drawCircle(120+p.x,120+p.y,radius,k%2?0x622d:0x322c);
        g.drawPixel(120+p.x,120+p.y,edge);
      }
    }
    int fx=120+food.x,fy=120+food.y;
    g.drawCircle(fx,fy,11+int(2*sinf(4*t)),0xff88);
    g.fillCircle(fx,fy,7,inks[(score+7)%8]);g.fillCircle(fx-2,fy-2,2,0xffff);
    g.fillTriangle(fx,fy-6,fx+3,fy-11,fx+8,fy-10,0x87e9);
    float fade=state==Return?fmaxf(0,1-age):1;
    for(int i=count-1;i>=0;i--){
      Point p=chain[i]*fade;
      int r=6-int(4.f*i/count);
      g.fillCircle(120+p.x,120+p.y,r+1,0x0968);
      g.fillCircle(120+p.x,120+p.y,r,inks[(i/6+score)%8]);
      if(i%2==0)g.fillCircle(120+p.x,118+p.y,1,0xfffa);
    }
    Point h=chain[0]*fade,a=direction(angle),s={-a.y,a.x};
    g.fillCircle(120+h.x,120+h.y,9,0x67f3);
    for(int dir=-1;dir<=1;dir+=2){
      Point eye=h+s*(dir*4.f)+a*3;
      g.fillCircle(120+eye.x,120+eye.y,3,0xff89);
      g.fillCircle(120+eye.x,120+eye.y,1,0x1085);
    }
    g.setTextSize(1);g.setTextColor(0xffff);
    if(state==Ring){g.setCursor(78,150);g.print("Pull head inward");}
    else if(state==Return){g.setCursor(90,135);g.print("Best ");g.print(best);}
    else {g.setCursor(99,15);g.print("Fruit ");g.print(score);}
  }
};
