// Interactive chessboard: click-to-move, drag-and-drop, animations, highlights, promotion picker.
const FILES = 'abcdefgh';
export class Board {
  constructor(el, opts = {}) {
    this.el = el; this.o = Object.assign({ orientation: 'w', coords: true, legal: () => [], onMove: () => false, canMove: () => false, onPromote: null }, opts);
    el.classList.add('board'); el.innerHTML = '';
    this.layer = document.createElement('div'); this.layer.className = 'layer'; el.appendChild(this.layer);
    this.pieces = new Map(); // square -> {el, key}
    this.sel = null; this.last = []; this.check = null; this.dests = []; this.premove = null; this.arrows = []; this.pre = []; this.badge = null;
    this.fen = null;
    this.drawCoords();
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (this.o.onCancel) this.o.onCancel(); });
  }
  drawCoords() {
    this.el.querySelectorAll('.coord').forEach(n => n.remove());
    if (!this.o.coords) return;
    const w = this.o.orientation === 'w';
    for (let i = 0; i < 8; i++) {
      const f = document.createElement('span'); f.className = 'coord file ' + (i % 2 === 0 ? 'on-dark' : 'on-light');
      f.textContent = FILES[w ? i : 7 - i]; f.style.left = i * 12.5 + '%'; this.el.appendChild(f);
      const r = document.createElement('span'); r.className = 'coord rank ' + (i % 2 === 0 ? 'on-light' : 'on-dark');
      r.textContent = w ? 8 - i : i + 1; r.style.top = i * 12.5 + '%'; this.el.appendChild(r);
    }
  }
  setCoords(v) { this.o.coords = v; this.drawCoords(); }
  sqPos(sq) { // percent position
    const f = FILES.indexOf(sq[0]), r = +sq[1] - 1; const w = this.o.orientation === 'w';
    return { x: (w ? f : 7 - f) * 100, y: (w ? 7 - r : r) * 100 };
  }
  place(el, sq) { const p = this.sqPos(sq); el.style.transform = `translate(${p.x}%,${p.y}%)`; }
  flip() { this.setOrientation(this.o.orientation === 'w' ? 'b' : 'w'); }
  setOrientation(o) {
    this.o.orientation = o; this.drawCoords();
    for (const [sq, p] of this.pieces) { p.el.classList.add('noanim'); this.place(p.el, sq); }
    requestAnimationFrame(() => this.pieces.forEach(p => p.el.classList.remove('noanim')));
    this.drawMarks();
  }
  // position: fen string
  setFen(fen, anim = true) {
    this.fen = fen;
    const rows = fen.split(' ')[0].split('/'); const next = new Map();
    rows.forEach((row, ri) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { next.set(FILES[f] + (8 - ri), (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase()); f++; } } });
    const free = []; // vanished pieces that may be reused for animation
    for (const [sq, p] of [...this.pieces]) {
      if (next.get(sq) === p.key) { next.delete(sq); continue; } // unchanged
      this.pieces.delete(sq); free.push({ sq, p });
    }
    // remaining `next` = squares needing a piece
    const need = [...next];
    const used = new Set();
    for (const [sq, key] of need) {
      let idx = -1, bestD = 99;
      if (anim) free.forEach((f, i) => { if (!used.has(i) && f.p.key === key) { const d = Math.abs(f.sq.charCodeAt(0) - sq.charCodeAt(0)) + Math.abs(f.sq[1] - sq[1]); if (d < bestD) { bestD = d; idx = i; } } });
      let p;
      if (idx >= 0) { used.add(idx); p = free[idx].p; }
      else { p = { key, el: this.mk(key) }; p.el.classList.add('noanim'); this.layer.appendChild(p.el); this.place(p.el, sq); requestAnimationFrame(() => requestAnimationFrame(() => p.el.classList.remove('noanim'))); }
      this.pieces.set(sq, p); this.place(p.el, sq);
    }
    free.forEach((f, i) => { if (!used.has(i)) f.p.el.remove(); });
    this.drawMarks();
  }
  mk(key) { const d = document.createElement('div'); d.className = 'piece ' + key; return d; }
  setLast(m) { this.last = m ? [m.from, m.to] : []; this.drawMarks(); }
  setCheck(sq) { this.check = sq; this.drawMarks(); }
  setBadge(bd) { this.badge = bd || null; this.drawMarks(); }
  setPremove(p) { this.pre = p || []; this.drawMarks(); }
  setArrows(a) { this.arrows = a || []; this.drawMarks(); }
  drawMarks() {
    this.el.querySelectorAll('.mark').forEach(n => n.remove());
    const add = (sq, cls) => { const d = document.createElement('div'); d.className = 'mark ' + cls; this.place(d, sq); this.el.insertBefore(d, this.layer); };
    this.last.forEach(s => add(s, 'last'));
    if (this.check) add(this.check, 'check');
    this.pre.forEach(s => add(s, 'pre'));
    if (this.badge) { const d = document.createElement('div'); d.className = 'mark badge'; this.place(d, this.badge.sq); const i = document.createElement('i'); i.textContent = this.badge.txt; i.style.background = this.badge.color; d.appendChild(i); this.el.appendChild(d); }
    if (this.sel) add(this.sel, 'sel');
    this.dests.forEach(s => add(s, this.pieces.has(s) ? 'cap' : 'dest'));
    if (this.arrows.length) {
      let svg = this.el.querySelector('svg.arrows'); if (svg) svg.remove();
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'arrows mark'); svg.setAttribute('viewBox', '0 0 800 800');
      svg.innerHTML = '<defs><marker id="ah" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4z" fill="#15781B"/></marker></defs>';
      for (const [a, b] of this.arrows) { const A = this.sqPos(a), B = this.sqPos(b);
        const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('x1', A.x + 50); l.setAttribute('y1', A.y + 50); l.setAttribute('x2', B.x + 50); l.setAttribute('y2', B.y + 50);
        l.setAttribute('stroke', '#15781B'); l.setAttribute('stroke-width', 14); l.setAttribute('opacity', .75); l.setAttribute('marker-end', 'url(#ah)'); svg.appendChild(l); }
      this.el.insertBefore(svg, this.layer);
    }
  }
  clearSel() { this.sel = null; this.dests = []; this.drawMarks(); }
  select(sq) { this.sel = sq; this.dests = this.o.legal(sq); this.drawMarks(); }
  squareAt(e) {
    const r = this.el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (x < 0 || x >= 1 || y < 0 || y >= 1) return null;
    const f = Math.floor(x * 8), rk = Math.floor(y * 8); const w = this.o.orientation === 'w';
    return FILES[w ? f : 7 - f] + (w ? 8 - rk : rk + 1);
  }
  down(e) {
    if (e.button !== 0) return;
    const sq = this.squareAt(e); if (!sq) return;
    if (document.querySelector('.promo')) return;
    const can = this.o.canMove(sq);
    if (this.sel && this.dests.includes(sq)) { this.tryMove(this.sel, sq); return; }
    if (this.pieces.has(sq) && can) {
      this.endDrag(); // a drag that never finished (touch cancelled, lost pointer) must not leave stale handlers or a lifted piece behind
      this.select(sq); const p = this.pieces.get(sq); const pe = p.el;
      let dragging = false; const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
      const rect = this.el.getBoundingClientRect(); const size = rect.width / 8;
      const mv = (ev) => {
        if (ev.pointerId !== undefined && pid !== undefined && ev.pointerId !== pid) return;
        if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
        if (!dragging) { dragging = true; pe.classList.add('drag', 'noanim'); }
        const x = ev.clientX - rect.left - size / 2, y = ev.clientY - rect.top - size / 2;
        pe.style.transform = `translate(${x / size * 100}%,${y / size * 100}%)`;
      };
      const drop = (ev, cancelled) => {
        this.endDrag();
        if (!dragging) return;
        pe.classList.remove('drag'); const to = cancelled ? null : this.squareAt(ev);
        this.place(pe, sq);
        requestAnimationFrame(() => pe.classList.remove('noanim'));
        if (to && to !== sq && this.dests.includes(to)) this.tryMove(sq, to);
        else if (to === sq || cancelled) {/* keep selection */}
        else this.clearSel();
      };
      const up = (ev) => { if (ev.pointerId !== undefined && pid !== undefined && ev.pointerId !== pid) return; drop(ev, false); };
      const cancel = (ev) => { if (ev.pointerId !== undefined && pid !== undefined && ev.pointerId !== pid) return; drop(ev, true); };
      this._drag = { mv, up, cancel, pe };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
      mv(e);
    } else this.clearSel();
  }
  endDrag() { // remove drag listeners and put a lifted piece back
    const d = this._drag; if (!d) return; this._drag = null;
    window.removeEventListener('pointermove', d.mv); window.removeEventListener('pointerup', d.up); window.removeEventListener('pointercancel', d.cancel);
    if (d.pe.classList.contains('drag')) { d.pe.classList.remove('drag'); for (const [sq, p] of this.pieces) if (p.el === d.pe) this.place(d.pe, sq); requestAnimationFrame(() => d.pe.classList.remove('noanim')); }
  }
  tryMove(from, to) {
    const isPawn = this.pieces.get(from) && this.pieces.get(from).key[1] === 'P';
    const promo = isPawn && (to[1] === '8' || to[1] === '1');
    const go = (pr) => { this.clearSel(); this.o.onMove(from, to, pr); };
    if (promo) {
      this.showPromo(from, to, this.pieces.get(from).key[0], go);
    } else go(null);
  }
  showPromo(from, to, color, cb) {
    const wrap = document.createElement('div'); wrap.className = 'promo';
    const p = this.sqPos(to); const down = p.y > 0; // if target at bottom, extend upward
    wrap.style.left = p.x / 8 + '%'; wrap.style.top = (down ? (p.y - 300) / 8 : p.y / 8) + '%';
    for (const t of ['Q', 'N', 'R', 'B']) { const b = document.createElement('div'); b.className = 'piece ' + color + t; b.dataset.p = t.toLowerCase(); wrap.appendChild(b); }
    if (down) wrap.style.flexDirection = 'column-reverse';
    this.el.appendChild(wrap);
    const cancel = () => { wrap.remove(); this.clearSel(); this.setFen(this.fen, false); };
    wrap.addEventListener('pointerdown', (e) => { e.stopPropagation(); const t = e.target.dataset.p; if (t) { wrap.remove(); cb(t); } else cancel(); });
    const bg = (e) => { if (!wrap.contains(e.target)) { document.removeEventListener('pointerdown', bg, true); if (wrap.isConnected) cancel(); } };
    setTimeout(() => document.addEventListener('pointerdown', bg, true), 0);
  }
}
