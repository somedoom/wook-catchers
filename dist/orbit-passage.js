// Reproject all 3,400 spiral grains and all 1,450 warp stars on the GPU.
// Each layer is drawn at its original point in the stack, on either side of
// the nested departure and live arrival. The 2D path is always available.
const passageLight=(()=>{
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=720
 let gl,program,buffer,previous,failed=false,origin,camera,travel,mode
 let grainCount,starCount
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();program=buffer=previous=null;failed=true
 })
 canvas.addEventListener('webglcontextrestored',()=>{failed=false})
 function initialize(){
  if(failed)return false
  if(program)return !gl.isContextLost()
  gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false})
  if(!gl){failed=true;return false}
  const pair=gl.createProgram()
  function shader(type,source){
   const part=gl.createShader(type)
   gl.shaderSource(part,source);gl.compileShader(part)
   if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(part))
   gl.attachShader(pair,part);gl.deleteShader(part)
  }
  shader(gl.VERTEX_SHADER,`
   precision highp float;
   attribute vec4 point;
   attribute vec4 detail;
   uniform vec4 origin,camera,travel;
   uniform bool moving;
   varying vec4 trace;
   varying vec4 tint;
   vec2 turn(vec2 p,vec2 cs){
    return vec2(dot(p,vec2(cs.x,-cs.y)),dot(p,cs.yx));
   }
   vec3 pigment(float h,float floorLight){
    vec3 band=abs(fract(h+vec3(0.,.667,.333))*6.-3.);
    return mix(vec3(floorLight),vec3(1.),clamp(band-1.,0.,1.));
   }
   void main(){
    gl_Position=vec4(3.,3.,0.,1.);
    gl_PointSize=1.;
    tint=vec4(0.);
    trace=vec4(0.);
    if(!moving){
     float z=1.+travel.x*point.z-travel.y;
     if(z<.02)return;
     float scale=camera.z/z;
     vec2 p=point.xy*scale;
     if(dot(p,p)>32400.)return;
     p=turn(p,camera.xy);p.y*=camera.w;
     p=origin.xy+turn(p,origin.zw);
     gl_Position=vec4((p-120.)*vec2(1./120.,-1./120.),0.,1.);
     float r=clamp(scale*.004*point.w,.2,2.2)*1.74;
     trace.x=r;gl_PointSize=2.*r+1.25;
     tint=vec4(pigment(detail.x,.638),detail.y*travel.z);
    }else{
     float z=point.z-travel.x;
     if(z<.03||z>4.8)return;
     vec2 p=turn(point.xy,origin.zw)/z;
     float radius=length(p);
     if(radius>182.)return;
     float segment=radius*(1.-z/(z+.23*travel.y));
     float width=clamp(point.w/z,.19,1.8);
     float margin=width>1.06?width*5.7:width+.38;
     vec2 dir=p/radius;
     vec2 uv=vec2((detail.z-1.)*.5*segment,0.)+detail.zw*margin;
     vec2 position=origin.xy+p+dir*uv.x+vec2(-dir.y,dir.x)*uv.y;
     gl_Position=vec4((position-120.)*vec2(1./120.,-1./120.),0.,1.);
     float alpha=travel.z*smoothstep(0.,2.,4.8-z)*min(1.,.85/z+.22);
     tint=vec4(pigment(detail.x,.46),alpha);
     trace=vec4(uv,segment,width);
    }
   }`)
  shader(gl.FRAGMENT_SHADER,`
   precision highp float;
   uniform bool moving;
   varying vec4 trace;
   varying vec4 tint;
   void main(){
    float alpha=tint.a;
    vec3 color=tint.rgb;
    if(!moving){
     float r=trace.x,d=length(gl_PointCoord-.5)*(2.*r+1.25);
     alpha*=clamp(r+.5-d,0.,1.)*min(1.,r*1.92);
    }else{
     float w=trace.w;
     float d=length(trace.xy-vec2(clamp(trace.x,-trace.z,0.),0.));
     float edge=clamp((w*.5-d)*3.+.5,0.,1.);
     if(w>.57){
      float tip=length(trace.xy);
      color*=edge;
      color+=vec3(clamp((w*.78-tip)*3.+.5,0.,1.));
      if(w>1.06)color+=tint.rgb*max(0.,1.-tip/(5.7*w))*.77;
     }else color*=edge;
    }
    // The canvas is added onto the scene. An opaque backing avoids a
    // premultiplication round trip on bright overlapping streaks.
    gl_FragColor=vec4(color*alpha,1.);
   }`)
  gl.linkProgram(pair)
  if(!gl.getProgramParameter(pair,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pair))
  gl.useProgram(pair)
  buffer=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  for(const [name,offset] of [['point',0],['detail',16]]){
   const id=gl.getAttribLocation(pair,name)
   gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,4,gl.FLOAT,false,32,offset)
  }
  origin=gl.getUniformLocation(pair,'origin');camera=gl.getUniformLocation(pair,'camera')
  travel=gl.getUniformLocation(pair,'travel');mode=gl.getUniformLocation(pair,'moving')
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
  program=pair
  return true
 }
 function bind(trip){
  if(!initialize())return false
  if(previous===trip.field)return true
  const grains=trip.grains||[],stars=trip.field
  grainCount=grains.length;starCount=stars.length*6
  const data=new Float32Array(8*(grainCount+starCount))
  let i=0
  function vertex(p,x,y){
   data[i++]=p.x;data[i++]=p.y;data[i++]=p.z;data[i++]=p.r
   data[i++]=p.h/360;data[i++]=p.alpha??1;data[i++]=x;data[i++]=y
  }
  for(const p of grains)vertex(p,0,0)
  for(const p of stars){
   vertex(p,-1,-1);vertex(p,1,-1);vertex(p,1,1)
   vertex(p,-1,-1);vertex(p,1,1);vertex(p,-1,1)
  }
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
  previous=trip.field
  return true
 }
 function draw(c,trip,moving,x,y,angle,u,v,alpha,az=0,scale=1,aspect=1){
  if(alpha<.00001)return true
  try{
   if(!bind(trip))return false
   gl.clear(gl.COLOR_BUFFER_BIT)
   gl.uniform1i(mode,moving?1:0)
   gl.uniform4f(origin,x,y,Math.cos(angle),Math.sin(angle))
   gl.uniform4f(camera,Math.cos(az),Math.sin(az),scale,aspect)
   gl.uniform4f(travel,u,v,alpha,0)
   if(moving)gl.drawArrays(gl.TRIANGLES,grainCount,starCount)
   else gl.drawArrays(gl.POINTS,0,grainCount)
   if(gl.isContextLost())return false
   c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.drawImage(canvas,0,0);c.restore()
   return true
  }catch(error){
   console.warn('Orbit passage switched to 2D',error)
   failed=true
   return false
  }
 }
 function prime(){
  try{initialize()}
  catch(error){failed=true;console.warn('Orbit passage switched to 2D',error)}
 }
 function release(){previous=null}
 return {draw,prime,release}
})()
