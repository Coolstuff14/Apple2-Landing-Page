// Crevasse: cross a snowfield without falling in. Probing a patch of snow shows how many of the eight patches
// around it hide a crevasse; work out where they are and mark them with wands. A rope catches a fall, twice.
// Clearing a field scores a bonus for speed and leads to a harder one. All art is drawn here.

import { drawText, inRect, hash } from './kit.js';

const W = 320, H = 240, C = 20, COLS = 13, ROWS = 9, N = COLS * ROWS, X0 = 30, Y0 = 28;
const BTN_PROBE = [30, 214, 84, 20], BTN_FLAG = [120, 214, 84, 20];
const DIGIT = ['', '#ffffff', '#ffe890', '#ffb060', '#ff8060', '#ff6060', '#ff50a0', '#ff50a0', '#ff50a0'];
const EV_TICK = { sfx: 'tick' }, EV_OPEN = { sfx: 'point' }, EV_FALL = { sfx: 'crash' }, EV_CLEAR = { sfx: 'win' };

export default {
  id: 'crevasse', title: 'Crevasse', w: W, h: H, file: 'CREVASSE',
  about: 'Find the hidden crevasses by logic.',
  blurb: ['A NUMBER SAYS HOW MANY CREVASSES TOUCH', 'THAT PATCH. PROBE THE SAFE SNOW, WAND THE REST.'],
  controls: ['ARROWS MOVE   Z OR SPACE PROBES   X PLANTS A WAND', 'OR TAP TO PROBE, HOLD TO PLANT A WAND'],
  howto: 'Probe a patch of snow to see how many of the eight patches around it hide a crevasse. Use the numbers to work out where the crevasses are and plant a wand on each.\n\nKeys: arrows move, Z or Space probes, X plants or pulls a wand. Pointer: tap to probe, press and hold to plant a wand (or switch to WAND with the button below the field). Probing a number whose wands are all placed opens the rest around it.\n\nA rope catches you twice. Clear the field quickly for a bonus, then cross a harder one.',
  bounds: { max: 200000, perSec: 600 },
  create({ rnd }) {
    let state = 'title', score = 0, field = 1, ropes = 2, placed = false, bonus = 0, message = '';
    let cx = 6, cy = 4, mode = 'probe', rep = 0, repDir = '', holdCell = -1, holdT = 0, pending = false, clearT = 0, endT = 0, jolt = 0, lastX = -1, lastY = -1;
    const mine = new Uint8Array(N), open = new Uint8Array(N), flag = new Uint8Array(N), adj = new Uint8Array(N);
    const count = () => Math.min(32, 14 + 3 * (field - 1));

    function around(i, fn) {
      const x = i % COLS, y = (i / COLS) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS) fn(ny * COLS + nx);
      }
    }
    function newField() { mine.fill(0); open.fill(0); flag.fill(0); adj.fill(0); placed = false; bonus = 240; clearT = 0; }
    function reset() { score = 0; field = 1; ropes = 2; message = ''; endT = 0; mode = 'probe'; cx = 6; cy = 4; newField(); }
    function lay(safe) {                    // the first probe and the patches around it are always safe
      const sx = safe % COLS, sy = (safe / COLS) | 0;
      let left = count(), guard = 0;
      while (left > 0 && guard++ < 5000) {
        const i = Math.floor(rnd() * N), x = i % COLS, y = (i / COLS) | 0;
        if (mine[i] || (Math.abs(x - sx) <= 1 && Math.abs(y - sy) <= 1)) continue;
        mine[i] = 1; left--;
      }
      for (let i = 0; i < N; i++) { let n = 0; around(i, j => { n += mine[j]; }); adj[i] = n; }
      placed = true;
    }
    function reveal(i) {                    // opens i and, around empty patches, their neighbours; returns how many opened
      const stack = [i];
      let n = 0;
      while (stack.length) {
        const k = stack.pop();
        if (open[k] || flag[k] || mine[k]) continue;
        open[k] = 1; n++;
        if (!adj[k]) around(k, j => { if (!open[j]) stack.push(j); });
      }
      return n;
    }
    function fall(i) {
      open[i] = 1; flag[i] = 0; ropes--; jolt = 0.35;
      if (ropes < 0) { message = 'NO ROPE LEFT'; endT = 0.9; for (let k = 0; k < N; k++) if (mine[k]) open[k] = 1; }
      return EV_FALL;
    }
    function probe(i) {
      if (flag[i]) return null;
      if (!placed) lay(i);
      let got = 0, fell = false;
      if (open[i]) {                        // a number with all its wands placed: open the rest around it
        if (mine[i] || !adj[i]) return null;
        let f = 0;
        around(i, j => { f += flag[j] || (open[j] && mine[j]) ? 1 : 0; });
        if (f !== adj[i]) return null;
        around(i, j => { if (open[j] || flag[j] || fell) return; if (mine[j]) { fell = true; fall(j); } else got += reveal(j); });
      } else if (mine[i]) { fell = true; fall(i); } else got = reveal(i);
      score += got * 5 * field;
      if (fell) return EV_FALL;
      let closed = 0;
      for (let k = 0; k < N; k++) if (!open[k] && !mine[k]) closed++;
      if (!closed) { score += 50 * field + Math.round(bonus); clearT = 1.6; return EV_CLEAR; }
      return got ? EV_OPEN : null;
    }
    function wand(i) { if (open[i]) return null; flag[i] ^= 1; return EV_TICK; }
    const cellAt = p => (inRect(p.x, p.y, X0, Y0, COLS * C, ROWS * C) ? Math.floor((p.y - Y0) / C) * COLS + Math.floor((p.x - X0) / C) : -1);

    function drawCell(g, i) {
      const x = X0 + (i % COLS) * C, y = Y0 + ((i / COLS) | 0) * C;
      if (!open[i]) {
        g.fillStyle = '#eef4fb'; g.fillRect(x, y, C, C);
        g.fillStyle = '#d3e0f0'; g.fillRect(x, y + C - 1, C, 1); g.fillRect(x + C - 1, y, 1, C);
        g.fillStyle = '#dce8f5';                                           // wind ripples
        const a = Math.floor(hash(i * 3.7 + field) * 9), b = Math.floor(hash(i * 9.1 + field) * 8);
        g.fillRect(x + 2 + a, y + 5 + (b >> 1), 6, 1); g.fillRect(x + 8 - (a >> 1), y + 12 + (b >> 2), 7, 1);
        if (flag[i]) {
          g.fillStyle = '#4a3a2a'; g.fillRect(x + 9, y + 4, 2, 13);
          g.fillStyle = '#f07818'; g.fillRect(x + 11, y + 4, 6, 2); g.fillRect(x + 11, y + 6, 4, 2); g.fillRect(x + 11, y + 8, 2, 1);
          g.fillStyle = '#b8cce4'; g.fillRect(x + 6, y + 17, 8, 1);
        }
        return;
      }
      if (mine[i]) {                                                       // an open crevasse
        g.fillStyle = '#7fb0d8'; g.fillRect(x, y, C, C);
        g.fillStyle = '#0a1830';
        g.fillRect(x + 2, y + 3, 5, 4); g.fillRect(x + 5, y + 6, 6, 4); g.fillRect(x + 8, y + 9, 6, 4); g.fillRect(x + 11, y + 12, 6, 5);
        g.fillStyle = '#1c4a80'; g.fillRect(x + 3, y + 4, 3, 1); g.fillRect(x + 9, y + 10, 4, 1);
        return;
      }
      g.fillStyle = ((i % COLS) + ((i / COLS) | 0)) & 1 ? '#4c88bc' : '#5490c4'; g.fillRect(x, y, C, C);
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(x, y, C, 1); g.fillRect(x, y, 1, C);
      if (adj[i]) drawText(g, String(adj[i]), x + 5, y + 3, DIGIT[adj[i]], { scale: 2, shadow: 'rgba(8,24,60,0.7)' });
    }
    function button(g, r, label, on) {
      g.fillStyle = on ? '#ffd84a' : '#7fa0c8'; g.fillRect(r[0], r[1], r[2], r[3]);
      g.fillStyle = on ? '#1c3a8c' : '#122448'; g.fillRect(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2);
      drawText(g, label, r[0] + r[2] / 2, r[1] + 7, on ? '#ffffff' : '#a8b8d8', { align: 'center' });
    }

    return {
      start() { reset(); state = 'playing'; },
      update(dt, input) {
        if (state !== 'playing') return null;
        if (jolt > 0) jolt -= dt;
        if (endT > 0) { endT -= dt; if (endT <= 0) state = 'over'; return null; }
        if (clearT > 0) { clearT -= dt; if (clearT <= 0) { field++; ropes = Math.min(3, ropes + 1); newField(); } return null; }
        if (placed) bonus = Math.max(0, bonus - dt * 2);
        const P = input.pressed, p = input.pointer;
        let ev = null;
        // the cursor: one step on a press, then repeats while the key is held
        let d = P.has('left') ? 'left' : P.has('right') ? 'right' : P.has('up') ? 'up' : P.has('down') ? 'down' : '';
        if (d) { rep = -0.22; repDir = d; } else if (repDir && input[repDir]) { rep += dt; if (rep > 0.07) { rep = 0; d = repDir; } } else repDir = '';
        if (d === 'left') cx = (cx + COLS - 1) % COLS; else if (d === 'right') cx = (cx + 1) % COLS;
        else if (d === 'up') cy = (cy + ROWS - 1) % ROWS; else if (d === 'down') cy = (cy + 1) % ROWS;
        if (P.has('a')) ev = probe(cy * COLS + cx) || ev;
        if (P.has('b')) ev = wand(cy * COLS + cx) || ev;
        if (p) {
          const i = cellAt(p);
          if (i >= 0 && !pending && (p.pressed || p.x !== lastX || p.y !== lastY)) { cx = i % COLS; cy = (i / COLS) | 0; }      // the cursor follows the pointer only when it moves
          lastX = p.x; lastY = p.y;
          if (p.pressed) {
            if (inRect(p.x, p.y, ...BTN_PROBE)) { mode = 'probe'; ev = EV_TICK; }
            else if (inRect(p.x, p.y, ...BTN_FLAG)) { mode = 'flag'; ev = EV_TICK; }
            else if (i >= 0) { holdCell = i; holdT = 0; pending = true; }
          } else if (pending && p.down && i === holdCell) {
            holdT += dt;
            if (holdT > 0.42) { pending = false; ev = (mode === 'flag' ? probe(holdCell) : wand(holdCell)) || ev; }      // a long press does the other thing
          }
        }
        if (pending && (!p || !p.down || cellAt(p) !== holdCell)) {          // released: a tap
          pending = false;
          if (!p || cellAt(p) === holdCell || !p.down) ev = (mode === 'flag' ? wand(holdCell) : probe(holdCell)) || ev;
        }
        return ev;
      },
      draw(g) {
        g.fillStyle = '#16305c'; g.fillRect(0, 0, W, H);
        g.fillStyle = jolt > 0 ? '#ff5040' : '#9cc8f0'; g.fillRect(X0 - 2, Y0 - 2, COLS * C + 4, ROWS * C + 4);      // the frame goes red once when the rope catches
        for (let i = 0; i < N; i++) drawCell(g, i);
        if (state !== 'title') {
          const x = X0 + cx * C, y = Y0 + cy * C;
          g.fillStyle = '#ffd84a';
          g.fillRect(x, y, 6, 2); g.fillRect(x, y, 2, 6); g.fillRect(x + C - 6, y, 6, 2); g.fillRect(x + C - 2, y, 2, 6);
          g.fillRect(x, y + C - 2, 6, 2); g.fillRect(x, y + C - 6, 2, 6); g.fillRect(x + C - 6, y + C - 2, 6, 2); g.fillRect(x + C - 2, y + C - 6, 2, 6);
        }
        let wands = 0, found = 0;
        for (let i = 0; i < N; i++) { wands += flag[i]; found += open[i] && mine[i]; }
        drawText(g, `SCORE ${score}`, X0, 8, '#f4f8ff', { scale: 2 });
        drawText(g, `FIELD ${field}`, W - X0, 5, '#9cc8f0', { align: 'right' });
        drawText(g, `CREVASSES ${Math.max(0, count() - wands - found)}`, W - X0, 16, '#ffd84a', { align: 'right' });
        button(g, BTN_PROBE, 'PROBE', mode === 'probe'); button(g, BTN_FLAG, 'WAND', mode === 'flag');
        drawText(g, 'ROPE ' + '♥'.repeat(Math.max(0, ropes)) + '-'.repeat(Math.max(0, 2 - Math.max(0, ropes))), W - X0, 215, '#ffd0c8', { align: 'right' });
        drawText(g, `BONUS ${Math.round(bonus)}`, W - X0, 227, '#9cc8f0', { align: 'right' });
        if (clearT > 0) {
          g.fillStyle = 'rgba(8,12,30,0.6)'; g.fillRect(X0, 96, COLS * C, 44);
          drawText(g, `FIELD ${field} CROSSED`, W / 2, 104, '#ffd84a', { scale: 2, align: 'center' });
          drawText(g, `BONUS ${50 * field + Math.round(bonus)}`, W / 2, 124, '#f4f8ff', { align: 'center' });
        }
      },
      get state() { return state; },
      get score() { return score; },
      get message() { return message; },
    };
  },
};
