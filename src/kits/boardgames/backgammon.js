// Backgammon: the standard game without the doubling cube. Pure rules + AI (no DOM, no three.js).
//   24 points, 15 checkers a side, two dice. Each side moves from its 24-point down to its 1-point and bears off from
//   its home board (points 1-6). A point held by two or more enemy checkers is closed; a single checker (a blot) is hit
//   and sent to the bar; checkers on the bar must come in first (onto the opponent's home board, point 25 - die).
//   Both dice must be played when that is possible in any order (a double is played four times); if only one of the two
//   can be played it must be the larger when that is possible. Bearing off needs all 15 checkers at home; a die larger
//   than the highest occupied point takes a checker off from that highest point.
//   The opening: each side throws one die (ties are thrown again), the higher starts and plays those two numbers.
//   The first to bear off all 15 wins ("gammon" if the loser has none off, "backgammon" if the loser also still has a
//   checker on the bar or in the winner's home board). No cube, no match score.
// `pts[i]` is point i + 1 in the visitor's (side 0) numbering: > 0 the visitor's checkers, < 0 the opponent's.
// The opponent's own point p is the visitor's 25 - p. Steps are named in the mover's numbering: '24/18', 'bar/20',
// '6/off' (':5' is added when a larger die than needed is used to bear off). Throwing is the move 'roll' and takes the
// two numbers from the caller: { roll: true, dice: [a, b] }.
import { rng32 } from './search.js';

export const kind = 'backgammon', title = 'Backgammon';
const die = (rnd) => 1 + Math.floor(rnd() * 6);

export function init(rnd = Math.random) {
  const pts = new Int8Array(24);
  pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5; pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5;
  let a, b; do { a = die(rnd); b = die(rnd); } while (a === b);
  return { pts, bar: [0, 0], off: [0, 0], turn: a > b ? 0 : 1, dice: [a, b], rolled: [a, b], phase: 'move', ply: 0, skipped: -1 };
}
// "turn|dice left|rolled|bar|off|24 points", e.g. '0|31|31|0,0|0,0|-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2'  ('-' = to roll)
export function toText(s) { return `${s.turn}|${s.dice.join('') || '-'}|${s.rolled.join('') || '-'}|${s.bar.join(',')}|${s.off.join(',')}|${Array.from(s.pts).join(',')}`; }
export function fromText(text) {
  const [turn, dice, rolled, bar, off, pts] = text.split('|'), nums = (t) => (t === '-' ? [] : t.split('').map(Number));
  return { pts: Int8Array.from(pts.split(',').map(Number)), bar: bar.split(',').map(Number), off: off.split(',').map(Number), turn: Number(turn),
    dice: nums(dice), rolled: nums(rolled), phase: dice === '-' ? 'roll' : 'move', ply: 0, skipped: -1 };
}
export const show = (s) => `${s.bar.join(',')}|${s.off.join(',')}|${Array.from(s.pts).join(',')}`;

const ix = (side, p) => (side === 0 ? p - 1 : 24 - p);                 // index of the mover's own point p
const mine = (s, side, p) => { const v = s.pts[ix(side, p)]; return side === 0 ? (v > 0 ? v : 0) : (v < 0 ? -v : 0); };
const theirs = (s, side, p) => { const v = s.pts[ix(side, p)]; return side === 0 ? (v < 0 ? -v : 0) : (v > 0 ? v : 0); };
const stepKey = (from, to, d) => `${from === 25 ? 'bar' : from}/${to === 0 ? 'off' : to}${to === 0 && d !== from ? ':' + d : ''}`;

// Every single step some die allows, before the "use both dice" rule.
function rawSteps(s) {
  const side = s.turn, out = [], seen = [];
  for (const d of s.dice) {
    if (seen.includes(d)) continue; seen.push(d);
    if (s.bar[side] > 0) { const t = 25 - d, o = theirs(s, side, t); if (o <= 1) out.push({ from: 25, to: t, die: d, hit: o === 1, key: stepKey(25, t, d) }); continue; }
    let high = 0; for (let p = 24; p >= 1; p--) if (mine(s, side, p)) { high = p; break; }
    for (let p = 24; p >= 1; p--) {
      if (!mine(s, side, p)) continue;
      const t = p - d;
      if (t >= 1) { const o = theirs(s, side, t); if (o <= 1) out.push({ from: p, to: t, die: d, hit: o === 1, key: stepKey(p, t, d) }); }
      else if (high <= 6 && (t === 0 || p === high)) out.push({ from: p, to: 0, die: d, hit: false, key: stepKey(p, 0, d) });
    }
  }
  return out;
}
function move1(s, m) {                        // one step, dice not yet settled
  const side = s.turn, sg = side === 0 ? 1 : -1, pts = s.pts.slice(), bar = [s.bar[0], s.bar[1]], off = [s.off[0], s.off[1]];
  if (m.from === 25) bar[side]--; else pts[ix(side, m.from)] -= sg;
  if (m.to === 0) off[side]++; else { const i = ix(side, m.to); if (m.hit) { pts[i] = 0; bar[1 - side]++; } pts[i] += sg; }
  const dice = s.dice.slice(); dice.splice(dice.indexOf(m.die), 1);
  return { pts, bar, off, turn: side, dice, rolled: s.rolled, phase: 'move', ply: s.ply, skipped: -1 };
}
function depth(s) {                           // how many more steps can be played at most
  if (!s.dice.length) return 0;
  let best = 0;
  for (const m of rawSteps(s)) { const d = 1 + depth(move1(s, m)); if (d > best) { best = d; if (best === s.dice.length) break; } }
  return best;
}
export function legal(s) {
  if (s.off[0] === 15 || s.off[1] === 15) return [];
  if (s.phase === 'roll') return [{ roll: true, key: 'roll' }];
  const raw = rawSteps(s); if (raw.length < 2 && s.dice.length < 2) return raw;
  let best = 0; const d = raw.map((m) => { const k = 1 + depth(move1(s, m)); if (k > best) best = k; return k; });
  let out = raw.filter((m, i) => d[i] === best);
  if (best === 1 && s.dice.length === 2 && s.dice[0] !== s.dice[1]) { const big = Math.max(s.dice[0], s.dice[1]); if (out.some((m) => m.die === big)) out = out.filter((m) => m.die === big); }
  return out;
}
const pass = (s) => ({ ...s, turn: 1 - s.turn, dice: [], phase: 'roll', ply: s.ply + 1 });
export function apply(s, m) {
  if (m.roll) {
    const [a, b] = m.dice, n = { ...s, dice: a === b ? [a, a, a, a] : [a, b], rolled: [a, b], phase: 'move', skipped: -1 };
    if (!rawSteps(n).length) { const p = pass(n); p.skipped = s.turn; return p; }      // nothing can be played: the turn is lost
    return n;
  }
  const n = move1(s, m);
  if (n.off[n.turn] === 15 || !n.dice.length || !rawSteps(n).length) return pass(n);
  return n;
}
// -> { over, winner, reason, note (for the visitor), wait (while the opponent is on) }
export function status(s) {
  for (const side of [0, 1]) if (s.off[side] === 15) {
    const l = 1 - side; let deep = s.bar[l] > 0; for (let p = 19; p <= 24 && !deep; p++) if (mine(s, l, p)) deep = true;
    return { over: true, winner: side, reason: s.off[l] ? 'all checkers borne off' : deep ? 'backgammon' : 'gammon' };
  }
  const lost = s.skipped >= 0 ? (s.skipped === 0 ? 'You cannot move' : 'Opponent cannot move') : '';
  if (s.phase === 'roll') return { over: false, winner: null, reason: '', note: lost ? lost + ' · roll the dice' : 'Roll the dice', wait: lost || 'Opponent rolls' };
  return { over: false, winner: null, reason: '', note: 'Your move', wait: 'Thinking…' };
}

// ---- AI: look at every way to play the roll, score where it ends
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
function turns(s, deadline = Infinity) {      // -> [{ first (the first step), end (state after the whole turn) }], one per distinct end
  const out = [], seen = new Set();
  const walk = (st, first) => {
    for (const m of legal(st)) {
      if (out.length && clock() > deadline) return;                   // out of time: what was found so far has to do
      const n = apply(st, m), f = first || m;
      if (n.turn !== s.turn || n.phase === 'roll') { const k = show(n); if (!seen.has(k)) { seen.add(k); out.push({ first: f, end: n }); } } else walk(n, f);
    }
  };
  walk(s, null);
  return out;
}
export function pips(s, side) { let n = s.bar[side] * 25; for (let p = 1; p <= 24; p++) n += mine(s, side, p) * p; return n; }
const SHOT = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 2, 3];          // of 36 throws that hit from this far away (roughly)
function evaluate(s, me) {                    // good for `me`, looked at just after `me` has moved
  const you = 1 - me; let sc = 0;
  const myPips = pips(s, me), yourPips = pips(s, you);
  let contact = s.bar[me] > 0 || s.bar[you] > 0;                      // is there still an enemy checker to get past?
  if (!contact) { let far = 0; for (let p = 24; p >= 1; p--) if (mine(s, me, p)) { far = p; break; } for (let p = 1; p < far && !contact; p++) if (theirs(s, me, p)) contact = true; }
  sc += (yourPips - myPips) * (contact ? 1 : 2) + s.off[me] * 14 - s.off[you] * 14;
  if (!contact) { for (let p = 7; p <= 24; p++) sc -= mine(s, me, p) * 2; return sc; }      // a race: just come home
  let board = 0, run = 0, prime = 0;
  for (let p = 1; p <= 24; p++) {
    const n = mine(s, me, p);
    if (n >= 2) { sc += p <= 6 ? 9 : p <= 8 ? 8 : p <= 12 ? 3 : p >= 19 ? 4 : 2; if (p <= 6) board++; run++; if (p <= 12 && run > prime) prime = run; if (n > 4) sc -= (n - 4) * 3; }
    else {
      run = 0;
      if (n === 1) {                          // a blot: what it costs if it is hit, times how likely that is
        let shots = 0; if (s.bar[you] && p >= 19) shots += 11;
        for (let q = p - 1; q >= 1 && p - q <= 12; q--) if (theirs(s, me, q)) shots = Math.max(shots, SHOT[p - q]) + 1;
        sc -= Math.min(shots, 30) / 36 * (25 - p + 12);
      }
    }
  }
  sc += prime >= 3 ? prime * prime * 2 : 0;
  sc += s.bar[you] * (10 + board * 7) - s.bar[me] * 16;
  let yourBoard = 0; for (let p = 19; p <= 24; p++) if (theirs(s, me, p) >= 2) yourBoard++;
  for (let p = 19; p <= 24; p++) if (mine(s, me, p) === 1) sc -= yourBoard * 2;                // a lone back checker facing a strong board
  return sc;
}
// level 0 easy (often a random play), 1 medium (best by evaluation), 2 hard (also weighs the opponent's 21 replies)
export function choose(s, level = 1, { seed = 1, timeMs } = {}) {
  const rnd = rng32(seed), t0 = clock(), me = s.turn;
  if (s.phase === 'roll') return { move: null };
  const list = turns(s, timeMs === undefined ? Infinity : t0 + timeMs * 0.6); if (!list.length) return { move: null };
  if (level <= 0 && rnd() < 0.45) return { move: list[Math.floor(rnd() * list.length)].first, depth: 0, nodes: list.length, ms: 0 };
  for (const t of list) t.v = evaluate(t.end, me) + (level <= 0 ? rnd() * 12 : level === 1 ? rnd() * 1.5 : 0);
  list.sort((a, b) => b.v - a.v);
  let best = list.find((t) => t.end.off[me] === 15) || list[0], depthDone = 1, nodes = list.length;
  if (level >= 2 && list.length > 1 && best.end.off[me] < 15) {
    const budget = timeMs ?? 700; let bv = -Infinity;
    for (const t of list.slice(0, 6)) {
      let sum = 0;
      for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
        const r = apply(t.end, { roll: true, dice: [a, b] }); let worst;
        if (r.turn === me) worst = evaluate(r, me);                                            // the opponent could not move
        else { worst = Infinity; for (const o of turns(r)) { nodes++; const v = -evaluate(o.end, 1 - me); if (v < worst) worst = v; } }
        sum += worst * (a === b ? 1 : 2);
      }
      const v = sum / 36 + t.v * 0.15;
      if (v > bv) { bv = v; best = t; }
      if (clock() - t0 > budget) break;
    }
    depthDone = 2;
  }
  return { move: best.first, depth: depthDone, nodes, ms: clock() - t0 };
}
export default { kind, title, init, legal, apply, status, choose, fromText, toText, show, pips };
