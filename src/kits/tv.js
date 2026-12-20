// The picture (and sound) of a late-90s television: a 4:3 canvas texture showing original, code-generated cable
// channels plus the owner's own videos. Knows nothing about rooms or bakes; a room feature puts `texture` on its
// screen mesh, calls `update(dt)` every frame and feeds `averageColor()` to its TV-glow light.
//
//   const tv = createTV({ THREE, width = 640, height = 480,
//                         seed = 1998,           // changes every "random" choice on every channel
//                         year = 1998,           // the year the on-screen dates show (0 = the real one); time of day is real
//                         now,                   // () => epoch ms; inject a fixed clock for ?still=1 (default: the wall clock)
//                         reduceMotion = false,  // snow re-rolls twice a second instead of every frame, nothing blinks or pulses
//                         volume = 0.3, channel = 3 /* channel NUMBER the set was left on; an unused number = snow */ });
//
//   tv.texture             THREE.CanvasTexture, sRGB, always the same object (videos are drawn into it too). flipY is
//                          three's default (true): set `tv.texture.flipY = false` for a glTF screen mesh.
//   tv.channels            [{ number, name, id }] in dial order (fixed)
//   tv.channel             index into channels of what is tuned, or -1 on a dead channel number;  tv.number = the number
//   tv.setChannel(i)       tune by INDEX (wraps);  tv.tune(number) by channel number (unknown numbers show snow)
//   tv.next() / tv.prev()  channel up / down
//   tv.digit(d)            a number key on the remote: two digits within 1.5 s, like the real thing ("1-" then "10")
//   tv.power(on?)          switch on / off (no argument = toggle); tv.on = what the switch says. On: the picture opens
//                          from a line; off: it collapses to a dot. Every channel change: snow, then the picture, with the
//                          green channel number in the corner for two seconds.
//   tv.update(dt)          call every frame. Draws at most 30 times a second and only while the set is on or switching;
//                          returns true when the texture changed. Not calling it stops everything (the sound fades out
//                          within a second).
//   tv.averageColor()      [r, g, b] 0..1, display-referred (sRGB) mean of the picture, sampled 4x a second and smoothed
//                          (~0.2 s): `light.color.setRGB(r, g, b, THREE.SRGBColorSpace)`. The SAME array every call.
//   tv.listing(i?)         what is on channel index i (default: the current one) right now, e.g. "Granite & Water: The Lake at Dawn"
//   tv.addVideos([{ title, url }])   tapes for the VCR channel (nothing is fetched until that channel is watched)
//   tv.setInput({ canvas, label = 'GAME' } | null)   show another canvas instead (the games console); null = back to TV
//   tv.audio.start()       call from a click / key handler: nothing makes a sound before it. Safe to call repeatedly.
//   tv.audio.setMuted(m), tv.audio.setVolume(v 0..1), tv.audio.muted, .volume, .started
//   tv.dispose()
//   tv.test                hooks for the driver: canvas, phase, freeze(ms), render(), settle(), stats(), region(), profile(), png(), rawColor(), audioLevel()
//
// Channels live in ./tv-channels/ (one module each, listed in index.js). A channel is
//   { id, number, name, osd?, listing(T, seed) -> what is on at local time T, create(env) -> { draw(g, c), audio?, enter?, leave?, ... } }
// and draws a 640x480 picture as a pure function of the clock `c`:
//   c.T local seconds since 1970 (float) · c.t seconds since local midnight · c.day · c.h c.m c.s · c.dow c.dom c.month c.year
//   c.time "11:42 PM" · c.timeS "11:42:07 PM" · c.date "SAT OCT 17" · c.seed · c.frame · c.dt · c.reduceMotion
// so "what's on" depends on the time of day, two visitors in one time zone see the same programme, and a frozen clock gives a
// repeatable screenshot. Only the set's own behaviour (snow burst, channel number, power) is stateful.
// Sound: a channel's `audio = { step (seconds, or T => seconds), tick(A, n, when, T), start(A) -> stop, gain }`; step n begins at wall time n * step, so
// music stays locked to the picture's beat. Each channel plays into its own bus, cut on channel change and power off.

import { LINEUP } from './tv-channels/index.js';
import { drawSnow } from './tv-channels/snow.js';
import { W, H, clamp, lerp, ease, pix, clock12, clock12s, DAYS, MONTHS } from './tv-channels/util.js';

const FRAME = 1 / 30, BURST = 0.34, OSD_TIME = 2.0, ON_TIME = 0.85, OFF_TIME = 0.6, DIGIT_TIME = 1.5, OSD_GREEN = '#3dff3d';

export function createTV(opts = {}) {
  const { THREE, width = 640, height = 480, seed = 1998, year = 1998, reduceMotion = false } = opts;
  const wall = () => performance.timeOrigin + performance.now();
  let nowFn = opts.now || wall;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d', { alpha: false });
  g.fillStyle = '#000'; g.fillRect(0, 0, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter;   // the set is small in a room view
  texture.magFilter = THREE.LinearFilter; texture.anisotropy = 4; texture.name = 'tv';
  let scratch = null, sg = null;                               // a copy of the frame, only for the power animation
  // averageColor: the picture halved five times between two small scratch canvases (each 2:1 step is an exact box
  // filter), then 20x15 pixels read back. One readback of 300 pixels, four times a second.
  const avA = document.createElement('canvas'); avA.width = 320; avA.height = 240; const ag = avA.getContext('2d', { willReadFrequently: true });
  const avB = document.createElement('canvas'); avB.width = 160; avB.height = 120; const bgx = avB.getContext('2d', { willReadFrequently: true });

  const channels = LINEUP.map((m) => ({ number: m.number, name: m.name, id: m.id }));
  const env = { seed, lineup: LINEUP, makeCanvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; } };
  const inst = LINEUP.map(() => null), broken = LINEUP.map(() => false);
  const get = (i) => (i < 0 ? null : (inst[i] ||= LINEUP[i].create(env)));

  // ---- state ----
  let on = false, pw = 0, pwT = 0;                             // pw: +1 opening, -1 collapsing, 0 steady
  let cur = LINEUP.findIndex((m) => m.number === (opts.channel ?? 3)), number = opts.channel ?? 3, osdText = '';         // an unknown number starts on snow
  let burst = 0, osd = 0, volOsd = 0, digits = '', digitT = 0, acc = 0, frame = 0, input = null, sampleT = 0, entered = -1;
  let volume = clamp(opts.volume ?? 0.3), muted = false;
  const c = { T: 0, t: 0, day: 0, h: 0, m: 0, s: 0, dow: 0, dom: 1, month: 0, year: year || 1998, dt: 0, frame: 0, seed, reduceMotion, time: '', timeS: '', date: '' };
  const avg = [0, 0, 0], target = [0, 0, 0];
  let lastSec = NaN, tz = 0;
  function clock() {
    const ms = nowFn(), sec = Math.floor(ms / 1000);
    if (sec !== lastSec) {                                     // calendar fields change once a second: two Dates a second, none per frame
      lastSec = sec;
      const d = new Date(sec * 1000); tz = d.getTimezoneOffset() * 60;
      c.h = d.getHours(); c.m = d.getMinutes(); c.s = d.getSeconds();
      const shown = year ? new Date(year, d.getMonth(), d.getDate()) : d;
      c.year = shown.getFullYear(); c.month = shown.getMonth(); c.dom = shown.getDate(); c.dow = shown.getDay();
      c.time = clock12(c.h, c.m); c.timeS = clock12s(c.h, c.m, c.s);                 // ready-made strings, so channels build none per frame
      c.date = `${DAYS[c.dow].slice(0, 3).toUpperCase()} ${MONTHS[c.month].slice(0, 3).toUpperCase()} ${c.dom}`;
    }
    const local = ms / 1000 - tz;
    c.T = local; c.day = Math.floor(local / 86400); c.t = local - c.day * 86400;
  }
  const nowLocal = () => { const ms = nowFn(); return ms / 1000 - new Date(ms).getTimezoneOffset() * 60; };
  const live = () => on || pw !== 0;
  const phase = () => (pw > 0 ? 'power-on' : pw < 0 ? 'power-off' : !on ? 'off' : input ? 'input' : burst > 0 || cur < 0 ? 'static' : 'picture');

  // ---- drawing ----
  function drawOsd() {
    if (osd > 0 || digits) {
      for (let i = 0; i < 4; i++) pix(g, osdText, 600 + (i % 2 ? 3 : -3), 28 + (i < 2 ? 3 : -3), 7, '#000', 'right', 0);   // a black edge, so it reads over any picture
      pix(g, osdText, 600, 28, 7, OSD_GREEN, 'right', 0);
    }
    if (volOsd > 0) {
      pix(g, muted ? 'MUTE' : 'VOLUME', 60, 396, 4, OSD_GREEN);
      if (!muted) { const n = Math.round(volume * 20); for (let i = 0; i < 20; i++) pix(g, i < n ? '|' : '_', 60 + i * 26, 432, 3, OSD_GREEN); }
    }
  }
  function drawPower() {
    const k = clamp(pwT / (pw > 0 ? ON_TIME : OFF_TIME));
    let sx, sy, glow, fade = 1;
    if (pw > 0) { sx = lerp(0.2, 1, ease(k / 0.22)); sy = k < 0.18 ? 0.012 : lerp(0.012, 1, 1 - Math.pow(1 - (k - 0.18) / 0.82, 3)); glow = Math.pow(1 - k, 1.5); }
    else {
      sy = lerp(1, 0.012, ease(k / 0.4)); sx = k < 0.35 ? 1 : lerp(1, 0.014, ease((k - 0.35) / 0.3));
      glow = clamp(k * 3); fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    }
    if (!scratch) { scratch = env.makeCanvas(width, height); sg = scratch.getContext('2d', { alpha: false }); }
    sg.drawImage(canvas, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, width, height);
    const dw = Math.max(4, width * sx), dh = Math.max(4, height * sy), dx = (width - dw) / 2, dy = (height - dh) / 2;
    g.globalAlpha = fade; g.drawImage(scratch, dx, dy, dw, dh);
    g.globalCompositeOperation = 'lighter'; g.fillStyle = '#fff';
    g.globalAlpha = glow * fade; g.fillRect(dx, dy, dw, dh);
    g.globalAlpha = glow * fade * 0.3; g.fillRect(dx - 8, dy - 5, dw + 16, dh + 10);       // a little bloom round the line / dot
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  function render(dt) {
    frame++; clock(); c.dt = dt; c.frame = frame;
    g.setTransform(width / W, 0, 0, height / H, 0, 0);
    g.save();
    if (input) {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      const cv = input.canvas;
      if (cv && cv.width) { g.imageSmoothingEnabled = input.smooth !== false ? true : false; g.drawImage(cv, 0, 0, W, H); }
    } else if (burst > 0 || cur < 0 || broken[cur]) drawSnow(g, reduceMotion ? Math.floor(c.T * 2) : frame);
    else {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);            // every frame starts from black, so a picture never depends on the one before
      try { get(cur).draw(g, c); }
      catch (err) { broken[cur] = true; console.warn(`[tv] channel ${LINEUP[cur].id} stopped`, err); }     // a broken programme must not take the room down
    }
    g.restore();
    g.setTransform(width / W, 0, 0, height / H, 0, 0);
    drawOsd();
    if (pw) drawPower();
    texture.needsUpdate = true;
  }
  function sample() {
    ag.drawImage(canvas, 0, 0, 320, 240); bgx.drawImage(avA, 0, 0, 320, 240, 0, 0, 160, 120); ag.drawImage(avB, 0, 0, 160, 120, 0, 0, 80, 60);
    bgx.drawImage(avA, 0, 0, 80, 60, 0, 0, 40, 30); ag.drawImage(avB, 0, 0, 40, 30, 0, 0, 20, 15);
    const d = ag.getImageData(0, 0, 20, 15).data;
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    target[0] = r / 76500; target[1] = gg / 76500; target[2] = b / 76500;                 // 300 pixels * 255
  }

  // ---- sound ----
  let ac = null, master = null, guard = null, hiss = null, meter = null, meterBuf = null, bus = null, busStop = null, busFor = -2, stepN = NaN, guardT = 0, suspendId = 0, started = false;
  const A = { ctx: null, out: null, noise: null, seed };
  function buildAudio() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    try {
      ac = new AC(); A.ctx = ac;
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
      master = ac.createGain(); master.gain.value = 0; guard = ac.createGain(); guard.gain.value = 1;
      master.connect(guard); guard.connect(comp); comp.connect(ac.destination);
      meter = ac.createAnalyser(); meter.fftSize = 1024; meterBuf = new Float32Array(1024); guard.connect(meter);
      const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.noise = nb;
      const src = ac.createBufferSource(); src.buffer = nb; src.loop = true;                // the hiss of snow: always there, normally silent
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      hiss = ac.createGain(); hiss.gain.value = 0; src.connect(hp); hp.connect(hiss); hiss.connect(master); src.start();
      return true;
    } catch { ac = null; return false; }
  }
  function closeBus() {
    if (busStop) { try { busStop(); } catch { /* nodes already gone */ } busStop = null; }
    if (bus) { const old = bus; old.gain.cancelScheduledValues(ac.currentTime); old.gain.setTargetAtTime(0, ac.currentTime, 0.012); setTimeout(() => old.disconnect(), 500); bus = null; }
    busFor = -2; A.out = null;
  }
  /** Bring the sound in line with power / channel / mute. Called on every change, never per frame. */
  function syncAudio(changed) {
    const audible = started && on && !muted;
    for (let i = 0; i < inst.length; i++) inst[i]?.setSound?.(audible && i === cur && !input, volume);
    if (!ac) return;
    const t = ac.currentTime;
    clearTimeout(suspendId);
    if (on) { if (ac.state === 'suspended' && started) ac.resume().catch(() => {}); }
    else suspendId = setTimeout(() => { if (!on && ac && ac.state === 'running') ac.suspend().catch(() => {}); }, 1500);
    master.gain.setTargetAtTime(audible ? volume : 0, t, 0.02);
    const want = on && !input ? cur : -2;
    if (want !== busFor || changed) {
      closeBus();
      hiss.gain.cancelScheduledValues(t);
      if (on && !input && changed) { hiss.gain.setTargetAtTime(0.32, t, 0.008); if (cur >= 0) hiss.gain.setTargetAtTime(0, t + BURST, 0.03); }
      else hiss.gain.setTargetAtTime(on && !input && cur < 0 ? 0.32 : 0, t, 0.02);
      const ch = want >= 0 && !broken[want] ? get(want) : null;
      if (ch && ch.audio) {
        bus = ac.createGain(); bus.gain.setValueAtTime(0, t); bus.gain.setValueAtTime(0, t + (changed ? BURST : 0)); bus.gain.linearRampToValueAtTime(ch.audio.gain ?? 1, t + (changed ? BURST : 0) + 0.08);
        bus.connect(master); A.out = bus; stepN = NaN;
        try { busStop = ch.audio.start ? ch.audio.start(A) : null; } catch (err) { console.warn('[tv] channel sound', err); }
      }
      busFor = want;
    }
  }
  function tickAudio() {
    const t = ac.currentTime;
    if (t - guardT > 0.1) {                                    // dead-man's switch: if update() stops being called, the sound fades out
      guardT = t;
      if (guard.gain.cancelAndHoldAtTime) guard.gain.cancelAndHoldAtTime(t); else guard.gain.cancelScheduledValues(t);
      guard.gain.setTargetAtTime(1, t, 0.03); guard.gain.setValueAtTime(1, t + 0.5); guard.gain.linearRampToValueAtTime(0, t + 0.8);
    }
    const au = bus && busFor >= 0 ? inst[busFor].audio : null;
    if (!au || !au.tick || ac.state !== 'running') return;
    const step = typeof au.step === 'function' ? au.step(c.T) : au.step, nowN = c.T / step;
    if (!(stepN >= nowN - 1 && stepN < nowN + 8)) stepN = Math.floor(nowN);            // first frame, or the clock jumped
    while ((stepN + 1) * step < c.T + 0.25) {
      stepN++;
      try { au.tick(A, stepN, t + Math.max(0.005, stepN * step - c.T), stepN * step); } catch (err) { console.warn('[tv] channel sound', err); closeBus(); busFor = cur; return; }
    }
  }

  // ---- the set's controls ----
  function arrive(changed) {
    osdText = digits ? digits + '-' : input ? (input.label || 'GAME') : cur >= 0 ? (LINEUP[cur].osd || String(number)) : String(number);
    if (entered >= 0 && (entered !== cur || input || !on)) { inst[entered]?.leave?.(); entered = -1; }
    if (on && !input && cur >= 0 && entered !== cur) { get(cur).enter?.(); entered = cur; }
    syncAudio(changed);
  }
  function tuneIndex(i, num) {
    digits = ''; digitT = 0; input = null;
    cur = i; number = num;
    if (on) { burst = BURST; osd = OSD_TIME; }
    arrive(true);
  }
  const setChannel = (i) => { const n = LINEUP.length; i = ((Math.round(i) % n) + n) % n; tuneIndex(i, LINEUP[i].number); };
  const tune = (num) => { const i = LINEUP.findIndex((m) => m.number === num); tuneIndex(i, num); };
  function step(dir) {
    if (input) { setChannel(cur < 0 ? 0 : cur); return; }                                  // leaving the console input comes back to the last channel
    if (cur >= 0) { setChannel(cur + dir); return; }
    let best = -1;                                                                         // from a dead number: the nearest real channel in that direction
    for (let i = 0; i < LINEUP.length; i++) {
      const d = (LINEUP[i].number - number) * dir;
      if (d > 0 && (best < 0 || d < (LINEUP[best].number - number) * dir)) best = i;
    }
    setChannel(best < 0 ? (dir > 0 ? 0 : LINEUP.length - 1) : best);
  }
  function digit(d) {
    if (!on) return;
    digits += String(d).slice(0, 1); digitT = DIGIT_TIME; osdText = digits + '-';
    if (digits.length >= 2) tune(parseInt(digits, 10));
  }
  function power(v = !on) {
    v = !!v; if (v === on) return;
    on = v; pw = v ? 1 : -1; pwT = 0; acc = FRAME;
    if (v) { osd = OSD_TIME; burst = 0; } else { digits = ''; volOsd = 0; }
    arrive(false);
  }
  function setInput(src) {
    input = src || null; digits = '';
    if (on) { osd = OSD_TIME; burst = input ? 0 : BURST; }
    arrive(!input);
  }
  function update(dt) {
    const k = 1 - Math.exp(-dt / 0.18);
    avg[0] += (target[0] - avg[0]) * k; avg[1] += (target[1] - avg[1]) * k; avg[2] += (target[2] - avg[2]) * k;
    if (!live()) return false;
    acc += dt;
    if (acc < FRAME - 0.003) return false;
    const fdt = Math.min(acc, 0.1); acc = 0;
    if (burst > 0) burst -= fdt;
    if (osd > 0) osd -= fdt;
    if (volOsd > 0) volOsd -= fdt;
    if (digitT > 0) { digitT -= fdt; if (digitT <= 0 && digits) tune(parseInt(digits, 10)); }
    if (pw) { pwT += fdt; if (pwT >= (pw > 0 ? ON_TIME : OFF_TIME)) endPower(); }
    if (live()) render(fdt);
    sampleT -= fdt;
    if (sampleT <= 0) { sampleT = 0.25; if (live()) sample(); }
    if (ac && on) tickAudio();
    return true;
  }
  function endPower() {
    const was = pw; pw = 0;
    if (was < 0) {                                             // off: one last black frame, then nothing runs
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, width, height); texture.needsUpdate = true;
      target[0] = target[1] = target[2] = 0;
    }
  }

  const audio = {
    /** From a user gesture. Creates the audio context on first use. */
    start() {
      if (!ac && !buildAudio()) { started = true; syncAudio(false); return false; }
      started = true;
      if (ac.state !== 'running' && on) ac.resume().catch(() => {});
      syncAudio(false);
      return true;
    },
    setMuted(m) { muted = !!m; if (on) volOsd = OSD_TIME; syncAudio(false); },
    setVolume(v) { volume = clamp(+v || 0); if (on) volOsd = OSD_TIME; syncAudio(false); },
    get muted() { return muted; }, get volume() { return volume; }, get started() { return started; },
    get state() { return ac ? ac.state : 'none'; },
  };

  // ---- test hooks ----
  let probe = null, pg = null, shot = null, shotG = null;
  const test = {
    canvas, clock: c,
    get phase() { return phase(); },
    get instances() { return inst; },
    /** Fix the clock at an epoch-ms moment (null = wall clock again). */
    freeze(ms) { nowFn = ms == null ? (opts.now || wall) : () => ms; lastSec = NaN; },
    /** Finish every transition now (snow burst, channel number, power animation). */
    settle() { burst = 0; osd = 0; volOsd = 0; digits = ''; digitT = 0; if (pw) endPower(); },
    /** Draw one frame now, whatever the frame pacing says. */
    render() { if (live()) { render(0); sample(); } },
    rawColor() { sample(); return [target[0], target[1], target[2]]; },
    /** A fingerprint of the picture: hash of a 64x48 copy, mean colour, luminance spread, number of distinct colours. */
    stats() {
      if (!probe) { probe = env.makeCanvas(64, 48); pg = probe.getContext('2d', { willReadFrequently: true }); }
      pg.drawImage(canvas, 0, 0, 64, 48);
      const d = pg.getImageData(0, 0, 64, 48).data, seen = new Set();
      let h = 0x811C9DC5, r = 0, gg = 0, b = 0, l = 0, l2 = 0;
      for (let i = 0; i < d.length; i += 4) {
        h = Math.imul(h ^ (d[i] >> 2), 0x01000193); h = Math.imul(h ^ (d[i + 1] >> 2), 0x01000193); h = Math.imul(h ^ (d[i + 2] >> 2), 0x01000193);
        const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        r += d[i]; gg += d[i + 1]; b += d[i + 2]; l += y; l2 += y * y; seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4);
      }
      const n = d.length / 4;
      return { hash: (h >>> 0).toString(16), mean: [r / n / 255, gg / n / 255, b / n / 255], spread: Math.sqrt(Math.max(0, l2 / n - (l / n) ** 2)) / 255, colors: seen.size };
    },
    /** The picture as a PNG data URL, taken from a copy so the live canvas is never read back. */
    png() {
      if (!shot) { shot = env.makeCanvas(width, height); shotG = shot.getContext('2d', { willReadFrequently: true }); }
      shotG.drawImage(canvas, 0, 0); return shot.toDataURL('image/png');
    },
    /** Mean [r, g, b] 0..1 of a part of the picture, given as fractions of its width / height. */
    region(x0, y0, x1, y1) {
      if (!probe) { probe = env.makeCanvas(64, 48); pg = probe.getContext('2d', { willReadFrequently: true }); }
      pg.drawImage(canvas, 0, 0, 64, 48);
      const X0 = Math.floor(x0 * 64), Y0 = Math.floor(y0 * 48), w = Math.max(1, Math.round((x1 - x0) * 64)), h = Math.max(1, Math.round((y1 - y0) * 48)), d = pg.getImageData(X0, Y0, w, h).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4 * 255;
      return [r / n, gg / n, b / n];
    },
    /** Brightness (0..1) of 12 horizontal bands and 16 vertical bands: where on the tube the picture is. */
    profile() {
      const rows = [], cols = [];
      for (let i = 0; i < 12; i++) { const m = test.region(0, i / 12, 1, (i + 1) / 12); rows.push((m[0] + m[1] + m[2]) / 3); }
      for (let i = 0; i < 16; i++) { const m = test.region(i / 16, 0, (i + 1) / 16, 1); cols.push((m[0] + m[1] + m[2]) / 3); }
      return { rows, cols };
    },
    /** RMS of what is reaching the speakers right now (0 when nothing was started). */
    audioLevel() {
      if (!meter) return 0;
      meter.getFloatTimeDomainData(meterBuf); let s = 0;
      for (let i = 0; i < meterBuf.length; i++) s += meterBuf[i] * meterBuf[i];
      return Math.sqrt(s / meterBuf.length);
    },
  };

  return {
    texture, channels, audio, test,
    get channel() { return cur; }, get number() { return number; }, get on() { return on; }, get input() { return input; },
    setChannel, tune, digit, next: () => step(1), prev: () => step(-1), power, setInput, update,
    averageColor: () => avg,
    listing: (i = cur) => (i >= 0 && LINEUP[i] ? LINEUP[i].listing(nowLocal(), seed) : 'No signal'),
    addVideos(list) { const i = LINEUP.findIndex((m) => m.id === 'vcr'); if (i >= 0) { get(i).addVideos(list || []); syncAudio(false); } },
    dispose() {
      on = false; pw = 0; clearTimeout(suspendId);
      for (const ch of inst) ch?.dispose?.();
      if (ac) { closeBus(); ac.close().catch(() => {}); ac = null; }
      texture.dispose();
    },
  };
}
