// Opening book built from the lichess chess-openings database (CC0): ~3,860 named lines with ECO codes.
import { Chess } from './vendor/chess.js';
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');
let IDX = null, P = null;
export const bookReady = () => !!IDX;
export function loadBook() {
  return P || (P = fetch('openings.json').then(r => r.json()).then(async (list) => {
    const ch = new Chess(), START = ch.fen(), fenOf = new Map([['', START]]);
    const pos = new Map(), book = new Set([epd(START)]), next = new Map();
    let n = 0;
    for (const [eco, name, mv] of list) {
      const sans = mv.split(' '); let key = '', fen = START, ok = true;
      for (let i = 0; i < sans.length; i++) {
        const nk = key ? key + ' ' + sans[i] : sans[i]; let nf = fenOf.get(nk);
        if (!nf) { ch.load(fen); try { ch.move(sans[i]); nf = ch.fen(); } catch { ok = false; break; } fenOf.set(nk, nf); }
        const a = epd(fen); let m = next.get(a); if (!m) next.set(a, m = new Map());
        if (!m.has(sans[i] + '|' + nk)) { m.set(sans[i] + '|' + nk, 1); }
        book.add(epd(nf)); key = nk; fen = nf;
      }
      if (ok && !pos.has(epd(fen))) pos.set(epd(fen), { eco, name, len: sans.length });
      if (++n % 500 === 0) await new Promise(r => setTimeout(r, 0));
    }
    // collapse next: epd -> Map(san -> count of openings through that move)
    for (const [k, m] of next) { const c = new Map(); for (const key of m.keys()) { const san = key.split('|')[0]; c.set(san, (c.get(san) || 0) + 1); } next.set(k, c); }
    return IDX = { list, pos, book, next };
  }));
}
export const inBook = (fen) => IDX.book.has(epd(fen));
export const nameAt = (fen) => IDX.pos.get(epd(fen)) || null;
export function bookMoves(fen) { const m = IDX.next.get(epd(fen)); return m ? [...m].map(([san, n]) => ({ san, n })).sort((a, b) => b.n - a.n) : []; }
// For a move list: deepest named opening reached while still in book, and how many plies were in book (contiguous).
export function lookupOpening(sans) {
  const c = new Chess(); let opening = null, bookPlies = 0, inb = true;
  const r0 = IDX.pos.get(epd(c.fen())); if (r0) opening = r0;
  for (let i = 0; i < sans.length; i++) {
    try { c.move(sans[i]); } catch { break; }
    const e = epd(c.fen());
    if (inb && IDX.book.has(e)) bookPlies = i + 1; else inb = false;
    const o = IDX.pos.get(e); if (o && inb) opening = { ...o, ply: i + 1 };
  }
  return { opening, bookPlies };
}
