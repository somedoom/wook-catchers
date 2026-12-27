// Capture the browser's live Show me flight. Pipe stdout to a 30 Hz RGBA
// encoder. The CSV on stderr records all 60 Hz controls including lifts.
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
const base=new URL('../../../../dist/',import.meta.url)
const source=readFileSync(new URL('encore-gestures.js',base),'utf8')
const {exampleTouch}=await import('data:text/javascript,'+encodeURIComponent(source))
const bytes=readFileSync(new URL('nightshift.wasm',base))
const {instance}=await WebAssembly.instantiate(bytes,{math:Math})
const engine=instance.exports
engine.__wasm_call_ctors()
let x=120,y=120
console.error('step,time_s,x,y,pressed')
const scale=Number(process.argv[2]||3)
if(![1,2,3].includes(scale))throw Error('Choose 1, 2 or 3')
const size=(240*scale)**2
// A second pass keeps control beyond 15 seconds for continuous projection.
const seconds=Number(process.argv[3]||15)
if(!Number.isInteger(seconds)||seconds<1||seconds>60)throw Error('Use 1–60 seconds')
for(let i=0;i<seconds*60;i++){
 const t=i/60,pt=exampleTouch('nightshift',t,engine)
 if(pt)[x,y]=pt
 const input=[Math.floor(t*1000),i===0?0:1/60,x,y,+!!pt,0,0,0]
 engine.advance(...input)
 console.error([i,t.toFixed(5),x,y,+!!pt].join(','))
 if(i%2)continue
 const p=engine.render(scale)
 const buf=Buffer.allocUnsafe(size*4)
 if(scale===1){
  const rgb=new Uint16Array(engine.memory.buffer,p,size)
  for(let j=0;j<size;j++){
   const v=rgb[j],r=v>>11,g=v>>5&63,b=v&31
   buf[4*j]=r<<3|r>>2;buf[4*j+1]=g<<2|g>>4;buf[4*j+2]=b<<3|b>>2
   buf[4*j+3]=255
  }
 }else buf.set(new Uint8Array(engine.memory.buffer,p,size*4))
 if(!process.stdout.write(buf))await once(process.stdout,'drain')
}
