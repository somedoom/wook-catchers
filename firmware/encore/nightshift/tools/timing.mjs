// CPU work in the standalone WebAssembly renderer. No screen, DOM or frame limiter.
import {readFileSync} from 'node:fs'
const path=process.argv[2]||new URL('../../../../dist/nightshift.wasm',import.meta.url)
const wasm=readFileSync(path)
console.log('pixels,samples,median_cpu_ms,p95_cpu_ms,max_cpu_ms')
for(let scale=1;scale<=3;scale++){
  const {instance}=await WebAssembly.instantiate(wasm,{math:Math})
  const {advance,render,__wasm_call_ctors:init}=instance.exports
  init()
  const times=[]
  for(let frame=0;frame<270;frame++){
    const begin=performance.now()
    advance(frame*1000/60,1/60,frame%130<65?201:44,170,frame%80<52,0,0,0)
    render(scale)
    if(frame>=30)times.push(performance.now()-begin)
  }
  times.sort((a,b)=>a-b)
  console.log([240*scale,times.length,...[120,228,239].map(i=>times[i].toFixed(4))].join(','))
}
