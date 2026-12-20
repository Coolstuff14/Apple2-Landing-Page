// Board games on a table top, played against a computer opponent. A kit: it knows nothing about rooms or bakes.
//
//   listBoardGames() -> [{ kind, title }]                       'checkers' | 'four' | 'chess' | 'backgammon'
//   createBoardGame(kind, { THREE, size = 0.5, material, reduceMotion, difficulty = 1, seed, worker = true, thinkMs = 500 })
//     -> {
//       group,                  THREE.Group: board + pieces, centred on the origin, standing on y = 0, inside a `size` metre
//                               square footprint. The visitor sits on the +z side. Place / rotate / parent it as you like.
//       view: { pos, target },  a comfortable seat for the camera, in the group's local space (arrays of 3)
//       pointer(ray, type),     type 'move' | 'down' | 'up' ('cancel' or a null ray: put the piece back). `ray` is a THREE.Ray
//                               in the space of the group's parent. Returns true when the game used the event (a piece is
//                               under the pointer / in the hand), so the host can leave the camera alone and show a hand.
//       update(dt),             every rendered frame, seconds. Allocates nothing.
//       state,                  live object: { turn: 'you' | 'opponent' | null (game over), winner: null | 'you' | 'opponent' | 'draw',
//                               moves, message, reason }. message is for the host's label: "Your move", "Thinking…", "Check",
//                               "Keep jumping", "You must jump", "Choose a piece", "Roll the dice", "You win", "You lose", "Draw";
//                               reason says how it ended ("checkmate", "stalemate", "four in a row", "gammon", ...)
//       busy,                   getter: true while a piece is in the hand or something is moving (not while the opponent thinks)
//       reset(), setDifficulty(n)  n = 0 easy, 1 medium, 2 hard (applies from the opponent's next move)
//       dispose(),              frees geometries, textures and the worker
//       test,                   hooks for the driver: legal(), play(key), load(text), text(), board(), shown(), spot(name) (a
//                               local-space point: 'e4', column '4', 'p13' / 'to5' / 'off' / 'bar' / 'dice'), force(dice), idle, thinking, lastAI
//     }
//   createGameBox(kind, { THREE, size = 0.26, material }) -> THREE.Group: a closed game box (long side `size`, standing on
//     y = 0, userData = { kind, title, width, height, depth, dispose() }) with the generic title on its lid and long sides,
//     for switching games by clicking the boxes (raycast it yourself).
//
// `material({ color, map, role })` -> THREE.Material lets the host shade everything its own way (e.g. the room's
// `ctx.proxyMaterial`); roles: 'board', 'frame', 'pieceA' (the visitor's), 'pieceB', 'felt', 'dice', 'box'. The default is a
// MeshStandardMaterial, which needs lights. Overlays (move hints) are the kit's own and never change destination alpha.
// The visitor always plays side 0 and moves first (dark in checkers, white in chess). The opponent's search runs in one
// shared module worker (`boardgames/worker.js`); without workers it falls back to one slice of about 3 ms on the main
// thread (at most medium strength, and shallower than in the worker).
// Rules and AI live in `boardgames/*.js` (pure, tested by tools/test_boardgames.mjs); each file states its rule set.
import { GAMES, ORDER } from './boardgames/index.js';
import { rng32 } from './boardgames/search.js';

export function listBoardGames() { return ORDER.map((kind) => ({ kind, title: GAMES[kind].title })); }

// ---------------------------------------------------------------- the opponent's brain: one worker for the page
let W = null, wBroken = false, wSeq = 0, wUsers = 0;
const wWait = new Map();
const slice = (q) => setTimeout(() => { let r; try { r = GAMES[q.kind].choose(q.state, Math.min(q.level, 1), { ...q.opts, timeMs: 2.5 }); } catch (e) { r = { move: null }; } q.cb(r); }, 0);
function askAI(q, useWorker) {
  if (useWorker && !wBroken && typeof Worker !== 'undefined') {
    try {
      if (!W) {
        W = new Worker(new URL('./boardgames/worker.js', import.meta.url), { type: 'module' });
        W.onmessage = (e) => { const p = wWait.get(e.data.id); if (p) { wWait.delete(e.data.id); p.cb(e.data); } };
        W.onerror = (e) => { e.preventDefault?.(); wBroken = true; for (const p of wWait.values()) slice(p); wWait.clear(); };
      }
      const id = ++wSeq; wWait.set(id, q); W.postMessage({ id, kind: q.kind, state: q.state, level: q.level, opts: q.opts });
      return;
    } catch (e) { wBroken = true; }
  }
  slice(q);
}
function releaseWorker() { if (--wUsers <= 0 && W) { W.terminate(); W = null; wWait.clear(); wUsers = 0; } }

// ---------------------------------------------------------------- geometry helpers
// Solid of revolution from a profile [[radius, y, smooth?], ...] listed from the axis at the bottom, out, up and back to the
// axis at the top. Edges between profile segments stay crisp unless the point is marked smooth.
function lathe(THREE, pts, segs = 32) {
  const pos = [], nor = [], uv = [], idx = [], n = pts.length - 1, sn = [];
  let len = 0; const cum = [0];
  for (let i = 0; i < n; i++) { const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l]); len += l; cum.push(len); }
  const at = (i, k) => {                    // the normal of segment i at its start (k = 0) or end (k = 1) point
    const j = i + k, o = k ? i + 1 : i - 1;
    if (pts[j][2] && o >= 0 && o < n) { const x = sn[i][0] + sn[o][0], y = sn[i][1] + sn[o][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }
    return sn[i];
  };
  for (let i = 0; i < n; i++) {
    const base = pos.length / 3;
    for (let k = 0; k < 2; k++) {
      const [r, y] = pts[i + k], [nr, ny] = at(i, k);
      for (let j = 0; j <= segs; j++) { const a = j / segs * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(r * c, y, r * s); nor.push(nr * c, ny, nr * s); uv.push(j / segs, cum[i + k] / len); }
    }
    for (let j = 0; j < segs; j++) { const a = base + j, b = a + 1, c = base + segs + 1 + j, d = c + 1; idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
// One geometry out of several (position / normal / uv only); the parts are disposed.
function merge(THREE, parts) {
  const pos = [], nor = [], uv = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    if (g.attributes.uv) uv.push(...g.attributes.uv.array); else for (let i = 0; i < g.attributes.position.count; i++) uv.push(0, 0);
    if (g !== p) g.dispose(); p.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
function canvasTex(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Ray against an upright capped cylinder: entry distance, or Infinity.
function hitCyl(ray, cx, cz, y0, y1, r) {
  const ox = ray.origin.x - cx, oz = ray.origin.z - cz, oy = ray.origin.y, dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
  let t0 = 0, t1 = Infinity;
  if (Math.abs(dy) < 1e-9) { if (oy < y0 || oy > y1) return Infinity; } else {
    let a = (y0 - oy) / dy, b = (y1 - oy) / dy; if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
  }
  const A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r;
  if (A < 1e-12) { if (C > 0) return Infinity; } else {
    const D = B * B - A * C; if (D < 0) return Infinity;
    const s = Math.sqrt(D), a = (-B - s) / A, b = (-B + s) / A; if (a > t0) t0 = a; if (b < t1) t1 = b;
  }
  return t0 <= t1 ? t0 : Infinity;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);
function grain(g, x, y, w, h, rnd, n, dark, vertical) {      // wood streaks inside a rectangle
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < n; i++) {
    const a = rnd() * (vertical ? w : h), t = 0.5 + rnd() * 1.6, al = 0.03 + rnd() * 0.07;
    g.strokeStyle = rnd() < 0.5 ? `rgba(${dark},${al})` : `rgba(255,240,210,${al * 0.6})`; g.lineWidth = t; g.beginPath();
    if (vertical) { g.moveTo(x + a, y); g.bezierCurveTo(x + a + rnd() * 6 - 3, y + h * 0.3, x + a + rnd() * 6 - 3, y + h * 0.7, x + a + rnd() * 4 - 2, y + h); }
    else { g.moveTo(x, y + a); g.bezierCurveTo(x + w * 0.3, y + a + rnd() * 6 - 3, x + w * 0.7, y + a + rnd() * 6 - 3, x + w, y + a + rnd() * 4 - 2); }
    g.stroke();
  }
  g.restore();
}

// ---------------------------------------------------------------- the game shell
export function createBoardGame(kind, o = {}) {
  const L = GAMES[kind]; if (!L) throw new Error(`boardgames: unknown game '${kind}'`);
  const THREE = o.THREE, S = o.size ?? 0.5, reduce = !!o.reduceMotion;
  const rnd = rng32(o.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0));
  const group = new THREE.Group(); group.name = 'boardgame_' + kind;
  const state = { turn: 'you', winner: null, moves: 0, message: '', reason: '' };
  const owned = [];                                              // materials / textures / geometries to dispose
  const keep = (x) => { owned.push(x); return x; };
  const mat = (role, p = {}) => keep(o.material ? o.material({ ...p, role }) : new THREE.MeshStandardMaterial({ color: p.color ?? 0xffffff, map: p.map || null, roughness: p.rough ?? 0.55, metalness: 0 }));
  const overlay = (color, opacity) => keep(new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

  // ---- animation: straight glides with an arc and a small settle; `done` runs when the piece is at rest
  const anims = [], fin = [], idleQ = [];
  function stop(obj) { for (let i = anims.length - 1; i >= 0; i--) if (anims[i].o === obj) anims.splice(i, 1); }
  function move(obj, x, y, z, a = {}) {
    stop(obj);
    anims.push({ o: obj, x0: obj.position.x, y0: obj.position.y, z0: obj.position.z, x1: x, y1: y, z1: z, t: 0, st: 0,
      dur: reduce ? 0 : a.dur ?? 0.3, delay: reduce ? 0 : a.delay || 0, lift: a.lift || 0, settle: reduce ? 0 : a.settle || 0, fall: !!a.fall, done: a.done || null });
  }
  function tick(dt) {
    for (let i = 0; i < anims.length; i++) {
      const an = anims[i], p = an.o.position; let end = false;
      if (an.delay > 0) { an.delay -= dt; continue; }
      if (an.t < 1) {
        an.t = an.dur > 0 ? Math.min(1, an.t + dt / an.dur) : 1;
        const k = an.fall ? an.t * an.t : smooth(an.t);
        p.set(an.x0 + (an.x1 - an.x0) * k, an.y0 + (an.y1 - an.y0) * k + an.lift * 4 * an.t * (1 - an.t), an.z0 + (an.z1 - an.z0) * k);
        end = an.t >= 1 && !(an.settle > 0);
      } else {
        an.st = Math.min(1, an.st + dt / 0.2);
        p.y = an.y1 + an.settle * (1 - an.st) * (1 - an.st) * Math.abs(Math.sin(an.st * Math.PI * 2));
        end = an.st >= 1;
      }
      if (end) { anims.splice(i--, 1); if (an.done) fin.push(an.done); }
    }
    while (fin.length) fin.shift()();
  }
  const later = (fn) => idleQ.push(fn);                           // once nothing is moving

  // ---- turns
  const YOU = 0;
  let pos = null, legal = [], phase = 'busy', gen = 0, level = clamp(Math.round(o.difficulty ?? 1), 0, 2), ai = null, lastAI = null, view = null;
  const say = (m) => { state.message = m; };
  function next() {
    legal = L.legal(pos);
    const st = L.status(pos, legal);
    state.reason = st.reason || '';
    if (st.over) {
      phase = 'over'; state.winner = st.winner === -1 ? 'draw' : st.winner === YOU ? 'you' : 'opponent'; state.turn = null;
      say(st.winner === -1 ? 'Draw' : st.winner === YOU ? 'You win' : 'You lose');
    } else if (pos.turn === YOU) { phase = 'you'; state.turn = 'you'; say(st.note || 'Your move'); }
    else { phase = 'ai'; state.turn = 'opponent'; say(st.wait || 'Thinking…'); think(); }
    if (view.turn) view.turn(phase);
  }
  function think() {
    const g = gen, me = ai = { move: undefined, wait: (o.thinkMs ?? 500) / 1000 };
    if (view.chance && view.chance(me)) return;                     // dice: the view rolls for the opponent
    askAI({ kind, state: pos, level, opts: { seed: (rnd() * 4294967296) >>> 0 }, cb: (r) => {
      if (g !== gen || ai !== me) return;
      me.move = (r && r.move && legal.find((m) => m.key === r.move.key)) || legal[0];
      lastAI = { key: me.move.key, depth: r && r.depth, nodes: r && r.nodes, ms: r && r.ms, legal: !!(r && r.move && me.move.key === r.move.key) };
    } }, o.worker !== false);
  }
  function commit(m, byHand) {
    const prev = pos; pos = L.apply(pos, m); state.moves++; phase = 'busy';
    view.play(m, prev, pos, !!byHand);
    const g = gen; later(() => { if (g === gen) next(); });
  }
  function begin(p) {
    gen++; anims.length = 0; fin.length = 0; idleQ.length = 0; ai = null; pos = p; state.moves = 0; state.winner = null;
    view.sync(pos); next();
  }

  const forced = [];                                            // dice the driver asked for (test.force)
  const roll2 = () => forced.shift() || [1 + Math.floor(rnd() * 6), 1 + Math.floor(rnd() * 6)];
  const sh = { THREE, S, group, mat, overlay, keep, move, stop, later, say, rnd, reduce, commit, roll2, lathe: (p, s) => keep(lathe(THREE, p, s)),
    get pos() { return pos; }, get legal() { return legal; }, get phase() { return phase; }, get level() { return level; }, get moving() { return anims.length > 0; } };
  view = VIEWS[kind](sh, o);
  wUsers++;
  begin(L.init(rnd));

  const inv = new THREE.Matrix4(), lray = new THREE.Ray();
  const game = {
    group, state, kind, title: L.title, view: view.camera,
    pointer(ray, type) {
      if (!ray || type === 'cancel') { view.cancel(); return false; }
      group.updateMatrix(); inv.copy(group.matrix).invert(); lray.copy(ray).applyMatrix4(inv);
      return view.pointer(lray, type);
    },
    update(dt) {
      if (dt > 0.1) dt = 0.1;
      tick(dt);
      if (phase === 'ai' && ai) { ai.wait -= dt; if (ai.move !== undefined && ai.wait <= 0 && !anims.length) { const m = ai.move; ai = null; commit(m, false); } }
      view.update(dt);
      if (!anims.length && idleQ.length) { const n = idleQ.length; for (let i = 0; i < n; i++) idleQ.shift()(); }
    },
    get busy() { return anims.length > 0 || view.holding() || phase === 'busy'; },
    reset() { view.cancel(); begin(L.init(rnd)); },
    setDifficulty(n) { level = clamp(Math.round(n) || 0, 0, 2); },
    dispose() {
      gen++; anims.length = 0; idleQ.length = 0; ai = null; if (group.parent) group.parent.remove(group);
      group.traverse((x) => { if (x.geometry) x.geometry.dispose(); });
      for (const x of owned) { if (x.map && x.map.dispose) x.map.dispose(); if (x.dispose) x.dispose(); }
      releaseWorker();
    },
    test: {
      legal: () => legal.map((m) => m.key),
      play(key) { const m = legal.find((x) => x.key === key); if (!m || phase !== 'you') return false; view.cancel(); commit(m, false); return true; },
      load(text) { view.cancel(); begin(L.fromText(text)); },
      force(list) { forced.length = 0; forced.push(...list); },
      text: () => L.toText(pos), board: () => L.show(pos), shown: () => view.shown(),
      spot: (name) => view.spot(name),
      get idle() { return !anims.length && !idleQ.length && phase !== 'busy' && phase !== 'ai' && !view.holding(); },
      get thinking() { return phase === 'ai' && !!ai && ai.move === undefined; },
      get phase() { return phase; }, get lastAI() { return lastAI; }, get level() { return level; }, get worker() { return !!W && !wBroken; },
    },
  };
  return game;
}

// ---------------------------------------------------------------- 8 x 8 boards (checkers, chess): board, pieces in the hand, trays
// The adapter A supplies: lift, make(code) -> { o, r, h }, codeAt(pos, sq), movable(sq), dests(sq) -> [{ sq, cap }],
// drop(piece, from, sq), tray(side, n, piece) -> [x, y, z], refuse(sq) (optional).
function boardTexture(sh) {
  const rnd = rng32(1998);
  return sh.keep(canvasTex(sh.THREE, 1024, 1024, (g, w) => {
    const b = w * 0.05, cell = (w - 2 * b) / 8;
    g.fillStyle = '#4a2c18'; g.fillRect(0, 0, w, w); grain(g, 0, 0, w, w, rnd, 260, '20,8,0', false);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const dark = (r + c) & 1, x = b + c * cell, y = b + r * cell;
      g.fillStyle = dark ? '#6b4226' : '#dcc393'; g.fillRect(x, y, cell, cell);
      grain(g, x, y, cell, cell, rnd, 26, dark ? '30,12,0' : '120,80,30', (r * 3 + c) % 2 === 0);
    }
    g.strokeStyle = 'rgba(25,10,0,0.75)'; g.lineWidth = 3; g.strokeRect(b - 1.5, b - 1.5, w - 2 * b + 3, w - 2 * b + 3);
    g.strokeStyle = 'rgba(255,225,170,0.18)'; g.lineWidth = 2; g.strokeRect(b * 0.45, b * 0.45, w - b * 0.9, w - b * 0.9);
  }));
}

function gridBoard(sh, A) {
  const { THREE, S, group } = sh, sq = 0.09 * S, T = 0.022 * S, half = 0.40 * S;
  const wood = sh.mat('frame', { color: 0x4a2c18 }), top = sh.mat('board', { color: 0xffffff, map: boardTexture(sh) });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2 * half, T, 2 * half), [wood, wood, top, wood, wood, wood]);
  board.position.y = T / 2; board.receiveShadow = true; board.castShadow = true; group.add(board);
  const X = (s) => ((s & 7) - 3.5) * sq, Z = (s) => ((s >> 3) - 3.5) * sq;
  const sqAt = (x, z) => { const c = Math.floor(x / sq + 4), r = Math.floor(z / sq + 4); return c < 0 || c > 7 || r < 0 || r > 7 ? -1 : r * 8 + c; };
  const at = new Array(64).fill(null), all = [], trayN = [0, 0];

  // hints: a dot on every square the piece in the hand may go to, a ring where it would capture, a tint on its own square
  const dotG = new THREE.CircleGeometry(sq * 0.15, 20).rotateX(-Math.PI / 2), ringG = new THREE.RingGeometry(sq * 0.36, sq * 0.45, 28).rotateX(-Math.PI / 2);
  const hintM = sh.overlay(0xfff2c0, 0.42), homeM = sh.overlay(0xfff2c0, 0.16);
  const hints = []; for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(dotG, hintM); m.visible = false; m.position.y = T + 0.0004 * S; m.renderOrder = 2; group.add(m); hints.push(m); }
  const homeMark = new THREE.Mesh(new THREE.PlaneGeometry(sq, sq).rotateX(-Math.PI / 2), homeM); homeMark.visible = false; homeMark.position.y = T + 0.0003 * S; homeMark.renderOrder = 1; group.add(homeMark);
  function showHints(dests, from) {
    for (let i = 0; i < hints.length; i++) {
      const d = dests[i], m = hints[i]; m.visible = !!d; if (!d) continue;
      m.geometry = d.cap ? ringG : dotG; m.position.x = X(d.sq); m.position.z = Z(d.sq); m.scale.setScalar(1);
    }
    homeMark.visible = from >= 0; if (from >= 0) { homeMark.position.x = X(from); homeMark.position.z = Z(from); }
  }
  const clearHints = () => { for (const m of hints) m.visible = false; homeMark.visible = false; };

  function place(code, s) { const p = A.make(code); p.code = code; p.sq = s; p.o.position.set(X(s), T, Z(s)); group.add(p.o); all.push(p); at[s] = p; return p; }
  function sync(pos) {
    held = null; hover = null; rel = null; clearHints();
    for (const p of all) group.remove(p.o);
    all.length = 0; at.fill(null); trayN[0] = trayN[1] = 0;
    for (let s = 0; s < 64; s++) { const c = A.codeAt(pos, s); if (c) place(c, s); }
  }
  const relocate = (p, s) => { if (at[p.sq] === p) at[p.sq] = null; at[s] = p; p.sq = s; };
  function land(p, s, done) {
    const d = Math.hypot(X(s) - p.o.position.x, Z(s) - p.o.position.z) / sq, high = p.o.position.y - T > sq * 0.1;
    p.o.rotation.x = 0; p.o.rotation.z = 0;
    sh.move(p.o, X(s), T, Z(s), { dur: 0.09 + Math.min(0.26, d * 0.07), lift: high ? 0 : Math.min(d, 1) * A.lift * 0.6, settle: sq * 0.035, done });
  }
  function capture(s, by, delay = 0) {            // the piece on s goes to the tray of the side that took it
    const p = at[s]; if (!p) return; at[s] = null; p.sq = -1;
    const t = A.tray(by, trayN[by]++, p);
    p.o.rotation.set(0, p.o.rotation.y, 0);
    sh.move(p.o, t[0], t[1], t[2], { dur: 0.42, lift: sq * 0.9, delay, settle: sq * 0.03 });
  }

  // ---- the hand
  let held = null, hover = null, rel = null;
  const pt = new THREE.Vector3();
  function boardPoint(ray) {
    const dy = ray.direction.y; if (Math.abs(dy) < 1e-6) return false;
    const t = (T - ray.origin.y) / dy; if (t <= 0) return false;
    pt.set(ray.origin.x + ray.direction.x * t, T, ray.origin.z + ray.direction.z * t); return true;
  }
  function pick(ray) {
    let best = null, bt = Infinity;
    for (let s = 0; s < 64; s++) {
      const p = at[s]; if (!p || !A.movable(s)) continue;
      const t = hitCyl(ray, p.o.position.x, p.o.position.z, T, T + p.h, p.r); if (t < bt) { bt = t; best = p; }
    }
    if (best) return best;
    if (!boardPoint(ray)) return null;
    const s = sqAt(pt.x, pt.z); return s >= 0 && at[s] && A.movable(s) ? at[s] : null;
  }
  function aim(ray) {
    if (!boardPoint(ray)) return;
    held.tx = clamp(pt.x, -0.5 * S, 0.5 * S); held.tz = clamp(pt.z, -0.5 * S, 0.5 * S);
    if (sqAt(held.tx, held.tz) !== held.from) held.away = true;
  }
  function setHover(p) {
    if (p === hover) return;
    if (hover && hover.sq >= 0 && at[hover.sq] === hover) sh.move(hover.o, X(hover.sq), T, Z(hover.sq), { dur: 0.1 });
    hover = p;
    if (p) sh.move(p.o, X(p.sq), T + sq * 0.07, Z(p.sq), { dur: 0.1 });
  }
  function grab(p, ray) {
    if (hover && hover !== p) setHover(null); hover = null;
    sh.stop(p.o);
    held = { p, from: p.sq, drag: true, second: false, away: false, tx: X(p.sq), tz: Z(p.sq), dests: A.dests(p.sq) };
    showHints(held.dests, p.sq); aim(ray);
  }
  function putBack() { if (!held) return; const h = held; held = null; clearHints(); rel = null; land(h.p, h.from); }
  function pointer(ray, type) {
    if (type === 'down') {
      if (sh.phase !== 'you') return false;
      const p = pick(ray);
      if (held && !held.drag) {                 // a piece was picked with a tap: tap a target, another piece, or anywhere to put it down
        if (p && p !== held.p) { putBack(); grab(p, ray); return true; }
        held.drag = true; held.second = true; aim(ray); return true;
      }
      if (!p) { if (A.refuse && boardPoint(ray)) A.refuse(sqAt(pt.x, pt.z)); return false; }
      grab(p, ray); return true;
    }
    if (type === 'move') {
      if (held && held.drag) { aim(ray); return true; }
      if (sh.phase !== 'you') { setHover(null); return false; }
      if (held) return true;
      const p = pick(ray); setHover(p); return !!p;
    }
    if (type === 'up') {
      if (!held || !held.drag) return false;
      aim(ray); held.drag = false;
      const s = sqAt(held.tx, held.tz);
      if (s >= 0 && held.dests.some((d) => d.sq === s)) { const h = held; held = null; clearHints(); A.drop(h.p, h.from, s); }
      else if (s === held.from && !held.second && !held.away) { /* stays picked */ } else putBack();
      return true;
    }
    return false;
  }
  function update(dt) {
    if (hover && sh.phase !== 'you') setHover(null);
    if (!held) return;
    const o = held.p.o, k = sh.reduce ? 1 : 1 - Math.exp(-dt * 20);
    const gx = held.drag ? held.tx : X(held.from), gz = held.drag ? held.tz : Z(held.from), gy = T + (held.drag ? A.lift : A.lift * 0.45);
    const vx = (gx - o.position.x) * k, vz = (gz - o.position.z) * k;
    o.position.x += vx; o.position.z += vz; o.position.y += (gy - o.position.y) * k;
    if (!sh.reduce && dt > 0) {                  // the piece leans into its motion, like something held between two fingers
      const c = 0.5 / (S * Math.max(dt, 0.008)), tz = clamp(-vx * c, -0.3, 0.3), tx = clamp(vz * c, -0.3, 0.3);
      o.rotation.z += (tz - o.rotation.z) * 0.25; o.rotation.x += (tx - o.rotation.x) * 0.25;
    }
    const s = held.drag ? sqAt(held.tx, held.tz) : -1;
    for (let i = 0; i < held.dests.length && i < hints.length; i++) hints[i].scale.setScalar(held.dests[i].sq === s ? 1.5 : 1);
  }
  return { sq, T, X, Z, at, all, sync, relocate, land, capture, place, pointer, update, clearHints,
    cancel: putBack, holding: () => !!held,
    spot(n) { const s = L8(n); return new THREE.Vector3(X(s), T, Z(s)); },
    shown: (ch) => { let out = ''; for (let s = 0; s < 64; s++) { out += at[s] ? ch(at[s].code) : '.'; if ((s & 7) === 7 && s < 63) out += '/'; } return out; } };
}
const L8 = (n) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]);

// ---------------------------------------------------------------- checkers
function checkersView(sh) {
  const { THREE, S } = sh, sq = 0.09 * S, R = sq * 0.4, H = sq * 0.2;
  // a turned draughtsman: stepped top, milled edge
  const disc = sh.lathe([[0, 0], [R * 0.93, 0], [R, H * 0.14], [R, H * 0.86], [R * 0.93, H], [R * 0.78, H], [R * 0.74, H * 0.8], [R * 0.56, H * 0.8], [R * 0.52, H], [R * 0.3, H], [R * 0.26, H * 0.84], [0, H * 0.84]], 96);
  { const p = disc.attributes.position, n = disc.attributes.normal;            // mill the rim: 24 shallow flutes
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < R * 0.99) continue;
      const a = Math.atan2(z, x), k = 1 - 0.022 * (0.5 + 0.5 * Math.cos(a * 24)), sl = 0.55 * Math.sin(a * 24);
      p.setXYZ(i, x * k, p.getY(i), z * k);
      if (Math.abs(n.getY(i)) < 0.5) { const nx = Math.cos(a) - Math.sin(a) * -sl, nz = Math.sin(a) + Math.cos(a) * -sl, l = Math.hypot(nx, nz); n.setXYZ(i, nx / l, 0, nz / l); } } }
  const mats = [sh.mat('pieceA', { color: 0x7a2018, rough: 0.45 }), sh.mat('pieceB', { color: 0xd9cfb2, rough: 0.45 })];
  let partial = null;
  const A = {
    lift: sq * 0.5,
    codeAt: (pos, s) => pos.b[s],
    make(code) {
      const side = code > 0 ? 0 : 1, o = new THREE.Group(), base = new THREE.Mesh(disc, mats[side]), crown = new THREE.Mesh(disc, mats[side]);
      base.castShadow = crown.castShadow = true; base.receiveShadow = crown.receiveShadow = true;
      crown.position.y = H; crown.visible = Math.abs(code) === 2; o.add(base, crown); o.rotation.y = sh.rnd() * 6.28;
      return { o, crown, side, r: R, h: Math.abs(code) === 2 ? 2 * H : H };
    },
    movable: (s) => (partial ? s === partial.at : sh.legal.some((m) => m.from === s)),
    dests(s) {
      const out = [], i = partial ? partial.i : 0;
      for (const m of partial ? partial.cands : sh.legal) if (m.from === (partial ? m.from : s) && !out.some((d) => d.sq === m.path[i])) out.push({ sq: m.path[i], cap: m.caps.length > 0 });
      return out;
    },
    drop(p, from, s) {
      if (!partial) partial = { at: from, i: 0, cands: sh.legal.filter((m) => m.from === from) };
      const i = partial.i, cands = partial.cands.filter((m) => m.path[i] === s), cap = cands[0].caps[i];
      G.relocate(p, s); G.land(p, s);
      if (cap !== undefined) G.capture(cap, 0, 0.1);
      const done = cands.find((m) => m.path.length === i + 1);
      if (done) { partial = null; sh.commit(done, true); } else { partial = { at: s, i: i + 1, cands }; sh.say('Keep jumping'); }
    },
    refuse(s) { if (s >= 0 && G.at[s] && G.at[s].side === 0 && sh.legal.length && sh.legal[0].caps.length) sh.say('You must jump'); },
    tray(by, n) { const k = Math.floor(n / 4), sgn = by === 0 ? 1 : -1; return [sgn * 0.45 * S, (n % 4) * H, sgn * (0.3 * S - k * sq * 1.05)]; },
  };
  const G = gridBoard(sh, A);
  function crown(p) {
    p.code *= 2; p.h = 2 * H; p.crown.visible = true; p.crown.position.y = H + sq * 0.9;
    sh.move(p.crown, 0, H, 0, { dur: 0.26, fall: true, settle: sq * 0.03 });
  }
  return {
    camera: { pos: [0, 1.2 * S, 1.2 * S], target: [0, 0, 0.04 * S] },
    sync(pos) { partial = null; G.sync(pos); },
    play(m, prev, next, byHand) {
      const crowned = Math.abs(next.b[m.to]) === 2 && Math.abs(prev.b[m.from]) === 1;
      if (byHand) { if (crowned) crown(G.at[m.to]); return; }
      const p = G.at[m.from]; let i = 0, at = m.from;
      G.relocate(p, m.to);
      const hop = () => {
        const to = m.path[i], far = Math.abs((to >> 3) - (at >> 3));
        sh.move(p.o, G.X(to), G.T, G.Z(to), { dur: 0.3 + 0.06 * far, lift: sq * (far > 1 ? 0.75 : 0.4), settle: sq * 0.035, delay: i ? 0.1 : 0, done: () => {
          if (m.caps[i] !== undefined) G.capture(m.caps[i], prev.turn);
          at = to; i++; if (i < m.path.length) hop(); else if (crowned) crown(p);
        } });
      };
      hop();
    },
    pointer: G.pointer, update: G.update, holding: G.holding,
    cancel() { G.cancel(); },
    spot: G.spot, shown: () => G.shown((c) => ({ 1: 'x', 2: 'X', '-1': 'o', '-2': 'O' }[c])),
  };
}

// ---------------------------------------------------------------- four in a row: an upright grid, discs dropped in from the top
function fourView(sh) {
  const { THREE, S, group } = sh, L = GAMES.four, p = 0.105 * S;
  const rh = 0.4 * p, rd = 0.455 * p, td = 0.16 * p, gap = 0.22 * p, pt = 0.07 * p, Wd = 7.5 * p, y0 = 0.45 * p, yTop = y0 + 6.32 * p, yHold = yTop + 0.62 * p;
  const CX = (c) => (c - 3) * p, CY = (r) => y0 + 0.2 * p + (r + 0.5) * p;
  // the frame: two plates with 42 holes, side posts on feet, a bar that closes the bottom
  const shape = new THREE.Shape(); shape.moveTo(-Wd / 2, y0); shape.lineTo(Wd / 2, y0); shape.lineTo(Wd / 2, yTop); shape.lineTo(-Wd / 2, yTop); shape.closePath();
  for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) { const h = new THREE.Path(); h.absarc(CX(c), CY(r), rh, 0, Math.PI * 2, true); shape.holes.push(h); }
  const plateG = new THREE.ExtrudeGeometry(shape, { depth: pt, bevelEnabled: false, curveSegments: 20 });
  const frameM = sh.mat('frame', { color: 0x1d5140, rough: 0.5 });
  const parts = [];
  const add = (g, x, y, z) => { const m = new THREE.Mesh(g, frameM); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); parts.push(m); return m; };
  add(plateG, 0, 0, gap / 2); add(plateG, 0, 0, -gap / 2 - pt);
  const postG = new THREE.BoxGeometry(0.24 * p, yTop + 0.1 * p, gap + 2 * pt + 0.1 * p), footG = new THREE.BoxGeometry(0.34 * p, 0.3 * p, 3.2 * p), barG = new THREE.BoxGeometry(Wd, 0.16 * p, gap);
  for (const sgn of [-1, 1]) { add(postG, sgn * (Wd / 2 + 0.12 * p), (yTop + 0.1 * p) / 2, 0); add(footG, sgn * (Wd / 2 + 0.12 * p), 0.15 * p, 0); }
  add(barG, 0, y0 + 0.12 * p, 0);
  // a disc: raised rim, dished faces; modelled lying flat, stood up when it goes over the grid
  const t = td / 2, discG = sh.lathe([[0, -t * 0.6], [rd * 0.7, -t * 0.6], [rd * 0.77, -t], [rd * 0.96, -t], [rd, -t * 0.55], [rd, t * 0.55], [rd * 0.96, t], [rd * 0.77, t], [rd * 0.7, t * 0.6], [0, t * 0.6]], 40);
  const mats = [sh.mat('pieceA', { color: 0xa8281e, rough: 0.4 }), sh.mat('pieceB', { color: 0xe2b93f, rough: 0.4 })];
  const REST = [[0.34 * S, t, 0.36 * S], [-0.34 * S, t, -0.36 * S]];
  const cells = new Array(42).fill(null), discs = [], hands = [null, null];
  function disc(side) { const o = new THREE.Mesh(discG, mats[side]); o.castShadow = true; group.add(o); const d = { o, side }; discs.push(d); return d; }
  // overlays: a ghost where the disc in the hand would land, rings on a winning four
  const ghost = new THREE.Mesh(new THREE.CircleGeometry(rh, 28), sh.overlay(0xfff2c0, 0.22)); ghost.visible = false; ghost.position.z = gap / 2 + pt * 0.5; ghost.renderOrder = 2; group.add(ghost);
  const ringG = new THREE.RingGeometry(rh * 1.03, rh * 1.2, 36), ringM = sh.overlay(0xfff6d0, 0.7), rings = [];
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(ringG, ringM); m.visible = false; m.position.z = gap / 2 + pt + 0.0006 * S; m.renderOrder = 2; group.add(m); rings.push(m); }

  let col = -1, dragging = false;
  function colAt(ray) {
    const dz = ray.direction.z; if (Math.abs(dz) < 1e-6) return -1;
    const k = -ray.origin.z / dz; if (k <= 0) return -1;
    const x = ray.origin.x + ray.direction.x * k, y = ray.origin.y + ray.direction.y * k;
    if (y < 0 || y > yTop + 2.2 * p || Math.abs(x) > 3.85 * p) return -1;
    return clamp(Math.round(x / p + 3), 0, 6);
  }
  const open = (c) => c >= 0 && sh.pos.h[c] < 6;
  function drop(d, c, row, quick) {
    d.goal = Math.PI / 2;
    sh.move(d.o, CX(c), yHold, 0, { dur: quick ? 0.09 : 0.5, lift: quick ? 0 : 0.12 * S, done: () => {
      d.o.rotation.x = d.goal;
      sh.move(d.o, CX(c), CY(row), 0, { dur: 0.16 + 0.05 * (6 - row), fall: true, settle: 0.14 * p });
    } });
  }
  return {
    camera: { pos: [0, 1.0 * S, 2.0 * S], target: [0, 0.36 * S, 0] },
    sync(pos) {
      for (const d of discs) group.remove(d.o);
      discs.length = 0; cells.fill(null); hands[0] = hands[1] = null; col = -1; dragging = false; ghost.visible = false;
      for (const r of rings) r.visible = false;
      for (let i = 0; i < 42; i++) if (pos.b[i]) { const d = disc(pos.b[i] - 1); d.o.position.set(CX(i % 7), CY((i / 7) | 0), 0); d.o.rotation.x = Math.PI / 2; cells[i] = d; }
    },
    turn(phase) {
      const side = phase === 'you' ? 0 : phase === 'ai' ? 1 : -1;
      if (side >= 0 && !hands[side]) { const d = hands[side] = disc(side); d.o.position.set(REST[side][0] * 1.5, t, REST[side][2]); d.goal = 0; }
      if (phase === 'over') {
        const st = L.status(sh.pos);
        if (st.line) st.line.forEach((c, i) => { rings[i].visible = true; rings[i].position.x = CX(c % 7); rings[i].position.y = CY((c / 7) | 0); });
      }
    },
    play(m, prev, next, byHand) {
      const side = prev.turn, d = hands[side] || disc(side), row = prev.h[m.col];
      hands[side] = null; cells[row * 7 + m.col] = d; ghost.visible = false; col = -1;
      drop(d, m.col, row, byHand && Math.abs(d.o.position.y - yHold) < p);
    },
    pointer(ray, type) {
      const c = colAt(ray);
      if (type === 'move') { if (sh.phase !== 'you') { col = -1; return false; } if (c >= 0 || !dragging) col = c; return c >= 0 || dragging; }
      if (type === 'down') { if (sh.phase !== 'you' || c < 0) return false; col = c; dragging = true; return true; }
      if (type === 'up') {
        if (!dragging) return false; dragging = false;
        if (sh.phase === 'you' && open(c)) sh.commit(sh.legal.find((m) => m.col === c), true); else { col = -1; if (c >= 0) sh.say('That column is full'); }
        return true;
      }
      return false;
    },
    update(dt) {
      const k = sh.reduce ? 1 : 1 - Math.exp(-dt * 13);
      for (let s = 0; s < 2; s++) {
        const d = hands[s]; if (!d) continue;
        const up = s === 0 && sh.phase === 'you' && open(col), o = d.o;
        const gx = up ? CX(col) : REST[s][0], gy = up ? yHold : t, gz = up ? 0 : REST[s][2];
        o.position.x += (gx - o.position.x) * k; o.position.y += (gy - o.position.y) * k; o.position.z += (gz - o.position.z) * k;
        d.goal = up ? Math.PI / 2 : 0;
      }
      for (let i = 0; i < discs.length; i++) { const d = discs[i], r = d.o.rotation; if (d.goal !== undefined && r.x !== d.goal) { r.x += (d.goal - r.x) * k; if (Math.abs(d.goal - r.x) < 0.002) r.x = d.goal; } }
      const show = sh.phase === 'you' && open(col);
      ghost.visible = show; if (show) { ghost.position.x = CX(col); ghost.position.y = CY(sh.pos.h[col]); }
    },
    holding: () => dragging,
    cancel() { dragging = false; col = -1; },
    spot(n) { return n === 'rest' ? new THREE.Vector3(REST[0][0], t, REST[0][2]) : new THREE.Vector3(CX(Number(n) - 1), CY(2.5), gap / 2 + pt); },
    shown() { let out = ''; for (let r = 5; r >= 0; r--) { for (let c = 0; c < 7; c++) { const d = cells[r * 7 + c]; out += d ? 'xo'[d.side] : '.'; } if (r) out += '/'; } return out; },
  };
}

// ---------------------------------------------------------------- chess
// Staunton-ish men turned on the lathe, sizes in squares: [type] -> { g, R (base radius), H (height) }
function chessMen(THREE, sq) {
  const arc = (cy, r, a0, a1, n) => { const out = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; out.push([Math.max(0, r * Math.cos(a)), cy + r * Math.sin(a), 1]); } return out; };
  const base = (R) => [[0, 0], [R, 0], [R, 0.06, 1], [R * 0.94, 0.1, 1], [R * 0.8, 0.13], [R * 0.8, 0.165], [R * 0.66, 0.19, 1], [R * 0.5, 0.25, 1]];
  const turn = (pts) => lathe(THREE, pts.map(([r, y, s]) => [r * sq, y * sq, s]), 28);
  const box = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w * sq, h * sq, d * sq).rotateY(ry).translate(x * sq, y * sq, z * sq);
  const men = [null];
  men[1] = { R: 0.25, H: 0.75, g: turn([...base(0.25), [0.13, 0.38, 1], [0.105, 0.47], [0.19, 0.49], [0.19, 0.515], [0.1, 0.535], ...arc(0.635, 0.115, -55, 90, 7)]) };
  { // knight: a turned foot and a head cut from a board
    const sh = new THREE.Shape(), V = (x, y) => new THREE.Vector2(x * sq, y * sq);
    sh.moveTo(-0.15 * sq, 0.29 * sq); sh.splineThru([V(-0.19, 0.47), V(-0.165, 0.66), V(-0.085, 0.83), V(-0.02, 0.93)]); sh.lineTo(0.035 * sq, 0.86 * sq);
    sh.splineThru([V(0.11, 0.8), V(0.2, 0.69), V(0.225, 0.61)]); sh.lineTo(0.175 * sq, 0.555 * sq); sh.splineThru([V(0.1, 0.6), V(0.05, 0.56), V(0.085, 0.44), V(0.15, 0.29)]); sh.closePath();
    const head = new THREE.ExtrudeGeometry(sh, { depth: 0.17 * sq, bevelEnabled: true, bevelThickness: 0.04 * sq, bevelSize: 0.025 * sq, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, -0.085 * sq).rotateY(Math.PI / 2 + 0.6);
    men[2] = { R: 0.29, H: 0.93, g: merge(THREE, [turn([...base(0.29), [0.17, 0.27], [0.17, 0.3], [0, 0.3]]), head]) };
  }
  men[3] = { R: 0.29, H: 1.04, g: turn([...base(0.29), [0.15, 0.42, 1], [0.115, 0.6], [0.2, 0.62], [0.2, 0.65], [0.11, 0.67], [0.09, 0.69], [0.155, 0.77, 1], [0.15, 0.84, 1], [0.09, 0.93, 1], [0.035, 0.975], ...arc(1.0, 0.04, -40, 90, 5)]) };
  { const parts = [turn([...base(0.29), [0.185, 0.34, 1], [0.165, 0.56, 1], [0.2, 0.6], [0.245, 0.62], [0.245, 0.74], [0.18, 0.74], [0.18, 0.68], [0, 0.68]])];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; parts.push(box(0.065, 0.07, 0.11, 0.2125 * Math.cos(a), 0.775, 0.2125 * Math.sin(a), -a)); }
    men[4] = { R: 0.29, H: 0.81, g: merge(THREE, parts) }; }
  { const parts = [turn([...base(0.32), [0.17, 0.45, 1], [0.125, 0.74], [0.215, 0.76], [0.215, 0.79], [0.125, 0.81], [0.14, 0.9, 1], [0.215, 1.03], [0.185, 1.03], [0.12, 1.0, 1], [0.07, 1.07, 1], ...arc(1.115, 0.045, -50, 90, 5)])];
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; parts.push(new THREE.SphereGeometry(0.032 * sq, 8, 6).translate(0.2 * sq * Math.cos(a), 1.045 * sq, 0.2 * sq * Math.sin(a))); }
    men[5] = { R: 0.32, H: 1.16, g: merge(THREE, parts) }; }
  men[6] = { R: 0.33, H: 1.4, g: merge(THREE, [turn([...base(0.33), [0.18, 0.47, 1], [0.135, 0.82], [0.225, 0.84], [0.225, 0.87], [0.135, 0.89], [0.15, 0.99, 1], [0.225, 1.11], [0.195, 1.11], [0.11, 1.15, 1], [0, 1.18]]),
    box(0.05, 0.22, 0.045, 0, 1.28, 0), box(0.15, 0.05, 0.045, 0, 1.3, 0)]) };
  return men;
}
function chessView(sh) {
  const { THREE, S, group } = sh, sq = 0.09 * S, men = chessMen(THREE, sq);
  for (const m of men) if (m) sh.keep(m.g);
  const mats = [sh.mat('pieceA', { color: 0xe3d9bf, rough: 0.42 }), sh.mat('pieceB', { color: 0x4a3428, rough: 0.42 })], trayLen = [0, 0];
  const LETTER = '.pnbrqk';
  let promo = null;
  const A = {
    lift: sq * 0.45,
    codeAt: (pos, s) => pos.b[s],
    make(code) {
      const t = Math.abs(code), side = code > 0 ? 0 : 1, o = new THREE.Mesh(men[t].g, mats[side]);
      o.castShadow = o.receiveShadow = true; if (side) o.rotation.y = Math.PI;
      return { o, side, r: men[t].R * sq * 0.92, h: men[t].H * sq };
    },
    movable: (s) => !promo && sh.legal.some((m) => m.from === s),
    dests(s) { const out = []; for (const m of sh.legal) if (m.from === s && !out.some((d) => d.sq === m.to)) out.push({ sq: m.to, cap: !!m.cap }); return out; },
    drop(p, from, s) {
      const ms = sh.legal.filter((m) => m.from === from && m.to === s);
      if (ms.length === 1) { sh.commit(ms[0], true); return; }
      // a pawn on the last row: the four pieces it may become hang over the square; click one (anywhere else takes the move back)
      const cx = clamp(G.X(s), -2.2 * sq, 2.2 * sq);
      const opts = [5, 2, 4, 3].map((t, i) => {
        const o = new THREE.Mesh(men[t].g, mats[0]); o.castShadow = true; o.position.set(cx + (i - 1.5) * 0.85 * sq, G.T + 1.5 * sq, G.Z(s) + 0.5 * sq); group.add(o);
        return { o, t, m: ms.find((m) => m.promo === t), r: men[t].R * sq, h: men[t].H * sq };
      });
      promo = { p, from, opts };
      sh.move(p.o, G.X(s), G.T + sq * 0.3, G.Z(s), { dur: 0.1 }); sh.say('Choose a piece');
    },
    tray(by, n, p) { const sgn = by === 0 ? 1 : -1, w = p.r * 2.3, z = sgn * Math.max(-0.42 * S, 0.4 * S - trayLen[by] - w / 2); trayLen[by] += w; return [sgn * 0.452 * S, 0, z]; },
  };
  const G = gridBoard(sh, A);
  function closePromo(pick) {
    const pr = promo; promo = null; for (const op of pr.opts) group.remove(op.o);
    if (pick) sh.commit(pick.m, true); else { G.land(pr.p, pr.from); sh.say('Your move'); }
  }
  return {
    camera: { pos: [0, 1.2 * S, 1.2 * S], target: [0, 0, 0.04 * S] },
    sync(pos) { if (promo) for (const op of promo.opts) group.remove(op.o); promo = null; trayLen[0] = trayLen[1] = 0; G.sync(pos); },
    play(m, prev, next, byHand) {
      const p = G.at[m.from], side = prev.turn, t = Math.abs(prev.b[m.from]);
      const capSq = m.flag === 1 ? m.to + (side === 0 ? 8 : -8) : prev.b[m.to] ? m.to : -1;
      if (capSq >= 0) G.capture(capSq, side, byHand ? 0.05 : 0.2);
      G.relocate(p, m.to);
      const finish = !m.promo ? null : () => {          // the pawn leaves, the new piece is set down
        group.remove(p.o); const q = G.place(next.b[m.to], m.to); q.o.position.y = G.T + sq * 0.9;
        sh.move(q.o, G.X(m.to), G.T, G.Z(m.to), { dur: 0.22, fall: true, settle: sq * 0.035 });
      };
      if (byHand) G.land(p, m.to, finish);
      else { const d = Math.hypot(G.X(m.to) - G.X(m.from), G.Z(m.to) - G.Z(m.from)) / sq;
        sh.move(p.o, G.X(m.to), G.T, G.Z(m.to), { dur: 0.3 + 0.035 * d, lift: sq * (t === 2 ? 1.3 : 0.45), settle: sq * 0.035, done: finish }); }
      if (m.flag === 2 || m.flag === 3) {                 // castling: the rook hops over the king
        const rf = m.flag === 2 ? m.to + 1 : m.to - 2, rt = m.flag === 2 ? m.to - 1 : m.to + 1, rook = G.at[rf];
        G.relocate(rook, rt); sh.move(rook.o, G.X(rt), G.T, G.Z(rt), { dur: 0.38, lift: sq * 1.55, delay: byHand ? 0.12 : 0.3, settle: sq * 0.035 });
      }
    },
    pointer(ray, type) {
      if (!promo) return G.pointer(ray, type);
      let hit = null, bt = Infinity;
      for (const op of promo.opts) { const k = hitCyl(ray, op.o.position.x, op.o.position.z, op.o.position.y, op.o.position.y + op.h, op.r); if (k < bt) { bt = k; hit = op; } }
      if (type === 'down') { closePromo(hit); return true; }
      return !!hit;
    },
    update: G.update, holding: () => G.holding() || !!promo,
    cancel() { if (promo) closePromo(null); G.cancel(); },
    spot(n) {
      if (n.startsWith('promo:')) { const op = promo && promo.opts.find((x) => LETTER[x.t] === n[6]); return op ? op.o.position.clone().setY(op.o.position.y + op.h * 0.4) : new THREE.Vector3(); }
      return G.spot(n);
    },
    shown: () => G.shown((c) => (c > 0 ? LETTER[c].toUpperCase() : LETTER[-c])),
  };
}

// ---------------------------------------------------------------- backgammon
function backgammonView(sh) {
  const { THREE, S, group } = sh, L = GAMES.backgammon;
  const W = 0.96 * S, D = 0.72 * S, T = 0.012 * S, wall = 0.02 * S, rimH = 0.03 * S, pw = 0.79 * S / 12, R = 0.0295 * S, TH = 0.011 * S, ZE = 0.34 * S;
  const BARX = -0.04 * S, TRAYX = 0.4275 * S, BARY = T + 0.006 * S, DS = 0.03 * S;
  const xCol = (c) => (c < 6 ? -0.46 * S + (c + 0.5) * pw : -0.015 * S + (c - 5.5) * pw);
  const colOf = (P) => (P <= 12 ? 12 - P : P - 13), sgnOf = (P) => (P <= 12 ? 1 : -1);
  // the board: a leather field with 24 points, a bar, a tray on the right, a rim all round
  const tex = sh.keep(canvasTex(THREE, 1024, 768, (g, w, h) => {
    const rnd = rng32(77), px = (x) => (x / W + 0.5) * w, pz = (z) => (z / D + 0.5) * h;
    g.fillStyle = '#b3976a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '60,40,20' : '255,240,200'},${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    for (let c = 0; c < 12; c++) for (const sg of [1, -1]) {
      g.fillStyle = (c + (sg > 0 ? 0 : 1)) & 1 ? '#6e1f1b' : '#2c4a3b';
      g.beginPath(); g.moveTo(px(xCol(c) - pw * 0.46), pz(sg * ZE)); g.lineTo(px(xCol(c) + pw * 0.46), pz(sg * ZE)); g.lineTo(px(xCol(c)), pz(sg * (ZE - 0.29 * S))); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(30,15,5,0.35)'; g.lineWidth = 1.5; g.stroke();
    }
    g.fillStyle = '#8a6c45'; g.fillRect(px(0.395 * S), 0, px(0.46 * S) - px(0.395 * S), h);
  }));
  const wood = sh.mat('frame', { color: 0x4a2c18 }), top = sh.mat('felt', { color: 0xffffff, map: tex });
  const base = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), [wood, wood, top, wood, wood, wood]); base.position.y = T / 2; base.receiveShadow = base.castShadow = true; group.add(base);
  const part = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); };
  part(wall, rimH, D, -W / 2 + wall / 2, rimH / 2, 0); part(wall, rimH, D, W / 2 - wall / 2, rimH / 2, 0);
  part(W - 2 * wall, rimH, wall, 0, rimH / 2, -D / 2 + wall / 2); part(W - 2 * wall, rimH, wall, 0, rimH / 2, D / 2 - wall / 2);
  part(0.05 * S, BARY, D - 2 * wall, BARX, BARY / 2, 0); part(0.015 * S, rimH * 0.8, D - 2 * wall, 0.3875 * S, rimH * 0.4, 0);
  // checkers and dice
  const chG = sh.lathe([[0, 0], [R * 0.95, 0], [R, TH * 0.2, 1], [R, TH * 0.8, 1], [R * 0.95, TH], [R * 0.8, TH], [R * 0.76, TH * 0.8], [R * 0.5, TH * 0.8], [R * 0.46, TH], [0, TH]], 40);
  const mats = [sh.mat('pieceA', { color: 0xe6dcc3, rough: 0.4 }), sh.mat('pieceB', { color: 0x3a2620, rough: 0.4 })];
  const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
  const face = (v) => sh.mat('dice', { color: 0xffffff, map: sh.keep(canvasTex(THREE, 64, 64, (g) => { g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1c1612'; for (const [x, y] of PIPS[v]) { g.beginPath(); g.arc(32 + x * 17, 32 + y * 17, 6.5, 0, 7); g.fill(); } })) });
  const dieG = sh.keep(new THREE.BoxGeometry(DS, DS, DS)), dieM = [2, 5, 1, 6, 3, 4].map(face);                    // +x -x +y -y +z -z
  const UP = [null, [0, 0], [0, Math.PI / 2], [-Math.PI / 2, 0], [Math.PI / 2, 0], [0, -Math.PI / 2], [Math.PI, 0]];       // [rot x, rot z] that turns value v up
  const dice = [0, 1].map(() => { const o = new THREE.Mesh(dieG, dieM); o.castShadow = o.receiveShadow = true; group.add(o); return { o, v: 1, yaw: 0, spin: null }; });
  const dieRest = (side, i) => [side === 0 ? (0.13 + i * 0.085) * S : (-0.33 + i * 0.085) * S, T + DS / 2, (i ? -0.004 : 0.006) * S];
  const timer = new THREE.Object3D();
  // where the k-th checker of a stack sits: five in a row, then a second layer in the gaps, then a third
  const pt = []; for (let i = 0; i <= 24; i++) pt.push([]);
  const bar = [[], []], off = [[], []], v3 = new THREE.Vector3();
  function slot(loc, side, k, out) {
    if (loc === 25) return out.set(BARX, BARY + k * TH, (side === 0 ? 1 : -1) * 0.08 * S);
    if (loc === 0) return out.set(TRAYX, T + (k % 5) * TH, (side === 0 ? 1 : -1) * (ZE - R - Math.floor(k / 5) * (2 * R + 0.004 * S)));
    const layer = k < 5 ? 0 : k < 9 ? 1 : k < 12 ? 2 : 3, j = k - [0, 5, 9, 12][layer];
    return out.set(xCol(colOf(loc)), T + layer * TH, sgnOf(loc) * (ZE - R * (1 + layer) - j * 2 * R));
  }
  const stackOf = (loc, side) => (loc === 25 ? bar[side] : loc === 0 ? off[side] : pt[loc]);
  const phys = (side, p) => (p === 0 || p === 25 ? p : side === 0 ? p : 25 - p);                   // a mover's point -> the visitor's numbering
  function checker(side, loc) { const o = new THREE.Mesh(chG, mats[side]); o.castShadow = o.receiveShadow = true; group.add(o); const st = stackOf(loc, side); slot(loc, side, st.length, o.position); const c = { o, side }; st.push(c); return c; }
  const all = () => [...pt.flat(), ...bar.flat(), ...off.flat()];
  function setDie(d, v) { d.v = v; d.o.rotation.set(UP[v][0], d.yaw, UP[v][1], 'YXZ'); }
  function dieScales(s) {
    const dbl = s.rolled[0] === s.rolled[1];
    for (let i = 0; i < 2; i++) { const used = s.phase === 'move' && (dbl ? s.dice.length <= (i ? 0 : 2) : !s.dice.includes(s.rolled[i])); dice[i].o.scale.setScalar(used ? 0.62 : 1); dice[i].o.position.y = T + DS / 2 * (used ? 0.62 : 1); }
  }
  // hints
  const hintM = sh.overlay(0xfff2c0, 0.5), hints = [];
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(R * 0.45, 20).rotateX(-Math.PI / 2), hintM); m.visible = false; m.renderOrder = 2; group.add(m); hints.push(m); }
  const clearHints = () => { for (const h of hints) h.visible = false; };

  let held = null, pending = [], diceSide = 0;
  const pp = new THREE.Vector3();
  function boardPoint(ray) { const dy = ray.direction.y; if (Math.abs(dy) < 1e-6) return false; const k = (T + TH - ray.origin.y) / dy; if (k <= 0) return false; pp.set(ray.origin.x + ray.direction.x * k, T, ray.origin.z + ray.direction.z * k); return true; }
  function locate(x, z) {                        // -> 1..24, 25 the bar, 0 the tray, -1 nowhere
    if (Math.abs(z) > D / 2 + 0.05 * S || x < -W / 2 - 0.02 * S) return -1;
    if (x > 0.385 * S) return x < W / 2 + 0.06 * S ? 0 : -1;
    if (x >= -0.065 * S && x < -0.015 * S) return 25;
    const c = x < -0.065 * S ? Math.floor((x + 0.46 * S) / pw) : 6 + Math.floor((x + 0.015 * S) / pw);
    if (c < 0 || c > 11) return -1;
    return z > 0 ? 12 - c : 13 + c;
  }
  const canMove = () => sh.phase === 'you' && sh.pos.phase === 'move';
  function dests(from) {                         // where this checker can end up with one or more of the dice: [{ to, chain: [keys] }]
    const out = [];
    const walk = (s, moves, at, chain) => {
      for (const m of moves.filter((x) => x.from === at).sort((a, b) => a.die - b.die)) {
        const ch = chain.concat(m.key), ex = out.find((d) => d.to === m.to);
        if (!ex) out.push({ to: m.to, chain: ch }); else if (ch.length < ex.chain.length) ex.chain = ch;      // the fewest dice that get there
        if (m.to === 0 || ch.length > 3) continue;
        const n = L.apply(s, m); if (n.turn === 0 && n.phase === 'move') walk(n, L.legal(n), m.to, ch);
      }
    };
    walk(sh.pos, sh.legal, from, []);
    return out;
  }
  function pick(ray) {
    let best = -1, bt = Infinity;
    for (const m of sh.legal) { const st = stackOf(m.from, 0), c = st[st.length - 1]; if (!c) continue; const k = hitCyl(ray, c.o.position.x, c.o.position.z, c.o.position.y, c.o.position.y + TH, R); if (k < bt) { bt = k; best = m.from; } }
    if (best < 0 && boardPoint(ray)) { const loc = locate(pp.x, pp.z); if (sh.legal.some((m) => m.from === loc)) best = loc; }
    return best;
  }
  function aim(ray) { if (!boardPoint(ray)) return; held.tx = clamp(pp.x, -0.5 * S, 0.5 * S); held.tz = clamp(pp.z, -0.5 * S, 0.5 * S); if (locate(held.tx, held.tz) !== held.from) held.away = true; }
  function grab(from, ray) {
    const st = stackOf(from, 0), c = st[st.length - 1]; sh.stop(c.o);
    held = { c, from, drag: true, second: false, away: false, tx: c.o.position.x, tz: c.o.position.z, dests: dests(from) };
    held.dests.forEach((d, i) => { const h = hints[i]; if (!h) return; h.visible = true; slot(d.to, 0, stackOf(d.to, 0).length, h.position); h.position.y = (d.to === 0 ? T : h.position.y) + 0.0005 * S + (pt[d.to] && pt[d.to].length && pt[d.to][0].side === 1 ? TH : 0); });
    aim(ray);
  }
  function putBack() { if (!held) return; const h = held, st = stackOf(h.from, 0); held = null; clearHints(); slot(h.from, 0, st.length - 1, v3); h.c.o.rotation.set(0, 0, 0); sh.move(h.c.o, v3.x, v3.y, v3.z, { dur: 0.16, settle: TH * 0.3 }); }
  function hitDice(ray) { for (const d of dice) if (hitCyl(ray, d.o.position.x, d.o.position.z, T, T + DS * 1.5, DS * 1.3) < Infinity) return true; return false; }
  function throwDice(vals, side) {
    diceSide = side;
    dice.forEach((d, i) => {
      const r = dieRest(side, i); d.yaw = (sh.rnd() - 0.5) * 1.2; setDie(d, vals[i]); d.o.scale.setScalar(1);
      if (sh.reduce) { d.o.position.set(r[0], r[1], r[2]); return; }
      d.o.position.set(r[0] + (sh.rnd() - 0.5) * 0.05 * S, T + 0.1 * S, (side === 0 ? 1 : -1) * 0.3 * S);
      d.spin = { t: 0, x: (2 + Math.floor(sh.rnd() * 2)) * Math.PI * 2 * (side === 0 ? -1 : 1), z: (sh.rnd() < 0.5 ? -1 : 1) * Math.PI * 2, y: (sh.rnd() - 0.5) * 6 };
      sh.move(d.o, r[0], r[1], r[2], { dur: 0.55 + i * 0.07, lift: 0.03 * S, settle: DS * 0.35 });
    });
  }
  return {
    camera: { pos: [0, 1.28 * S, 1.02 * S], target: [0, 0, 0.03 * S] },
    sync(pos) {
      for (const c of all()) group.remove(c.o);
      for (const st of pt) st.length = 0; bar[0].length = bar[1].length = off[0].length = off[1].length = 0; held = null; pending = []; clearHints();
      for (let P = 1; P <= 24; P++) { const v = pos.pts[P - 1]; for (let i = 0; i < Math.abs(v); i++) checker(v > 0 ? 0 : 1, P); }
      for (const side of [0, 1]) { for (let i = 0; i < pos.bar[side]; i++) checker(side, 25); for (let i = 0; i < pos.off[side]; i++) checker(side, 0); }
      diceSide = pos.turn;
      dice.forEach((d, i) => { const r = dieRest(diceSide, i); sh.stop(d.o); d.spin = null; d.yaw = (i ? -0.35 : 0.25); setDie(d, pos.rolled[i] || 1); d.o.position.set(r[0], r[1], r[2]); });
      dieScales(pos);
    },
    chance(me) { if (sh.pos.phase !== 'roll') return false; me.move = { roll: true, dice: sh.roll2(), key: 'roll' }; me.wait = Math.min(me.wait, 0.45); return true; },
    turn(phase) {
      const s = sh.pos, side = s.turn;
      if (phase !== 'over' && side !== diceSide) {                    // the dice go over to the side that throws next
        diceSide = side;
        dice.forEach((d, i) => { const r = dieRest(side, i); d.o.scale.setScalar(1); sh.move(d.o, r[0], r[1], r[2], { dur: 0.4, lift: 0.05 * S, delay: i * 0.05 }); });
      }
      if (phase === 'you' && pending.length) { const m = sh.legal.find((x) => x.key === pending[0]); pending.shift(); if (m) sh.commit(m, false); else pending = []; }
    },
    play(m, prev, next, byHand) {
      const side = prev.turn;
      if (m.roll) {
        throwDice(m.dice, side);
        if (next.skipped >= 0) { sh.say(next.skipped === 0 ? 'You cannot move' : 'Opponent cannot move'); sh.move(timer, 0, 0, 0, { dur: 1.4 }); }
        return;
      }
      const from = phys(side, m.from), to = phys(side, m.to), src = stackOf(from, side), c = src.pop();
      if (m.hit) { const v = pt[to].pop(), b = bar[1 - side]; slot(25, 1 - side, b.length, v3); b.push(v); sh.move(v.o, v3.x, v3.y, v3.z, { dur: 0.4, lift: 0.06 * S, delay: byHand ? 0.05 : 0.22, settle: TH * 0.3 }); }
      const dst = stackOf(to, side); slot(to, side, dst.length, v3); dst.push(c); c.o.rotation.set(0, 0, 0);
      const far = Math.hypot(v3.x - c.o.position.x, v3.z - c.o.position.z) / S;
      sh.move(c.o, v3.x, v3.y, v3.z, byHand ? { dur: 0.1 + far * 0.3, settle: TH * 0.35 } : { dur: 0.3 + far * 0.45, lift: 0.05 * S + far * 0.05 * S, settle: TH * 0.35 });
      dieScales(next);
    },
    pointer(ray, type) {
      if (type === 'down') {
        if (sh.phase === 'you' && sh.pos.phase === 'roll') { if (!hitDice(ray)) return false; sh.commit({ roll: true, dice: sh.roll2(), key: 'roll' }, true); return true; }
        if (!canMove()) return false;
        const from = pick(ray);
        if (held && !held.drag) { if (from >= 0 && from !== held.from) { putBack(); grab(from, ray); return true; } held.drag = true; held.second = true; aim(ray); return true; }
        if (from < 0) return false;
        grab(from, ray); return true;
      }
      if (type === 'move') {
        if (held && held.drag) { aim(ray); return true; }
        if (sh.phase === 'you' && sh.pos.phase === 'roll') return hitDice(ray);
        if (!canMove()) return false;
        return !!held || pick(ray) >= 0;
      }
      if (type === 'up') {
        if (!held || !held.drag) return false;
        aim(ray); held.drag = false;
        const loc = locate(held.tx, held.tz), d = held.dests.find((x) => x.to === loc);
        if (d) { held = null; clearHints(); pending = d.chain.slice(1); sh.commit(sh.legal.find((x) => x.key === d.chain[0]), true); }
        else if (loc === held.from && !held.second && !held.away) { /* stays picked */ } else putBack();
        return true;
      }
      return false;
    },
    update(dt) {
      for (let i = 0; i < 2; i++) { const d = dice[i], sp = d.spin; if (!sp) continue;
        sp.t = Math.min(1, sp.t + dt / (0.55 + i * 0.07)); const k = 1 - smooth(sp.t);
        d.o.rotation.set(UP[d.v][0] + sp.x * k, d.yaw + sp.y * k, UP[d.v][1] + sp.z * k, 'YXZ'); if (sp.t >= 1) d.spin = null; }
      if (!held) return;
      const o = held.c.o, k = sh.reduce ? 1 : 1 - Math.exp(-dt * 20), st = stackOf(held.from, 0);
      slot(held.from, 0, st.length - 1, v3);
      const gx = held.drag ? held.tx : v3.x, gz = held.drag ? held.tz : v3.z, gy = held.drag ? T + 0.05 * S : v3.y + 0.02 * S;
      const vx = (gx - o.position.x) * k, vz = (gz - o.position.z) * k;
      o.position.x += vx; o.position.z += vz; o.position.y += (gy - o.position.y) * k;
      if (!sh.reduce && dt > 0) { const c = 0.5 / (S * Math.max(dt, 0.008)); o.rotation.z += (clamp(-vx * c, -0.3, 0.3) - o.rotation.z) * 0.25; o.rotation.x += (clamp(vz * c, -0.3, 0.3) - o.rotation.x) * 0.25; }
    },
    holding: () => !!held,
    cancel() { putBack(); pending = []; },
    spot(n) {
      const top = (loc, next) => { const st = stackOf(loc, 0), out = new THREE.Vector3(); slot(loc, 0, Math.max(0, st.length - (next ? 0 : 1)), out); out.y += TH; return out; };
      if (n === 'dice') return dice[0].o.position.clone();
      if (n === 'off') return top(0, true); if (n === 'bar') return top(25, false);
      return top(Number(n.replace(/\D/g, '')), n.startsWith('to'));
    },
    shown: () => `${bar[0].length},${bar[1].length}|${off[0].length},${off[1].length}|${pt.slice(1).map((st) => (st.length && st[0].side === 1 ? -st.length : st.length)).join(',')}`,
  };
}

const VIEWS = { checkers: checkersView, four: fourView, chess: chessView, backgammon: backgammonView };

// ---------------------------------------------------------------- the boxes the games come in
const BOX_ART = {
  checkers: { bg: '#7c1f1a', ink: '#f3e7c8', sub: 'The classic game of jumps and kings' },
  four: { bg: '#1d5140', ink: '#f1d77a', sub: 'Drop a disc, line up four' },
  chess: { bg: '#20231f', ink: '#e9e1c7', sub: 'The royal game' },
  backgammon: { bg: '#5a3418', ink: '#f0d9a8', sub: 'Dice, points and the bar' },
};
function boxPicture(g, kind, x, y, s, ink) {            // a plain pictogram: no artwork, no logos
  g.save(); g.translate(x, y);
  if (kind === 'checkers' || kind === 'chess') {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.fillStyle = (r + c) & 1 ? 'rgba(0,0,0,0.45)' : ink; g.fillRect(c * s / 4, r * s / 4, s / 4, s / 4); }
    if (kind === 'checkers') { for (const [c, r, col] of [[1, 2, '#b3261c'], [2, 1, '#1b1b1b'], [3, 2, '#b3261c']]) { g.fillStyle = col; g.beginPath(); g.arc((c + 0.5) * s / 4, (r + 0.5) * s / 4, s * 0.095, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.stroke(); } }
    else { g.fillStyle = '#b8862f'; const u = s / 4; g.beginPath(); g.arc(1.5 * u, 1.9 * u, u * 0.3, 0, 7); g.fill(); g.beginPath(); g.moveTo(1.2 * u, 2.9 * u); g.lineTo(1.35 * u, 2.1 * u); g.lineTo(1.65 * u, 2.1 * u); g.lineTo(1.8 * u, 2.9 * u); g.closePath(); g.fill(); g.fillRect(1.05 * u, 2.85 * u, 0.9 * u, 0.2 * u); }
  } else if (kind === 'four') {
    g.fillStyle = '#143b2e'; g.fillRect(0, s * 0.1, s, s * 0.8);
    const cols = ['#e2b93f', '#b5332a'];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { const f = (c * 7 + r * 3) % 5; g.fillStyle = r > 1 || f < 2 ? cols[(c + r) & 1] : '#0b241c'; g.beginPath(); g.arc((c + 0.5) * s / 5, s * 0.1 + (r + 0.5) * s * 0.2, s * 0.075, 0, 7); g.fill(); }
  } else {
    g.fillStyle = '#2d5a3a'; g.fillRect(0, s * 0.08, s, s * 0.84);
    for (let i = 0; i < 6; i++) { g.fillStyle = i & 1 ? '#f0d9a8' : '#7c1f1a'; const w = s / 6;
      g.beginPath(); g.moveTo(i * w, s * 0.08); g.lineTo((i + 1) * w, s * 0.08); g.lineTo((i + 0.5) * w, s * 0.46); g.closePath(); g.fill();
      g.fillStyle = i & 1 ? '#7c1f1a' : '#f0d9a8'; g.beginPath(); g.moveTo(i * w, s * 0.92); g.lineTo((i + 1) * w, s * 0.92); g.lineTo((i + 0.5) * w, s * 0.54); g.closePath(); g.fill(); }
  }
  g.restore();
}
export function createGameBox(kind, { THREE, size = 0.26, material } = {}) {
  const L = GAMES[kind]; if (!L) throw new Error(`boardgames: unknown game '${kind}'`);
  const art = BOX_ART[kind], w = size, d = size * 0.62, h = size * 0.13;
  const mk = (p) => (material ? material({ ...p, role: 'box' }) : new THREE.MeshStandardMaterial({ color: p.color ?? 0xffffff, map: p.map || null, roughness: 0.7 }));
  const font = (px, bold = true) => `${bold ? 'bold ' : ''}${px}px Georgia, "Times New Roman", serif`;
  const lid = canvasTex(THREE, 640, 400, (g, W2, H2) => {
    g.fillStyle = art.bg; g.fillRect(0, 0, W2, H2);
    g.strokeStyle = art.ink; g.globalAlpha = 0.7; g.lineWidth = 4; g.strokeRect(16, 16, W2 - 32, H2 - 32); g.globalAlpha = 1;
    boxPicture(g, kind, 44, 110, 230, art.ink);
    g.fillStyle = art.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = L.title.toUpperCase().split(' '), lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : [words.join(' ')];
    let px = 64; g.font = font(px); while (px > 24 && Math.max(...lines.map((t) => g.measureText(t).width)) > 300) { px -= 2; g.font = font(px); }
    lines.forEach((t, i) => g.fillText(t, 455, 190 + (i - (lines.length - 1) / 2) * px * 1.1));
    g.font = font(17, false); g.globalAlpha = 0.85; g.fillText(art.sub, W2 / 2, 62); g.fillText('For 2 players · Ages 6 and up', W2 / 2, H2 - 42); g.globalAlpha = 1;
  });
  const side = canvasTex(THREE, 512, 64, (g, W2, H2) => {
    g.fillStyle = art.bg; g.fillRect(0, 0, W2, H2); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, W2, H2);
    g.fillStyle = art.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(34); g.fillText(L.title.toUpperCase(), W2 / 2, H2 / 2 + 2);
  });
  const plain = mk({ color: new THREE.Color(art.bg).multiplyScalar(0.8).getHex() }), label = mk({ map: side }), topM = mk({ map: lid });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [plain, plain, topM, plain, label, label]);
  box.position.y = h / 2; box.castShadow = box.receiveShadow = true;
  const g = new THREE.Group(); g.name = 'gamebox_' + kind; g.add(box);
  g.userData = { kind, title: L.title, height: h, width: w, depth: d, dispose() { box.geometry.dispose(); lid.dispose(); side.dispose(); for (const m of [plain, label, topM]) m.dispose(); } };
  return g;
}
