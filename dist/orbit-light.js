// Seed-independent texture and flare atlas for Orbit Explorer. Terrain, air
// and light move separately. Neither the atlas nor the brush consumes a draw
// from a galaxy's random stream.
const starlight=(()=>{
 const {floor,PI}=Math
 const N=256
 let cells
 function atmosphere(gl){
  if(!cells){
   cells=new Uint8Array(N*N*4)
   const grid=new Float32Array(N*N)
   let state=69841
   // Each octave wraps in longitude and latitude. Distinct chambers of
   // the nebula can sample independent fields in the same texture.
   for(let i=0;i<grid.length;i++){
    state=state*16807%2147483647
    grid[i]=state/2147483647
   }
   const ease=x=>x*x*(3-2*x)
   function octave(x,y,n,ox,oy){
    let u=x*n/N,v=y*n/N
    const a=floor(u),b=floor(v)
    u=ease(u-a);v=ease(v-b)
    const p=(a+ox)&255,q=(((a+1)&(n-1))+ox)&255
    const j=((b+oy)&255)*256,k=((((b+1)&(n-1))+oy)&255)*256
    return (1-v)*((1-u)*grid[p+j]+u*grid[q+j])+v*((1-u)*grid[p+k]+u*grid[q+k])
   }
   for(let j=0,k=0;j<N;j++)for(let i=0;i<N;i++,k+=4){
    let f=.54*octave(i,j,16,13,19)+.27*octave(i,j,32,102,67)
    let grain=.135*octave(i,j,64,39,101)+.0675*octave(i,j,128,89,121)
    cells[k]=253*(f+grain)
    cells[k+1]=255*octave(i,j,8,56,102)
    cells[k+2]=255*grain/.203
    cells[k+3]=255
   }
  }
  gl.activeTexture(gl.TEXTURE1)
  const weather=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,weather)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,N,N,0,gl.RGBA,gl.UNSIGNED_BYTE,cells)
  gl.activeTexture(gl.TEXTURE0)
  return weather
 }
 // A soft chromatic bloom with two diffraction spikes. Small stars are
 // drawn directly so a parallax plane never loses the finest points.
 const atlas=document.createElement('canvas'),q=atlas.getContext('2d')
 atlas.width=72*18;atlas.height=72
 for(let i=0;i<18;i++){
  let x=72*i+36,h=i*20
  const glow=q.createRadialGradient(x,36,0,x,36,35)
  glow.addColorStop(0,'white')
  glow.addColorStop(.12,'hsl('+h+' 100% 82% / .82)')
  glow.addColorStop(.36,'hsl('+h+' 99% 69% / .22)')
  glow.addColorStop(1,'transparent')
  q.fillStyle=glow;q.fillRect(x-36,0,72,72)
  const blade=q.createLinearGradient(x-32,0,x+32,0)
  blade.addColorStop(0,'transparent');blade.addColorStop(.5,'#ffffef');blade.addColorStop(1,'transparent')
  q.fillStyle=blade
  q.fillRect(x-32,35,64,2)
  q.save();q.translate(x,36);q.rotate(PI/2);q.translate(-x,-36)
  q.fillRect(x-32,35,64,2);q.restore()
 }
 function flare(c,x,y,r,h){
  const i=(floor(h/20+.5)%18+18)%18
  c.drawImage(atlas,72*i,0,72,72,x-r,y-r,2*r,2*r)
 }
 return {atmosphere,flare}
})()
