// Small alpha-beta engine (runs in a Web Worker) using chess.js for move generation.
import { Chess } from './vendor/chess.js';
const V = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PST = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};
function evaluate(ch) { // score from side-to-move perspective
  const b = ch.board(); let s = 0;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = b[r][f]; if (!p) continue;
    const v = V[p.type] + (p.color === 'w' ? PST[p.type][r * 8 + f] : PST[p.type][(7 - r) * 8 + f]);
    s += p.color === 'w' ? v : -v;
  }
  return ch.turn() === 'w' ? s : -s;
}
let deadline = 0, stop = false, nodes = 0;
function order(moves) {
  for (const m of moves) m._s = (m.captured ? 10 * V[m.captured] - V[m.piece] / 10 : 0) + (m.promotion ? 800 : 0) + (m.san.includes('+') ? 50 : 0);
  return moves.sort((a, b) => b._s - a._s);
}
function qs(ch, alpha, beta, d) {
  const stand = evaluate(ch);
  if (d <= 0 || stand >= beta) return Math.max(stand, Math.min(stand, beta));
  if (stand > alpha) alpha = stand;
  const ms = order(ch.moves({ verbose: true }).filter(m => m.captured));
  for (const m of ms) {
    ch.move(m); const sc = -qs(ch, -beta, -alpha, d - 1); ch.undo();
    if (sc >= beta) return beta; if (sc > alpha) alpha = sc;
  }
  return alpha;
}
function search(ch, depth, alpha, beta, ply) {
  if (stop || ((++nodes & 255) === 0 && Date.now() > deadline)) { stop = true; return 0; }
  if (ch.isCheckmate()) return -100000 + ply;
  if (ch.isDraw()) return 0;
  if (depth <= 0) return qs(ch, alpha, beta, 4);
  const ms = order(ch.moves({ verbose: true }));
  for (const m of ms) {
    ch.move(m); const sc = -search(ch, depth - 1, -beta, -alpha, ply + 1); ch.undo();
    if (stop) return 0;
    if (sc >= beta) return beta; if (sc > alpha) alpha = sc;
  }
  return alpha;
}
function think(fen, ms, maxDepth, noise) {
  const ch = new Chess(fen);
  const root = order(ch.moves({ verbose: true }));
  if (!root.length) return { move: null, score: ch.isCheckmate() ? -100000 : 0 };
  deadline = Date.now() + ms; stop = false; nodes = 0;
  let best = root[0], bestScore = 0, depthDone = 0;
  for (let d = 1; d <= maxDepth; d++) {
    let curBest = null, curScore = -Infinity, alpha = -Infinity; const scored = [];
    for (const m of root) {
      ch.move(m); const sc = -search(ch, d - 1, -Infinity, -alpha, 1); ch.undo();
      if (stop) break;
      scored.push([m, sc]);
      if (sc > curScore) { curScore = sc; curBest = m; alpha = Math.max(alpha, sc); }
    }
    if (stop && !(scored.length === root.length)) { if (curBest && scored.length > 0 && d === 1) { best = curBest; bestScore = curScore; } break; }
    best = curBest; bestScore = curScore; depthDone = d;
    root.sort((a, b) => (a === best ? -1 : b === best ? 1 : 0));
    if (noise) { // weaken: pick among near-best moves
      const pool = scored.filter(([, s]) => s >= curScore - noise);
      if (d === maxDepth || Date.now() > deadline) best = pool[Math.floor(Math.random() * pool.length)][0];
    }
    if (Math.abs(curScore) > 90000) break;
  }
  return { move: best, score: bestScore, depth: depthDone };
}
self.onmessage = (e) => {
  const { id, fen, ms, depth, noise } = e.data;
  const r = think(fen, ms, depth, noise || 0);
  self.postMessage({ id, from: r.move && r.move.from, to: r.move && r.move.to, promotion: r.move && r.move.promotion, san: r.move && r.move.san, score: r.score, depth: r.depth, turn: fen.split(' ')[1] });
};
