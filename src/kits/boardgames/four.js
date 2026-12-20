// Four in a Row: 7 columns x 6 rows, discs drop to the lowest free cell of a column; four of one colour in a line
// (across, up or diagonal) wins; a full grid without one is a draw. Side 0 (the visitor) moves first.
// Pure rules + AI. Cells are row * 7 + col, row 0 = bottom. Moves are named by column: '1'..'7', left to right.
import { search, WIN, rng32 } from './search.js';

export const kind = 'four', title = 'Four in a Row';
const COLS = 7, ROWS = 6, ORDER = [3, 2, 4, 1, 5, 0, 6];
const LINES = [];                       // all 69 lines of four
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  const r3 = r + 3 * dr, c3 = c + 3 * dc; if (r3 >= ROWS || c3 < 0 || c3 >= COLS) continue;
  LINES.push([0, 1, 2, 3].map((i) => (r + i * dr) * COLS + c + i * dc));
}
const Z = (() => { const r = rng32(4242), t = []; for (let i = 0; i < 84; i++) t.push([r() * 4294967296 | 0, r() * 4294967296 | 0]); return t; })();

export function init() { return { b: new Int8Array(42), h: new Int8Array(7), turn: 0, ply: 0, last: -1, won: false, k1: 0, k2: 0, seq: '' }; }
export function legal(s) {
  const out = []; if (s.won) return out;
  for (const c of ORDER) if (s.h[c] < ROWS) out.push({ col: c, key: String(c + 1) });
  return out;
}
function lineThrough(b, cell) {         // the winning four through a cell, or null
  const v = b[cell], r0 = (cell / COLS) | 0, c0 = cell % COLS;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const run = [cell];
    for (const sgn of [1, -1]) for (let i = 1; i < 4; i++) { const r = r0 + sgn * i * dr, c = c0 + sgn * i * dc; if (r < 0 || r >= ROWS || c < 0 || c >= COLS || b[r * COLS + c] !== v) break; run.push(r * COLS + c); }
    if (run.length >= 4) return run.sort((a, z) => a - z);
  }
  return null;
}
function step(s, m, track) {
  const b = s.b.slice(), h = s.h.slice(), cell = h[m.col] * COLS + m.col, z = Z[cell * 2 + s.turn];
  b[cell] = s.turn + 1; h[m.col]++;
  return { b, h, turn: 1 - s.turn, ply: s.ply + 1, last: cell, won: !!lineThrough(b, cell), k1: s.k1 ^ z[0], k2: s.k2 ^ z[1], seq: track ? s.seq + (m.col + 1) : '' };
}
export const apply = (s, m) => step(s, m, true);
export function status(s) {
  if (s.won) return { over: true, winner: 1 - s.turn, reason: 'four in a row', line: lineThrough(s.b, s.last) };
  if (s.ply >= 42) return { over: true, winner: -1, reason: 'the grid is full' };
  return { over: false, winner: null, reason: '' };
}
// A position as the columns played so far, e.g. '4455' (the visitor first).
export function fromText(text) { let s = init(); for (const ch of text) s = apply(s, { col: Number(ch) - 1 }); return s; }
export const toText = (s) => s.seq;
export function show(s) {               // rows from the top: 'x' the visitor, 'o' the opponent
  let out = '';
  for (let r = ROWS - 1; r >= 0; r--) { for (let c = 0; c < COLS; c++) out += '.xo'[s.b[r * COLS + c]]; if (r) out += '/'; }
  return out;
}

// ---- AI
const W3 = [0, 1, 5, 22];
function evaluate(s) {
  const b = s.b, me = s.turn + 1; let sc = 0;
  for (let i = 0; i < LINES.length; i++) {
    const l = LINES[i]; let a = 0, o = 0;
    for (let k = 0; k < 4; k++) { const v = b[l[k]]; if (v === me) a++; else if (v) o++; }
    if (a && !o) sc += W3[a]; else if (o && !a) sc -= W3[o];
  }
  for (let r = 0; r < s.h[3]; r++) sc += b[r * COLS + 3] === me ? 3 : -3;
  return sc;
}
const G = {
  moves: legal, apply: (s, m) => step(s, m, false), evaluate,
  end: (s, moves) => (s.won ? -WIN : moves.length ? null : 0),
  hash: (s) => (s.k1 >>> 0) * 2097152 + (s.k2 >>> 11),
  rank: (s, m) => 3 - Math.abs(m.col - 3),
};
export function choose(s, level = 1, { seed = 1, timeMs } = {}) {
  const rnd = rng32(seed), moves = legal(s);
  if (!moves.length) return { move: null };
  if (level <= 0) {
    if (rnd() < 0.3) return { move: moves[Math.floor(rnd() * moves.length)], depth: 0, nodes: 0, ms: 0 };
    return search(G, s, { maxDepth: 2, noise: 6, rnd, timeMs: timeMs ?? 300 });
  }
  if (level === 1) return search(G, s, { maxDepth: 5, noise: 2, rnd, timeMs: timeMs ?? 500 });
  return search(G, s, { maxDepth: 42, timeMs: timeMs ?? 800 });
}
export function perft(s, d) { if (!d) return 1; let n = 0; for (const m of legal(s)) n += perft(step(s, m, false), d - 1); return n; }
export default { kind, title, init, legal, apply, status, choose, fromText, toText, show, perft };
