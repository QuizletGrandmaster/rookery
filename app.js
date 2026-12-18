import { Stockfish } from './sf.js';
import { loadBook, bookReady, inBook, nameAt, bookMoves, lookupOpening } from './book.js';
import { Chess } from './vendor/chess.js';
import * as BE from './backend.js';
import { ADS } from './ads-config.js';
import { MATE_FX, playMate } from './fx.js';
const CLOUD = await BE.init(); // signs the player in (or falls back to local demo mode) before anything reads saved data
const isCloud = CLOUD.mode === 'cloud';
import { Board } from './board.js';
import { PIECE_SETS, pieceUrl, loadSet, BOARDS, boardById, boardBackground } from './themes.js';

/* ============ helpers ============ */
const $ = (s, r = document) => r.querySelector(s);
function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in a) {
    if (k === 'class') e.className = a[k]; else if (k === 'html') e.innerHTML = a[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), a[k]); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k] === true ? '' : a[k]);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const toast = (m) => { const d = h('div', {}, m); $('#toast').append(d); setTimeout(() => d.remove(), 3600); };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tcName = (t, i) => `${t < 1 ? '¼' : t}+${i}`;
const KEYS = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
function fmtClock(ms) {
  if (ms < 0) ms = 0;
  if (ms < 10000) return Math.floor(ms / 1000) + '.' + Math.floor(ms % 1000 / 100);
  const s = Math.ceil(ms / 1000); const m = Math.floor(s / 60);
  return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0');
}
function replay(sans) {
  const c = new Chess(); const fens = [c.fen()], verbose = [];
  for (const s of sans) { const v = c.move(s); verbose.push(v); fens.push(c.fen()); }
  return { fens, verbose, chess: c };
}
function kingSq(fen, color) {
  const b = new Chess(fen).board();
  for (const r of b) for (const p of r) if (p && p.type === 'k' && p.color === color) return p.square;
}
const START = { p: 8, n: 2, b: 2, r: 2, q: 1 }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
function captured(fen) { // pieces captured BY white (black pieces missing) and BY black
  const cnt = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(' ')[0]) { const l = ch.toLowerCase(); if (START[l] !== undefined && /[a-z]/i.test(ch)) cnt[ch === l ? 'b' : 'w'][l]++; }
  const out = { w: [], b: [] }; let diff = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const bl = Math.max(0, START[t] - cnt.b[t]), wl = Math.max(0, START[t] - cnt.w[t]);
    for (let i = 0; i < bl; i++) out.w.push('b' + t.toUpperCase()); for (let i = 0; i < wl; i++) out.b.push('w' + t.toUpperCase());
    diff += (bl - wl) * VAL[t];
  }
  return { ...out, diff };
}
const ls = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} BE.onLocalWrite(k, v); };
function showText(title, text) { // downloads are blocked in the sandbox: show selectable text + Copy
  const ta = h('textarea', { readonly: true, style: 'min-height:220px' }); ta.value = text;
  modal(h('div', {}, h('h2', {}, title), ta, h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { ta.select(); try { navigator.clipboard.writeText(text).then(() => toast('Copied')).catch(() => toast('Press Ctrl/Cmd+C to copy')); } catch { toast('Press Ctrl/Cmd+C to copy'); } } }, 'Copy'))));
}
function modal(content) { $('#modalBody').replaceChildren(content); $('#modal').hidden = false; }
$('#modalX').onclick = () => $('#modal').hidden = true;
$('#modal').onclick = (e) => { if (e.target.id === 'modal') $('#modal').hidden = true; };

/* ============ settings / themes ============ */
const S = Object.assign({ fx: true, evalbar: false, font: 'fraunces', scheme: 'kiwi', piece: 'cburnett', board: 'green', custom: ['#f0d9b5', '#b58863'], coords: true, sound: true, hl: true, anim: true }, (ls('settings') ? JSON.parse(ls('settings')) : {}));
/* ============ colour schemes (Monkeytype-style) ============ */
// [id, name, background, main/accent, text]
const SCHEMES = [
  ['kiwi', 'Kiwi', '#eef2dd', '#6f9f1e', '#2d3720'], ['kiwi-dark', 'Kiwi Dark', '#262a1e', '#a3c93a', '#e7ebd2'], ['serika', 'Serika Dark', '#323437', '#e2b714', '#d1d0c5'], ['serika-light', 'Serika', '#e1e1e3', '#e2b714', '#323437'],
  ['dark', 'Dark', '#111111', '#eeeeee', '#d8d8d8'], ['nord', 'Nord', '#242933', '#88c0d0', '#d8dee9'], ['dracula', 'Dracula', '#282a36', '#bd93f9', '#f8f8f2'],
  ['catppuccin', 'Catppuccin', '#1e1e2e', '#cba6f7', '#cdd6f4'], ['gruvbox', 'Gruvbox Dark', '#282828', '#d79921', '#ebdbb2'], ['gruvbox-light', 'Gruvbox Light', '#fbf1c7', '#689d6a', '#3c3836'],
  ['solarized', 'Solarized Dark', '#002b36', '#b58900', '#93a1a1'], ['solarized-light', 'Solarized Light', '#fdf6e3', '#b58900', '#586e75'], ['tokyo', 'Tokyo Night', '#1a1b26', '#7aa2f7', '#c0caf5'],
  ['monokai', 'Monokai', '#272822', '#a6e22e', '#f8f8f2'], ['rose-pine', 'Rosé Pine', '#191724', '#ebbcba', '#e0def4'], ['rose-dawn', 'Rosé Pine Dawn', '#faf4ed', '#d7827e', '#575279'],
  ['matrix', 'Matrix', '#050805', '#15ff00', '#c8ffc4'], ['terminal', 'Terminal', '#191a1b', '#79a617', '#e7eae0'], ['botanical', 'Botanical', '#6f918d', '#f1f6f5', '#f1f6f5'],
  ['olive', 'Olive', '#e9e5cc', '#7d8059', '#373731'], ['mizu', 'Mizu', '#afcbdd', '#fcfbf6', '#2b303b'], ['bento', 'Bento', '#2d394d', '#ff7a90', '#fffaf8'],
  ['carbon', 'Carbon', '#313131', '#f66e0d', '#f5e6c8'], ['cyberspace', 'Cyberspace', '#181c18', '#00ce7c', '#c4b5e8'], ['laser', 'Laser', '#221b44', '#00b4c7', '#dbe7e8'],
  ['strawberry', 'Strawberry', '#342428', '#ff5d73', '#f5dde0'], ['lavender', 'Lavender', '#a8a1bf', '#f1f0f5', '#2f2a41'], ['midnight', 'Midnight', '#0b0e13', '#6d85b6', '#a8b4cb'],
  ['nautilus', 'Nautilus', '#132237', '#ffc20e', '#e6e9ee'], ['voc', 'Voc', '#190618', '#e0caac', '#e8d8c2'], ['samurai', 'Red Samurai', '#84202c', '#c79e6e', '#e2dad0'],
  ['aurora', 'Aurora', '#011926', '#00e980', '#e8f4f2'], ['copper', 'Copper', '#2d2019', '#d98c4a', '#efe0cf'], ['deep-sea', 'Deep Sea', '#0d2b36', '#4fd1c5', '#d4eef0'],
  ['paper', 'Paper', '#eeeeee', '#444444', '#444444'], ['ink', 'Ink & Rust', '#f4efe6', '#b3472c', '#2a2623'], ['sweden', 'Sweden', '#1b2b4a', '#ffcd00', '#f1f1e8'],
  ['mocha', 'Mocha', '#2b211c', '#c69b7b', '#eadccd'], ['sakura', 'Sakura', '#fbeef0', '#d9667d', '#4a3a40'], ['graphite', 'Graphite', '#2a2b2e', '#8ab4f8', '#dcdde0'],
];
const hex = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mixC = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const lumOf = (c) => { const [r, g, b] = hex(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
function applyScheme(id = S.scheme) {
  const sc = SCHEMES.find(x => x[0] === id) || SCHEMES[0]; const [, , bg, main, text] = sc;
  const light = lumOf(bg) > .4, up = light ? '#000000' : '#ffffff', r = document.documentElement.style;
  const set = (k, v) => r.setProperty(k, v);
  set('--bg', bg); set('--side', light ? mixC(bg, '#000000', .05) : mixC(bg, '#000000', .25)); set('--surface', mixC(bg, up, light ? .035 : .045)); set('--surface2', mixC(bg, up, light ? .075 : .085)); set('--surface3', mixC(bg, up, light ? .13 : .14));
  set('--line', mixC(bg, up, light ? .12 : .12)); set('--line2', mixC(bg, up, light ? .22 : .22)); set('--txt', text); set('--dim', mixC(text, bg, .4)); set('--dim2', mixC(text, bg, .62));
  set('--accent', main); const a2 = mixC(main, '#000000', light ? .1 : .22); set('--accent2', a2); set('--accent-ink', lumOf(main) > .42 ? '#14170c' : '#ffffff'); set('--accent2-ink', lumOf(a2) > .42 ? '#14170c' : '#ffffff');
  set('--red', light ? '#c0392b' : '#e0685e'); set('--amber', light ? '#a8741a' : '#e0b04a'); set('--blue', light ? '#2f6db5' : '#7aa6d6');
  r.colorScheme = light ? 'light' : 'dark';
}

// Font presets: [id, name, body font, display font (headings, numbers, brand), Google Fonts families]
const SYS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const FONTS = [
  ['fraunces', 'Fraunces + DM Sans', "'DM Sans'", "Fraunces, Georgia, serif", ['Fraunces:wght@400;700', 'DM+Sans:wght@400;500;700']],
  ['editorial', 'Editorial', "'Source Sans 3'", "'Playfair Display', Georgia, serif", ['Playfair+Display:wght@400;700', 'Source+Sans+3:wght@400;600;700']],
  ['inscription', 'Inscription', "Lato", "Cinzel, Georgia, serif", ['Cinzel:wght@400;700', 'Lato:wght@400;700']],
  ['garamond', 'Garamond', "Karla", "'Cormorant Garamond', Georgia, serif", ['Cormorant+Garamond:wght@400;700', 'Karla:wght@400;500;700']],
  ['newspaper', 'Newspaper', "'Libre Franklin'", "'Libre Baskerville', Georgia, serif", ['Libre+Baskerville:wght@400;700', 'Libre+Franklin:wght@400;500;700']],
  ['slab', 'Slab', "Karla", "'Zilla Slab', serif", ['Zilla+Slab:wght@400;700', 'Karla:wght@400;500;700']],
  ['grotesk', 'Grotesk', "'DM Sans'", "Syne, sans-serif", ['Syne:wght@400;700', 'DM+Sans:wght@400;500;700']],
  ['retro', 'Retro Terminal', "'Space Grotesk'", "'Space Mono', monospace", ['Space+Mono:wght@400;700', 'Space+Grotesk:wght@400;500;700']],
  ['typewriter', 'Typewriter', "'IBM Plex Mono'", "'Special Elite', monospace", ['Special+Elite', 'IBM+Plex+Mono:wght@400;500;700']],
  ['techno', 'Techno', "Rajdhani", "Orbitron, sans-serif", ['Orbitron:wght@400;700', 'Rajdhani:wght@400;500;700']],
  ['rounded', 'Rounded', "Nunito", "Fredoka, sans-serif", ['Fredoka:wght@400;700', 'Nunito:wght@400;600;700']],
  ['geometric', 'Geometric', "Outfit", "Outfit, sans-serif", ['Outfit:wght@400;500;700']],
  ['deco', 'Art Deco', "'Josefin Sans'", "'Josefin Sans', sans-serif", ['Josefin+Sans:wght@400;700']],
  ['handwritten', 'Handwritten', "Quicksand", "Caveat, cursive", ['Caveat:wght@400;700', 'Quicksand:wght@400;500;700']],
  ['mono', 'All Mono', "'JetBrains Mono'", "'JetBrains Mono', monospace", ['JetBrains+Mono:wght@400;700']],
  ['inter', 'Inter (plain)', "Inter", "Inter, sans-serif", ['Inter:wght@400;500;700']],
  ['system', 'System UI', SYS, SYS, []],
];
const fontCss = (f) => f[4].length ? `https://fonts.googleapis.com/css2?${f[4].map(x => 'family=' + x).join('&')}&display=swap` : null;
function loadFont(f) { const u = fontCss(f); if (u && !document.getElementById('gf-' + f[0])) { const l = document.createElement('link'); l.id = 'gf-' + f[0]; l.rel = 'stylesheet'; l.href = u; document.head.append(l); } }
function applyFont() {
  const f = FONTS.find(x => x[0] === S.font) || FONTS[0]; loadFont(f);
  const r = document.documentElement.style; r.setProperty('--font', f[2] + ', ' + SYS); r.setProperty('--font-display', f[3]);
}
function applyTheme() { applyScheme(); applyFont(); loadSet(S.piece).then(applyThemeNow); applyBoardNow(); }
function applyBoardNow() { const b = boardById(S.board); const root = document.documentElement; const cols = S.board === 'custom' ? { l: S.custom[0], d: S.custom[1] } : b; root.style.setProperty('--board-bg', boardBackground(S.board === 'custom' ? { id: 'custom' } : b, S.custom)); root.style.setProperty('--cl', cols.l || '#f0d9b5'); root.style.setProperty('--cd', cols.d || '#5a4030'); }
function applyThemeNow() {
  $('#pieceCss').textContent = KEYS.map(k => `.${k}{background-image:url(${pieceUrl(S.piece, k)})}`).join('\n');
  const b = boardById(S.board); const root = document.documentElement;
  const cols = S.board === 'custom' ? { l: S.custom[0], d: S.custom[1] } : b;
  root.style.setProperty('--board-bg', boardBackground(S.board === 'custom' ? { id: 'custom' } : b, S.custom));
  root.style.setProperty('--cl', cols.l || '#f0d9b5'); root.style.setProperty('--cd', cols.d || '#5a4030');
  document.body.classList.toggle('hide-hl', !S.hl); document.body.classList.toggle('noanim-all', !S.anim);
  lsSet('settings', JSON.stringify(S));
  window.dispatchEvent(new Event('themechange'));
}
applyTheme();


/* ============ sound ============ */
let actx;
function tone(f, d = .08, type = 'triangle', v = .15, delay = 0) {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d);
  } catch {}
}
/* Recorded effects in sounds/ (lichess "sfx" set by Enigmahack, AGPLv3+). The synth tones are the fallback while a file loads or if it can't play. */
const SFX = ['Move', 'Capture', 'Check', 'GenericNotify', 'LowTime', 'Victory', 'Defeat', 'Draw'], sfxBuf = {};
let sfxAsked = false, lowAt = 0;
function loadSfx() {
  if (sfxAsked) return; sfxAsked = true;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    for (const n of SFX) fetch(`sounds/${n}.m4a`).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).then(b => { sfxBuf[n] = b; }).catch(() => {});
  } catch {}
}
/* Browsers keep audio locked until a real tap or key press, and iOS can re-lock it (calls, app switching), so try on every one. */
function unlockAudio() {
  if (!S.sound) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} // iOS: still audible with the silent switch on
  loadSfx(); if (actx && actx.state !== 'running') actx.resume().catch(() => {});
}
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlockAudio, true);
function testSound() {
  if (!S.sound) return toast('Turn on “Sounds” above first');
  unlockAudio(); setTimeout(() => {
    if (!actx || actx.state !== 'running') return toast('Your browser is blocking audio — tap again, or check the site’s sound permission');
    sample('Victory', () => tone(660, .5, 'sine', .3)); toast('Playing a test sound. Silent? Check your device volume and that the browser tab isn’t muted.');
  }, 250);
}
function sample(name, fallback) {
  if (!S.sound) return;
  loadSfx();
  if (!sfxBuf[name]) return fallback && fallback();
  try { if (actx.state !== 'running') actx.resume(); const src = actx.createBufferSource(); src.buffer = sfxBuf[name]; src.connect(actx.destination); src.start(); } catch {}
}
const snd = {
  move: () => sample('Move', () => tone(220, .06, 'triangle', .25)), capture: () => sample('Capture', () => tone(140, .12, 'sawtooth', .18)),
  check: () => sample('Check', () => tone(660, .1, 'square', .1)),
  end: (outcome) => sample(outcome === 'win' ? 'Victory' : outcome === 'loss' ? 'Defeat' : outcome === 'draw' ? 'Draw' : 'GenericNotify', () => tone(392, .25, 'sine', .2)),
  start: () => sample('GenericNotify', () => tone(440, .1, 'sine', .15)), brilliant: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .35, 'sine', .16, i * .07)); tone(2093, .6, 'triangle', .06, .35); },
  low: () => { if (Date.now() - lowAt > 8000) { lowAt = Date.now(); sample('LowTime', () => tone(1000, .05, 'square', .08)); } },
};
/* checkmate sound (checkmate.m4a), played with the checkmate animation */
let mateBuf = null, mateSrc = null;
async function mateSound() {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== 'running') actx.resume();
    mateBuf = mateBuf || await (await fetch('checkmate.m4a')).arrayBuffer().then(b => actx.decodeAudioData(b));
    try { mateSrc && mateSrc.stop(); } catch {}
    mateSrc = actx.createBufferSource(); mateSrc.buffer = mateBuf; mateSrc.connect(actx.destination); mateSrc.start();
  } catch (e) { console.warn('checkmate sound', e); }
}
// checkmate has its own sound (mateSound), so a mating move only plays the move itself
function moveSound(san) { if (/\+/.test(san)) snd.check(); else if (san.includes('x')) snd.capture(); else snd.move(); }
/* end-of-game jingle for a finished board: silent on checkmate, which mateSound covers */
function endSound(chess) { if (!chess.isCheckmate()) snd.end(chess.isDraw() ? 'draw' : undefined); }

/* ============ identity & local profile ============ */
const cat = (t, i) => { const e = t * 60 + 40 * i; return e < 180 ? 'bullet' : e < 480 ? 'blitz' : e < 1500 ? 'rapid' : 'classical'; };
const ME = Object.assign({ name: 'Guest' + (1000 + Math.floor(Math.random() * 9000)), ratings: { bullet: 600, blitz: 600, rapid: 600, classical: 600 }, rd: { bullet: 350, blitz: 350, rapid: 350, classical: 350 }, last: {}, stats: { w: 0, l: 0, d: 0 }, hist: [] }, ls('me') ? JSON.parse(ls('me')) : {});
if (!ME.ver) { // profile from before the Glicko system: untouched 1500s restart at 600; played ratings stay but are treated as uncertain
  ME.ver = 2; ME.rd = ME.rd || {}; ME.last = ME.last || {};
  for (const c of ['bullet', 'blitz', 'rapid', 'classical']) { if (ME.ratings[c] === 1500) { ME.ratings[c] = 600; ME.rd[c] = 350; } else ME.rd[c] = 200; }
}
const RD_C = 45; // rating deviation growth per month of inactivity
const effRd = (c) => { const rd = ME.rd[c] ?? 350, last = ME.last[c]; if (!last) return rd; return Math.min(350, Math.sqrt(rd * rd + RD_C * RD_C * Math.max(0, (Date.now() - last) / 2.592e9))); };
const effRds = () => Object.fromEntries(['bullet', 'blitz', 'rapid', 'classical'].map(c => [c, Math.round(effRd(c))]));
const GQ = Math.LN10 / 400, gfun = (rd) => 1 / Math.sqrt(1 + 3 * GQ * GQ * rd * rd / (Math.PI * Math.PI));
function glicko(r, rd, opR, opRd, sc) { const g = gfun(opRd), E = 1 / (1 + Math.pow(10, -g * (r - opR) / 400)), d2 = 1 / (GQ * GQ * g * g * E * (1 - E)), nrd = 1 / Math.sqrt(1 / (rd * rd) + 1 / d2); return { r: r + GQ * nrd * nrd * g * (sc - E), rd: Math.max(40, nrd) }; }
const provisional = (c) => effRd(c) > 110;

/* ---- backup / transfer ---- */
const HCAP = 1000, BK_KEYS = ['me', 'settings', 'pzStat', 'opProg', 'pzSeen', 'botTc', 'coachPause'];
let histWarned = false;
function backupText() {
  const data = {}; for (const k of BK_KEYS) { const v = k === 'me' ? JSON.stringify(ME) : k === 'settings' ? JSON.stringify(S) : ls(k); if (v != null) data[k] = v; }
  return JSON.stringify({ app: 'rookery', version: 1, exported: new Date().toISOString(), games: ME.hist.length, data }, null, 1);
}
function downloadJson(text) {
  try { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: `rookery-backup-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove(); toast('Backup file requested — if nothing downloads, use Copy and paste it into a .json file'); }
  catch { toast('Download blocked — use Copy and save the text as a .json file'); }
}
function showBackup(title, intro, text = backupText()) {
  const ta = h('textarea', { readonly: true, style: 'min-height:200px;font:12px monospace' }); ta.value = text;
  modal(h('div', {}, h('h2', {}, title), intro ? h('p', { class: 'dim small', style: 'margin:6px 0 10px' }, intro) : '', ta,
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => downloadJson(text) }, 'Save as .json file'), h('button', { onclick: () => { ta.select(); try { navigator.clipboard.writeText(text).then(() => toast('Copied — paste it into a .json file')).catch(() => toast('Press Ctrl/Cmd+C to copy')); } catch { toast('Press Ctrl/Cmd+C to copy'); } } }, 'Copy'))));
}
/* ============ COINS ============ */
// Coins are kept with your settings (so they follow your account). They only buy cosmetics, and like everything computed in the browser they are not cheat-proof.
const wallet = () => (S.wallet = S.wallet || { c: 0, own: ['classic'], eq: 'classic' });
const saveWallet = () => { lsSet('settings', JSON.stringify(S)); refreshSide(); };
function earn(n, why) { if (!(n > 0)) return; wallet().c += n; saveWallet(); toast(`🪙 +${n} coins — ${why}`); }
const BRILLIANT_COINS = 15;
const earnBrilliant = () => earn(BRILLIANT_COINS, 'brilliant move!');
/* online: 50 win, 30 draw, 20 loss (ratings do not matter). Bots and coaches pay less, more for stronger ones: a loss is worth 2 + elo/300, a draw 1.5×, a win 2×. */
function gameCoins(e) {
  if (!e || e.result === '*' || !e.sans || (e.sans.length < 10 && !/checkmate/i.test(e.reason || ''))) return 0; // tiny games pay nothing
  const me = e.me || 'w', outcome = e.result === '1/2-1/2' ? 'draw' : (e.result === '1-0') === (me === 'w') ? 'win' : 'loss';
  if (e.kind === 'online') return outcome === 'win' ? 50 : outcome === 'draw' ? 30 : 20;
  const m = String(me === 'w' ? e.b : e.w).match(/\((?:Bot|Coach) (\d+)/), base = 2 + Math.round(Math.min(3200, m ? +m[1] : 400) / 300);
  return Math.round(base * (outcome === 'win' ? 2 : outcome === 'draw' ? 1.5 : 1));
}
/* ---- checkmate animation on a live board ---- */
function mateFx(board, fen) {
  if (!board || board.mated === fen) return; board.mated = fen;
  const loser = fen.split(' ')[1], sq = kingSq(fen, loser); if (!sq) return;
  const at = board.sqPos(sq), x = (at.x / 100 + .5) * 12.5, y = (at.y / 100 + .5) * 12.5;
  setTimeout(() => { if (!board.el.isConnected) return; mateSound(); playMate(board.el, wallet().eq, x, y, loser + 'K'); }, 350);
}
function pushHist(e) {
  ME.hist.unshift(e); earn(gameCoins(e), e.result === '1/2-1/2' ? 'draw' : (e.result === '1-0') === ((e.me || 'w') === 'w') ? 'you won!' : 'game played');
  if (isCloud) { BE.addGame(e); ME.hist.length = Math.min(ME.hist.length, 300); return saveMe(); } // cloud: every game is stored in the account
  if (ME.hist.length > HCAP) {
    const full = backupText(); ME.hist.length = HCAP; saveMe();
    if (!histWarned) { histWarned = true; showBackup('Your game history is full', `Rookery keeps your latest ${HCAP.toLocaleString()} games. The oldest one was just removed — save this backup now to keep everything (it includes the game that was dropped).`, full); }
    else toast('History is full — the oldest game was removed. Save a backup in Options → Backup.');
  } else saveMe();
}
function restoreBackup(text) {
  let o; try { o = JSON.parse(text); } catch { return toast('That is not valid JSON'); }
  if (!o || o.app !== 'rookery' || !o.data || typeof o.data !== 'object') return toast('That file is not a Rookery backup');
  const ok = {}; for (const k of BK_KEYS) { if (typeof o.data[k] !== 'string') continue; try { JSON.parse(o.data[k]); } catch { if (k !== 'botTc' && k !== 'coachPause') return toast('Backup is damaged (' + k + ')'); } ok[k] = o.data[k]; }
  if (!ok.me) return toast('Backup has no profile data');
  RESTORING = true; for (const k in ok) lsSet(k, ok[k]); toast('Backup restored — reloading…'); setTimeout(() => location.reload(), 600);
}
function restoreDialog() {
  const ta = h('textarea', { placeholder: 'Paste backup JSON here, or choose the file below…', style: 'min-height:160px;font:12px monospace' });
  const f = h('input', { type: 'file', accept: '.json,application/json', onchange: (e) => { const fl = e.target.files[0]; if (!fl) return; const r = new FileReader(); r.onload = () => { ta.value = String(r.result); }; r.readAsText(fl); } });
  let armed = false; const btn = h('button', { class: 'primary', onclick: () => { if (!ta.value.trim()) return toast('Choose a file or paste the backup first'); if (!armed) { armed = true; btn.textContent = 'Click again — this replaces everything on this device'; return; } restoreBackup(ta.value); } }, 'Restore');
  modal(h('div', {}, h('h2', {}, 'Restore a backup'), h('p', { class: 'dim small', style: 'margin:6px 0 10px' }, 'Restoring replaces this device’s profile, game history, settings and training progress with the backup.'), f, ta, h('div', { class: 'row' }, btn)));
}
function backupPanel() {
  return h('div', { style: 'margin-top:18px' }, h('h3', {}, 'Backup & transfer'), h('p', { class: 'dim small', style: 'margin:4px 0 10px' }, `Everything lives in this browser: profile, ratings, up to ${HCAP.toLocaleString()} saved games, settings and puzzle/opening progress. Export it to a JSON file to keep a backup or move to another device, then restore it there.`),
    h('div', { class: 'row', style: 'margin-top:0' }, h('button', { class: 'primary', onclick: () => showBackup('Export backup', 'Save this as a .json file. To use it on another device, open Rookery there → Options → Backup → Restore.') }, 'Export backup'), h('button', { onclick: restoreDialog }, 'Restore backup…')));
}
function recordGame(g) { // bots + coaches: g = {kind, w, b, result, reason, sans, tcl}
  pushHist({ id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), rated: false, date: Date.now(), ...g });
}
let RESTORING = false;
const saveMe = () => { if (RESTORING) return; lsSet('me', JSON.stringify(ME)); refreshSide(); };
const cid = isCloud ? CLOUD.uid : Math.random().toString(36).slice(2, 10);

/* ============ peer-to-peer networking (artifact "room" capability) ============ */
// Players find each other through presence (open seeks / live games) and exchange moves as room messages.
// Outside the artifact (local testing) a BroadcastChannel stands in for the room.
let room = null, peers = [], netState = 'connecting';
let pres = { cid, name: ME.name, ratings: ME.ratings, rds: effRds(), seek: null, game: null };
function fakeRoom() {
  const bc = new BroadcastChannel('rookery'); const states = new Map(); const hs = { chess: [], peers: [] };
  const fire = () => hs.peers.forEach(f => f([...states.values()].map(s => ({ state: s }))));
  bc.onmessage = (e) => { const d = e.data; if (d.k === 'pres') { states.set(d.s.cid, d.s); fire(); } else if (d.k === 'bye') { states.delete(d.c); fire(); } else if (d.k === 'msg') hs.chess.forEach(f => f(d.m)); else if (d.k === 'hello') bc.postMessage({ k: 'pres', s: pres }); };
  window.addEventListener('beforeunload', () => bc.postMessage({ k: 'bye', c: cid }));
  setTimeout(() => bc.postMessage({ k: 'hello' }), 100);
  return { presence: (s) => { states.set(s.cid, s); bc.postMessage({ k: 'pres', s }); fire(); }, emit: (t, m) => bc.postMessage({ k: 'msg', m }), on: (t, f) => hs.chess.push(f), onPeers: (f) => hs.peers.push(f) };
}
const netSubs = new Set(); const notifyNet = () => { refreshSide(); netSubs.forEach(f => f()); };
function publish() { if (room) try { room.presence({ ...pres, name: ME.name, ratings: ME.ratings, rds: effRds() }); } catch {} }
function emit(m) { if (room) try { room.emit('chess', { ...m, from: cid }); } catch {} }
function normPeers(ps) {
  const arr = Array.isArray(ps) ? ps : Object.values(ps || {});
  const seenC = new Set();
  return arr.map(p => p && (p.state || p.presence || p.data || p)).filter(s => s && s.cid && s.cid !== cid && !seenC.has(s.cid) && seenC.add(s.cid));
}
(async () => {
  try { room = typeof claude !== 'undefined' ? await claude.use('room') : isCloud ? BE.makeRoom() : fakeRoom(); } catch (e) { console.error(e); room = null; }
  if (!room) { netState = 'offline'; return notifyNet(); }
  netState = 'ok';
  room.on('chess', (d) => { let m = d; if (m && !m.from && m.data && m.data.from) m = m.data; if (m && m.from && m.from !== cid && (!m.to || m.to === cid)) onNet(m); });
  room.onPeers((ps) => { peers = normPeers(ps); autoMatch(); notifyNet(); });
  publish(); notifyNet();
})();

/* ---------- game model ---------- */
let G = null; const gSubs = new Set(); const gNotify = () => gSubs.forEach(f => f());
const gTurn = (g) => g.sans.length % 2 ? 'b' : 'w';
function gClock(g, c) { let ms = g.clocks[c]; if (g.status === 'playing' && g.sans.length >= 2 && gTurn(g) === c && g.runAt) ms -= performance.now() - g.runAt; return ms; }
function mkGame(d) {
  const role = d.w.cid === cid ? 'w' : d.b.cid === cid ? 'b' : null;
  return { ...d, role, sans: [], status: 'playing', result: null, reason: null, clocks: { w: d.time * 60000, b: d.time * 60000 }, runAt: null, drawOffer: null, rematch: null, myRematch: false, ratingChange: null, chat: [], created: Date.now() };
}
function describe(g) { return { id: g.id, w: g.w, b: g.b, time: g.time, inc: g.inc, rated: g.rated, cat: g.cat }; }
const watchGame = (d) => { if (room && room.watch) room.watch(d.id, [d.w.cid, d.b.cid]); };
function startLocal(d) { watchGame(d); G = mkGame(d); seen.add(d.id); pres.seek = null; setPresGame(); snd.start(); go('game', d.id); }
const seen = new Set();
function setPresGame() { pres.game = G && G.role && G.status === 'playing' ? { ...describe(G), fen: new Chess().fen() } : null; if (G && pres.game) pres.game.fen = replay(G.sans).fens.at(-1); publish(); }
function newDesc(seekerCol, A, B, seek) { // A = seeker {cid,name,rating}
  const col = seekerCol === 'random' ? (Math.random() < .5 ? 'white' : 'black') : seekerCol;
  return { id: Math.random().toString(36).slice(2, 10), w: col === 'white' ? A : B, b: col === 'white' ? B : A, time: seek.time, inc: seek.inc, rated: seek.rated, cat: cat(seek.time, seek.inc) };
}
const meInfo = (c) => ({ cid, name: ME.name, rating: ME.ratings[c], rd: Math.round(effRd(c)) });
function autoMatch() { // if I have a seek and a compatible lower-cid peer also seeks, I accept theirs (deterministic tie-break)
  const s = pres.seek; if (!s || G && G.status === 'playing' && G.role) return;
  const p = peers.find(p => p.seek && p.cid < cid && compat(s, p.seek)); if (p) acceptSeek(p);
}
const compat = (a, b) => a.time === b.time && a.inc === b.inc && a.rated === b.rated && !(a.color !== 'random' && a.color === b.color);
function acceptSeek(p) { pres.seek = null; publish(); emit({ type: 'accept', to: p.cid, seekId: p.seek.id, name: ME.name, ratings: ME.ratings, rds: effRds() }); notifyNet(); }
function createSeek(time, inc, rated, color) {
  const mine = { id: Math.random().toString(36).slice(2, 8), time, inc, rated, color };
  const p = peers.find(p => p.seek && compat(mine, p.seek)); // join an existing compatible seek first
  if (p) return acceptSeek(p);
  pres.seek = mine; publish(); notifyNet();
}
const cancelSeek = () => { pres.seek = null; publish(); notifyNet(); };
const busy = () => G && G.role && G.status === 'playing';

function onNet(m) {
  if (m.type === 'accept') {
    const s = pres.seek; if (!s || s.id !== m.seekId || busy()) return;
    const c = s.cat || cat(s.time, s.inc);
    const d = newDesc(s.color, meInfo(c), { cid: m.from, name: m.name, rating: (m.ratings || {})[c] || 600, rd: (m.rds || {})[c] }, s);
    emit({ type: 'start', to: m.from, game: d }); startLocal(d); return;
  }
  if (m.type === 'start') { if (!busy() && !seen.has(m.game.id)) startLocal(m.game); return; }
  if (!G || m.gid !== G.id) return;
  const g = G;
  if (![g.w.cid, g.b.cid].includes(m.from) && m.type !== 'chat') return; // only the two players may move or change the game
  if (m.type === 'move' && m.from !== (gTurn(g) === 'w' ? g.w.cid : g.b.cid)) return;
  switch (m.type) {
    case 'move': {
      if (g.status !== 'playing' || m.n !== g.sans.length + 1) { if (m.n > g.sans.length + 1 && g.role) emit({ type: 'sync', gid: g.id }); return; }
      if (applyMove(g, m.san, m.clk)) moveSound(g.sans.at(-1)); break;
    }
    case 'result': if (g.status === 'playing') finish(g, m.result, m.reason, true); break;
    case 'draw': if (m.act === 'offer') g.drawOffer = m.col; else if (m.act === 'decline') g.drawOffer = null; else if (m.act === 'accept' && g.drawOffer === g.role) { finish(g, '1/2-1/2', 'agreement', true); emit({ type: 'result', gid: g.id, result: '1/2-1/2', reason: 'agreement' }); } break;
    case 'rematch': if (g.status === 'finished' && g.role) {
      if (g.myRematch && cid < m.from) { rematchStart(g); } else g.rematch = g.role === 'w' ? 'b' : 'w'; } break;
    case 'chat': g.chat.push({ name: m.name, text: String(m.text).slice(0, 200), spec: m.spec }); break;
    case 'sync': if (g.role) heartbeat(); return;
    case 'state': adoptState(g, m); break;
  }
  gNotify(); if (g.role) setPresGame();
}
function applyMove(g, san, clk) {
  const mover = gTurn(g); const r = replay(g.sans);
  let res; try { res = r.chess.move(san); } catch { return false; }
  if (clk != null && g.sans.length >= 2) g.clocks[mover] = clk;
  g.sans.push(res.san);
  if (g.sans.length >= 2) g.runAt = performance.now();
  g.drawOffer = null;
  const c = r.chess; let end = null;
  if (c.isCheckmate()) end = [mover === 'w' ? '1-0' : '0-1', 'checkmate']; else if (c.isStalemate()) end = ['1/2-1/2', 'stalemate'];
  else if (c.isInsufficientMaterial()) end = ['1/2-1/2', 'insufficient material']; else if (c.isThreefoldRepetition()) end = ['1/2-1/2', 'threefold repetition']; else if (c.isDrawByFiftyMoves()) end = ['1/2-1/2', 'fifty-move rule'];
  if (end) finish(g, end[0], end[1], !!g.role);
  return true;
}
function adoptState(g, m) {
  if (g.role && g.status === 'playing' && m.sans.length <= g.sans.length && !m.result) return;
  if (m.sans.length > g.sans.length || (!g.role && m.sans.length === g.sans.length)) {
    try { replay(m.sans); } catch { return; }
    g.sans = m.sans.slice(); g.clocks = { w: m.cw, b: m.cb }; g.runAt = performance.now();
  }
  if (m.result && g.status === 'playing') finish(g, m.result, m.reason, true);
}
function heartbeat() { if (!G || !G.role && !G.spectating) return; if (!G.role) return; emit({ type: 'state', gid: G.id, sans: G.sans, cw: gClock(G, 'w'), cb: gClock(G, 'b'), result: G.status === 'finished' ? G.result : null, reason: G.reason }); }
let lastHb = 0; setInterval(() => { if (room && room.hbMs && Date.now() - lastHb < room.hbMs) return; lastHb = Date.now(); heartbeat(); }, 2500);
const K = (n) => n < 30 ? 32 : 20;
function finish(g, result, reason, quiet) {
  if (g.status !== 'playing') return;
  if (g.sans.length >= 2) { const t = gTurn(g); g.clocks[t] = Math.max(0, gClock(g, t)); }
  g.runAt = null; g.status = result === '*' ? 'aborted' : 'finished'; g.result = result; g.reason = reason; g.drawOffer = null;
  if (g.role) {
    if (!/checkmate/i.test(reason)) snd.end(g.status !== 'finished' ? undefined : result === '1/2-1/2' ? 'draw' : (result === '1-0') === (g.role === 'w') ? 'win' : 'loss');
    if (g.status === 'finished') {
      const s = result === '1/2-1/2' ? .5 : (result === '1-0') === (g.role === 'w') ? 1 : 0;
      ME.stats[s === 1 ? 'w' : s === 0 ? 'l' : 'd']++;
      if (g.rated) {
        const opp = g.role === 'w' ? g.b : g.w, mine = g.role === 'w' ? g.w : g.b; const r0 = ME.ratings[g.cat];
        const gl = glicko(r0, effRd(g.cat), opp.rating, opp.rd ?? 150, s); const r1 = Math.max(100, Math.round(gl.r));
        ME.ratings[g.cat] = r1; ME.rd[g.cat] = gl.rd; ME.last[g.cat] = Date.now(); const d = r1 - r0; g.ratingChange = { w: 0, b: 0, [g.role]: d };
        g.ratingChange[g.role === 'w' ? 'b' : 'w'] = -d;
      }
      pushHist({ id: g.id, w: g.w.name + ' (' + g.w.rating + ')', b: g.b.name + ' (' + g.b.rating + ')', result, reason, sans: g.sans, time: g.time, inc: g.inc, rated: g.rated, kind: 'online', me: g.role, date: Date.now() });
    }
    setPresGame(); heartbeat();
  }
  gNotify();
}
setInterval(() => { // flag fall
  const g = G; if (!g || !g.role || g.status !== 'playing' || g.sans.length < 2) return;
  const t = gTurn(g), ms = gClock(g, t);
  if (t === g.role && ms <= 0) { finish(g, t === 'w' ? '0-1' : '1-0', 'timeout'); emit({ type: 'result', gid: g.id, result: g.result, reason: 'timeout' }); setPresGame(); }
  else if (t !== g.role && ms <= -2500) { finish(g, t === 'w' ? '0-1' : '1-0', 'timeout'); emit({ type: 'result', gid: g.id, result: g.result, reason: 'timeout' }); setPresGame(); }
}, 250);
function rematchStart(g) {
  const c = g.cat; const A = meInfo(c); const oppI = g.role === 'w' ? g.b : g.w;
  const d = newDesc(g.role === 'w' ? 'black' : 'white', A, { cid: oppI.cid, name: oppI.name, rating: oppI.rating }, g);
  emit({ type: 'start', to: oppI.cid, game: d }); startLocal(d);
}
function playMove(g, mv) { // my move: update locally + send
  const n = g.sans.length; const mover = g.role;
  const clk = n >= 2 ? gClock(g, mover) + g.inc * 1000 : null;
  if (!applyMove(g, mv.san, clk)) return;
  if (n >= 2) { g.clocks[mover] = clk; g.runAt = performance.now(); }
  emit({ type: 'move', gid: g.id, san: g.sans[n], n: n + 1, clk });
  setPresGame(); gNotify();
}

/* ============ icons & page registry ============ */
const IC = {
  puzzle: '<path d="M19.4 14.3V19a1 1 0 0 1-1 1h-4.7a2 2 0 1 0-3.4 0H5.6a1 1 0 0 1-1-1v-4.7a2 2 0 1 1 0-3.4V6a1 1 0 0 1 1-1h4.7a2 2 0 1 1 3.4 0h4.7a1 1 0 0 1 1 1v4.7a2 2 0 1 0 0 3.6z"/>', coach: '<path d="M12 3 2 8l10 5 10-5-10-5z"/><path d="M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>', cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>', activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  crown: '<path d="M3 18h18l-2-10-4 4-3-7-3 7-4-4z"/><line x1="4" y1="21" x2="20" y2="21"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  fish: '<path d="M2 12s3.5-6 9-6c4 0 7 3.5 8 6-1 2.5-4 6-8 6-5.5 0-9-6-9-6z"/><path d="M19 12l3-4v8z"/><circle cx="7" cy="11" r=".8"/>',
  expand: '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/>', shrink: '<path d="M3 8h5V3M21 8h-5V3M16 21v-5h5M8 21v-5H3"/>',
  menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>', search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".6"/><circle cx="17.5" cy="10.5" r=".6"/><circle cx="8.5" cy="7.5" r=".6"/><circle cx="6.5" cy="12.5" r=".6"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.5 1.5-1.5H16c3.3 0 6-2.7 6-6 0-4.9-4.5-9-10-9z"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>', flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.4 1-3 0 1.4 1 2.5 2.5 2.5z"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>', hourglass: '<path d="M5 22h14M5 2h14M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2"/>',
  swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="21" x2="21" y2="19"/>',
};
function ic(n) { const t = document.createElement('template'); t.innerHTML = `<svg class="i" viewBox="0 0 24 24">${IC[n] || ''}</svg>`; return t.content.firstChild; }
const PAGES = [
  { g: 'Play', r: 'play', c: '#43a047', t: 'Play online', d: 'Find an opponent or accept a challenge', i: 'play', kw: 'lobby multiplayer pair seek' },
  { g: 'Play', r: 'computer', c: '#5c6bc0', t: 'Play computer', d: 'Practice against the engine', i: 'cpu', kw: 'bot engine ai stockfish' },
  { g: 'Play', r: 'local', c: '#ef6c00', t: 'Two players', d: 'Pass and play on one screen — no account needed', i: 'user', kw: 'local pass and play same screen friend over the board 2 player' },
  { g: 'Play', r: 'fish', c: '#1baca6', t: 'Brilliantfish', d: 'Its record and brilliant moves', i: 'fish', kw: 'bot profile wins losses brilliant sacrifice' },
  { g: 'Play', r: 'leaderboard', c: '#ffb300', t: 'Leaderboard', d: 'The top-rated players in every game mode', i: 'trophy', kw: 'ranking top elo rating players global best' },
  { g: 'Play', r: 'watch', c: '#e53935', t: 'Watch live', d: 'Spectate games in progress', i: 'eye', kw: 'spectate tv' },
  { g: 'Learn', r: 'puzzles', c: '#f59e0b', t: 'Puzzles', d: 'Solve tactics, climb the puzzle rating, race in Rush', i: 'puzzle', kw: 'tactics training rush rated theme mate fork pin' },
  { g: 'Learn', r: 'coaches', c: '#8e24aa', t: 'Coaches', d: 'Play a game with a coach who explains your moves', i: 'coach', kw: 'lesson teacher hints take back feedback explain learn' },
  { g: 'Learn', r: 'openings', c: '#0e8fb0', t: 'Opening trainer', d: 'Study and drill 3,800+ named openings from the ECO database', i: 'book', kw: 'opening eco practice repertoire theory book drill learn' },
  { g: 'Learn', r: 'opcoach', c: '#00acc1', t: 'Opening coach', d: 'Stay in theory — 3 tries per move before the coach shows it', i: 'book', kw: 'opening coach theory book category practice learn tries' },
  { g: 'Analyze', r: 'analysis', c: '#00a37a', t: 'Analysis board', d: 'Explore positions with engine evaluation', i: 'activity', kw: 'eval pgn import review' },
  { g: 'Customize', r: 'boards', c: '#8d6e63', t: 'Boards', d: 'Choose a board style', i: 'grid', kw: 'theme color texture wood marble' },
  { g: 'Customize', r: 'pieces', c: '#d4a000', t: 'Pieces', d: 'Choose a piece set', i: 'crown', kw: 'theme set style' },
  { g: 'Customize', r: 'colors', c: '#e91e63', t: 'Colour schemes', d: 'Change the look of the whole site', i: 'palette', kw: 'theme color colour scheme dark light kiwi monkeytype' },
  { g: 'Customize', r: 'options', c: '#607d8b', t: 'Options', d: 'Sound, animation and display preferences', i: 'sliders', kw: 'settings sound coordinates highlight' },
  { g: 'You', r: 'shop', c: '#f9a825', t: 'Shop', d: 'Spend your coins on checkmate animations', i: 'crown', kw: 'coins store buy checkmate animation effects unlock' },
  { g: 'You', r: 'profile', c: '#1e88e5', t: 'Profile', d: 'Your ratings and name', i: 'user', kw: 'rating name stats' },
  { g: 'You', r: 'history', c: '#ff7043', t: 'Game history', d: 'Every game you play — online, bots and coaches', i: 'clock', kw: 'pgn past games' },
];
const ALIAS = { home: 'play', me: 'profile', themes: 'boards' };

/* ============ router ============ */
let cleanups = [], route = {}, navLock = false;
const view = $('#main');
function on(fn) { gSubs.add(fn); cleanups.push(() => gSubs.delete(fn)); }
function onNetUi(fn) { netSubs.add(fn); cleanups.push(() => netSubs.delete(fn)); }
function every(fn, ms) { const i = setInterval(fn, ms); cleanups.push(() => clearInterval(i)); }
function onWin(ev, fn) { window.addEventListener(ev, fn); cleanups.push(() => window.removeEventListener(ev, fn)); }
function go(p = 'play', arg, fromHash) {
  p = ALIAS[p] || p;
  if (p !== 'game') setFs(false);
  cleanups.forEach(f => f()); cleanups = []; route = { p, arg };
  if (!fromHash && p !== 'game' && location.hash.slice(1) !== p) { navLock = true; try { location.hash = p; } catch { navLock = false; } }
  document.querySelectorAll('#side nav a').forEach(a => a.classList.toggle('on', a.dataset.r === p || (p === 'game' && a.dataset.r === 'play')));
  const pg = PAGES.find(x => x.r === p);
  $('#ptitle').textContent = p === 'game' ? 'Game' : pg ? pg.t : 'Rookery'; $('#psub').textContent = p === 'game' ? (G && G.role ? `${tcName(G.time, G.inc)} · ${G.rated ? 'Rated' : 'Casual'}` : 'Spectating') : pg ? pg.d : '';
  view.replaceChildren(); $('#modal').hidden = true;
  ({ play: vHome, game: vGame, computer: vComputer, analysis: vAnalysis, openings: vOpenings, opcoach: vOpCoach, puzzles: vPuzzles, coaches: vCoaches, watch: vWatch, fish: vFish, local: vLocal, leaderboard: vLeaderboard, boards: () => vThemes('boards'), pieces: () => vThemes('pieces'), colors: () => vThemes('colors'), options: () => vThemes('options'), profile: vUser, shop: vShop, history: vHistory }[p] || vHome)(arg);
  if (AD_PAGES.includes(p)) addAd();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if (navLock) { navLock = false; return; } const p = ALIAS[location.hash.slice(1)] || location.hash.slice(1); if (PAGES.some(x => x.r === p)) go(p, undefined, true); });

/* ============ shared game UI ============ */
/* ---- ads: nothing is shown or loaded until ads-config.js is filled in (?ads=preview shows the empty spaces) ---- */
const AD_PREVIEW = new URLSearchParams(location.search).get('ads') === 'preview';
const AD_PAGES = ['play', 'leaderboard', 'history']; // plus every game board
function addAd() {
  if (!(ADS.client && ADS.slot) && !AD_PREVIEW) return;
  if (AD_PREVIEW) return view.append(h('div', { class: 'adbox preview' }, 'Ad space'));
  if (!document.querySelector('script[data-ads]')) document.head.append(h('script', { async: 'async', crossorigin: 'anonymous', 'data-ads': '1', src: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ADS.client) }));
  const ins = h('ins', { class: 'adsbygoogle', style: 'display:block;width:100%;height:90px', 'data-ad-client': ADS.client, 'data-ad-slot': ADS.slot });
  view.append(h('div', { class: 'adbox' }, ins));
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {} // an ad blocker must never break the page
}
function gameUI({ orientation = 'w', clocks = true } = {}) {
  const mkBar = () => { const av = h('div', { class: 'av' }), nm = h('span', { class: 'nm' }), rt = h('span', { class: 'rt' }), cap = h('span', { class: 'cap' }), clock = h('div', { class: 'clock' }, '--:--'); if (!clocks) clock.style.display = 'none'; return { el: h('div', { class: 'pbar' }, av, h('div', { class: 'who' }, nm, rt), cap, clock), av, nm, rt, cap, clock }; };
  const top = mkBar(), bot = mkBar();
  const bel = h('div');
  const status = h('div', { class: 'status' });
  const movesEl = h('div', { class: 'moves' });
  const navEl = h('div', { class: 'nav' });
  const ctrl = h('div', { class: 'ctrl' });
  const extra = h('div');
  const root = h('div', { class: 'game' }, h('div', { class: 'bwrap' }, top.el, bel, bot.el), h('div', { class: 'side' }, status, movesEl, navEl, ctrl, extra));
  view.replaceChildren(root); addAd(); // under the whole game, so it never covers the board or controls
  const board = new Board(bel, { orientation, coords: S.coords }); ACTIVE_BOARD = board;
  onWin('themechange', () => board.setCoords(S.coords));
  const ui = { root, board, top, bot, status, movesEl, navEl, ctrl, extra, bars: { w: bot, b: top } };
  ui.setBars = (o) => { ui.bars = o === 'w' ? { w: bot, b: top } : { w: top, b: bot }; ui.bars.w.av.className = 'av wK'; ui.bars.b.av.className = 'av bK'; };
  ui.setOrientation = (o) => { board.setOrientation(o); ui.setBars(o); };
  ui.setBars(orientation);
  return ui;
}
function setCaps(ui, fen) {
  const c = captured(fen);
  for (const col of ['w', 'b']) {
    const bar = ui.bars[col]; const mine = c[col];
    const d = col === 'w' ? c.diff : -c.diff;
    bar.cap.replaceChildren(...mine.map(k => h('i', { class: k })), d > 0 ? h('em', {}, '+' + d) : '');
  }
}
function drawMoves(ui, sans, cur, onPick, marks) {
  const bd = (i) => { const m = marks && marks[i]; return m ? h('b', { class: 'rv-badge', style: 'background:' + m.color, title: m.label }, m.sym) : ''; };
  const el = ui.movesEl; el.replaceChildren();
  for (let i = 0; i < sans.length; i += 2) {
    el.append(h('div', { class: 'mrow' }, h('div', { class: 'n' }, i / 2 + 1),
      h('span', { class: 'm' + (cur === i + 1 ? ' cur' : ''), onclick: () => onPick(i + 1) }, sans[i], bd(i)),
      sans[i + 1] ? h('span', { class: 'm' + (cur === i + 2 ? ' cur' : ''), onclick: () => onPick(i + 2) }, sans[i + 1], bd(i + 1)) : h('span')));
  }
  const c = el.querySelector('.cur'); // scroll the list itself only: scrollIntoView would drag the whole page down on phones
  if (c) { const r = c.getBoundingClientRect(), box = el.getBoundingClientRect(); if (r.bottom > box.bottom) el.scrollTop += r.bottom - box.bottom; else if (r.top < box.top) el.scrollTop -= box.top - r.top; }
  else if (cur === sans.length) el.scrollTop = el.scrollHeight;
}
/* ---- fullscreen: our own full-window layout (works on iPhone), plus the browser's fullscreen where it exists ---- */
let nativeFs = false;
function setFs(on) {
  if (document.body.classList.contains('fs') === on) return;
  document.body.classList.toggle('fs', on);
  document.querySelectorAll('.fsbtn').forEach(paintFs);
  const el = document.documentElement;
  if (on) { const req = el.requestFullscreen || el.webkitRequestFullscreen; if (req) Promise.resolve(req.call(el)).then(() => { nativeFs = true; }).catch(() => {}); }
  else if (nativeFs) { nativeFs = false; const exit = document.exitFullscreen || document.webkitExitFullscreen; if (document.fullscreenElement || document.webkitFullscreenElement) Promise.resolve(exit.call(document)).catch(() => {}); }
}
function paintFs(b) { const on = document.body.classList.contains('fs'); b.title = on ? 'Exit fullscreen' : 'Fullscreen'; b.setAttribute('aria-label', b.title); b.replaceChildren(ic(on ? 'shrink' : 'expand')); }
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (nativeFs && !document.fullscreenElement && !document.webkitFullscreenElement) { nativeFs = false; setFs(false); } });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modal').hidden) setFs(false); });
function navButtons(ui, get, set) {
  const mk = (l, f) => h('button', { onclick: f }, l);
  ui.navEl.replaceChildren(mk('⏮', () => set(0)), mk('◀', () => set(get().ply - 1)), mk('▶', () => set(get().ply + 1)), mk('⏭', () => set(get().len)));
  const fsb = h('button', { class: 'fsbtn', onclick: () => setFs(!document.body.classList.contains('fs')) }); paintFs(fsb); ui.navEl.append(fsb);
  const key = (e) => {
    if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowLeft') set(get().ply - 1); else if (e.key === 'ArrowRight') set(get().ply + 1);
    else if (e.key === 'ArrowUp' || e.key === 'Home') set(0); else if (e.key === 'ArrowDown' || e.key === 'End') set(get().len); else return;
    e.preventDefault();
  };
  window.addEventListener('keydown', key); cleanups.push(() => window.removeEventListener('keydown', key));
}
const premoveFrom = (fen, color) => { try { const f = fen.split(' '); f[1] = color; f[3] = '-'; const c = new Chess(f.join(' ')); return (sq) => c.moves({ square: sq, verbose: true }).map(m => m.to); } catch { return () => []; } };
const legalFrom = (fen) => { const c = new Chess(fen); return (sq) => c.moves({ square: sq, verbose: true }).map(m => m.to); };
function pgnOf(sans, headers = {}) { const c = new Chess(); for (const k in headers) c.setHeader(k, headers[k]); for (const s of sans) c.move(s); return c.pgn(); }

/* ============ PLAY (lobby) ============ */
const TCG = [['Bullet', 'zap', 'under 3 min', [[1, 0], [2, 1]]], ['Blitz', 'flame', '3–8 min', [[3, 0], [3, 2], [5, 0], [5, 3]]], ['Rapid', 'timer', '8–25 min', [[10, 0], [15, 10]]], ['Classical', 'hourglass', '25+ min', [[30, 0]]]];
function vHome() {
  let rated = true, color = 'random';
  const quickCard = h('div', { class: 'card' }), chalCard = h('div', { class: 'card' }), liveCard = h('div', { class: 'card' }), top = h('div');
  view.append(h('div', { class: 'stack' }, top, h('div', { class: 'cols' }, quickCard, h('div', { class: 'stack' }, chalCard, liveCard))));
  const quick = (t, i) => createSeek(t, i, rated, color);
  function drawTop() {
    const st = ME.stats, tot = st.w + st.l + st.d;
    top.replaceChildren(
      h('div', { class: 'hero' }, h('div', { class: 't' }, h('h1', {}, `Welcome back, ${ME.name}`), h('div', { class: 'dim' }, tot ? `${tot} games played · ${st.w} won, ${st.d} drawn, ${st.l} lost` : 'Pick a time control to play your first game.'))),
      busy() ? h('div', { class: 'banner' }, h('span', { class: 'spin' }), h('b', {}, 'You have a game in progress'), h('button', { class: 'primary', onclick: () => go('game', G.id) }, 'Return to game')) : '',
      h('div', { class: 'stats' }, ...Object.entries(ME.ratings).map(([k, v]) => h('div', { class: 'stat' }, h('span', {}, ic(TCG.find(t => t[0].toLowerCase() === k)[1]), k), h('b', {}, v, provisional(k) ? h('span', { class: 'dim', title: 'Provisional — your rating is still settling. It adjusts faster early on, and after a long break.', style: 'font-size:.6em;margin-left:2px' }, '?') : '')))));
  }
  function drawQuick() {
    quickCard.replaceChildren(h('h2', {}, ic('swords'), 'Quick play'));
    if (netState === 'offline') return quickCard.append(h('div', { class: 'empty' }, h('b', {}, 'Live multiplayer unavailable here'), 'It needs the artifact’s shared room. Play the computer or use the analysis board from the sidebar.'));
    if (pres.seek) {
      const s = pres.seek;
      return quickCard.append(h('div', { class: 'status' }, h('span', { class: 'spin' }), `Looking for a ${tcName(s.time, s.inc)} ${s.rated ? 'rated' : 'casual'} opponent…`),
        h('p', { class: 'dim' }, 'Anyone with this page open will see your challenge. To test it yourself, open the page in a second window and pick the same time control.'),
        h('button', { class: 'danger', onclick: cancelSeek }, 'Cancel search'));
    }
    quickCard.append(h('div', { class: 'opts' }, h('span', { class: 'lab' }, 'Mode'), h('div', { class: 'seg' }, ...[['Rated', true], ['Casual', false]].map(([l, v]) => h('button', { class: rated === v ? 'on' : '', onclick: () => { rated = v; drawQuick(); } }, l))),
      h('span', { class: 'lab', style: 'margin-left:10px' }, 'Play as'), h('div', { class: 'seg' }, ...['white', 'random', 'black'].map(v => h('button', { class: color === v ? 'on' : '', onclick: () => { color = v; drawQuick(); } }, v[0].toUpperCase() + v.slice(1))))));
    for (const [name, icon, hint, list] of TCG)
      quickCard.append(h('div', { class: 'tcgroup' }, h('div', { class: 'gh' }, ic(icon), name, h('em', {}, `${hint} · your rating ${ME.ratings[name.toLowerCase()]}`)),
        h('div', { class: 'tcs' }, ...list.map(([t, i]) => h('button', { class: 'tc', onclick: () => quick(t, i) }, h('b', {}, tcName(t, i)), h('span', {}, i ? `${t} min + ${i} s` : `${t} minute${t > 1 ? 's' : ''}`))))));
    let t = 10, inc = 0; const tl = h('b', {}, '10 min'), il = h('b', {}, '0 s');
    quickCard.append(h('h3', { style: 'margin-top:22px' }, 'Custom time control'), h('div', { class: 'custom' },
      h('div', { class: 'line' }, 'Minutes', tl, h('input', { type: 'range', min: 1, max: 60, value: 10, oninput: (e) => { t = +e.target.value; tl.textContent = t + ' min'; } })),
      h('div', { class: 'line' }, 'Increment', il, h('input', { type: 'range', min: 0, max: 60, value: 0, oninput: (e) => { inc = +e.target.value; il.textContent = inc + ' s'; } }))),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => quick(t, inc) }, 'Create challenge')));
  }
  function drawChal() {
    const seeks = peers.filter(p => p.seek);
    chalCard.replaceChildren(h('h2', {}, 'Open challenges', h('span', { class: 'count' }, seeks.length)));
    if (!seeks.length) return chalCard.append(h('div', { class: 'empty' }, h('b', {}, 'Nobody is waiting'), 'Start a search on the left — it shows up here for everyone online.'));
    seeks.forEach(p => chalCard.append(h('div', { class: 'chal', onclick: () => { if (!busy()) acceptSeek(p); } },
      h('div', { class: 'avatar' }, h('i', { class: 'bN' })), h('div', { class: 'mid' }, h('div', { class: 'nmx' }, p.name), h('div', { class: 'dim small' }, `${(p.ratings || {})[cat(p.seek.time, p.seek.inc)] || 1500} · ${p.seek.rated ? 'Rated' : 'Casual'}`)),
      h('span', { class: 'tag g' }, tcName(p.seek.time, p.seek.inc)), h('span', { class: 'go' }, 'Play'))));
  }
  function drawLive() {
    const gl = liveGames(); liveCard.replaceChildren(h('h2', {}, 'Live games', h('span', { class: 'count' }, gl.length)));
    if (!gl.length) return liveCard.append(h('div', { class: 'empty' }, h('b', {}, 'No games right now'), 'Games in progress will appear here to watch.'));
    liveCard.append(h('div', { class: 'live', style: 'grid-template-columns:repeat(auto-fill,minmax(150px,1fr))' }, ...gl.slice(0, 4).map(miniGame)));
    if (gl.length > 4) liveCard.append(h('div', { class: 'row' }, h('button', { onclick: () => go('watch') }, `See all ${gl.length}`)));
  }
  const all = () => { drawTop(); drawQuick(); drawChal(); drawLive(); refreshSide(); };
  onNetUi(all); on(() => { drawTop(); drawQuick(); }); all();
}
function miniGame(g) {
  const b = h('div'); const a = h('a', { class: 'mini', href: '#', onclick: (e) => { e.preventDefault(); spectate(g); } },
    h('small', {}, h('b', {}, `${g.b.name}`), h('span', {}, g.b.rating)), b, h('small', {}, h('b', {}, `${g.w.name}`), h('span', {}, g.w.rating)),
    h('small', { style: 'margin-top:6px' }, h('span', { class: 'tag' }, tcName(g.time, g.inc)), h('span', { class: 'res-win' }, 'Watch ▸')));
  new Board(b, { coords: false }).setFen(g.fen, false); return a;
}
function spectate(d) { watchGame(d); G = mkGame(d); G.role = null; go('game', d.id); }
function vWatch() {
  const box = h('div'); view.append(box);
  const draw = () => { const gl = liveGames(); box.replaceChildren(h('p', { class: 'lead' }, 'Spectate any game being played right now. Click a board to follow it move by move.'),
    gl.length ? h('div', { class: 'live', style: 'grid-template-columns:repeat(auto-fill,minmax(220px,1fr))' }, ...gl.map(miniGame)) : h('div', { class: 'empty card' }, h('b', {}, 'No live games'), 'When two people start playing, their game will appear here.')); refreshSide(); };
  onNetUi(draw); draw();
}

/* ============ GAME (player or spectator) ============ */
function vGame() {
  const g0 = G; if (!g0) return go('home');
  const ui = gameUI(); const setOp = opLine(ui);
  let ply = null, rp = null, orient = null, confirmResign = false, lastLen = -1;
  const chatLog = h('div', { class: 'log' }), chatIn = h('input', { placeholder: 'Chat…', maxlength: 200 });
  chatIn.onkeydown = (e) => { if (e.key === 'Enter' && chatIn.value.trim()) { const m = { name: ME.name, text: chatIn.value, spec: !G.role }; G.chat.push(m); emit({ type: 'chat', gid: G.id, ...m }); chatIn.value = ''; render(); } };
  ui.extra.append(h('div', { class: 'chat' }, chatLog, chatIn));
  const len = () => G.sans.length; const live = () => ply === null || ply === len();
  const sync = () => { if (!rp || rp.verbose.length !== len() || rp.verbose.some((m, i) => m.san !== G.sans[i])) rp = replay(G.sans); return rp; }; // never judge moves against a stale position
  const setPly = (p) => { p = Math.max(0, Math.min(len(), p)); ply = p === len() ? null : p; render(); if (p > 0 && rp) moveSound(rp.verbose[p - 1].san); };
  navButtons(ui, () => ({ ply: ply === null ? len() : ply, len: len() }), setPly);
  let pre = null; const myTurn = () => G.role && G.status === 'playing' && gTurn(G) === G.role;
  const clearPre = () => { pre = null; ui.board.setPremove([]); };
  ui.board.o.legal = (sq) => !live() || G.status !== 'playing' || !G.role ? [] : myTurn() ? legalFrom(sync().fens[len()])(sq) : premoveFrom(sync().fens[len()], G.role)(sq);
  ui.board.o.canMove = (sq) => { if (!G.role || G.status !== 'playing' || !live()) return false; const p = ui.board.pieces.get(sq); return p && p.key[0] === G.role; };
  ui.board.o.onCancel = clearPre;
  function tryPremove() {
    if (!pre || !myTurn() || !live()) { if (pre && G.status !== 'playing') clearPre(); return; }
    const p = pre; clearPre(); const c = new Chess(sync().fens[len()]); let mv; try { mv = c.move({ from: p.from, to: p.to, promotion: p.promo || 'q' }); } catch { return; }
    ui.board.setFen(c.fen()); ui.board.setLast(mv); moveSound(mv.san); playMove(G, mv);
  }
  ui.board.o.onMove = (from, to, promo) => {
    if (!myTurn()) { pre = { from, to, promo }; ui.board.setPremove([from, to]); return; }
    const c = new Chess(sync().fens[len()]); let mv; try { mv = c.move({ from, to, promotion: promo || 'q' }); } catch { render(); return; }
    ui.board.setFen(c.fen()); ui.board.setLast(mv); moveSound(mv.san); playMove(G, mv); render();
  };
  const myCol = () => G.role;
  const resText = () => G.result === '1-0' ? 'White wins' : G.result === '0-1' ? 'Black wins' : G.result === '1/2-1/2' ? 'Draw' : 'Game aborted';
  function render() {
    if (!G || G.id !== g0.id) return;
    const st = G; if (!rp || rp.verbose.length !== len()) { rp = replay(st.sans); if (len() > lastLen && lastLen >= 0 && ply === null && len() >= 1) brilliantCheck(ui.board, rp.fens[len() - 1], rp.verbose[len() - 1], len() % 2 ? 'w' : 'b', G.role === (len() % 2 ? 'w' : 'b') ? earnBrilliant : null); lastLen = len(); }
    if (orient === null) { orient = st.role === 'b' ? 'b' : 'w'; ui.setOrientation(orient); ui.board.setFen(rp.fens[len()], false); }
    const p = ply === null ? len() : ply;
    ui.board.setFen(rp.fens[p]); ui.board.setLast(p > 0 ? rp.verbose[p - 1] : null);
    if (p === len() && p > 0 && /#/.test(rp.verbose[p - 1].san)) mateFx(ui.board, rp.fens[p]);
    const tn = rp.fens[p].split(' ')[1]; ui.board.setCheck(p > 0 && /[+#]/.test(rp.verbose[p - 1].san) ? kingSq(rp.fens[p], tn) : null);
    for (const c of ['w', 'b']) { const u = c === 'w' ? st.w : st.b; ui.bars[c].nm.textContent = u.name; ui.bars[c].rt.textContent = `(${u.rating}${st.ratingChange ? (st.ratingChange[c] >= 0 ? ' +' : ' ') + st.ratingChange[c] : ''})`; }
    setCaps(ui, rp.fens[p]); drawMoves(ui, st.sans, p, setPly); setOp(st.sans.slice(0, p));
    const over = st.status !== 'playing'; const turn = gTurn(st);
    if (pre) setTimeout(tryPremove, 30);
    ui.status.className = 'status' + (over ? ' over' : '');
    ui.status.textContent = over ? `${resText()} · ${st.reason}` : len() < 2 ? (turn === st.role ? 'Your move — the clock starts after both players move' : st.role ? 'Waiting for first moves…' : 'Game starting…') : (st.role ? (turn === st.role ? 'Your turn' : "Opponent's turn") : (turn === 'w' ? "White's turn" : "Black's turn"));
    chatLog.replaceChildren(...st.chat.map(m => h('div', {}, h('b', { class: m.spec ? 'sp' : '' }, m.name + ': '), m.text))); chatLog.scrollTop = 1e9;
    drawCtrl(over); tick();
  }
  function drawCtrl(over) {
    const st = G, c = st.role, btns = [];
    ui.extra.querySelectorAll('.offer').forEach(n => n.remove());
    if (c && !over) {
      if (len() < 2) btns.push(h('button', { onclick: () => { finish(st, '*', 'aborted'); emit({ type: 'result', gid: st.id, result: '*', reason: 'aborted' }); setPresGame(); } }, 'Abort'));
      else {
        btns.push(h('button', { class: confirmResign ? 'danger' : '', onclick: () => { if (confirmResign) { const r = c === 'w' ? '0-1' : '1-0'; finish(st, r, 'resignation'); emit({ type: 'result', gid: st.id, result: r, reason: 'resignation' }); setPresGame(); } else { confirmResign = true; drawCtrl(false); setTimeout(() => { confirmResign = false; if (G === st && st.status === 'playing') drawCtrl(false); }, 3000); } } }, confirmResign ? 'Confirm resign?' : '⚑ Resign'));
        btns.push(h('button', { disabled: st.drawOffer === c, onclick: () => { st.drawOffer = c; emit({ type: 'draw', gid: st.id, act: 'offer', col: c }); toast('Draw offered'); render(); } }, '½ Draw'));
      }
      if (st.drawOffer && st.drawOffer !== c) ui.extra.prepend(h('div', { class: 'offer' }, h('span', {}, 'Opponent offers a draw'), h('button', { class: 'primary', onclick: () => { finish(st, '1/2-1/2', 'agreement'); emit({ type: 'result', gid: st.id, result: '1/2-1/2', reason: 'agreement' }); setPresGame(); } }, 'Accept'), h('button', { onclick: () => { st.drawOffer = null; emit({ type: 'draw', gid: st.id, act: 'decline' }); render(); } }, 'Decline')));
    }
    if (c && over) btns.push(h('button', { class: 'primary', disabled: st.myRematch, onclick: () => { if (st.rematch) rematchStart(st); else { st.myRematch = true; emit({ type: 'rematch', gid: st.id }); render(); } } }, st.rematch ? 'Accept rematch' : st.myRematch ? 'Rematch sent…' : 'Rematch'), h('button', { onclick: () => go('home') }, 'New opponent'));
    btns.push(h('button', { onclick: () => { orient = orient === 'w' ? 'b' : 'w'; ui.setOrientation(orient); render(); } }, '⇅ Flip'));
    if (over) btns.push(h('button', { onclick: () => showText('PGN', pgnOf(st.sans, { White: st.w.name, Black: st.b.name, Result: st.result })) }, 'PGN'), h('button', { class: 'primary', onclick: () => { wantReview = true; go('analysis', pgnOf(st.sans)); } }, 'Game review'));
    btns.push(h('button', { onclick: () => modal(h('div', {}, h('h2', {}, 'Board & pieces'), themePanel())) }, '🎨'));
    ui.ctrl.replaceChildren(...btns);
  }
  function tick() {
    if (!G) return;
    for (const c of ['w', 'b']) {
      const el = ui.bars[c].clock; const ms = gClock(G, c); const active = G.status === 'playing' && G.sans.length >= 2 && gTurn(G) === c;
      el.textContent = fmtClock(ms); el.classList.toggle('act', active || (G.status === 'playing' && G.sans.length < 2 && gTurn(G) === c));
      el.classList.toggle('low', G.status === 'playing' && ms < 10000);
      if (active && c === G.role && ms < 5000 && Math.floor(ms / 1000) !== el._ls) { el._ls = Math.floor(ms / 1000); snd.low(); }
    }
  }
  on(render); every(tick, 100); render();
}


/* ============ ACCOUNT (Firebase) ============ */
const demoNotice = () => h('div', { class: 'status' }, 'Demo mode — accounts are off, so your data stays in this browser and multiplayer only works between tabs of this browser. Add your Firebase config in firebase-config.js to turn on accounts and online play (see README).');
function accountPanel() {
  const u = BE.currentUser(); const guest = BE.state.anonymous;
  const em = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'email' }), pw = h('input', { type: 'password', placeholder: 'Password (6+ characters)', autocomplete: 'new-password' }), nm = h('input', { placeholder: 'Choose a username', maxlength: 16, value: /^Guest\d+$/.test(ME.name) ? '' : ME.name });
  const fail = (e) => toast(e && e.message ? e.message.replace('Firebase: ', '').replace(/ \(auth\/.*\)\.?/, '') : 'Something went wrong');
  return h('div', { style: 'margin-top:18px' }, h('h3', {}, 'Account'),
    h('p', { class: 'dim small', style: 'margin:4px 0 10px' }, guest ? 'You are playing as a guest. Create an account to keep your rating and games and sign in from other devices — everything you have so far carries over.' : `Signed in as ${BE.state.email || ME.name}. Your profile, ratings, games and settings are stored in your account.`),
    guest ? h('div', { class: 'stack', style: 'gap:8px;max-width:360px' }, nm, em, pw,
      h('div', { class: 'row', style: 'margin-top:0' }, h('button', { class: 'primary', onclick: async () => { try { await BE.linkEmail(em.value.trim(), pw.value, nm.value.trim()); if (nm.value.trim()) { ME.name = nm.value.trim(); saveMe(); } toast('Account created'); go('options'); } catch (e) { fail(e); } } }, 'Create account'), h('button', { onclick: async () => { try { await BE.linkGoogle(); toast('Linked to Google'); go('options'); } catch (e) { fail(e); } } }, 'Link Google'))) : '',
    h('div', { class: 'row' }, h('button', { onclick: () => BE.signOut() }, 'Sign out')));
}

/* ============ PROFILE & HISTORY ============ */
function vUser() {
  const st = ME.stats, tot = st.w + st.l + st.d || 1;
  const ni = h('input', { value: ME.name, maxlength: 18, style: 'flex:1;min-width:180px' });
  let tops = null; const bannerBox = h('div'), avBox = h('div'), frameGrid = h('div', { class: 'frames' });
  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { ME.avatar = await toAvatar(f); saveMe(); drawProfile(); toast('Picture saved'); } catch (x) { toast(x.message || 'Could not use that picture'); } } });
  function drawProfile() {
    avBox.replaceChildren(myFrame(92)); bannerBox.replaceChildren(rankBanner(tops));
    frameGrid.replaceChildren(...FRAMES.map(f => { const open = !f.lock || HELD.includes(f.lock), on = (ME.frame || 'classic') === f.id;
      return h('button', { class: 'ftile' + (on ? ' on' : '') + (open ? '' : ' lock'), title: open ? f.n : `Be #1 in ${CATN[f.lock]} to unlock`, onclick: () => { if (!open) return toast(`Reach #1 in ${CATN[f.lock]} to unlock this frame`); ME.frame = f.id; saveMe(); drawProfile(); } },
        pf({ avatar: ME.avatar, frame: f.id }, 60), h('span', {}, f.n), open ? '' : h('em', {}, '🔒 #1 ' + CATN[f.lock])); }));
    refreshSide();
  }
  drawProfile();
  if (isCloud) BE.allTops().then((t) => { if (route.p !== 'profile') return; tops = t; HELD = Object.keys(t).filter(c => t[c][0] && t[c][0].uid === CLOUD.uid); try { localStorage.setItem('held', JSON.stringify(HELD)); } catch {} drawProfile(); }).catch(() => { tops = {}; drawProfile(); });
  const save = async () => {
    if (isCloud) { const n = ni.value.trim(); try { await BE.claimName(n); } catch (e) { return toast(e.message || 'Could not change name'); } ME.name = n; saveMe(); publish(); refreshSide(); toast('Username saved'); return; }
    const n = ni.value.replace(/[^\w \-.]/g, '').trim().slice(0, 18); if (n.length >= 2) { ME.name = n; saveMe(); publish(); refreshSide(); toast('Name saved'); } else toast('Name must be at least 2 characters');
  };
  ni.onkeydown = (e) => { if (e.key === 'Enter') save(); };
  view.append(h('div', { class: 'stack', style: 'max-width:900px' }, isCloud ? '' : demoNotice(),
    bannerBox,
    h('div', { class: 'card' }, h('div', { style: 'display:flex;gap:16px;align-items:center;flex-wrap:wrap' }, avBox,
      h('div', { style: 'flex:1' }, h('h1', { style: 'margin:0' }, ME.name), h('div', { class: 'dim' }, `${st.w + st.l + st.d} games played`))),
      h('div', { class: 'row', style: 'margin-top:16px' }, ni, h('button', { onclick: save }, 'Change name'))),
    h('div', { class: 'card' }, h('h2', {}, 'Profile picture'),
      h('div', { class: 'row', style: 'margin-top:8px;align-items:center' }, h('button', { class: 'primary', onclick: () => fileIn.click() }, 'Upload a picture'), ME.avatar ? h('button', { onclick: () => { delete ME.avatar; saveMe(); drawProfile(); } }, 'Remove') : '', h('span', { class: 'dim small' }, 'Any image from your device. It is cropped to a square and shrunk to fit.')), fileIn,
      h('h2', { style: 'margin-top:18px' }, 'Frame'), frameGrid),
    h('div', { class: 'stats' }, ...Object.entries(ME.ratings).map(([k, v]) => h('div', { class: 'stat' }, h('span', {}, ic(TCG.find(t => t[0].toLowerCase() === k)[1]), k), h('b', {}, v, provisional(k) ? h('span', { class: 'dim', title: 'Provisional — your rating is still settling. It adjusts faster early on, and after a long break.', style: 'font-size:.6em;margin-left:2px' }, '?') : '')))),
    h('div', { class: 'card' }, h('h2', {}, 'Results'),
      h('div', { style: 'display:flex;height:14px;border-radius:99px;overflow:hidden;background:var(--surface3)' }, h('div', { style: `width:${st.w / tot * 100}%;background:var(--accent)` }), h('div', { style: `width:${st.d / tot * 100}%;background:var(--dim2)` }), h('div', { style: `width:${st.l / tot * 100}%;background:var(--red)` })),
      h('div', { class: 'row', style: 'gap:22px' }, h('span', { class: 'res-win' }, `${st.w} won`), h('span', { class: 'dim' }, `${st.d} drawn`), h('span', { class: 'res-loss' }, `${st.l} lost`))),
    h('p', { class: 'dim small' }, 'Ratings and history are stored in this browser only.')));
}
/* ============ PROFILE PICTURES, FRAMES AND RANK BANNERS ============ */
const CATN = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical' };
const FRAMES = [
  { id: 'classic', n: 'Classic' }, { id: 'sunset', n: 'Sunset' }, { id: 'ocean', n: 'Ocean' }, { id: 'aurora', n: 'Aurora' }, { id: 'candy', n: 'Candy' }, { id: 'neon', n: 'Neon' },
  { id: 'fire', n: 'Fire' }, { id: 'ice', n: 'Frost' }, { id: 'forest', n: 'Forest' }, { id: 'galaxy', n: 'Galaxy' }, { id: 'rainbow', n: 'Rainbow' }, { id: 'lava', n: 'Lava' },
  { id: 'k-bullet', n: 'Bullet Crown', lock: 'bullet' }, { id: 'k-blitz', n: 'Blitz Crown', lock: 'blitz' }, { id: 'k-rapid', n: 'Rapid Crown', lock: 'rapid' }, { id: 'k-classical', n: 'Classical Crown', lock: 'classical' },
];
const FRAME = (id) => FRAMES.find(f => f.id === id) || FRAMES[0];
let HELD = (() => { try { return JSON.parse(ls('held') || '[]'); } catch { return []; } })(); // categories where you are #1 (remembered for the sidebar)
const okAvatar = (a) => typeof a === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(a) && a.length < 20000;
/* A locked frame only shows while its owner really is #1 — `ok` is decided by the caller from leaderboard data. */
function pf(p, size, ok = true) {
  const f = FRAME(p.frame), id = f.lock && !ok ? 'classic' : f.id;
  return h('div', { class: 'pf fr-' + id, style: `--s:${size}px` }, h('div', { class: 'pfi' }, okAvatar(p.avatar) ? h('img', { src: p.avatar, alt: '', draggable: 'false' }) : h('i', { class: 'wN' })));
}
const myFrame = (size) => pf(ME, size, !FRAME(ME.frame).lock || HELD.includes(FRAME(ME.frame).lock));
async function toAvatar(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    await new Promise((r, j) => { img.onload = r; img.onerror = () => j(new Error('That file is not an image the browser can read')); img.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 128, 128);
    for (let q = .86; q > .25; q -= .1) { const d = c.toDataURL('image/jpeg', q); if (d.length < 15000) return d; }
    throw new Error('That picture is too detailed to shrink — try another');
  } finally { URL.revokeObjectURL(url); }
}
const BANNERS = [
  { max: 1, id: 'champ', t: 'Champion', e: '👑', sub: 'The best player in the world at this speed' },
  { max: 3, id: 'podium', t: 'On the podium', e: '🏆', sub: 'Top 3 on a leaderboard' },
  { max: 10, id: 'elite', t: 'Elite', e: '💎', sub: 'Top 10 on a leaderboard' },
  { max: 25, id: 'rising', t: 'Rising star', e: '🚀', sub: 'Top 25 on a leaderboard' },
  { max: 100, id: 'ranked', t: 'Top 100', e: '⭐', sub: 'On a leaderboard' },
  { max: Infinity, id: 'contender', t: 'Contender', e: '♟️', sub: 'Climb into the top 100 to earn a new banner' },
];
function rankBanner(tops) {
  const me = isCloud ? CLOUD.uid : null, ranks = {};
  if (tops && me) for (const c of Object.keys(tops)) { const i = tops[c].findIndex(r => r.uid === me); if (i >= 0) ranks[c] = i + 1; }
  const best = Object.entries(ranks).sort((a, b) => a[1] - b[1])[0];
  const b = best ? BANNERS.find(x => best[1] <= x.max) : BANNERS[BANNERS.length - 1];
  return h('div', { class: 'banner bn-' + b.id },
    h('div', { class: 'bn-e' }, b.e),
    h('div', { class: 'bn-t' }, h('b', {}, b.t), h('span', {}, best ? `#${best[1]} in ${CATN[best[0]]} · ${b.sub}` : (isCloud ? (tops ? 'Finish a rated game to enter a leaderboard' : 'Loading your ranks…') : 'Sign in with an online account to get a rank'))),
    h('div', { class: 'bn-r' }, ...Object.entries(ranks).sort((a, c) => a[1] - c[1]).map(([c, r]) => h('span', { class: 'bn-c' + (r === 1 ? ' one' : '') }, `${CATN[c]} #${r}`))));
}
/* ============ SHOP ============ */
function vShop() {
  const box = h('div', { class: 'stack' }); view.append(box);
  const stageBox = h('div', { style: 'max-width:420px;margin:0 auto;width:100%' }), el = h('div'); stageBox.append(el);
  const MATE = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'; let demo = null;
  const preview = (id) => { const at = demo.sqPos('e1'); demo.el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); mateSound(); playMate(demo.el, id, (at.x / 100 + .5) * 12.5, (at.y / 100 + .5) * 12.5, 'wK'); };
  const list = h('div', { class: 'shop' }), bal = h('span', { class: 'coins' });
  function draw() {
    const w = wallet(); bal.textContent = `🪙 ${w.c.toLocaleString()} coins`;
    list.replaceChildren(...MATE_FX.map(f => { const own = f.price === 0 || w.own.includes(f.id), on = w.eq === f.id;
      return h('div', { class: 'sitem' + (on ? ' on' : '') }, h('div', { class: 'ic' }, f.icon), h('b', {}, f.name), h('p', {}, f.desc),
        h('div', { class: 'coins' }, own ? (on ? '✓ Equipped' : 'Owned') : `🪙 ${f.price}`),
        h('div', { class: 'row' }, h('button', { onclick: () => preview(f.id) }, 'Preview'),
          own ? h('button', { class: 'primary', disabled: on, onclick: () => { w.eq = f.id; saveWallet(); draw(); } }, 'Equip')
            : h('button', { class: 'primary', disabled: w.c < f.price, title: w.c < f.price ? `You need ${f.price - w.c} more coins` : '', onclick: () => { if (w.c < f.price || !confirm(`Buy “${f.name}” for ${f.price} coins?`)) return; w.c -= f.price; w.own.push(f.id); w.eq = f.id; saveWallet(); toast(`${f.name} unlocked and equipped`); draw(); preview(f.id); } }, 'Buy'))); }));
  }
  box.append(
    h('div', { class: 'card' }, h('h2', {}, 'Checkmate animations', h('span', { style: 'margin-left:auto' }, bal)), h('p', { class: 'dim small', style: 'margin:6px 0 12px' }, 'Your equipped animation plays whenever a game you’re watching ends in checkmate.'), stageBox),
    h('div', { class: 'card' }, list),
    h('div', { class: 'card' }, h('h2', {}, 'How to earn coins'), h('ul', { class: 'small', style: 'margin:6px 0 0;padding-left:18px;line-height:1.7' },
      h('li', {}, 'Online game: 50 for a win, 30 for a draw, 20 for a loss. Ratings don’t matter.'),
      h('li', {}, 'Bots and coaches: less, but stronger ones pay more. Winning doubles it (a 1400 bot pays 14 for a win, a 3200 bot 26).'),
      h('li', {}, `Every brilliant move you play: ${BRILLIANT_COINS} coins.`),
      h('li', {}, 'Games shorter than 5 moves each pay nothing unless they end in checkmate. Abandoned games and two-player games pay nothing.'))));
  demo = new Board(el, { coords: false }); demo.setFen(MATE, false); draw();
}

/* ============ LEADERBOARD ============ */
const LB = { cat: 'blitz' };
async function vLeaderboard() {
  const box = h('div', { class: 'stack', style: 'max-width:760px' }); view.append(box);
  const cats = ['bullet', 'blitz', 'rapid', 'classical'];
  const tabs = () => h('div', { class: 'seg' }, ...cats.map(c => h('button', { class: LB.cat === c ? 'on' : '', onclick: () => { LB.cat = c; draw(); } }, ic(TCG.find(t => t[0].toLowerCase() === c)[1]), ' ' + c[0].toUpperCase() + c.slice(1))));
  async function draw() {
    const cat = LB.cat; box.replaceChildren(h('div', { class: 'card' }, tabs(), h('p', { class: 'dim', style: 'margin-top:14px' }, 'Loading…')));
    let rows; try { rows = await BE.topPlayers(cat, 100); } catch (e) { return box.replaceChildren(h('div', { class: 'card' }, tabs(), h('p', { class: 'dim', style: 'margin-top:14px' }, 'Could not load the leaderboard: ' + (e.message || e)))); }
    if (LB.cat !== cat || !view.contains(box)) return;
    const me = isCloud ? CLOUD.uid : null, own = rows.findIndex(r => r.uid === me);
    const body = !isCloud ? h('div', { class: 'status', style: 'margin-top:14px' }, 'The global leaderboard needs an online account — you are in demo mode, so only this device exists. Set up Firebase (see the README) to share rankings.')
      : !rows.length ? h('p', { class: 'dim', style: 'margin-top:14px' }, 'Nobody has a rated ' + cat + ' game yet. Play a rated game to claim the first place!')
      : h('table', { style: 'margin-top:10px' }, h('tr', {}, ...['#', 'Player', 'Rating', 'Record'].map(x => h('th', {}, x))),
        ...rows.map((r, i) => h('tr', { style: r.uid === me ? 'background:var(--surface2);font-weight:700' : '' }, h('td', { class: 'dim' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1), h('td', {}, h('span', { class: 'lbp' }, pf(r, 34, !FRAME(r.frame).lock || (FRAME(r.frame).lock === cat && i === 0)), r.name), r.uid === me ? h('span', { class: 'tag a', style: 'margin-left:8px' }, 'You') : ''), h('td', {}, h('b', {}, r.rating), r.prov ? h('span', { class: 'dim', title: 'Provisional — few games or a long break', style: 'margin-left:3px' }, '?') : ''), h('td', { class: 'dim' }, `${r.w}W ${r.d}D ${r.l}L`))));
    box.replaceChildren(h('div', { class: 'card' }, tabs(), body,
      own < 0 && isCloud && ME.last[cat] ? h('p', { class: 'dim small', style: 'margin-top:12px' }, `You are not in the top ${rows.length} — your ${cat} rating is ${ME.ratings[cat]}.`) : '',
      h('p', { class: 'dim small', style: 'margin-top:12px' }, 'Only players who have finished a rated game in this mode are listed. A “?” marks a provisional rating (still settling).')));
  }
  draw();
}
const HF = { v: 'all', s: 'recent', d: 'desc' };
function vHistory() {
  const box = h('div'); view.append(box);
  const kindOf = (g) => g.kind || 'online'; let arm = false;
  function draw() {
    const hist = ME.hist; const counts = { all: hist.length, online: 0, bot: 0, coach: 0 }; hist.forEach(g => counts[kindOf(g)]++);
    if (!hist.length) return box.replaceChildren(h('div', { class: 'empty card' }, h('b', {}, 'No games yet'), 'Games you finish online, against the bots and with coaches are saved here automatically, ready to review.', h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'primary', onclick: () => go('play') }, 'Play online'), h('button', { onclick: () => go('computer') }, 'Play a bot'), h('button', { onclick: () => go('coaches') }, 'Try a coach'))));
    const SORTS = [['recent', 'Most recent'], ['brill', 'Brilliant moves'], ['acc', 'Accuracy'], ['elo', 'Estimated Elo']];
    const val = (g) => { if (HF.s === 'recent') return g.date || 0; const r = g.rv; if (!r) return null; const w = mySide(g) === 'w'; return HF.s === 'brill' ? (w ? r.bw : r.bb) : HF.s === 'acc' ? (w ? r.aw : r.ab) : (w ? r.ew : r.eb); };
    const sg = HF.d === 'desc' ? -1 : 1;
    const list = hist.filter(g => HF.v === 'all' || kindOf(g) === HF.v).sort((a, b) => { const x = val(a), y = val(b); if (x == null && y == null) return (b.date || 0) - (a.date || 0); if (x == null) return 1; if (y == null) return -1; return (x - y) * sg || (b.date || 0) - (a.date || 0); }); // unreviewed games always sink to the bottom
    const sorter = h('div', { class: 'row', style: 'margin:0 0 12px;align-items:center;gap:8px' }, h('span', { class: 'dim small' }, 'Sort by'),
      h('select', { onchange: (e) => { HF.s = e.target.value; HF.d = 'desc'; draw(); } }, ...SORTS.map(([v, l]) => h('option', { value: v, selected: HF.s === v }, l))),
      h('button', { title: 'Reverse the order', onclick: () => { HF.d = HF.d === 'desc' ? 'asc' : 'desc'; draw(); } }, HF.d === 'desc' ? '↓ High to low' : '↑ Low to high'),
      HF.s !== 'recent' ? h('span', { class: 'dim small' }, `${list.filter(g => g.rv).length} of ${list.length} reviewed — unreviewed games stay at the bottom`) : '');
    const rvCell = (g) => { const r = g.rv; if (!r) return h('span', { class: 'dim' }, '—'); const w = mySide(g) === 'w'; const a = w ? r.aw : r.ab, e = w ? r.ew : r.eb, b = w ? r.bw : r.bb; return h('span', { style: 'white-space:nowrap' }, h('b', {}, a.toFixed(1) + '%'), h('span', { class: 'dim' }, e ? ` · ~${e}` : ''), b ? h('span', { style: 'color:#1baca6;font-weight:700' }, ` · ${b}!!`) : ''); };
    const near = hist.length >= HCAP * .9 ? h('div', { class: 'status', style: 'margin-bottom:12px' }, `${hist.length.toLocaleString()} / ${HCAP.toLocaleString()} games saved — once full, the oldest are removed. `, h('a', { href: '#history', onclick: (e) => { e.preventDefault(); showBackup('Export backup', 'Save this as a .json file so nothing is lost.'); } }, 'Save a backup')) : '';
    const tabs = h('div', { class: 'seg', style: 'margin-bottom:12px' }, ...[['all', 'All'], ['online', 'Online'], ['bot', 'Bots'], ['coach', 'Coaches']].map(([v, l]) => h('button', { class: HF.v === v ? 'on' : '', onclick: () => { HF.v = v; draw(); } }, `${l} · ${counts[v]}`)));
    const KL = { online: 'Online', bot: 'Bot', coach: 'Coach' };
    box.replaceChildren(h('div', { class: 'card' }, near, tabs, sorter, list.length ? h('table', { class: 'htab' }, h('tr', {}, ...['White', 'Black', 'Result', 'Type', 'Time', 'How', 'Your review', 'Date', ''].map(x => h('th', {}, x))),
      ...list.map(g => h('tr', {}, h('td', {}, g.w), h('td', {}, g.b), h('td', {}, h('b', {}, g.result)), h('td', {}, h('span', { class: 'tag ' + (kindOf(g) === 'online' && g.rated ? 'a' : '') }, KL[kindOf(g)] + (kindOf(g) === 'online' && g.rated ? ' · Rated' : ''))), h('td', {}, h('span', { class: 'tag' }, g.tcl || tcName(g.time, g.inc))), h('td', { class: 'dim' }, g.reason), h('td', {}, rvCell(g)), h('td', { class: 'dim' }, new Date(g.date).toLocaleDateString()),
        h('td', { style: 'white-space:nowrap' }, h('button', { onclick: () => { wantReview = true; go('analysis', pgnOf(g.sans)); } }, 'Review'), ' ', h('button', { title: 'Show PGN', onclick: () => showText('PGN', pgnOf(g.sans, { White: g.w, Black: g.b, Result: g.result })) }, 'PGN'), ' ', h('button', { title: 'Delete this game', onclick: () => { ME.hist = ME.hist.filter(x => x !== g); BE.deleteGames([g.id]); saveMe(); draw(); } }, '✕'))))) : h('div', { class: 'dim', style: 'padding:14px 4px' }, 'No games of this type yet.'),
      h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { onclick: () => { if (!arm) { arm = true; draw(); return; } arm = false; BE.deleteGames(list.map(g => g.id)); ME.hist = ME.hist.filter(g => !list.includes(g)); saveMe(); draw(); } }, arm ? `Click again to delete ${list.length}` : (HF.v === 'all' ? 'Clear all games' : 'Clear these games')), ...(isCloud ? [h('button', { onclick: () => showBackup('Export games', 'A JSON copy of your profile and the latest games loaded from your account.') }, 'Export'), h('span', { class: 'dim small' }, 'Saved to your account — available on every device.')] : [h('button', { onclick: () => showBackup('Export backup', 'Save this as a .json file to keep a backup or move to another device.') }, 'Backup'), h('button', { onclick: restoreDialog }, 'Restore'), h('span', { class: 'dim small' }, `Demo mode: saved in this browser only (up to ${HCAP.toLocaleString()} games).`)]))));
  }
  draw();
}

/* ============ TWO PLAYERS ON ONE SCREEN ============ */
function vLocal() {
  const ui = gameUI({ orientation: 'w', clocks: false }); ui.setBars('w'); ui.navEl && 0; const setOp = opLine(ui);
  let chess = new Chess(), fens = [chess.fen()], ply = null, last = [null], autoFlip = false, seenN = 0, startFen = null, over = false;
  const L = () => chess.history().length, live = () => ply === null;
  const set = (p) => { p = Math.max(0, Math.min(L(), p)); ply = p === L() ? null : p; render(); };
  navButtons(ui, () => ({ ply: ply === null ? L() : ply, len: L() }), set);
  ui.bars.w.nm.textContent = 'White'; ui.bars.b.nm.textContent = 'Black'; ui.bars.w.rt.textContent = ''; ui.bars.b.rt.textContent = '';
  ui.board.o.legal = (sq) => live() && !chess.isGameOver() ? legalFrom(chess.fen())(sq) : [];
  ui.board.o.canMove = (sq) => { if (!live() || chess.isGameOver()) return false; const p = ui.board.pieces.get(sq); return p && p.key[0] === chess.turn(); };
  ui.board.o.onMove = (from, to, promo) => {
    const fenB = chess.fen(), mover = chess.turn(); let mv; try { mv = chess.move({ from, to, promotion: promo || 'q' }); } catch { return render(); }
    fens.push(chess.fen()); last.push(mv); moveSound(mv.san); brilliantCheck(ui.board, fenB, mv, mover);
    if (autoFlip && !chess.isGameOver()) { ui.board.setOrientation(chess.turn()); ui.setBars(chess.turn()); }
    if (chess.isGameOver()) endSound(chess); render();
  };
  const load = (fen) => { try { const c = new Chess(fen.trim()); chess = c; startFen = c.fen() === new Chess().fen() ? null : c.fen(); fens = [c.fen()]; last = [null]; ply = null; seenN = 0; ui.board.setOrientation(c.turn()); ui.setBars(c.turn()); render(); return true; } catch { return false; } };
  function render() {
    const hist = chess.history({ verbose: true }), p = ply === null ? hist.length : ply;
    if (p === hist.length && chess.isCheckmate()) mateFx(ui.board, fens[p]);
    ui.board.setFen(fens[p]); ui.board.setLast(last[p]); ui.board.setCheck(p === hist.length && chess.inCheck() ? kingSq(fens[p], chess.turn()) : null); ui.board.setArrows([]);
    setCaps(ui, fens[p]); drawMoves(ui, hist.map(m => m.san), p, set); setOp(hist.slice(0, p).map(m => m.san));
    ui.status.className = 'status' + (chess.isGameOver() ? ' over' : '');
    ui.status.textContent = chess.isCheckmate() ? `Checkmate — ${chess.turn() === 'w' ? 'Black' : 'White'} wins 🎉` : chess.isDraw() ? 'Draw (' + (chess.isStalemate() ? 'stalemate' : chess.isThreefoldRepetition() ? 'repetition' : chess.isInsufficientMaterial() ? 'insufficient material' : '50-move rule') + ')' : `${chess.turn() === 'w' ? 'White' : 'Black'} to move${chess.inCheck() ? ' — check!' : ''}`;
    ui.ctrl.replaceChildren(
      h('button', { disabled: !L(), onclick: () => { chess.undo(); fens.pop(); last.pop(); ply = null; if (autoFlip) { ui.board.setOrientation(chess.turn()); ui.setBars(chess.turn()); } render(); } }, 'Undo'),
      h('button', { onclick: () => { ui.board.flip(); ui.setBars(ui.board.o.orientation); render(); } }, 'Flip'),
      h('button', { class: autoFlip ? 'primary' : '', title: 'Turn the board to face whoever is to move', onclick: () => { autoFlip = !autoFlip; if (autoFlip) { ui.board.setOrientation(chess.turn()); ui.setBars(chess.turn()); } render(); } }, autoFlip ? 'Auto-flip: on' : 'Auto-flip: off'),
      h('button', { onclick: () => { const ta = h('input', { placeholder: 'Paste a FEN to set up a position…', style: 'width:100%' }), err = h('div', { class: 'small', style: 'color:var(--red);margin-top:6px' }); modal(h('div', {}, h('h2', {}, 'Set up a position'), h('p', { class: 'dim small' }, 'Handy for testing a sacrifice: paste a FEN, then play the move for either side.'), ta, err, h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { if (load(ta.value)) $('#modal').hidden = true; else err.textContent = 'That is not a valid FEN.'; } }, 'Load')))); } }, 'Set up'),
      h('button', { onclick: () => showText('PGN', chess.pgn()) }, 'PGN'),
      h('button', { class: chess.isGameOver() ? 'primary' : '', disabled: L() < 2 || !!startFen, title: startFen ? 'Review needs a game from the starting position' : '', onclick: () => { wantReview = true; go('analysis', chess.pgn()); } }, 'Game review'),
      h('button', { onclick: () => { if (!L() || confirm('Start a new game?')) { chess = new Chess(); fens = [chess.fen()]; last = [null]; ply = null; startFen = null; ui.board.setOrientation('w'); ui.setBars('w'); render(); } } }, 'New game'));
  }
  ui.extra.append(h('div', { class: 'card', style: 'margin-top:12px' }, h('b', {}, 'Two players, one screen'), h('p', { class: 'dim small', style: 'margin:6px 0 0' }, 'Take turns on the same board. Brilliant moves are detected for both sides — after a sacrifice the engine checks it for about a second, then the animation plays.')));
  render();
}

/* ============ BRILLIANTFISH PROFILE (built from your saved games against it) ============ */
function vFish() {
  const name = 'Brilliantfish';
  const side = (g) => String(g.w).startsWith(name) ? 'w' : 'b';
  const games = ME.hist.filter(g => g.kind === 'bot' && g.sans && (String(g.w).startsWith(name) || String(g.b).startsWith(name))).sort((a, b) => (b.date || 0) - (a.date || 0));
  const outcome = (g) => g.result === '*' ? null : g.result === '1/2-1/2' ? 'd' : (g.result === '1-0') === (side(g) === 'w') ? 'w' : 'l';
  const n = { w: 0, l: 0, d: 0 }; games.forEach(g => { const o = outcome(g); if (o) n[o]++; });
  const moves = games.flatMap(g => { const mine = side(g) === 'w' ? 0 : 1; return [...new Set([...(g.bf || []), ...(g.rv && g.rv.at || [])])].filter(i => i % 2 === mine && i < g.sans.length).sort((a, b) => a - b).map(i => ({ g, i })); });
  const label = (g, i) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${g.sans[i]}`;
  const card = ({ g, i }) => {
    const b = h('div'); const o = outcome(g);
    const a = h('a', { class: 'mini', href: '#', onclick: (e) => { e.preventDefault(); wantPly = i + 1; go('analysis', pgnOf(g.sans)); } },
      h('small', {}, h('b', { style: 'color:#1baca6' }, label(g, i) + ' !!'), h('span', {}, new Date(g.date).toLocaleDateString())), b,
      h('small', {}, h('span', {}, o === 'w' ? 'Fish won' : o === 'l' ? 'Fish lost' : o === 'd' ? 'Draw' : 'Unfinished')));
    const rp = replay(g.sans.slice(0, i + 1)); const board = new Board(b, { coords: false, orientation: side(g) }); board.setFen(rp.fens[i + 1], false); board.setLast(rp.verbose[i]); return a;
  };
  const stat = (v, l) => h('div', { class: 'stat' }, h('b', {}, String(v)), h('span', {}, l));
  const RES = { w: 'Won', l: 'Lost', d: 'Draw' };
  const nums = (r, b) => [stat(r.w, 'wins'), stat(r.l, 'losses'), stat(r.d, 'draws'), stat(b, 'brilliant moves')];
  const totals = h('div', { class: 'stats' }, ...nums(n, moves.length)), note = h('p', { class: 'dim small', style: 'margin:0' }, 'The record is from the fish’s side and counts your games against it.');
  BE.fishRecord().then((r) => {
    if (!r || route.p !== 'fish') return;
    totals.replaceChildren(...nums(r, r.b));
    note.textContent = `All players, from the fish’s side. Against you: ${n.w} won · ${n.l} lost · ${n.d} drawn · ${moves.length} brilliant.`;
  });
  view.append(h('div', { class: 'stack' },
    h('div', { class: 'card' }, h('div', { class: 'row', style: 'margin-top:0;align-items:center' }, h('div', { class: 'avatar', style: 'width:64px;height:64px' }, h('i', { class: 'wQ', style: 'width:46px;height:46px' })),
      h('div', { style: 'flex:1;min-width:180px' }, h('div', { style: 'font-size:22px;font-weight:700' }, name + ' · ' + bElo(BOTS.find(b => b.name === name))), h('div', { class: 'dim small' }, BOTS.find(b => b.name === name).blurb)),
      h('button', { class: 'primary', onclick: () => go('computer', name) }, 'Play ' + name))),
    totals, note,
    h('div', { class: 'card' }, h('h2', {}, 'Brilliant moves against you'),
      moves.length ? h('div', { class: 'live', style: 'grid-template-columns:repeat(auto-fill,minmax(190px,1fr))' }, ...moves.slice(0, 24).map(card)) : h('div', { class: 'dim small', style: 'margin-top:8px' }, 'None yet. When it sacrifices a piece against you, the position shows up here.'),
      moves.length > 24 ? h('p', { class: 'dim small' }, `Showing the latest 24 of ${moves.length}.`) : ''),
    h('div', { class: 'card' }, h('h2', {}, 'Games'),
      games.length ? h('div', { style: 'overflow-x:auto' }, h('table', {}, h('tr', {}, ...['Fish played', 'Fish result', 'How', 'Moves', 'Date', ''].map(x => h('th', {}, x))),
        ...games.slice(0, 20).map(g => h('tr', {}, h('td', {}, side(g) === 'w' ? 'White' : 'Black'), h('td', {}, h('b', {}, RES[outcome(g)] || '—')), h('td', { class: 'dim' }, g.reason), h('td', {}, String(Math.ceil(g.sans.length / 2))), h('td', { class: 'dim' }, new Date(g.date).toLocaleDateString()), h('td', {}, h('button', { onclick: () => { wantReview = true; go('analysis', pgnOf(g.sans)); } }, 'Review'))))))
        : h('div', { class: 'dim small', style: 'margin-top:8px' }, 'You have not played it yet.'))));
}

/* ============ COMPUTER (official Stockfish bots) ============ */
let sfObj = null, sfState = 'idle', sfErr = '';
function getSF() {
  if (sfObj) return sfObj.init();
  sfObj = new Stockfish(); sfState = 'loading'; notifySf();
  const p = sfObj.init().then((e) => { sfState = 'ready'; notifySf(); return e; }, (err) => { sfState = 'failed'; sfErr = String(err.message || err); sfObj = null; notifySf(); throw err; });
  return p;
}
const sfSubs = new Set(); const notifySf = () => sfSubs.forEach(f => f());
const sfLabel = () => sfState === 'ready' ? `Stockfish 19 · WASM · ready` : sfState === 'loading' ? 'Stockfish 19 · loading engine…' : sfState === 'failed' ? 'Stockfish unavailable — using built-in fallback engine' : 'Stockfish 19';
// Bots: Elo >= 1320 uses Stockfish's own UCI_LimitStrength/UCI_Elo scale; weaker bots cap depth and add random slips.
const BOTS = [
  { elo: 400, name: 'Pip', band: 'Beginner', key: 'wP', blurb: 'Just learned the moves. Hangs pieces constantly.', skill: 0, depth: 1, rand: .55, ms: 250 },
  { elo: 600, name: 'Wren', band: 'Beginner', key: 'wP', blurb: 'Plays fast and misses most tactics.', skill: 0, depth: 1, rand: .35, ms: 250 },
  { elo: 800, name: 'Otto', band: 'Beginner', key: 'wN', blurb: 'Knows basic captures, blunders under pressure.', skill: 0, depth: 2, rand: .22, ms: 300 },
  { elo: 1000, name: 'Maya', band: 'Beginner', key: 'wN', blurb: 'Solid opening ideas, loose middlegame.', skill: 0, depth: 3, rand: .12, ms: 300 },
  { elo: 1200, name: 'Hugo', band: 'Intermediate', key: 'wB', blurb: 'Sees one-move threats. Still slips occasionally.', skill: 0, depth: 5, rand: .05, ms: 350 },
  { elo: 1400, name: 'Ines', band: 'Intermediate', key: 'wB', blurb: 'A steady club player.', elo2: 1400 },
  { elo: 1600, name: 'Theo', band: 'Intermediate', key: 'wB', blurb: 'Good tactics, average endgames.', elo2: 1600 },
  { elo: 1800, name: 'Vera', band: 'Intermediate', key: 'wR', blurb: 'Rarely drops material.', elo2: 1800 },
  { elo: 2000, name: 'Cato', band: 'Advanced', key: 'wR', blurb: 'Expert level. Punishes inaccuracies.', elo2: 2000 },
  { elo: 2200, name: 'Lena', band: 'Advanced', key: 'wR', blurb: 'Master strength.', elo2: 2200 },
  { elo: 2400, name: 'Boris', band: 'Advanced', key: 'wQ', blurb: 'International-master level.', elo2: 2400 },
  { elo: 2600, name: 'Ada', band: 'Maximum', key: 'wQ', blurb: 'Grandmaster level.', elo2: 2600 },
  { elo: 2800, name: 'Iris', band: 'Maximum', key: 'wQ', blurb: 'Super-grandmaster level.', elo2: 2800 },
  { elo: 3190, name: 'Stockfish', band: 'Maximum', key: 'wK', blurb: 'Full strength, no handicap.', elo2: 3190 },
  { elo: 1600, label: '1600+', name: 'Brilliantfish', band: 'Special', key: 'wQ', blurb: 'Plays like a 1600 — until it sees a sacrifice. Then it goes for it, flashy and fearless.', elo2: 1600, special: 'brilliant' },
  { elo: 0, label: '???', name: 'Worstfish', band: 'Special', key: 'wP', blurb: 'Checks every legal move and plays the worst one. Can you lose to it? Can you win?', special: 'worst' },
];
const bElo = (b) => b.label || b.elo;
// Brilliantfish: hunts for sacrifices, more eagerly than the review's "Brilliant" test — it also takes mating sacrifices,
// slightly riskier ones and pawn sacrifices, and keeps sacrificing when already winning.
async function brilliantMove(fen) {
  const ch = new Chess(fen), col = ch.turn(), me = (w) => col === 'w' ? w : 100 - w;
  const gift = (m) => m.piece === 'k' || m.promotion ? 0 : offered(fen, m); // material really given up
  const cands = ch.moves({ verbose: true }).map(m => ({ m, g: gift(m) })).filter(x => x.g >= (x.m.piece === 'p' ? 1 : 2))
    .sort((a, b) => (a.m.piece === 'p') - (b.m.piece === 'p') || b.g - a.g).slice(0, 8); // biggest piece sacrifices first, pawns last
  if (!cands.length) return null;
  const before = me((await evalMulti(fen, 260)).wp);
  let best = null;
  for (const { m, g } of cands) {
    const pawn = m.piece === 'p'; if (pawn && best && !best.pawn) break;
    const c = new Chess(fen); c.move(m.san); const aft = me((await evalMulti(c.fen(), 260)).wp);
    if (before - aft > (pawn ? 4 : 6) || aft < 35) continue;
    const score = aft + g * 3 - (pawn ? 100 : 0);
    if (!best || score > best.score) best = { m, score, pawn };
  }
  return best && { from: best.m.from, to: best.m.to, promotion: best.m.promotion, pawn: best.pawn };
}
// Worstfish: score the position after every legal move and play the one that is worst for the side moving
async function worstMove(fen) {
  const ch = new Chess(fen), col = ch.turn(), sg = col === 'w' ? 1 : -1, scored = [];
  for (const m of ch.moves({ verbose: true })) {
    const c = new Chess(fen); c.move(m.san); let sc;
    if (c.isCheckmate()) sc = 1e6; else if (c.isDraw() || c.isStalemate()) sc = 0;
    else { try { const e = await evalPos(c.fen(), 70); sc = e.mate != null ? sg * (e.mate > 0 ? 1 : -1) * (1e5 - Math.abs(e.mate)) : sg * (e.cp || 0); } catch { sc = 0; } }
    scored.push({ m, sc });
  }
  scored.sort((a, b) => a.sc - b.sc); const lim = scored[0].sc + (scored[0].sc < -9e4 ? 0 : 40), pool = scored.filter(x => x.sc <= lim);
  const m = pool[Math.floor(Math.random() * pool.length)].m; return { from: m.from, to: m.to, promotion: m.promotion };
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const uci = (m) => m && ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
async function botMove(fen, bot) {
  const t0 = performance.now(); const legal = new Chess(fen).moves({ verbose: true });
  if (!legal.length) return null;
  let mv = null;
  if (bot.special === 'worst') { try { mv = await worstMove(fen); } catch { const m = legal[Math.floor(Math.random() * legal.length)]; mv = { from: m.from, to: m.to, promotion: m.promotion }; } }
  else if (bot.special === 'brilliant') { mv = await brilliantMove(fen).catch(() => null); if (mv && !mv.pawn) { mv.brill = true; toast('🐟 Brilliantfish is sacrificing…'); } }
  if (mv) { /* special move already chosen */ }
  else if (bot.rand && Math.random() < bot.rand) { const m = legal[Math.floor(Math.random() * legal.length)]; mv = { from: m.from, to: m.to, promotion: m.promotion }; }
  else try {
    const sf = await getSF();
    const r = bot.elo2 ? await sf.go(fen, { elo: bot.elo2, movetime: bot.elo2 >= 3190 ? 2200 : Math.round(500 + (bot.elo2 - 1320) / 1870 * 1500) }) : await sf.go(fen, { skill: bot.skill, depth: bot.depth, movetime: bot.ms });
    mv = uci(r.move);
  } catch { const r = await askEngine(fen, Math.min(6000, 100 + bot.elo * .8), Math.max(1, Math.min(8, Math.round(bot.elo / 330))), bot.elo < 1500 ? 150 : 0); mv = r.from ? { from: r.from, to: r.to, promotion: r.promotion } : null; }
  const wait = 450 - (performance.now() - t0); if (wait > 0) await sleep(wait);
  return mv;
}
async function evalPos(fen, ms = 900) { // returns {cp(white persp), mate, move(from,to), depth}
  try { const r = await (await getSF()).go(fen, { movetime: ms }); const w = fen.split(' ')[1] === 'w' ? 1 : -1; return { cp: r.cp == null ? null : r.cp * w, mate: r.mate == null ? null : r.mate * w, move: uci(r.move), depth: r.depth }; }
  catch { const r = await askEngine(fen, ms, 6); const w = fen.split(' ')[1] === 'w' ? 1 : -1; const m = Math.abs(r.score) > 90000; return { cp: m ? null : r.score * w, mate: m ? (r.score > 0 ? 1 : -1) * w : null, move: r.from ? { from: r.from, to: r.to } : null, depth: r.depth }; }
}
let engine, engineReq = 0; // built-in fallback engine
function askEngine(fen, ms, d, noise = 0) {
  if (!engine) engine = new Worker('engine.js', { type: 'module' });
  const id = ++engineReq;
  return new Promise((res) => { const f = (e) => { if (e.data.id === id) { engine.removeEventListener('message', f); res(e.data); } }; engine.addEventListener('message', f); engine.postMessage({ id, fen, ms, depth: d, noise }); });
}
function vComputer(pick) {
  const box = h('div'); view.append(box);
  let color = 'white', sel = BOTS.find(b => b.name === pick) || BOTS.find(b => b.elo === 1400), tc = ls('botTc') ? JSON.parse(ls('botTc')) : null;
  const TCS = [null, [1, 0], [2, 1], [3, 0], [3, 2], [5, 0], [10, 0], [15, 10], [30, 0]];
  getSF().catch(() => {}); // warm up the engine while the player chooses
  const eng = h('span'); const upd = () => { eng.replaceChildren(h('span', { class: 'dot' + (sfState === 'ready' ? ' ok' : '') }), ' ' + sfLabel()); };
  sfSubs.add(upd); cleanups.push(() => sfSubs.delete(upd)); upd();
  function draw() {
    box.replaceChildren(h('div', { class: 'cols' },
      h('div', { class: 'stack' }, ...['Beginner', 'Intermediate', 'Advanced', 'Maximum', 'Special'].map(band => h('div', { class: 'card' }, h('h2', {}, band, h('span', { class: 'count' }, band === 'Beginner' ? '400–1000' : band === 'Intermediate' ? '1200–1800' : band === 'Advanced' ? '2000–2400' : band === 'Special' ? 'Novelty bots' : '2600+')),
        h('div', { class: 'bots' }, ...BOTS.filter(b => b.band === band).map(b => h('div', { class: 'bot' + (sel === b ? ' on' : ''), onclick: () => { sel = b; draw(); }, ondblclick: () => start() },
          h('div', { class: 'avatar' }, h('i', { class: b.key })), h('div', { class: 'bi' }, h('b', {}, b.name), h('span', {}, b.blurb)), h('div', { class: 'belo' }, bElo(b)))))))),
      h('div', { class: 'sticky' }, h('div', { class: 'card' }, h('h2', {}, 'New game'),
        h('div', { class: 'row', style: 'margin-top:0' }, h('div', { class: 'avatar', style: 'width:52px;height:52px' }, h('i', { class: sel.key, style: 'width:36px;height:36px' })), h('div', {}, h('div', { style: 'font-size:18px;font-weight:700' }, `${sel.name} · ${bElo(sel)}`), h('div', { class: 'dim small' }, sel.blurb))),
        sel.special === 'brilliant' ? h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { onclick: () => go('fish') }, 'View profile')) : '',
        h('h3', { style: 'margin-top:16px' }, 'You play'), h('div', { class: 'seg' }, ...['white', 'random', 'black'].map(c => h('button', { class: color === c ? 'on' : '', onclick: () => { color = c; draw(); } }, c[0].toUpperCase() + c.slice(1)))),
        h('h3', { style: 'margin-top:16px' }, 'Time control'), h('div', { class: 'seg', style: 'flex-wrap:wrap' }, ...TCS.map(t => h('button', { class: (tc ? tc.m + ',' + tc.inc : '') === (t ? t.join() : '') ? 'on' : '', onclick: () => { tc = t ? { m: t[0], inc: t[1] } : null; lsSet('botTc', JSON.stringify(tc)); draw(); } }, t ? `${t[0]}+${t[1]}` : '∞'))),
        h('div', { class: 'dim small', style: 'margin-top:6px' }, tc ? `${tc.m} min per side${tc.inc ? ' + ' + tc.inc + ' s per move' : ''} — the clock starts after both sides have moved` : 'Unlimited time'),
        h('label', { class: 'toggle', style: 'margin-top:14px' }, h('input', { type: 'checkbox', ...(S.evalbar ? { checked: true } : {}), onchange: (e) => { S.evalbar = e.target.checked; applyTheme(); } }), h('div', {}, h('b', {}, 'Evaluation bar'), h('span', {}, 'Show a live engine evaluation next to the board'))),
        h('div', { class: 'row', style: 'margin-top:20px' }, h('button', { class: 'primary', style: 'flex:1;padding:12px', onclick: () => start() }, 'Start game')),
        h('div', { class: 'small dim', style: 'margin-top:12px' }, eng.cloneNode(false) && '', h('div', {}, eng)),
        h('p', { class: 'dim small', style: 'margin:12px 0 0' }, 'Bots run the official Stockfish 19 engine (lite network) in your browser. From 1400 up, strength uses Stockfish’s own Elo scale (UCI_Elo, calibrated against engine rating lists). Bots under 1320 are weakened by limiting depth and adding random slips, so their ratings are approximate — and not the same scale as chess.com or lichess ratings.')))));
  }
  function start() {
    const bot = sel; const col = color === 'random' ? (Math.random() < .5 ? 'white' : 'black') : color; const mine = col === 'white' ? 'w' : 'b';
    const T = tc; const ui = gameUI({ orientation: mine, clocks: !!T }); ui.setBars(mine); const setOp = opLine(ui);
    const chess = new Chess(); let ply = null, thinking = false, over = false, hint = null, resigned = false, token = 0, flagged = null;
    const clk = T ? { w: T.m * 60000, b: T.m * 60000 } : null; let last = performance.now();
    const settle = () => { const c = chess.turn() === 'w' ? 'b' : 'w'; /* side that just moved */ const n = chess.history().length; const now = performance.now(); if (clk && n >= 3) { clk[c] = Math.max(0, clk[c] - (now - last)) + T.inc * 1000; } last = now; };
    const running = () => clk && !over && chess.history().length >= 2;
    function showClocks() { if (!clk) return; const now = performance.now(), tn = chess.turn(); for (const c of ['w', 'b']) { const run = running() && tn === c; const ms = clk[c] - (run ? now - last : 0); ui.bars[c].clock.textContent = fmtClock(ms); ui.bars[c].clock.classList.toggle('act', run); ui.bars[c].clock.classList.toggle('low', ms < 10000 && !over); if (run && ms <= 0) { flagged = c; over = true; token++; thinking = false; snd.end(); render(); return; } } }
    const clockTimer = clk ? setInterval(showClocks, 100) : null;
    const setNames = () => { ui.bars[mine].nm.textContent = ME.name; ui.bars[mine].rt.textContent = ''; const o = ui.bars[mine === 'w' ? 'b' : 'w']; o.nm.textContent = bot.name; o.rt.textContent = `Bot · ${bElo(bot)}`; o.av.className = 'av ' + (mine === 'w' ? 'b' : 'w') + bot.key[1]; };
    const L = () => chess.history().length;
    const set = (p) => { p = Math.max(0, Math.min(L(), p)); ply = p === L() ? null : p; render(); };
    navButtons(ui, () => ({ ply: ply === null ? L() : ply, len: L() }), set);
    const live = () => ply === null;
    let saved = false, seenN = 0; const bf = new Map(); // ply -> SAN of Brilliantfish's sacrifices
    const saveOnce = (abandon) => {
      if (saved) return; const n = chess.history().length; if (abandon ? n < 4 : false) return; saved = true;
      const mw = mine === 'w', botName = `${bot.name} (Bot ${bElo(bot)})`, me = `${ME.name}`;
      let result = '1/2-1/2', reason = 'Draw';
      if (abandon) { result = '*'; reason = 'Unfinished'; }
      else if (flagged) { result = flagged === 'w' ? '0-1' : '1-0'; reason = 'Time out'; }
      else if (resigned) { result = mw ? '0-1' : '1-0'; reason = 'Resigned'; }
      else if (chess.isCheckmate()) { result = chess.turn() === 'w' ? '0-1' : '1-0'; reason = 'Checkmate'; }
      else if (chess.isStalemate()) reason = 'Stalemate'; else if (chess.isThreefoldRepetition()) reason = 'Repetition'; else if (chess.isInsufficientMaterial()) reason = 'Insufficient material'; else reason = '50-move rule';
      if (bot.special === 'brilliant' && !abandon && chess.history().length >= 4) BE.addFishResult(result === '1/2-1/2' ? 'd' : (result === '1-0') === mw ? 'l' : 'w', [...bf].filter(([i, s]) => chess.history()[i] === s).length);
      recordGame({ kind: 'bot', me: mw ? 'w' : 'b', w: mw ? me : botName, b: mw ? botName : me, result, reason, sans: chess.history(), tcl: T ? `${T.m}+${T.inc}` : 'Untimed', ...(bot.special === 'brilliant' ? { bf: [...bf].filter(([i, s]) => chess.history()[i] === s).map(([i]) => i) } : {}) });
    };
    let evBar = null, evFen = '', evTok = 0;
    if (S.evalbar) { evBar = evalBarEl(); const bw = ui.board.el.parentElement, gr = bw.parentElement; gr.style.gridTemplateColumns = 'auto auto minmax(280px,360px)'; gr.insertBefore(h('div', { class: 'evalcol' }, evBar), bw); }
    async function updEval(fen) { if (!evBar || fen === evFen) return; evFen = fen; const my = ++evTok; const e = await evalMulti(fen, 350); if (my === evTok) { evBar.classList.toggle('flip', ui.board.o.orientation === 'b'); setEvalBar(evBar, e.wp, e.txt); } }
    let pre = null; const clearPre = () => { pre = null; ui.board.setPremove([]); };
    ui.board.o.legal = (sq) => live() && !over ? (chess.turn() === mine ? legalFrom(chess.fen())(sq) : premoveFrom(chess.fen(), mine)(sq)) : [];
    ui.board.o.canMove = (sq) => { if (!live() || over) return false; const p = ui.board.pieces.get(sq); return p && p.key[0] === mine; };
    ui.board.o.onCancel = clearPre;
    ui.board.o.onMove = (from, to, promo) => { if (chess.turn() !== mine) { pre = { from, to, promo }; ui.board.setPremove([from, to]); return; } let mv; try { mv = chess.move({ from, to, promotion: promo || 'q' }); } catch { return; } hint = null; settle(); moveSound(mv.san); afterMove(); };
    function afterMove() { render(); if (chess.isGameOver()) return finish(); if (chess.turn() !== mine) botTurn(); }
    async function botTurn() {
      const my = ++token; thinking = true; render();
      let r = null; try { r = await botMove(chess.fen(), bot); } catch (e) { console.warn('bot move failed', e); } if (my !== token || over) return; thinking = false;
      if (!r && chess.turn() !== mine) { const lg = chess.moves({ verbose: true }); if (lg.length) r = lg[Math.floor(Math.random() * lg.length)]; } // never leave the bot "thinking" with no move
      if (!r || chess.turn() === mine) return render();
      let m2; try { m2 = chess.move(r); } catch { const lg = chess.moves({ verbose: true }); m2 = chess.move(lg[0]); }
      if (r.brill) bf.set(chess.history().length - 1, m2.san);
      settle(); moveSound(m2.san); render(); if (chess.isGameOver()) return finish();
      if (pre && chess.turn() === mine) { const p = pre; clearPre(); let mv; try { mv = chess.move({ from: p.from, to: p.to, promotion: p.promo || 'q' }); } catch {} if (mv) { settle(); moveSound(mv.san); afterMove(); } }
    }
    function finish() { over = true; endSound(chess); render(); }
    function render() {
      if (over) saveOnce();
      setNames();
      const hist = chess.history({ verbose: true }); const fens = replay(chess.history()).fens; const p = ply === null ? hist.length : ply;
      seenN = Math.min(seenN, hist.length); if (hist.length > seenN) { if (ply === null) brilliantCheck(ui.board, fens[hist.length - 1], hist[hist.length - 1], hist.length % 2 ? 'w' : 'b', mine === (hist.length % 2 ? 'w' : 'b') ? earnBrilliant : null); seenN = hist.length; }
      ui.board.setFen(fens[p]); ui.board.setLast(p > 0 ? hist[p - 1] : null);
      if (p === hist.length && chess.isCheckmate()) mateFx(ui.board, fens[p]);
      ui.board.setCheck(chess.inCheck() && p === hist.length ? kingSq(fens[p], chess.turn()) : null);
      ui.board.setArrows(hint && p === hist.length ? [hint] : []);
      setCaps(ui, fens[p]); drawMoves(ui, hist.map(m => m.san), p, set); setOp(hist.slice(0, p).map(m => m.san)); if (evBar) updEval(fens[p]); showClocks();
      let msg = thinking ? `${bot.name} is thinking…` : chess.turn() === mine ? 'Your turn' : '';
      if (flagged) msg = flagged === mine ? `Time out — ${bot.name} wins` : 'Time out — you win on time! 🎉';
      else if (resigned) msg = `You resigned — ${bot.name} wins`;
      else if (chess.isCheckmate()) msg = chess.turn() === mine ? `Checkmate — ${bot.name} wins` : 'Checkmate — you win! 🎉';
      else if (chess.isDraw()) msg = 'Draw (' + (chess.isStalemate() ? 'stalemate' : chess.isThreefoldRepetition() ? 'repetition' : chess.isInsufficientMaterial() ? 'insufficient material' : '50-move rule') + ')';
      ui.status.replaceChildren(thinking ? h('span', { class: 'spin' }) : '', msg); ui.status.className = 'status' + (over ? ' over' : '');
      ui.ctrl.replaceChildren(
        h('button', { disabled: over, onclick: () => { over = true; resigned = true; clearPre(); token++; thinking = false; snd.end('loss'); render(); } }, 'Resign'),
        h('button', { disabled: L() === 0 || over || !!clk, onclick: () => { token++; thinking = false; if (chess.turn() === mine) chess.undo(); chess.undo(); hint = null; ply = null; clearPre(); if (chess.turn() !== mine) botTurn(); else render(); } }, 'Takeback'),
        h('button', { disabled: thinking || over || chess.turn() !== mine, onclick: async () => { const r = await evalPos(chess.fen(), 1000); if (r.move) { hint = [r.move.from, r.move.to]; render(); } } }, 'Hint'),
        h('button', { onclick: () => { ui.board.flip(); ui.setBars(ui.board.o.orientation); if (evBar) { evBar.classList.toggle('flip', ui.board.o.orientation === 'b'); evFen = ''; } render(); } }, 'Flip'),
        h('button', { onclick: () => showText('PGN', chess.pgn()) }, 'PGN'),
        h('button', { class: over ? 'primary' : '', disabled: L() < 2, onclick: () => { wantReview = true; go('analysis', chess.pgn()); } }, 'Game review'),
        h('button', { class: 'primary', onclick: () => go('computer') }, 'New game'));
    }
    cleanups.push(() => { if (!over) saveOnce(true); token++; clearInterval(clockTimer); });
    render(); if (chess.turn() !== mine) botTurn();
  }
  draw();
}


/* ============ GAME REVIEW (move classification) ============ */
const CLS = [
  ['brilliant', 'Brilliant', '!!', '#1baca6'], ['great', 'Great move', '!', '#5c8bb0'], ['best', 'Best', '★', '#81b64c'], ['excellent', 'Excellent', '+', '#96bc4b'],
  ['good', 'Good', '✓', '#96af8b'], ['book', 'Book', '≡', '#a88865'], ['inaccuracy', 'Inaccuracy', '?!', '#f7c631'], ['mistake', 'Mistake', '?', '#e58f2a'],
  ['miss', 'Miss', '×', '#ff7769'], ['blunder', 'Blunder', '??', '#ca3431'],
];
const CLSM = Object.fromEntries(CLS.map(c => [c[0], { id: c[0], label: c[1], sym: c[2], color: c[3] }]));
const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
const PV = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
// Best material the side to move can win by captures, following the whole exchange anywhere on the board
function gain(ch, depth) {
  if (!depth) return 0; let best = 0;
  for (const m of ch.moves({ verbose: true }).filter(m => m.captured).sort((a, b) => PV[b.captured] - PV[a.captured])) {
    if (PV[m.captured] <= best) break;
    ch.move(m); best = Math.max(best, PV[m.captured] - gain(ch, depth - 1)); ch.undo();
  }
  return best;
}
// Material really given up by playing mv: the opponent takes the moved piece and we cannot win it back,
// either on that square or by grabbing something elsewhere. Trades and offers that can be repaid are <= 0.
function offered(fen, mv) {
  const ch = new Chess(fen); ch.move(mv.san); let best = 0;
  for (const k of ch.moves({ verbose: true }).filter(k => k.to === mv.to && k.captured)) { ch.move(k); best = Math.max(best, PV[k.captured] - gain(ch, 6)); ch.undo(); }
  return best - (PV[mv.captured] || 0);
}
function isSacrifice(fen, mv) {
  return 'nbrq'.includes(mv.piece) && !mv.promotion && offered(fen, mv) >= 2;
}

/* ---- chess.com-style classification: the Expected Points model ----
   Expected points = chance of scoring for the player (1 = certain win, 0 = certain loss), from the engine evaluation and the player's rating.
   A move is graded by how many expected points it loses against the engine's best move:
   Best 0 · Excellent ≤0.02 · Good ≤0.05 · Inaccuracy ≤0.10 · Mistake ≤0.20 · Blunder >0.20 (the limits chess.com publishes).
   Brilliant = a good piece sacrifice: best or nearly best, you are not worse afterwards, and you were not already completely winning without it.
   Newer players get more generous limits, as chess.com describes. Rating dependence of the curve itself is an approximation (chess.com does not publish it). */
const myRating = () => Math.max(...Object.values(ME.ratings || { x: 800 }));
const epK = (r) => 0.0025 + 0.0012 * Math.max(0, Math.min(1, (r - 600) / 1800));
const gen = (r) => Math.max(0, Math.min(1, ((r || 1200) - 600) / 1500)); // 0 = beginner (generous) .. 1 = strong (strict)
function epLine(l, col, r) { const w = l.mate != null ? (l.mate > 0 ? 1 : 0) : 1 / (1 + Math.exp(-epK(r) * (l.cp || 0))); return col === 'w' ? w : 1 - w; }
function epOfEv(e, col, r) { const l = e.lines && e.lines[0]; if (!l) { const w = (e.wp ?? 50) / 100; return col === 'w' ? w : 1 - w; } return epLine(l, col, r); }
const matNet = (fen, col) => matDiff(fen, col);
function judgeBrilliant(fenB, mv, evB, evA, col, r) {
  try {
    if (!mv || !'nbrq'.includes(mv.piece) || mv.promotion) return false;
    const before = epOfEv(evB, col, r), after = epOfEv(evA, col, r), g = gen(r), uci = mv.from + mv.to + (mv.promotion || '');
    if (before - after > 0.02) return false;                           // best or nearly best
    if (after < 0.40 + 0.10 * g) return false;                         // not in a bad position afterwards
    const win = 0.95 - 0.05 * g, alt = (evB.lines || []).filter(l => l.move !== uci)[0];
    if (before >= win && (!alt || epLine(alt, col, r) >= win)) return false; // already completely winning even without the sacrifice
    if (alt && epLine(alt, col, r) >= win) return false;
    if (!isSacrifice(fenB, mv)) return false;                          // the piece can be taken and the material is not won back
    const line = evA.lines && evA.lines[0], sg = col === 'w' ? 1 : -1;
    if (line && line.mate != null && line.mate * sg > 0) return true;  // the sacrifice leads to a forced mate
    const c = new Chess(fenB), base = matNet(fenB, col); c.move(mv.san);
    for (const u of ((line && line.pv) || []).slice(0, 8)) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } }
    return matNet(c.fen(), col) - base <= -2;                          // and the engine's own line still has the material given up
  } catch { return false; }
}
function classify(fenB, mv, evB, evA, col, r, prevLoss) {
  const before = epOfEv(evB, col, r), after = epOfEv(evA, col, r), loss = Math.max(0, before - after), g = gen(r);
  const uci = mv.from + mv.to + (mv.promotion || ''), best = !!(evB.lines && evB.lines[0] && evB.lines[0].move === uci), mate = /#/.test(mv.san);
  const alt = (evB.lines || []).filter(l => l.move !== uci)[0], gap = best && alt ? before - epLine(alt, col, r) : 0;
  let t = mate || best || loss < 0.005 ? 'best' : loss <= 0.02 ? 'excellent' : loss <= 0.05 ? 'good' : loss <= 0.10 ? 'inaccuracy' : loss <= 0.20 ? 'mistake' : 'blunder';
  if ((t === 'best' || t === 'excellent') && !mate && gap >= 0.12 + 0.08 * g && before >= 0.12 && before < 0.95 && after >= 0.25) t = 'great'; // the only good move
  if ((t === 'best' || t === 'excellent' || t === 'great') && judgeBrilliant(fenB, mv, evB, evA, col, r)) t = 'brilliant';
  if ((t === 'mistake' || t === 'blunder') && prevLoss >= 0.10 && before >= 0.65 && after < 0.70) t = 'miss';
  return { t, loss, before, after, gap };
}
const ratingsFor = (sans) => { // the players' ratings for this game, when we know them (saved game or bot name), else null
  const key = sans.join(' '), g = (ME.hist || []).find(x => x.sans && x.sans.join(' ') === key); if (!g) return { w: null, b: null };
  const num = (nm) => { const m = String(nm || '').match(/(\d{3,4})\)?\s*$/); return m ? +m[1] : null; };
  const mine = mySide(g), my = myRating(), o = { w: num(g.w), b: num(g.b) }; o[mine] = o[mine] || my; return o;
};
const evCache = new Map();
async function evalMulti(fen, ms) { if (evCache.has(fen)) return evCache.get(fen); const r = await evalMulti0(fen, ms); evCache.set(fen, r); if (evCache.size > 600) evCache.delete(evCache.keys().next().value); return r; }
async function evalMulti0(fen, ms) { // -> {lines:[{wp,move,cp,mate}] (white perspective), txt}
  const turn = fen.split(' ')[1], sg = turn === 'w' ? 1 : -1; const ch = new Chess(fen);
  if (ch.isGameOver()) { const wp = ch.isCheckmate() ? (turn === 'w' ? 0 : 100) : 50; return { lines: [], wp, txt: ch.isCheckmate() ? '#' : '0.0', over: true }; }
  let raw;
  try { const r = await (await getSF()).go(fen, { movetime: ms, multipv: 2 }); raw = (r.lines || []).filter(l => l && l.pv).map(l => ({ cp: l.cp, mate: l.mate, move: l.pv[0], pv: l.pv })); }
  catch { const r = await askEngine(fen, ms, 6); const m = Math.abs(r.score) > 90000; raw = [{ cp: m ? null : r.score, mate: m ? (r.score > 0 ? 1 : -1) : null, move: r.from ? r.from + r.to + (r.promotion || '') : null }]; }
  const lines = raw.map(l => { const mate = l.mate != null ? l.mate * sg : null, cp = l.cp != null ? l.cp * sg : null; return { cp, mate, move: l.move, pv: l.pv || [l.move], wp: mate != null ? (mate > 0 ? 100 : 0) : winPct(cp || 0) }; });
  const t = lines[0]; return { lines, wp: t.wp, txt: t.mate != null ? (t.mate > 0 ? 'M' : '-M') + Math.abs(t.mate) : (t.cp >= 0 ? '+' : '') + (t.cp / 100).toFixed(1) };
}

const PNAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
function matDiff(fen, col) { let d = 0; for (const ch of fen.split(' ')[0]) { const l = ch.toLowerCase(); if (l !== 'k' && PV[l] !== undefined && /[a-z]/i.test(ch)) d += (ch === l ? -1 : 1) * PV[l]; } return col === 'w' ? d : -d; }
function explainBrilliant(fenBefore, mvSan, evAfter, col) { // plain-English reason a sacrifice works
  try {
    const ch = new Chess(fenBefore), mv = ch.move(mvSan), base = matDiff(fenBefore, col);
    const taker = ch.moves({ verbose: true }).filter(x => x.to === mv.to && x.captured).sort((a, b) => PV[a.piece] - PV[b.piece])[0];
    const out = [`You put your ${PNAME[mv.piece]} on ${mv.to}${taker ? ` where a ${PNAME[taker.piece]} can capture it` : ''} — a real sacrifice of material.`];
    const line = evAfter.lines && evAfter.lines[0]; const c2 = new Chess(ch.fen()); let n = +ch.fen().split(' ')[5], t = ch.turn(); const seq = [];
    for (const u of ((line && line.pv) || []).slice(0, 6)) { try { const sm = c2.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; seq.push((t === 'w' ? n + '.' : (seq.length ? '' : n + '…')) + sm); if (t === 'b') n++; t = t === 'w' ? 'b' : 'w'; } catch { break; } }
    if (seq.length > 1) out.push(`Best play continues ${seq.join(' ')}.`);
    const net = matDiff(c2.fen(), col) - base;
    const sg = col === 'w' ? 1 : -1;
    if (line && line.mate != null && line.mate * sg > 0) out.push(`It works because it leads to a forced mate in ${Math.abs(line.mate)}.`);
    else if (net >= 0) out.push('It works because you get the material back with a better position.');
    else out.push(`Even about ${-net} point${-net === 1 ? '' : 's'} of material down, the engine still rates the position ${line && line.cp != null ? ((line.cp * sg) >= 0 ? '+' : '') + (line.cp * sg / 100).toFixed(1) : 'in your favour'} for you — the attack or activity is worth more than the piece.`);
    return out.join(' ');
  } catch { return ''; }
}

/* ---- brilliant-move celebration ---- */
let ACTIVE_BOARD = null; const brSeen = new Set();
function celebrateBrilliant(board, sq, san) {
  if (!S.fx || !board || !board.el.isConnected) return;
  const fx = h('div', { class: 'bfx' }); const pt = h('div', { class: 'bfx-pt' }); board.place(pt, sq);
  const cols = ['#1baca6', '#7ff3ea', '#ffffff', '#ffd76a'];
  pt.append(h('div', { class: 'bfx-glow' }), h('div', { class: 'bfx-ring' }), h('div', { class: 'bfx-ring r2' }), h('div', { class: 'bfx-ring r3' }),
    ...Array.from({ length: 18 }, (_, i) => h('i', { class: 'bfx-sp', style: `--a:${Math.round(i * 20 + (i % 2) * 7)}deg;--d:${70 + (i % 3) * 38}px;--c:${cols[i % 4]};--s:${4 + (i % 3) * 2}px;animation-delay:${(i % 4) * 35}ms` })),
    h('div', { class: 'bfx-badge' }, '!!'));
  fx.append(pt, h('div', { class: 'bfx-banner' }, h('b', {}, 'Brilliant move!'), san ? h('span', {}, san) : ''));
  board.el.append(fx); board.el.classList.add('bfx-pulse'); snd.brilliant();
  setTimeout(() => { board.el.classList.remove('bfx-pulse'); }, 1100); setTimeout(() => fx.remove(), 3200);
  setTimeout(() => { document.body.classList.add('bfx-shake'); setTimeout(() => document.body.classList.remove('bfx-shake'), 650); }, 240);
}
function brilliantCheck(board, fenBefore, mv, col, pay) { // evaluates only candidate sacrifices, so it is cheap
  if ((!S.fx && !pay) || !mv) return; try { if (!isSacrifice(fenBefore, mv)) return; } catch { return; } const key = fenBefore + mv.san; if (brSeen.has(key)) return; brSeen.add(key);
  (async () => {
    try {
      const after = new Chess(fenBefore); after.move(mv.san); const me = (w) => col === 'w' ? w : 100 - w;
      const eb = await evalMulti(fenBefore, 260), ea = await evalMulti(after.fen(), 260);
      if (judgeBrilliant(fenBefore, mv, eb, ea, col, myRating())) { if (pay) pay(); celebrateBrilliant(board, mv.to, mv.san); }
    } catch {}
  })();
}
async function reviewGame(sans, onProg, cancelled) {
  await loadBook().catch(() => {}); const bk = bookReady() ? lookupOpening(sans) : { opening: null, bookPlies: 0 };
  const rp = replay(sans), n = sans.length, ev = [];
  for (let i = 0; i <= n; i++) { if (cancelled()) return null; ev[i] = await evalMulti(rp.fens[i], 260); onProg(i, n); }
  const cls = [], RT = ratingsFor(sans), rOf = (c) => RT[c] || RT[c === 'w' ? 'b' : 'w'] || 1200;
  for (let i = 0; i < n; i++) {
    const mv = rp.verbose[i], col = i % 2 === 0 ? 'w' : 'b', r = rOf(col);
    const k = classify(rp.fens[i], mv, ev[i], ev[i + 1], col, r, i > 0 ? cls[i - 1].loss / 100 : 0);
    let t = k.t; const before = k.before * 100, after = k.after * 100, loss = k.loss * 100;
    if (i < bk.bookPlies) t = 'book';
    const second = ev[i].lines[1], me = (w) => col === 'w' ? w : 100 - w;
    cls.push({ why: t === 'brilliant' ? explainBrilliant(rp.fens[i], mv.san, ev[i + 1], col) : t === 'great' && second ? `The only good move here — the next best option (${(() => { const o = (ev[i].lines || []).filter(l => l.move !== mv.from + mv.to + (mv.promotion || ''))[0] || second; try { return new Chess(rp.fens[i]).move({ from: o.move.slice(0, 2), to: o.move.slice(2, 4), promotion: o.move[4] }).san; } catch { return o.move; } })()}) would cost about ${Math.round(k.gap * 100)}% of your winning chances.` : '', t, loss, before, acc: Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669)), bestMove: ev[i].lines[0] && ev[i].lines[0].move, col });
  }
  const acc = {}, counts = { w: {}, b: {} };
  for (const c of ['w', 'b']) { const m = cls.filter(x => x.col === c); acc[c] = m.length ? m.reduce((a, x) => a + x.acc, 0) / m.length : 100; for (const k of CLS) counts[c][k[0]] = m.filter(x => x.t === k[0]).length; }
  // centipawn loss, game phases and an estimated Elo
  const cpOf = (e) => { const l = e.lines && e.lines[0]; if (!l) return e.wp >= 99 ? 1000 : e.wp <= 1 ? -1000 : 0; return l.mate != null ? (l.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, l.cp || 0)); };
  cls.forEach((c, i) => { const sg = c.col === 'w' ? 1 : -1; c.cpl = Math.min(500, Math.max(0, sg * (cpOf(ev[i]) - cpOf(ev[i + 1])))); });
  // Average accuracy -> rating. Anchors are chess.com's own published relationship between average accuracy and player rating
  // (a Chess.com blog study of tens of thousands of games: ~69 at 400, ~76 at 1000, ~80 at 1600, ~84 at 2000, ~88 at 2400, ~92.6 for 2880). Roughly 100 rating points per accuracy point.
  const ACC_ELO = [[50, 100], [62, 250], [69, 400], [73, 800], [76, 1000], [80, 1600], [84, 2000], [88, 2400], [92.6, 2880], [97, 3200], [100, 3300]];
  const lerp = (tb, x) => { if (x <= tb[0][0]) return tb[0][1]; for (let k = 1; k < tb.length; k++) if (x <= tb[k][0]) { const [x0, y0] = tb[k - 1], [x1, y1] = tb[k]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return tb[tb.length - 1][1]; };
  const npm = (fen) => { let t = 0; for (const ch of fen.split(' ')[0]) { const v = { n: 3, b: 3, r: 5, q: 9 }[ch.toLowerCase()]; if (v) t += v; } return t; };
  let endAt = n; for (let i = 20; i < n; i++) if (npm(rp.fens[i]) <= 26) { endAt = i; break; }
  const phase = (i) => i < Math.min(20, endAt) ? 0 : i < endAt ? 1 : 2;
  const ph = { w: [null, null, null], b: [null, null, null] }, elo = { w: null, b: null };
  for (const c of ['w', 'b']) {
    for (let k = 0; k < 3; k++) { const m = cls.filter((x, i) => x.col === c && phase(i) === k); if (m.length) ph[c][k] = +(m.reduce((a, x) => a + x.acc, 0) / m.length).toFixed(1); }
    const all = cls.filter(x => x.col === c), nb = all.filter(x => x.t !== 'book'), use = nb.length >= 4 ? nb : all;
    if (all.length >= 4) { // plain average of every move's accuracy, like chess.com's accuracy; short games lean on the player's known rating
      const a0 = all.reduce((t, x) => t + x.acc, 0) / all.length, wt = Math.min(1, all.length / 30), prior = RT[c] || 1000;
      const a = a0 - 0.22 * Math.max(0, a0 - 70); // a quick 0.26 s look misses errors a deeper engine sees, so high accuracies read about 4–6 points above chess.com's
      const raw = lerp(ACC_ELO, a); let est = wt * raw + (1 - wt) * prior;
      if (RT[c]) est = 0.8 * est + 0.2 * RT[c]; // chess.com's Game Rating also leans on the player's rating
      elo[c] = Math.max(100, Math.min(3000, Math.round(est / 10) * 10)); }
  }
  return { ev, cls, acc, counts, ph, elo, opening: bk.opening, bookPlies: bk.bookPlies };
}
/* ---- saving a review summary on the matching game in history ---- */
const nameOf = (x) => String(x || '').replace(/ \(.*$/, '');
const mySide = (g) => g.me || (nameOf(g.b) === ME.name && nameOf(g.w) !== ME.name ? 'b' : 'w');
function saveReviewSummary(sans, res) {
  const key = sans.join(' '); const g = ME.hist.find(x => x.sans && x.sans.join(' ') === key); if (!g) return;
  const r1 = (v) => +v.toFixed(1);
  g.rv = { aw: r1(res.acc.w), ab: r1(res.acc.b), ew: res.elo.w, eb: res.elo.b, bw: res.counts.w.brilliant || 0, bb: res.counts.b.brilliant || 0, pw: res.ph.w, pb: res.ph.b, at: res.cls.flatMap((c, i) => c.t === 'brilliant' ? [i] : []) };
  if (isCloud) BE.addGame(g); saveMe();
}
function evalBarEl() { return h('div', { class: 'evalbar' }, h('div', { style: 'height:50%' }), h('span', {}, '0.0')); }
function setEvalBar(bar, wp, txt) {
  const flip = bar.classList.contains('flip'); bar.firstChild.style.height = wp + '%'; const sp = bar.lastChild; sp.textContent = txt;
  const whiteSide = flip ? 'top' : 'bottom', blackSide = flip ? 'bottom' : 'top'; const w = wp >= 50;
  sp.style[whiteSide] = w ? '3px' : 'auto'; sp.style[blackSide] = w ? 'auto' : '3px';
}
let wantReview = false, wantPly = null;
function opLine(ui) { const el = h('div', { class: 'oline' }); ui.extra.append(el); return (sans) => loadBook().then(() => { if (!el.isConnected) return; const r = lookupOpening(sans); el.replaceChildren(r.opening ? h('span', {}, h('b', {}, r.opening.eco), ' ' + r.opening.name) : h('span', { class: 'dim' }, sans.length ? '' : 'Opening: starting position'), sans.length ? h('span', { class: 'dim' }, r.bookPlies === sans.length ? ' · in book' : ` · left book at move ${Math.floor(r.bookPlies / 2) + 1}`) : ''); el.hidden = !r.opening && !sans.length; }).catch(() => {}); }

/* ============ ANALYSIS ============ */
function vAnalysis(pgn) {
  const ui = gameUI({ clocks: false });
  let sans = [], ply = 0, rp = replay([]), arrows = true, token = 0, review = null, rvTok = 0, busy = false, prog = 0;
  const evalBar = evalBarEl();
  const info = h('div', { class: 'status' }, 'Engine ready'); const setOp = opLine(ui);
  const rvBox = h('div', { class: 'card', style: 'margin-top:12px' });
  ui.extra.append(info, rvBox);
  const invalidate = () => { review = null; rvTok++; busy = false; };
  ui.board.o.legal = (sq) => legalFrom(rp.fens[ply])(sq);
  ui.board.o.canMove = (sq) => { const p = ui.board.pieces.get(sq); return p && p.key[0] === rp.fens[ply].split(' ')[1]; };
  ui.board.o.onMove = (from, to, promo) => {
    const c = new Chess(rp.fens[ply]); let mv; try { mv = c.move({ from, to, promotion: promo || 'q' }); } catch { return; }
    moveSound(mv.san); if (sans.slice(0, ply).concat(mv.san).join() !== sans.join()) invalidate(); sans = [...sans.slice(0, ply), mv.san]; ply++; rp = replay(sans); render();
  };
  const set = (p) => { ply = Math.max(0, Math.min(sans.length, p)); render(); if (ply > 0) { moveSound(rp.verbose[ply - 1].san); if (review && review.cls[ply - 1] && review.cls[ply - 1].t === 'brilliant') celebrateBrilliant(ui.board, rp.verbose[ply - 1].to, rp.verbose[ply - 1].san); } };
  navButtons(ui, () => ({ ply, len: sans.length }), set);
  function load(text) {
    text = text.trim(); const c = new Chess();
    try { if (/^[rnbqkpRNBQKP1-8]+\//.test(text)) throw 'fen'; c.loadPgn(text); invalidate(); sans = c.history(); ply = sans.length; rp = replay(sans); render(); }
    catch (e) { if (e === 'fen') toast('FEN setup positions are not supported here — paste a PGN or move list.'); else toast('Could not read that PGN'); }
  }
  async function runReview() {
    if (sans.length < 2) return toast('Play or load a few moves first');
    const my = ++rvTok, snap = sans.slice(); busy = true; prog = 0; review = null; drawPanel();
    const res = await reviewGame(snap, (i, n) => { if (my === rvTok) { prog = i / n; drawPanel(); } }, () => my !== rvTok);
    if (my !== rvTok || !res) return; busy = false; review = res; saveReviewSummary(snap, res); ply = Math.min(ply, sans.length); render();
  }
  const marks = () => review ? review.cls.map(c => CLSM[c.t]) : null;
  function graph() {
    const n = review.ev.length - 1, W = 300, Hh = 84, pts = review.ev.map((e, i) => [n ? i / n * W : 0, Hh - e.wp / 100 * Hh]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const d = h('div', {}); d.innerHTML = `<svg class="graph" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none"><rect width="${W}" height="${Hh}" fill="var(--surface3)"/><path d="${line} L${W} ${Hh} L0 ${Hh} Z" fill="var(--txt)" opacity=".85"/><line x1="0" x2="${W}" y1="${Hh / 2}" y2="${Hh / 2}" stroke="var(--dim2)" stroke-width=".5"/><line x1="${pts[ply][0]}" x2="${pts[ply][0]}" y1="0" y2="${Hh}" stroke="var(--accent)" stroke-width="2"/></svg>`;
    const sv = d.firstChild; sv.onclick = (e) => { const r = sv.getBoundingClientRect(); set(Math.round((e.clientX - r.left) / r.width * n)); }; return sv;
  }
  function drawPanel() {
    if (busy) { rvBox.replaceChildren(h('h2', {}, 'Game review'), h('div', { class: 'small dim', style: 'margin:6px 0' }, `Stockfish is checking every move… ${Math.round(prog * 100)}%`), h('div', { class: 'bar' }, h('div', { style: `width:${prog * 100}%` })), h('div', { class: 'row' }, h('button', { onclick: () => { invalidate(); drawPanel(); } }, 'Cancel'))); return; }
    if (!review) { rvBox.replaceChildren(h('h2', {}, 'Game review'), h('p', { class: 'dim small', style: 'margin:6px 0 10px' }, 'Grades every move like Chess.com — Book (from a real opening database), Brilliant, Great, Best, Mistake, Blunder and more — with accuracy for both sides and an evaluation graph.'), h('button', { class: 'primary', style: 'width:100%;padding:11px', disabled: sans.length < 2, onclick: runReview }, sans.length < 2 ? 'Load or play a game first' : 'Start review')); return; }
    const row = (k) => { const m = CLSM[k], a = review.counts.w[k], b = review.counts.b[k]; return [h('div', { style: 'display:flex;align-items:center;gap:8px' }, h('b', { class: 'rv-badge', style: 'background:' + m.color + ';margin:0' }, m.sym), m.label), h('div', { class: 'n' + (a ? '' : ' z') }, a), h('div', { class: 'n' + (b ? '' : ' z') }, b)]; };
    rvBox.replaceChildren(h('h2', {}, 'Game review'), h('div', { class: 'acc', style: 'margin-top:8px' }, h('div', {}, h('b', {}, review.acc.w.toFixed(1)), h('span', {}, 'White accuracy')), h('div', {}, h('b', {}, review.acc.b.toFixed(1)), h('span', {}, 'Black accuracy'))),
      h('div', { class: 'acc', style: 'margin:-2px 0 12px' }, h('div', {}, h('b', {}, review.elo.w ? '~' + review.elo.w : '—'), h('span', {}, 'White est. Elo')), h('div', {}, h('b', {}, review.elo.b ? '~' + review.elo.b : '—'), h('span', {}, 'Black est. Elo'))),
      h('div', { class: 'cls', style: 'margin-bottom:12px' }, h('span', { class: 'h', style: 'text-align:left' }, 'Accuracy by phase'), h('span', { class: 'h' }, 'W'), h('span', { class: 'h' }, 'B'), ...['Opening', 'Middlegame', 'Endgame'].flatMap((nm, k) => [h('div', {}, nm), h('div', { class: 'n' + (review.ph.w[k] == null ? ' z' : '') }, review.ph.w[k] == null ? '—' : review.ph.w[k].toFixed(0)), h('div', { class: 'n' + (review.ph.b[k] == null ? ' z' : '') }, review.ph.b[k] == null ? '—' : review.ph.b[k].toFixed(0))])),
      graph(), h('div', { class: 'cls', style: 'margin-top:12px' }, h('span'), h('span', { class: 'h' }, 'W'), h('span', { class: 'h' }, 'B'), ...CLS.flatMap(c => row(c[0]))),
      review.opening ? h('div', { class: 'small', style: 'margin-top:10px' }, h('b', {}, review.opening.eco), ' ' + review.opening.name, h('span', { class: 'dim' }, ` · book through move ${Math.ceil(review.bookPlies / 2)}`)) : '',
      h('div', { class: 'small dim', style: 'margin-top:6px' }, 'Graded like Chess.com’s Game Review: each move is compared with Stockfish 19’s best by the expected points it loses (Excellent ≤ 0.02, Good ≤ 0.05, Inaccuracy ≤ 0.10, Mistake ≤ 0.20, Blunder above that). Brilliant needs a real piece sacrifice that is best or nearly best, leaves you no worse, and was not needed to be winning. Book moves come from the lichess ECO database. Estimated Elo maps your average accuracy to the rating that typically plays at that accuracy on Chess.com, and leans on your known rating. Chess.com’s own formula is not published, so treat it as a guide: it needs 4+ moves and short games count for less. Opening = first 10 moves; the endgame starts once most pieces are traded.'),
      h('div', { class: 'row' }, h('button', { onclick: runReview }, 'Re-run')));
  }
  function showReview() {
    const e = review.ev[ply]; ui.board.el.parentElement.parentElement.querySelector('.evalbar').classList.toggle('flip', ui.board.o.orientation === 'b'); setEvalBar(evalBar, e.wp, e.txt);
    if (ply === 0) { info.replaceChildren('Starting position'); return; }
    const c = review.cls[ply - 1], m = CLSM[c.t], mv = rp.verbose[ply - 1];
    ui.board.setBadge({ sq: mv.to, txt: m.sym, color: m.color });
    let bestSan = null; if (c.bestMove && !['best', 'great', 'brilliant'].includes(c.t)) { try { const ch = new Chess(rp.fens[ply - 1]); bestSan = ch.move({ from: c.bestMove.slice(0, 2), to: c.bestMove.slice(2, 4), promotion: c.bestMove[4] }).san; } catch {} }
    info.replaceChildren(h('b', { class: 'rv-badge', style: 'background:' + m.color + ';margin:0 8px 0 0' }, m.sym), `${mv.san} is ${/^[aeiou]/i.test(m.label) ? 'an' : 'a'} ${m.label.toLowerCase().replace(' move', '')} move`, bestSan ? ` · best was ${bestSan}` : '');
    if (c.why) info.append(h('div', { class: 'small', style: 'margin-top:8px;font-weight:400;line-height:1.45' }, c.why));
    if (arrows && bestSan && c.bestMove) ui.board.setArrows([[c.bestMove.slice(0, 2), c.bestMove.slice(2, 4)]]);
  }
  async function analyse() {
    const my = ++token; const fen = rp.fens[ply];
    info.textContent = 'Thinking…';
    const r = await evalPos(fen, 1200);
    if (my !== token) return;
    const mate = r.mate != null; const cp = r.cp || 0;
    const txt = mate ? 'Mate in ' + Math.abs(r.mate) + (r.mate > 0 ? ' for White' : ' for Black') : (cp >= 0 ? '+' : '') + (cp / 100).toFixed(2);
    const pct = mate ? (r.mate > 0 ? 100 : 0) : winPct(cp);
    evalBar.classList.toggle('flip', ui.board.o.orientation === 'b'); setEvalBar(evalBar, pct, mate ? 'M' + Math.abs(r.mate) : (cp >= 0 ? '+' : '') + (cp / 100).toFixed(1));
    info.textContent = r.move ? `Eval ${txt} · best ${r.move.from}${r.move.to} · depth ${r.depth || '?'} · ${sfState === 'ready' ? 'Stockfish 19' : 'fallback engine'}` : (new Chess(fen).isCheckmate() ? 'Checkmate' : 'Game over');
    ui.board.setArrows(arrows && r.move ? [[r.move.from, r.move.to]] : []);
  }
  let timer;
  function render() {
    ui.bars.w.nm.textContent = 'White'; ui.bars.b.nm.textContent = 'Black';
    ui.board.setFen(rp.fens[ply]); ui.board.setLast(ply > 0 ? rp.verbose[ply - 1] : null); ui.board.setArrows([]); ui.board.setBadge(null);
    const t = rp.fens[ply].split(' ')[1]; ui.board.setCheck(new Chess(rp.fens[ply]).inCheck() ? kingSq(rp.fens[ply], t) : null);
    setCaps(ui, rp.fens[ply]); drawMoves(ui, sans, ply, set, marks());
    ui.ctrl.replaceChildren(
      h('button', { onclick: () => { ui.setOrientation(ui.board.o.orientation === 'w' ? 'b' : 'w'); render(); } }, '⇅ Flip'),
      h('button', { onclick: () => { arrows = !arrows; render(); } }, arrows ? 'Arrow: on' : 'Arrow: off'),
      h('button', { onclick: () => { const ta = h('textarea', { placeholder: 'Paste PGN here…' }); modal(h('div', {}, h('h2', {}, 'Import PGN'), ta, h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { load(ta.value); $('#modal').hidden = true; } }, 'Load')))); } }, 'Import PGN'),
      h('button', { onclick: () => { showText('PGN', pgnOf(sans)); } }, 'Export PGN'),
      h('button', { onclick: () => { navigator.clipboard && navigator.clipboard.writeText(rp.fens[ply]); toast('FEN copied'); } }, 'Copy FEN'),
      h('button', { onclick: () => { invalidate(); sans = []; ply = 0; rp = replay([]); render(); } }, 'Reset'),
      h('button', { onclick: () => modal(h('div', {}, h('h2', {}, 'Board & pieces'), themePanel())) }, '🎨'));
    ui.status.className = 'status'; ui.status.textContent = review ? 'Game review — click moves or the graph to step through' : 'Analysis board — move pieces for both sides';
    clearTimeout(timer); token++; setOp(sans.slice(0, ply));
    drawPanel();
    if (review) showReview(); else if (!busy) timer = setTimeout(analyse, 350);
  }
  cleanups.push(() => { clearTimeout(timer); token++; rvTok++; });
  const wrap = ui.board.el.parentElement; // .bwrap
  const ev = wrap.parentElement; ev.style.gridTemplateColumns = 'auto auto minmax(280px,360px)';
  ev.insertBefore(h('div', { class: 'evalcol' }, evalBar), wrap);
  render();
  if (pgn) load(pgn);
  if (wantPly != null) { const p = wantPly; wantPly = null; set(p); }
  if (wantReview) { wantReview = false; if (sans.length >= 2) runReview(); }
}



/* ============ PUZZLES ============ */
const PZN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const PZT = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'fork', 'pin', 'skewer', 'discoveredAttack', 'discoveredCheck', 'doubleCheck', 'sacrifice', 'deflection', 'attraction', 'clearance', 'interference', 'intermezzo', 'quietMove', 'defensiveMove', 'trappedPiece', 'hangingPiece', 'backRankMate', 'smotheredMate', 'kingsideAttack', 'queensideAttack', 'exposedKing', 'advancedPawn', 'promotion', 'zugzwang', 'attackingF2F7', 'pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame'];
const pzLabel = (t) => t.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()).replace('F2 F7', 'f2/f7').replace('Mate In', 'Mate in ');
let PZP = null; const loadPuzzles = () => PZP || (PZP = fetch('puzzles.json').then(r => r.json()));
const PZS = { mode: 'rated', theme: 'all' };
const pzStat = () => Object.assign({ r: 1200, solved: 0, failed: 0, streak: 0, best: 0, rush: 0 }, (() => { try { return JSON.parse(ls('pzStat') || '{}'); } catch { return {}; } })());
function vPuzzles() {
  const ui = gameUI({ clocks: false }); ui.navEl.hidden = true; ui.movesEl.style.display = 'none';
  let all = null, alive = true, T = []; const st = pzStat(); const save = () => lsSet('pzStat', JSON.stringify(st));
  cleanups.push(() => { alive = false; T.forEach(clearTimeout); clearInterval(rushTimer); });
  const panel = h('div', { class: 'card', style: 'margin-top:12px' }); ui.extra.append(panel);
  let cur = null, chess = null, col = 'w', idx = 1, failed = false, hinted = false, solved = false, locked = true, delta = null, seen = JSON.parse(ls('pzSeen') || '[]');
  let rush = null, rushTimer = null; // {left, strikes, score}
  ui.bars.w.nm.textContent = 'You'; ui.bars.b.nm.textContent = 'Puzzle';
  const uci = (m) => m.from + m.to + (m.promotion || '');
  function pick() {
    let pool = all; if (PZS.mode === 'theme' && PZS.theme !== 'all') pool = all.filter(p => p[4].split(' ').includes(PZS.theme));
    const target = PZS.mode === 'rush' ? 500 + (rush ? rush.score : 0) * 90 : st.r;
    let p = null;
    for (let w = 100; w <= 3200 && !p; w *= 2) { const c = pool.filter(x => Math.abs(x[3] - target) <= w && !seen.includes(x[0])); if (c.length >= 3 || (w > 1500 && c.length)) p = c[Math.floor(Math.random() * c.length)]; }
    return p || pool[Math.floor(Math.random() * pool.length)];
  }
  function load(p) {
    cur = p; chess = new Chess(p[1]); failed = false; hinted = false; solved = false; locked = true; delta = null; idx = 1;
    seen.push(p[0]); if (seen.length > 400) seen.shift(); lsSet('pzSeen', JSON.stringify(seen));
    const mv = p[2].split(' '); col = chess.turn() === 'w' ? 'b' : 'w'; // user plays opposite of the side that moves first
    ui.setOrientation(col); ui.board.setFen(p[1], false); ui.board.setLast(null); ui.board.setArrows([]); ui.board.setPremove([]); ui.board.setBadge(null); setCaps(ui, p[1]);
    ui.bars[col].nm.textContent = ME.name; ui.bars[col === 'w' ? 'b' : 'w'].nm.textContent = 'Puzzle';
    draw();
    T.push(setTimeout(() => { if (!alive || cur !== p) return; const m = chess.move({ from: mv[0].slice(0, 2), to: mv[0].slice(2, 4), promotion: mv[0][4] }); ui.board.setFen(chess.fen()); ui.board.setLast(m); moveSound(m.san); locked = false; draw(); }, 650));
  }
  const rate = (score) => { const E = 1 / (1 + Math.pow(10, (cur[3] - st.r) / 400)); delta = Math.round(32 * (score - E)); st.r = Math.max(100, st.r + delta); };
  ui.board.o.legal = (sq) => locked || solved ? [] : legalFrom(chess.fen())(sq);
  ui.board.o.canMove = (sq) => { if (locked || solved || chess.turn() !== col) return false; const p = ui.board.pieces.get(sq); return p && p.key[0] === col; };
  ui.board.o.onMove = (from, to, promo) => {
    const sol = cur[2].split(' '); const c = new Chess(chess.fen()); let m; try { m = c.move({ from, to, promotion: promo || 'q' }); } catch { return; }
    const ok = uci(m) === sol[idx] || c.isCheckmate();
    if (!ok) { moveSound(m.san); wrongMove(m); return; }
    chess.move(m.san); ui.board.setFen(chess.fen()); ui.board.setLast(m); ui.board.setArrows([]); ui.board.setPremove([]); moveSound(m.san); idx++;
    if (idx >= sol.length || chess.isCheckmate()) return win();
    locked = true; T.push(setTimeout(() => { if (!alive) return; const o = sol[idx]; const mm = chess.move({ from: o.slice(0, 2), to: o.slice(2, 4), promotion: o[4] }); ui.board.setFen(chess.fen()); ui.board.setLast(mm); moveSound(mm.san); idx++; locked = false; draw(); }, 450));
    draw();
  };
  function wrongMove(m) {
    ui.board.setFen(chess.fen(), false); ui.board.setBadge({ sq: m.to, txt: '?', color: '#ca3431' }); T.push(setTimeout(() => ui.board.setBadge(null), 900));
    if (PZS.mode === 'rush') { rush.strikes++; draw(); if (rush.strikes >= 3) return endRush(); locked = true; T.push(setTimeout(next, 500)); return; }
    if (!failed) { failed = true; st.failed++; st.streak = 0; if (PZS.mode === 'rated') rate(0); save(); } wrongMsg = m.san; draw();
  }
  let wrongMsg = '';
  function win() {
    solved = true; locked = true; st.solved++; if (!failed) { st.streak++; st.best = Math.max(st.best, st.streak); if (PZS.mode === 'rated' && !hinted) rate(1); } save(); snd.end && 0;
    if (PZS.mode === 'rush') { rush.score++; if (rush.score > st.rush) { st.rush = rush.score; save(); } T.push(setTimeout(next, 350)); }
    draw();
  }
  function showSolution() {
    if (!failed) { failed = true; st.failed++; st.streak = 0; if (PZS.mode === 'rated') rate(0); save(); }
    const sol = cur[2].split(' '); const o = sol[idx]; ui.board.setArrows([[o.slice(0, 2), o.slice(2, 4)]]); draw();
  }
  function next() { if (!alive) return; if (rush && rush.over) return; load(pick()); }
  function startRush() { rush = { left: 180, strikes: 0, score: 0, over: false }; clearInterval(rushTimer); rushTimer = setInterval(() => { if (!rush || rush.over) return; rush.left--; if (rush.left <= 0) endRush(); else draw(true); }, 1000); next(); }
  function endRush() { rush.over = true; locked = true; clearInterval(rushTimer); if (rush.score > st.rush) st.rush = rush.score; save(); draw(); }
  function setMode(m) { PZS.mode = m; rush = null; clearInterval(rushTimer); T.forEach(clearTimeout); if (m === 'rush') draw(); else next(); }
  const seg = (v, l) => h('button', { class: PZS.mode === v ? 'on' : '', onclick: () => setMode(v) }, l);
  function draw() {
    if (!all) return;
    const modeBar = h('div', { class: 'seg' }, seg('rated', 'Rated'), seg('theme', 'Themes'), seg('rush', 'Rush'));
    const kids = [h('div', { class: 'acc', style: 'margin-bottom:10px' }, h('div', {}, h('b', {}, st.r), h('span', {}, delta ? `Puzzle rating (${delta > 0 ? '+' : ''}${delta})` : 'Puzzle rating')), h('div', {}, h('b', {}, st.streak), h('span', {}, `Streak · best ${st.best}`))), modeBar];
    if (PZS.mode === 'theme') kids.push(h('select', { style: 'margin-top:10px;width:100%;padding:8px', onchange: (e) => { PZS.theme = e.target.value; next(); } }, h('option', { value: 'all' }, 'All themes'), ...PZT.map(t => h('option', { value: t, ...(PZS.theme === t ? { selected: true } : {}) }, pzLabel(t)))));
    if (PZS.mode === 'rush' && !rush) { kids.push(h('p', { class: 'dim small', style: 'margin:12px 0' }, 'Solve as many puzzles as you can in 3 minutes. Three wrong moves and it’s over. Puzzles get harder as you go.'), h('div', { class: 'small dim' }, `Best score: ${st.rush}`), h('button', { class: 'primary', style: 'width:100%;padding:12px;margin-top:10px', onclick: startRush }, 'Start Rush')); }
    else if (PZS.mode === 'rush' && rush) {
      const mm = Math.floor(rush.left / 60), ss = String(rush.left % 60).padStart(2, '0');
      kids.push(h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin:14px 0 6px' }, h('b', { style: 'font:700 34px var(--font-display);font-variant-numeric:tabular-nums' }, `${mm}:${ss}`), h('span', { style: 'font-size:20px;letter-spacing:3px;color:var(--red)' }, '✕'.repeat(rush.strikes) + h('i').outerHTML.slice(0, 0) + '·'.repeat(3 - rush.strikes))), h('div', { class: 'status' + (rush.over ? ' over' : '') }, rush.over ? `Rush over — you solved ${rush.score}${rush.score >= st.rush && rush.score ? ' (new best!)' : ''}` : `Solved: ${rush.score}`), rush.over ? h('button', { class: 'primary', style: 'width:100%;padding:12px', onclick: startRush }, 'Play again') : '');
    } else {
      const who = col === 'w' ? 'White' : 'Black';
      const msg = solved ? 'Puzzle solved!' : failed ? (wrongMsg ? `${wrongMsg} is not the move. ` : '') + 'You can keep trying or view the solution.' : locked ? 'Get ready…' : `Your move — find the best move for ${who}`;
      kids.push(h('div', { class: 'status' + (solved ? ' over' : '') }, msg));
      if (solved || failed) kids.push(h('div', { class: 'small dim', style: 'margin:8px 0' }, `Puzzle ${cur[0]} · rated ${cur[3]}`), cur[4] ? h('div', { class: 'chips' }, ...cur[4].split(' ').map(t => h('span', { class: 'chip', style: 'cursor:default' }, pzLabel(t)))) : '');
      kids.push(h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { disabled: solved || locked, onclick: () => { hinted = true; const o = cur[2].split(' ')[idx]; ui.board.setPremove([o.slice(0, 2)]); const pc = chess.get(o.slice(0, 2)); wrongMsg = ''; panelHint = pc ? `Hint: move the ${PZN[pc.type]}` : ''; draw(); } }, 'Hint'),
        h('button', { disabled: solved || locked, onclick: showSolution }, 'Solution'), h('button', { class: solved || failed ? 'primary' : '', onclick: next }, 'Next puzzle')));
      if (panelHint && !solved) kids.push(h('div', { class: 'small', style: 'margin-top:8px' }, panelHint));
      panelHint = '';
    }
    ui.status.className = 'status'; ui.status.textContent = PZS.mode === 'rated' ? 'Rated puzzles — matched to your rating' : PZS.mode === 'theme' ? 'Theme practice' : 'Puzzle Rush';
    panel.replaceChildren(...kids);
  }
  let panelHint = '';
  ui.ctrl.replaceChildren(h('button', { onclick: () => { ui.setOrientation(ui.board.o.orientation === 'w' ? 'b' : 'w'); } }, '⇅ Flip'));
  panel.append(h('div', { class: 'spin' }), ' Loading puzzles…');
  loadPuzzles().then((a) => { all = a; if (!alive) return; if (PZS.mode === 'rush') draw(); else next(); }).catch(() => panel.replaceChildren('Could not load the puzzle database.'));
  ui.root.append(h('div', { class: 'dim small', style: 'grid-column:1/-1;margin-top:6px' }, `${'3,593'} puzzles from the lichess puzzle database (CC0), rated 400–3050.`));
}

/* ============ COACHES ============ */
/* ---- coach faces (CC0 illustrations, see THIRD_PARTY.md) + spoken voice (browser speech synthesis) ---- */
const faceAv = (c, size) => h('div', { class: 'avatar face', ...(size ? { style: `width:${size}px;height:${size}px` } : {}) }, h('img', { src: c.face, alt: c.name, draggable: 'false' }));
const TTS = 'speechSynthesis' in window;
const SPOKEN_SQ = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' };
const chk = (c) => c === '#' ? ', checkmate' : c === '+' ? ', check' : '';
function speakable(t) {
  return t.replace(/O-O-O[+#]?/g, 'queen-side castles').replace(/O-O[+#]?/g, 'castles')
    .replace(/\b([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])([+#]?)/g, (_, p, f, x, sq, c) => `${SPOKEN_SQ[p]} ${x ? 'takes' : 'to'} ${sq.toUpperCase()}${chk(c)}`)
    .replace(/\b([a-h])x([a-h][1-8])([+#]?)/g, (_, f, sq, c) => `${f.toUpperCase()} pawn takes ${sq.toUpperCase()}${chk(c)}`)
    .replace(/\b([a-h][1-8])([+#]?)(?![\w])/g, (_, sq, c) => sq.toUpperCase() + chk(c))
    .replace(/\b[A-E]\d\d\b/g, '').replace(/!!/g, '').replace(/[♔♕♖♗♘♙♚♛♜♝♞♟]/g, '').replace(/[—–]/g, ', ').replace(/\b([A-H])([1-8])\b/g, '$1 $2').replace(/\s+([,.;:!?])/g, '$1').replace(/\s+/g, ' ');
}
let voiceList = [];
if (TTS) { const load = () => { voiceList = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); }; load(); speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', load); }
// Joke voices and the flat, robotic system ones: never use these for a coach
const BAD_VOICE = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|good news|jester|organ|superstar|trinoids|whisper|zarvox|fred|junior|kathy|ralph|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley|hysterical|deranged|pipe organ|espeak)\b/i;
const FEMALE = /\b(ava|samantha|allison|susan|serena|karen|moira|tessa|fiona|kate|zira|aria|jenny|michelle|libby|sonia|natasha|clara|female)\b/i;
const MALE = /\b(daniel|alex|tom|evan|nathan|aaron|arthur|oliver|rishi|aman|guy|ryan|davis|christopher|eric|thomas|william|david|george|mark|male)\b/i;
function pickVoice(c) { // most natural voice available in the coach's gender; vc.like is that coach's order of preference
  const quality = (v) => /natural|neural|online/i.test(v.name) ? 400 : /premium/i.test(v.name) ? 300 : /enhanced|siri/i.test(v.name) ? 200 : /^google/i.test(v.name) ? 100 : 0;
  const liked = (v) => { const i = c.vc.like.findIndex(n => new RegExp('\\b' + n + '\\b', 'i').test(v.name)); return i < 0 ? 0 : 90 - i * 5; };
  const clean = voiceList.filter(v => !BAD_VOICE.test(v.name));
  let pool = clean.filter(v => (c.vc.g === 'f' ? FEMALE : MALE).test(v.name)); if (!pool.length) pool = clean.length ? clean : voiceList;
  return pool.slice().sort((a, b) => quality(b) + liked(b) - quality(a) - liked(a))[0] || null;
}
const voiceOn = () => TTS && ls('coachVoice') !== '0';
function speak(c, text) {
  if (!voiceOn() || !text) return; try {
    const v = pickVoice(c);
    // one utterance per sentence: natural pauses, and Chrome cuts long utterances off
    for (const part of speakable(text).match(/[^.!?]+[.!?]*/g) || []) {
      if (!/\w/.test(part)) continue;
      const u = new SpeechSynthesisUtterance(part.trim()); if (v) { u.voice = v; u.lang = v.lang; }
      u.pitch = c.vc.pitch; u.rate = c.vc.rate; speechSynthesis.speak(u);
    }
  } catch {}
}
const stopSpeaking = () => { try { speechSynthesis.cancel(); } catch {} };

const COACHES = [
  { id: 'mira', face: 'coaches/mira.svg', vc: { g: 'f', pitch: 1.04, rate: 1, like: ['ava', 'jenny', 'samantha', 'aria', 'google us english', 'zira'] }, name: 'Mira', title: 'Gentle guide', band: 'Beginner', elo: 800, key: 'wN', hints: 99, bot: { name: 'Mira', skill: 0, depth: 3, rand: .12, ms: 300, elo: 800 }, blurb: 'Patient and encouraging. Spots hanging pieces, explains why, and lets you take moves back as often as you like.',
    v: { intro: 'Hi! I’m Mira. Take your time — I’ll tell you how each move looks, and you can always take one back.', brilliant: ['Wow — {m}! A genuinely brilliant idea. Well done!', '{m}! I didn’t expect that sacrifice. Beautiful.'], great: ['{m} — a great find, the only good move here!', 'Nicely spotted: {m} was the key move.'], best: ['{m} is the best move. Lovely!', 'Exactly right — {m}.'], excellent: ['{m} is excellent.', 'Very good move.'], good: ['{m} is fine. Keep it up!', 'Good, solid move.'], book: ['{m} — that’s the opening theory. {o}'], inaccuracy: ['{m} is okay, but {b} was a bit stronger.', 'Not bad, though {b} would be more accurate.'], mistake: ['Hmm, {m} is a mistake. {why}{b} was better. Want to take it back?', 'Careful! {why}{b} was the move. Shall we try again?'], miss: ['You missed a chance there — {b} was strong. Want to try again?'], blunder: ['Oh no, {m} is a blunder. {why}{b} was best. Let’s take it back!', 'Whoops — {why}Try {b} instead?'], hang: 'your {p} on {sq} can be captured. ', mate: 'That allows mate in {n}. ', win: 'You did it! Great game — want to review it together?', lose: 'Good fight! Let’s look at the game and learn from it.', draw: 'A draw — well played!' } },
  { id: 'viktor', face: 'coaches/viktor.svg', vc: { g: 'm', pitch: .97, rate: 1.04, like: ['daniel', 'ryan', 'guy', 'google uk english male', 'david'] }, name: 'Viktor', title: 'Tactics drillmaster', band: 'Intermediate', elo: 1600, key: 'wR', hints: 3, bot: { name: 'Viktor', elo: 1600, elo2: 1600 }, blurb: 'Blunt and tactical. Punishes loose pieces, calls out every missed shot, and rations his hints.',
    v: { intro: 'Viktor. I play sharp, I speak plainly. Hang a piece and I will say so.', brilliant: ['{m}. Brilliant. I’ll allow it.', 'A real sacrifice, {m}. Impressive.'], great: ['{m}. The only move — good.', 'You found {m}. Most don’t.'], best: ['{m}. Correct.', 'Best move. Continue.'], excellent: ['{m}. Acceptable — close to best.'], good: ['{m}. Playable.', 'Fine. Nothing more.'], book: ['{m}. Theory. {o}'], inaccuracy: ['{m} is loose. {b} was sharper.', 'Sloppy. {b} was better.'], mistake: ['{m} is a mistake. {why}{b} was needed. Take it back?'], miss: ['You missed a win. {b}. Look harder.'], blunder: ['{m}?? {why}{b} was the move. Take it back — you know it’s wrong.', 'Blunder. {why}Do not repeat it.'], hang: 'your {p} on {sq} falls. ', mate: 'It allows mate in {n}. ', win: 'You won. Now study how.', lose: 'You lost. Look at the review — see where it went wrong.', draw: 'A draw. You can do better.' } },
  { id: 'elena', face: 'coaches/elena.svg', vc: { g: 'f', pitch: 1, rate: .96, like: ['serena', 'sonia', 'libby', 'google uk english female', 'moira', 'karen', 'tessa'] }, name: 'Elena', title: 'Opening specialist', band: 'Advanced', elo: 1900, key: 'wB', hints: 4, bot: { name: 'Elena', elo: 1900, elo2: 1900 }, blurb: 'Loves theory. Names the opening as you play, tells you the moment you leave book, and explains plans.',
    v: { intro: 'Hello, I’m Elena. I’ll name the openings we reach and tell you when you step out of theory.', brilliant: ['{m}! A brilliant sacrifice — the evaluation holds.', 'Remarkable: {m}. Deep calculation.'], great: ['{m} — the critical move. Well found.'], best: ['{m} is the engine’s first choice. Precise.', 'Best — {m}.'], excellent: ['{m} is excellent, nearly best.'], good: ['{m} is reasonable.', 'A good, solid choice.'], book: ['{m} — still in theory. {o}'], inaccuracy: ['{m} is slightly imprecise; {b} keeps more tension.', 'Slight inaccuracy — {b} is more accurate.'], mistake: ['{m} is a mistake. {why}{b} was required. Retry?'], miss: ['A missed opportunity — {b} gave you a real edge.'], blunder: ['{m} is a serious error. {why}{b} was the move. Take it back?'], hang: 'your {p} on {sq} is lost. ', mate: 'it walks into mate in {n}. ', win: 'A fine win. Let’s review how the opening shaped the game.', lose: 'Tough one. Let’s see whether it was the opening or the middlegame.', draw: 'Drawn. A well-balanced game.' } },
  { id: 'rex', face: 'coaches/rex.svg', vc: { g: 'm', pitch: .92, rate: .95, like: ['evan', 'tom', 'christopher', 'davis', 'aaron', 'mark', 'rishi'] }, name: 'Rex', title: 'Master-level sparring', band: 'Expert', elo: 2300, key: 'wQ', hints: 2, bot: { name: 'Rex', elo: 2300, elo2: 2300 }, blurb: 'A strong sparring partner with dry commentary. Almost no hints — but he’ll still tell you where you slipped.',
    v: { intro: 'Rex. I’m strong, so play carefully. I’ll keep my comments short.', brilliant: ['Brilliant. {m}.'], great: ['{m}. Only move. Good.'], best: ['{m}. Best.', 'Correct.'], excellent: ['{m}. Close enough.'], good: ['{m}. Fine.', 'OK.'], book: ['{m}. Book. {o}'], inaccuracy: ['{m}. Inaccurate — {b}.'], mistake: ['{m}. Mistake. {why}{b}. Retry?'], miss: ['Missed it. {b}.'], blunder: ['{m}. Blunder. {why}{b}. Retry?'], hang: 'Loses your {p} on {sq}. ', mate: 'Allows mate in {n}. ', win: 'You beat me. Review it.', lose: 'As expected. Review the game.', draw: 'Draw. Fair.' } },
];
function vCoaches() {
  const box = h('div'); view.append(box); let sel = COACHES[0], color = 'white', pause = ls('coachPause') !== '0';
  function draw() {
    box.replaceChildren(h('div', { class: 'cols' },
      h('div', { class: 'stack' }, h('div', { class: 'card' }, h('h2', {}, 'Choose a coach', h('span', { class: 'count' }, COACHES.length)), h('div', { class: 'bots' }, ...COACHES.map(c => h('div', { class: 'bot' + (sel === c ? ' on' : ''), onclick: () => { sel = c; draw(); }, ondblclick: () => start() },
        faceAv(c), h('div', { class: 'bi' }, h('b', {}, c.name + ' · ' + c.title), h('span', {}, c.blurb)), h('div', { class: 'belo' }, c.elo)))))),
      h('div', { class: 'sticky' }, h('div', { class: 'card' }, h('h2', {}, 'Coached game'),
        h('div', { class: 'row', style: 'margin-top:0' }, faceAv(sel, 64), h('div', {}, h('div', { style: 'font-size:18px;font-weight:700' }, `${sel.name} · ${sel.elo}`), h('div', { class: 'dim small' }, sel.title))),
        h('h3', { style: 'margin-top:16px' }, 'You play'), h('div', { class: 'seg' }, ...['white', 'random', 'black'].map(c => h('button', { class: color === c ? 'on' : '', onclick: () => { color = c; draw(); } }, c[0].toUpperCase() + c.slice(1)))),
        h('label', { class: 'toggle', style: 'margin-top:14px' }, h('input', { type: 'checkbox', ...(pause ? { checked: true } : {}), onchange: (e) => { pause = e.target.checked; lsSet('coachPause', pause ? '1' : '0'); } }), h('div', {}, h('b', {}, 'Pause on mistakes'), h('span', {}, 'The coach stops the game after a mistake or blunder and offers a take-back'))),
        TTS ? h('label', { class: 'toggle', style: 'margin-top:10px' }, h('input', { type: 'checkbox', ...(voiceOn() ? { checked: true } : {}), onchange: (e) => { lsSet('coachVoice', e.target.checked ? '1' : '0'); if (e.target.checked) speak(sel, sel.v.intro); else stopSpeaking(); } }), h('div', {}, h('b', {}, 'Spoken voice'), h('span', {}, 'The coach talks out loud using your device’s text-to-speech voices'))) : '',
        h('div', { class: 'row', style: 'margin-top:18px' }, h('button', { class: 'primary', style: 'flex:1;padding:12px', onclick: () => start() }, 'Start lesson')),
        h('p', { class: 'dim small', style: 'margin:12px 0 0' }, 'After every move your coach checks the position with Stockfish 19 and comments in their own voice: grades like Brilliant or Blunder, hanging pieces, mate threats, opening names. Coaches are scripted personalities driven by the engine’s evaluation.')))));
  }
  function start() {
    const co = sel, mine = (color === 'random' ? (Math.random() < .5 ? 'white' : 'black') : color)[0]; const opp = mine === 'w' ? 'b' : 'w';
    const ui = gameUI({ orientation: mine, clocks: false }); ui.setBars(mine); const setOp = opLine(ui);
    const chess = new Chess(); let over = false, busy = false, waiting = false, token = 0, hints = co.hints, last = null, resigned = false, evB = null, arrows = [];
    const tally = {}; const log = []; const feed = h('div', { class: 'cfeed' }); const muteBtn = TTS ? h('button', { class: 'ghost', title: 'Turn the coach’s voice on or off', style: 'margin-left:auto', onclick: () => { lsSet('coachVoice', voiceOn() ? '0' : '1'); if (!voiceOn()) stopSpeaking(); muteBtn.textContent = voiceOn() ? '🔊' : '🔇'; } }, voiceOn() ? '🔊' : '🔇') : '';
    const head = h('div', { class: 'chead' }, faceAv(co), h('div', {}, h('b', {}, co.name), h('span', {}, co.title)), muteBtn);
    ui.extra.append(h('div', { class: 'card coach', style: 'margin-top:12px' }, head, feed));
    ui.bars[mine].nm.textContent = ME.name; ui.bars[opp].nm.textContent = co.name; ui.bars[opp].rt.textContent = 'Coach · ' + co.elo; ui.bars[opp].av.className = 'av'; ui.bars[opp].av.style.backgroundImage = `url(${co.face})`; ui.bars[opp].av.style.backgroundSize = 'cover'; ui.bars[mine].rt.textContent = '';
    let saved = false;
    const saveOnce = (abandon) => {
      if (saved) return; const n = chess.history().length; if (abandon && n < 4) return; saved = true;
      const mw = mine === 'w', cn = `${co.name} (Coach ${co.elo})`; let result = '1/2-1/2', reason = 'Draw';
      if (abandon) { result = '*'; reason = 'Unfinished'; } else if (resigned) { result = mw ? '0-1' : '1-0'; reason = 'Resigned'; } else if (chess.isCheckmate()) { result = chess.turn() === 'w' ? '0-1' : '1-0'; reason = 'Checkmate'; } else reason = chess.isStalemate() ? 'Stalemate' : 'Draw';
      recordGame({ kind: 'coach', me: mw ? 'w' : 'b', w: mw ? ME.name : cn, b: mw ? cn : ME.name, result, reason, sans: chess.history(), tcl: 'Lesson' });
    };
    cleanups.push(() => { stopSpeaking(); if (!over) saveOnce(true); token++; over = true; });
    const pick = (a, vars) => a[Math.floor(Math.random() * a.length)].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
    function say(text, o = {}) { log.forEach(e => delete e.btns); log.push({ text, ...o }); draw(); if (!o.silent) { stopSpeaking(); speak(co, text); } }
    function draw() {
      feed.replaceChildren(...log.slice(-12).map((e, i, a) => h('div', { class: 'cmsg' + (i === a.length - 1 ? ' last' : '') }, e.cls ? h('b', { class: 'rv-badge', style: 'background:' + CLSM[e.cls].color }, CLSM[e.cls].sym) : '', h('div', {}, e.text, e.btns ? h('div', { class: 'row', style: 'margin-top:8px' }, ...e.btns) : ''))));
      feed.scrollTop = feed.scrollHeight;
    }
    const toArrow = (u) => u ? [u.slice(0, 2), u.slice(2, 4)] : null;
    const sanOf = (fen, u) => { try { const c = new Chess(fen); return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return u; } };
    ui.board.o.legal = (sq) => over || busy || waiting || chess.turn() !== mine ? [] : legalFrom(chess.fen())(sq);
    ui.board.o.canMove = (sq) => { if (over || busy || waiting || chess.turn() !== mine) return false; const p = ui.board.pieces.get(sq); return p && p.key[0] === mine; };
    ui.board.o.onMove = (from, to, promo) => {
      const fenB = chess.fen(); let mv; try { mv = chess.move({ from, to, promotion: promo || 'q' }); } catch { return; }
      last = mv; arrows = []; moveSound(mv.san); render(); critique(mv, fenB).catch((e) => { console.warn('coach review failed', e); if (token && !over) { busy = false; waiting = false; proceed(); } });
    };
    function prep() { const fen = chess.fen(); evB = null; if (!over) evalMulti(fen, 350).then(e => { if (chess.fen() === fen) evB = e; }).catch(() => {}); }
    async function critique(mv, fenB) {
      busy = true; const my = ++token; const col = mine, me = (w) => col === 'w' ? w : 100 - w;
      let eb = evB; if (!eb) eb = await evalMulti(fenB, 350); const ea = await evalMulti(chess.fen(), 350); if (my !== token || over) return;
      const rr = myRating(), k = classify(fenB, mv, eb, ea, col, rr, 0), before = k.before * 100, after = k.after * 100, loss = k.loss * 100, u = mv.from + mv.to + (mv.promotion || ''); const bestU = eb.lines[0] && eb.lines[0].move;
      let t = k.t;
      const hist = chess.history(); let opening = null;
      if (bookReady()) { const r = lookupOpening(hist); if (r.bookPlies === hist.length) { t = 'book'; opening = r.opening; } }
      if (t === 'mistake' && loss >= 10 && before >= 70 && !(bestU === u)) { /* keep */ }
      tally[t] = (tally[t] || 0) + 1;
      let why = '', bestSan = bestU && bestU !== u ? sanOf(fenB, bestU) : '';
      if (['mistake', 'blunder', 'miss', 'inaccuracy'].includes(t) && ea.lines[0]) {
        const l0 = ea.lines[0]; const badMate = l0.mate != null && (col === 'w' ? l0.mate < 0 : l0.mate > 0);
        if (badMate) why = pick([co.v.mate], { n: Math.abs(l0.mate) });
        else { try { const c2 = new Chess(chess.fen()); const rm = c2.moves({ verbose: true }).find(x => x.from + x.to + (x.promotion || '') === l0.move); if (rm && rm.captured && PV[rm.captured] >= 3) why = pick([co.v.hang], { p: PZN[rm.captured], sq: rm.to }); } catch {} }
      }
      const vars = { m: mv.san, b: bestSan || 'another move', why, o: opening ? `${opening.eco} ${opening.name}.` : '' };
      let text = pick(co.v[t], vars); if (t === 'brilliant') { earnBrilliant(); celebrateBrilliant(ui.board, mv.to, mv.san); const ex = explainBrilliant(fenB, mv.san, ea, col); if (ex) text += ' ' + ex; }
      const bad = ['mistake', 'blunder', 'miss'].includes(t);
      if (bad && pause && !chess.isGameOver()) {
        waiting = true; busy = false;
        const btns = [h('button', { class: 'primary', onclick: () => { waiting = false; undo(1); } }, 'Take back'), h('button', { onclick: () => { waiting = false; say('Okay — play on.'); proceed(); } }, 'Play on')];
        if (bestU) arrows = [toArrow(bestU)]; render(); say(text, { cls: t, btns }); return;
      }
      say(text, { cls: t }); proceed();
    }
    function undo(n) { token++; busy = false; log.forEach(e => delete e.btns); draw(); for (let i = 0; i < n; i++) chess.undo(); last = null; arrows = []; render(); prep(); }
    function proceed() { if (chess.isGameOver()) return finish(); botTurn(); }
    async function botTurn() {
      busy = true; render(); const my = ++token; let r = null; try { r = await botMove(chess.fen(), co.bot); } catch (e) { console.warn('coach move failed', e); } if (my !== token || over) return;
      busy = false; if (!r && chess.turn() !== mine) { const lg = chess.moves({ verbose: true }); if (lg.length) r = lg[Math.floor(Math.random() * lg.length)]; } // never leave the coach "thinking" with no move
      if (!r || chess.turn() === mine) return render();
      const fenBefore = chess.fen(); let m; try { m = chess.move(r); } catch { m = chess.move(chess.moves({ verbose: true })[0]); }
      last = m; render(); brilliantCheck(ui.board, fenBefore, m, opp); moveSound(m.san); if (chess.isGameOver()) return finish(); if (m.captured && PV[m.captured] >= 3 && Math.random() < .5) say(`I took your ${PZN[m.captured]} with ${m.san}.`); else if (/\+/.test(m.san)) say('Check! Watch your king.'); prep();
    }
    function finish() {
      over = true; busy = false; endSound(chess); render();
      const win = chess.isCheckmate() ? chess.turn() !== mine : resigned ? false : null;
      say(chess.isDraw() ? co.v.draw : win ? co.v.win : co.v.lose, { btns: [h('button', { class: 'primary', onclick: () => { wantReview = true; go('analysis', chess.pgn()); } }, 'Review game'), h('button', { onclick: () => start() }, 'Play again')] });
    }
    function render() {
      if (over) saveOnce();
      const hist = chess.history({ verbose: true }), fens = replay(hist.map(m => m.san)).fens;
      if (chess.isCheckmate()) mateFx(ui.board, chess.fen());
      ui.board.setFen(chess.fen()); ui.board.setLast(last); ui.board.setCheck(chess.inCheck() ? kingSq(chess.fen(), chess.turn()) : null); ui.board.setArrows(arrows);
      setCaps(ui, chess.fen()); drawMoves(ui, hist.map(m => m.san), hist.length, () => {}); setOp(hist.map(m => m.san));
      ui.status.className = 'status' + (over ? ' over' : ''); ui.status.replaceChildren(busy && !waiting ? h('span', { class: 'spin' }) : '', over ? (resigned ? 'You resigned' : chess.isCheckmate() ? (chess.turn() === mine ? `Checkmate — ${co.name} wins` : 'Checkmate — you win! 🎉') : 'Draw') : waiting ? 'Your coach is waiting for you' : busy ? `${co.name} is thinking…` : 'Your move');
      ui.ctrl.replaceChildren(
        h('button', { disabled: over || busy || waiting || chess.turn() !== mine || hist.length < (mine === 'w' ? 2 : 3), onclick: () => { undo(chess.turn() === mine ? 2 : 1); say('Position restored — try a different move.'); } }, 'Take back'),
        h('button', { disabled: over || busy || waiting || chess.turn() !== mine, onclick: () => { if (hints <= 0) return say(co.id === 'rex' ? 'No more hints.' : 'You’ve used up my hints — think it through!'); if (!evB) return say('Give me a second to look at the position…'); hints--; const b = evB.lines[0] && evB.lines[0].move; if (b) { arrows = [toArrow(b)]; render(); say(`Hint: look at ${sanOf(chess.fen(), b)}.${hints < 90 ? ` (${hints} hint${hints === 1 ? '' : 's'} left)` : ''}`); } } }, hints > 90 ? 'Hint' : `Hint (${hints})`),
        h('button', { disabled: over, onclick: () => { resigned = true; over = true; token++; snd.end('loss'); render(); say(co.v.lose, { btns: [h('button', { class: 'primary', onclick: () => { wantReview = true; go('analysis', chess.pgn()); } }, 'Review game')] }); } }, 'Resign'),
        h('button', { onclick: () => { ui.board.flip(); ui.setBars(ui.board.o.orientation); render(); } }, 'Flip'),
        h('button', { class: over ? 'primary' : '', disabled: hist.length < 2, onclick: () => { wantReview = true; go('analysis', chess.pgn()); } }, 'Game review'),
        h('button', { onclick: () => go('coaches') }, 'Coaches'));
    }
    render(); say(co.v.intro); if (chess.turn() !== mine) botTurn(); else prep();
  }
  draw();
}

/* ============ OPENING TRAINER ============ */
const OPS = { q: '', grp: 'All', side: 'random', mode: 'learn', shown: 120 };
const ECOG = { A: 'Flank openings', B: 'Semi-open games', C: 'Open games & French', D: 'Closed & Queen’s Pawn', E: 'Indian defences' };
const opProg = () => { try { return JSON.parse(ls('opProg') || '{}'); } catch { return {}; } };
const opKey = (o) => o[0] + '|' + o[1];
function vOpenings() {
  const box = h('div'); view.append(box); let alive = true, B = null; cleanups.push(() => { alive = false; });
  box.append(h('div', { class: 'card' }, h('div', { class: 'spin' }), ' Loading opening database…'));
  loadBook().then((b) => { B = b; if (alive) draw(); }).catch(() => { if (alive) box.replaceChildren(h('div', { class: 'card' }, 'Could not load the opening database.')); });
  const filtered = () => { const q = OPS.q.trim().toLowerCase(); return B.list.filter(o => (OPS.grp === 'All' || o[0][0] === OPS.grp) && (!q || o[1].toLowerCase().includes(q) || o[0].toLowerCase().startsWith(q) || o[2].toLowerCase().includes(q))); };
  function draw() {
    const prog = opProg(); const done = Object.values(prog).filter(p => p.best === 0).length, tried = Object.keys(prog).length;
    const res = h('div', { class: 'olist' }), cnt = h('div', { class: 'small dim', style: 'margin:10px 2px' });
    function results() {
      const f = filtered(); cnt.textContent = `${f.length.toLocaleString()} opening${f.length === 1 ? '' : 's'}`;
      res.replaceChildren(...f.slice(0, OPS.shown).map(o => { const p = prog[opKey(o)]; return h('div', { class: 'orow', onclick: () => train(o) },
        h('span', { class: 'eco' }, o[0]), h('div', { class: 'on' }, h('b', {}, o[1]), h('span', {}, o[2].split(' ').map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + m).join(' '))),
        p ? h('span', { class: 'pg' + (p.best === 0 ? ' ok' : '') }, p.best === 0 ? '✓ perfect' : `${p.n}×`) : h('span', { class: 'pg dim' }, (n => n + (n === 1 ? ' move' : ' moves'))(Math.ceil(o[2].split(' ').length / 2)))); }),
        f.length > OPS.shown ? h('button', { style: 'margin:10px auto;display:block', onclick: () => { OPS.shown += 200; results(); } }, `Show more (${f.length - OPS.shown} left)`) : '');
    }
    const seg = (key, opts) => h('div', { class: 'seg' }, ...opts.map(([v, l]) => h('button', { class: OPS[key] === v ? 'on' : '', onclick: () => { OPS[key] = v; OPS.shown = 120; draw(); } }, l)));
    const rnd = () => { const f = filtered().filter(o => o[2].split(' ').length >= 4); const pool = f.length ? f : filtered(); if (!pool.length) return toast('No openings match your filter'); const pr = opProg(); const fresh = pool.filter(o => !(pr[opKey(o)] && pr[opKey(o)].best === 0)); const p2 = fresh.length ? fresh : pool; train(p2[Math.floor(Math.random() * p2.length)]); };
    box.replaceChildren(h('div', { class: 'cols' },
      h('div', { class: 'stack' }, h('div', { class: 'card' },
        h('div', { class: 'searchin' }, ic('search'), h('input', { placeholder: 'Search openings, ECO codes or moves — e.g. “sicilian”, B90, “e4 c5”', value: OPS.q, oninput: (e) => { OPS.q = e.target.value; OPS.shown = 120; results(); } })),
        h('div', { class: 'chips', style: 'margin-top:12px' }, ...[['All', 'All']].concat(Object.keys(ECOG).map(k => [k, k + ' · ' + ECOG[k]])).map(([v, l]) => h('button', { class: 'chip' + (OPS.grp === v ? ' on' : ''), onclick: () => { OPS.grp = v; OPS.shown = 120; draw(); } }, l))),
        cnt, res)),
      h('div', { class: 'sticky' }, h('div', { class: 'card' }, h('h2', {}, 'Practice'),
        h('p', { class: 'dim small', style: 'margin:6px 0 12px' }, 'Play the book moves for your side. The computer answers with the theory line. A real database of ' + B.list.length.toLocaleString() + ' named openings from the lichess ECO collection.'),
        h('h3', {}, 'You play'), seg('side', [['white', 'White'], ['random', 'Random'], ['black', 'Black']]),
        h('h3', { style: 'margin-top:14px' }, 'Mode'), seg('mode', [['learn', 'Learn (arrows)'], ['drill', 'Drill (no help)']]),
        h('div', { class: 'row', style: 'margin-top:18px' }, h('button', { class: 'primary', style: 'flex:1;padding:12px', onclick: rnd }, 'Random opening' + (OPS.grp === 'All' && !OPS.q ? '' : ' (filtered)'))),
        h('div', { class: 'row' }, h('button', { style: 'flex:1;padding:12px', onclick: () => train(null) }, 'Explore the book')),
        h('p', { class: 'dim small', style: 'margin:12px 0 0' }, '“Explore” starts from the first move: the computer picks random theory replies and you must stay in book as long as you can.'),
        h('div', { class: 'acc', style: 'margin:16px 0 0' }, h('div', {}, h('b', {}, tried), h('span', {}, 'openings studied')), h('div', {}, h('b', {}, done), h('span', {}, 'played perfectly')))))));
    results();
  }
  function train(o) {
    const sansLine = o ? o[2].split(' ') : []; const explore = !o;
    let col = OPS.side === 'random' ? (Math.random() < .5 ? 'w' : 'b') : OPS.side[0];
    if (o && sansLine.length < 2 && col === 'b') col = 'w';
    const ui = gameUI({ orientation: col, clocks: false }); ui.setBars(col); ui.navEl.hidden = true;
    const chess = new Chess(); let mistakes = 0, wrong = 0, done = false, arrows = [], msg = '', last = null, busy = false;
    const T = []; cleanups.push(() => { done = true; T.forEach(clearTimeout); });
    const idx = () => chess.history().length, learn = OPS.mode === 'learn';
    const info = h('div', { class: 'card', style: 'margin-top:12px' }); ui.extra.append(info);
    ui.bars[col].nm.textContent = ME.name; ui.bars[col === 'w' ? 'b' : 'w'].nm.textContent = explore ? 'Opening book' : 'Theory'; ui.bars.w.rt.textContent = ''; ui.bars.b.rt.textContent = '';
    const toArrow = (san) => { const m = chess.moves({ verbose: true }).find(x => x.san === san); return m ? [m.from, m.to] : null; };
    const expected = () => o ? sansLine[idx()] : null;
    ui.board.o.legal = (sq) => done || chess.turn() !== col ? [] : legalFrom(chess.fen())(sq);
    ui.board.o.canMove = (sq) => { if (done || busy || chess.turn() !== col) return false; const p = ui.board.pieces.get(sq); return p && p.key[0] === col; };
    ui.board.o.onMove = (from, to, promo) => {
      const c = new Chess(chess.fen()); let mv; try { mv = c.move({ from, to, promotion: promo || 'q' }); } catch { return render(); }
      const exp = expected(); const ok = explore ? inBook(c.fen()) : mv.san === exp;
      if (ok) { chess.move(mv.san); last = mv; wrong = 0; msg = ''; arrows = []; moveSound(mv.san); render(); return after(); }
      mistakes++; wrong++; snd.end && 0;
      if (explore) { arrows = bookMoves(chess.fen()).slice(0, 3).map(m => toArrow(m.san)).filter(Boolean); msg = `${mv.san} is out of book — try one of the arrows.`; }
      else { const alt = nameAt(c.fen()); msg = alt ? `${mv.san} is a book move (${alt.name}), but not the line you’re studying.` : `${mv.san} isn’t the book move here.`; arrows = learn || wrong >= 2 ? [toArrow(exp)].filter(Boolean) : []; }
      render();
    };
    function after() {
      if (done) return;
      if (!explore && idx() >= sansLine.length) return finish();
      if (explore && !bookMoves(chess.fen()).length) return finish();
      if (chess.turn() !== col) { busy = true; T.push(setTimeout(opp, 550)); }
    }
    function opp() {
      busy = false; if (done) return; let san;
      if (explore) { const ms = bookMoves(chess.fen()); if (!ms.length) return finish(); let r = Math.random() * ms.reduce((a, m) => a + m.n, 0); for (const m of ms) { r -= m.n; if (r <= 0) { san = m.san; break; } } san = san || ms[0].san; }
      else san = sansLine[idx()];
      if (!san) return finish();
      const mv = chess.move(san); last = mv; moveSound(mv.san); render(); after();
    }
    function finish() {
      done = true; snd.end(); const pr = opProg();
      if (o) { const k = opKey(o), p = pr[k] || { n: 0, best: 99 }; p.n++; p.best = Math.min(p.best, mistakes); pr[k] = p; lsSet('opProg', JSON.stringify(pr)); }
      render();
    }
    function render() {
      ui.board.setFen(chess.fen()); ui.board.setLast(last); ui.board.setCheck(chess.inCheck() ? kingSq(chess.fen(), chess.turn()) : null);
      const hist = chess.history(); setCaps(ui, chess.fen()); drawMoves(ui, hist, hist.length, () => {});
      const exp = expected(), mine = chess.turn() === col && !done;
      if (!done && mine && !msg && !arrows.length && learn && exp) { const a = toArrow(exp); arrows = a ? [a] : []; }
      ui.board.setArrows(arrows);
      const cur = lookupOpening(hist).opening;
      ui.status.className = 'status' + (done ? ' over' : ''); ui.status.textContent = done ? (explore ? 'Out of theory' : mistakes ? `Line complete — ${mistakes} mistake${mistakes > 1 ? 's' : ''}` : 'Line complete — perfect! 🎉') : msg || (mine ? (explore ? 'Your move — stay in book' : 'Your move — play the book move') : 'Opponent is replying…');
      info.replaceChildren(
        h('div', { class: 'small dim', style: 'text-transform:uppercase;letter-spacing:.6px' }, explore ? 'Exploring' : 'Studying'),
        explore ? '' : h('div', { style: 'font-size:18px;font-weight:700;font-family:var(--font-display);margin:2px 0' }, h('span', { class: 'eco' }, o[0]), ' ' + o[1]),
        h('div', { class: 'small', style: 'margin-top:6px' }, cur ? h('span', {}, 'Position: ', h('b', {}, cur.eco), ' ' + cur.name) : h('span', { class: 'dim' }, 'Position: no named opening yet')),
        explore ? '' : h('div', { style: 'margin-top:10px' }, h('div', { class: 'bar' }, h('div', { style: `width:${Math.min(100, idx() / sansLine.length * 100)}%` })), h('div', { class: 'small dim', style: 'margin-top:4px' }, `Move ${Math.min(Math.ceil((idx() + 1) / 2), Math.ceil(sansLine.length / 2))} of ${Math.ceil(sansLine.length / 2)} · ${mistakes} mistake${mistakes === 1 ? '' : 's'}`)),
        explore ? h('div', { class: 'small dim', style: 'margin-top:6px' }, `${mistakes} mistake${mistakes === 1 ? '' : 's'} · ${bookMoves(chess.fen()).length} book continuation${bookMoves(chess.fen()).length === 1 ? '' : 's'} here`) : '',
        done && explore ? h('div', { class: 'small', style: 'margin-top:8px' }, 'You played ', h('b', {}, Math.ceil(hist.length / 2)), ' moves in theory.') : '');
      ui.ctrl.replaceChildren(
        h('button', { disabled: done || !mine, onclick: () => { if (explore) arrows = bookMoves(chess.fen()).slice(0, 3).map(m => toArrow(m.san)).filter(Boolean); else { const a = toArrow(exp); arrows = a ? [a] : []; } render(); } }, 'Hint'),
        h('button', { onclick: () => { T.forEach(clearTimeout); done = true; train(o); } }, done ? 'Play again' : 'Restart'),
        h('button', { onclick: () => { T.forEach(clearTimeout); done = true; (o ? () => { const f = filtered().filter(x => x[2].split(' ').length >= 4); const pool = f.length ? f : B.list; train(pool[Math.floor(Math.random() * pool.length)]); } : () => train(null))(); } }, o ? 'Next random' : 'New branch'),
        h('button', { onclick: () => { wantReview = true; go('analysis', chess.pgn()); }, disabled: hist.length < 2 }, 'Analyse'),
        h('button', { class: 'primary', onclick: () => go('openings') }, 'All openings'));
    }
    render(); after();
  }
}

/* ============ OPENING COACH ============ */
// The coach plays one side of a hidden opening. You play the other and may choose any move that is still in theory
// (any line of the chosen ECO category). A move that is not in theory is taken back; after 3 failed tries the coach shows where to go.
const OC = { cat: 'any', side: 'random' };
const ocStat = () => { try { return JSON.parse(ls('ocStat') || '{}'); } catch { return {}; } };
const OC_CACHE = {}, epd4 = (f) => f.split(' ').slice(0, 4).join(' ');
function ocBook(B, cat) { // position -> Map(move -> number of lines through it), for the lines of one ECO letter
  if (OC_CACHE[cat]) return OC_CACHE[cat];
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', next = new Map(), lines = B.list.filter(o => o[0][0] === cat), ch = new Chess();
  for (const o of lines) {
    ch.load(START);
    for (const san of o[2].split(' ')) { const k = epd4(ch.fen()); try { ch.move(san); } catch { break; } let m = next.get(k); if (!m) next.set(k, m = new Map()); m.set(san, (m.get(san) || 0) + 1); }
  }
  return OC_CACHE[cat] = { next, lines };
}
function vOpCoach() {
  const box = h('div'); view.append(box); let alive = true; const T = [];
  cleanups.push(() => { alive = false; T.forEach(clearTimeout); });
  box.append(h('div', { class: 'card' }, h('div', { class: 'spin' }), ' Loading the opening database…'));
  loadBook().then((B) => { if (alive) setup(B); }).catch(() => { if (alive) box.replaceChildren(h('div', { class: 'card' }, 'Could not load the opening database.')); });
  function setup(B) {
    const st = ocStat(), seg = (key, opts) => h('div', { class: 'seg' }, ...opts.map(([v, l]) => h('button', { class: OC[key] === v ? 'on' : '', onclick: () => { OC[key] = v; setup(B); } }, l)));
    box.replaceChildren(h('div', { class: 'stack', style: 'max-width:760px' },
      h('div', { class: 'card' }, h('h2', {}, 'Opening coach'),
        h('p', { class: 'dim', style: 'margin-top:6px' }, 'The coach plays a hidden opening from a category you pick. You answer with any move that is still in theory. A move that isn’t is taken back — you get 3 tries on each move before the coach tells you where to go.'),
        h('h3', { style: 'margin-top:16px' }, 'Category'),
        h('div', { class: 'chips' }, ...[['any', '🎲 Random category']].concat(Object.keys(ECOG).map(k => [k, k + ' · ' + ECOG[k]])).map(([v, l]) => h('button', { class: 'chip' + (OC.cat === v ? ' on' : ''), onclick: () => { OC.cat = v; setup(B); } }, l))),
        h('h3', { style: 'margin-top:16px' }, 'You play'), seg('side', [['white', 'White'], ['random', 'Random'], ['black', 'Black']]),
        h('div', { class: 'row', style: 'margin-top:20px' }, h('button', { class: 'primary', style: 'flex:1;padding:12px', onclick: () => start(B) }, 'Start')),
        st.moves ? h('p', { class: 'dim small', style: 'margin:14px 0 0' }, `Your record: ${st.sessions || 0} opening${st.sessions === 1 ? '' : 's'} played · ${Math.round(100 * (st.right || 0) / st.moves)}% of book moves found on the first try (${st.moves} moves).`) : '')));
  }
  function start(B) {
    T.forEach(clearTimeout); T.length = 0;
    const cat = OC.cat === 'any' ? 'ABCDE'[Math.floor(Math.random() * 5)] : OC.cat;
    const { next, lines } = ocBook(B, cat); const pool = lines.filter(o => o[2].split(' ').length >= 6), o = pool[Math.floor(Math.random() * pool.length)];
    const sansLine = o[2].split(' '); const col = OC.side === 'random' ? (Math.random() < .5 ? 'w' : 'b') : OC.side[0];
    const ui = gameUI({ orientation: col, clocks: false }); ui.setBars(col); ui.navEl.hidden = true;
    const chess = new Chess(); let tries = 0, done = false, busy = false, msg = '', arrows = [], last = null, right = 0, moves = 0, shown = 0;
    const info = h('div', { class: 'card', style: 'margin-top:12px' }); ui.extra.append(info);
    ui.bars[col].nm.textContent = ME.name; ui.bars[col === 'w' ? 'b' : 'w'].nm.textContent = 'Opening coach'; ui.bars.w.rt.textContent = ''; ui.bars.b.rt.textContent = '';
    const nextOf = () => next.get(epd4(chess.fen())) || new Map();
    const lineMove = () => { const hs = chess.history(); return hs.length < sansLine.length && hs.every((m, i) => m === sansLine[i]) ? sansLine[hs.length] : null; };
    const best = () => { const ms = nextOf(), lm = lineMove(); if (lm && ms.has(lm)) return lm; return [...ms].sort((a, b) => b[1] - a[1])[0]?.[0] || null; };
    const toArrow = (san) => { const m = chess.moves({ verbose: true }).find(x => x.san === san); return m ? [m.from, m.to] : null; };
    ui.board.o.legal = (sq) => done || busy || chess.turn() !== col ? [] : legalFrom(chess.fen())(sq);
    ui.board.o.canMove = (sq) => { if (done || busy || chess.turn() !== col) return false; const p = ui.board.pieces.get(sq); return p && p.key[0] === col; };
    const reveal = () => { const b = best(); if (!b) return; arrows = [toArrow(b)].filter(Boolean); tries = 3; msg = `Out of tries — play ${b}.`; };
    ui.board.o.onMove = (from, to, promo) => {
      const c = new Chess(chess.fen()); let mv; try { mv = c.move({ from, to, promotion: promo || 'q' }); } catch { return render(); }
      if (nextOf().has(mv.san)) { chess.move(mv.san); last = mv; moves++; if (tries === 0) right++; tries = 0; msg = ''; arrows = []; moveSound(mv.san); render(); return after(); }
      // not in theory: show the move, then take it back
      const prev = last; chess.move(mv.san); last = mv; busy = true; moveSound(mv.san); snd.end && 0; arrows = [];
      if (tries < 3) tries++;
      msg = tries >= 3 ? `${mv.san} is out of book too.` : `${mv.san} isn’t a book move — taking it back (${3 - tries} ${3 - tries === 1 ? 'try' : 'tries'} left).`; render();
      T.push(setTimeout(() => { if (done) return; chess.undo(); last = prev; busy = false; if (tries >= 3) reveal(); else msg = `Try another move — ${3 - tries} ${3 - tries === 1 ? 'try' : 'tries'} left.`; render(); }, 1100));
    };
    function after() {
      if (done) return;
      if (!nextOf().size) return finish();
      if (chess.turn() !== col) { busy = true; T.push(setTimeout(opp, 650)); }
    }
    function opp() {
      busy = false; if (done) return; const ms = nextOf(); if (!ms.size) return finish();
      let san = lineMove(); if (!san || !ms.has(san)) { let r = Math.random() * [...ms.values()].reduce((a, n) => a + n, 0); for (const [m, n] of ms) { r -= n; if (r <= 0) { san = m; break; } } san = san || [...ms.keys()][0]; }
      const mv = chess.move(san); last = mv; moveSound(mv.san); render(); after();
    }
    function finish() {
      if (done) return; done = true; busy = false; snd.end();
      const sv = ocStat(); sv.sessions = (sv.sessions || 0) + 1; sv.moves = (sv.moves || 0) + moves; sv.right = (sv.right || 0) + right; lsSet('ocStat', JSON.stringify(sv)); render();
    }
    function render() {
      ui.board.setFen(chess.fen()); ui.board.setLast(last); ui.board.setCheck(chess.inCheck() ? kingSq(chess.fen(), chess.turn()) : null); ui.board.setArrows(arrows);
      const hist = chess.history(), cur = lookupOpening(hist).opening, mine = chess.turn() === col && !done && !busy;
      setCaps(ui, chess.fen()); drawMoves(ui, hist, hist.length, () => {});
      ui.status.className = 'status' + (done ? ' over' : '');
      ui.status.textContent = done ? 'End of theory — well played! 🎉' : msg || (mine ? (hist.length ? 'Your move — stay in theory' : 'You open — play a move from theory') : 'The coach is replying…');
      info.replaceChildren(
        h('div', { class: 'small dim', style: 'text-transform:uppercase;letter-spacing:.6px' }, 'Category'),
        h('div', { style: 'font-size:18px;font-weight:700;font-family:var(--font-display);margin:2px 0' }, h('span', { class: 'eco' }, cat), ' ' + ECOG[cat]),
        h('div', { class: 'small', style: 'margin-top:6px' }, cur ? h('span', {}, 'Position: ', h('b', {}, cur.eco), ' ' + cur.name) : h('span', { class: 'dim' }, 'Position: no named opening yet')),
        !done ? h('div', { class: 'small', style: 'margin-top:8px' }, 'Tries on this move: ', ...[0, 1, 2].map(i => h('span', { style: `margin-right:4px;font-size:16px;color:${i < tries ? 'var(--red,#ca3431)' : 'var(--accent)'}` }, i < tries ? '✕' : '●'))) : '',
        h('div', { class: 'small dim', style: 'margin-top:6px' }, `${moves} book move${moves === 1 ? '' : 's'} played · ${right} on the first try`),
        done ? h('div', { style: 'margin-top:10px' }, h('div', {}, 'The coach was playing ', h('b', {}, `${o[0]} ${o[1]}`)), cur ? h('div', { class: 'small', style: 'margin-top:4px' }, 'You finished in ', h('b', {}, `${cur.eco} ${cur.name}`), '.') : '') : '');
      ui.ctrl.replaceChildren(
        h('button', { disabled: done || !mine || !nextOf().size, onclick: () => { shown++; reveal(); render(); } }, 'Show the move'),
        h('button', { class: done ? 'primary' : '', onclick: () => { T.forEach(clearTimeout); done = true; start(B); } }, 'Next opening'),
        h('button', { onclick: () => { wantReview = true; go('analysis', chess.pgn()); }, disabled: hist.length < 2 }, 'Analyse'),
        h('button', { onclick: () => { T.forEach(clearTimeout); done = true; go('opcoach'); } }, 'Settings'));
    }
    render(); after();
  }
}

/* ============ THEMES (boards / pieces / options) ============ */
const PV_KEYS = ['wK', 'wN', 'wP', 'bQ', 'bR', 'bB'];
function boardPicker(onPick, q = '') {
  const wrap = h('div'); const f = q.trim().toLowerCase();
  const groups = [['Textures', BOARDS.filter(b => b.img)], ['Colours', BOARDS.filter(b => !b.img)]];
  for (const [name, list0] of groups) {
    const list = list0.filter(b => !f || b.name.toLowerCase().includes(f)); if (!list.length) continue;
    wrap.append(h('div', { class: 'sec' }, h('h3', {}, `${name} · ${list.length}`), h('div', { class: 'grid' }, ...list.map(b => h('div', { class: 'tile' + (S.board === b.id ? ' on' : ''), title: b.name, onclick: () => { S.board = b.id; applyTheme(); onPick(); } },
      h('div', { class: 'sw', style: `background:${boardBackground(b, S.custom)}` }), b.name)))));
  }
  if (!f || 'custom colours'.includes(f)) wrap.append(h('div', { class: 'sec' }, h('h3', {}, 'Custom'), h('div', { class: 'row' },
    h('div', { class: 'tile' + (S.board === 'custom' ? ' on' : ''), style: 'width:118px', onclick: () => { S.board = 'custom'; applyTheme(); onPick(); } }, h('div', { class: 'sw', style: `background:${boardBackground({ id: 'custom' }, S.custom)}` }), 'Custom'),
    h('span', { class: 'dim' }, 'Light'), h('input', { type: 'color', value: S.custom[0], oninput: (e) => { S.custom[0] = e.target.value; S.board = 'custom'; applyTheme(); }, onchange: onPick }),
    h('span', { class: 'dim' }, 'Dark'), h('input', { type: 'color', value: S.custom[1], oninput: (e) => { S.custom[1] = e.target.value; S.board = 'custom'; applyTheme(); }, onchange: onPick }))));
  if (!wrap.children.length) wrap.append(h('div', { class: 'empty' }, h('b', {}, 'No boards match'), 'Try a different word.'));
  return wrap;
}
function piecePicker(onPick, q = '') {
  const f = q.trim().toLowerCase(); const wrap = h('div', { class: 'grid' });
  for (const [id, name] of Object.entries(PIECE_SETS)) {
    if (f && !name.toLowerCase().includes(f)) continue;
    const pv = h('div', { class: 'pv' }, ...PV_KEYS.map(k => { const i = h('i'); loadSet(id).then(() => { i.style.backgroundImage = `url(${pieceUrl(id, k)})`; }); return i; }));
    wrap.append(h('div', { class: 'tile' + (S.piece === id ? ' on' : ''), onclick: () => { S.piece = id; applyTheme(); onPick(); } }, pv, name));
  }
  return wrap.children.length ? wrap : h('div', { class: 'empty' }, h('b', {}, 'No piece sets match'), 'Try a different word.');
}
function schemePicker(onPick, q = '') {
  const f = q.trim().toLowerCase(); const wrap = h('div', { class: 'grid' });
  const list = SCHEMES.filter(x => !f || x[1].toLowerCase().includes(f));
  for (const sc of list) {
    const t = h('div', { class: 'tile' + (S.scheme === sc[0] ? ' on' : ''), title: sc[1], onclick: () => { S.scheme = sc[0]; applyTheme(); onPick(); }, onmouseenter: () => applyScheme(sc[0]), onmouseleave: () => applyScheme(S.scheme) },
      h('div', { class: 'sw scheme', style: `background:${sc[2]};color:${sc[4]}` }, h('b', {}, 'Aa'), h('span', { style: `background:${sc[3]}` }), h('em', { style: `background:${sc[4]}` })), sc[1]);
    wrap.append(t);
  }
  return list.length ? wrap : h('div', { class: 'empty' }, h('b', {}, 'No schemes match'), 'Try a different word.');
}
function fontPicker() {
  const wrap = h('div', { style: 'margin-bottom:8px' }, h('h3', {}, `Font presets · ${FONTS.length}`));
  const g = h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fill,minmax(170px,1fr))' });
  for (const f of FONTS) { loadFont(f); g.append(h('div', { class: 'tile' + (S.font === f[0] ? ' on' : ''), onclick: () => { S.font = f[0]; applyTheme(); g.replaceWith(fontPicker().lastChild); } },
    h('div', { style: `font-family:${f[3]};font-size:26px;font-weight:700;color:var(--txt);line-height:1.2;margin:6px 0 2px` }, 'Rook 1.e4'), h('div', { style: `font-family:${f[2]};font-size:13px` }, f[1]))); }
  wrap.append(g); return wrap;
}
function optionsPanel() {
  const tg = (k, t, d) => h('label', { class: 'toggle' }, h('input', { type: 'checkbox', ...(S[k] ? { checked: true } : {}), onchange: (e) => { S[k] = e.target.checked; applyTheme(); } }), h('div', {}, h('b', {}, t), h('span', {}, d)));
  return h('div', {}, fontPicker(), h('h3', { style: 'margin-top:18px' }, 'Display'), tg('coords', 'Board coordinates', 'Show file and rank letters on the board edge'), tg('hl', 'Move highlights', 'Highlight the last move and legal destination squares'), tg('fx', 'Brilliant-move effects', 'Play an animation and sound when a brilliant move is made — in every game, including online'), h('div', { class: 'row', style: 'margin:-2px 0 10px 54px' }, h('button', { onclick: () => { const bd = ACTIVE_BOARD && ACTIVE_BOARD.el.isConnected ? ACTIVE_BOARD : null; if (!bd) return toast('Open the Options page to preview'); const was = S.fx; S.fx = true; celebrateBrilliant(bd, 'e5', 'Nxe5!!'); S.fx = was; } }, '▶ Preview animation')), tg('evalbar', 'Evaluation bar in bot games', 'Show a live Stockfish evaluation bar next to the board when playing the computer'), tg('anim', 'Piece animation', 'Slide pieces smoothly when they move'), tg('sound', 'Sound effects', 'Play sounds for moves, captures, checks and low time'), h('div', { class: 'row', style: 'margin:-2px 0 10px 54px' }, h('button', { onclick: testSound }, 'Test sound')), isCloud ? accountPanel() : backupPanel());
}
function themePanel() { // compact version used in modals
  const root = h('div'); let tab = 'colors', q = ''; const body = h('div', { class: 'scroll' }); const tabs = h('div', { class: 'tabs' });
  const search = h('div', { class: 'searchin', style: 'margin-bottom:14px' }, ic('search'), h('input', { placeholder: 'Filter…', oninput: (e) => { q = e.target.value; drawBody(); } }));
  function drawBody() { body.replaceChildren(tab === 'boards' ? boardPicker(drawBody, q) : tab === 'pieces' ? piecePicker(drawBody, q) : tab === 'colors' ? schemePicker(drawBody, q) : optionsPanel()); search.style.display = tab === 'options' ? 'none' : ''; }
  const drawTabs = () => tabs.replaceChildren(...[['colors', `Colours (${SCHEMES.length})`], ['boards', `Boards (${BOARDS.length + 1})`], ['pieces', `Pieces (${Object.keys(PIECE_SETS).length})`], ['options', 'Options']].map(([k, l]) => h('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; drawTabs(); drawBody(); } }, l)));
  drawTabs(); drawBody(); root.append(tabs, search, body); return root;
}
function vThemes(kind) {
  const pvEl = h('div'); const b = new Board(pvEl, { coords: S.coords }); ACTIVE_BOARD = b;
  const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'; b.setFen(fen, false); b.setLast({ from: 'd1', to: 'h5' });
  b.o.legal = legalFrom(fen); b.o.canMove = (sq) => b.pieces.get(sq)?.key[0] === 'w'; b.o.onMove = () => toast('Preview board — pick a theme on the right');
  onWin('themechange', () => b.setCoords(S.coords));
  const cur = h('div', { class: 'card', style: 'padding:14px 16px' });
  const drawCur = () => cur.replaceChildren(h('div', { class: 'row', style: 'margin:0;justify-content:space-between' }, h('div', {}, h('div', { class: 'dim small' }, 'Board'), h('b', {}, S.board === 'custom' ? 'Custom colours' : boardById(S.board).name)), h('div', {}, h('div', { class: 'dim small' }, 'Pieces'), h('b', {}, PIECE_SETS[S.piece])), h('div', {}, h('div', { class: 'dim small' }, 'Colours'), h('b', {}, (SCHEMES.find(x => x[0] === S.scheme) || SCHEMES[0])[1]))));
  drawCur();
  const content = h('div'); let q = '';
  const mk = (cb, qq) => kind === 'boards' ? boardPicker(cb, qq) : kind === 'pieces' ? piecePicker(cb, qq) : schemePicker(cb, qq);
  const draw = () => { drawCur(); content.replaceChildren(); if (kind === 'options') { content.append(h('div', { class: 'card' }, optionsPanel())); return; }
    const bar = h('div', { class: 'toolbar' }, h('div', { class: 'searchin' }, ic('search'), h('input', { placeholder: kind === 'boards' ? `Search ${BOARDS.length + 1} boards…` : kind === 'pieces' ? `Search ${Object.keys(PIECE_SETS).length} piece sets…` : `Search ${SCHEMES.length} colour schemes…`, value: q, oninput: (e) => { q = e.target.value; grid.replaceChildren(mk(drawCurOnly, q)); } })));
    const grid = h('div'); grid.append(mk(drawCurOnly, q)); content.append(bar, grid); };
  const drawCurOnly = () => { drawCur(); const g = content.lastChild; if (g && kind !== 'options') g.replaceChildren(mk(drawCurOnly, q)); };
  draw();
  view.append(h('div', { class: 'tlayout' }, h('div', { class: 'sticky' }, pvEl, cur, h('div', { class: 'dim small' }, 'Textured boards and piece sets are open-source artwork from the lichess project; flat boards are plain CSS checkerboards. Saved in this browser.')), content));
}

const LOGO = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGw9IiNmZmYiIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48cGF0aCBzdHJva2UtbGluZWNhcD0iYnV0dCIgZD0iTTkgMzloMjd2LTNIOXptMy0zdi00aDIxdjR6bS0xLTIyVjloNHYyaDVWOWg1djJoNVY5aDR2NSIvPjxwYXRoIGQ9Im0zNCAxNC0zIDNIMTRsLTMtMyIvPjxwYXRoIHN0cm9rZS1saW5lY2FwPSJidXR0IiBzdHJva2UtbGluZWpvaW49Im1pdGVyIiBkPSJNMzEgMTd2MTIuNUgxNFYxNyIvPjxwYXRoIGQ9Im0zMSAyOS41IDEuNSAyLjVoLTIwbDEuNS0yLjUiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2UtbGluZWpvaW49Im1pdGVyIiBkPSJNMTEgMTRoMjMiLz48L2c+PC9zdmc+';
/* ============ shell: sidebar, command palette ============ */
function buildSidebar() {
  const side = $('#side'); side.replaceChildren();
  side.append(h('a', { class: 'brand', href: '#play', 'data-r': 'play' }, h('img', { src: LOGO, alt: '' }), h('div', {}, 'Rookery', h('small', {}, 'CHESS CLUB'))));
  side.append(h('button', { class: 'searchbtn', onclick: openPal }, ic('search'), 'Search…', h('kbd', {}, /Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K')));
  const nv = h('nav'); let g = null;
  for (const p of PAGES) {
    if (p.g !== g) { g = p.g; nv.append(h('div', { class: 'grp' }, g)); }
    const badge = p.r === 'boards' ? h('span', { class: 'badge' }, BOARDS.length + 1) : p.r === 'pieces' ? h('span', { class: 'badge' }, Object.keys(PIECE_SETS).length) : p.r === 'colors' ? h('span', { class: 'badge' }, SCHEMES.length) : p.r === 'watch' ? h('span', { class: 'badge', id: 'liveBadge', hidden: true }) : null;
    nv.append(h('a', { href: '#' + p.r, 'data-r': p.r, style: `--ic:${p.c}` }, ic(p.i), p.t, badge));
  }
  side.append(nv);
  side.append(h('div', { class: 'sfoot' }, h('div', { class: 'usercard', id: 'ucard', onclick: () => go('profile') }), h('div', { class: 'pill', id: 'netpill' })));
  side.addEventListener('click', (e) => { const a = e.target.closest('a[data-r]'); if (a) { e.preventDefault(); go(a.dataset.r); document.body.classList.remove('sbopen'); } });
  refreshSide();
}
function refreshSide() {
  const uc = $('#ucard'); if (!uc) return;
  const best = Object.entries(ME.ratings).sort((a, b) => b[1] - a[1])[0];
  uc.replaceChildren(myFrame(40), h('div', {}, h('div', { class: 'nmx' }, ME.name), h('div', { class: 'sub' }, `${best[0]} ${best[1]}`, h('span', { class: 'coins', style: 'margin-left:8px' }, `🪙 ${wallet().c.toLocaleString()}`))));
  const np = $('#netpill'); if (np) np.replaceChildren(h('span', { class: 'dot' + (netState === 'ok' ? ' ok' : '') }), netState === 'ok' ? (isCloud ? (peers.length ? `Online · ${peers.length} searching or playing` : 'Online') : `Online · ${peers.length + 1} here`) : netState === 'offline' ? 'Offline (solo modes only)' : 'Connecting…');
  const lb = $('#liveBadge'); if (lb) { const n = liveGames().length; lb.hidden = !n; lb.textContent = n + ' live'; lb.classList.add('hot'); }
}
function liveGames() { const s = new Set(); return peers.filter(p => p.game && !s.has(p.game.id) && s.add(p.game.id)).map(p => p.game); }

let palItems = [], palSel = 0;
function palAll() {
  const out = PAGES.map(p => ({ ty: 'Page', name: p.t, sub: p.d, kw: p.kw, icon: p.i, run: () => go(p.r) }));
  for (const b of [...BOARDS, { id: 'custom', name: 'Custom colours', l: S.custom[0], d: S.custom[1] }]) out.push({ ty: 'Board', name: b.name, sub: 'Board theme', b, run: () => { S.board = b.id; applyTheme(); toast('Board: ' + b.name); } });
  for (const sc of SCHEMES) out.push({ ty: 'Colours', name: sc[1], sub: 'Colour scheme', sc, run: () => { S.scheme = sc[0]; applyTheme(); toast('Colours: ' + sc[1]); } });
  for (const [id, n] of Object.entries(PIECE_SETS)) out.push({ ty: 'Pieces', name: n, sub: 'Piece set', id, run: () => { S.piece = id; applyTheme(); toast('Pieces: ' + n); } });
  return out;
}
function openPal() { $('#pal').hidden = false; $('#palIn').value = ''; renderPal(); $('#palIn').focus(); }
function closePal() { $('#pal').hidden = true; }
function renderPal() {
  const q = $('#palIn').value.trim().toLowerCase(); const all = palAll();
  let items = q ? all.filter(i => (i.name + ' ' + i.ty + ' ' + (i.kw || '')).toLowerCase().includes(q)) : all.filter(i => i.ty === 'Page');
  items.sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)));
  palItems = items.slice(0, 40); palSel = 0; drawPal();
}
function drawPal() {
  const L = $('#palList'); L.replaceChildren();
  if (!palItems.length) return L.append(h('div', { class: 'empty' }, h('b', {}, 'No matches'), 'Try “wood”, “marble”, “analysis”…'));
  palItems.forEach((it, i) => {
    let lead;
    if (it.icon) lead = h('div', { class: 'avatar', style: 'width:30px;height:30px;border-radius:8px' }, ic(it.icon));
    else if (it.sc) lead = h('div', { class: 'sw', style: `background:${it.sc[2]};display:grid;place-items:center;font:700 13px var(--font-display);color:${it.sc[4]};position:relative` }, 'Aa', h('i', { style: `position:absolute;left:4px;right:4px;bottom:3px;height:4px;border-radius:2px;background:${it.sc[3]}` }));
    else if (it.b) lead = h('div', { class: 'sw', style: `background:${boardBackground(it.b, S.custom)}` });
    else { lead = h('div', { class: 'pi' }); loadSet(it.id).then(() => { lead.style.backgroundImage = `url(${pieceUrl(it.id, 'wN')})`; }); }
    const row = h('div', { class: 'palitem' + (i === palSel ? ' sel' : ''), onclick: () => { closePal(); it.run(); }, onmousemove: () => { if (palSel !== i) { palSel = i; L.querySelectorAll('.palitem').forEach((e, j) => e.classList.toggle('sel', j === i)); } } },
      lead, h('div', {}, h('div', { style: 'font-weight:650' }, it.name), h('div', { class: 'dim small' }, it.sub)), h('span', { class: 'ty' }, it.ty));
    L.append(row);
  });
}
$('#palIn').addEventListener('input', renderPal);
$('#palIn').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { palSel = Math.min(palItems.length - 1, palSel + 1); } else if (e.key === 'ArrowUp') { palSel = Math.max(0, palSel - 1); }
  else if (e.key === 'Enter') { const it = palItems[palSel]; if (it) { closePal(); it.run(); } return; } else if (e.key === 'Escape') return closePal(); else return;
  e.preventDefault(); drawPal(); $('#palList').children[palSel]?.scrollIntoView({ block: 'nearest' });
});
$('#pal').addEventListener('mousedown', (e) => { if (e.target.id === 'pal') closePal(); });
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#pal').hidden ? openPal() : closePal(); }
  else if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && $('#pal').hidden) { e.preventDefault(); openPal(); }
  else if (e.key === 'Escape') { closePal(); $('#modal').hidden = true; document.body.classList.remove('sbopen'); }
});
$('#burger').onclick = () => document.body.classList.toggle('sbopen');
$('#scrim').onclick = () => document.body.classList.remove('sbopen');
$('#quickTheme').onclick = () => modal(h('div', {}, h('h2', { style: 'margin-bottom:14px' }, 'Quick theme'), themePanel()));

/* ============ boot ============ */
window.addEventListener('beforeunload', saveMe);
buildSidebar();
{ const p = ALIAS[location.hash.slice(1)] || location.hash.slice(1); go(PAGES.some(x => x.r === p) ? p : 'play', undefined, true); }

