// Optional host check for Studio-generated LOOP1 recordings.
// Compile alongside the same tjpgd.c and tjpgdcnf.h as the test pendant.
// See LIGHTING.md for the command and interpretation of the RGB565 counts.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "tjpgd.h"

#if JD_FORMAT != 1
#error "This check needs TJpg's RGB565 output."
#endif

enum { side=240, area=side*side, samples=3*area, capacity=720 };
static uint32_t workspace[(TJPGD_WORKSPACE_SIZE+3)/4];
static unsigned pixels;
static uint8_t first[samples], last[samples], current[samples];

typedef struct { const uint8_t *p; size_t left; } Memory;
static size_t get(JDEC *decoder, uint8_t *dest, size_t size) {
    Memory *src = decoder->device;
    if (size > src->left) size = src->left;
    if (dest) memcpy(dest,src->p,size);
    src->p += size;
    src->left -= size;
    return size;
}

static int draw(JDEC *decoder, void *image, JRECT *rect) {
    (void)decoder;
    if (rect->right>=side || rect->bottom>=side) return 0;
    const uint16_t *rgb = image;
    for (int y=rect->top; y<=rect->bottom; y++) {
        for (int x=rect->left; x<=rect->right; x++) {
            const int value=*rgb++, i=3*(side*y+x);
            current[i]   = ((value>>11)*255)/31;
            current[i+1] = (((value>>5)&63)*255)/63;
            current[i+2] = ((value&31)*255)/31;
            pixels++;
        }
    }
    return 1;
}

static uint32_t little(const uint8_t *p) {
    return (uint32_t)p[0]|(uint32_t)p[1]<<8|(uint32_t)p[2]<<16|(uint32_t)p[3]<<24;
}
static uint32_t checksum(const uint8_t *data, unsigned length) {
    uint32_t result = UINT32_MAX;
    while (length--) {
        result ^= *data++;
        for (int i=0;i<8;i++) result=(result>>1)^((result&1)?0xedb88320u:0);
    }
    return ~result;
}
static int order(const void *a, const void *b) {
    return *(const int *)a-*(const int *)b;
}
static double median(int *items, int n) {
    if (!n) return 0;
    qsort(items,n,sizeof(*items),order);
    return (items[(n-1)/2]+items[n/2])*.5;
}
static int change(const uint8_t *other) {
    int sum=0;
    for (int i=0;i<samples;i++) sum+=abs((int)other[i]-current[i]);
    return sum;
}

static int check(FILE *source) {
    uint8_t header[11]={0}, payload[32768];
    int n=0;
    if (fread(header,1,10,source)!=10 || header[9]!='\n' ||
        sscanf((char*)header,"LOOP1 %3d",&n)!=1 || n<1 || n>capacity) return 0;
    unsigned bytes=0, largest=0, white=0, bright=0, hues[12]={0}, count=0;
    int saturation[capacity]={0}, motion[capacity]={0};
    double ms=0;
    for (int i=0;i<n;i++) {
        if (fread(header,1,8,source)!=8) return 0;
        const unsigned length=little(header);
        if (length>sizeof(payload) || length<22) return 0;
        bytes+=8+length;
        if (length>largest) largest=length;
        if (bytes>6*1024*1024 || fread(payload,1,length,source)!=length ||
            checksum(payload,length)!=little(header+4) || memcmp(payload+length-4,"WT02",4)) return 0;
        const unsigned map=payload[length-6]+256*payload[length-5];
        if ((map!=3 && map!=4800) || map+22>length) return 0;
        const unsigned imageSize=length-18-map;
        if (memcmp(payload+imageSize-2,"\xff\xd9",2)) return 0;

        // The decoder also receives any WBP1 metadata in the image stream.
        Memory src={payload,imageSize};
        JDEC d={0};
        pixels=0;
        const clock_t start=clock();
        if (jd_prepare(&d,get,workspace,TJPGD_WORKSPACE_SIZE,&src)!=JDR_OK ||
            d.width!=side || d.height!=side || jd_decomp(&d,draw,0)!=JDR_OK || pixels!=area) return 0;
        ms+=(clock()-start)*1000.0/CLOCKS_PER_SEC;
        if (i) motion[i-1]=change(last);
        else memcpy(first,current,samples);
        memcpy(last,current,samples);
        for (int j=0;j<samples;j+=3) {
            const int r=current[j], g=current[j+1], b=current[j+2];
            const int hi=r>g?(r>b?r:b):(g>b?g:b);
            const int lo=r<g?(r<b?r:b):(g<b?g:b);
            if (hi>100) bright++;
            if (lo>180) white++;
            const int diff=hi-lo;
            if (hi<100 || diff*100<hi*36) continue;
            const double d=diff;
            const double turn=hi==r?(g-b)/d:hi==g?2+(b-r)/d:4+(r-g)/d;
            hues[(int)(12.5+2*turn)%12]++;
            saturation[i]++;
            count++;
        }
    }
    if (fgetc(source)!=EOF || ferror(source)) return 0;
    const double factor=count?100.0/count:0;
    printf("  %d frames, %u bytes, max packet %u, %d B scratch, %.3f ms mean host decode\n",
           n,bytes+10,largest,TJPGD_WORKSPACE_SIZE,ms/n);
    printf("  median %.0f saturated pixels, %.3f%% near white\n",
           median(saturation,n),bright?white*100.0/bright:0);
    printf("  cool %.2f%%, fire %.2f%%, yellow %.2f%%, green %.2f%%, purple/pink %.2f%%\n",
           factor*(hues[5]+hues[6]+hues[7]+hues[8]),factor*(hues[0]+hues[1]),
           factor*hues[2],factor*(hues[3]+hues[4]),factor*(hues[9]+hues[10]+hues[11]));
    printf("  median RGB step %.3f, seam %.3f\n",median(motion,n-1)/samples,(double)change(first)/samples);
    return 1;
}

int main(int argc, char **argv) {
    if (argc<2) { fputs("Supply a Studio .pendant.bin recording.\n",stderr); return 1; }
    for (int i=1;i<argc;i++) {
        FILE *file=fopen(argv[i],"rb");
        if (!file) { perror(argv[i]); return 1; }
        puts(argv[i]);
        int ok=check(file);
        fclose(file);
        if (!ok) { fputs("Invalid frame, packet, or decode.\n",stderr); return 2; }
    }
    return 0;
}
