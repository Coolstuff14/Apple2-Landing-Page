// Gravel Cup: a top-down rally sprint against the clock on a gravel circuit that is different every run.
// The clock runs down; every checkpoint adds a little time (less and less) and scores 100, every lap 300.
// The car is quick on the gravel and bogs down on the grass. The run ends when the clock reaches zero.
// All art is drawn here (the car is the blue number 7 from the top of the monitor).

import { drawText, clamp } from './kit.js';

const W = 320, H = 240, HW = 25, SEG = 24, CTRL = 10, NS = SEG * CTRL, CP_EVERY = 30, NCP = NS / CP_EVERY;
const EV_CP = { sfx: 'point' }, EV_LAP = { sfx: 'win' }, EV_END = { sfx: 'over' };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export default {
  id: 'gravelcup', title: 'Gravel Cup', w: W, h: H, file: 'GRAVEL',
  about: 'A rally sprint against the clock.',
  blurb: ['RACE THE CLOCK ROUND THE GRAVEL CIRCUIT.', 'EVERY CHECKPOINT BUYS A LITTLE MORE TIME.'],
  controls: ['LEFT / RIGHT STEER   UP: GAS   DOWN: BRAKE', 'OR HOLD THE POINTER WHERE THE CAR SHOULD GO'],
  howto: 'Drive round the circuit through the checkpoints, in order. Each one scores 100 and adds a little time to the clock; a full lap scores 300 more. The time you get shrinks as the run goes on, and the run ends when the clock reaches zero.\n\nKeys: Left / Right steer, Up (or Z) is the gas, Down (or X) brakes and reverses. Pointer: hold it where the car should go.\n\nStay on the gravel: the grass is slow.',
  bounds: { max: 150000, perSec: 250 },
  color: [0.3, 0.5, 0.3],
  create({ rnd }) {
    let state = 'title', score = 0, message = 'OUT OF TIME';
    const sx = new Float32Array(NS), sy = new Float32Array(NS);
    const trees = [], dust = [];
    for (let i = 0; i < 14; i++) dust.push({ x: 0, y: 0, t: 9 });
    const car = { x: 0, y: 0, h: 0, v: 0, vx: 0, vy: 0, on: true };
    let clock = 0, next = 1, cps = 0, lap = 1, near = 0, dustI = 0, dustT = 0, banner = 0, bannerText = '', camX = 0, camY = 0;

    function lay() {                                     // points round an ellipse at random distances, joined by a closed spline
      const px = [], py = [];
      for (let i = 0; i < CTRL; i++) {
        const a = (i + (rnd() - 0.5) * 0.5) / CTRL * Math.PI * 2, r = 150 + rnd() * 150;
        px.push(Math.cos(a) * r * 1.35); py.push(Math.sin(a) * r);
      }
      for (let i = 0; i < CTRL; i++) {
        const a = (i + CTRL - 1) % CTRL, b = i, c = (i + 1) % CTRL, d = (i + 2) % CTRL;
        for (let k = 0; k < SEG; k++) {
          const t = k / SEG, t2 = t * t, t3 = t2 * t;
          sx[i * SEG + k] = 0.5 * (2 * px[b] + (px[c] - px[a]) * t + (2 * px[a] - 5 * px[b] + 4 * px[c] - px[d]) * t2 + (3 * px[b] - px[a] - 3 * px[c] + px[d]) * t3);
          sy[i * SEG + k] = 0.5 * (2 * py[b] + (py[c] - py[a]) * t + (2 * py[a] - 5 * py[b] + 4 * py[c] - py[d]) * t2 + (3 * py[b] - py[a] - 3 * py[c] + py[d]) * t3);
        }
      }
    }
    function drivable() {                                // no bend tighter than the road is wide, and the road never comes back alongside itself
      for (let i = 0; i < NS; i++) {
        const a = (i + NS - 3) % NS, c = (i + 3) % NS;
        const turn = Math.abs(wrap(Math.atan2(sy[c] - sy[i], sx[c] - sx[i]) - Math.atan2(sy[i] - sy[a], sx[i] - sx[a])));
        if (turn > 1e-3 && Math.hypot(sx[c] - sx[i], sy[c] - sy[i]) / turn < HW * 1.5) return false;
        for (let j = i + 24; j < NS; j++) {
          if (NS - j + i < 24) break;
          const dx = sx[i] - sx[j], dy = sy[i] - sy[j];
          if (dx * dx + dy * dy < (HW * 2 + 22) * (HW * 2 + 22)) return false;
        }
      }
      return true;
    }
    function build() {
      for (let n = 0; n < 40; n++) { lay(); if (drivable()) break; }
      trees.length = 0;
      for (let n = 0; n < 400 && trees.length < 150; n++) {
        const x = (rnd() - 0.5) * 980, y = (rnd() - 0.5) * 760;
        let d2 = 1e9;
        for (let i = 0; i < NS; i++) { const dx = sx[i] - x, dy = sy[i] - y, q = dx * dx + dy * dy; if (q < d2) d2 = q; }
        if (d2 > (HW + 14) * (HW + 14)) trees.push({ x, y, s: rnd() > 0.5 ? 1 : 0 });
      }
      trees.sort((a, b) => a.y - b.y);
    }
    function reset() {
      build();
      car.x = sx[0]; car.y = sy[0]; car.h = Math.atan2(sy[1] - sy[0], sx[1] - sx[0]); car.v = 0; car.vx = 0; car.vy = 0; car.on = true;
      clock = 14; next = 1; cps = 0; lap = 1; near = 0; score = 0; banner = 0; camX = car.x; camY = car.y;
      for (const d of dust) d.t = 9;
    }
    reset();

    function drawTree(g, x, y, s) {
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x - 5, y + 3, 12, 4);
      g.fillStyle = '#1c5a30'; g.fillRect(x - 5, y - 6, 10, 10); g.fillRect(x - 3, y - 8, 6, 14);
      g.fillStyle = s ? '#2c7a40' : '#28703a'; g.fillRect(x - 3, y - 6, 5, 5);
      g.fillStyle = '#3c9450'; g.fillRect(x - 2, y - 5, 2, 2);
    }
    function path(g, step) {
      g.beginPath(); g.moveTo(sx[0], sy[0]);
      for (let i = step; i < NS; i += step) g.lineTo(sx[i], sy[i]);
      g.closePath();
    }

    return {
      start() { reset(); state = 'playing'; },
      update(dt, input) {
        if (state !== 'playing') return null;
        let ev = null;
        const p = input.pointer;
        let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0), gas = input.up || input.a ? 1 : 0, brake = input.down || input.b ? 1 : 0;
        if (p && p.down && !steer) {                    // the pointer is a place on the ground: turn towards it and go
          const ang = Math.atan2(p.y - (H / 2 + car.y - camY), p.x - (W / 2 + car.x - camX));
          steer = clamp(wrap(ang - car.h) * 2.2, -1, 1); gas = 1;
        }
        // where is the car on the circuit?
        let d2 = 1e9;
        for (let i = 0; i < NS; i++) { const dx = sx[i] - car.x, dy = sy[i] - car.y, q = dx * dx + dy * dy; if (q < d2) { d2 = q; near = i; } }
        car.on = d2 < (HW + 3) * (HW + 3);
        const top = car.on ? 176 : 62;
        car.v += gas * 210 * dt - brake * 300 * dt;
        car.v -= car.v * (car.on ? 0.5 : 2.4) * dt;
        if (!gas && !brake) car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 26 * dt);
        car.v = clamp(car.v, -46, top + Math.max(0, car.v - top) * 0.9);
        car.h = wrap(car.h + steer * 2.9 * dt * clamp(car.v / 70, -1, 1));
        const grip = car.on ? 5.5 : 3.2, tx = Math.cos(car.h) * car.v, ty = Math.sin(car.h) * car.v;
        car.vx += (tx - car.vx) * Math.min(1, grip * dt); car.vy += (ty - car.vy) * Math.min(1, grip * dt);
        car.x = clamp(car.x + car.vx * dt, -620, 620); car.y = clamp(car.y + car.vy * dt, -480, 480);
        camX += (car.x + car.vx * 0.28 - camX) * Math.min(1, dt * 5); camY += (car.y + car.vy * 0.28 - camY) * Math.min(1, dt * 5);
        // dust behind the wheels
        dustT += dt;
        if (Math.abs(car.v) > 50 && dustT > 0.05) { dustT = 0; const d = dust[dustI = (dustI + 1) % dust.length]; d.x = car.x - Math.cos(car.h) * 9 + (rnd() - 0.5) * 6; d.y = car.y - Math.sin(car.h) * 9 + (rnd() - 0.5) * 6; d.t = 0; }
        for (const d of dust) d.t += dt;
        // checkpoints, in order
        const ci = (next * CP_EVERY) % NS, cdx = sx[ci] - car.x, cdy = sy[ci] - car.y;
        if (cdx * cdx + cdy * cdy < (HW * 1.5) * (HW * 1.5)) {
          cps++; score += 100;
          clock = Math.min(20, clock + 2.4 * Math.pow(0.986, cps));          // every checkpoint buys a little less: the clock always wins in the end
          ev = EV_CP;
          if (next % NCP === 0) { lap++; score += 300; banner = 1.6; bannerText = `LAP ${lap}`; ev = EV_LAP; }
          next++;
        }
        if (banner > 0) banner -= dt;
        clock -= dt;
        if (clock <= 0) { clock = 0; state = 'over'; return EV_END; }
        return ev;
      },
      draw(g) {
        const ox = Math.round(W / 2 - camX), oy = Math.round(H / 2 - camY);
        g.fillStyle = '#3d8a48'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#358040';                         // tufts, fixed to the ground
        const c0 = Math.floor((camX - W / 2) / 32) - 1, r0 = Math.floor((camY - H / 2) / 32) - 1;
        for (let r = r0; r < r0 + 10; r++) for (let c = c0; c < c0 + 13; c++) {
          const hsh = Math.abs(Math.sin(c * 12.9898 + r * 78.233) * 43758.5453) % 1;
          g.fillRect(c * 32 + ox + Math.floor(hsh * 26), r * 32 + oy + Math.floor(hsh * 97 % 26), 5, 2);
        }
        g.save();
        g.translate(ox, oy);
        g.lineJoin = 'round'; g.lineCap = 'round';
        path(g, 2); g.strokeStyle = '#6a5a3c'; g.lineWidth = HW * 2 + 6; g.stroke();
        g.strokeStyle = '#c2a674'; g.lineWidth = HW * 2; g.stroke();
        g.strokeStyle = '#b89c6a'; g.lineWidth = HW * 0.9; g.stroke();        // the worn line down the middle
        g.fillStyle = '#9c8458';
        for (let i = 0; i < NS; i += 2) {                // stones
          const hsh = Math.abs(Math.sin(i * 7.31) * 9973) % 1;
          g.fillRect(Math.round(sx[i] + (hsh - 0.5) * 38), Math.round(sy[i] + ((hsh * 7) % 1 - 0.5) * 38), 2, 2);
        }
        for (let k = 0; k < NCP; k++) {                  // checkpoints: two posts and a line across; the start line is chequered
          const i = k * CP_EVERY, j = (i + 1) % NS, tx = sx[j] - sx[i], ty = sy[j] - sy[i], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
          const isNext = state === 'playing' && k === next % NCP;
          if (k === 0) {
            for (let q = -4; q < 4; q++) { g.fillStyle = q & 1 ? '#f4f4f4' : '#202020'; g.fillRect(Math.round(sx[i] + nx * (q + 0.5) * 6 - 3), Math.round(sy[i] + ny * (q + 0.5) * 6 - 3), 6, 6); }
          } else {
            g.strokeStyle = isNext ? '#ffd84a' : 'rgba(255,255,255,0.35)'; g.lineWidth = isNext ? 3 : 2;
            g.beginPath(); g.moveTo(sx[i] + nx * HW, sy[i] + ny * HW); g.lineTo(sx[i] - nx * HW, sy[i] - ny * HW); g.stroke();
          }
          g.fillStyle = isNext ? '#ffd84a' : '#d04030';
          g.fillRect(Math.round(sx[i] + nx * (HW + 3)) - 2, Math.round(sy[i] + ny * (HW + 3)) - 2, 5, 5);
          g.fillRect(Math.round(sx[i] - nx * (HW + 3)) - 2, Math.round(sy[i] - ny * (HW + 3)) - 2, 5, 5);
        }
        for (const d of dust) {
          if (d.t > 0.5) continue;
          g.globalAlpha = 0.5 * (1 - d.t / 0.5); g.fillStyle = '#e8d8b0';
          const r = 3 + d.t * 10; g.fillRect(Math.round(d.x - r / 2), Math.round(d.y - r / 2), Math.round(r), Math.round(r));
        }
        g.globalAlpha = 1;
        for (const t of trees) if (t.y <= car.y && Math.abs(t.x - camX) < W / 2 + 12 && Math.abs(t.y - camY) < H / 2 + 14) drawTree(g, Math.round(t.x), Math.round(t.y), t.s);
        // the car
        g.save();
        g.translate(Math.round(car.x), Math.round(car.y)); g.rotate(car.h);
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-9, -4, 20, 11);
        g.fillStyle = '#16181c'; g.fillRect(-8, -7, 5, 3); g.fillRect(4, -7, 5, 3); g.fillRect(-8, 4, 5, 3); g.fillRect(4, 4, 5, 3);      // wheels
        g.fillStyle = '#2050c0'; g.fillRect(-10, -5, 20, 10);
        g.fillStyle = '#ffd030'; g.fillRect(2, -5, 8, 2); g.fillRect(2, 3, 8, 2);
        g.fillStyle = '#10204c'; g.fillRect(1, -3, 3, 6); g.fillRect(-8, -3, 2, 6);            // glass
        g.fillStyle = '#f4f4f4'; g.fillRect(-5, -3, 5, 6);
        g.fillStyle = '#16181c'; g.fillRect(-3, -2, 1, 1); g.fillRect(-4, -2, 3, 1); g.fillRect(-2, -1, 1, 3);                            // the 7
        g.restore();
        for (const t of trees) if (t.y > car.y && Math.abs(t.x - camX) < W / 2 + 12 && Math.abs(t.y - camY) < H / 2 + 14) drawTree(g, Math.round(t.x), Math.round(t.y), t.s);
        g.restore();
        if (state === 'playing') {                       // an arrow at the edge when the next checkpoint is out of sight
          const ci = (next * CP_EVERY) % NS, dx = sx[ci] - camX, dy = sy[ci] - camY;
          if (Math.abs(dx) > W / 2 - 8 || Math.abs(dy) > H / 2 - 22) {
            const k = Math.min((W / 2 - 12) / Math.abs(dx || 1), (H / 2 - 26) / Math.abs(dy || 1)), ax = W / 2 + dx * k, ay = H / 2 + 8 + dy * k, a = Math.atan2(dy, dx);
            g.save(); g.translate(Math.round(ax), Math.round(ay)); g.rotate(a);
            g.fillStyle = '#ffd84a'; g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -6); g.lineTo(-5, 6); g.closePath(); g.fill();
            g.restore();
          }
        }
        g.fillStyle = 'rgba(12,20,40,0.78)'; g.fillRect(0, 0, W, 20);
        drawText(g, `SCORE ${score}`, 6, 3, '#f4f8ff', { scale: 2 });
        drawText(g, `LAP ${lap}`, W / 2 + 24, 7, '#9cc8f0', { align: 'center' });
        drawText(g, `TIME ${clock.toFixed(1)}`, W - 6, 3, clock < 5 ? '#ff7060' : '#ffd84a', { scale: 2, align: 'right' });
        if (!car.on && state === 'playing') drawText(g, 'OFF THE ROAD', W / 2, H - 14, '#ffd0c8', { align: 'center', shadow: '#000' });
        if (banner > 0) drawText(g, bannerText, W / 2, 40, '#ffd84a', { scale: 3, align: 'center', shadow: '#000' });
      },
      get state() { return state; },
      get score() { return score; },
      get message() { return message; },
      /** for tests and tuning bots (not part of the game contract) */
      get debug() { return { car, near, sx, sy, clock, next: (next * CP_EVERY) % NS, lap, camX, camY }; },
    };
  },
};
