  const meshes=[jelly.bell.geometryOutside.object,jelly.bell.geometryInside.object,
    jelly.arms.object,jelly.tentacles.object];
  const probes=meshes.map(mesh=>{
    const attrs=mesh.geometry.attributes;
    const count=attrs.position.count;
    const buffers=new Map();
    function read(name) {
      const attr=attrs[name];
      if (!buffers.has(name)) {
        const type=attr.array instanceof Float32Array?'vec4':attr.array instanceof Int32Array?'ivec4':'uvec4';
        const packed=new attr.array.constructor(count*4);
        for (let i=0;i<count;i++)
          packed.set(attr.array.subarray(i*attr.itemSize,(i+1)*attr.itemSize),i*4);
        buffers.set(name,instancedArray(packed,type));
      }
      const p=buffers.get(name).element(instanceIndex);
      return [p.x,p.xy,p.xyz,p][attr.itemSize-1];
    }
    const buffer=instancedArray(count,'vec4');
    const kernel=Fn(()=>buffer.element(instanceIndex).assign(vec4(mesh.material.auditPositions(read),1)))().compute(count);
    return {buffer,kernel};
  });
  function encode(buffer) {
    const u8=new Uint8Array(buffer);
    let s='';
    for(let i=0;i<u8.length;i+=0x4000) s+=String.fromCharCode(...u8.subarray(i,i+0x4000));
    return btoa(s);
  }
  window.audit={
    pose:()=>({phase:jelly.phase,angle:state.angle,roll:state.roll,
      fronds:jelly.arms.fronds.map(f=>[f.stretch,f.bend])}),
    faces:()=>meshes.map(m=>encode(Uint32Array.from(m.geometry.index.array).buffer)),
    surfaces:async()=>{
      Medusa.uniforms.phase.value=jelly.phase;
      const out=[];
      for (const {buffer,kernel} of probes) {
        await renderer.computeAsync(kernel);
        out.push(encode(await renderer.getArrayBufferAsync(buffer.value)));
      }
      return out;
    },
    view:async(yaw,pitch)=>{
      const a=yaw*Math.PI/180,b=pitch*Math.PI/180;
      const q=model.quaternion;
      const target=new THREE.Vector3(0,-1.35,0).applyQuaternion(q).add(model.position);
      camera.position.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))
        .applyQuaternion(q).multiplyScalar(8.15).add(target);
      camera.up.set(-Math.sin(a)*Math.sin(b),Math.cos(b),-Math.cos(a)*Math.sin(b)).applyQuaternion(q);
      camera.lookAt(target);camera.updateMatrixWorld();
      // Three updates the environment and view uniforms on a new frame.
      await post.renderAsync();
      await new Promise(requestAnimationFrame);
      await post.renderAsync();
      await renderer.backend.device.queue.onSubmittedWorkDone();
      return canvas.toDataURL('image/jpeg',.94).split(',')[1];
    }
  };
