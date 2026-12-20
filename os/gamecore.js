// Runs one game (site/os/games/<id>.js, contract in docs/contracts.md section 3) on a canvas, for any host:
// the desktop window (apps/gamehost.js) now, a TV picture in another room later. Everything the player sees,
// including the title card, the three-initials entry and the top-10 table, is drawn INSIDE the canvas, so a
// host needs no DOM beyond the canvas itself.
//
//   const input = domInput({ keys: windowEl, canvas, w: game.w, h: game.h });      // or createInput() fed by hand
//   const run = runGame(game, { canvas, input, scores, onExit });
//   run.pause(); run.resume(); run.restart(); run.showScores(); run.stop(); run.phase; run.score;
//
// Options: scale (integer backing-store multiple, default 2), seed, sfx(name), onChange({ phase, state, score }),
//   active() -> false pauses play (the host's "my window is not in front"), hints { start, again, entry: [..] },
//   manual: true = the host calls run.frame(dt) from its own loop instead of requestAnimationFrame; it only needs
//   to do so (and to re-upload the canvas as a texture) while run.animating or run.dirty is true.
// Additions to the contract's input: pointer.pressed (went down this frame) and typed (letters, for the initials).
// A game module may also carry: blurb / controls (lines on the title card), message (getter: why the run ended),
// howto, about, file, bounds (see games/index.js). Sounds: update() may return { sfx } or an array of them;
// names in use: point, bad, crash, tick, win, over (the host maps them to whatever it can play).
// Phases: 'title' -> 'playing' <-> 'paused' -> 'over' -> 'entry' (only for a top-10 score) -> 'table' -> 'playing' ...
// The loop only runs while something moves (playing, the game-over card); the other screens redraw on input.

import { drawText, textWidth, panel, seeded, inRect } from './games/kit.js';

export const BUTTONS = ['left', 'right', 'up', 'down', 'a', 'b', 'start'];

/**
 * Input adapter fed by a host: press / release buttons, move the pointer, type letters; the core reads it once a
 * frame. Presses are latched, so a tap that goes down and up between two frames is still seen for one frame.
 * read() -> { left, right, up, down, a, b, start, pressed: Set, pointer: { x, y, down, pressed } | null, typed: '' }
 */
export function createInput() {
  const held = {}, state = { pressed: new Set(), pointer: null, typed: '' }, latch = new Set();
  for (const b of BUTTONS) { held[b] = false; state[b] = false; }
  const ptr = { x: 0, y: 0, down: false, pressed: false };
  let ptrOn = false, ptrDown = false, ptrLatch = false, ptrGone = false, typed = '';
  const api = {
    wake: null,                                    // set by the core: called on every input so an idle screen redraws
    press(b) { if (!(b in held)) return; if (!held[b]) latch.add(b); held[b] = true; api.wake && api.wake(); },
    release(b) { if (b in held) held[b] = false; },
    releaseAll() { for (const b of BUTTONS) held[b] = false; ptrDown = false; },
    /** pointer position in logical pixels; down = button or finger is down */
    pointer(x, y, down) { ptrOn = true; ptrGone = false; ptr.x = x; ptr.y = y; if (down && !ptrDown) ptrLatch = true; ptrDown = !!down; api.wake && api.wake(); },
    /** the pointer left the picture / the finger lifted */
    pointerOff() { ptrDown = false; ptrGone = true; api.wake && api.wake(); },
    /** a typed character: 'A'..'Z', or '\b' (only used by the initials entry) */
    type(ch) { typed += ch; api.wake && api.wake(); },
    read() {
      state.pressed.clear();
      for (const b of BUTTONS) { const l = latch.has(b); state[b] = held[b] || l; if (l) state.pressed.add(b); }
      latch.clear();
      if (ptrOn) { ptr.down = ptrDown || ptrLatch; ptr.pressed = ptrLatch; state.pointer = ptr; } else state.pointer = null;
      ptrLatch = false;
      if (ptrGone) { ptrOn = false; ptrGone = false; }
      state.typed = typed; typed = '';
      return state;
    },
    destroy() {},
  };
  return api;
}

const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', z: 'a', ' ': 'a', x: 'b', Enter: 'start' };

/**
 * Keyboard + pointer adapter for a DOM host. keys = the element that receives key events, canvas = the game canvas
 * (any CSS size; coordinates come from offsetX / offsetY, which are right under any CSS transform).
 * Arrows or WASD = directions, Z or Space = a, X = b, Enter = start. Esc is never touched.
 * ignore(event) -> true skips a key event (a focused menu bar, for instance).
 */
export function domInput({ keys, canvas, w, h, ignore }) {
  const inp = createInput();
  let down = false;
  const name = e => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  const onKeyDown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (ignore && ignore(e))) return;
    const k = name(e), b = KEYMAP[k];
    if (!e.repeat) { if (k.length === 1 && k >= 'a' && k <= 'z') inp.type(k.toUpperCase()); else if (k === 'Backspace') inp.type('\b'); }
    if (!b) return;
    e.preventDefault();
    if (!e.repeat) inp.press(b);
  };
  const onKeyUp = e => { const b = KEYMAP[name(e)]; if (b) inp.release(b); };
  const at = e => {
    const cw = canvas.offsetWidth || w, ch = canvas.offsetHeight || h;
    return [Math.max(0, Math.min(w - 0.01, e.offsetX / cw * w)), Math.max(0, Math.min(h - 0.01, e.offsetY / ch * h))];
  };
  const onDown = e => {
    if (e.button > 0) return;
    down = true;
    const p = at(e); inp.pointer(p[0], p[1], true);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  };
  const onMove = e => { if (e.target !== canvas) return; const p = at(e); inp.pointer(p[0], p[1], down); };
  const onUp = e => {
    if (!down) return;
    down = false;
    if (e.pointerType === 'mouse' && e.type === 'pointerup') { const p = at(e); inp.pointer(p[0], p[1], false); } else inp.pointerOff();
  };
  const onLeave = () => { if (!down) inp.pointerOff(); };
  keys.addEventListener('keydown', onKeyDown); keys.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('pointerleave', onLeave);
  inp.destroy = () => {
    keys.removeEventListener('keydown', onKeyDown); keys.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('pointerleave', onLeave);
  };
  return inp;
}

/** Score table that lives only as long as the page (used when a host passes no `scores`). Same shape as scores.js. */
export function memoryScores() {
  const boards = {};
  let last = '';
  return {
    top: id => Promise.resolve((boards[id] || []).slice(0, 10)),
    submit(id, name, score) {
      const list = boards[id] || (boards[id] = []);
      list.push({ name, score, date: new Date().toISOString() });
      list.sort((a, b) => b.score - a.score); list.length = Math.min(list.length, 10); last = name;
      return Promise.resolve({ ok: true, remote: false });
    },
    best: id => (boards[id] && boards[id][0] ? boards[id][0].score : 0),
    lastName: () => last,
  };
}

const INK = '#f4f8ff', DIM = '#a8b8d8', GOLD = '#ffd84a', NAVY = '#0c1430';
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function runGame(game, opts = {}) {
  const { canvas, input } = opts;
  const scores = opts.scores || memoryScores();
  const W = game.w, H = game.h, cx = W / 2;
  const scale = Math.max(1, Math.round(opts.scale || 2));
  const hints = Object.assign({ start: 'PRESS START', again: 'PRESS START TO PLAY AGAIN', resume: 'PRESS START', entry: ['UP / DOWN: LETTER    LEFT / RIGHT: MOVE', 'START: DONE'] }, opts.hints);
  canvas.width = W * scale; canvas.height = H * scale;
  const g = canvas.getContext('2d');
  const seed0 = opts.seed != null && isFinite(opts.seed) ? Number(opts.seed) >>> 0 : (Math.random() * 4294967296) >>> 0;

  let runs = 0, inst = null, phase = 'title', stopped = false, raf = 0, last = 0, dirty = true;
  let board = null, mine = -1, saving = false, finalScore = 0, shownScore = -1, overT = 0, phaseAt = now(), playSecs = 0;
  const entry = { name: ['A', 'A', 'A'], pos: 0 };
  const fresh = () => game.create({ rnd: seeded(seed0 + 7919 * runs++) });
  inst = fresh();

  const sfx = name => { if (opts.sfx) { try { opts.sfx(name); } catch { /* host */ } } };
  const emit = ev => { if (ev.sfx) sfx(ev.sfx); else if (ev.length) for (const e of ev) if (e && e.sfx) sfx(e.sfx); };
  const score = () => (phase === 'playing' || phase === 'paused' ? Math.max(0, Math.floor(inst.score) || 0) : finalScore);
  function notify() { shownScore = score(); if (opts.onChange) { try { opts.onChange({ phase, state: inst.state, score: shownScore }); } catch { /* host */ } } }
  function setPhase(p) { phase = p; phaseAt = now(); dirty = true; notify(); schedule(); }
  const animating = () => phase === 'playing' || phase === 'over';

  function refreshBoard() {
    Promise.resolve().then(() => scores.top(game.id)).then(list => {
      if (!Array.isArray(list) || stopped || saving) return;
      board = list.slice(0, 10);
      if (phase !== 'playing') { dirty = true; schedule(); }
    }).catch(() => {});
  }

  function begin() {
    if (inst.state !== 'title') inst = fresh();
    inst.start();
    playSecs = 0; mine = -1; finalScore = 0;
    setPhase('playing');
    refreshBoard();
  }
  function toOver() {
    finalScore = Math.max(0, Math.floor(inst.score) || 0);
    overT = 0;
    setPhase('over');
    refreshBoard();
  }
  function afterOver() {
    const list = board || [];
    if (finalScore > 0 && (list.length < 10 || finalScore > list[list.length - 1].score)) {
      const was = String((scores.lastName && scores.lastName()) || '').toUpperCase();
      for (let i = 0; i < 3; i++) entry.name[i] = was[i] >= 'A' && was[i] <= 'Z' ? was[i] : 'A';
      entry.pos = 0;
      setPhase('entry');
    } else { mine = -1; setPhase('table'); }
  }
  function submit() {
    const name = entry.name.join(''), s = finalScore, row = { name, score: s, date: new Date().toISOString() };
    const list = (board || []).slice();
    let i = list.findIndex(r => r.score < s);
    if (i < 0) i = list.length;
    list.splice(i, 0, row);
    board = list.slice(0, 10); mine = board.indexOf(row);
    saving = true;
    sfx('win');
    setPhase('table');
    Promise.resolve().then(() => scores.submit(game.id, name, s, { secs: Math.round(playSecs) })).then(() => scores.top(game.id)).then(fresh10 => {
      if (Array.isArray(fresh10) && fresh10.length) { board = fresh10.slice(0, 10); mine = board.findIndex(r => r.name === name && r.score === s); }
    }).catch(() => {}).then(() => { saving = false; dirty = true; schedule(); });
  }

  // ---- initials entry: three letters and DONE; works with the seven buttons, with typed letters, or with taps
  const SLOT_X = [cx - 76, cx - 32, cx + 12], SLOT_Y = Math.round(H * 0.4), OK_X = cx + 50, OK_W = 44;
  const turn = (i, d) => { entry.name[i] = String.fromCharCode(65 + (entry.name[i].charCodeAt(0) - 65 + d + 26) % 26); sfx('tick'); };
  function entryInput(inp) {
    const P = inp.pressed, ptr = inp.pointer;
    if (inp.typed) {                               // a typed letter is also a button (A = left ...): the letter wins
      for (const ch of inp.typed) {
        if (ch === '\b') entry.pos = Math.max(0, entry.pos - 1);
        else if (ch >= 'A' && ch <= 'Z' && entry.pos < 3) { entry.name[entry.pos] = ch; entry.pos++; sfx('tick'); }
      }
      if (P.has('start')) submit();
      return;
    }
    if (P.has('start')) return submit();
    if (P.has('left') || P.has('b')) entry.pos = Math.max(0, entry.pos - 1);
    if (P.has('right')) entry.pos = Math.min(3, entry.pos + 1);
    if (entry.pos < 3) { if (P.has('up')) turn(entry.pos, 1); if (P.has('down')) turn(entry.pos, -1); }
    if (P.has('a')) { if (entry.pos < 3) entry.pos++; else return submit(); }
    if (ptr && ptr.pressed) {
      if (inRect(ptr.x, ptr.y, OK_X, SLOT_Y - 4, OK_W, 36)) return submit();
      for (let i = 0; i < 3; i++) {
        if (!inRect(ptr.x, ptr.y, SLOT_X[i] - 5, SLOT_Y - 30, 40, 88)) continue;
        entry.pos = i;
        if (ptr.y < SLOT_Y - 4) turn(i, 1); else if (ptr.y > SLOT_Y + 32) turn(i, -1);
      }
    }
  }

  // ---- one frame --------------------------------------------------------------------------------
  function frame(dt) {
    if (stopped) return;
    const inp = input.read(), P = inp.pressed;
    const go = P.has('start') || P.has('a') || !!(inp.pointer && inp.pointer.pressed);
    const settled = now() - phaseAt > 350;         // a press that was meant for the previous screen does nothing
    if (phase === 'playing') {
      if (P.has('start') || (opts.active && !opts.active())) setPhase('paused');
      else {
        playSecs += dt;
        const ev = inst.update(dt, inp);
        if (ev) emit(ev);
        if (inst.state === 'over') toOver();
        else if (score() !== shownScore) notify();
      }
    } else if (phase === 'title') {
      if (go) begin(); else if (P.has('b') && opts.onExit) return exit();
    } else if (phase === 'paused') {
      if (go && settled) setPhase('playing'); else if (P.has('b') && opts.onExit) return exit();
    } else if (phase === 'over') {
      overT += dt;
      if ((overT > 0.9 && (go || P.has('b'))) || overT > 3.2) afterOver();
    } else if (phase === 'entry') {
      if (settled) entryInput(inp);
    } else if (phase === 'table') {
      if (go && settled) begin(); else if (P.has('b') && opts.onExit) return exit();
    }
    draw();
  }

  function exit() { stop(); try { opts.onExit(); } catch { /* host */ } }

  // ---- drawing ------------------------------------------------------------------------------------
  const shade = a => { g.fillStyle = `rgba(8,12,30,${a})`; g.fillRect(0, 0, W, H); };
  const big = (text, y, color = INK, s = 3) => { while (s > 1 && textWidth(text, s) > W - 16) s--; drawText(g, text, cx, y, color, { scale: s, align: 'center', shadow: '#000' }); return y + 7 * s; };
  const line = (text, y, color = INK) => drawText(g, text, cx, y, color, { align: 'center', shadow: '#000' });
  function button(text, y) {
    const w = textWidth(text) + 16;
    panel(g, Math.round(cx - w / 2), y, w, 15, '#1c3a8c', INK);
    drawText(g, text, cx, y + 4, INK, { align: 'center' });
  }
  function arrow(x, y, up, color) {
    g.fillStyle = color;
    for (let i = 0; i < 6; i++) { const r = up ? i : 5 - i; g.fillRect(x - 1 - r * 2, y + i * 2, 2 + r * 4, 2); }
  }

  function draw() {
    dirty = false;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.imageSmoothingEnabled = false;
    g.save();
    try { inst.draw(g); } finally { g.restore(); }
    if (phase === 'playing') return;
    if (phase === 'title') {
      shade(0.8);
      let y = big(game.title, Math.round(H * 0.12), GOLD) + 10;
      for (const t of game.blurb || []) { line(t, y); y += 11; }
      y += 6;
      for (const t of game.controls || []) { line(t, y, DIM); y += 11; }
      if (board && board[0]) line(`HIGH SCORE  ${board[0].name}  ${board[0].score}`, H - 50, GOLD);
      button(hints.start, H - 32);
    } else if (phase === 'paused') {
      shade(0.55);
      big('PAUSED', Math.round(H * 0.36));
      button(hints.resume, Math.round(H * 0.36) + 34);
    } else if (phase === 'over') {
      shade(0.5);
      let y = big('GAME OVER', Math.round(H * 0.3)) + 8;
      if (inst.message) { line(inst.message, y, DIM); y += 14; }
      big(`SCORE ${finalScore}`, y + 2, GOLD, 2);
    } else if (phase === 'entry') {
      shade(0.93);
      big('NEW HIGH SCORE', 14, GOLD, 2);
      big(String(finalScore), 36, INK, 2);
      line('YOUR INITIALS', 58, DIM);
      for (let i = 0; i < 3; i++) {
        const x = SLOT_X[i], on = entry.pos === i;
        panel(g, x - 5, SLOT_Y - 4, 40, 36, on ? '#1c3a8c' : NAVY, on ? GOLD : DIM);
        drawText(g, entry.name[i], x + 5, SLOT_Y, INK, { scale: 4 });
        arrow(x + 15, SLOT_Y - 22, true, on ? GOLD : DIM);
        arrow(x + 15, SLOT_Y + 40, false, on ? GOLD : DIM);
      }
      panel(g, OK_X, SLOT_Y - 4, OK_W, 36, entry.pos === 3 ? '#1c3a8c' : NAVY, entry.pos === 3 ? GOLD : DIM);
      drawText(g, 'DONE', OK_X + OK_W / 2, SLOT_Y + 10, INK, { align: 'center' });
      let y = H - 16 - hints.entry.length * 11;
      for (const t of hints.entry) { line(t, y, DIM); y += 11; }
    } else if (phase === 'table') {
      shade(0.93);
      big(`${game.title}  TOP 10`, 10, GOLD, 2);
      const list = board || [];
      if (!list.length) line('NO SCORES YET', 100, DIM);
      for (let i = 0; i < list.length && i < 10; i++) {
        const y = 33 + i * 17, c = i === mine ? GOLD : INK, o = { scale: 2, shadow: '#000' };
        if (i === mine) { g.fillStyle = 'rgba(255,216,74,0.16)'; g.fillRect(cx - 108, y - 2, 216, 17); }
        drawText(g, `${i + 1}.`, cx - 64, y, i === mine ? GOLD : DIM, { scale: 2, shadow: '#000', align: 'right' });
        drawText(g, list[i].name, cx - 52, y, c, o);
        drawText(g, String(list[i].score), cx + 100, y, c, { scale: 2, shadow: '#000', align: 'right' });
      }
      if (saving) drawText(g, 'SAVING...', W - 6, H - 10, DIM, { align: 'right' });
      button(hints.again, H - 32);
    }
  }

  // ---- loop -------------------------------------------------------------------------------------
  function tick(t) {
    raf = 0;
    if (stopped) return;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    last = t;
    frame(dt);
    if (animating()) schedule(); else last = 0;
  }
  function schedule() { dirty = true; if (!raf && !stopped && !opts.manual && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(tick); }
  function stop() {
    if (stopped) return;
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    if (input.wake === schedule) input.wake = null;
    if (doc) doc.removeEventListener('visibilitychange', onHide);
  }
  const doc = canvas.ownerDocument || null;
  const onHide = () => { if (doc.hidden) api.pause(); };
  if (doc) doc.addEventListener('visibilitychange', onHide);
  input.wake = schedule;

  const api = {
    game,
    get phase() { return phase; },
    get state() { return inst.state; },
    get score() { return score(); },
    /** true while the picture changes every frame (manual hosts: draw / upload the texture only then, or when `dirty`) */
    get animating() { return animating(); },
    get dirty() { return dirty; },
    pause() { if (phase === 'playing') setPhase('paused'); },
    resume() { if (phase === 'paused') setPhase('playing'); },
    restart() { if (!stopped) begin(); },
    /** show the top-10 table (from the title or a paused game; a game in play is abandoned) */
    showScores() { if (stopped || phase === 'entry') return; if (phase === 'playing' || phase === 'paused') inst = fresh(); mine = -1; finalScore = 0; setPhase('table'); refreshBoard(); },
    /** manual hosts: advance and draw one frame */
    frame(dt) { frame(Math.min(0.05, Math.max(0, dt || 0))); },
    redraw: schedule,
    stop,
  };
  notify();
  refreshBoard();
  if (opts.manual) draw(); else schedule();
  return api;
}
