#pragma once

#include "IrisRaster.h"
#include "LiveFadeRaster.h"
#include "MaterialRaster.h"
#include "PixelMeltRaster.h"

namespace wook {

// A seek cursor owns historical surfaces. Callers share temporary raster
// buffers between the two cursors while a clip seam is reconstructed.
class SceneRaster {
 public:
  void clear() {
    fade_.clear();
    melt_.clear();
    response_.clear();
    generation_=pass_=0;
  }

  void sample(const MaterialReplay& scene,uint32_t bounds,uint32_t birth,Rgba* raw,Rgba* properties) {
    enter(scene);
    if (pass_!=scene.meltPass()) {
      pass_=scene.meltPass();
      MaterialDisplay optics(scene);
      for (int y=0;y<displaySide;++y) {
        auto* paint=raw+y*displaySide;
        auto* profile=properties+y*displaySide;
        optics.materialRow(y,paint);
        optics.responseRow(y,profile);
        for (int x=0;x<displaySide;++x) {
          paint[x]=throughCanvas(paint[x]);
          profile[x]=throughCanvas(profile[x]);
        }
      }
    }
    melt_.sample(raw,bounds,birth);
    response_.sample(properties,bounds,birth);
  }

  void remember(const MaterialReplay* scene,Rgba* buffer,Rgba* scratch) {
    if (!scene) { clear(); return; }
    MaterialDisplay optics(*scene);
    layer(*scene,optics,buffer,scratch);
    fade_.remember(scene->displayFade(),buffer);
  }

  void draw(const MaterialReplay& scene,MaterialDisplay& optics,Rgba* output,Rgba* scratch) {
    layer(scene,optics,output,scratch);
    fade_.blend(scene.displayFade(),output);
  }

  TouchResponse response(const MaterialReplay& scene,MaterialDisplay& optics,Rgba* scratch,
                         MaterialResponseMap& map,bool allowUniform=false) {
    if (scene.mode()==5||scene.mode()==15||scene.mode()==16) {
      auto* plane=iris_.responsePlane();
      iris_.draw(optics,EyeGeometry(scene.eye(),scene.artTime(),scene.mode()),plane,scratch,true);
      map.record([&](int x,int y){return plane[y*displaySide+x];});
    } else if (scene.mode()==9) {
      enter(scene);
      response_.draw(scratch,scene.meltTime(),false);
      map.record([&](int x,int y){return PixelMeltRaster::unpremultiply(scratch[y*displaySide+x]);});
    } else return rasterResponse(optics,scratch,map,allowUniform);
    TouchResponse traits;
    traits.map=&map;
    return traits;
  }

 private:
  void layer(const MaterialReplay& scene,MaterialDisplay& optics,Rgba* output,Rgba* scratch) {
    if (scene.mode()==5||scene.mode()==15||scene.mode()==16) {
      iris_.draw(optics,EyeGeometry(scene.eye(),scene.artTime(),scene.mode()),output,scratch);
    } else if (scene.mode()==9) {
      enter(scene);
      melt_.draw(output,scene.meltTime(),true);
    } else {
      drawRaster(optics,output,scratch);
      return;
    }
    const ColourGrade grade(scene.colour());
    for (int y=0;y<displaySide;++y) for (int x=0;x<displaySide;++x) {
      auto& pixel=output[y*displaySide+x];
      pixel=inDisplay(x,y)?grade.apply(pixel):Rgba{0,0,0,255};
    }
  }

  void enter(const MaterialReplay& scene) {
    if (generation_==scene.meltGeneration()) return;
    melt_.clear();
    response_.clear();
    generation_=scene.meltGeneration();
  }

  LiveFadeRaster fade_;
  IrisRaster iris_;
  PixelMeltRaster melt_,response_;
  uint32_t generation_=0,pass_=0;
};

}  // namespace wook
