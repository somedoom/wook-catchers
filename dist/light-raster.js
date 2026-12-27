// One synchronous scratch surface per Studio page. Keep all live geometry
// and colour in JS, passing one complete primitive per call. A recording
// that needs per-piece masks uses the JS brush and its ownership callback.
let raster;
function bridge(kernel){
  const memory=kernel.memory.buffer;
  const rgba=new Uint8ClampedArray(memory,kernel.pixels(),240*240*4);
  const ids=new Uint8Array(memory,kernel.ids(),240*240);
  let target,tags,source,profiles,school;
  const hasSchool=['black','lumen','ribbon','thread','spot','glass','resolve']
    .every(name=>typeof kernel[name]==='function');
  return {
    school(){
      if(!hasSchool)return;
      if(!school){
        // Only the isolated school paints straight to an opaque display.
        // Keep all mixed and recorded layers in the straight-alpha path.
        const image=new ImageData(rgba,240,240);
        school={
          stroke:kernel.thread,cord:kernel.ribbon,dot:kernel.spot,dome:kernel.glass,
          halo(x,y,r,colour,a){
            if(r>0&&a>0){
              a=Math.min(1,a);
              kernel.lumen(x,y,r,colour,a,Math.cbrt(.5/(255*a)));
            }
          },
          display(ctx){
            kernel.resolve();
            ctx.putImageData(image,0,0);
          }
        };
      }
      kernel.black();
      return school;
    },
    lens(out,src,eye,mode,pressure,flash,p){
      const n=p.wave.length,side=p.edge.length;
      if(!profiles){
        source=new Uint8ClampedArray(memory,kernel.source(),rgba.length);
        profiles=new Float32Array(memory,kernel.profiles(),5*n+2*side+p.sectors.length);
        const angles=new Float64Array(memory,kernel.azimuth(),n+1);
        for(let i=0;i<=n;i++)angles[i]=Math.atan(i/n)*n/(Math.PI*2);
        profiles.set(p.wave);profiles.set(p.muscle,n);
        profiles.set(p.crypt,2*n);profiles.set(p.fibre,3*n);
      }
      if(mode===16)profiles.set(p.slit,4*n);
      profiles.set(p.edge,5*n);profiles.set(p.crease,5*n+side);profiles.set(p.sectors,5*n+2*side);
      source.set(src);rgba.fill(0);
      const m=p.mean;
      kernel.lens(mode,eye.x,eye.y,eye.r,eye.hole,eye.width,eye.height,
                  eye.focus??0,pressure,flash,68+.48*m[0],68+.48*m[1],72+.48*m[2]);
      out.set(rgba);
      return true;
    },
    start(pixels,material,pen){
      target=pixels;tags=material;
      rgba.set(pixels);ids.set(material);kernel.use(pen);
    },
    commit(){
      target.set(rgba);tags.set(ids);
      target=tags=null;
    },
    stroke(x,y,ex,ey,w,r,colour,a=1,relief=0,lit=false){
      kernel.stroke(x,y,ex,ey,w,r,colour,a,relief,lit);
    },
    dot(x,y,r,colour,a=1,lit=false){kernel.dot(x,y,r,colour,a,lit);},
    pearl(x,y,r,colour,a=1){kernel.pearl(x,y,r,colour,a);},
    halo(x,y,r,colour,a){
      if(r>0&&a>0){
        a=Math.min(1,a);
        kernel.halo(x,y,r,colour,a,Math.cbrt(.5/(255*a)));
      }
    },
    leaf:kernel.leaf,cord:kernel.cord,dome:kernel.dome
  };
}

export const rasterReady=(async()=>{
  try{
    if(typeof WebAssembly==='undefined')return false;
    const file=await fetch(new URL('./light-raster.wasm',import.meta.url));
    if(!file.ok)return false;
    const {instance}=await WebAssembly.instantiate(await file.arrayBuffer());
    const core=instance.exports;
    if(!core.dome||!core.stroke||!core.cord||!core.leaf||!core.lens)return false;
    raster=bridge(core);
    return true;
  }catch{
    // File previews, restricted browsers and offline caches can all
    // continue to draw the complete scene with the JS implementation.
    return false;
  }
})();

export function beginSchool(){return raster?.school();}

export function beginBrush(fallback,pixels,ids,material,owners){
  const brush=raster&&!owners?raster:fallback;
  brush.start(pixels,ids,material,owners);
  return brush;
}

export function fastLens(out,src,eye,mode,pressure,flash,profiles){
  return raster?.lens(out,src,eye,mode,pressure,flash,profiles);
}
