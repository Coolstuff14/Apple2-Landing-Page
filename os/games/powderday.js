// Powder Day: an original slalom game. Steer a skier through the gates of an endless, procedurally generated
// slope. Score = gates cleared; three slips (a missed gate or a tree) and the run is over. All sprites are
// drawn here, in "slope pixels" that are two canvas pixels each.

import { clamp, hash, drawText } from './kit.js';

const W = 320, H = 240, S = 2, GW = W / S, GH = H / S, SKIER_Y = 30, GATE0 = 130, GATE_DY = 62;
const EV_GATE = { sfx: 'point' }, EV_MISS = { sfx: 'bad' }, EV_CRASH = { sfx: 'crash' };

export default {
  id: 'powderday', title: 'Powder Day', w: W, h: H, file: 'POWDER',
  about: 'Slalom skiing down an endless slope.',
  blurb: ['SKI BETWEEN THE RED AND THE BLUE FLAG', 'OF EVERY GATE. THREE SLIPS END THE RUN.'],
  controls: ['LEFT / RIGHT ARROWS STEER', 'OR POINT WHERE YOU WANT TO GO'],
  howto: 'Ski between the red and blue flags of every gate.\n\nSteer with the Left / Right arrow keys, or point (or drag) where you want to go.\n\nMissing a gate or hitting a tree costs a slip. Three slips end the run. The slope gets faster as you go.',
  bounds: { max: 5000, perSec: 4 },
  color: [0.9, 0.93, 0.97],
  create({ rnd }) {
    let state = 'title', g = null, usePtr = false, lastPx = -1;
    const r = { seed: 7, x: GW / 2, vx: 0, dist: 0, speed: 46, score: 0, lives: 3, gates: [], trees: [], nextGate: 0, nextTreeRow: 0, trail: [], tumble: 0, flash: 0, flashColor: '' };

    const R = (c, x, y, w, hh) => { g.fillStyle = c; g.fillRect(Math.round(x) * S, Math.round(y) * S, w * S, hh * S); };
    const gateCenter = i => clamp(GW / 2 + Math.sin(i * 0.83 + r.seed) * 40 + (hash(r.seed + i * 3.1) - 0.5) * 32, 26, GW - 26);
    const gateY = i => GATE0 + i * GATE_DY;
    function pathX(y) {                    // corridor centre at slope position y (between two gates)
      const f = clamp((y - GATE0) / GATE_DY, 0, 1e6), i = Math.floor(f), t = f - i;
      return gateCenter(i) * (1 - t) + gateCenter(i + 1) * t;
    }
    function reset() {
      Object.assign(r, { seed: Math.floor(rnd() * 10000), x: GW / 2, vx: 0, dist: 0, speed: 46, score: 0, lives: 3, nextGate: 0, nextTreeRow: 0, tumble: 0, flash: 0 });
      r.gates.length = 0; r.trees.length = 0; r.trail.length = 0;
      usePtr = false;
    }
    function populate() {
      const bottom = r.dist + GH + 30;
      while (gateY(r.nextGate) < bottom) {
        const i = r.nextGate++;
        r.gates.push({ y: gateY(i), x: gateCenter(i), gap: Math.max(24, 36 - i * 0.25), done: 0 });
      }
      while (r.nextTreeRow * 14 < bottom) {
        const row = r.nextTreeRow++, y = row * 14 + 60;
        const n = hash(r.seed + row * 7.7) < 0.75 ? 1 : 2;
        for (let k = 0; k < n; k++) {
          const x = 6 + hash(r.seed + row * 13.3 + k * 5.1) * (GW - 12);
          if (Math.abs(x - pathX(y)) > 36 && y > 90) r.trees.push({ x, y, s: hash(row + k) > 0.5 ? 1 : 0 });
        }
      }
      while (r.gates.length && r.gates[0].y < r.dist - 20) r.gates.shift();
      while (r.trees.length && r.trees[0].y < r.dist - 24) r.trees.shift();
    }
    function slip(crash) {
      r.lives--;
      r.flash = 0.25; r.flashColor = '#ff5040';
      if (crash) { r.tumble = 0.9; r.vx = 0; } else if (r.lives <= 0) r.tumble = 0.5;
      return crash ? EV_CRASH : EV_MISS;
    }

    // ---- sprites --------------------------------------------------------------------------------
    function drawTree(x, y, tall) {
      const hgt = tall ? 15 : 11;
      R('#5a3a1c', x - 1, y - 2, 2, 3);
      for (let i = 0; i < hgt; i++) {
        const w = 1 + Math.floor((i % 5) * 1.4 + i * 0.35);
        R(i % 5 === 0 ? '#e8f4ff' : '#1c6a3a', x - w, y - 3 - hgt + i, w * 2, 1);
        if (i % 5 !== 0) R('#124a28', x, y - 3 - hgt + i, w, 1);
      }
      R('#b8cce4', x - 4, y + 1, 9, 1);
    }
    function drawFlag(x, y, color, done) {
      R('#b8cce4', x, y + 1, 4, 1);
      R('#303848', x, y - 9, 1, 10);
      R(done === 1 ? '#18b048' : color, x + 1, y - 9, 5, 3);
      R(done === 1 ? '#18b048' : color, x + 1, y - 6, 3, 1);
    }
    function drawGate(q, dist) {
      if (q.done === 2) R('#f0b0b0', q.x - q.gap / 2, q.y - dist, q.gap, 1);
      drawFlag(q.x - q.gap / 2 - 1, q.y - dist, '#d82020', q.done);
      drawFlag(q.x + q.gap / 2, q.y - dist, '#2040d8', q.done);
    }
    function drawSkier(x, y, d, down) {
      if (down) {                          // tumbled in the snow
        R('#b8cce4', x - 5, y + 2, 11, 1);
        R('#303848', x - 6, y - 1, 8, 1); R('#303848', x - 2, y + 1, 8, 1);
        R('#f07818', x - 3, y - 3, 6, 3); R('#18a0a0', x + 3, y - 4, 3, 2); R('#f0c8a0', x + 3, y - 2, 2, 2);
        return;
      }
      R('#b8cce4', x - 3 + d, y + 6, 7, 1);
      R('#303848', x - 3 - d, y + 1, 1, 6); R('#303848', x + 2 - d, y + 1, 1, 6);          // skis
      R('#303848', x - 3 - d * 2, y + 5, 1, 2); R('#303848', x + 2 - d * 2, y + 5, 1, 2);
      R('#202c60', x - 2, y, 2, 3); R('#202c60', x + 1, y, 2, 3);                        // legs
      R('#f07818', x - 3, y - 5, 6, 5);                                                   // jacket
      R('#c85808', x - 3, y - 1, 6, 1);
      R('#f07818', x - 4 + d, y - 4, 1, 3); R('#f07818', x + 3 + d, y - 4, 1, 3);        // arms
      R('#606878', x - 5 + d * 2, y - 2, 1, 5); R('#606878', x + 4 + d * 2, y - 2, 1, 5);// poles
      R('#f0c8a0', x - 1, y - 7, 3, 2);                                                   // face
      R('#18a0a0', x - 2, y - 9, 4, 2); R('#ffffff', x - 1, y - 10, 2, 1);               // hat
      R('#202020', x - 1 + d, y - 7, 3, 1);                                               // goggles
    }

    return {
      start() { reset(); populate(); state = 'playing'; },
      update(dt, input) {
        if (state !== 'playing') return null;
        let ev = null;
        r.flash = Math.max(0, r.flash - dt);
        if (r.tumble > 0) {
          r.tumble -= dt;
          r.speed = Math.max(8, r.speed - 160 * dt);
          if (r.tumble <= 0 && r.lives <= 0) { state = 'over'; return null; }
        } else {
          const target = 46 + Math.min(72, r.score * 1.9);
          r.speed += (target - r.speed) * Math.min(1, dt * 1.5);
          let ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
          const p = input.pointer;
          if (ax) usePtr = false; else if (p && (p.down || p.x !== lastPx)) usePtr = true;
          if (p) lastPx = p.x;
          if (!ax && usePtr && p) ax = clamp((p.x / S - r.x) / 10, -1, 1);
          r.vx += (ax * 92 - r.vx) * Math.min(1, dt * 7);
          r.x = clamp(r.x + r.vx * dt, 8, GW - 8);
        }
        const prev = r.dist + SKIER_Y;
        r.dist += r.speed * dt;
        const now = r.dist + SKIER_Y;
        populate();
        const tr = r.trail;
        if (!tr.length || now - tr[tr.length - 1].y >= 2) { tr.push({ x: r.x, y: now + 4 }); if (tr.length > 40) tr.shift(); }
        for (const q of r.gates) {
          if (q.done || q.y > now || q.y <= prev - 1) continue;
          if (Math.abs(r.x - q.x) <= q.gap / 2) { q.done = 1; r.score++; r.flash = 0.12; r.flashColor = '#40ff80'; ev = EV_GATE; }
          else { q.done = 2; ev = slip(false); }
        }
        if (r.tumble <= 0) {
          for (const t of r.trees) {
            if (Math.abs(t.y - now) < 4 && Math.abs(t.x - r.x) < 5) { t.x = -99; ev = slip(true); break; }
          }
        }
        return ev;
      },
      draw(g_) {
        g = g_;
        R('#f2f7fd', 0, 0, GW, GH);
        const dist = r.dist, first = Math.floor(dist / 8) - 1;
        for (let row = first; row < first + GH / 8 + 3; row++) {      // snow texture that scrolls with the slope
          for (let k = 0; k < 3; k++) {
            const x = hash(row * 3.3 + k * 9.1 + r.seed) * GW, y = row * 8 + hash(row + k) * 8 - dist;
            R('#d6e4f4', x, y, 3, 1); R('#ffffff', x, y - 1, 2, 1);
          }
        }
        if (state === 'title') {
          drawTree(22, 44, 1); drawTree(138, 30, 0); drawTree(128, 112, 1); drawTree(30, 104, 0); drawTree(80, 20, 0);
          drawFlag(58, 78, '#d82020', 0); drawFlag(98, 78, '#2040d8', 0); drawSkier(GW / 2, 56, 0, false);
          return;
        }
        for (const p of r.trail) { R('#c4d6ea', p.x - 2, p.y - dist, 1, 2); R('#c4d6ea', p.x + 2, p.y - dist, 1, 2); }
        const sy = dist + SKIER_Y + 1;
        for (const t of r.trees) if (t.y <= sy) drawTree(t.x, t.y - dist, t.s);
        for (const q of r.gates) if (q.y <= sy) drawGate(q, dist);
        drawSkier(r.x, SKIER_Y, r.vx < -18 ? -1 : r.vx > 18 ? 1 : 0, r.tumble > 0);
        for (const t of r.trees) if (t.y > sy) drawTree(t.x, t.y - dist, t.s);
        for (const q of r.gates) if (q.y > sy) drawGate(q, dist);
        if (r.flash > 0) { g.globalAlpha = Math.min(0.35, r.flash); R(r.flashColor, 0, 0, GW, GH); g.globalAlpha = 1; }
        const left = Math.max(0, r.lives);
        g.fillStyle = 'rgba(16,40,80,0.78)'; g.fillRect(0, 0, W, 15);
        drawText(g, `GATES ${r.score}`, 6, 4, '#ffffff');
        drawText(g, 'SLIPS LEFT ' + '♥'.repeat(left) + '-'.repeat(3 - left), W - 6, 4, '#ffd0c8', { align: 'right' });
      },
      get state() { return state; },
      get score() { return r.score; },
      get message() { return 'THREE SLIPS'; },
      /** for tests and tuning bots (not part of the game contract) */
      get debug() { return r; },
    };
  },
};
