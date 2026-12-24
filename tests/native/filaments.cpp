#include <Ocean.h>
#include <cstdio>
static Ocean pet;
int main(){
    Preset preset;
    preset.seed=0x7148;
    pet.configure(preset);
    int x,y,down;
    while(scanf("%d%d%d",&x,&y,&down)==3){
        if(down)pet.touch(x,y);else pet.release();
        pet.step();
        pet.step();
        printf("%.8f",pet.t);
        for(int i=0;i<48;i++){
            if(i>=36 && i<40)continue;
            const int count=pet.segments(i);
            for(int j=0;j<=8;j++){
                const float s=count*j/8.f;
                const int k=s>=count?count-1:int(s);
                const Point v=pet.thread[i][k]+(pet.thread[i][k+1]-pet.thread[i][k])*(s-k);
                printf(" %.5f %.5f",v.x,v.y);
            }
        }
        puts("");
    }
}
