const button=document.querySelector('#visitDragon');
const dialog=document.querySelector('#dragonDialog');
const frame=dialog.querySelector('iframe');
button.onclick=()=>{
  if(dialog.open)return;
  frame.src='./dragon/index.html';
  dialog.showModal();
};
addEventListener('message',e=>{
  if(e.origin===location.origin && e.source===frame.contentWindow && e.data==='close-ember')
    dialog.close();
});
dialog.addEventListener('close',()=>{
  // Release the WebGL scene and its clock while the desk is active.
  frame.removeAttribute('src');
  if(location.hash==='#dragon')history.replaceState(null,'',location.pathname+location.search);
  button.focus({preventScroll:true});
});
if(location.hash==='#dragon')button.click();
