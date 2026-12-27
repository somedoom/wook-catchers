#include "../Chumbii/Navigation.h"
#include <cassert>
using N=Navigation;

int main(){
  N n;
#if !INCLUDE_CHUMBII
  assert(n.count()==INCLUDE_ORBIT+INCLUDE_OUROBOROS);
  n.saved=1;n.row=N::Saved;n.choose(0);n.choose(0);n.choose(0);
  assert(!n.menu && n.selected==N::Saved);
  return 0;
#endif
  uint32_t t=0xffffff80;
  auto press=[&](unsigned duration){
    n.button(true,t);
    n.button(true,t+26);
    auto a=n.button(true,t+duration-1);
    n.button(false,t+duration);
    auto b=n.button(false,t+duration+26);
    t+=duration+100;
    assert(a==N::None || b==N::None);
    return a==N::None?b:a;
  };
  n.button(true,t);n.button(false,t+12);n.button(false,t+50);t+=60;
  assert(n.menu && n.row==N::Pet);
  for(int i=1;i<N::Saved;i++){press(60);assert(n.row==i);}
  press(549);assert(n.row==N::Pet);
  assert(press(550)==N::Changed && !n.menu);
  assert(press(80)==N::Colour && press(649)==N::Colour);
  assert(press(650)==N::Call && press(1399)==N::Call);
  assert(press(1400)==N::Changed && n.menu);
  assert(n.touch(true,120,190,t)==N::None);
  assert(n.touch(true,120,78,t)==N::None);
  n.touch(false,0,0,t);
  n.saved=3;
  auto tap=[&](int row){
    auto a=n.touch(true,120,n.firstRow()+row*n.step()+15,t);
    n.touch(false,0,0,t);return a;
  };
  tap(N::Saved);assert(n.page==N::Library);
  tap(2);assert(n.page==N::Options && n.slot==2);
  tap(1);assert(n.page==N::Replace);
  tap(0);assert(n.page==N::Options);
  tap(2);assert(n.page==N::Confirm);
  tap(0);assert(n.page==N::Options);
  tap(2);assert(tap(1)==N::Remove);
  tap(0);assert(!n.menu && n.selected==N::Saved && n.slot==2);
  for(int i=1;i<N::Saved;i++){press(80);assert(n.selected==i);}
  for(int i=0;i<3;i++){press(80);assert(n.selected==N::Saved && n.slot==i);}
  press(1500);assert(n.page==N::Library && n.row==2);
  press(80);press(600);assert(n.page==N::Home && n.row==N::Saved);
  press(80);assert(n.row==0);
}
