// Checkmate animations: an original canvas engine (particles, debris, lightning, fire…). No external art or libraries.
// playMate() draws over a board, animates the mated king itself, and cleans up after itself.
export const MATE_FX = [
  { id: 'classic', name: 'Regicide', price: 0, icon: '♚', desc: 'Spotlight, heartbeat, and the king crashes down.' },
  { id: 'confetti', name: 'Party cannons', price: 100, icon: '🎉', desc: 'Twin cannons, streamers and balloons.' },
  { id: 'fireworks', name: 'Grand fireworks', price: 250, icon: '🎆', desc: 'A night sky show with a big finale.' },
  { id: 'lightning', name: 'Thunder strike', price: 400, icon: '⚡', desc: 'A storm gathers and fries the king.' },
  { id: 'topple', name: 'Meteor shatter', price: 500, icon: '☄️', desc: 'A meteor smashes the king to pieces.' },
  { id: 'inferno', name: 'Inferno', price: 700, icon: '🔥', desc: 'The board cracks and the king burns to ash.' },
  { id: 'galaxy', name: 'Black hole', price: 900, icon: '🌌', desc: 'The king is swallowed, then goes supernova.' },
  { id: 'royal', name: 'Coronation', price: 1500, icon: '👑', desc: 'God rays, a golden crown and a treasure storm.' },
];

const TAU = Math.PI * 2, STEP = 1 / 60;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const at = (t, a, b) => clamp((t - a) / (b - a)); // 0→1 between two times
const eOut = (p) => 1 - Math.pow(1 - p, 3), eIn = (p) => p * p * p;
const eBack = (p) => 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2);
const PARTY = ['#ff3d6e', '#ffd000', '#22e39a', '#2fa8ff', '#b06cff', '#ff8a00'];

const sprites = new Map(); // soft glowing dots, drawn once per colour
function glowSprite(c) {
  let s = sprites.get(c); if (s) return s;
  s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#fff'); gr.addColorStop(.18, c); gr.addColorStop(.45, c + '66'); gr.addColorStop(1, c + '00'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  sprites.set(c, s); return s;
}

/* ---------- the engine ---------- */
function engine(g, S, king) {
  const parts = [], events = [];
  let shake = 0, flash = 0, flashColor = '#fff';
  const E = {
    g, S, king, quality: 1, t: 0, dt: STEP, u: S / 100,
    add(p) {
      if (E.quality < 1 && !p.update && (p.kind === undefined || p.kind === 'glow' || p.kind === 'spark' || p.kind === 'paper') && Math.random() > E.quality) return;
      parts.push({ age: 0, life: 1, vx: 0, vy: 0, grav: 0, drag: 0, rot: 0, vr: 0, size: 1, color: '#fff', kind: 'glow', ...p });
    },
    when(t, fn) { events.push({ t, fn }); },
    shake(v) { shake = Math.max(shake, v); }, flash(v, c = '#fff') { flash = Math.max(flash, v); flashColor = c; },
    get quake() { return shake; },
    burst(x, y, n, o) { // particles flying out from a point
      for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(o.min ?? .2, 1) * o.speed; E.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.lift || 0), grav: o.grav ?? 60, drag: o.drag ?? 1.6, life: rnd(.5, 1) * (o.life || 1.2), size: rnd(.5, 1) * (o.size || 1.6), color: o.color || pick(PARTY), kind: o.kind || 'glow', vr: rnd(-9, 9), rot: rnd(0, TAU) }); }
    },
    ring(x, y, color, max = 70, dur = .7, width = 2.4) { E.add({ kind: 'ring', x, y, color, size: max, life: dur, width }); },
    glow(x, y, size, color, alpha = 1) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(alpha); g.drawImage(glowSprite(color), (x - size) * E.u, (y - size) * E.u, size * 2 * E.u, size * 2 * E.u); g.restore(); },
    fill(style, alpha = 1) { g.save(); g.globalAlpha = clamp(alpha); g.fillStyle = style; g.fillRect(-S, -S, S * 3, S * 3); g.restore(); },
    vignette(x, y, inner, outer, color, alpha) { const u = E.u, gr = g.createRadialGradient(x * u, y * u, inner * u, x * u, y * u, outer * u); gr.addColorStop(0, color + '00'); gr.addColorStop(1, color); E.fill(gr, alpha); },
    drawKing(x, y, { rot = 0, scale = 1, alpha = 1, pivot = .5, filter = '' } = {}) {
      if (!king || alpha <= 0 || scale <= 0) return; const u = E.u, s = 12.5 * u * scale;
      g.save(); g.globalAlpha = clamp(alpha); if (filter) g.filter = filter; g.translate(x * u, y * u + s * (pivot - .5)); g.rotate(rot); g.drawImage(king, -s / 2, -s * pivot, s, s); g.restore();
    },
    title(start, y, colors, text = 'CHECKMATE') { // letters slam in one by one, then a shine sweeps across
      const t = E.t - start; if (t < 0) return; const u = E.u, size = 11.5 * u;
      g.save(); g.font = `900 ${size}px Fraunces, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const widths = [...text].map(ch => g.measureText(ch).width + .6 * u), total = widths.reduce((a, b) => a + b, 0), fit = Math.min(1, 92 * u / total);
      g.translate(50 * u, y * u); g.scale(fit, fit);
      const gr = g.createLinearGradient(0, -size / 2, 0, size / 2); gr.addColorStop(0, colors[0]); gr.addColorStop(.55, colors[1]); gr.addColorStop(1, colors[2]);
      let x = -total / 2;
      [...text].forEach((ch, i) => {
        const p = at(t, i * .055, i * .055 + .38), cx = x + widths[i] / 2; x += widths[i]; if (!p) return;
        const sc = 1 + (1 - eBack(p)) * 1.9, bob = p >= 1 ? Math.sin(t * 5 - i * .6) * .5 * u : 0;
        g.save(); g.translate(cx, bob); g.rotate((1 - eOut(p)) * (i % 2 ? .7 : -.7)); g.scale(sc, sc); g.globalAlpha = clamp(p * 2.5);
        g.lineJoin = 'round'; g.lineWidth = 2.6 * u; g.strokeStyle = '#140a02'; g.strokeText(ch, 0, u * .5);
        g.fillStyle = gr; g.fillText(ch, 0, 0);
        const shine = (t * 1.1 - .9) % 2.2 * total - total / 2, d = Math.abs(cx - shine); // travelling highlight
        if (t > .9 && d < 9 * u) { g.globalAlpha = 1 - d / (9 * u); g.fillStyle = '#fff'; g.fillText(ch, 0, 0); }
        g.restore();
      });
      g.restore();
    },
    step(dt) {
      for (let i = events.length - 1; i >= 0; i--) if (events[i].t <= E.t) { const ev = events.splice(i, 1)[0]; ev.fn(); }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.age += dt; if (p.age >= p.life) { parts.splice(i, 1); continue; }
        if (p.update) p.update(p, dt);
        else { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
        if (p.trail && Math.random() < p.trail) E.add({ x: p.x, y: p.y, vx: rnd(-2, 2), vy: rnd(-1, 4), life: rnd(.2, .55), size: p.size * .55, color: p.color });
      }
      shake *= Math.exp(-5 * dt); flash *= Math.exp(-7 * dt);
    },
    drawParts() {
      const u = E.u;
      for (const p of parts) {
        const q = p.age / p.life, fade = q < .65 ? 1 : (1 - q) / .35; g.save();
        if (p.kind === 'glow') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade; const r = p.size * u * (p.shrink ? 1 - q : 1) * 2.2; g.drawImage(glowSprite(p.color), p.x * u - r, p.y * u - r, r * 2, r * 2); }
        else if (p.kind === 'spark') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade * (p.twinkle && q > .5 ? Math.random() : 1); g.strokeStyle = p.color; g.lineCap = 'round'; g.lineWidth = p.size * u * .5; g.beginPath(); g.moveTo(p.x * u, p.y * u); g.lineTo((p.x - p.vx * .07) * u, (p.y - p.vy * .07) * u); g.stroke(); }
        else if (p.kind === 'ring') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - q; g.strokeStyle = p.color; g.lineWidth = Math.max(.5, p.width * u * (1 - q)); g.beginPath(); g.arc(p.x * u, p.y * u, p.size * u * eOut(q), 0, TAU); g.stroke(); }
        else if (p.kind === 'paper') { g.globalAlpha = fade; g.translate(p.x * u, p.y * u); g.rotate(p.rot); const flip = Math.cos(p.age * p.flip + p.rot); g.scale(1, flip); g.fillStyle = p.color; g.fillRect(-p.size * u * .6, -p.size * u, p.size * u * 1.2, p.size * u * 2); g.fillStyle = flip < 0 ? '#0005' : '#fff3'; g.fillRect(-p.size * u * .6, -p.size * u, p.size * u * 1.2, p.size * u * 2); }
        else if (p.kind === 'shard') { g.globalAlpha = fade; g.translate(p.x * u, p.y * u); g.rotate(p.rot); g.scale(p.scale || 1, p.scale || 1); g.beginPath(); p.pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * u, y * u)); g.closePath(); if (p.img) { g.clip(); const s = 12.5 * u; g.drawImage(p.img, -p.ox * u - s / 2, -p.oy * u - s / 2, s, s); } else { g.fillStyle = p.color; g.fill(); g.strokeStyle = '#0007'; g.lineWidth = u * .3; g.stroke(); } }
        else if (p.kind === 'smoke') { g.globalAlpha = .5 * Math.sin(Math.PI * q); const r = p.size * u * (1 + q * 2.4), gr = g.createRadialGradient(p.x * u, p.y * u, 0, p.x * u, p.y * u, r); gr.addColorStop(0, p.color); gr.addColorStop(1, p.color + '00'); g.fillStyle = gr; g.beginPath(); g.arc(p.x * u, p.y * u, r, 0, TAU); g.fill(); }
        else if (p.kind === 'coin') { g.globalAlpha = fade; g.translate(p.x * u, p.y * u); g.rotate(p.tilt); const w = Math.cos(p.rot * 1.4), r = p.size * u; g.scale(Math.max(.12, Math.abs(w)), 1); const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, '#fff3a8'); gr.addColorStop(.5, '#ffc400'); gr.addColorStop(1, '#a86b00'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.lineWidth = r * .16; g.strokeStyle = '#ffe680'; g.beginPath(); g.arc(0, 0, r * .68, 0, TAU); g.stroke(); g.fillStyle = '#9a6200'; g.font = `900 ${r * 1.1}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♛', 0, r * .05); }
        else if (p.kind === 'star') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.sin(Math.PI * q); g.translate(p.x * u, p.y * u); g.rotate(p.rot); const r = p.size * u * Math.sin(Math.PI * q); g.fillStyle = p.color; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, rr = i % 2 ? r * .18 : r; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); }
        else if (p.kind === 'draw') p.draw(p, q);
        g.restore();
      }
    },
    post() { if (flash > .02) E.fill(flashColor, Math.min(.92, flash)); },
    offset() { return shake > .05 ? [rnd(-shake, shake), rnd(-shake, shake)] : [0, 0]; },
  };
  return E;
}

/* ---------- shared pieces of choreography ---------- */
// jagged line by midpoint displacement
function jag(x1, y1, x2, y2, d) { if (d < 1.2) return [[x2, y2]]; const mx = (x1 + x2) / 2 + rnd(-d, d), my = (y1 + y2) / 2 + rnd(-d, d) * .5; return [...jag(x1, y1, mx, my, d / 2), ...jag(mx, my, x2, y2, d / 2)]; }
function strokeBolt(E, pts, color, w, alpha) {
  const { g, u } = E; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(alpha); g.lineJoin = 'round'; g.lineCap = 'round';
  for (const [lw, c] of [[w * 3.2, color + '55'], [w * 1.4, color], [w * .55, '#fff']]) { g.strokeStyle = c; g.lineWidth = lw * u; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * u, y * u)); g.stroke(); }
  g.restore();
}
function cracks(x, y, n, len) { return Array.from({ length: n }, (_, i) => { const a = i / n * TAU + rnd(-.25, .25), pts = [[x, y]]; let px = x, py = y, d = a; for (let s = 0; s < 6; s++) { d = a + rnd(-.6, .6); px += Math.cos(d) * len / 6 * rnd(.6, 1.4); py += Math.sin(d) * len / 6 * rnd(.6, 1.4); pts.push([px, py]); } return pts; }); }
function drawCracks(E, lines, p, color, glow) {
  const { g, u } = E; g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  for (const l of lines) { const upto = p * (l.length - 1); g.beginPath(); g.moveTo(l[0][0] * u, l[0][1] * u); for (let i = 1; i < l.length; i++) { const f = clamp(upto - i + 1); if (!f) break; g.lineTo((l[i - 1][0] + (l[i][0] - l[i - 1][0]) * f) * u, (l[i - 1][1] + (l[i][1] - l[i - 1][1]) * f) * u); } g.strokeStyle = '#0d0603'; g.lineWidth = 1.3 * u; g.stroke(); if (glow) { g.strokeStyle = color + '55'; g.lineWidth = 2.2 * u; g.stroke(); g.strokeStyle = color; g.lineWidth = .55 * u; g.stroke(); } }
  g.restore();
}
// cut the king into jagged shards that fly apart
function shatter(E, x, y, force) {
  const N = 3, c = 12.5 / N, corner = [];
  for (let i = 0; i <= N; i++) { corner[i] = []; for (let j = 0; j <= N; j++) corner[i][j] = [-6.25 + i * c + (i && i < N ? rnd(-1, 1) : 0), -6.25 + j * c + (j && j < N ? rnd(-1, 1) : 0)]; }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const tri of [[corner[i][j], corner[i + 1][j], corner[i + 1][j + 1]], [corner[i][j], corner[i + 1][j + 1], corner[i][j + 1]]]) {
    const ox = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, oy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, a = Math.atan2(oy, ox) + rnd(-.4, .4), v = rnd(.4, 1) * force;
    E.add({ kind: 'shard', img: E.king, color: '#ddd', x: x + ox * 1.5, y: y + oy * 1.5, ox, oy, scale: 1.7, pts: tri.map(([px, py]) => [px - ox, py - oy]), vx: Math.cos(a) * v, vy: Math.sin(a) * v - force * 1.1, grav: 95, drag: .5, vr: rnd(-11, 11), life: rnd(1.8, 2.8) });
  }
}

/* ---------- the eight shows. Each returns the per-frame draw function. x, y = mated king (% of board). ---------- */
const SHOWS = {
  classic(E, x, y) {
    const dir = x > 50 ? -1 : 1, lines = cracks(x, y + 4, 9, 34);
    for (const t of [.25, .62]) E.when(t, () => { E.ring(x, y, '#ff2d3d', 24, .45, 3); E.shake(1.1); });
    E.when(1.45, () => { E.shake(3.6); E.flash(.55, '#ff3040'); E.ring(x, y + 4, '#fff', 60, .6); E.ring(x, y + 4, '#ff2d3d', 100, .95, 3.5); E.burst(x, y + 5, 60, { speed: 62, color: '#ff5a5a', kind: 'spark', size: 2.2, lift: 14 }); for (let i = 0; i < 26; i++) E.add({ kind: 'smoke', x: x + rnd(-8, 8), y: y + rnd(3, 7), vx: rnd(-18, 18), vy: rnd(-7, 1), drag: 2, size: rnd(3, 6), color: '#b9a48a', life: rnd(.8, 1.6) }); });
    return () => {
      const t = E.t, beat = Math.max(0, Math.sin((t - .25) * TAU / .37)) * (t < 1.4 ? 3 : 0);
      E.vignette(x, y, 9 - beat * .6 + 60 * (1 - eOut(at(t, 0, .7))), 34 + 70 * (1 - eOut(at(t, 0, .7))), '#000000', .9);
      E.vignette(50, 50, 30, 80, '#8a0010', at(t, 1.4, 1.6) * .75);
      if (t > 1.45) drawCracks(E, lines, eOut(at(t, 1.45, 1.8)), '#ff2d3d', true);
      const wob = Math.sin(t * 26) * .16 * at(t, .2, .9) * (1 - at(t, .9, 1)), fall = eIn(at(t, .95, 1.45)), bounce = t > 1.45 ? Math.abs(Math.sin((t - 1.45) * 11)) * .2 * Math.exp(-(t - 1.45) * 5) : 0;
      E.glow(x, y, 15, '#ff2d3d', .5 + beat * .15);
      E.drawKing(x, y, { pivot: .92, rot: wob + dir * (fall * 1.62 - bounce), scale: 1 + .28 * eOut(at(t, 0, .9)) });
      E.drawParts(); E.title(1.7, y > 50 ? 27 : 73, ['#ffffff', '#ff6b6b', '#c4001a']);
    };
  },

  confetti(E, x, y) {
    const paper = (px, py, a, v) => E.add({ kind: 'paper', x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 46, drag: 1.5, vr: rnd(-8, 8), flip: rnd(6, 16), size: rnd(1, 1.9), color: pick(PARTY), life: rnd(2.6, 4) });
    const streamer = (px, py, a, v, color) => { const tail = []; E.add({ kind: 'draw', x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 2.8, color, update(p, dt) { p.vx *= Math.exp(-1.4 * dt); p.vy = p.vy * Math.exp(-1.4 * dt) + 50 * dt; p.x += p.vx * dt + Math.sin(p.age * 13) * .35; p.y += p.vy * dt; tail.push([p.x, p.y]); if (tail.length > 22) tail.shift(); }, draw(p, q) { const { g, u } = E; g.globalAlpha = q < .7 ? 1 : (1 - q) / .3; g.strokeStyle = p.color; g.lineWidth = 1.1 * u; g.lineCap = 'round'; g.beginPath(); tail.forEach(([a1, b1], i) => g[i ? 'lineTo' : 'moveTo'](a1 * u, b1 * u)); g.stroke(); } }); };
    const fire = (side, power) => { const px = side < 0 ? 3 : 97, a0 = side < 0 ? -1.13 : -2.01; for (let i = 0; i < 110 * power; i++) paper(px, 98, a0 + rnd(-.38, .38), rnd(50, 195) * power); for (let i = 0; i < 6; i++) streamer(px, 98, a0 + rnd(-.3, .3), rnd(100, 180) * power, pick(PARTY)); E.burst(px, 97, 30, { speed: 70, color: '#ffe27a', kind: 'spark', lift: 40 }); E.shake(1.4); };
    E.when(.35, () => fire(-1, 1)); E.when(.6, () => fire(1, 1)); E.when(1.7, () => { fire(-1, .8); fire(1, .8); });
    for (let i = 0; i < 90; i++) E.when(1 + i * .02, () => E.add({ kind: 'paper', x: rnd(0, 100), y: -4, vx: rnd(-8, 8), vy: rnd(10, 25), grav: 16, drag: .6, vr: rnd(-6, 6), flip: rnd(5, 12), size: rnd(.9, 1.6), color: pick(PARTY), life: 3.5 }));
    const balloons = Array.from({ length: 9 }, (_, i) => ({ x: 6 + i * 11 + rnd(-3, 3), d: rnd(0, .9), v: rnd(30, 45), c: PARTY[i % 6], ph: rnd(0, TAU), r: rnd(5, 7) }));
    return () => {
      const { g, u, t } = E;
      E.fill('#1a0b2e', .35 * at(t, 0, .3));
      for (const b of balloons) { const bt = t - .5 - b.d; if (bt < 0) continue; const bx = b.x + Math.sin(bt * 2.4 + b.ph) * 3, by = 112 - bt * b.v; g.save(); g.strokeStyle = '#fff9'; g.lineWidth = .3 * u; g.beginPath(); g.moveTo(bx * u, (by + b.r * 1.2) * u); g.quadraticCurveTo((bx + Math.sin(bt * 5) * 3) * u, (by + b.r * 2.2) * u, bx * u, (by + b.r * 3.2) * u); g.stroke(); const gr = g.createRadialGradient((bx - b.r * .35) * u, (by - b.r * .45) * u, 0, bx * u, by * u, b.r * 1.3 * u); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, b.c); gr.addColorStop(1, '#0008'); g.fillStyle = b.c; g.beginPath(); g.ellipse(bx * u, by * u, b.r * u, b.r * 1.22 * u, 0, 0, TAU); g.fill(); g.fillStyle = gr; g.globalAlpha = .65; g.fill(); g.restore(); }
      const hop = t > .35 ? Math.abs(Math.sin((t - .35) * 7)) * 5 * Math.exp(-(t - .35) * 1.2) : 0; // the king gets startled and topples
      E.drawKing(x, y - hop, { pivot: .92, rot: (x > 50 ? -1 : 1) * 1.55 * eIn(at(t, 1.7, 2.15)) });
      E.drawParts(); E.title(.75, y > 50 ? 32 : 66, ['#fff6a8', '#ffc400', '#ff5d8f']);
    };
  },

  fireworks(E, x, y) {
    const stars = Array.from({ length: 80 }, () => ({ x: rnd(0, 100), y: rnd(0, 100), r: rnd(.15, .5), ph: rnd(0, TAU) }));
    const shell = (when, tx, ty, color, type, power = 1) => E.when(when, () => {
      E.add({ x: tx + rnd(-12, 12), y: 102, life: .55, size: 1.5, color: '#ffd9a0', trail: 1, tx, ty, sx: 0, update(p, dt) { if (!p.sx) p.sx = p.x; const q = eOut(clamp(p.age / p.life)); p.x = p.sx + (p.tx - p.sx) * q; p.y = 102 + (p.ty - 102) * q; if (p.age + dt >= p.life && !p.done) { p.done = 1; boom(); } } });
      const boom = () => {
        E.flash(.16 * power, color); E.shake(.9 * power); E.ring(tx, ty, color, 18 * power, .35);
        E.add({ x: tx, y: ty, life: .5, size: 9 * power, color, shrink: true });
        const n = Math.round(72 * power);
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU + rnd(-.05, .05), v = (type === 'ring' ? 62 : rnd(15, 72)) * power, c = type === 'multi' ? pick(PARTY) : type === 'willow' ? '#ffc55c' : color;
          E.add({ kind: 'spark', x: tx, y: ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: type === 'willow' ? 1.3 : 2.2, grav: type === 'willow' ? 34 : 22, life: type === 'willow' ? rnd(1.6, 2.3) : rnd(.9, 1.5), size: type === 'willow' ? 1.5 : 2.1, color: c, twinkle: true, trail: type === 'willow' ? .22 : .05 });
        }
        if (type === 'crackle') E.when(E.t + .65, () => { for (let i = 0; i < 70; i++) E.add({ kind: 'star', x: tx + rnd(-20, 20), y: ty + rnd(-16, 20), size: rnd(1.2, 3), color: '#fff3c0', life: rnd(.15, .6), rot: rnd(0, 1), grav: 12 }); });
      };
    });
    shell(.1, 24, 30, '#ff3d6e', 'peony'); shell(.45, 76, 24, '#2fa8ff', 'ring'); shell(.8, 50, 18, '#22e39a', 'crackle'); shell(1.15, 16, 56, '#ffd000', 'willow'); shell(1.4, 84, 60, '#b06cff', 'peony'); shell(1.75, x, y, '#ff8a00', 'multi', 1.25);
    for (let i = 0; i < 7; i++) shell(2.3 + i * .09, 12 + i * 12.7, rnd(12, 46), PARTY[i % 6], i % 2 ? 'peony' : 'ring', .8);
    shell(2.75, 50, 34, '#ffd000', 'willow', 1.5);
    return () => {
      const { t } = E;
      E.fill('#03041c', .86 * at(t, 0, .35));
      for (const s of stars) E.glow(s.x, s.y, s.r * 2.4, '#bcd4ff', (.35 + .35 * Math.sin(t * 4 + s.ph)) * at(t, 0, .5));
      E.drawKing(x, y, { alpha: 1 - at(t, 2.2, 2.3) });
      E.drawParts(); E.title(1.5, y > 50 ? 30 : 70, ['#ffffff', '#ffe27a', '#ff7a3d']);
    };
  },

  lightning(E, x, y) {
    const bolts = [], clouds = Array.from({ length: 26 }, (_, i) => ({ x: rnd(-10, 110), y: rnd(-6, 17), r: rnd(12, 24), v: (i % 2 ? 1 : -1) * rnd(3, 9), c: pick(['#1a2036', '#2b3352', '#10152a']) }));
    const lines = cracks(x, y + 3, 11, 30);
    const strike = (when, sx, w, big) => E.when(when, () => {
      const main = [[sx, -5], ...jag(sx, -5, x, y, 20)];
      const forks = Array.from({ length: big ? 6 : 3 }, () => { const [bx, by] = main[Math.floor(rnd(2, main.length - 3))] || main[0]; const ex = bx + rnd(-30, 30), ey = by + rnd(8, 28); return [[bx, by], ...jag(bx, by, ex, ey, 9)]; });
      bolts.push({ born: E.t, main, forks, w }); E.flash(big ? .95 : .6, '#dff3ff'); E.shake(big ? 4.5 : 2.2); E.burst(x, y, big ? 90 : 30, { speed: big ? 95 : 55, color: '#9fe3ff', kind: 'spark', size: 2, lift: 20 }); E.ring(x, y, '#8fd8ff', big ? 70 : 34, .5);
    });
    strike(.75, 20, .8); strike(1.05, 82, .9); strike(1.55, 50, 1.9, true); strike(1.72, 40, 1.2, true);
    E.when(1.75, () => { for (let i = 0; i < 30; i++) E.add({ kind: 'smoke', x: x + rnd(-4, 4), y: y + rnd(-2, 5), vx: rnd(-4, 4), vy: rnd(-22, -6), size: rnd(2.5, 5), color: '#2a2a30', life: rnd(1.2, 2.4) }); });
    return () => {
      const { g, u, t } = E;
      E.fill('#050a1e', .72 * at(t, 0, .5));
      for (const c of clouds) { const gr = g.createRadialGradient((c.x + c.v * t) * u, c.y * u, 0, (c.x + c.v * t) * u, c.y * u, c.r * u); gr.addColorStop(0, c.c); gr.addColorStop(1, c.c + '00'); g.save(); g.globalAlpha = at(t, 0, .6); g.fillStyle = gr; g.beginPath(); g.arc((c.x + c.v * t) * u, c.y * u, c.r * u, 0, TAU); g.fill(); g.restore(); }
      g.save(); g.strokeStyle = '#a8c8ff'; g.globalAlpha = .35 * at(t, 0, .5); g.lineWidth = .25 * u; g.beginPath(); for (let i = 0; i < 90; i++) { const rx = (i * 37.7 + t * 40) % 120 - 10, ry = (i * 53.3 + t * (130 + i % 7 * 14)) % 115 - 8; g.moveTo(rx * u, ry * u); g.lineTo((rx + 1.6) * u, (ry + 5) * u); } g.stroke(); g.restore();
      if (t > 1.55) { drawCracks(E, lines, eOut(at(t, 1.55, 1.75)), '#5fd0ff', t < 3); E.vignette(x, y, 2, 14, '#000000', .0); E.glow(x, y + 4, 13, '#2b8cff', 1 - at(t, 1.6, 3.2)); }
      if (t < 1.55) E.glow(x, y, 6 + 12 * at(t, .7, 1.55), '#6ec6ff', at(t, .4, 1.5) * rnd(.6, 1));
      const zapped = t > 1.55 && t < 2.3, jx = zapped ? rnd(-.9, .9) : 0;
      E.drawKing(x + jx, y, { pivot: .92, scale: 1.15, filter: zapped ? (Math.random() < .5 ? 'invert(1) brightness(1.4)' : 'brightness(.15)') : t >= 2.3 ? 'brightness(.18)' : '', rot: (x > 50 ? -1 : 1) * 1.6 * eIn(at(t, 2.3, 2.8)) });
      if (t > 1.0 && t < 2.6 && Math.random() < .8) for (let i = 0; i < 3; i++) { const a = rnd(0, TAU), b = a + rnd(1, 3); strokeBolt(E, [[x + Math.cos(a) * 8, y + Math.sin(a) * 8], ...jag(x + Math.cos(a) * 8, y + Math.sin(a) * 8, x + Math.cos(b) * 8, y + Math.sin(b) * 8, 5)], '#6ec6ff', .35, .9); }
      for (const b of bolts) { const age = t - b.born; if (age > .42) continue; const a = (1 - age / .42) * (Math.random() < .25 ? .35 : 1); strokeBolt(E, b.main, '#57b8ff', b.w, a); for (const f of b.forks) strokeBolt(E, f, '#57b8ff', b.w * .4, a * .8); }
      E.drawParts(); E.title(1.9, y > 50 ? 34 : 68, ['#ffffff', '#8fe0ff', '#2b6bff']);
    };
  },

  topple(E, x, y) { // meteor shatter
    const from = x > 50 ? -15 : 115, lines = cracks(x, y + 2, 13, 42), HIT = 1.15; let hit = false;
    E.when(HIT, () => {
      hit = true; E.flash(.95, '#fff1d0'); E.shake(6); shatter(E, x, y, 48);
      E.ring(x, y, '#fff', 55, .5, 4); E.ring(x, y, '#ffb347', 95, .85, 4); E.ring(x, y, '#ff5a1f', 130, 1.2, 3);
      E.burst(x, y, 110, { speed: 105, color: '#ffb347', kind: 'spark', size: 2.4, lift: 25, life: 1.3 });
      for (let i = 0; i < 34; i++) { const a = rnd(0, TAU), v = rnd(25, 80), r = rnd(.8, 2.4); E.add({ kind: 'shard', color: pick(['#5a4636', '#3b2d22', '#7a634c']), x, y: y + 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 45, grav: 130, drag: .6, vr: rnd(-9, 9), pts: [[-r, -r * .6], [r * .8, -r], [r, r * .7], [-r * .5, r]], life: rnd(1.2, 2.2) }); }
      for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; E.add({ kind: 'smoke', x, y: y + 4, vx: Math.cos(a) * rnd(30, 55), vy: Math.sin(a) * rnd(12, 22), drag: 2.4, size: rnd(3.5, 7), color: '#9c8570', life: rnd(1, 2) }); }
    });
    for (let i = 0; i < 70; i++) E.when(.2 + i * (HIT - .2) / 70, () => { const p = eIn(at(E.t, .2, HIT)), mx = from + (x - from) * p, my = -18 + (y + 18) * p; for (let k = 0; k < 3; k++) E.add({ x: mx + rnd(-3, 3), y: my + rnd(-3, 3), vx: rnd(-8, 8), vy: rnd(-12, 2), life: rnd(.2, .6), size: rnd(2, 4.6), color: pick(['#ff3b00', '#ff8a00', '#ffd04a']), shrink: true }); E.add({ kind: 'smoke', x: mx, y: my, size: rnd(2, 4), color: '#3c302a', life: rnd(.6, 1.1) }); });
    return () => {
      const { g, u, t } = E;
      E.fill('#200a02', .55 * at(t, 0, .4));
      if (hit) { drawCracks(E, lines, eOut(at(t, HIT, HIT + .3)), '#ff7a1a', t < HIT + 1.6); const gr = g.createRadialGradient(x * u, y * u, 0, x * u, y * u, 11 * u); gr.addColorStop(0, '#120803'); gr.addColorStop(.7, '#2b160acc'); gr.addColorStop(1, '#2b160a00'); g.fillStyle = gr; g.beginPath(); g.arc(x * u, y * u, 11 * u, 0, TAU); g.fill(); E.glow(x, y, 14, '#ff6a00', 1 - at(t, HIT, HIT + 2)); }
      else {
        g.save(); g.globalAlpha = at(t, .2, HIT) * .55; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x * u, (y + 4) * u, (2 + 8 * at(t, .2, HIT)) * u, (1 + 3 * at(t, .2, HIT)) * u, 0, 0, TAU); g.fill(); g.restore();
        E.drawKing(x + Math.sin(t * 60) * .4 * at(t, .7, HIT), y, {});
      }
      E.drawParts();
      if (!hit && t > .2) { const p = eIn(at(t, .2, HIT)), mx = from + (x - from) * p, my = -18 + (y + 18) * p, r = 5 + 4 * p; E.glow(mx, my, r * 2.6, '#ff6a00', 1); g.save(); g.translate(mx * u, my * u); g.rotate(t * 9); const gr = g.createRadialGradient(-r * .3 * u, -r * .3 * u, 0, 0, 0, r * u); gr.addColorStop(0, '#ffe9a8'); gr.addColorStop(.35, '#c2530f'); gr.addColorStop(1, '#2a1206'); g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, rr = r * u * (i % 2 ? .82 : 1.05); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); g.restore(); }
      E.title(1.75, y > 50 ? 28 : 72, ['#fff2b0', '#ff9a1f', '#d12a00']);
    };
  },

  inferno(E, x, y) {
    const lines = cracks(x, y + 3, 10, 55);
    const flame = (px, py, size, vy, life) => E.add({ x: px, y: py, vx: rnd(-4, 4), vy, grav: -30, drag: .9, life, size, shrink: true, color: pick(['#ff2400', '#ff5a00', '#ff9100', '#ffc400']) });
    E.when(.45, () => { E.shake(2.4); E.flash(.5, '#ff8a00'); E.ring(x, y, '#ff7a00', 60, .6, 4); E.burst(x, y, 50, { speed: 60, color: '#ffc400', kind: 'spark', lift: 30 }); });
    E.when(1.9, () => { E.shake(3.5); E.flash(.65, '#ffb020'); E.ring(x, y, '#ffc400', 110, .9, 4); E.burst(x, y, 90, { speed: 85, color: '#ff8a00', kind: 'spark', lift: 45, life: 1.6 }); });
    const per = (n) => Math.floor(n * E.dt * 60 + Math.random()); // n per 60th of a second, whatever the frame rate
    return () => {
      const { g, u, t } = E, heat = at(t, .35, 1.4) * (1 - at(t, 3.6, 4.4));
      E.fill('#1c0300', .7 * at(t, 0, .5));
      drawCracks(E, lines, eOut(at(t, .15, 1.1)), '#ff6a00', true);
      if (t > .3 && t < 3.6) {
        for (const l of lines) if (Math.random() < .5 * heat * E.dt * 60) { const [px, py] = l[Math.floor(rnd(0, l.length))]; flame(px, py, rnd(1.2, 3), rnd(-25, -8), rnd(.3, .8)); }
        for (let i = per(4 * heat); i > 0; i--) flame(rnd(-2, 102), rnd(101, 108), rnd(2, 5.5), rnd(-52, -12), rnd(.4, 1)); // wall of fire
        for (let i = per(5); i > 0; i--) if (t > .45) flame(x + rnd(-5, 5), y + rnd(1, 6), rnd(2, 4.6), rnd(-38, -14), rnd(.4, .9));
        if (per(.5)) E.add({ x: rnd(0, 100), y: rnd(60, 104), vx: rnd(-6, 6), vy: rnd(-45, -18), drag: .2, life: rnd(1, 2), size: rnd(.4, 1), color: '#ffb000' });
        if (per(.2) && t > 1) E.add({ kind: 'smoke', x: x + rnd(-10, 10), y: y - rnd(4, 12), vx: rnd(-5, 5), vy: rnd(-24, -12), size: rnd(4, 8), color: '#140c0a', life: rnd(1.2, 2.2) });
      }
      E.drawParts();
      const burn = at(t, .9, 2.2); // king chars, then dissolves top-down into ash
      if (burn < 1) { g.save(); g.beginPath(); g.rect((x - 12) * u, (y - 7 + 14 * burn) * u, 24 * u, 30 * u); g.clip(); E.drawKing(x + rnd(-.35, .35) * at(t, .5, 1.5), y, { scale: 1.2, filter: `brightness(${1 - .8 * at(t, .5, 1.5)}) sepia(${at(t, .5, 1)}) saturate(3)` }); g.restore(); if (burn > 0) { for (let i = per(3); i > 0; i--) E.add({ kind: 'shard', color: pick(['#222', '#444', '#1a1010']), x: x + rnd(-4, 4), y: y - 7 + 14 * burn, vx: rnd(-12, 18), vy: rnd(-26, -8), grav: -4, drag: .8, vr: rnd(-6, 6), pts: [[-.6, -.4], [.7, -.2], [0, .7]], life: rnd(.8, 1.7) }); E.glow(x, y - 7 + 14 * burn, 6, '#ffb000', .9); } }
      E.vignette(50, 50, 34, 74, '#ff3a00', heat * (.45 + .1 * Math.sin(t * 17)));
      E.title(2.0, y > 50 ? 33 : 62, ['#fff7c2', '#ffae00', '#e02000']);
    };
  },

  galaxy(E, x, y) {
    const BOOM = 2.15, stars = Array.from({ length: 110 }, () => ({ x: rnd(0, 100), y: rnd(0, 100), r: rnd(.2, .7), ph: rnd(0, TAU) }));
    const disc = Array.from({ length: 260 }, () => ({ a: rnd(0, TAU), r: rnd(6, 62), s: rnd(.35, 1.15), c: pick(['#b06cff', '#00d4ff', '#f107a3', '#ffffff', '#6a5cff']) }));
    E.when(BOOM, () => {
      E.flash(1, '#f4eaff'); E.shake(5.5); for (const [c, m, d] of [['#fff', 60, .5], ['#b06cff', 100, .9], ['#00d4ff', 140, 1.2], ['#f107a3', 80, 1]]) E.ring(x, y, c, m, d, 4);
      for (let i = 0; i < 230; i++) { const a = rnd(0, TAU), v = rnd(20, 130); E.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.4, life: rnd(.8, 2), size: rnd(1, 2.6), color: pick(['#b06cff', '#00d4ff', '#f107a3', '#ffffff']), twinkle: true }); }
      for (let i = 0; i < 44; i++) E.add({ kind: 'smoke', x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: rnd(-28, 28), vy: rnd(-28, 28), drag: 1.5, size: rnd(5, 10), color: pick(['#7a2cff', '#c0126e', '#0a6dc2']), life: rnd(1.6, 2.6) });
      for (let i = 0; i < 40; i++) E.add({ kind: 'star', x: rnd(3, 97), y: rnd(3, 97), size: rnd(1.5, 4.5), color: '#fff', life: rnd(.6, 2), rot: rnd(0, 1) });
    });
    return () => {
      const { g, u, t } = E, open = eOut(at(t, .15, 1)), pull = eIn(at(t, .5, BOOM)), live = t < BOOM;
      E.fill('#06021a', .92 * at(t, 0, .5));
      for (const s of stars) { const k = live ? 1 - pull * .55 : 1, sx = x + (s.x - x) * k, sy = y + (s.y - y) * k; E.glow(sx, sy, s.r * 2.2, '#cfe0ff', .45 + .4 * Math.sin(t * 5 + s.ph)); }
      if (live) {
        g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.globalAlpha = .75; g.lineWidth = .65 * u;
        const paths = {};
        for (const d of disc) { d.a += E.dt * (26 + 90 * pull) / (d.r + 4) * d.s; const r = d.r * (1 - pull * .82) * open, r2 = r * 1.03, da = .1 + .35 * pull + 3 / (d.r + 6), path = paths[d.c] || (paths[d.c] = new Path2D()); path.moveTo((x + Math.cos(d.a) * r) * u, (y + Math.sin(d.a) * r * .55) * u); path.lineTo((x + Math.cos(d.a - da) * r2) * u, (y + Math.sin(d.a - da) * r2 * .55) * u); }
        for (const c in paths) { g.strokeStyle = c; g.stroke(paths[c]); }
        g.restore();
        const R = (3 + 6 * open) * (1 - at(t, BOOM - .22, BOOM) * .9);
        E.glow(x, y, R * 2.7, '#8a3cff', open); g.fillStyle = '#000'; g.beginPath(); g.arc(x * u, y * u, R * u, 0, TAU); g.fill();
        g.save(); g.strokeStyle = '#e9d0ff'; g.lineWidth = .7 * u; g.beginPath(); g.arc(x * u, y * u, R * 1.08 * u, 0, TAU); g.stroke(); g.restore();
        const s = eIn(at(t, .7, 1.85)); E.drawKing(x + Math.cos(t * 9) * 7 * Math.sin(Math.PI * s), y + Math.sin(t * 9) * 4 * Math.sin(Math.PI * s), { rot: s * 16, scale: 1.2 * (1 - s) });
      } else {
        const q = at(t, BOOM, BOOM + 1.6); g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x * u, y * u); g.rotate(t * .5);
        for (let i = 0; i < 14; i++) { g.rotate(TAU / 14); g.globalAlpha = (1 - q) * .55; const gr = g.createLinearGradient(0, 0, 90 * u, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#b06cff00'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(90 * u, -(i % 2 ? 2 : 6) * u); g.lineTo(90 * u, (i % 2 ? 2 : 6) * u); g.fill(); }
        g.restore(); E.glow(x, y, 26 * (1 - q) + 6, '#d9b8ff', 1 - q * .7);
      }
      E.drawParts(); E.title(BOOM + .2, y > 50 ? 30 : 70, ['#ffffff', '#d4a8ff', '#00c2ff']);
    };
  },

  royal(E, x, y) {
    const LAND = 1.25, cy = 30;
    const coin = (px, py, vx, vy) => E.add({ kind: 'coin', x: px, y: py, vx, vy, grav: 115, drag: .25, size: rnd(1.8, 3.6), rot: rnd(0, TAU), vr: rnd(4, 11), tilt: rnd(-.5, .5), life: rnd(2.6, 3.8), update(p, dt) { p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.y > 98 - p.size && p.vy > 0) { p.y = 98 - p.size; p.vy *= -.48; p.vx *= .75; p.vr *= .7; if (Math.abs(p.vy) < 8) p.vy = 0; } } });
    E.when(LAND, () => { E.flash(.65, '#ffe9a0'); E.shake(3.2); E.ring(50, cy, '#ffd000', 70, .8, 4); E.ring(50, cy, '#fff', 40, .5); E.burst(50, cy, 90, { speed: 80, color: '#ffd000', kind: 'spark', size: 2.2 }); for (let i = 0; i < 70; i++) coin(50 + rnd(-10, 10), cy + 6, rnd(-55, 55), rnd(-95, -20)); });
    for (let i = 0; i < 130; i++) E.when(1.4 + i * .014, () => coin(rnd(2, 98), rnd(-14, -4), rnd(-6, 6), rnd(10, 40)));
    for (let i = 0; i < 70; i++) E.when(.6 + i * .045, () => E.add({ kind: 'star', x: rnd(4, 96), y: rnd(4, 92), size: rnd(1.5, 4.5), color: pick(['#fff', '#ffe680']), life: rnd(.45, .9), rot: rnd(0, 1) }));
    const crown = (px, py, s, squash) => {
      const { g, u, t } = E; g.save(); g.translate(px * u, py * u); g.scale(s * u * (1 + squash * .3), s * u * (1 - squash * .3));
      const gr = g.createLinearGradient(-16, -12, 16, 12); gr.addColorStop(0, '#fff6b8'); gr.addColorStop(.35, '#ffcc1a'); gr.addColorStop(.7, '#c98a00'); gr.addColorStop(1, '#ffe169');
      const body = () => { g.beginPath(); g.moveTo(-14, 9); g.lineTo(-17, -9); g.lineTo(-8, -1); g.lineTo(0, -14); g.lineTo(8, -1); g.lineTo(17, -9); g.lineTo(14, 9); g.closePath(); };
      g.shadowColor = '#ffb300'; g.shadowBlur = 5 * u; body(); g.fillStyle = gr; g.fill(); g.shadowBlur = 0; g.lineJoin = 'round'; g.lineWidth = 1; g.strokeStyle = '#6b4300'; g.stroke();
      g.fillStyle = gr; g.fillRect(-14.5, 8, 29, 5); g.strokeRect(-14.5, 8, 29, 5);
      for (const [dx, dy, r] of [[-17, -10, 2.2], [0, -15.5, 2.6], [17, -10, 2.2]]) { g.beginPath(); g.arc(dx, dy, r, 0, TAU); g.fillStyle = gr; g.fill(); g.stroke(); }
      for (const [dx, dy, r, c] of [[0, 2, 3.4, '#e5124a'], [-8.5, 4, 2.1, '#1597ff'], [8.5, 4, 2.1, '#12c97a'], [-7, 10.5, 1.4, '#e5124a'], [0, 10.5, 1.4, '#1597ff'], [7, 10.5, 1.4, '#12c97a']]) { g.beginPath(); g.arc(dx, dy, r, 0, TAU); g.fillStyle = c; g.fill(); g.lineWidth = .6; g.stroke(); g.beginPath(); g.arc(dx - r * .3, dy - r * .35, r * .3, 0, TAU); g.fillStyle = '#fffc'; g.fill(); }
      body(); g.clip(); const sx = ((t * 1.3) % 2) * 60 - 40; g.globalAlpha = .65; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(sx, -16); g.lineTo(sx + 5, -16); g.lineTo(sx - 5, 14); g.lineTo(sx - 10, 14); g.fill();
      g.restore();
    };
    return () => {
      const { g, u, t } = E;
      E.fill('#1d0f00', .7 * at(t, 0, .5));
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(50 * u, cy * u); g.rotate(t * .45);
      for (let i = 0; i < 18; i++) { g.rotate(TAU / 18); const gr = g.createLinearGradient(0, 0, 95 * u, 0); gr.addColorStop(0, '#ffd24a'); gr.addColorStop(1, '#ffd24a00'); g.fillStyle = gr; g.globalAlpha = .3 * at(t, .3, 1.3); g.beginPath(); g.moveTo(0, 0); g.lineTo(95 * u, -6 * u); g.lineTo(95 * u, 6 * u); g.fill(); }
      g.restore();
      E.drawKing(x, y, { pivot: .92, rot: (x > 50 ? -1 : 1) * 1.6 * eIn(at(t, LAND, LAND + .45)), alpha: 1 - at(t, 2.2, 2.6) });
      const drop = at(t, .35, LAND), after = t - LAND;
      const py = after < 0 ? -25 + (cy + 25) * eIn(drop) : cy - Math.abs(Math.sin(after * 9)) * 7 * Math.exp(-after * 4) + Math.sin(after * 2.5) * .8;
      E.glow(50, py, 30, '#ffb300', at(t, .5, 1.3) * .75);
      E.drawParts();
      if (t > .35) crown(50, py, .95, after > 0 ? Math.sin(after * 22) * Math.exp(-after * 8) : 0);
      E.title(1.45, 58, ['#fffbe0', '#ffd000', '#b57200']);
    };
  },
};

/* x, y: centre of the mated king in % of the board. key: its piece class, e.g. 'bK'. */
export function playMate(board, kind, x, y, key) {
  if (!board || !board.isConnected) return null;
  board._mfx && board._mfx.stop();
  const S = board.clientWidth || 400, dpr = Math.min(1.25, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas'); cv.className = 'mfx'; cv.width = cv.height = Math.round(S * dpr); board.appendChild(cv);
  const g = cv.getContext('2d');
  const real = [...board.querySelectorAll('.layer .piece.' + key)], sample = real[0];
  const url = sample && (getComputedStyle(sample).backgroundImage.match(/url\("(.*)"\)/) || [])[1];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, DUR = calm ? 2 : 4.8;
  let E = null, draw = null, raf = 0, dead = false, last = 0, born = 0, simulated = 0;
  const handle = {
    stop() { if (dead) return; dead = true; cancelAnimationFrame(raf); cv.remove(); real.forEach(p => { p.style.visibility = ''; }); board.style.transform = ''; board._mfx = null; },
    advance(dt) { // move the show on by dt seconds and draw exactly one frame
      if (!E || dead) return;
      simulated += dt; E.t = simulated; E.dt = dt; E.step(dt);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, S, S); g.save(); const [dx, dy] = E.offset(); g.translate(dx * E.u, dy * E.u);
      g.globalAlpha = 1; draw(); E.post(); g.restore();
      cv.style.opacity = 1 - at(simulated, DUR - .5, DUR);
      board.style.transform = E.quake > .05 ? `translate(${rnd(-E.quake, E.quake) * E.u * .5}px,${rnd(-E.quake, E.quake) * E.u * .5}px)` : '';
    },
    seek(to) { while (!dead && E && simulated < to) handle.advance(STEP); }, // frame-by-frame, for checking a moment
    ready: null,
  };
  board._mfx = handle;
  const loop = (now) => {
    if (dead) return; if (!board.isConnected) return handle.stop();
    const dt = last ? Math.min(.1, Math.max(.001, (now - last) / 1000)) : STEP; last = now; // slow devices: fewer frames, never a backlog
    if (E) E.quality = dt > .028 ? Math.max(.3, E.quality * .85) : Math.min(1, E.quality + .02); // fewer particles if frames run long
    handle.advance(dt); born = born || now;
    if (simulated >= DUR || now - born > DUR * 2000) return handle.stop(); // never linger on a struggling device
    raf = requestAnimationFrame(loop);
  };
  handle.ready = new Promise((resolve) => {
    const begin = (img) => {
      if (dead) return resolve(handle);
      E = engine(g, S, img); if (img) real.forEach(p => { p.style.visibility = 'hidden'; });
      draw = calm ? () => { E.fill('#000', .5 * at(E.t, 0, .3)); E.drawKing(x, y, { pivot: .92, rot: 1.55 }); E.title(0, y > 50 ? 30 : 70, ['#fff', '#ffd76a', '#ff9d2e']); } : SHOWS[SHOWS[kind] ? kind : 'classic'](E, x, y);
      raf = requestAnimationFrame(loop); resolve(handle);
    };
    if (!url) return begin(null);
    const img = new Image(); img.onload = () => begin(img); img.onerror = () => begin(null); img.src = url;
  });
  return handle;
}
