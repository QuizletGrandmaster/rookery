// Checkmate animations (original: DOM particles + the Web Animations API). playMate() draws over a board and cleans up after itself.
export const MATE_FX = [
  { id: 'classic', name: 'Classic', price: 0, icon: '♚', desc: 'A spotlight on the fallen king.' },
  { id: 'confetti', name: 'Confetti party', price: 100, icon: '🎉', desc: 'Colourful paper rains over the board.' },
  { id: 'fireworks', name: 'Fireworks', price: 250, icon: '🎆', desc: 'Rockets burst in every colour.' },
  { id: 'lightning', name: 'Thunder strike', price: 400, icon: '⚡', desc: 'Lightning hits the king and shakes the board.' },
  { id: 'topple', name: 'Toppled king', price: 500, icon: '💥', desc: 'The king crashes over with a shockwave.' },
  { id: 'inferno', name: 'Inferno', price: 700, icon: '🔥', desc: 'Flames swallow the mated king.' },
  { id: 'galaxy', name: 'Galaxy vortex', price: 900, icon: '🌌', desc: 'The stars spiral in and explode.' },
  { id: 'royal', name: 'Royal treasure', price: 1500, icon: '👑', desc: 'A golden crown drops in a shower of coins.' },
];
const rnd = (a, b) => a + Math.random() * (b - a);
const COLS = ['#ff4d6d', '#ffd000', '#2ee59d', '#2fa8ff', '#b06cff', '#ff8a00', '#ffffff'];
const col = () => COLS[Math.floor(Math.random() * COLS.length)];

/* x, y: centre of the mated king in % of the board. key: its piece class, e.g. 'bK'. */
export function playMate(board, kind, x, y, key) {
  if (!board || !board.isConnected) return;
  board.querySelectorAll('.mfx').forEach(n => n.remove());
  const root = document.createElement('div'); root.className = 'mfx'; board.appendChild(root);
  const W = board.clientWidth || 400, u = W / 100; // 1% of the board in pixels
  const add = (cls, css, text) => { const d = document.createElement('div'); if (cls) d.className = cls; Object.assign(d.style, css); if (text) d.textContent = text; root.appendChild(d); return d; };
  const dot = (px, py, size, bg, extra = {}) => add('', { position: 'absolute', left: px + '%', top: py + '%', width: size * u + 'px', height: size * u + 'px', marginLeft: -size * u / 2 + 'px', marginTop: -size * u / 2 + 'px', borderRadius: '50%', background: bg, ...extra });
  const go = (el, frames, o) => el.animate(frames, { fill: 'both', easing: 'cubic-bezier(.2,.7,.3,1)', ...o });
  const shade = (c, ms = 2600) => go(add('', { position: 'absolute', inset: 0, background: c }), [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: ms });
  const ring = (c, delay = 0, max = 90) => go(dot(x, y, 10, 'transparent', { border: `${u}px solid ${c}`, boxSizing: 'border-box' }), [{ transform: 'scale(.3)', opacity: 1 }, { transform: `scale(${max / 10})`, opacity: 0 }], { duration: 900, delay });
  const burst = (px, py, n, c, dist, delay = 0, size = 1.6) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rnd(-.2, .2), r = rnd(.5, 1) * dist * u, cc = c || col(); go(dot(px, py, rnd(.6, 1) * size, cc, { boxShadow: `0 0 ${1.5 * u}px ${cc}` }), [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r + 4 * u}px) scale(.2)`, opacity: 0 }], { duration: rnd(700, 1200), delay }); } };
  const shake = (ms = 600) => board.animate([0, -1.6, 1.4, -1.1, .8, -.4, 0].map(k => ({ transform: `translate(${k * u}px,${-k * u / 2}px)` })), { duration: ms });
  const title = (text, c, delay = 250) => go(add('mfx-title', { color: c }, text), [{ transform: 'translate(-50%,-50%) scale(.2) rotate(-8deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.15) rotate(2deg)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .8 }, { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 0 }], { duration: 2400, delay });
  const emoji = (t, px, py, size) => add('', { position: 'absolute', left: px + '%', top: py + '%', fontSize: size * u + 'px', lineHeight: 1, marginLeft: -size * u / 2 + 'px', marginTop: -size * u / 2 + 'px' }, t);

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { shade('#0005'); title('CHECKMATE', '#fff', 0); }
  else if (kind === 'confetti') {
    for (let i = 0; i < 140; i++) { const d = add('', { position: 'absolute', left: rnd(0, 100) + '%', top: '-5%', width: rnd(1.2, 2.2) * u + 'px', height: rnd(2, 3.4) * u + 'px', background: col() }); go(d, [{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${rnd(-10, 10) * u}px,${rnd(105, 125) * u}px) rotate(${rnd(-720, 720)}deg)` }], { duration: rnd(1600, 2800), delay: rnd(0, 700), easing: 'linear' }); }
    title('CHECKMATE!', '#ffd000');
  } else if (kind === 'fireworks') {
    shade('#05031acc', 3200);
    [[25, 30], [72, 24], [50, 62], [20, 72], [80, 68], [x, y]].forEach(([px, py], i) => { const c = COLS[i % 6]; go(dot(px, 100, 1.6, c), [{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${(py - 100) * u}px)`, opacity: .2 }], { duration: 450, delay: i * 260 }); burst(px, py, 34, c, 24, i * 260 + 450); });
    title('CHECKMATE', '#fff', 600);
  } else if (kind === 'lightning') {
    shade('#0a0f2ecc');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    for (let b = 0; b < 3; b++) { let pts = `${x + rnd(-30, 30)},0`; for (let s = 1; s < 7; s++) pts += ` ${x + rnd(-9, 9) * (1 - s / 7)},${y * s / 7}`; pts += ` ${x},${y}`; const p = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); p.setAttribute('points', pts); p.setAttribute('fill', 'none'); p.setAttribute('stroke', b ? '#8fd8ff' : '#fff'); p.setAttribute('stroke-width', b ? '.8' : '1.6'); p.style.filter = 'drop-shadow(0 0 3px #6ec6ff)'; p.style.opacity = 0; svg.appendChild(p); go(p, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 200 + b * 380 }); }
    root.appendChild(svg);
    for (let b = 0; b < 3; b++) { go(add('', { position: 'absolute', inset: 0, background: '#dff4ff' }), [{ opacity: 0 }, { opacity: .85 }, { opacity: 0 }], { duration: 220, delay: 200 + b * 380 }); setTimeout(() => shake(300), 200 + b * 380); }
    burst(x, y, 40, '#8fd8ff', 30, 960); ring('#8fd8ff', 960); title('CHECKMATE', '#8fd8ff', 1000);
  } else if (kind === 'topple') {
    const sq = add('', { position: 'absolute', width: '12.5%', height: '12.5%', left: x - 6.25 + '%', top: y - 6.25 + '%' });
    const k = document.createElement('div'); k.className = 'piece ' + key; k.style.cssText = 'width:100%;height:100%;transform-origin:50% 90%;transform:none;transition:none'; sq.appendChild(k);
    const real = [...board.querySelectorAll('.layer .piece.' + key)]; real.forEach(p => { p.style.visibility = 'hidden'; }); setTimeout(() => real.forEach(p => { p.style.visibility = ''; }), 2800);
    go(k, [{ transform: 'rotate(0)' }, { transform: 'rotate(-14deg)', offset: .3 }, { transform: 'rotate(10deg)', offset: .45 }, { transform: 'rotate(100deg)', offset: .75 }, { transform: 'rotate(88deg)', offset: .85 }, { transform: 'rotate(95deg)' }], { duration: 1300, easing: 'ease-in' });
    setTimeout(() => shake(700), 950); ring('#fff', 950); ring('#ffb300', 1100, 140); burst(x, y, 36, '#ffd9a0', 26, 950); title('CHECKMATE', '#ff8a00', 1100);
  } else if (kind === 'inferno') {
    shade('radial-gradient(circle at ' + x + '% ' + y + '%, #ff5a00aa, #3b0000cc 70%)', 3000);
    for (let i = 0; i < 110; i++) { const c = ['#ff2a00', '#ff7a00', '#ffc400', '#fff1a8'][i % 4]; go(dot(x + rnd(-6, 6), y + rnd(2, 6), rnd(2, 6), c, { filter: `blur(${.5 * u}px)` }), [{ transform: 'translate(0,0) scale(1)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: `translate(${rnd(-9, 9) * u}px,${-rnd(18, 48) * u}px) scale(.1)`, opacity: 0 }], { duration: rnd(800, 1400), delay: rnd(0, 1500) }); }
    ring('#ff7a00', 200); title('CHECKMATE', '#ffc400', 500);
  } else if (kind === 'galaxy') {
    shade('radial-gradient(circle at ' + x + '% ' + y + '%, #3a137acc, #05010fee 75%)', 3200);
    for (let i = 0; i < 90; i++) { const a = rnd(0, 6.3), r = rnd(25, 75) * u, c = ['#fff', '#b06cff', '#00d4ff', '#f107a3'][i % 4], p = (t, k) => `translate(${Math.cos(a + t) * r * k}px,${Math.sin(a + t) * r * k}px)`; go(dot(x, y, rnd(.5, 1.6), c, { boxShadow: `0 0 ${1.4 * u}px ${c}` }), [{ transform: p(0, 1), opacity: 0 }, { transform: p(1.6, .7), opacity: 1, offset: .35 }, { transform: p(3.4, .35), opacity: 1, offset: .7 }, { transform: p(5.4, 0), opacity: .4 }], { duration: 1500, delay: rnd(0, 250), easing: 'ease-in' }); }
    ring('#b06cff', 1600, 160); ring('#00d4ff', 1750); burst(x, y, 60, null, 55, 1600); title('CHECKMATE', '#d9b8ff', 1700);
  } else if (kind === 'royal') {
    shade('radial-gradient(circle, #5a3d00aa, #1a1000dd)', 3200);
    for (let i = 0; i < 60; i++) { const d = dot(rnd(3, 97), -6, rnd(3.5, 6), 'radial-gradient(circle at 35% 30%,#fff6b0,#ffc800 55%,#b97d00)', { border: `${.4 * u}px solid #ffe36b`, boxSizing: 'border-box' }); go(d, [{ transform: 'translateY(0) rotateY(0)' }, { transform: `translateY(${rnd(108, 125) * u}px) rotateY(${rnd(360, 1400)}deg)` }], { duration: rnd(1200, 2200), delay: rnd(0, 1200), easing: 'ease-in' }); }
    go(emoji('👑', 50, 33, 30), [{ transform: `translateY(${-70 * u}px) scale(.6)` }, { transform: 'translateY(0) scale(1.1)', offset: .55 }, { transform: `translateY(${-7 * u}px) scale(1)`, offset: .72 }, { transform: 'translateY(0) scale(1)' }], { duration: 1300, easing: 'ease-in' });
    setTimeout(() => shake(500), 750); burst(50, 33, 50, '#ffd000', 45, 800); title('CHECKMATE', '#ffd000', 900);
  } else { // classic
    shade(`radial-gradient(circle at ${x}% ${y}%, transparent 8%, #000a 22%)`, 2400); ring('#ff4d4d'); ring('#ff4d4d', 350); title('CHECKMATE', '#fff', 300);
  }
  setTimeout(() => root.remove(), 3600);
}
