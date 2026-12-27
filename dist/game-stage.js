// When the games are embedded in the show, let the host supply the frame.
if (new URLSearchParams(location.search).get('stage') === '1') {
  document.documentElement.classList.add('stage')
  const style = document.createElement('style')
  style.textContent = `
    html.stage, .stage body { background: transparent; overflow: hidden }
    .stage main,.stage section,.stage .medusa-window,.stage .medusa-case {
      position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0;
      margin: 0; padding: 0; transform: none; background: none;
      border: none; box-shadow: none; filter: none;
    }
    .stage header,.stage footer,.stage .medusa-case img { display: none }
    .stage .medusa-case canvas {
      top: 50%; width: min(100vw,100dvh); height: min(100vw,100dvh);
    }`
  document.head.append(style)
  if (window.parent !== window) {
    addEventListener('pointerdown', () => {
      window.parent.postMessage({type:'wook-input'}, location.origin === 'null' ? '*' : location.origin)
    }, {capture:true, passive:true})
  }
}
