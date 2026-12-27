// Fish, jellies, anemones and foam keep their names in a
// recording, the way soap films do. The pendant can then lift one whole
// piece out of the picture instead of stretching the pixels around it.
// WBP1 carries both. The top bit separates a piece from a soap film, five
// bits hold its material and ten bits its serial number.
const S=240,N=S*S;
export const FOAM=17,ANEMONE=20;
const named=new Set([FOAM,18,19,20]);
export const isNamed=mat=>named.has(mat);
export const isPiece=id=>id>=0x8000;
export const pieceMaterial=id=>isPiece(id)?id>>10&31:-1;
// Soap and foam burst under a finger. Everything else survives a tap.
export const poppable=id=>!isPiece(id)||pieceMaterial(id)===FOAM;

// Foam rims cross, so on a flat canvas a bubble travels as one ellipse
// instead of a silhouette. Its span box holds the two diameters and the
// colour field its angle. Boxes under 9 px high are ordinary runs.
// An anemone adds one box as wide as its whole crown, because part of the
// crown may be hidden. The pendant can then complete it from the opposite side.
export const isBox=(runs,k)=>runs[k+5]>8;
export const isRing=(runs,k)=>isBox(runs,k)&&pieceMaterial(runs[k]|runs[k+1]<<8)===FOAM;
export function ringOf(runs,k){
 const angle=(runs[k+6]|runs[k+7]<<8)*Math.PI/65536,c=Math.cos(angle),s=Math.sin(angle);
 const x=runs[k+2]+runs[k+4]/2,y=runs[k+3]+runs[k+5]/2,a=2/runs[k+4],b=2/runs[k+5];
 const reach=Math.max(runs[k+4],runs[k+5])/2+2;
 return {x,y,reach,at(px,py){
  const dx=px-x,dy=py-y;
  return {u:(dx*c+dy*s)*a,v:(dy*c-dx*s)*b};
 }};
}
const ids=new WeakMap();
let serial=0;
export function pieceId(body){
 const key=body.key??body;
 if(!ids.has(key))ids.set(key,serial=serial%1023+1);
 return 0x8000|body.mat<<10|ids.get(key);
}

export function makePieceMap(){
 const owner=new Uint16Array(N),strength=new Uint8Array(N),under=new Uint8ClampedArray(4*N);
 let solo,back,used=false,rings=[];
 function surface(){
  const c=document.createElement('canvas');c.width=c.height=S;
  return c.getContext('2d',{willReadFrequently:true});
 }
 return {
  owner,under,
  get used(){return used;},
  // Falls back to silhouettes when the boxes would not fit one packet.
  get rings(){return rings.length<=192&&rings.reduce((n,r)=>n+r.w*r.h,0)<40000?rings:null;},
  ring(body,x,y,radius,angle,aspect){
   const size=v=>Math.max(9,Math.min(64,Math.round(2*v))),w=size(radius*aspect),h=size(radius/aspect);
   const place=(v,d)=>Math.max(0,Math.min(S-d,Math.round(v+.5-d/2)));
   const turn=Math.round((angle/Math.PI%1+1)%1*65536)&65535;
   rings.push({id:pieceId(body),x:place(x,w),y:place(y,h),w,h,turn});
  },
  clear(){rings=[];if(used){owner.fill(0);strength.fill(0);under.fill(0);used=false;}},
  own(index,body){owner[index]=pieceId(body);used=true;},
  release(index){if(owner[index])owner[index]=strength[index]=0;},
  // The lit brushes rasterize their strokes directly. Record ownership in
  // that same pass, keeping the backdrop from before the group was drawn.
  direct(pixels,strongest=false){
   used=true;
   back??=new Uint32Array(N);
   back.set(new Uint32Array(pixels.buffer,pixels.byteOffset,N));
   const saved=new Uint32Array(under.buffer);
   let cx,cy,far=0,id,crown;
   return {
    start(body){cx=body.x;cy=body.y;id=pieceId(body);crown=body.mat===ANEMONE;far=0;},
    cover(i,alpha){
     if(alpha<9||strongest&&alpha<strength[i])return;
     owner[i]=id;strength[i]=alpha;
     saved[i]=back[i];
     if(crown){
      const dx=i%S+.5-cx,dy=(i/S|0)+.5-cy;
      far=Math.max(far,dx*dx+dy*dy);
     }
    },
    finish(){
     if(!crown)return;
     const x=Math.round(cx),y=Math.round(cy);
     const half=Math.floor(Math.min(Math.sqrt(far),x,S-x));
     if(half>4&&y>4&&y<S-5)rings.push({id,x:x-half,y:y-4,w:2*half,h:9,turn:0});
    }
   };
  },
  // Redraw each body alone to learn its silhouette. It hides the canvas
  // behind the whole school. A neighbour underneath is a piece of its own,
  // and a smear of its colour would look worse than a gap. A glowing jelly
  // overlaps its neighbours, so its strongest pixels win.
  trace(backdrop,bodies,reach,draw,strongest=false){
   if(!bodies.length)return;
   solo??=surface();used=true;
   const canvas=backdrop.getImageData(0,0,S,S).data;
   for(const body of bodies){
    const r=reach(body),x=Math.max(0,Math.floor(body.x-r)),y=Math.max(0,Math.floor(body.y-r));
    const w=Math.min(S,Math.ceil(body.x+r))-x,h=Math.min(S,Math.ceil(body.y+r))-y;
    if(w<1||h<1)continue;
    solo.clearRect(0,0,S,S);solo.save();draw(solo,body);solo.restore();
    const mask=solo.getImageData(x,y,w,h).data,id=pieceId(body);
    let far=0;
    for(let j=0,k=0;j<h;j++)for(let i=(y+j)*S+x,end=i+w;i<end;i++,k+=4){
     const alpha=mask[k+3];
     if(alpha<9||strongest&&alpha<strength[i])continue;
     far=Math.max(far,Math.hypot(i%S+.5-body.x,y+j+.5-body.y));
     owner[i]=id;strength[i]=alpha;
     for(let c=4*i;c<4*i+4;c++)under[c]=canvas[c];
    }
    if(body.mat===ANEMONE){
     const cx=Math.round(body.x),cy=Math.round(body.y);
     const half=Math.floor(Math.min(far,cx,S-cx));
     if(half>4&&cy>4&&cy<S-5)rings.push({id,x:cx-half,y:cy-4,w:2*half,h:9,turn:0});
    }
   }
  }
 };
}
