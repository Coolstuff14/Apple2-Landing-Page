// Shared search for the two-player games (checkers, four in a row, chess): negamax with alpha-beta, iterative
// deepening, a transposition table and a time cap. Pure: no DOM, no three.js; runs in the worker and in node.
//
// A game hands in `G`:
//   moves(s) -> legal moves            apply(s, m) -> next state (must not change s)
//   end(s, moves) -> null while the game goes on, else the result for the side to move: -WIN (lost), 0 (draw), WIN
//   evaluate(s) -> heuristic for the side to move, well inside +-WIN
//   hash(s) -> number (optional: enables the transposition table)
//   rank(s, m) -> number (optional: higher is searched first)
//   loud(s, moves) -> moves worth following past the horizon (optional: enables quiescence)
//   forced(s, moves) -> true when the side to move may not "stand pat" (in check, forced capture)

export const WIN = 100000;
const TIMEOUT = { timeout: true };
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function rng32(seed) {            // mulberry32: () -> [0, 1)
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// -> { move, score, depth, nodes, ms }.  `noise` > 0 scores every root move exactly and adds rnd() * noise to each.
export function search(G, root, { maxDepth = 64, timeMs = Infinity, noise = 0, rnd = Math.random, maxQ = 8 } = {}) {
  const t0 = clock(), deadline = t0 + timeMs, mask = timeMs <= 20 ? 15 : 1023;      // how often the clock is read: a short slice looks often
  const tt = G.hash ? new Map() : null;
  let nodes = 0;
  const adj = (e, ply) => (e <= -WIN ? -WIN + ply : e >= WIN ? WIN - ply : e);
  const sortBy = (s, moves, first) => {
    if (moves.length < 2) return moves;
    const sc = moves.map((m, i) => (i === first ? Infinity : G.rank ? G.rank(s, m) : 0));
    return moves.map((m, i) => i).sort((a, b) => sc[b] - sc[a] || a - b);
  };
  function quiesce(s, moves, alpha, beta, ply, qd) {
    const must = G.forced ? G.forced(s, moves) : false;
    if (!must) { const stand = G.evaluate(s); if (stand >= beta || qd <= 0) return stand; if (stand > alpha) alpha = stand; } else if (qd <= -4) return G.evaluate(s);
    const list = must ? moves : G.loud(s, moves);
    const order = G.rank && list.length > 1 ? list.slice().sort((a, b) => G.rank(s, b) - G.rank(s, a)) : list;
    for (const m of order) {
      if ((++nodes & mask) === 0 && clock() > deadline) throw TIMEOUT;
      const s2 = G.apply(s, m), m2 = G.moves(s2), e = G.end(s2, m2);
      const v = -(e !== null ? adj(e, ply + 1) : quiesce(s2, m2, -beta, -alpha, ply + 1, qd - 1));
      if (v > alpha) { alpha = v; if (alpha >= beta) break; }
    }
    return alpha;
  }
  function nega(s, depth, alpha, beta, ply) {
    if ((++nodes & mask) === 0 && clock() > deadline) throw TIMEOUT;
    const moves = G.moves(s), e = G.end(s, moves);
    if (e !== null) return adj(e, ply);
    if (depth <= 0) return G.loud ? quiesce(s, moves, alpha, beta, ply, maxQ) : G.evaluate(s);
    const a0 = alpha; let key, hit, first = -1;
    if (tt) {
      key = G.hash(s); hit = tt.get(key);
      if (hit) {
        if (hit.d >= depth) {
          if (hit.f === 0) return hit.v;
          if (hit.f < 0 && hit.v <= alpha) return hit.v;
          if (hit.f > 0 && hit.v >= beta) return hit.v;
        }
        if (hit.m < moves.length) first = hit.m;
      }
    }
    const order = sortBy(s, moves, first), next = moves.length === 1 && ply < 40 ? depth : depth - 1;   // a forced reply costs no depth
    let best = -Infinity, bi = 0;
    for (let k = 0; k < moves.length; k++) {
      const i = moves.length < 2 ? k : order[k];
      const v = -nega(G.apply(s, moves[i]), next, -beta, -alpha, ply + 1);
      if (v > best) { best = v; bi = i; if (v > alpha) { alpha = v; if (alpha >= beta) break; } }
    }
    if (tt) { if (tt.size > 600000) tt.clear(); tt.set(key, { d: depth, v: best, f: best <= a0 ? -1 : best >= beta ? 1 : 0, m: bi }); }
    return best;
  }

  const moves = G.moves(root);
  const out = { move: null, score: 0, depth: 0, nodes: 0, ms: 0 };
  if (!moves.length) return out;
  out.move = moves[0];
  if (moves.length === 1 && !noise) { out.ms = clock() - t0; return out; }
  let order = sortBy(root, moves, -1); if (moves.length < 2) order = [0];
  const scores = new Array(moves.length).fill(0);
  try {
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -Infinity, bi = order[0];
      for (const i of order) {
        const v = -nega(G.apply(root, moves[i]), d - 1, -Infinity, noise ? Infinity : -alpha, 1);
        scores[i] = v; if (v > alpha) { alpha = v; bi = i; }
      }
      out.move = moves[bi]; out.score = alpha; out.depth = d;
      order = order.slice().sort((a, b) => (a === bi ? -1 : b === bi ? 1 : scores[b] - scores[a]));
      if (Math.abs(alpha) > WIN - 200) break;                       // a forced result: nothing more to learn
      if (clock() - t0 > timeMs * 0.45) break;                      // the next depth would not finish in time
    }
  } catch (err) { if (err !== TIMEOUT) throw err; }
  if (noise && out.depth) {
    let bv = -Infinity, bi = 0;
    for (let i = 0; i < moves.length; i++) { const v = scores[i] + (Math.abs(scores[i]) > WIN - 200 ? 0 : rnd() * noise); if (v > bv) { bv = v; bi = i; } }
    out.move = moves[bi]; out.score = scores[bi];
  }
  out.nodes = nodes; out.ms = clock() - t0;
  return out;
}
