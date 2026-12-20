// Chess: the standard rules. Pure rules + AI (no DOM, no three.js).
//   Castling (both sides; not out of, through or into check), en passant, promotion to queen / rook / bishop / knight,
//   check, checkmate, stalemate; draws by the 50-move rule, threefold repetition and insufficient material.
// Side 0 = White (the visitor, moves first), side 1 = Black. Squares are 0..63 = row * 8 + col with row 0 = rank 8, so
// 'a8' = 0 and 'h1' = 63. Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; White positive, Black negative.
// Positions are read and written as FEN. Moves are named 'e2e4', promotions 'e7e8q'.
import { search, WIN, rng32 } from './search.js';

export const kind = 'chess', title = 'Chess';
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LET = '.pnbrqk';
export const name = (sq) => 'abcdefgh'[sq & 7] + (8 - (sq >> 3));
export const square = (n) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]);
const N_D = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const K_D = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const B_D = [[-1, -1], [-1, 1], [1, -1], [1, 1]], R_D = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const EP = 1, CK = 2, CQ = 3, DBL = 4;

export function fromText(fen) {
  const [rows, turn, cas, ep, half, full] = fen.trim().split(/\s+/), b = new Int8Array(64), k = [-1, -1];
  rows.split('/').forEach((row, r) => { let c = 0; for (const ch of row) {
    if (ch >= '1' && ch <= '8') { c += Number(ch); continue; }
    const t = LET.indexOf(ch.toLowerCase()), white = ch !== ch.toLowerCase(); b[r * 8 + c] = white ? t : -t; if (t === 6) k[white ? 0 : 1] = r * 8 + c; c++;
  } });
  let castle = 0; for (const ch of cas || '-') castle |= { K: 1, Q: 2, k: 4, q: 8 }[ch] || 0;
  const s = { b, turn: turn === 'b' ? 1 : 0, castle, ep: ep && ep !== '-' ? square(ep) : -1, half: Number(half) || 0, ply: ((Number(full) || 1) - 1) * 2 + (turn === 'b' ? 1 : 0), k, rep: [] };
  s.rep = [posKey(s)]; return s;
}
export const init = () => fromText(START);
function rowsText(s, expand) {
  let out = '';
  for (let r = 0; r < 8; r++) {
    let gap = 0;
    for (let c = 0; c < 8; c++) { const v = s.b[r * 8 + c];
      if (!v) { if (expand) out += '.'; else gap++; continue; }
      if (gap) { out += gap; gap = 0; } out += v > 0 ? LET[v].toUpperCase() : LET[-v]; }
    if (gap) out += gap; if (r < 7) out += '/';
  }
  return out;
}
export function toText(s) {
  const cas = (s.castle & 1 ? 'K' : '') + (s.castle & 2 ? 'Q' : '') + (s.castle & 4 ? 'k' : '') + (s.castle & 8 ? 'q' : '');
  return `${rowsText(s, false)} ${s.turn ? 'b' : 'w'} ${cas || '-'} ${s.ep >= 0 ? name(s.ep) : '-'} ${s.half} ${(s.ply >> 1) + 1}`;
}
export const show = (s) => rowsText(s, true);
function posKey(s) { return String.fromCharCode.apply(null, Array.from(s.b, (v) => 77 + v)) + s.turn + s.castle + (s.ep >= 0 ? s.ep : ''); }

// Is `sq` attacked by side `by`?
function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7, sg = by === 0 ? 1 : -1;
  const pr = r + (by === 0 ? 1 : -1);                        // a pawn of `by` attacks from one row behind (its own side)
  if (pr >= 0 && pr < 8) { if (c > 0 && b[pr * 8 + c - 1] === sg) return true; if (c < 7 && b[pr * 8 + c + 1] === sg) return true; }
  for (let i = 0; i < 8; i++) { const r2 = r + N_D[i][0], c2 = c + N_D[i][1]; if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8 && b[r2 * 8 + c2] === 2 * sg) return true; }
  for (let i = 0; i < 8; i++) { const r2 = r + K_D[i][0], c2 = c + K_D[i][1]; if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8 && b[r2 * 8 + c2] === 6 * sg) return true; }
  for (let i = 0; i < 4; i++) {
    let r2 = r + B_D[i][0], c2 = c + B_D[i][1];
    while (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8) { const v = b[r2 * 8 + c2]; if (v) { if (v === 3 * sg || v === 5 * sg) return true; break; } r2 += B_D[i][0]; c2 += B_D[i][1]; }
    r2 = r + R_D[i][0]; c2 = c + R_D[i][1];
    while (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8) { const v = b[r2 * 8 + c2]; if (v) { if (v === 4 * sg || v === 5 * sg) return true; break; } r2 += R_D[i][0]; c2 += R_D[i][1]; }
  }
  return false;
}
export const inCheck = (s) => attacked(s.b, s.k[s.turn], 1 - s.turn);

const mk = (from, to, promo, flag, cap) => ({ from, to, promo, flag, cap, key: name(from) + name(to) + (promo ? LET[promo] : '') });
function pseudo(s) {
  const b = s.b, side = s.turn, sg = side === 0 ? 1 : -1, out = [];
  for (let sq = 0; sq < 64; sq++) {
    const v = b[sq]; if (!v || (v > 0) !== (side === 0)) continue;
    const t = v * sg, r = sq >> 3, c = sq & 7;
    if (t === 1) {
      const dr = side === 0 ? -1 : 1, r2 = r + dr, last = side === 0 ? 0 : 7;
      if (r2 < 0 || r2 > 7) continue;
      const push = (to, flag, cap) => { if (r2 === last) for (const p of [5, 2, 4, 3]) out.push(mk(sq, to, p, flag, cap)); else out.push(mk(sq, to, 0, flag, cap)); };
      if (!b[r2 * 8 + c]) { push(r2 * 8 + c, 0, 0); if (r === (side === 0 ? 6 : 1) && !b[(r + 2 * dr) * 8 + c]) out.push(mk(sq, (r + 2 * dr) * 8 + c, 0, DBL, 0)); }
      for (const dc of [-1, 1]) { const c2 = c + dc; if (c2 < 0 || c2 > 7) continue; const to = r2 * 8 + c2, x = b[to];
        if (x && (x > 0) !== (side === 0)) push(to, 0, Math.abs(x)); else if (to === s.ep) out.push(mk(sq, to, 0, EP, 1)); }
    } else if (t === 2 || t === 6) {
      const D = t === 2 ? N_D : K_D;
      for (let i = 0; i < 8; i++) { const r2 = r + D[i][0], c2 = c + D[i][1]; if (r2 < 0 || r2 > 7 || c2 < 0 || c2 > 7) continue;
        const to = r2 * 8 + c2, x = b[to]; if (!x || (x > 0) !== (side === 0)) out.push(mk(sq, to, 0, 0, Math.abs(x))); }
      if (t === 6) {
        const home = side === 0 ? 60 : 4, opp = 1 - side;
        if (sq === home && s.castle & (side === 0 ? 3 : 12) && !attacked(b, home, opp)) {
          if (s.castle & (side === 0 ? 1 : 4) && b[home + 3] === 4 * sg && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, opp) && !attacked(b, home + 2, opp)) out.push(mk(sq, home + 2, 0, CK, 0));
          if (s.castle & (side === 0 ? 2 : 8) && b[home - 4] === 4 * sg && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, opp) && !attacked(b, home - 2, opp)) out.push(mk(sq, home - 2, 0, CQ, 0));
        }
      }
    } else {
      for (let i = 0; i < 4; i++) for (let pass = 0; pass < 2; pass++) {
        if ((pass === 0 && t === 4) || (pass === 1 && t === 3)) continue;
        const d = pass === 0 ? B_D[i] : R_D[i]; let r2 = r + d[0], c2 = c + d[1];
        while (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8) { const to = r2 * 8 + c2, x = b[to];
          if (!x) out.push(mk(sq, to, 0, 0, 0)); else { if ((x > 0) !== (side === 0)) out.push(mk(sq, to, 0, 0, Math.abs(x))); break; }
          r2 += d[0]; c2 += d[1]; }
      }
    }
  }
  return out;
}
export function legal(s) {
  const b = s.b, side = s.turn, opp = 1 - side, out = [];
  for (const m of pseudo(s)) {               // make the move on the board, look at the king, take it back
    const v = b[m.from], x = b[m.to], epSq = m.flag === EP ? m.to + (side === 0 ? 8 : -8) : -1, epV = epSq >= 0 ? b[epSq] : 0;
    b[m.to] = v; b[m.from] = 0; if (epSq >= 0) b[epSq] = 0;
    const ok = !attacked(b, v === 6 || v === -6 ? m.to : s.k[side], opp);
    b[m.from] = v; b[m.to] = x; if (epSq >= 0) b[epSq] = epV;
    if (ok) out.push(m);
  }
  return out;
}
const RIGHTS = new Uint8Array(64).fill(15); RIGHTS[60] = 12; RIGHTS[63] = 14; RIGHTS[56] = 13; RIGHTS[4] = 3; RIGHTS[7] = 11; RIGHTS[0] = 7;
function step(s, m) {
  const b = s.b.slice(), side = s.turn, v = b[m.from], t = Math.abs(v), k = [s.k[0], s.k[1]];
  const capture = b[m.to] !== 0 || m.flag === EP;
  b[m.to] = m.promo ? (side === 0 ? m.promo : -m.promo) : v; b[m.from] = 0;
  if (m.flag === EP) b[m.to + (side === 0 ? 8 : -8)] = 0;
  else if (m.flag === CK) { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = 0; }
  else if (m.flag === CQ) { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = 0; }
  if (t === 6) k[side] = m.to;
  return { b, turn: 1 - side, castle: s.castle & RIGHTS[m.from] & RIGHTS[m.to], ep: m.flag === DBL ? (m.from + m.to) >> 1 : -1,
    half: t === 1 || capture ? 0 : s.half + 1, ply: s.ply + 1, k, rep: s.rep };
}
export function apply(s, m) {
  const n = step(s, m);
  n.rep = n.half ? s.rep.concat(posKey(n)) : [posKey(n)];
  return n;
}
function bare(s) {                           // neither side can possibly mate: K v K, K + one minor v K, bishops all on one colour
  let minors = 0, light = 0, dark = 0;
  for (let i = 0; i < 64; i++) { const t = Math.abs(s.b[i]); if (!t || t === 6) continue; if (t !== 2 && t !== 3) return false; minors++; if (t === 3) { if (((i >> 3) + i) & 1) dark++; else light++; } }
  return minors <= 1 || (minors === light) || (minors === dark);
}
// -> { over, winner (0 | 1 | -1 draw | null), reason, note / wait ('Check' while the side to move is in check) }
export function status(s, moves = legal(s)) {
  const chk = inCheck(s);
  if (!moves.length) return chk ? { over: true, winner: 1 - s.turn, reason: 'checkmate' } : { over: true, winner: -1, reason: 'stalemate' };
  if (s.half >= 100) return { over: true, winner: -1, reason: 'fifty moves without a capture or pawn move' };
  const k = s.rep[s.rep.length - 1]; let n = 0; for (const r of s.rep) if (r === k) n++;
  if (n >= 3) return { over: true, winner: -1, reason: 'threefold repetition' };
  if (bare(s)) return { over: true, winner: -1, reason: 'not enough pieces to mate' };
  return { over: false, winner: null, reason: '', note: chk ? 'Check' : '', wait: chk ? 'Check' : '' };
}

// ---- AI: material + piece-square tables (the well-known "simplified evaluation"), captures searched to quiet
const VAL = [0, 100, 320, 330, 500, 900, 0];
const PST = [null,
  [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
];
const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
function evaluate(s) {
  const b = s.b; let sc = 0, big0 = 0, big1 = 0;
  for (let i = 0; i < 64; i++) { const v = b[i]; if (v > 1 && v < 6) big0 += VAL[v]; else if (v < -1 && v > -6) big1 += VAL[-v]; }
  const end = big0 + big1 <= 2600;
  for (let i = 0; i < 64; i++) {
    const v = b[i]; if (!v) continue;
    if (v > 0) sc += VAL[v] + (v === 6 && end ? KING_END[i] : PST[v][i]);
    else sc -= VAL[-v] + (v === -6 && end ? KING_END[i ^ 56] : PST[-v][i ^ 56]);
  }
  if (end && big0 !== big1) {                 // the stronger side walks its king up to the other one
    const d = Math.max(Math.abs((s.k[0] >> 3) - (s.k[1] >> 3)), Math.abs((s.k[0] & 7) - (s.k[1] & 7)));
    sc += (big0 > big1 ? 1 : -1) * (7 - d) * 6;
  }
  return s.turn === 0 ? sc : -sc;
}
const G = {
  moves: legal, apply: step, evaluate,
  end: (s, moves) => (!moves.length ? (inCheck(s) ? -WIN : 0) : s.half >= 100 ? 0 : null),
  rank: (s, m) => (m.cap ? 1000 + VAL[m.cap] * 10 - VAL[Math.abs(s.b[m.from])] : 0) + (m.promo ? 800 + VAL[m.promo] : 0) + (m.flag === CK || m.flag === CQ ? 50 : 0),
  loud: (s, moves) => moves.filter((m) => m.cap || m.promo === 5),
  forced: (s) => inCheck(s),
};
// level 0 easy (one ply, noisy, no look at recaptures), 1 medium (two plies + captures), 2 hard (as deep as ~0.9 s allows)
export function choose(s, level = 1, { seed = 1, timeMs } = {}) {
  const rnd = rng32(seed), moves = legal(s);
  if (!moves.length) return { move: null };
  if (level <= 0) {
    if (rnd() < 0.12) return { move: moves[Math.floor(rnd() * moves.length)], depth: 0, nodes: 0, ms: 0 };
    return search(G, s, { maxDepth: 1, noise: 90, rnd, maxQ: 0, timeMs: timeMs ?? 300 });
  }
  if (level === 1) return search(G, s, { maxDepth: 2, noise: 12, rnd, maxQ: 6, timeMs: timeMs ?? 700 });
  return search(G, s, { maxDepth: 6, maxQ: 8, timeMs: timeMs ?? 900 });
}
export function perft(s, d) { if (!d) return 1; const moves = legal(s); if (d === 1) return moves.length; let n = 0; for (const m of moves) n += perft(step(s, m), d - 1); return n; }
export default { kind, title, init, legal, apply, status, choose, fromText, toText, show, name, square, perft, inCheck, START };
