#include "Ocean.h"
#include <cstdio>
#include <cstring>
#include <cmath>
#include <cstdlib>
#include <cassert>
int main(int argc,char** argv){
  static Ocean o;static uint16_t px[57600];
  Preset p;p.seed=argc>1?atoi(argv[1]):0x7148;
  o.configure(p);
  assert(o.outerOffset[36]==Ocean::outerNodes);
  int x,y,down,frame=0;
  Point previousTip[8]={};
  while(scanf("%d %d %d",&x,&y,&down)==3){
    if(down)o.touch(x,y);else o.release();
    o.draw(px,1/30.f);
    for(int i=0;i<36;i++){
      auto delta=o.thread[i][0]-o.edge[i*2];
      assert(delta.length()==0);
      for(int j=0;j<=o.physicsSpans(i);j++){
        const auto point=o.outerPoints(i)[j];
        assert(std::isfinite(point.x)&&std::isfinite(point.y)&&std::isfinite(point.z));
      }
    }
    for(int i=0;i<8;i++){
      const float row=((i%2?14:11)+(i/2)%2)/3.5f;
      const int span=int(row);
      const auto tissue=o.sheet(i/2,span+1,row-span);
      const Point delta=o.thread[40+i][0]-tissue.centre;
      const float width2=o.dot(tissue.halfWidth,tissue.halfWidth);
      const float across=o.limit(o.dot(delta,tissue.halfWidth)/fmaxf(.001f,width2),-1,1);
      assert((delta-tissue.halfWidth*across).length()<.001f);
      // Confirm that the sharp shift cannot happen on-screen. A tip
      // wholly outside the viewport can follow its physical position.
      const Point tip=o.thread[40+i][o.segments(40+i)];
      const Point centre={120,120};
      if(frame>0 && (tip-centre).length()<120 && (previousTip[i]-centre).length()<120)
        assert((tip-previousTip[i]).length()<=o.scale*.23f);
      previousTip[i]=tip;
    }
    for(int i=0;i<48;i++){
      assert(o.segments(i)<32);
      for(int k=0;k<=o.segments(i);k++){
        Point p=o.thread[i][k];
        assert(isfinite(p.x)&&isfinite(p.y));
      }
    }
    for(int arm=0;arm<4;arm++){
      const auto &cloth=o.ribbon[arm];
      const auto root=o.ribbonNode(arm,0,2);
      assert((o.thread[36+arm][0]-o.displayPoint(root)).length()<.001f);
      for(int row=0;row<Ocean::ribbonRows;row++){
        for(int col=0;col<Ocean::ribbonCols;col++){
          const auto p=o.ribbonNode(arm,row,col);
          const auto speed=cloth.speed[row*Ocean::ribbonCols+col];
          assert(std::isfinite(p.x)&&std::isfinite(p.y)&&std::isfinite(p.z));
          assert(std::isfinite(speed.length()));
        }
        if(row>=9){
          const auto closeness=o.ribbonNode(arm,row,2)-o.waterCenter;
          const float depth=closeness.dot(o.waterDown);
          const float outside=fmaxf(0,(closeness-o.waterDown*depth).length()-fmaxf(1.79f,o.waterRadius));
          const float floor=o.waterRim+.11f-3*outside*outside/(outside+.32f);
          assert(depth>=floor-.001f);
        }
      }
    }

    // This replay reaches the reported collar pose at frame 55.
    // Keep the soft attachments readable and guard against the old
    // row-spanning highlight where their edges used to pile up.
    if(argc>2 && frame==55 && !strcmp(argv[2],"swerve")){
      int longest=0,warm=0;
      for(int y=92;y<114;y++){
        int run=0;
        for(int x=116;x<146;x++){
          const uint16_t pixel=px[y*240+x];
          const int warmth=int(pixel>>11)-int(pixel&31);
          if(warmth>=1)warm++;
          run=warmth>=2?run+1:0;
          if(run>longest)longest=run;
        }
      }
      assert(warm>=8 && longest<=10);
    }
    ++frame;
    fprintf(stderr,"%.7f %.7f %.7f %.7f %.7f %.7f %.7f %.7f %.7f %.7f %.7f %.7f\n",o.pos.x,o.pos.y,o.vel.x,o.vel.y,o.heading,o.roll,o.rate,o.spinPitch,o.spinLight,o.depth,o.swim,o.period);
    for(auto &a:o.thread)for(auto v:a)assert(isfinite(v.x)&&isfinite(v.y));

  }
}
