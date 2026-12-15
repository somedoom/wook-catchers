// Small, static tool pictures. Nothing here samples the audio or the drawing.
export function visualizerIcon(mode) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 24;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const ice = '#b0ffe6', blue = '#53b4ff', pink = '#ff78bb', gold = '#ffe385', lilac = '#bb93ff';
  ctx.fillStyle = '#29233e';
  ctx.fillRect(0, 0, 24, 24);
  function dot(x, y, color, size = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(11.5+x), Math.round(11.5+y), size, size);
  }
  function orbit(rx, ry, color, tilt = 0, y = 0) {
    for (let i = 0; i < 96; i++) {
      const a = i*Math.PI/48, u = rx*Math.cos(a), v = ry*Math.sin(a);
      dot(u*Math.cos(tilt)-v*Math.sin(tilt), y+u*Math.sin(tilt)+v*Math.cos(tilt), color);
    }
  }
  if (mode === 'ripple') {
    orbit(10, 5, blue, 0, 3);
    orbit(6, 3, ice, 0, 3);
    for (let y = -8; y < 0; y++) {
      const w = [0, 0, 1, 1, 2, 2, 2, 1][y+8];
      for (let x = -w-1; x <= w; x++) dot(x, y, x < 0 ? ice : blue);
    }
  } else if (mode === 'kaleidoscope') {
    for (let i = 0; i < 8; i++) {
      const a = i*Math.PI/4;
      orbit(4, 1.5, i%2 ? pink : lilac, a, 0);
      for(let r = 5; r <= 9; r++) {
        for (const d of [-1, 1]) {
          const t = a + d*(2-Math.abs(7-r))*.135;
          dot(r*Math.cos(t), r*Math.sin(t), i%2 ? pink : gold);
        }
      }
    }
    dot(-1,-1,ice,2);
  } else if (mode === 'equalizer') {
    for (let i = 0; i < 16; i++) {
      const a = i*Math.PI/8, n = [9, 6, 8, 10, 7, 9, 6, 8][i%8];
      for (let r = 4; r <= n; r+=2) dot(r*Math.cos(a)-.5,r*Math.sin(a)-.5,r>8 ? pink : r>6 ? gold : ice,2);
    }
  } else if (mode === 'vortex') {
    for (let i = 0; i < 180; i++) {
      const a = i/12, r = 1+i/19;
      dot(r*Math.cos(a), r*Math.sin(a), i < 55 ? gold : i < 115 ? pink : lilac, i < 115 ? 2 : 1);
    }
  } else if (mode === 'scope') {
    orbit(10,4,blue,.85);
    orbit(10,4,ice,-.85);
    orbit(10,3,pink);
    dot(7,-6,gold,2);
  } else {
    orbit(9,9,lilac);
    orbit(6,6,pink);
    orbit(3,3,gold);
    for(let i=0;i<9;i++)dot(i*.57,-i,ice);
  }
  return canvas;
}
