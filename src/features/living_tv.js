// The living room's television, its remote, the seats in front of it and the game console (room `living` only: it needs
// meta.tv, meta.seats, meta.console, meta.remote from blender/room_living.py and the kit-room part of ctx).
//
//   picture    kits/tv.js draws ten channels into a canvas; here it is the map of `fx_tv_screen`, behind a tube's glass
//              (scan lines that fade with distance, darker corners, the room mirrored in the bulging glass). The picture is
//              display-referred: the room's exposure does not touch it.
//   glow       the `tv` light layer takes the picture's average colour, at most ten times a second and only when it
//              changed. The picture is ambient motion: nothing here ever reports `busy`.
//   controls   on the set: power, channel up / down, volume up / down. The remote on the coffee table: from across the
//              room a click is "on" or "next channel"; from close up every button is its own (power, digits, CH, VOL).
//              The VCR plays its tape (channel 10).
//   seats      click the couch, the armchair or the television: sit down and watch (a mode). Drag looks around, the wheel
//              or a click on the screen leans in; arrows = channel / volume, digits tune, Space = power, M = sound,
//              G = the console, Esc = get up. Clicks on the set, the remote and the console work from the seat too.
//   console    click the console or a controller: the television switches to the console's input and shows GAME SELECT
//              (the five games of site/os/games as cartridges). Keys as in the desktop game host: arrows or W A S D,
//              Z / Space, X, Enter. Touch: the picture is the touch pad (every game has a pointer scheme; taps pick,
//              start and enter initials). Esc: from a game back to the list, from the list the console goes off and the
//              television returns to its channel. High scores: site/os/scores.js.
//   sound      the set is on when the page opens but silent: its sound starts with the visitor's first click on the
//              set, the remote, a seat or the console. M mutes.
import { createTV } from '../kits/tv.js';
import { ENV_GLSL } from '../materials.js';
import { runGame, domInput } from '../../os/gamecore.js';
import { GAMES } from '../../os/games/index.js';
import { drawText, panel, inRect } from '../../os/games/kit.js';
import * as scores from '../../os/scores.js';

const ease = (f) => (f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const STILL_CLOCK = new Date(1998, 9, 18, 17, 22, 0).getTime();      // ?still: a fixed moment, so screenshots repeat

const CRT_VERT = /* glsl */`varying vec2 vUv; varying vec3 vP;
void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const CRT_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; varying vec3 vP;
uniform sampler2D map; uniform float uGain, uExp; uniform vec3 uN, uX, uY, uLight;
${ENV_GLSL}
void main() {
  vec2 q = vUv * 2.0 - 1.0;                                          // v = 0 is the top of the picture
  vec3 pic = texture2D(map, vUv).rgb;
  float ph = vUv.y * 240.0, fw = fwidth(ph);
  float lines = mix(1.0 - 0.24 * (0.5 - 0.5 * cos(6.2831853 * ph)), 0.88, clamp(fw * 1.3, 0.0, 1.0));      // scan lines, gone before they would shimmer
  float vig = 1.0 - 0.16 * dot(q, q);
  vec2 dc = max(abs(q) - 0.90, 0.0);
  float face = 1.0 - smoothstep(0.075, 0.10, length(dc));            // the tube's rounded corners
  vec3 N = normalize(uN + 0.17 * (q.x * uX - q.y * uY));             // the glass bulges
  vec3 V = normalize(cameraPosition - vP);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  // what the room adds: its mirror image in the glass and the grey-green of the unlit phosphor, both under the room's exposure
  vec3 amb = (envSample(vP, reflect(-V, N)) * (0.045 + 0.55 * pow(1.0 - ndv, 5.0)) + vec3(0.050, 0.060, 0.057) * uLight * face) * uExp;
  amb = amb / (1.0 + amb);
  vec3 col = pic * uGain * lines * vig * face + amb;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const ITEMS = {
  tv: { label: 'Television', mode: 'instant', verb: 'Click to sit down and watch', text: 'Thirty-two inches of tube.' },
  tv_screen: { label: 'Television', mode: 'instant', verb: 'Click to sit down and watch', nohl: true },
  tv_power: { label: 'Power', mode: 'instant', verb: 'Click to switch the television' },
  tv_ch_up: { label: 'Channel up', mode: 'instant', verb: 'Click' }, tv_ch_down: { label: 'Channel down', mode: 'instant', verb: 'Click' },
  tv_vol_up: { label: 'Volume up', mode: 'instant', verb: 'Click' }, tv_vol_down: { label: 'Volume down', mode: 'instant', verb: 'Click' },
  tv_remote: { label: 'Remote control', mode: 'instant', verb: 'Click', text: 'Power, digits, channel and volume.' },
  vcr: { label: 'VCR', mode: 'instant', verb: 'Click to play the tape', text: 'Still blinking twelve o\'clock.' },
  console: { label: 'Game console', mode: 'instant', verb: 'Click to play', text: 'Older than the television. Still works if you blow on the cartridge.' },
  console_power: { label: 'Console power', mode: 'instant', verb: 'Click to play' },
  pad1: { label: 'Controller 1', mode: 'instant', verb: 'Click to play' }, pad2: { label: 'Controller 2', mode: 'instant', verb: 'Click to play' },
};
const IN_MODE = new Set(['tv_power', 'tv_ch_up', 'tv_ch_down', 'tv_vol_up', 'tv_vol_down', 'tv_remote', 'vcr', 'console', 'console_power', 'pad1', 'pad2', 'couch', 'armchair', 'tv', 'tv_screen']);

export default {
  id: 'living_tv',
  needs: (meta) => !!(meta.tv && meta.seats && meta.console),
  items: ITEMS,
  create(ctx) {
    const { THREE, meta, camera, canvas } = ctx, b2t = ctx.b2t, M = meta.tv;
    const coarse = matchMedia('(pointer: coarse)').matches, instant = ctx.still || ctx.reduceMotion;
    const tv = createTV({ THREE, reduceMotion: ctx.reduceMotion, now: ctx.still ? () => STILL_CLOCK : undefined, channel: 3 });
    tv.texture.flipY = false;
    // the owner's tapes for the VCR (tools/sync_tv.py writes the list). The host caches assets/** for a day: revalidate
    // the list and load each file past the cache with its own version. Nothing is downloaded until channel 10 is watched.
    const USER = new URL('../../assets/user/', import.meta.url);
    fetch(new URL('tv/tv.json', USER), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      const list = (j?.videos || []).filter((v) => v && v.url).map((v) => ({ title: v.title, url: new URL(v.url, USER).href + (v.v ? `?v=${encodeURIComponent(v.v)}` : '') }));
      if (list.length) tv.addVideos(list);
    }).catch(() => {});

    // ------------------------------------------------------------ the tube
    const scr = ctx.fx.fx_tv_screen;
    const U = { map: { value: tv.texture }, uGain: { value: 1.0 }, uExp: { value: 1 }, uN: { value: b2t(M.normal).normalize() },
      uX: { value: new THREE.Vector3(1, 0, 0) }, uY: { value: new THREE.Vector3(0, 1, 0) }, uLight: ctx.shared.uProxyLight,
      tEnv: { value: ctx.envTexture(0) }, uEnvPos: ctx.shared.uEnvPos, uBoxMin: ctx.shared.uBoxMin, uBoxMax: ctx.shared.uBoxMax, uEnvScale: ctx.shared.uEnvScale, uPackSqrt: ctx.shared.uPackSqrt };
    if (scr) scr.material = new THREE.ShaderMaterial({ name: 'fx_tv_screen', uniforms: U, vertexShader: CRT_VERT, fragmentShader: CRT_FRAG });
    const led = (name) => (ctx.fx[name] ? ctx.fx[name].material.uniforms.uI : { value: 0 });
    const tvLed = led('fx_tv_led'), conLed = led('fx_console_led');
    // the picture's rectangle: top left corner and the two edges
    const O = b2t(M.p3), EX = b2t(M.p2).sub(O), EY = b2t(M.p0).sub(O), CEN = b2t(M.center), NRM = b2t(M.normal).normalize();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(NRM, O);
    const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3(), tmp = new THREE.Vector3();
    /** CSS pixel -> picture coordinates (u, v in 0..1, v down), or null when the ray misses the glass */
    function pictureAt(x, y) {
      ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1); rc.setFromCamera(ndc, camera);
      if (!rc.ray.intersectPlane(plane, hitP)) return null;
      tmp.copy(hitP).sub(O);
      const u = tmp.dot(EX) / EX.lengthSq(), v = tmp.dot(EY) / EY.lengthSq();
      return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [u, v] : null;
    }

    // ------------------------------------------------------------ sound
    let ac = null, beepMuted = false;
    const gesture = () => { tv.audio.start(); };                                 // only ever called from a click or a key
    function beep(name) {
      if (tv.audio.muted || beepMuted) return;
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
        const [f0, f1, dur, type] = { point: [660, 990, 0.09, 'square'], bad: [220, 150, 0.16, 'square'], crash: [160, 50, 0.32, 'sawtooth'], tick: [520, 520, 0.035, 'square'],
          move: [420, 420, 0.03, 'square'], win: [520, 1040, 0.28, 'triangle'], over: [330, 110, 0.4, 'triangle'] }[name] || [440, 440, 0.05, 'square'];
        o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
      } catch (e) { beepMuted = true; }
    }
    function toggleMute() { const m = !tv.audio.muted; tv.audio.setMuted(m); say('Sound', m ? 'Muted.' : 'On.', 'M = sound', 1800); }

    // ------------------------------------------------------------ words
    const say = (name, text, hint, ms = 3200) => ctx.say(name, text, hint, 'tv', ms);
    const chName = () => { const c = tv.channels[tv.channel]; return c ? `Channel ${c.number} — ${c.name}` : `Channel ${tv.number}`; };
    const where = () => (con.on ? 'Game console' : !tv.on ? 'Television — off' : chName());
    const tellChannel = () => say(where(), tv.on && !con.on ? tv.listing() : '', seated() ? (coarse ? '' : '↑ ↓ channel · ← → volume · Esc gets up') : '');

    // ------------------------------------------------------------ the set
    function power(on = !tv.on) { gesture(); if (con.on && !on) consoleOff(); tv.power(on); tellChannel(); }
    function channel(dir) { gesture(); if (con.on) consoleOff(); if (!tv.on) tv.power(true); else if (dir > 0) tv.next(); else tv.prev(); tellChannel(); }
    function volume(d) { gesture(); if (!tv.on) return; tv.audio.setVolume(clamp(tv.audio.volume + d, 0, 1)); if (tv.audio.muted && d > 0) tv.audio.setMuted(false); say('Volume', `${Math.round(tv.audio.volume * 20)} of 20`, '', 1600); }
    function digit(d) { gesture(); if (con.on) consoleOff(); if (!tv.on) { tv.power(true); tellChannel(); return; } tv.digit(d); say('Remote control', `${d}`, '', 1200); }
    function playTape() { gesture(); if (con.on) consoleOff(); if (!tv.on) tv.power(true); tv.tune(10); tellChannel(); }
    // the remote: which button is under a point (Blender coordinates)? null from across the room
    const RM = meta.remote, rmRot = (RM ? RM.rot_deg : 0) * Math.PI / 180;
    function remoteButton(hit) {
      if (!RM || !hit || !hit.point || camera.position.distanceTo(hit.point) > 1.15) return null;
      const dx = hit.point.x - RM.pos[0], dy = -hit.point.z - RM.pos[1];
      const lx = dx * Math.cos(rmRot) + dy * Math.sin(rmRot), ly = -dx * Math.sin(rmRot) + dy * Math.cos(rmRot);
      const px = (lx + 0.021) / 0.042 * 112, py = (0.080 - ly) / 0.160 * 384;       // pixels of the remote's printed face (tools/gen_textures_living.py)
      if (py < 56) return { name: 'Power', run: () => power() };
      if (py >= 62 && py < 196) { const r = Math.floor((py - 66) / 30), c = clamp(Math.floor((px - 10) / 30), 0, 2), n = r < 3 ? r * 3 + c + 1 : 0; return { name: `${n}`, run: () => digit(n) }; }
      if (py >= 200 && py < 292) return px < 56 ? (py < 246 ? { name: 'Channel up', run: () => channel(1) } : { name: 'Channel down', run: () => channel(-1) })
        : (py < 246 ? { name: 'Volume up', run: () => volume(0.05) } : { name: 'Volume down', run: () => volume(-0.05) });
      return null;
    }
    function remote(hit) { const b = remoteButton(hit); if (b) b.run(); else if (!tv.on) power(true); else channel(1); }

    // ------------------------------------------------------------ the console: one 640x480 canvas for the list and the games
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 480;
    const g = cv.getContext('2d');
    const con = { on: false, run: null, sel: 0, dirty: true, hover: -1, last: null };
    const inConsole = () => con.on && ctx.modes.active === mode && S.sub === 'console';
    const pad = domInput({ keys: window, canvas: document.createElement('canvas'), w: 320, h: 240, ignore: () => !inConsole() });      // the key map of the desktop host; the pointer is fed by hand
    const ROW_Y = 36, ROW_H = 31, OFF_Y = 196;
    const rowAt = (x, y) => (inRect(x, y, 8, OFF_Y, 304, 20) ? GAMES.length : (y >= ROW_Y && y < ROW_Y + ROW_H * GAMES.length && x >= 8 && x < 312 ? Math.floor((y - ROW_Y) / ROW_H) : -1));
    function drawPicker() {
      con.dirty = false;
      g.setTransform(2, 0, 0, 2, 0, 0); g.imageSmoothingEnabled = false;
      const bg = g.createLinearGradient(0, 0, 0, 240); bg.addColorStop(0, '#101a44'); bg.addColorStop(1, '#060a1e');
      g.fillStyle = bg; g.fillRect(0, 0, 320, 240);
      drawText(g, 'GAME SELECT', 160, 12, '#ffd84a', { scale: 2, align: 'center', shadow: '#000' });
      GAMES.forEach((G, i) => {
        const y = ROW_Y + i * ROW_H, on = i === con.sel;
        if (on) panel(g, 8, y, 304, ROW_H - 2, '#1c3a8c', '#ffd84a');
        const c = G.color ? `rgb(${G.color.map((v) => Math.round(v * 200 + 30)).join(',')})` : '#8aa0c8';
        g.fillStyle = '#2a2d36'; g.fillRect(15, y + 6, 24, 16); g.fillStyle = c; g.fillRect(18, y + 8, 18, 9); g.fillStyle = '#11131a'; g.fillRect(19, y + 19, 16, 3);      // a cartridge
        drawText(g, G.title, 46, y + 2, on ? '#fff' : '#c8d4f0', { scale: 2, shadow: '#000' });
        drawText(g, G.about || '', 46, y + 21, on ? '#dfe8ff' : '#8fa0c8');
        const best = scores.best(G.id);
        if (best > 0) drawText(g, `BEST ${best}`, 306, y + 5, '#ffd84a', { align: 'right' });
      });
      const off = con.sel === GAMES.length;
      panel(g, 8, OFF_Y, 304, 20, off ? '#1c3a8c' : '#0c1430', off ? '#ffd84a' : '#5a6a94');
      drawText(g, 'TELEVISION   SWITCH THE CONSOLE OFF', 160, OFF_Y + 7, off ? '#fff' : '#a8b8d8', { align: 'center' });
      drawText(g, coarse ? 'TAP A CARTRIDGE' : 'UP / DOWN, THEN ENTER     ESC: BACK', 160, 225, '#a8b8d8', { align: 'center' });
    }
    function showPicker() {
      if (con.run) { con.run.stop(); con.run = null; }
      pad.releaseAll(); pad.read(); pad.wake = () => { con.dirty = true; };
      con.dirty = true; con.last = null;
    }
    function startGame(G) {
      if (!G || !con.on) return false;
      if (con.run) con.run.stop();
      pad.read();
      con.sel = GAMES.indexOf(G);
      con.run = runGame(G, { canvas: cv, input: pad, scores, manual: true, scale: 2, seed: ctx.still ? 1998 : undefined, sfx: beep, onExit: showPicker,
        onChange: (s) => { con.last = s; },
        hints: coarse ? { start: 'TAP THE PICTURE TO START', again: 'TAP: PLAY AGAIN', resume: 'TAP TO GO ON', entry: ['TAP THE ARROWS TO CHANGE A LETTER', 'THEN TAP DONE'] }
          : { start: 'PRESS ENTER TO START', again: 'ENTER: PLAY AGAIN   X: GAME SELECT', resume: 'PRESS ENTER   X: GAME SELECT', entry: ['TYPE THREE LETTERS, THEN ENTER', 'OR USE THE ARROW KEYS'] } });
      return true;
    }
    function pickerFrame() {
      const inp = pad.read(), P = inp.pressed, n = GAMES.length + 1, p = inp.pointer;
      let sel = con.sel;
      if (P.has('up')) sel = (sel + n - 1) % n;
      if (P.has('down')) sel = (sel + 1) % n;
      let go = P.has('start') || P.has('a');
      if (p) { const r = rowAt(p.x, p.y); if (r >= 0 && (p.pressed || r !== con.hover)) sel = r; con.hover = r; if (p.pressed && r >= 0) go = true; }
      if (sel !== con.sel) { con.sel = sel; con.dirty = true; beep('move'); }
      if (go) { if (con.sel === GAMES.length) { consoleOff(); S.sub = 'watch'; tellChannel(); } else { beep('point'); startGame(GAMES[con.sel]); } }
      else if (con.dirty) drawPicker();
    }
    function consoleOn() {
      if (con.on) return;
      con.on = true; conLed.value = 3.0;
      if (!tv.on) tv.power(true);
      showPicker(); drawPicker();
      tv.setInput({ canvas: cv, label: 'GAME' });
    }
    function consoleOff() {
      if (!con.on) return;
      if (con.run) { con.run.stop(); con.run = null; }
      pad.releaseAll(); pad.wake = null;
      con.on = false; conLed.value = 0.0;
      tv.setInput(null);
    }

    // ------------------------------------------------------------ sitting down
    const seats = meta.seats.map((s) => ({ id: s.id, pos: b2t(s.pos), kind: s.kind }));
    const S = { sub: 'watch', seat: 1, yaw: 0, pitch: 0, zoom: 0, blend: 1, fov0: 31, fov: 31 };
    const from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 31 }, goal = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 31 };
    const mLook = new THREE.Matrix4(), qY = new THREE.Quaternion(), qP = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), XA = new THREE.Vector3(1, 0, 0);
    const seated = () => ctx.modes.active === mode;
    function fitFov(eye) {      // the lens with which the picture fills the view from the seat
      const d = eye.distanceTo(CEN), a = camera.aspect;
      return THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(M.h / 2 / d / 0.74, M.w / 2 / d / 0.90 / a)));
    }
    function computeGoal() {
      const eye = seats[S.seat].pos, console_ = S.sub === 'console';
      goal.pos.copy(eye);
      mLook.lookAt(eye, CEN, UP); goal.quat.setFromRotationMatrix(mLook);
      if (!console_) { qY.setFromAxisAngle(UP, S.yaw); qP.setFromAxisAngle(XA, S.pitch); goal.quat.premultiply(qY).multiply(qP); }
      const fit = Math.min(S.fov0, fitFov(eye));
      goal.fov = console_ ? fit : S.fov0 + (Math.min(S.fov0, fit * 1.35) - S.fov0) * S.zoom;
    }
    const mode = {
      id: 'living_tv', backLabel: 'Get up', ownsLens: true,
      update(dt) {
        computeGoal();
        if (S.blend < 1) {
          S.blend = Math.min(1, S.blend + dt / 0.85);
          const e = ease(S.blend);
          camera.position.lerpVectors(from.pos, goal.pos, e); camera.quaternion.slerpQuaternions(from.quat, goal.quat, e);
          S.fov = from.fov + (goal.fov - from.fov) * e;
        } else {
          camera.position.copy(goal.pos); camera.quaternion.copy(goal.quat);
          S.fov += (goal.fov - S.fov) * (instant ? 1 : Math.min(1, dt * 7));
        }
        if (Math.abs(camera.fov - S.fov) > 1e-4) { camera.fov = S.fov; camera.updateProjectionMatrix(); }
      },
      requestExit() {
        if (S.sub === 'console' && con.run) { showPicker(); drawPicker(); return; }       // from a game: back to the list
        getUp();
      },
    };
    function startBlend() { from.pos.copy(camera.position); from.quat.copy(camera.quaternion); from.fov = camera.fov; S.blend = instant ? 1 : 0; S.fov = camera.fov; }
    function sitDown(i, sub = 'watch') {
      i = clamp(i, 0, seats.length - 1);
      if (!seated()) {
        S.fov0 = camera.fov;
        if (!ctx.modes.enter(mode)) return false;
        S.yaw = S.pitch = 0; S.zoom = 0;
      }
      S.seat = i; S.sub = sub; if (sub === 'console') { S.yaw = S.pitch = 0; }
      startBlend();
      if (instant) mode.update(0);
      return true;
    }
    function getUp() {
      if (!seated()) return;
      consoleOff();
      S.sub = 'watch';
      ctx.modes.leave({ fly: instant ? 0 : 900 });
    }
    const nearestSeat = (hit, kind) => {
      let best = kind === 'armchair' ? seats.findIndex((s) => s.kind === 'armchair') : 1, bd = 1e9;
      if (kind !== 'armchair' && hit && hit.point) seats.forEach((s, i) => { if (s.kind !== 'couch') return; const d = Math.abs(s.pos.x - hit.point.x); if (d < bd) { bd = d; best = i; } });
      return Math.max(0, best);
    };
    function watch(hit, kind) { gesture(); if (sitDown(nearestSeat(hit, kind), 'watch')) say(where(), tv.on ? tv.listing() : 'Space switches it on.', coarse ? 'Drag to look around' : '↑ ↓ channel · ← → volume · G = console · Esc gets up', 4200); }
    function play() {
      gesture();
      if (!sitDown(seated() ? S.seat : 1, 'console')) return false;
      consoleOn();
      ctx.unsay(); ctx.hideTip();            // the list on the screen says what to do; a label would sit on the picture
      return true;
    }

    // ------------------------------------------------------------ clicks and keys
    const RUN = {
      tv_power: () => power(), tv_ch_up: () => channel(1), tv_ch_down: () => channel(-1), tv_vol_up: () => volume(0.05), tv_vol_down: () => volume(-0.05),
      tv_remote: (hit) => remote(hit), vcr: () => playTape(),
      tv: (hit) => watch(hit, 'couch'), tv_screen: (hit) => (seated() ? (S.zoom = S.zoom > 0.5 ? 0 : 1) : watch(hit, 'couch')),
      couch: (hit) => watch(hit, 'couch'), armchair: (hit) => watch(hit, 'armchair'),
      console: play, console_power: () => (con.on && seated() ? (consoleOff(), S.sub = 'watch', tellChannel()) : play()), pad1: play, pad2: play,
    };
    let down = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!seated()) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: S.yaw, pitch: S.pitch, moved: false, id: e.pointerId };
      if (S.sub === 'console') { gesture(); const p = pictureAt(e.clientX, e.clientY); if (p) pad.pointer(p[0] * 320, p[1] * 240, true); }
    });
    window.addEventListener('pointermove', (e) => {
      if (!seated()) return;
      if (S.sub === 'console') { const p = e.target === canvas ? pictureAt(e.clientX, e.clientY) : null; if (p) pad.pointer(p[0] * 320, p[1] * 240, !!down); else if (!down) pad.pointerOff(); return; }
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 6) down.moved = true;
      if (down.moved) { const k = THREE.MathUtils.degToRad(camera.fov) / window.innerHeight; S.yaw = clamp(down.yaw + dx * k, -1.25, 1.25); S.pitch = clamp(down.pitch + dy * k, -0.6, 0.45); }
    });
    const release = (e) => {
      if (!down) return;
      const d = down; down = null;
      if (!seated()) return;
      if (S.sub === 'console') { const p = pictureAt(e.clientX, e.clientY); if (e.pointerType === 'mouse' && p) pad.pointer(p[0] * 320, p[1] * 240, false); else pad.pointerOff(); return; }
      if (d.moved || performance.now() - d.t > 500 || e.target !== canvas) return;
      ctx.ptr.x = e.clientX; ctx.ptr.y = e.clientY;
      const hit = ctx.pickAt(e.clientX, e.clientY);
      if (!hit) return;
      const k = hit.item.key;
      if (IN_MODE.has(k) && RUN[k]) RUN[k](hit); else ctx.say(hit.item.label, hit.item.text || '', '', k, 2600);
    };
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', (e) => { if (!seated() || S.sub !== 'watch') return; S.zoom = clamp(S.zoom - Math.sign(e.deltaY) * 0.25, 0, 1); e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const act = ctx.modes.active;
      if (e.code === 'KeyM' && !e.repeat && (!act || act === mode || act.id === 'living_board')) {      // the toys and the train have their own M
        if (inConsole() && con.run && con.run.phase === 'entry') return;          // initials are being typed
        if (tv.on || con.on) toggleMute();
        return;
      }
      if (act !== mode || S.sub !== 'watch') return;
      const used = () => { e.preventDefault(); };
      if (e.code === 'ArrowUp') { used(); channel(1); } else if (e.code === 'ArrowDown') { used(); channel(-1); }
      else if (e.code === 'ArrowRight' || e.key === '+' || e.key === '=') { used(); volume(0.05); } else if (e.code === 'ArrowLeft' || e.key === '-') { used(); volume(-0.05); }
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyP') { used(); if (!e.repeat) power(); }
      else if (e.code === 'KeyG' && !e.repeat) { used(); play(); }
      else if (/^[0-9]$/.test(e.key) && !e.repeat) { used(); digit(Number(e.key)); }
    });

    // ------------------------------------------------------------ start: the set is on, silent
    tv.power(true);
    if (instant) { tv.test.settle(); tv.test.render(); }
    const L = ctx.lights.tv, want = new THREE.Color();
    let glowT = 1, glows = 0;

    return {
      RUN,
      DESCRIBE: {
        tv_power: () => ({ name: `Television — ${tv.on ? 'on' : 'off'}`, text: '', hint: 'Click to switch it' }),
        tv: () => ({ name: where(), text: tv.on && !con.on ? tv.listing() : '', hint: 'Click to sit down and watch' }),
        tv_screen: () => ({ name: where(), text: tv.on && !con.on ? tv.listing() : '', hint: 'Click to sit down and watch' }),
        tv_remote: (hit) => { const b = remoteButton(hit); return b ? { name: `Remote — ${b.name}`, text: '', hint: 'Click' } : { name: 'Remote control', text: 'Power, digits, channel and volume.', hint: tv.on ? 'Click: next channel' : 'Click to switch the television on' }; },
        vcr: () => ({ name: 'VCR', text: 'Still blinking twelve o\'clock.', hint: 'Click to play the tape' }),
      },
      update(dt) {
        if (con.on) {
          if (con.run) { if (inConsole() && (con.run.animating || con.run.dirty)) con.run.frame(dt); }
          else if (inConsole()) pickerFrame(); else if (con.dirty) drawPicker();
        }
        tv.update(dt);
        U.uExp.value = ctx.renderer.toneMappingExposure;
        tvLed.value = tv.on ? 3.0 : 0.3;
        // the glow: the picture's average colour into the baked `tv` layer, at most ten times a second and only on a change
        glowT += dt;
        if (glowT >= 0.1) {
          glowT = 0;
          const a = tv.averageColor();
          want.setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
          if (Math.abs(want.r - L.color.r) + Math.abs(want.g - L.color.g) + Math.abs(want.b - L.color.b) > 0.006) { L.color.copy(want); ctx.lightsDirty(); glows++; }
        }
      },
      busy: () => false,                      // the picture is ambient; a seat or a game is a mode, and a mode already runs at full rate
      test: {
        tv, pad, cv, mode, S,
        get on() { return tv.on; }, get number() { return tv.number; }, get channel() { return tv.channel; }, get phase() { return tv.test.phase; },
        get seated() { return seated(); }, get sub() { return seated() ? S.sub : null; }, get seat() { return seats[S.seat].id; },
        get console() { return { on: con.on, game: con.run ? con.run.game.id : null, phase: con.run ? con.run.phase : null, score: con.run ? con.run.score : 0, sel: con.sel, state: con.run ? con.run.state : null }; },
        get glow() { return [L.color.r, L.color.g, L.color.b]; }, get glows() { return glows; },
        get sound() { return { started: tv.audio.started, muted: tv.audio.muted, volume: tv.audio.volume, level: tv.test.audioLevel() }; },
        /** CSS pixel of a point of the picture (u, v in 0..1, v down) */
        screenPx(u, v) { const p = tmp.copy(O).addScaledVector(EX, u).addScaledVector(EY, v).project(camera); return [(p.x + 1) / 2 * window.innerWidth, (1 - p.y) / 2 * window.innerHeight]; },
        pictureAt, games: GAMES.map((G) => G.id), rows: { y: ROW_Y, h: ROW_H, off: OFF_Y },
        sit: (i, sub) => sitDown(i, sub), getUp, play, consoleOn, consoleOff, startGame: (id) => startGame(GAMES.find((G) => G.id === id)), power: (on) => tv.power(on),
      },
    };
  },
};
