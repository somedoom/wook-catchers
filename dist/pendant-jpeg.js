// Baseline 240 px JPEG for illuminated takes. Browser JPEG drops three
// out of four chroma samples, enough to erase the colour of a single fleck.
// Keep all three components at the same resolution and budget each frame
// including its film runs and touch response before sending it to LOOP1.
const S=240,N=S*S,channels=3;
const {cos,sqrt,min,max,round,abs,clz32}=Math;
const order=[];
for(let diagonal=0;diagonal<=14;diagonal++){
  const start=max(0,diagonal-7),end=min(7,diagonal);
  for(let k=start;k<=end;k++){
    const x=diagonal%2?diagonal-k:k;
    order.push(x+(diagonal-x)*8);
  }
}
const basis=Float64Array.from({length:64},(_,i)=>{
  const f=i>>3,x=i&7;
  return f?.5*cos((2*x+1)*f*Math.PI/16):1/sqrt(8);
});

// Form canonical tables from the actual distribution of this frame.
// A final dummy leaf reserves the all-ones padding word. Raise the
// smallest weights if necessary to keep every code within 16 bits.
function book(counts){
  const active=[];
  for(let i=0;i<256;i++)if(counts[i])active.push(i);
  const lengths=new Uint8Array(257),codes=new Uint16Array(256);
  let floor=1;
  do{
    const nodes=active.map(i=>({weight:counts[i]+floor,id:i}));
    nodes.push({weight:1,id:256});
    nodes.sort((a,b)=>b.weight-a.weight);
    while(nodes.length>1){
      const a=nodes.pop(),b=nodes.pop(),weight=a.weight+b.weight;
      let at=nodes.length;
      while(at&&nodes[at-1].weight<weight)at--;
      nodes.splice(at,0,{weight,a,b});
    }
    function visit(node,depth){
      if(node.id!==undefined)lengths[node.id]=depth;
      else{visit(node.a,depth+1);visit(node.b,depth+1);}
    }
    visit(nodes[0],0);
    floor*=2;
  }while(lengths.some(n=>n>16));
  const sizes=new Uint8Array(16);
  active.sort((a,b)=>lengths[a]-lengths[b]||a-b);
  let code=0,previous=0;
  for(const id of active){
    const n=lengths[id];
    code<<=n-previous;codes[id]=code++;previous=n;
    sizes[n-1]++;
  }
  return {lengths,codes,header:[...sizes,...active]};
}

// Coefficients are computed only once. Fitting the packet changes the
// quantization step and the small code books, never the number of samples.
export function makePendantJPEG(){
  const block=new Float64Array(192),work=new Float64Array(64);
  const coefficients=new Int16Array(3*N);
  const events=new Uint32Array(3*N);
  const counts=Array.from({length:4},()=>new Uint32Array(256));
  const tables=[new Uint8Array(64),new Uint8Array(64)];
  const dc=new Int16Array(3);
  let scale=.48;
  function transform(rgba){
    let base=0;
    for(let y=0;y<S;y+=8)for(let x=0;x<S;x+=8){
      let lit=0;
      for(let v=0,i=0;v<8;v++){
        let j=4*((y+v)*S+x);
        for(let u=0;u<8;u++,j+=4,i++){
          const r=rgba[j],g=rgba[j+1],b=rgba[j+2];
          lit|=r|g|b;
          const Y=.299*r+.587*g+.114*b;
          block[i]=Y-128;block[i+64]=(b-Y)*.564334;block[i+128]=(r-Y)*.713267;
        }
      }
      if(!lit){
        coefficients.fill(0,base,base+192);
        coefficients[base]=-1024;base+=192;continue;
      }
      for(let k=0;k<192;k+=64){
        // Separable, orthonormal 8 x 8 cosine transform.
        for(let row=0;row<64;row+=8){
          const b=k+row;
          for(let f=0;f<64;f+=8){
            work[row+(f>>3)]=block[b]*basis[f]+block[b+1]*basis[f+1]+
              block[b+2]*basis[f+2]+block[b+3]*basis[f+3]+block[b+4]*basis[f+4]+
              block[b+5]*basis[f+5]+block[b+6]*basis[f+6]+block[b+7]*basis[f+7];
          }
        }
        for(let i=0;i<64;i++){
          const p=order[i],f=p&56,b=p&7;
          coefficients[base++]=round(work[b]*basis[f]+work[b+8]*basis[f+1]+
            work[b+16]*basis[f+2]+work[b+24]*basis[f+3]+work[b+32]*basis[f+4]+
            work[b+40]*basis[f+5]+work[b+48]*basis[f+6]+work[b+56]*basis[f+7]);
        }
      }
    }
  }

  // Store one run/category symbol and up to eleven amplitude bits per event.
  function quantize(step){
    for(let k=0;k<64;k++){
      const x=order[k]&7,y=order[k]>>3,r=x*x+y*y;
      tables[0][k]=min(255,max(1,round(step*(4+1.4*(x+y)+.39*r))));
      tables[1][k]=min(255,max(1,round(step*(5+2.6*(x+y)+.29*r))));
    }
    // A black 8 x 8 block has DC = -1024. Exact divisibility keeps the
    // unpainted surround truly black, even on a tightly budgeted clip.
    tables[0][0]=min(128,2**round(Math.log2(tables[0][0])));
    dc.fill(0);for(const count of counts)count.fill(0);
    let used=0;
    for(let i=0;i<coefficients.length;i+=64){
      const channel=(i>>6)%channels,plane=channel?1:0,table=tables[plane];
      const dcBook=plane*2,acBook=dcBook+1;
      const first=round(coefficients[i]/table[0]),delta=first-dc[channel];
      dc[channel]=first;
      const size=32-clz32(abs(delta));
      counts[dcBook][size]++;
      events[used++]=((dcBook<<8|size)<<11)|(delta<0?delta+(1<<size)-1:delta);
      let empty=0;
      for(let k=1;k<64;k++){
        const value=round(coefficients[i+k]/table[k]);
        if(!value){empty++;continue;}
        while(empty>=16){
          counts[acBook][240]++;
          events[used++]=(acBook<<8|240)<<11;
          empty-=16;
        }
        const width=32-clz32(abs(value)),symbol=empty<<4|width;
        counts[acBook][symbol]++;
        events[used++]=((acBook<<8|symbol)<<11)|(value<0?value+(1<<width)-1:value);
        empty=0;
      }
      if(empty){
        counts[acBook][0]++;
        events[used++]=acBook<<19;
      }
    }
    return used;
  }

  function write(used,limit){
    const books=counts.map(book),header=[255,216];
    function segment(marker,bytes){
      const length=bytes.length+2;
      header.push(255,marker,length>>8,length&255,...bytes);
    }
    segment(0xdb,[0,...tables[0],1,...tables[1]]);
    segment(0xc0,[8,0,S,0,S,3,1,17,0,2,17,1,3,17,1]);
    let bits=0;
    for(let t=0;t<4;t++){
      segment(0xc4,[((t&1)<<4)|(t>>1),...books[t].header]);
      for(let k=0;k<256;k++)bits+=counts[t][k]*(books[t].lengths[k]+(k&15));
    }
    segment(0xda,[3,1,0,2,17,3,17,0,63,0]);
    const lowerBound=header.length+Math.ceil(bits/8)+2;
    if(lowerBound>limit)return {length:lowerBound};
    const bytes=new Uint8Array(limit);
    bytes.set(header);
    let at=header.length,word=0,have=0;
    function put(value,width){
      word=word<<width|value;have+=width;
      while(have>=8){
        have-=8;
        const byte=(word>>>have)&255;
        bytes[at++]=byte;
        if(byte===255)bytes[at++]=0;
      }
    }
    for(let i=0;i<used;i++){
      const event=events[i],table=books[event>>>19],id=(event>>>11)&255;
      put(table.codes[id],table.lengths[id]);put(event&2047,id&15);
    }
    if(have)put((1<<(8-have))-1,8-have);
    bytes[at++]=255;bytes[at++]=217;
    return at>limit?{length:at}:{length:at,bytes:bytes.slice(0,at)};
  }

  return function encode(rgba,limit){
    if(limit<512)return null;
    transform(rgba);
    let step=scale;
    for(let attempt=0;attempt<8;attempt++){
      const result=write(quantize(step),limit);
      if(result.bytes){
        scale=max(.36,step*(result.length<limit*.74?.88:result.length>limit*.98?1.023:1));
        return result.bytes;
      }
      step*=max(1.11,min(4,(result.length/limit)**1.4));
    }
    return null;
  };
}
