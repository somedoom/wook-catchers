// Optical parts for Ouroboros, baked once at display resolution. Both atlases
// are independent of the game seed. All positions, hues and light directions
// still come from the live chain and the rotating rosettes.
const jewels = (() => {
 const {abs,cos,sin,exp,floor,min,max,PI} = Math
 const clamp = x => min(1,max(0,x))
 const bell = x => exp(-x*x)
 function sheet(w,h) {
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  return canvas.getContext('2d')
 }
 // A narrow key light above the spine, cool bounce light below. The three
 // passes put the glint on a different face of each beveled scale.
 const w=56,h=92,steps=72,columns=18
 const coils=sheet(w*columns,h*steps*3/columns)
 const frame=coils.createImageData(coils.canvas.width,coils.canvas.height)
 const pixels=frame.data
 const pigment=new Float32Array(steps*4)
 for(let i=0;i<pigment.length;i++){
  let d=abs((i*2/steps+1)%2-1)
  pigment[i]=.105+.895*clamp(2-3*d)
 }
 for(let light=0;light<3;light++){
  for(let y=0;y<h;y++){
   const v=(y+.5-h/2)/40,b=max(-2,min(2,Math.round(v*2.5)))
   const side=5*v-2*b
   const edge=abs(v)
   const flank=1-edge*edge*.78
   const j=(b*2+steps*2)%steps
   for(let x=0;x<w;x++){
    const u=(x+.5-w/2)/4
    const ridge=u+3.04+2.55*edge-1.17*side*side
    if(edge>1.09||ridge<0||ridge>6.6)continue
    const alpha=clamp(5*ridge)*clamp((1.09-edge)*20)
    // Thin rolled lip, an inlaid vein and a facet that goes dark at each
    // overlap. The outside row carries a fine line of spun gold.
    const bevel=bell((ridge-.62)/.34)
    const facet=bell((ridge-1.87)/1.33)*bell((side+.22)/.73)
    const lacquer=bell((ridge-1.45-.6*side)/.79)*bell((side+.35-.27*light)/.23)
    const sheen=bell((v+.49-.2*light)/.13)
    const gilt=clamp((abs(b)===2?.85:.14)*bevel+bell((edge-.966)/.053))
    const occlusion=.56+.44*clamp(ridge*2-.15)
    const base=occlusion*(.12+flank*(.28+.38*facet-.15*side+.1*light)+.28*bevel)
    const silver=.38*bevel+.62*lacquer*(.54+sheen)+.24*sheen
    const rim=bell((ridge-.6)/.24)*bell((side+.2)/.43)
    const shadow=clamp((edge-1.01)*16)
    const level=(1-shadow)*255
    const metal=gilt*(.64+.33*rim+.16*bevel)
    const shine=(1-gilt)*silver
    const amber=(1-gilt)*base
    const offset=(light*steps/columns*h+y)*frame.width+x
    for(let i=0;i<steps;i++){
     const n=(offset+i%columns*w+floor(i/columns)*h*frame.width)*4
     const hue=steps+i+j
     pixels[n]=level*(pigment[hue]*amber+metal*1.2+shine*.78+rim*.24)+6
     pixels[n+1]=level*(pigment[hue-24]*amber+metal*.89+shine+rim*.17)+6
     pixels[n+2]=level*(pigment[hue+24]*amber+metal*.36+shine*1.07+rim*.32)+19
     pixels[n+3]=255*alpha*(1-.42*shadow)
    }
   }
  }
 }
 coils.putImageData(frame,0,0)
 function joint(c,hue,light,x,y,sx,sy) {
  const n=(floor(hue*.2+.5)%steps+steps)%steps+steps*light
  c.drawImage(coils.canvas,n%columns*w,floor(n/columns)*h,w,h,x-sx*7,y-sy*1.15,14*sx,2.3*sy)
 }

 // Four different settings for the petals, including a clear central window.
 const shapes=['M0 1 Q-.97 .1 0 0 Q.97 .1 0 1Z',
   'M0 1 Q-.6 .4 -.3 .22 L0 0 .3 .22 Q.6 .4 0 1Z',
   'M0 1 L-.37 .46 Q-.52 .16 0 0 Q.52 .16 .37 .46Z',
   'M0 1 C-.06 .66 -.68 .28 0 0 C.68 .28 .06 .66 0 1Z'].map(d=>new Path2D(d))
 const pw=216,ph=272,tones=36,bins=6
 // Separate sheets keep the longest edge under 2048 for mobile GPUs.
 const flowers=shapes.map(()=>sheet(pw*bins,ph*tones/bins))
 let petals
 const inner=new Path2D('M0 .966 Q-.27 .47 0 .13 Q.27 .47 0 .966Z')
 const wire=new Path2D('M0 .91 Q-.14 .47 0 .32 Q.14 .47 0 .91 M0 .82 L0 .38')
 const finial=new Path2D('M0 -.015 L.062 .1 L0 .22 L-.062 .1Z')
 const thread=new Path2D('M0 1 C-.21 .72 -.24 .4 -.39 .36 Q-.13 .33 0 .04 Q.13 .33 .39 .36 C.24 .4 .21 .72 0 1Z')
 const tone=(h,l,a=1)=>'hsla('+h+',96%,'+l+'%,'+a+')'
 const ornate=(path,fill,ink,weight)=>{
  if(fill){petals.fillStyle=fill;petals.fill(path)}
  if(ink){petals.strokeStyle=ink;petals.lineWidth=weight;petals.stroke(path)}
 }
 for(let i=0;i<4*tones;i++){
  petals=flowers[floor(i/tones)]
  petals.lineJoin='round'
  let hue=i%tones*(360/tones)
  const shape=shapes[floor(i/tones)]
  petals.setTransform(188,0,0,246,(i%bins+.5)*pw,floor(i%tones/bins)*ph+13)
  const glass=petals.createLinearGradient(-.24,0,.26,.74)
  glass.addColorStop(0,tone(hue+33,34,.08))
  glass.addColorStop(.21,tone(hue+6,49,.50))
  glass.addColorStop(.4,tone(hue-12,24,.49))
  glass.addColorStop(.53,tone(hue,54,.22))
  glass.addColorStop(.68,tone(hue+23,39,.49))
  glass.addColorStop(.89,tone(hue+42,22,.33))
  glass.addColorStop(1,tone(hue+94,54,.51))
  const gilt=petals.createLinearGradient(-.26,0,.43,.75)
  gilt.addColorStop(0,'#fff9bb')
  gilt.addColorStop(.26,tone(hue+12,73,.89))
  gilt.addColorStop(.49,tone(hue+20,66,.70))
  gilt.addColorStop(.77,'#ffc677')
  gilt.addColorStop(1,tone(hue+100,71,.84))
  ornate(shape,glass,tone(hue+10,62,.18),.043)
  ornate(shape,null,'#190529a9',.018)
  ornate(shape,null,gilt,.0085)
  ornate(thread,null,tone(hue+55,74,.45),.005)
  ornate(inner,tone(hue+26,17,.54),tone(hue+74,70,.83),.007)
  ornate(wire,tone(hue+82,56,.24),'#ffebbd9a',.005)
  ornate(finial,tone(hue+72,36,.87),'#ffc878',.007)
  petals.fillStyle='#fff9d3'
  petals.beginPath();petals.ellipse(-.008,.089,.013,.021,-.27,0,2*PI);petals.fill()
  for(let k=0;k<5;k++){
   petals.fillStyle=k===2?'#fffad3':'#ffe7b799'
   petals.beginPath();petals.arc(0,.46+k*.047,k===2?.013:.006,0,2*PI);petals.fill()
  }
 }
 function petal(c,variant,hue,width,length,r) {
  const m=(floor(hue*(tones/360)+.5)%tones+tones)%tones
  c.drawImage(flowers[variant%4].canvas,m%bins*pw,floor(m/bins)*ph,pw,ph,
    -pw/376*width,-r-13/246*length,width*pw/188,length*ph/246)
 }
 const glow=sheet(36*36,36)
 for(let i=0;i<36;i++){
  const x=18+i*36,g=glow.createRadialGradient(x,18,0,x,18,18)
  g.addColorStop(0,'#ffffef')
  g.addColorStop(.14,tone(10*i,87))
  g.addColorStop(.26,tone(10*i,63,.64))
  g.addColorStop(.74,tone(10*i,49,.09))
  g.addColorStop(1,tone(10*i,49,0))
  glow.fillStyle=g;glow.fillRect(x-18,0,36,36)
 }
 function mote(c,hue,x,y,r) {
  c.drawImage(glow.canvas,(floor(hue/10)%36+36)%36*36,0,36,36,x-r,y-r,r*2,r*2)
 }
 return {joint,petal,mote}
})()
