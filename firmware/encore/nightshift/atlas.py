#!/usr/bin/env python3
"""Bake the distant skyline and the racer paint into 565 texture memory."""
from pathlib import Path
import random
import numpy as np
from PIL import Image, ImageDraw
import argparse
from wyrm import dragon,collar,talon,plume

rng = random.Random(3404)
r = rng.random
def grad(y, stops):
    return np.stack([np.interp(y, [p[0] for p in stops], [p[c] for p in stops]) for c in (1,2,3)], axis=-1)
def plasma(height, width, levels):
    a = np.zeros((height,width))
    for w,h,s in levels:
        x = np.linspace(0,w-1,width)
        y = np.linspace(0,h-1,height)
        b = np.array([[r()-.5 for i in range(w)] for j in range(h)])
        field = [np.interp(x,range(w),row) for row in b]
        a += s*np.array([np.interp(y,range(h),col) for col in np.transpose(field)]).T
    return a
def glow(img,X,Y,cx,cy,sx,sy,col):
    energy = np.exp(-((X-cx)/sx)**2 - ((Y-cy)/sy)**2)
    img += energy[...,None]*col
def sky(theme):
    H,W = 244,576
    Y,X = np.indices((H,W),dtype=float)/2
    X -= 144
    a = grad(Y, [(-1,5,3,24),(27,19,7,59),(68,72,21,108),(100,247,72,128),(122,255,173,133)])
    glow(a,X,Y,-83,72,58,47,(-41,24,108))
    glow(a,X,Y,98,79,48,35,(-41,26,73))
    cloud = plasma(H,W,[(8,27,1),(20,48,.48),(55,88,.27),(150,120,.11)])
    a += (cloud[...,None]*[55,21,59])*np.minimum(1,Y[...,None]/34)
    cx,cy = 5,61
    R=np.hypot(X-cx,Y-cy)
    glow(a,X,Y,cx,cy,57,52,(168,24,27))
    glow(a,X,Y,cx,cy,44,44,(70,44,28))
    for i in range(525):
        x,y = rng.randrange(W),rng.randrange(H-40)
        if r()<y/H: continue
        a[y,x]+= (r()**2)*np.array([205,204,248])
        if r()<.05:
            glow(a,X,Y,x/2-144,y/2,1.8,1.6,(30,24,88))
            a[max(y-2,0):y+3,x]+=45
            a[y,max(x-2,0):x+3]+=45
    a += np.exp(-abs(R[...,None]-29)*.21)*[75,32,26]
    sun=grad(Y,[(28,255,253,205),(51,255,208,104),(68,255,120,53),(91,255,34,74)])
    sun += (r()-.4)*6 + plasma(H,W,[(38,40,1),(275,110,.5)])[...,None]*[0,9,8]
    a[R<=29]=sun[R<=29]
    # Broken vapour filaments drifting across the solar disc.
    for i in range(47):
        x,y = (r()-.5)*180,34+r()*62
        w = r()**2*28+2
        st = np.clip((1-abs((X-x)/w)**3-abs((Y-y+cloud*.65)/(.25+r()**2*1.8))),0,1)
        a += st[...,None]*(-60,-54,-43)
    for y,w in [(58,.5),(66,.5),(72,1),(78,1.5),(83,2)]:
        a[(Y>=y)&(Y<y+w)&(R<=29)]*=[1,.62,.75]
    if theme==1:
        # Equatorial orbital ring and the shadow of an ocean moon.
        a = grad(Y, [(0,3,4,19),(28,6,24,51),(66,4,113,157),(120,54,191,213)])
        a += cloud[...,None]*[18,36,57]
        d = np.hypot(X+9,Y-56)
        glow(a,X,Y,-9,56,41,34,(41,158,151))
        eclipse = grad(Y,[(17,4,8,41),(49,10,6,42),(91,34,4,85)])
        eclipse+=cloud[...,None]*[11,6,24]
        a[d<24]=eclipse[d<24]
        a+=np.exp(-abs(d-24)[...,None]*.65)*[67,149,142]
        ang=(Y-56)+.27*(X+9)
        ring=np.hypot(X+9,ang*7)
        for k in [36,39,40,44,47,54]:
            a+=np.where(((d>24)|(ang>0))[...,None],np.exp(-abs(ring-k)[...,None]*.35)*[62,56,93],0)
    if theme==2:
        # Storm glow and curtains of charged violet air.
        a=grad(Y, [(0,6,3,21),(30,23,5,58),(57,57,13,108),(116,159,56,175)])
        a+=cloud[...,None]*[37,28,72]
        curl=np.sin(.055*X+1.8)*9+6*np.sin(.036*X+2)
        for h in [47,62]:
            energy=np.exp(-abs(Y-h-curl)*np.where(Y<h+curl,.045,.42))
            energy*=.33+np.abs(np.sin(X*1.62-.045*Y))*.23
            a+=energy[...,None]*[2,190,144]
        for x,y,radius in [(-25,26,6),(13,57,15)]:
            d=np.hypot(X-x,Y-y)
            glow(a,X,Y,x,y,radius*1.9,radius*1.9,(120,45,104))
            a[d<radius]=[242,173,212]
            inner=(d<radius)&(np.hypot(X-x+radius*.4,Y-y-radius*.2)<radius)
            a[inner]=[60,25,97]
    if theme==3:
        # Copper smog over the furnace quarter.
        a=grad(Y,[(0,11,4,19),(31,45,12,37),(75,143,33,50),(110,255,106,48)])
        a+=cloud[...,None]*[99,48,35]
        glow(a,X,Y,-9,99,47,56,(138,73,22))
        for k in range(3):
            d=np.hypot(X-12,Y-87)
            ring=np.exp(-np.abs(d-35+k*3)*1.4)
            a+=ring[...,None]*[126,61,20]
    if theme:
        for i in range(610):
            x,y=rng.randrange(W),rng.randrange(165)
            a[y,x]+=(r()**3)*np.array([186,178,200])
    # Bands of distant mountains and a floodlit, layered city.
    for k in range(3):
        hills=plasma(1,W,[(9,2,15),(32,2,4),(95,2,1.8)])
        a[Y>96+5*k+hills-abs(X)*.23] = [172-18*k,46-3*k,114+3*k]
    for k in range(4):
        x=0
        while x<W:
            w=rng.randrange(3+2*k,11+4*k)
            u=(x+w*.5)/2-144
            h=(r()**1.7*(12+abs(u)*.34)+8+7*abs(u)/100)+3*k
            y=int(H-2*h+5*k)
            if abs(u)<15: y=max(y,205+5*k)
            col = np.array([164-39*k,42-10*k,126-20*k],float)+(r()-.5)*13
            a[y:, x:x+w]=col
            z=int(x+w*.74)
            a[y:,z:x+w]=col+[11,-2,-8]
            a[y:y+1,x:x+w]=col+[37,9,8]
            if r()>.4: a[y-3:y,x+2:z-1]=col
            if r()>.5:
                top = y-rng.randrange(4,22)
                a[top:y,z:z+1]=col
                a[top,z:z+1]=[248,107,120]
            if r()>.4:
                a[y+4:y+18,x+2:x+3]=[255,50,113] if r()>.3 else [61,208,255]
            for v in range(y+3,H-3,rng.randrange(3,6)):
                for j in range(x+1,x+w-1,3):
                    if r()<.38: a[v,j:j+2] += ([123,49,21] if r()>.48 else [43,51,95])
            x+=w+rng.randrange(0,4)
    # Paired orbital lift towers rise above the horizon.
    for i,u in enumerate((-27,37)):
        x = int((u+144)*2)
        y = 105+25*i
        ink = [54,17,87]
        a[y:,x-2:x+2]=ink
        a[y-24:y,x:x+1]=ink
        a[y+16:,x-6:x+6]=ink
        for v,ww in [(y+3,4),(y+10,6),(y+16,9),(y+30,7)]:
            a[v:v+3,x-ww:x+ww]=ink
            a[v:v+1,x-ww:x-ww+3]=[247,80,124]
        a[y+17:,x+3:x+4]=[246,61,117]
        a[y+17::6,x-4:x+1]=[170,52,132]
        a[y-24:y-22,x:x+1]=[245,213,144]
    glow(a,X,Y,0,122,92,17,(41,8,69))
    glow(a,X,Y,0,120,25,12,(213,72,68))
    glow(a,X,Y,2,122,9,7,(96,164,74))
    if theme==1:
        a*=1+np.clip((Y[...,None]-77)/22,0,1)*[-.5,-.1,.27]
    if theme==2:
        glow(a,X,Y,0,114,31,7,(0,105,126))
    if theme==3:
        a*=1+np.clip((Y[...,None]-72)/20,0,1)*[.17,-.04,-.32]
        for x,y,wide in [(260,100,6),(340,137,9),(282,82,11),(360,98,6),(222,147,14),(304,117,9)]:
            a[y:,x-wide:x+wide]=[38,9,37]
            a[y:,x-wide:x-wide+2]=[226,82,47]
            a[y:y+5,x-wide-1:x+wide+1]=[11,6,25]
            a[y+1:y+2,x-wide+1:x+wide]=[246,167,77]
            for j in range(8):
                glow(a,X,Y,x*.5-144-j*.33,y*.5-j*3,2+j*1.7,6+j,(-8,0,3))
    return a
def skybox():
    # Overlap adjacent horizons by 48 degrees. The palette for each
    # band of eight scanlines is shared around the entire 360-degree arc.
    tiles=[sky(i) for i in range(4)]
    full=np.zeros((244,1408,3))
    weight=np.zeros((1,1408,1))
    for i,tile in enumerate(tiles):
        for u in range(576):
            x=(176+i*352+u-288)%1408
            w=min(1,max(0,(224-abs(u-288))/96))
            full[:,x]+=w*tile[:,u]
            weight[:,x]+=w
    full=np.clip(full/weight,0,255).astype(np.uint8)
    lut=[]
    planes=[]
    for rect in np.split(full,np.arange(8,244,8),axis=0):
        q=Image.fromarray(rect).quantize(colors=256)
        planes.append(np.asarray(q))
        lut.extend((q.getpalette()+[0]*768)[:768])
    ink=np.array(lut).reshape(-1,3)
    indices=np.concatenate(planes,axis=0).reshape(-1,32)
    lines=['  '+','.join(str(k) for k in line)+',' for line in indices]
    return fmt('tones',ink)+'static const uint8_t haze[] = {\n'+'\n'.join(lines)+'\n};\n'
def cog(a,x,y,rad,teeth):
    Y,X=np.indices(a.shape[:2])
    ang=np.arctan2(Y-y,X-x)
    d=np.hypot(Y-y,X-x)/rad
    tooth=(d<1)&(d>.77)&(np.cos(ang*teeth)>.02)
    metal=tooth|((d<.87)&(d>.65))|((d<.74)&(np.cos(ang*6+.44)>.75))|(d<.29)
    shine=(.54+.25*np.cos(ang-4)+.17*np.sin(d*23))[...,None]
    a[metal]=(shine*[255,140,47]+[5,1,16])[metal]
    a[(d<.84)&(d>.79)]=[255,191,94]
    a[d<.16]=[7,16,25]
    a[d<.09]=[122,251,255]
def brass(i):
    Y,X=np.indices((128,64))
    a=np.zeros((128,64,3),float)+[11,6,23]
    for y in range(2,126,11):
        for x in range(2,63,6):
            a[y:y+8,x:x+4]=np.array([243,113,42] if i&1 else [62,99,141])*(r()**3+.09)+[12,7,21]
            a[y+3:y+4,x:x+4]*=.3
    for x in ([3,16,40,57,61] if i&1 else [4,8,48,57]):
        a[:,x-2:x+3]*=.1
        a[:,x-1]=[67,23,28]
        a[:,x]=[169,65,28]
        a[:,x+1]=[244,156,57]
        for k in range(0,128,23):
            a[k:k+2,x-2:x+3]=[87,51,37]
            a[k,x-1:x+1]=[248,164,77]
    for y in [6,87,119]:
        a[y-1:y+6]=[19,7,27]
        a[y]=[151,75,34]
        a[y+1]=[248,141,65]
        a[y+2]=[85,34,32]
        a[y+4,1::5]=[222,113,56]
    if i==0 or i==3:
        for x,y,rad,n in [(24,36,19,16),(48,52,12,10),(23,70,13,11),(45,104,11,12)]:
            glow(a,X,Y,x,y,rad,rad,(72,39,3))
            a[np.hypot(X-x,Y-y)<rad]=[33,6,19]
            cog(a,x,y,rad,n)
    if i==1:
        for y in [27,53,81]:
            glow(a,X,Y,29,y,17,19,(219,47,3))
            a[np.hypot((X-29)*1.4,Y-y)<9]=[255,105,27]
            a[np.hypot((X-29)*1.7,Y-y)<6]=[255,227,130]
            for j in (-8,-4,0,4,8): a[y+j,24:35]*=.58
    if i==2:
        glow(a,X,Y,28,47,22,31,(5,127,149))
        a[11:86,23:33]=[4,34,51]
        for j in range(6): a[13+j*12:22+j*12,25:31]=[29,226,230]
        a[11:86,20:22]=[16,179,226]
        a[11:86,34:36]=[16,179,226]
    return a
def gear():
    a=np.zeros((96,96,3),float)
    cog(a,48,48,47,18)
    return a
def facade(i):
    H,W=128,64
    Y,X=np.indices((H,W))
    neon,secondary = [((0,185,248),(255,30,113)),((255,22,117),(74,101,245)),((107,45,255),(2,224,255)),((10,200,235),(215,26,197))][i]
    c=np.array(neon,float)
    a=np.zeros((H,W,3),float)+([6,3,21] if i&1 else [3,6,25])
    for y in range(2,H,6 if i%2 else 5):
        for x in range(2,W,5 if i%2 else 4):
            if r()>.18:
                a[y:y+3,x:x+3]=np.array(secondary if r()>.71 else neon)*(.035+.87*r()**6) + [2,4,19]
    for x in (1,W-2,24,45): a[:,x:x+1]*=.22
    for y in (17,42,92): a[y:y+2]*=.27
    for x in (2,62):
        a[:,x]=c*.7
        glow(a,X,Y,x,55,4,115,c*.32)
    # Distinct backlit vertical wayfinding signs.
    j,k = (14,26) if i%2 else (39,13)
    glow(a,X,Y,j,k+21,13,35,c*.66)
    a[k:k+51,j-7:j+8]=c
    a[k+1:k+50,j-6:j+7]=c*.28+[9,3,28]
    for v in range(k+4,k+47,11):
        for u in range(4):
            t=v+u*2
            x=j+rng.randrange(-4,1)
            a[t:t+1,x:j+4]=np.array([154,141,143])+c*.9
            x=j+rng.randrange(-3,4)
            a[t:t+4,x:x+1]=np.array([205,154,195])+c*.7
    return a
def tram():
    a=Image.new('RGB',(96,30))
    d=ImageDraw.Draw(a)
    d.polygon([(0,21),(8,6),(62,4),(90,11),(95,18),(91,23),(13,25)],'#17102f')
    d.polygon([(7,11),(18,4),(61,3),(86,11),(70,8),(20,8)],'#eb9040')
    d.polygon([(4,16),(12,10),(74,9),(94,15)],'#177492')
    d.polygon([(66,16),(78,10),(90,12),(94,16)],'#a6ffff')
    for x in range(12,68,7):
        d.rectangle([x,11,x+4,15],fill='#18ffd0')
    d.rectangle([5,17,91,17],fill='#f65f45')
    d.rectangle([6,18,15,21],fill='#ff2450')
    d.rectangle([12,22,86,23],fill='#784467')
    for x in (16,67):
        d.ellipse([x,21,x+14,27],fill='#051534')
        d.rectangle([x,24,x+11,25],fill='#39cfea')
    return np.array(a,dtype=float)
def airship():
    a=Image.new('RGB',(160,56))
    d=ImageDraw.Draw(a)
    for y in [2,37]:
        d.polygon([(0,y),(19,y+4),(36,24),(17,29)],fill='#49172f')
        d.line([(0,y),(19,y+4),(36,24)],fill='#fd8141',width=2)
    d.rectangle([44,30,105,47],fill='#120f2d')
    d.rounded_rectangle([37,38,116,51],radius=6,fill='#411530')
    for x in range(46,113,6):
        d.rectangle([x,44,x+2,46],fill='#ffc464')
    d.ellipse([13,2,156,43],fill='#251327')
    d.ellipse([13,6,156,38],fill='#401633')
    d.ellipse([13,11,156,31],fill='#863034')
    d.ellipse([13,17,156,28],fill='#bb4c2e')
    d.line([(21,13),(46,6),(80,3),(107,4),(143,11)],fill='#ee783e',width=2)
    d.line([(23,32),(53,38),(98,41),(143,34)],fill='#db592e')
    for x in range(25,150,17):
        y=int(21*np.sqrt(max(0,1-((x-85)/71)**2)))
        d.line([(x,22-y),(x-4,19),(x,22+y)],fill='#1a1027',width=3)
        d.line([(x+1,22-y),(x-3,19),(x+1,22+y)],fill='#f08233')
        d.ellipse([x,20,x+2,22],fill='#faf084')
    d.ellipse([145,18,158,26],fill='#31172f')
    d.line([(153,22),(159,22)],fill='#f6ffff',width=2)
    d.rectangle([61,51,69,53],fill='#1bd6d6')
    return np.asarray(a,dtype=float)
def race():
    im=Image.new('RGB',(160,76))
    d=ImageDraw.Draw(im)
    def half(p,c):
        for s in (1,-1):
            d.polygon([(80+s*x,y) for x,y in p],fill=c)
    half([(0,7),(16,10),(28,26),(48,28),(69,12),(76,33),(66,54),(33,59),(27,68),(0,65)],'#030421')
    half([(0,8),(15,11),(25,27),(0,23)],'#7358bf')
    half([(0,10),(14,13),(22,24),(0,21)],'#04133a')
    half([(0,11),(11,13),(18,18),(0,15)],'#0f57a6')
    half([(0,6),(16,9),(19,14),(13,11),(0,9)],'#ff9ad3')
    half([(25,24),(48,25),(69,12),(52,30),(23,29),(0,26),(0,23)],'#6965af')
    half([(40,33),(70,14),(74,34),(59,44),(24,44)],'#28206b')
    half([(26,31),(49,28),(68,14),(58,28),(46,36)],'#2f56a5')
    half([(69,12),(68,27),(74,33),(76,33)],'#59ecff')
    half([(75,33),(63,46),(53,48),(69,36)],'#277ee6')
    half([(0,29),(17,31),(26,39),(0,41)],'#3d3874')
    half([(0,36),(20,35),(15,45),(0,45)],'#090629')
    half([(66,49),(56,55),(31,58),(25,65),(11,65),(19,54)],'#183366')
    half([(62,52),(51,55),(32,57),(27,61),(31,55)],'#54dbff')
    half([(0,49),(26,45),(21,54),(0,57)],'#7c114e')
    half([(0,50),(22,47),(19,51),(0,53)],'#ff0846')
    half([(0,50),(20,48),(0,51)],'#fff5bc')
    half([(30,42),(58,36),(67,41),(57,54),(28,56),(22,50)],'#060622')
    half([(30,45),(54,39),(63,41),(55,49),(31,54),(23,50)],'#fc165b')
    half([(31,46),(58,41),(54,46),(29,51)],'#ffdfac')
    half([(34,47),(56,42),(51,45),(33,49)],'#fff1ef')
    half([(7,60),(15,58),(14,64),(6,66)],'#06e6ff')
    return np.array(im,dtype=float)
def rgb565(a):
    a=np.clip(a,0,255).astype(np.uint16)
    return (a[...,0]>>3)*2048 | (a[...,1]>>2)*32 | (a[...,2]>>3)
def fmt(name,a):
    bits=rgb565(a)
    lines=['  '+','.join('0x%04x'%k for k in line)+',' for line in bits.reshape(-1,16)]
    return 'static const uint16_t '+name+'[] = {\n'+'\n'.join(lines)+'\n};\n'
def indexed(name,a,bits=4):
    # Preserve every original colour including the transparent entry.
    raw=rgb565(a).ravel()
    palette,codes=np.unique(raw,return_inverse=True)
    if bits not in (4,8) or len(palette)>2**bits or palette[0]!=0:
        raise ValueError(f'{name} must fit in {bits} bits including transparent black')
    if bits==4:
        # Pack adjacent pixels in low, then high nibble order.
        packed=codes[::2]+16*codes[1::2]
        restored=np.column_stack((packed&15,packed>>4)).ravel()
    else:
        packed=restored=codes.astype(np.uint8)
    assert np.array_equal(palette[restored],raw)
    table=','.join('0x%04x'%k for k in palette)
    lines=['  '+','.join(str(k) for k in line)+',' for line in packed.reshape(-1,16)]
    return ('static const uint16_t '+name+'Ink[] = {'+table+'};\n'
            'static const uint8_t '+name+'[] = {\n'+'\n'.join(lines)+'\n};\n')
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    txt='// Generated by nightshift/atlas.py\n#pragma once\n#include <stdint.h>\nnamespace Encore { namespace NightArt {\n'
    txt+=skybox()+fmt('glass',np.concatenate([facade(i) for i in range(4)]+[brass(i) for i in range(4)]))
    txt+=indexed('racer',race(),8)+indexed('gear',gear(),8)
    txt+=indexed('tram',tram())+indexed('airship',airship())
    for paint in (dragon,collar,talon,plume):
        txt+=fmt(paint.__name__,paint())
    txt+='}}\n'
    out=Path(__file__).with_name('Atlas.h')
    if args.check: assert out.read_text()==txt
    else: out.write_text(txt)
if __name__=='__main__': main()
