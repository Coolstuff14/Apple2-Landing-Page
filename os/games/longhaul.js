// Long Haul: a freight engine shunts around a fenced yard and couples up every crate it reaches, so the train
// only ever gets longer. Hitting the fence or your own train ends the run. Score: 10 a crate, 50 for the mail
// sack that turns up for a few seconds after every fifth crate. All art is drawn here.

import { drawText, lerp } from './kit.js';

const W = 320, H = 240, C = 12, COLS = 25, ROWS = 16, X0 = 10, Y0 = 38;
const DIRS = ['left', 'right', 'up', 'down'];
const DX = { left: -1, right: 1, up: 0, down: 0 }, DY = { left: 0, right: 0, up: -1, down: 1 };
const OPP = { left: 'right', right: 'left', up: 'down', down: 'up' };
const CARS = ['#c8402c', '#e0b030', '#2f6fc0', '#7a52b0', '#d87828'];
const EV_POINT = { sfx: 'point' }, EV_BONUS = { sfx: 'win' }, EV_CRASH = { sfx: 'crash' };

export default {
  id: 'longhaul', title: 'Long Haul', w: W, h: H, file: 'LONGHAUL',
  about: 'A freight train that only gets longer.',
  blurb: ['COUPLE UP EVERY CRATE IN THE YARD.', 'MIND THE FENCE AND YOUR OWN TRAIN.'],
  controls: ['ARROW KEYS TURN THE ENGINE', 'OR HOLD THE POINTER WHERE IT SHOULD GO'],
  howto: 'The engine never stops. Turn it with the arrow keys (or hold the pointer where it should head) and run over the crates: each one is coupled on as another wagon.\n\nA mail sack appears for a few seconds after every fifth crate.\n\nThe run ends when the engine hits the fence or its own train.',
  bounds: { max: 60000, perSec: 60 },
  create({ rnd }) {
    let state = 'title', score = 0, message = '';
    let dir = 'right', acc = 0, grow = 0, crates = 0, crash = 0, time = 0, smokeAt = 0, smokeI = 0;
    const train = [], queue = [];
    const crate = { x: 11, y: 8 }, sack = { x: 0, y: 0, t: 0 };
    const smoke = [];
    for (let i = 0; i < 8; i++) smoke.push({ x: 0, y: 0, t: 9 });

    function reset() {
      train.length = 0; queue.length = 0;
      for (let i = 0; i < 3; i++) train.push({ x: 6 - i, y: 8, px: 6 - i, py: 8 });
      dir = 'right'; acc = 0; grow = 0; crates = 0; crash = 0; score = 0; message = ''; time = 0;
      crate.x = 11; crate.y = 8; sack.t = 0;                 // the first crate is always dead ahead
    }
    reset();

    const taken = (x, y) => train.some(c => c.x === x && c.y === y) || (crate.x === x && crate.y === y) || (sack.t > 0 && sack.x === x && sack.y === y);
    function place(o) {
      for (let n = 0; n < 80; n++) {
        const x = Math.floor(rnd() * COLS), y = Math.floor(rnd() * ROWS);
        if (!taken(x, y)) { o.x = x; o.y = y; return true; }
      }
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!taken(x, y)) { o.x = x; o.y = y; return true; }
      return false;
    }
    function turn(d) {
      const from = queue.length ? queue[queue.length - 1] : dir;
      if (d !== from && d !== OPP[from] && queue.length < 2) queue.push(d);
    }
    function step() {
      if (queue.length) dir = queue.shift();
      const h = train[0], nx = h.x + DX[dir], ny = h.y + DY[dir];
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) { message = 'THROUGH THE FENCE'; crash = 0.7; return EV_CRASH; }
      for (let i = 0; i < train.length - (grow > 0 ? 0 : 1); i++) {
        if (train[i].x === nx && train[i].y === ny) { message = 'INTO YOUR OWN TRAIN'; crash = 0.7; return EV_CRASH; }
      }
      if (grow > 0) { grow--; const t = train[train.length - 1]; train.push({ x: t.x, y: t.y, px: t.x, py: t.y }); }
      for (let i = train.length - 1; i > 0; i--) { const a = train[i], b = train[i - 1]; a.px = a.x; a.py = a.y; a.x = b.x; a.y = b.y; }
      h.px = h.x; h.py = h.y; h.x = nx; h.y = ny;
      if (nx === crate.x && ny === crate.y) {
        score += 10; crates++; grow++;
        crate.x = -1;
        if (!place(crate)) { message = 'THE YARD IS FULL'; crash = 0.01; return EV_BONUS; }
        if (crates % 5 === 0 && sack.t <= 0 && place(sack)) sack.t = 7;
        return EV_POINT;
      }
      if (sack.t > 0 && nx === sack.x && ny === sack.y) { score += 50; sack.t = 0; return EV_BONUS; }
      return null;
    }

    function drawEngine(g, x, y, d) {
      const ax = DX[d], ay = DY[d];                                               // forward
      g.fillStyle = '#14161c'; g.fillRect(x, y, C, C);
      g.fillStyle = '#566078';                                                     // boiler, along the direction of travel
      g.fillRect(x + (ax ? 1 : 3), y + (ay ? 1 : 3), ax ? C - 2 : C - 6, ay ? C - 2 : C - 6);
      g.fillStyle = '#c83020';                                                     // cab at the back
      g.fillRect(x + (ax > 0 ? 1 : ax < 0 ? C - 5 : 2), y + (ay > 0 ? 1 : ay < 0 ? C - 5 : 2), ax ? 4 : C - 4, ay ? 4 : C - 4);
      g.fillStyle = '#ffd84a'; g.fillRect(x + 4 + ax * 2, y + 4 + ay * 2, 4, 4);  // chimney
      g.fillStyle = '#14161c'; g.fillRect(x + 5 + ax * 2, y + 5 + ay * 2, 2, 2);
      g.fillStyle = '#fff6c0'; g.fillRect(x + 5 + ax * 5, y + 5 + ay * 5, 2, 2);  // lamp
    }
    function drawCar(g, x, y, i) {
      g.fillStyle = '#20242e'; g.fillRect(x + 1, y + 1, C - 2, C - 2);
      g.fillStyle = CARS[i % CARS.length]; g.fillRect(x + 2, y + 2, C - 4, C - 4);
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x + 2, y + 2, C - 4, 2);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 5, y + 2, 2, C - 4);
    }
    function drawCrate(g, x, y) {
      g.fillStyle = '#5a3a1c'; g.fillRect(x + 2, y + 2, 8, 8);
      g.fillStyle = '#c89858'; g.fillRect(x + 3, y + 3, 6, 6);
      g.fillStyle = '#8a5c2c'; g.fillRect(x + 3, y + 5, 6, 2); g.fillRect(x + 5, y + 3, 2, 6);
    }

    return {
      start() { reset(); state = 'playing'; },
      update(dt, input) {
        if (state !== 'playing') return null;
        time += dt;
        if (crash > 0) { crash -= dt; if (crash <= 0) state = 'over'; return null; }
        for (const d of DIRS) if (input.pressed.has(d)) turn(d);
        const p = input.pointer;
        if (p && p.down && !queue.length) {
          const h = train[0], dx = p.x - (X0 + h.x * C + C / 2), dy = p.y - (Y0 + h.y * C + C / 2);
          const horiz = dx > 0 ? 'right' : 'left', vert = dy > 0 ? 'down' : 'up';
          if (Math.abs(dx) > C || Math.abs(dy) > C) {
            let want = Math.abs(dx) > Math.abs(dy) ? horiz : vert;
            if (want === OPP[dir]) want = want === horiz ? vert : horiz;
            turn(want);
          }
        }
        if (sack.t > 0) sack.t -= dt;
        if (time - smokeAt > 0.14) {
          smokeAt = time;
          const s = smoke[smokeI = (smokeI + 1) % smoke.length], h = train[0], t = Math.min(1, acc);
          s.x = X0 + lerp(h.px, h.x, t) * C + C / 2; s.y = Y0 + lerp(h.py, h.y, t) * C + C / 2; s.t = 0;
        }
        for (const s of smoke) s.t += dt;
        acc += dt * Math.min(12.5, 6 + train.length * 0.17);
        let ev = null;
        while (acc >= 1 && crash <= 0) { acc -= 1; ev = step() || ev; }
        return ev;
      },
      draw(g) {
        g.fillStyle = '#16281c'; g.fillRect(0, 0, W, H);
        drawText(g, `SCORE ${score}`, 10, 12, '#f4f8ff', { scale: 2 });
        drawText(g, `WAGONS ${train.length - 1}`, W - 10, 12, '#ffd84a', { scale: 2, align: 'right' });
        g.fillStyle = '#6a4a2a'; g.fillRect(X0 - 4, Y0 - 4, COLS * C + 8, ROWS * C + 8);       // fence
        g.fillStyle = '#c8a070';
        for (let x = X0 - 4; x < X0 + COLS * C + 4; x += 12) { g.fillRect(x, Y0 - 4, 3, 3); g.fillRect(x, Y0 + ROWS * C + 1, 3, 3); }
        for (let y = Y0 - 4; y < Y0 + ROWS * C + 4; y += 12) { g.fillRect(X0 - 4, y, 3, 3); g.fillRect(X0 + COLS * C + 1, y, 3, 3); }
        g.fillStyle = '#4a9a52'; g.fillRect(X0, Y0, COLS * C, ROWS * C);
        g.fillStyle = '#44924c';
        for (let y = 0; y < ROWS; y++) for (let x = y & 1; x < COLS; x += 2) g.fillRect(X0 + x * C, Y0 + y * C, C, C);
        const t = state === 'playing' && crash <= 0 ? Math.min(1, acc) : 1;
        if (crate.x >= 0) drawCrate(g, X0 + crate.x * C, Y0 + crate.y * C);
        if (sack.t > 0 && (sack.t > 2 || Math.floor(sack.t * 5) % 2 === 0)) {                   // blinks (2.5 Hz) before it goes
          const x = X0 + sack.x * C, y = Y0 + sack.y * C;
          g.fillStyle = '#7a5a10'; g.fillRect(x + 2, y + 3, 8, 8);
          g.fillStyle = '#ffd84a'; g.fillRect(x + 3, y + 4, 6, 6);
          g.fillStyle = '#fff6c0'; g.fillRect(x + 4, y + 1, 4, 3);
          g.fillStyle = '#c03020'; g.fillRect(x + 5, y + 6, 2, 2);
        }
        g.fillStyle = '#20242e';                                                                // couplings
        for (let i = 1; i < train.length; i++) {
          const a = train[i], b = train[i - 1];
          const ax = X0 + lerp(a.px, a.x, t) * C + 5, ay = Y0 + lerp(a.py, a.y, t) * C + 5, bx = X0 + lerp(b.px, b.x, t) * C + 5, by = Y0 + lerp(b.py, b.y, t) * C + 5;
          g.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(ax - bx) + 2, Math.abs(ay - by) + 2);
        }
        for (let i = train.length - 1; i > 0; i--) { const c = train[i]; drawCar(g, Math.round(X0 + lerp(c.px, c.x, t) * C), Math.round(Y0 + lerp(c.py, c.y, t) * C), i); }
        const h = train[0], hx = Math.round(X0 + lerp(h.px, h.x, t) * C), hy = Math.round(Y0 + lerp(h.py, h.y, t) * C);
        drawEngine(g, hx, hy, dir);
        if (state === 'playing') {
          for (const s of smoke) {
            if (s.t > 0.8) continue;
            g.globalAlpha = 0.5 * (1 - s.t / 0.8);
            g.fillStyle = '#f0f0f0';
            const r = 2 + s.t * 5;
            g.fillRect(Math.round(s.x - r / 2), Math.round(s.y - r / 2 - s.t * 10), Math.round(r), Math.round(r));
          }
          g.globalAlpha = 1;
        }
        if (crash > 0) { g.fillStyle = '#ff5040'; g.fillRect(hx, hy, C, 2); g.fillRect(hx, hy + C - 2, C, 2); g.fillRect(hx, hy, 2, C); g.fillRect(hx + C - 2, hy, 2, C); }
      },
      get state() { return state; },
      get score() { return score; },
      get message() { return message; },
    };
  },
};
