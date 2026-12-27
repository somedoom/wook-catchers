import {shelves,collection} from './collection.js';
const $=id=>document.getElementById(id);
const lens=$('lens'), tiles=$('tiles'), tour=$('tour');
const find=()=>collection.find(piece=>piece.key===location.hash.slice(1))||collection[0];
const options=new URLSearchParams(location.search);
const booth=options.get('booth')==='1';
let current,shown,pending,rotation,opening,touring=false,shelf;
let returnToTour=booth,idle;
const contacts=new Set();
function afterPlay(){
 clearTimeout(idle);
 if(!returnToTour||touring||contacts.size||pending||document.hidden)return;
 idle=setTimeout(()=>{
  advance(1,true);
  setTour(true);
 },45000);
}
const two=n=>String(n).padStart(2,'0');
function schedule(){
 clearTimeout(rotation);
 const running=touring && !document.hidden && !pending;
 tour.setAttribute('aria-pressed',String(touring));
 tour.querySelector('span').textContent=touring?'Pause tour':returnToTour?'Resume tour':'Play tour';
 tour.title=!touring&&returnToTour?'Tour resumes after 45 seconds without input (T)':'Change pieces automatically (T)';
 afterPlay();
 for(const track of tour.getAnimations({subtree:true})){
  track.currentTime=0;
  if(running)track.play();else track.pause();
 }
 if(running){
  rotation=setTimeout(()=>advance(1,true),16000);
 }
}
function setTour(on){touring=on;schedule();}
function browse(group){
 shelf=group;
 for(const [index,tab] of [...$('shelves').children].entries()){
  tab.setAttribute('aria-pressed',String(shelves[index]===group));
 }
 tiles.toggleAttribute('data-scenes',group===shelves[0]&&group.items.length<=4);
 tiles.replaceChildren(...group.items.map(piece=>{
  const b=document.createElement('button'),img=new Image();
  b.type='button';b.dataset.key=piece.key;b.title=piece.hint;
  img.src='assets/show/'+piece.key+'.webp';img.alt='';
  b.append(img,document.createTextNode(piece.title));
  b.setAttribute('aria-pressed',String(piece===current));
  b.onclick=()=>{takeOver();openPiece(piece);};
  return b;
 }));
}
function describe(piece){
 current=piece;
 if(location.hash!=='#'+piece.key)history.replaceState(null,'','#'+piece.key);
 $('title').textContent=piece.title;
 $('gesture').textContent=piece.hint;
 $('position').textContent=two(collection.indexOf(piece)+1)+' / '+two(collection.length);
 $('open').href=piece.link;
 $('open').textContent=piece.material===undefined?'Open':'Paint';
 $('open').title=piece.material===undefined?'Open the full scene':'Open this starting brushstroke in the paint desk';
 document.title=piece.title+' · Wook Studio';
 const group=shelves.find(s=>s.items.includes(piece));
 if(group!==shelf)browse(group);
 else for(const tile of tiles.children)tile.setAttribute('aria-pressed',String(tile.dataset.key===piece.key));
 const selected=tiles.querySelector('[aria-pressed=true]');
 if(selected&&tiles.scrollWidth>tiles.clientWidth){
  const box=tiles.getBoundingClientRect(),target=selected.getBoundingClientRect();
  tiles.scrollLeft+=Math.min(0,target.left-box.left)+Math.max(0,target.right-box.right);
 }
}
function watchOpening(){
 clearTimeout(opening);
 if(!pending||document.hidden)return;
 const frame=pending;
 opening=setTimeout(()=>{
  if(pending!==frame||document.hidden)return;
  frame.remove();pending=null;
  if(touring){advance(1,true);return;}
  if(shown){
   shown.inert=false;
   describe(shown.piece);
  }
  lens.setAttribute('aria-busy','false');
  $('gesture').textContent=frame.piece.title+' could not open. '+
     (shown?current.hint:'Try Restart or choose another piece.');
  schedule();
 },8000);
}
function openPiece(piece,reset=false){
 if(piece===current&&!reset&&(shown||pending))return;
 describe(piece);
 clearTimeout(rotation);
 clearTimeout(idle);
 contacts.clear();
 pending?.remove();
 const frame=document.createElement('iframe');
 frame.title=piece.title+' · interactive display';
 frame.src=piece.src;
 frame.piece=piece;
 pending=frame;watchOpening();
 // Retire input now. A late press on the old frame could outlive its listener.
 if(shown)shown.inert=true;
 lens.setAttribute('aria-busy','true');
 frame.addEventListener('load',()=>{
  if(pending!==frame||!frame.contentDocument)return;
  const win=frame.contentWindow;
  win.addEventListener('keydown',shortcut);
  // Observe the same-origin window in capture phase, including controls
  // that consume a key or stop propagation. A held note or pointer can
  // keep the scene active indefinitely. A pause chosen by hand also lasts.
  const down=e=>{
   if(shown!==frame||pending)return;
   contacts.add(e.code||e.pointerId);
   takeOver();
  };
  const up=e=>{
   if(shown!==frame)return;
   contacts.delete(e.code||e.pointerId);
   afterPlay();
  };
  for(const name of ['pointerdown','keydown']){
   win.addEventListener(name,e=>{
    if(name==='keydown'&&(e.repeat||e.metaKey||e.altKey||e.ctrlKey||
       !['Space','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)))return;
    down(e);
   },{capture:true,passive:true});
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture','keyup'])
   win.addEventListener(name,up,{capture:true,passive:true});
  win.addEventListener('blur',()=>{
   if(shown===frame){contacts.clear();afterPlay();}
  });
  // A canvas may exist before the WebAssembly player or paint modules
  // have drawn. Keep the last scene visible until the new one is ready.
  function reveal(){
   if(pending!==frame)return;
   const doc=frame.contentDocument;
   if(!doc?.querySelector('canvas'))return;
   if((piece.src.startsWith('encore.html?')&&doc.body.dataset.ready!==piece.key)||
      (piece.material!==undefined&&doc.body.dataset.paintReady!=='yes')){
    win.requestAnimationFrame(reveal);return;
   }
   clearTimeout(opening);
   const old=shown;
   frame.className='ready';pending=null;shown=frame;
   lens.setAttribute('aria-busy','false');
   if(old){
    setTimeout(()=>old.remove(),310);
   }
   schedule();
  }
  win.requestAnimationFrame(()=>win.requestAnimationFrame(reveal));
 },{once:true});
 lens.append(frame);
}
function takeOver(){
 if(touring)setTour(false);else afterPlay();
}
function advance(direction,automatic=false){
 if(!automatic)takeOver();
 openPiece(collection[(collection.indexOf(current)+collection.length+direction)%collection.length]);
}
for(const group of shelves){
 const b=document.createElement('button');
 b.type='button';b.textContent=group.name;
 b.onclick=()=>{takeOver();browse(group);};
 $('shelves').append(b);
}
$('next').onclick=()=>advance(1);
$('prev').onclick=()=>advance(-1);
$('restart').onclick=()=>{takeOver();openPiece(current,true);};
tour.onclick=()=>{
 returnToTour=booth&&!touring;
 setTour(!touring);
};
function focus(on){
 document.body.classList.toggle('focused',on);
 const button=$('focus');
 button.setAttribute('aria-pressed',String(on));
 button.title=button.ariaLabel=on?'Exit full screen (F)':'Full screen (F)';
 button.firstElementChild.firstElementChild.setAttribute('d',on?'M5 5l14 14M19 5 5 19':'M3 10V3h7M14 3h7v7M3 14v7h7M14 21h7v-7');
}
function toggleFocus(){
 const on=!document.body.classList.contains('focused');
 focus(on);
 if(on)document.documentElement.requestFullscreen?.().catch(()=>{});
 else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
}
$('focus').onclick=toggleFocus;
document.addEventListener('fullscreenchange',()=>focus(!!document.fullscreenElement));
function shortcut(event){
 if(event.metaKey||event.ctrlKey||event.altKey||event.defaultPrevented||event.repeat)return;
 // Reserve arrows for each scene's actual controls when the lens has focus.
 const local=event.currentTarget===window;
 switch(event.key.toLowerCase()){
  case 'arrowright':if(!local)return;
  case ']':advance(1);break;
  case 'arrowleft':if(!local)return;
  case '[':advance(-1);break;
  case 'r':$('restart').click();break;
  case 't':tour.click();break;
  case 'f':toggleFocus();break;
  case 'escape':if(document.body.classList.contains('focused'))toggleFocus();else takeOver();break;
  default:return;
 }
 event.preventDefault();
}
addEventListener('keydown',shortcut);
addEventListener('message',e=>{
 if(!pending && e.origin===location.origin && e.source===shown?.contentWindow && e.data?.type==='wook-input')takeOver();
});
addEventListener('hashchange',()=>{takeOver();openPiece(find());});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)contacts.clear();
 watchOpening();schedule();
});
openPiece(find());
if(booth||options.get('tour')==='1')setTour(true);
