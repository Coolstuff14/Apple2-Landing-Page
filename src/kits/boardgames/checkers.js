// Checkers: American checkers / English draughts. Pure rules + AI (no DOM, no three.js).
//   8x8, play on the dark squares, 12 men a side, dark (side 0, the visitor) moves first.
//   Men step one square diagonally forward and capture forward only; kings step and capture one square in all four
//   diagonal directions (no flying kings). Captures are compulsory and a multi-jump must be finished, but any
//   capturing line may be chosen (no "most pieces" rule). A man that reaches the far row is crowned and its move
//   ends there, even if another jump would be possible. No legal move (no pieces, or all blocked) loses.
//   Draws: 40 moves each without a capture or a man move, or the same position three times.
// Squares are 0..63 = row * 8 + col, row 0 = the far side (the opponent's home row), row 7 = the visitor's.
// Names are algebraic: file a..h = col, rank 1..8 = 8 - row ('a1' is the visitor's left corner, a dark square).
import { search, WIN, rng32 } from './search.js';

export const kind = 'checkers', title = 'Checkers';
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
export const name = (sq) => 'abcdefgh'[sq & 7] + (8 - (sq >> 3));
export const square = (n) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]);
const sideOf = (v) => (v > 0 ? 0 : 1);

export function init() {
  const b = new Int8Array(64);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) & 1) b[r * 8 + c] = r < 3 ? -1 : r > 4 ? 1 : 0;
  const s = { b, turn: 0, quiet: 0, ply: 0, rep: [] }; s.rep = [posKey(s)]; return s;
}

// 'x' / 'X' = the visitor's man / king, 'o' / 'O' = the opponent's; eight rows from the far side, '/' between: "0:.o.o.o.o/..."
export function fromText(text) {
  const [t, rows] = text.split(':'), b = new Int8Array(64);
  rows.split('/').forEach((row, r) => { for (let c = 0; c < 8; c++) b[r * 8 + c] = { x: 1, X: 2, o: -1, O: -2 }[row[c]] || 0; });
  const s = { b, turn: Number(t), quiet: 0, ply: 0, rep: [] }; s.rep = [posKey(s)]; return s;
}
export function toText(s) {
  let out = s.turn + ':';
  for (let r = 0; r < 8; r++) { for (let c = 0; c < 8; c++) out += { 1: 'x', 2: 'X', '-1': 'o', '-2': 'O', 0: '.' }[s.b[r * 8 + c]]; if (r < 7) out += '/'; }
  return out;
}

function jumps(b, sq, v, path, caps, out, from) {
  const side = sideOf(v), king = v === 2 || v === -2, r = sq >> 3, c = sq & 7; let any = false;
  for (let d = 0; d < 4; d++) {
    const dr = DIRS[d][0], dc = DIRS[d][1];
    if (!king && dr !== (side === 0 ? -1 : 1)) continue;
    const r2 = r + 2 * dr, c2 = c + 2 * dc; if (r2 < 0 || r2 > 7 || c2 < 0 || c2 > 7) continue;
    const mid = (r + dr) * 8 + c + dc, to = r2 * 8 + c2, mv = b[mid];
    if (!mv || sideOf(mv) === side || b[to]) continue;
    any = true;
    b[mid] = 0; b[sq] = 0; b[to] = v; path.push(to); caps.push(mid);
    const crowned = !king && r2 === (side === 0 ? 0 : 7);
    if (crowned || !jumps(b, to, v, path, caps, out, from)) out.push({ from, to, path: path.slice(), caps: caps.slice(), key: name(from) + 'x' + path.map(name).join('x') });
    path.pop(); caps.pop(); b[to] = 0; b[sq] = v; b[mid] = mv;
  }
  return any;
}

export function legal(s) {
  const b = s.b, side = s.turn, out = [];
  for (let sq = 0; sq < 64; sq++) { const v = b[sq]; if (v && sideOf(v) === side) jumps(b, sq, v, [], [], out, sq); }
  if (out.length) return out;
  for (let sq = 0; sq < 64; sq++) {
    const v = b[sq]; if (!v || sideOf(v) !== side) continue;
    const king = v === 2 || v === -2, r = sq >> 3, c = sq & 7;
    for (let d = 0; d < 4; d++) {
      const dr = DIRS[d][0], dc = DIRS[d][1];
      if (!king && dr !== (side === 0 ? -1 : 1)) continue;
      const r2 = r + dr, c2 = c + dc; if (r2 < 0 || r2 > 7 || c2 < 0 || c2 > 7) continue;
      const to = r2 * 8 + c2; if (b[to]) continue;
      out.push({ from: sq, to, path: [to], caps: [], key: name(sq) + '-' + name(to) });
    }
  }
  return out;
}

function posKey(s) { return s.turn + String.fromCharCode.apply(null, Array.from(s.b, (v) => 77 + v)); }

function step(s, m) {
  const b = s.b.slice(); let v = b[m.from];
  const man = v === 1 || v === -1;
  b[m.from] = 0; for (const c of m.caps) b[c] = 0;
  if (man && (m.to >> 3) === (v > 0 ? 0 : 7)) v *= 2;
  b[m.to] = v;
  return { b, turn: 1 - s.turn, quiet: man || m.caps.length ? 0 : s.quiet + 1, ply: s.ply + 1, rep: s.rep };
}
export function apply(s, m) {
  const n = step(s, m);
  n.rep = n.quiet ? s.rep.concat(posKey(n)) : [posKey(n)];
  return n;
}

// -> { over, winner (0 | 1 | -1 for a draw | null), reason }
export function status(s, moves = legal(s)) {
  if (!moves.length) return { over: true, winner: 1 - s.turn, reason: s.b.some((v) => v && sideOf(v) === s.turn) ? 'blocked' : 'captured' };
  if (s.quiet >= 80) return { over: true, winner: -1, reason: '40 moves without progress' };
  const k = s.rep[s.rep.length - 1]; let n = 0; for (const r of s.rep) if (r === k) n++;
  if (n >= 3) return { over: true, winner: -1, reason: 'repetition' };
  return { over: false, winner: null, reason: '' };
}

// ---- AI
const Z = (() => { const r = rng32(8128), t = []; for (let i = 0; i < 64 * 5 + 1; i++) t.push([r() * 4294967296 | 0, r() * 4294967296 | 0]); return t; })();
function hash(s) {
  let a = s.turn ? Z[320][0] : 0, c = s.turn ? Z[320][1] : 0;
  const b = s.b;
  for (let i = 0; i < 64; i++) if (b[i]) { const z = Z[i * 5 + b[i] + 2]; a ^= z[0]; c ^= z[1]; }
  return (a >>> 0) * 2097152 + (c >>> 11);
}
function evaluate(s) {
  const b = s.b; let sc = 0, n0 = 0, n1 = 0, k0 = 0, k1 = 0;
  for (let sq = 0; sq < 64; sq++) {
    const v = b[sq]; if (!v) continue;
    const r = sq >> 3, c = sq & 7, mid = (c > 1 && c < 6 && r > 1 && r < 6) ? 4 : 0;
    if (v === 1) { n0++; sc += 100 + (7 - r) * 4 + mid + (r === 7 ? 9 : 0) + (c === 0 || c === 7 ? -3 : 0); }
    else if (v === -1) { n1++; sc -= 100 + r * 4 + mid + (r === 0 ? 9 : 0) + (c === 0 || c === 7 ? -3 : 0); }
    else if (v === 2) { n0++; k0++; sc += 165 + mid * 2; }
    else { n1++; k1++; sc -= 165 + mid * 2; }
  }
  if (n0 !== n1) sc += (n0 - n1) * 240 / (n0 + n1);          // ahead: trading down is good
  if (n0 + n1 <= 8 && k0 + k1 > 0 && n0 !== n1) {             // endings: the stronger side closes in on the weaker one's pieces
    const strong = n0 > n1 ? 0 : 1; let d = 0, cnt = 0;
    for (let a = 0; a < 64; a++) { const va = b[a]; if (!va || sideOf(va) !== strong) continue;
      for (let e = 0; e < 64; e++) { const ve = b[e]; if (!ve || sideOf(ve) === strong) continue; d += Math.max(Math.abs((a >> 3) - (e >> 3)), Math.abs((a & 7) - (e & 7))); cnt++; } }
    if (cnt) sc += (strong === 0 ? 1 : -1) * (14 - 3 * d / cnt);
  }
  return s.turn === 0 ? sc : -sc;
}
const G = {
  moves: legal, apply: step, hash, evaluate,
  end: (s, moves) => (!moves.length ? -WIN : s.quiet >= 80 ? 0 : null),
  rank: (s, m) => m.caps.length * 10 + (Math.abs(s.b[m.from]) === 1 ? ((m.to >> 3) === 0 || (m.to >> 3) === 7 ? 6 : 1) : 0),
  loud: () => [],
  forced: (s, moves) => moves.length > 0 && moves[0].caps.length > 0,      // an exchange in progress is played out
};

// level 0 easy, 1 medium, 2 hard. -> { move, depth, nodes, ms }
export function choose(s, level = 1, { seed = 1, timeMs } = {}) {
  const rnd = rng32(seed), moves = legal(s);
  if (!moves.length) return { move: null };
  if (level <= 0) {
    if (rnd() < 0.2) return { move: moves[Math.floor(rnd() * moves.length)], depth: 0, nodes: 0, ms: 0 };
    return search(G, s, { maxDepth: 1, noise: 70, rnd, maxQ: 0 });
  }
  if (level === 1) return search(G, s, { maxDepth: 4, noise: 10, rnd, timeMs: timeMs ?? 600 });
  return search(G, s, { maxDepth: 30, timeMs: timeMs ?? 700 });
}

export function perft(s, d) { if (!d) return 1; let n = 0; for (const m of legal(s)) n += perft(step(s, m), d - 1); return n; }
export const show = (s) => toText(s).slice(2);
export default { kind, title, init, legal, apply, status, choose, fromText, toText, show, name, square, perft };
