// Thin UCI wrapper around Stockfish 19 (lite, single-threaded WASM build by Chess.com's Stockfish.js).
export class Stockfish {
  constructor() { this.w = null; this.name = ''; this.queue = Promise.resolve(); this.hook = null; }
  init() {
    if (this._ready) return this._ready;
    return this._ready = new Promise((res, rej) => {
      let w; try { w = new Worker('stockfish/stockfish-19-lite-single.js'); } catch (e) { return rej(e); }
      this.w = w; const t = setTimeout(() => rej(new Error('Stockfish start timed out')), 25000);
      w.onerror = (e) => { clearTimeout(t); rej(new Error('Stockfish worker failed')); };
      w.onmessage = (e) => {
        const line = String(e.data);
        if (line.startsWith('id name')) this.name = line.slice(8).trim();
        if (line === 'uciok') w.postMessage('isready');
        else if (line === 'readyok' && !this.ok) { this.ok = true; clearTimeout(t); res(this); }
        if (this.hook) this.hook(line);
      };
      w.postMessage('uci');
    });
  }
  send(c) { this.w.postMessage(c); }
  // opts: {elo, skill, depth, movetime}. Resolves {move, cp, mate, depth, pv} with score from the side to move.
  go(fen, o = {}) {
    const run = () => new Promise((res) => {
      const info = {}; const lines = []; let done = false;
      const fin = (move) => { if (done) return; done = true; this.hook = null; clearTimeout(guard); res({ move, ...info, lines }); };
      const guard = setTimeout(() => { this.send('stop'); setTimeout(() => fin(info.pv && info.pv[0]), 1500); }, (o.movetime || 1000) + 6000);
      this.hook = (line) => {
        if (line.startsWith('info') && line.includes(' score ')) {
          const d = line.match(/ depth (\d+)/), cp = line.match(/ score cp (-?\d+)/), mt = line.match(/ score mate (-?\d+)/), pv = line.match(/ pv (.+)$/), mp = line.match(/ multipv (\d+)/);
          const k = (mp ? +mp[1] : 1) - 1; const L = lines[k] || (lines[k] = {});
          if (d) L.depth = +d[1]; if (cp) { L.cp = +cp[1]; L.mate = null; } if (mt) { L.mate = +mt[1]; L.cp = null; } if (pv) L.pv = pv[1].split(' ');
          if (k === 0) { if (d) info.depth = +d[1]; if (cp) { info.cp = +cp[1]; info.mate = null; } if (mt) { info.mate = +mt[1]; info.cp = null; } if (pv) info.pv = pv[1].split(' '); }
        } else if (line.startsWith('bestmove')) { const m = line.split(' ')[1]; fin(m && m !== '(none)' ? m : null); }
      };
      if (o.elo && o.elo < 3190) { this.send('setoption name UCI_LimitStrength value true'); this.send('setoption name UCI_Elo value ' + Math.max(1320, Math.min(3190, o.elo))); }
      else this.send('setoption name UCI_LimitStrength value false');
      this.send('setoption name Skill Level value ' + (o.skill ?? 20));
      this.send('setoption name MultiPV value ' + (o.multipv || 1));
      this.send('position fen ' + fen);
      this.send('go ' + (o.depth ? `depth ${o.depth} ` : '') + `movetime ${o.movetime || 1000}`);
    });
    return this.queue = this.queue.then(run, run);
  }
  stop() { try { this.send('stop'); } catch {} }
}
