// The model railway (docs/contracts.md section 6). Portable: uses only the ★ part of ctx, so the same file runs in the
// bedroom (main.js) and in every roomkit room that has meta.train (blender/trainlib.py).
//   - the train runs on its own (ambient: never `busy`); with prefers-reduced-motion it waits until it is started
//   - power pack: click = stop / start;  lever (or the lamp beside the points) = track switch: loop / tunnel
//   - click the train = ride it (a mode: the eye sits on the leading end; drag looks around; Esc steps off)
//     while riding: Space = stop / go, T = track switch, M = sound, and clicks on the power pack still work
//   - riding into a tunnel: fade to black, then the destination page with ?arrive=train&from=<this room>.
//     The page is checked first (HEAD); if it is not there the tunnel is closed and the train comes back out.
//   - ?arrive=train&from=<room>: start in ride mode, coming out of the tunnel that leads to <room>
import { createTrain, createTrainAudio, pageOf } from '../trainkit.js';

const ROOMS = { bedroom: 'the bedroom', living: 'the living room', pool: 'the pool' };
const nameOf = (id) => ROOMS[id] || id;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const FOV = 70, NEAR = 0.012, BOARD_S = 1.15;
const ease = (f) => (f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const ITEMS = {
  train_track: { label: 'Model railway', mode: 'hover', text: 'O-gauge track, all the way round the room.' },
  train_ctrl: { label: 'Power pack', mode: 'instant', verb: 'Click to stop or start the train' },
  train_switch: { label: 'Track switch', mode: 'instant', verb: 'Click to throw it' },
  train_portal: { label: 'Tunnel', mode: 'hover', text: 'A tunnel through the wall.' },
  train_loco: { label: 'Model train', mode: 'instant', verb: 'Click to ride it' },
};

export default {
  id: 'train',
  needs: (meta) => !!(meta.train && meta.train.loop && meta.train.loop.length > 2),
  items: ITEMS,
  async create(ctx) {
    const { THREE, camera, canvas, meta, Q } = ctx, T = meta.train;
    const room = ctx.room || T.room || ({ 'living.html': 'living', 'pool.html': 'pool' }[location.pathname.split('/').pop()] || 'bedroom');
    const kit = createTrain({ THREE, scene: ctx.scene, train: T, b2t: ctx.b2t, material: ctx.proxyMaterial, emissive: ctx.emissiveMaterial,
      reduceMotion: ctx.reduceMotion, still: ctx.still });
    const S = kit.state, spurs = kit.spurs, audio = createTrainAudio();
    let fadeEl = document.getElementById('fade');
    if (!fadeEl) { fadeEl = document.createElement('div'); fadeEl.style.cssText = 'position:fixed;inset:0;z-index:4;background:#000;opacity:0;pointer-events:none;transition:opacity .32s linear'; document.body.appendChild(fadeEl); }
    const ownFade = !fadeEl.id;
    let dark = false;
    const fade = (on) => { if (on === dark) return; dark = on; if (ownFade) fadeEl.style.opacity = on ? 1 : 0; else fadeEl.classList.toggle('on', on); };

    // items that exist only here; the baked ones (track, power pack, lever plate, portal) come from meta.items
    const box = new THREE.Box3(); for (const p of kit.loop.pts) box.expandByPoint(p); box.expandByScalar(0.1);
    for (const k of ['train_loco', 'train_ctrl', 'train_switch']) if (!ctx.items.get(k)) ctx.items.add(k, ITEMS[k], box.clone());

    // ---- is the room at the other end there? (asked when it matters: the lever is thrown, or a rider enters the tunnel)
    const open = {}, asked = {};
    const urlOf = (to) => { const u = new URL(pageOf(to), document.baseURI); u.searchParams.set('arrive', 'train'); u.searchParams.set('from', room); return u.href; };
    function check(to) {
      const now = performance.now();
      if (!asked[to] || (open[to] === false && now - asked[to].t > 15000)) {
        asked[to] = { t: now, p: fetch(new URL(pageOf(to), document.baseURI), { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok, () => false).then((ok) => { open[to] = ok; return ok; }) };
      }
      return asked[to].p;
    }

    // ---- words
    let labelUntil = 0;
    const tell = (name, text, hint, key, ms = 4200) => {
      if (ride.on) { ctx.ptr.x = window.innerWidth * 0.5 - 115; ctx.ptr.y = window.innerHeight * 0.86; labelUntil = performance.now() + ms; }
      ctx.say(name, text, hint, key, ms);
    };
    const swText = () => (S.sw === 0 ? 'Set to the loop.' : `Set to the tunnel to ${nameOf(spurs[S.sw - 1].to)}.`);
    const nearestSpur = (p) => { let b = 0, bd = Infinity; if (p) spurs.forEach((s, i) => { const d = s.portal.distanceToSquared(p); if (d < bd) { bd = d; b = i; } }); return spurs[b]; };
    const DESCRIBE = {
      train_track: () => ({ name: 'Model railway', text: T.support === 'ground' ? 'O-gauge track on a gravel roadbed.' : 'O-gauge track on a plank shelf, all the way round the room.', hint: '' }),
      train_loco: () => ({ name: 'Model train', text: S.power ? '' : 'Standing still.', hint: 'Click to ride it' }),
      train_ctrl: () => ({ name: `Power pack — ${S.power ? 'on' : 'off'}`, text: '', hint: S.power ? 'Click to stop the train' : 'Click to start the train' }),
      train_switch: () => ({ name: 'Track switch', text: spurs.length ? swText() : 'Nothing to switch here.', hint: spurs.length ? 'Click to throw it' : '' }),
      train_portal: (hit) => {
        const s = nearestSpur(hit && hit.point); if (!s) return { name: 'Tunnel', text: ITEMS.train_portal.text, hint: '' };
        return { name: `Tunnel to ${nameOf(s.to)}`, text: open[s.to] === false ? 'Closed: the line is not open yet.' : 'Throw the track switch and ride the train through.', hint: '' };
      },
    };
    const RUN = {
      train_ctrl: () => { const on = kit.togglePower(); tell(`Power pack — ${on ? 'on' : 'off'}`, on ? 'The train pulls away.' : 'The train coasts to a stop.', '', 'train_ctrl', 2600); },
      train_switch: () => {
        if (!spurs.length) return;
        const i = kit.cycleSwitch();
        tell('Track switch', swText(), i ? 'The train takes the tunnel on its next pass' : '', 'train_switch', 3600);
        if (i) { const to = spurs[i - 1].to; check(to).then((ok) => { if (!ok && S.sw === i) tell('Track switch', `Set to the tunnel, but the line to ${nameOf(to)} is closed.`, 'The train will come straight back out', 'train_switch', 4200); }); }
      },
      train_loco: () => {
        if (!board(false)) return;
        audio.start(); audio.horn();
        tell('On the train', S.power ? 'Drag to look around.' : 'Drag to look around. Space starts the train.', coarse ? 'Tap the power pack or the switch lamp as you pass' : 'T: track switch · Space: stop / go · M: sound', 'train_loco', 7000);
      },
    };
    const coarse = matchMedia('(pointer: coarse)').matches;

    // ---- riding
    const ride = { on: false, phase: 'idle', t: 0, yaw: 0, pitch: 0, blend: 0, travel: null, arriving: 0 };
    const eye = new THREE.Vector3(), look = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), qp = new THREE.Quaternion();
    const from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 40 };
    let drag = null;
    const mode = { id: 'train', backLabel: 'Step off the train', ownsLens: true, exposureGain: 2.6, update: rideUpdate, requestExit: stepOff };      // exposureGain: it is dim up under the ceiling
    function board(arriving) {
      if (ride.on || S.hidden && !arriving) return false;
      from.pos.copy(camera.position); from.quat.copy(camera.quaternion); from.fov = camera.fov;
      if (!ctx.modes.enter(mode)) return false;
      ride.on = true; ride.yaw = ride.pitch = 0; ride.t = 0; ride.blend = 0; ride.travel = null; drag = null;
      ride.phase = arriving || ctx.reduceMotion || ctx.still ? 'ride' : 'board';
      camera.near = NEAR; camera.updateProjectionMatrix();
      return true;
    }
    function stepOff() {
      if (!ride.on) return;
      ride.on = false; ride.phase = 'idle'; drag = null; labelUntil = 0; audio.stop();
      if (ride.travel) { ride.travel = null; kit.hold = false; }
      fade(false);
      ctx.modes.leave({ fly: 900 });
    }
    function rideUpdate(dt) {
      if (!ride.on) return;
      kit.cab(eye, look);
      m4.lookAt(eye, look, UP); q.setFromRotationMatrix(m4);
      q.premultiply(qy.setFromAxisAngle(UP, ride.yaw)).multiply(qp.setFromAxisAngle(XAX, ride.pitch));
      let fov = FOV;
      if (ride.phase === 'board') {
        ride.t += dt / BOARD_S; const e = ease(clamp(ride.t, 0, 1));
        camera.position.lerpVectors(from.pos, eye, e); camera.quaternion.slerpQuaternions(from.quat, q, e); fov = from.fov + (FOV - from.fov) * e;
        if (ride.t >= 1) ride.phase = 'ride';
      } else if (ride.blend > 0) {                                   // the train changed direction: walk to the other end
        ride.blend = Math.max(0, ride.blend - dt / 0.9); const e = ease(1 - ride.blend);
        camera.position.lerpVectors(from.pos, eye, e); camera.quaternion.slerpQuaternions(from.quat, q, e);
      } else { camera.position.copy(eye); camera.quaternion.copy(q); }
      if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
    kit.on('reverse', () => { if (ride.on && ride.phase === 'ride') { from.pos.copy(camera.position); from.quat.copy(camera.quaternion); ride.blend = 1; ride.yaw = ride.pitch = 0; } });

    // input while riding (the room ignores the pointer while a mode is on)
    const wake = () => { if (ride.on && !audio.on && !audio.muted) audio.start(); };
    canvas.addEventListener('pointerdown', (e) => { if (!ride.on) return; wake(); drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false }; });
    window.addEventListener('pointermove', (e) => {
      if (!ride.on || !drag) return;
      const k = 0.0032; ride.yaw = clamp(ride.yaw + (e.clientX - drag.x) * k, -2.9, 2.9); ride.pitch = clamp(ride.pitch + (e.clientY - drag.y) * k, -1.1, 1.0);
      drag.x = e.clientX; drag.y = e.clientY; if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
    }, true);
    window.addEventListener('pointerup', (e) => {
      const d = drag; drag = null;
      if (!ride.on || !d || d.moved || e.target !== canvas || performance.now() - d.t > 500 || ride.phase !== 'ride') return;
      const h = ctx.pickAt(e.clientX, e.clientY), k = h && h.item.key;          // a plain click: the power pack and the switch still work from the train
      if (k === 'train_ctrl' || k === 'train_switch') RUN[k](h);
    });
    window.addEventListener('blur', () => { drag = null; });
    window.addEventListener('keydown', (e) => {
      if (!ride.on || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') { e.preventDefault(); wake(); RUN.train_ctrl(); }
      else if (e.code === 'KeyT') { wake(); RUN.train_switch(); }
      else if (e.code === 'KeyM') { const m = audio.toggleMute(); if (!m) audio.start(); tell('Sound', m ? 'Muted.' : 'On.', '', 'train_loco', 1800); }
    });

    // ---- travel: a ridden train goes into a tunnel
    let onTravel = null;                                  // test hook: (url) => {} instead of leaving the page
    function travelStep(dt) {
      if (!ride.on) return;
      const sp = S.route >= 0 ? spurs[S.route] : null;
      if (!ride.travel && sp && S.m > 0 && kit.leadU() >= sp.ps - 0.03) { ride.travel = { to: sp.to, t: 0, state: 'check', ok: null }; const tr = ride.travel; check(sp.to).then((ok) => { tr.ok = ok; }); }
      const tr = ride.travel; if (!tr) return;
      tr.t += dt;
      if (tr.state === 'check' && tr.t > 0.45 && (tr.ok !== null || tr.t > 4)) {
        kit.hold = true; tr.t = 0;
        if (tr.ok) { tr.state = 'gone'; const url = urlOf(tr.to); if (onTravel) onTravel(url); else window.location.assign(url); }
        else { tr.state = 'closed'; tell('Tunnel closed', `The line to ${nameOf(tr.to)} is not open yet.`, 'Back we go', 'train_loco', 2600); }
      } else if ((tr.state === 'closed' && tr.t > 1.5) || (tr.state === 'gone' && tr.t > 2.5)) { ride.travel = null; kit.release(); }      // 'gone' and still here: nothing took us away
    }

    // ---- arriving by train from another room
    let wantBoard = false;
    if (Q.get('arrive') === 'train') {
      const k = spurs.findIndex((s) => s.to === Q.get('from'));
      if (k >= 0) kit.arrive(k, ctx.still ? -0.35 : 0.12);
      kit.setPower(true);
      if (k >= 0 && !ctx.still) { fadeEl.style.transition = 'none'; fade(true); ride.arriving = 1; }
      wantBoard = true;
    }
    let tries = 0;
    const arrive = () => {
      if (!board(true)) { if (++tries > 90) { wantBoard = false; ride.arriving = 0; fadeEl.style.transition = ''; fade(false); } return; }      // the room would not let us in: just show it
      wantBoard = false;
      const frm = Q.get('from');
      tell(cap(nameOf(room)), frm && frm !== room ? `By rail from ${nameOf(frm)}.` : 'On the train.', coarse ? 'Drag to look around' : 'Drag to look around · Esc steps off', 'train_loco', 6000);
    };
    if (wantBoard) arrive();

    let hl = null;
    return {
      RUN, DESCRIBE,
      update(dt) {
        if (wantBoard) arrive();
        kit.update(dt);
        if (ride.on) {
          travelStep(dt);
          if (ride.arriving && ++ride.arriving > 4) { ride.arriving = 0; fadeEl.style.transition = ''; }
          const sp = S.route >= 0 ? spurs[S.route] : null;                 // black whenever the eye is behind the wall
          if (!ride.arriving) fade(!!ride.travel || (!!sp && kit.eyeU() > sp.ps - (S.m > 0 ? 0.115 : 0)));
          audio.update(S.v, dt, dark);
          if (labelUntil && performance.now() > labelUntil) { labelUntil = 0; ctx.unsay(); ctx.hideTip(); }
        }
      },
      pick: (ray) => kit.pick(ray),
      hover(hit) { const k = hit && ITEMS[hit.item.key] ? hit.item.key : null; if (k !== hl) { hl = k; kit.highlight(k); } },
      busy: () => kit.busy(),
      test: {
        kit, room, open, urlOf,
        get state() { return { route: S.route, x: S.x, o: S.o, m: S.m, v: S.v, power: S.power, sw: S.sw, phase: S.phase, hidden: S.hidden, riding: ride.on, ride: ride.phase, travel: ride.travel ? ride.travel.state : null, dark, sound: audio.on, muted: audio.muted }; },
        /** locomotive position in Blender coordinates */
        get pos() { kit.locoPos(eye); return [eye.x, -eye.z, eye.y]; },
        /** distance of the locomotive's middle from the track centreline (loop or the spur it is on), metres */
        offTrack() { kit.locoPos(eye); let best = 1e9; const scan = (pl, n) => { for (let i = 0; i <= n; i++) { pl.at(pl.length * i / n, look); look.y = eye.y; best = Math.min(best, look.distanceTo(eye)); } }; scan(kit.loop, 4000); for (const s of spurs) scan(s.path, 400); return best; },
        place: (s, m = 1) => kit.placeAt(s, m), power: (on) => kit.setPower(on), setSwitch: (i) => kit.setSwitch(i),
        board: () => board(false), stepOff, busy: () => kit.busy(),
        set onTravel(fn) { onTravel = fn; },
        /** forget what is known about the destination pages (they are asked again) */
        forget() { for (const k of Object.keys(asked)) delete asked[k]; for (const k of Object.keys(open)) delete open[k]; },
      },
    };
  },
};
