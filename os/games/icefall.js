// Icefall: blocks of ice, two to five cells big, drop into a narrow well. A full row breaks off and scores;
// several at once score much more. From level 2 the glacier creeps: every so often a row of rubble with one
// gap pushes up from below. The run ends when a new block has no room. All art is drawn here.

import { drawText, inRect } from './kit.js';

const W = 320, H = 240, C = 14, COLS = 9, ROWS = 15, X0 = 97, Y0 = 22;
// the block set: cells in a box, a colour, how often it comes
const SHAPES = [
  { c: [[0, 0], [1, 0]], col: '#e8f6ff', w: 2 },
  { c: [[0, 0], [1, 0], [2, 0]], col: '#8fd8f0', w: 3 },
  { c: [[0, 0], [0, 1], [1, 1]], col: '#58b8e8', w: 3 },
  { c: [[0, 0], [1, 0], [0, 1], [1, 1]], col: '#b8a8f0', w: 2 },
  { c: [[0, 0], [1, 0], [2, 0], [1, 1]], col: '#48d0c0', w: 2 },
  { c: [[1, 0], [2, 0], [0, 1], [1, 1]], col: '#7890f0', w: 1.5 },
  { c: [[0, 0], [1, 0], [1, 1], [2, 1]], col: '#f0a8d8', w: 1.5 },
  { c: [[0, 0], [0, 1], [0, 2], [1, 2]], col: '#4898d8', w: 1.5 },
  { c: [[1, 0], [1, 1], [1, 2], [0, 2]], col: '#98e0b0', w: 1.5 },
  { c: [[0, 0], [1, 0], [2, 0], [3, 0]], col: '#d0f0f8', w: 1.5 },
  { c: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], col: '#f0d890', w: 0.7 },
];
const TOTAL_W = SHAPES.reduce((s, p) => s + p.w, 0);
const RUBBLE = '#6a7890';
const ROW_SCORE = [0, 100, 250, 450, 700, 1000];
const BTN_TURN = [240, 118, 72, 34], BTN_DROP = [240, 160, 72, 34];
const EV_LOCK = { sfx: 'tick' }, EV_ROWS = { sfx: 'point' }, EV_MANY = { sfx: 'win' }, EV_CREEP = { sfx: 'bad' }, EV_END = { sfx: 'crash' };

function rotated(cells, cw) {             // quarter turn inside its own box
  let h = 0, w = 0;
  for (const [x, y] of cells) { if (x + 1 > w) w = x + 1; if (y + 1 > h) h = y + 1; }
  return cells.map(([x, y]) => (cw ? [h - 1 - y, x] : [y, w - 1 - x]));
}
const widthOf = cells => cells.reduce((m, c) => Math.max(m, c[0] + 1), 0);

export default {
  id: 'icefall', title: 'Icefall', w: W, h: H, file: 'ICEFALL',
  about: 'Falling blocks of ice in a narrow well.',
  blurb: ['FIT THE FALLING ICE TOGETHER.', 'A FULL ROW BREAKS OFF. MIND THE CREEPING RUBBLE.'],
  controls: ['LEFT / RIGHT MOVE   UP TURNS   DOWN FASTER', 'SPACE DROPS   OR DRAG THE BLOCK AND TAP IT'],
  howto: 'Blocks of ice fall into the well. Move them with Left / Right, turn them with Up (X turns the other way), hurry them with Down, and drop them at once with Space.\n\nWith a pointer: drag in the well to move the block, tap the block to turn it, and use the TURN and DROP buttons.\n\nA full row breaks off; several rows at once score much more. From level 2 the glacier pushes rubble up from below. The run ends when a new block has no room.',
  bounds: { max: 3000000, perSec: 3000 },
  create({ rnd }) {
    let state = 'title', score = 0, rows = 0, level = 1, message = '';
    const grid = new Array(COLS * ROWS).fill(null);         // colour string or null
    let cur = null, next = null, px = 0, py = 0, fall = 0, das = 0, dasDir = 0, dragT = 0, clearT = 0, creep = 0, endT = 0, flashRows = [];
    const at = (x, y) => (x < 0 || x >= COLS || y >= ROWS ? RUBBLE : y < 0 ? null : grid[y * COLS + x]);
    const fits = (cells, x, y) => cells.every(([cx, cy]) => !at(x + cx, y + cy));

    function pick() {
      let t = rnd() * TOTAL_W;
      for (const s of SHAPES) { t -= s.w; if (t <= 0) return { cells: s.c, col: s.col }; }
      return { cells: SHAPES[0].c, col: SHAPES[0].col };
    }
    function spawn() {
      cur = next || pick(); next = pick();
      px = Math.floor((COLS - widthOf(cur.cells)) / 2); py = 0; fall = 0;
      if (!fits(cur.cells, px, py)) { message = 'NO ROOM LEFT'; endT = 0.6; return false; }
      return true;
    }
    function reset() {
      grid.fill(null); score = 0; rows = 0; level = 1; message = ''; clearT = 0; endT = 0; creep = 0; flashRows = [];
      next = null; spawn();
    }
    reset();

    const speed = () => Math.max(0.07, 0.75 - (level - 1) * 0.065);       // seconds per row
    const creepEvery = () => Math.max(9, 22 - level * 1.5);
    function move(dx) { if (cur && fits(cur.cells, px + dx, py)) { px += dx; return true; } return false; }
    function turn(cw) {
      const c = rotated(cur.cells, cw), shift = Math.floor((widthOf(cur.cells) - widthOf(c)) / 2);
      for (const dy of [0, -1]) for (const dx of [0, -1, 1, -2, 2]) {
        if (fits(c, px + shift + dx, py + dy)) { cur.cells = c; px += shift + dx; py += dy; return true; }
      }
      return false;
    }
    function landing() { let y = py; while (fits(cur.cells, px, y + 1)) y++; return y; }
    function lock() {
      for (const [cx, cy] of cur.cells) if (py + cy >= 0) grid[(py + cy) * COLS + px + cx] = cur.col;
      cur = null;
      flashRows = [];
      for (let y = 0; y < ROWS; y++) { let full = true; for (let x = 0; x < COLS; x++) if (!grid[y * COLS + x]) { full = false; break; } if (full) flashRows.push(y); }
      if (flashRows.length) { clearT = 0.28; return flashRows.length > 1 ? EV_MANY : EV_ROWS; }
      return spawn() ? EV_LOCK : EV_END;
    }
    function collapse() {
      const n = flashRows.length;
      for (const y of flashRows) { for (let yy = y; yy > 0; yy--) for (let x = 0; x < COLS; x++) grid[yy * COLS + x] = grid[(yy - 1) * COLS + x]; for (let x = 0; x < COLS; x++) grid[x] = null; }
      flashRows = [];
      score += ROW_SCORE[Math.min(n, 5)] * level;
      rows += n; level = 1 + Math.floor(rows / 6);
    }
    function pushRubble() {
      for (let x = 0; x < COLS; x++) if (grid[x]) { message = 'BURIED BY THE GLACIER'; endT = 0.6; return false; }
      for (let y = 0; y < ROWS - 1; y++) for (let x = 0; x < COLS; x++) grid[y * COLS + x] = grid[(y + 1) * COLS + x];
      const gap = Math.floor(rnd() * COLS);
      for (let x = 0; x < COLS; x++) grid[(ROWS - 1) * COLS + x] = x === gap ? null : RUBBLE;
      if (cur && !fits(cur.cells, px, py)) { if (fits(cur.cells, px, py - 1)) py--; else { message = 'BURIED BY THE GLACIER'; endT = 0.6; return false; } }
      return true;
    }

    function cell(g, x, y, col, ghost) {
      if (ghost) { g.fillStyle = 'rgba(200,230,255,0.22)'; g.fillRect(x + 1, y + 1, C - 2, C - 2); return; }
      g.fillStyle = col; g.fillRect(x, y, C, C);
      if (col === RUBBLE) { g.fillStyle = '#4a566c'; g.fillRect(x + 2, y + 8, 5, 3); g.fillRect(x + 8, y + 3, 4, 4); g.fillStyle = '#8a98b0'; g.fillRect(x + 2, y + 2, 4, 3); return; }
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x, y, C, 2); g.fillRect(x, y, 2, C);
      g.fillStyle = 'rgba(10,40,90,0.35)'; g.fillRect(x, y + C - 2, C, 2); g.fillRect(x + C - 2, y, 2, C);
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x + 4, y + 4, 3, 1); g.fillRect(x + 4, y + 5, 1, 2);
    }
    function button(g, r, label, hot) {
      g.fillStyle = '#9cc8f0'; g.fillRect(r[0], r[1], r[2], r[3]);
      g.fillStyle = hot ? '#2c5ca8' : '#143060'; g.fillRect(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2);
      drawText(g, label, r[0] + r[2] / 2, r[1] + r[3] / 2 - 7, '#f4f8ff', { scale: 2, align: 'center' });
    }

    return {
      start() { reset(); state = 'playing'; },
      update(dt, input) {
        if (state !== 'playing') return null;
        if (endT > 0) { endT -= dt; if (endT <= 0) state = 'over'; return null; }
        if (clearT > 0) { clearT -= dt; if (clearT <= 0) { collapse(); if (!spawn()) return EV_END; } return null; }
        let ev = null;
        const P = input.pressed, p = input.pointer;
        if (level >= 2) { creep += dt; if (creep >= creepEvery()) { creep = 0; if (!pushRubble()) return EV_END; ev = EV_CREEP; } }
        // sideways: one step on the press, then auto-repeat while held
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (P.has('left')) { move(-1); das = 0; dasDir = -1; } else if (P.has('right')) { move(1); das = 0; dasDir = 1; }
        else if (dir && dir === dasDir) { das += dt; while (das > 0.2) { das -= 0.05; move(dir); } } else dasDir = 0;
        if (P.has('up')) turn(true);
        if (P.has('b')) turn(false);
        let drop = P.has('a');
        if (p) {
          if (p.pressed && inRect(p.x, p.y, ...BTN_TURN)) turn(true);
          else if (p.pressed && inRect(p.x, p.y, ...BTN_DROP)) drop = true;
          else if (p.down && inRect(p.x, p.y, X0 - C, Y0, COLS * C + 2 * C, ROWS * C)) {
            const w = widthOf(cur.cells), col = Math.floor((p.x - X0) / C), want = Math.max(0, Math.min(COLS - w, col - Math.floor(w / 2)));
            if (p.pressed && col >= px && col < px + w) turn(true);              // a tap on the block turns it
            else { dragT += dt; if (p.pressed || dragT > 0.045) { dragT = 0; if (want !== px) move(Math.sign(want - px)); } }
          }
        }
        if (drop) { const y = landing(); score += (y - py) * 2; py = y; return lock(); }
        fall += dt;
        const step = input.down ? Math.min(0.05, speed()) : speed();
        while (cur && fall >= step) {
          fall -= step;
          if (fits(cur.cells, px, py + 1)) { py++; if (input.down) score++; } else { ev = lock(); break; }
        }
        return ev;
      },
      draw(g) {
        g.fillStyle = '#0a1830'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#12284c';                                           // far ridges
        for (let x = 0; x < W; x += 2) { const hgt = 34 + 46 * Math.abs(Math.sin(x * 0.019 + 0.6)) + 18 * Math.abs(Math.sin(x * 0.047 + 2)); g.fillRect(x, H - Math.round(hgt), 2, Math.round(hgt)); }
        g.fillStyle = '#9cc8f0'; g.fillRect(X0 - 3, Y0 - 3, COLS * C + 6, ROWS * C + 6);
        g.fillStyle = '#050c1a'; g.fillRect(X0, Y0, COLS * C, ROWS * C);
        g.fillStyle = '#0a162c';
        for (let x = 1; x < COLS; x += 2) g.fillRect(X0 + x * C, Y0, C, ROWS * C);
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = grid[y * COLS + x]; if (c) cell(g, X0 + x * C, Y0 + y * C, c); }
        if (clearT > 0) { g.fillStyle = '#ffffff'; for (const y of flashRows) g.fillRect(X0, Y0 + y * C, COLS * C, C); }      // one flash as the row goes
        if (cur && state !== 'title') {
          const ly = landing();
          for (const [cx, cy] of cur.cells) cell(g, X0 + (px + cx) * C, Y0 + (ly + cy) * C, null, true);
          for (const [cx, cy] of cur.cells) cell(g, X0 + (px + cx) * C, Y0 + (py + cy) * C, cur.col);
        }
        drawText(g, 'SCORE', 10, 24, '#9cc8f0'); drawText(g, String(score), 10, 35, '#f4f8ff', { scale: 2 });
        drawText(g, 'ROWS', 10, 62, '#9cc8f0'); drawText(g, String(rows), 10, 73, '#f4f8ff', { scale: 2 });
        drawText(g, 'LEVEL', 10, 100, '#9cc8f0'); drawText(g, String(level), 10, 111, '#f4f8ff', { scale: 2 });
        if (level >= 2) {
          drawText(g, 'GLACIER', 10, 142, '#9cc8f0');
          g.fillStyle = '#143060'; g.fillRect(10, 153, 70, 6);
          g.fillStyle = '#f0a050'; g.fillRect(10, 153, Math.round(70 * Math.min(1, creep / creepEvery())), 6);
        }
        drawText(g, 'NEXT', 240, 24, '#9cc8f0');
        g.fillStyle = '#050c1a'; g.fillRect(240, 35, 72, 58);
        if (next) for (const [cx, cy] of next.cells) cell(g, 248 + cx * C, 43 + cy * C, next.col);
        button(g, BTN_TURN, 'TURN'); button(g, BTN_DROP, 'DROP');
      },
      get state() { return state; },
      get score() { return score; },
      get message() { return message; },
    };
  },
};
