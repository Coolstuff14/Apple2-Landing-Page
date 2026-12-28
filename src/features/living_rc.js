// Radio-controlled toys: the helicopter and the car (kits/rc.js), in every room that has them (docs/contracts.md section 8).
// Reads meta.rc_toys, or the living room's meta.rc ({ colliders: [{ name, lo, hi }], bounds { lo, hi }, floor?, heli / car
// { pos, dir } = parked here at the start of a visit, portals [...] }, Blender coordinates). The pool's meta.rc is its boat's.
//   - click a transmitter on the coffee table, or the toy itself: fly / drive it from the chase camera (a mode)
//     helicopter: W A S D or arrows fly, Space / E up, Shift / Q down; mouse: position steers, button = up, right button = down;
//                 touch: drag = stick, a second finger dragged up / down = lift.     car: W A S D or arrows, Space = boost.
//   - Esc (or the back button): the helicopter sets itself down where it is, the car stops; they stay where they were left
//   - click the landing pad / the parking bay: the toy is carried home (from whichever room it was left in)
//   - drive it through an opening with a portal (the living room's front door, the kitchen's open window): fade, the other
//     room's page loads with ?arrive=rc&kind=<car|heli>&from=<this room>, and the toy comes in there, still driven.
//     Where each toy is (room + pose) is kept in sessionStorage for the visit (key 'rc-toys').
//   - M = sound (only while driving). The furniture, the walls, the board game on the table are obstacles.
import { createVehicle, createRcInput, createRcAudio, rcFromBlender } from '../kits/rc.js';
import { PAGES, roomOfPage, pageFade, forgetArrival } from './doors.js';

const STORE = 'rc-toys';
const readStore = () => { try { return JSON.parse(sessionStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } };
const writeStore = (s) => { try { sessionStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode: toys reset per page */ } };
const toysOf = (meta) => meta.rc_toys || (meta.rc && (meta.rc.heli || meta.rc.car || meta.rc.portals) ? meta.rc : null);

const ITEMS = {
  rc_tx_heli: { label: 'Helicopter transmitter', mode: 'instant', verb: 'Click to fly the helicopter', text: 'Two sticks and an aerial.' },
  rc_tx_car: { label: 'Car transmitter', mode: 'instant', verb: 'Click to drive the car', text: 'Two sticks and an aerial.' },
  rc_heli: { label: 'RC helicopter', mode: 'instant', verb: 'Click to fly it', text: 'Two rotors, one on top of the other. It mostly goes where you want.' },
  rc_car: { label: 'RC car', mode: 'instant', verb: 'Click to drive it', text: 'An off-road buggy. The coffee table is a tunnel.' },
};

export default {
  id: 'living_rc',
  needs: (meta) => { const R = toysOf(meta); return !!(R && R.colliders && R.bounds); },
  items: ITEMS,
  create(ctx) {
    const { THREE, scene, camera, meta, Q } = ctx, R = toysOf(meta);
    const room = ctx.room || roomOfPage(), portals = (R.portals || []).filter((p) => PAGES[p.to]);
    const store = readStore();
    const coarse = matchMedia('(pointer: coarse)').matches, instant = ctx.still || ctx.reduceMotion;
    const extra = (ctx.living && ctx.living.colliders) || [];                    // things drawn live by other features (the board, the game boxes)
    const world = rcFromBlender({ colliders: R.colliders.map((c) => ({ min: c.lo || c.min, max: c.hi || c.max })).concat(extra), bounds: { min: R.bounds.lo || R.bounds.min, max: R.bounds.hi || R.bounds.max } });
    const spawnOf = (p) => rcFromBlender({ spawn: { pos: p.pos, yaw: p.yaw ?? Math.atan2(p.dir[1], p.dir[0]) } }).spawn;      // Blender heading, counter-clockwise from +x
    const blo = R.bounds.lo || R.bounds.min, bhi = R.bounds.hi || R.bounds.max;
    // the chase camera stays a little outside the flying box (in the living room: the room less 16 cm, under the ceiling)
    const camBox = rcFromBlender({ bounds: { min: [blo[0] - 0.06, blo[1] - 0.06, (R.floor_z || 0) + 0.10], max: [bhi[0] + 0.06, bhi[1] + 0.06, bhi[2] + 0.46] } }).bounds;
    // ... and is not pushed about by thin things overhead or on poles (the toy still collides with them)
    const camCols = rcFromBlender({ colliders: R.colliders.filter((c) => !/^(ceiling_fan|floor_lamp_shade|table_lamp|tv_antenna)$/.test(c.name || '')).map((c) => ({ min: c.lo || c.min, max: c.hi || c.max })).concat(extra) }).colliders;
    // meta.rc.bounds is the box the helicopter may fly in (clear of walls and shelf); the car keeps to the floor and goes right up to the walls
    const fz = R.floor_z || 0;
    const floorBox = rcFromBlender({ bounds: R.floor ? { min: R.floor.lo, max: R.floor.hi } : { min: [0.03, -meta.room.d + 0.03, fz], max: [meta.room.w - 0.03, -0.03, fz + 1.0] } }).bounds;
    // where a toy starts on this page: parked here, left here earlier in the visit, or nowhere (it is in another room)
    const arriving = Q.get('arrive') === 'rc' ? { kind: Q.get('kind'), portal: portals.find((p) => p.to === Q.get('from')) } : null;
    const startOf = (kind) => {
      if (arriving && arriving.kind === kind && arriving.portal) {
        const P = arriving.portal, sp = P.spawn;      // a helicopter comes in flying: at the opening's mid height if the spawn is on the floor
        if (kind !== 'heli') return { here: true, spawn: sp };
        const z = Math.max(sp.pos[2], Math.min((P.lo[2] + P.hi[2]) / 2, bhi[2] - 0.15));
        return { here: true, spawn: { pos: [sp.pos[0], sp.pos[1], z], dir: sp.dir } };
      }
      const s = store[kind];
      if (s && s.room !== room) return { here: false, spawn: R[kind] || (portals[0] && portals[0].spawn) || { pos: [blo[0] + 0.3, blo[1] + 0.3, fz], dir: [1, 0] } };
      if (s && s.room === room) return { here: true, spawn: s.pos ? { pos: s.pos, yaw: s.yaw } : R[kind] || (portals[0] && portals[0].spawn) };
      return { here: !!R[kind], spawn: R[kind] || (portals[0] && portals[0].spawn) || { pos: [blo[0] + 0.3, blo[1] + 0.3, fz], dir: [1, 0] } };
    };
    const mk = (kind, park, colors) => createVehicle(kind, { THREE, scene, colliders: world.colliders, bounds: kind === 'car' ? floorBox : world.bounds, floorY: fz, spawn: spawnOf(park),
      material: ctx.proxyMaterial, colors, cameraBounds: camBox, cameraColliders: camCols });
    const audio = createRcAudio();
    let active = null;
    const sticks = createRcInput(ctx.canvas, { audio, onMute: (m) => { if (active) ctx.say(active.name, m ? 'Sound off.' : 'Sound on.', 'M = sound', active.key, 1800); } });
    const ghost = new THREE.PerspectiveCamera(), from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, size = new THREE.Vector3(), hitP = new THREE.Vector3();
    let clock = 0;

    function toy(kind, v, key, name, backLabel, help, chase) {
      const T = { kind, v, key, name, driving: false, blend: 1, coast: 0, present: true, ball: new THREE.Sphere(new THREE.Vector3(), Math.max(0.13, v.radius * 1.05)), item: ctx.items.add(key, ITEMS[key], new THREE.Box3()) };
      T.mode = {
        id: 'living_rc_' + kind, backLabel,
        update(dt) {
          v.update(dt, sticks.read(dt), clock);
          audio.update(v);
          if (!travel.on) crossing(T);
          if (T.blend < 1) {       // the first second: from where the visitor stood to the chase camera
            T.blend = Math.min(1, T.blend + dt / 0.9);
            v.chase(ghost, dt, chase);
            const e = T.blend < 0.5 ? 4 * T.blend ** 3 : 1 - Math.pow(-2 * T.blend + 2, 3) / 2;
            camera.position.lerpVectors(from.pos, ghost.position, e); camera.quaternion.slerpQuaternions(from.quat, ghost.quaternion, e);
          } else v.chase(camera, dt, chase);
        },
        requestExit() { T.leave(); },
      };
      T.enter = (snap = false) => {
        if (!T.present || active || !ctx.modes.enter(T.mode)) return false;
        active = T; T.driving = true; sticks.enabled = true;
        v.setColliders(world.colliders.concat(toys.filter((o) => o !== T && o.present).map((o) => o.solid())));      // the other toy, where it stands now, is in the way too
        from.pos.copy(camera.position); from.quat.copy(camera.quaternion);
        T.blend = instant || snap ? 1 : 0;
        ghost.fov = camera.fov; ghost.aspect = camera.aspect; ghost.updateProjectionMatrix();
        v.chase(ghost, 0, { ...chase, snap: true });
        if (T.blend >= 1) v.chase(camera, 0, { ...chase, snap: true });
        ctx.say(name, coarse ? help[1] : help[0], coarse ? '' : 'M = sound · Esc = back', key, 6000);
        return true;
      };
      T.leave = () => {
        if (!T.driving) return;
        T.driving = false; active = null; sticks.enabled = false; audio.stop(); T.coast = 6;
        if (kind === 'heli') v.land();                    // it sets itself down where it is
        ctx.modes.leave({ fly: instant ? 0 : 900 });
        save();
      };
      T.show = (on) => { T.present = on; v.setVisible(on); if (!on) T.item.box.makeEmpty(); };
      T.home = () => {
        if (T.driving || !R[kind]) return false;
        v.reset(spawnOf(R[kind])); T.coast = 0; T.show(true);
        store[kind] = { room }; writeStore(store);
        ctx.say(name, kind === 'heli' ? 'Back on its pad.' : 'Back in its bay.', '', key, 2200);
        return true;
      };
      T.solid = () => { const p = v.pose.position, r = v.radius * 0.9; return { min: [p.x - r, p.y - 0.02, p.z - r], max: [p.x + r, p.y + v.height, p.z + r] }; };
      T.pose = () => { const p = v.pose; return { x: p.position.x, y: -p.position.z, z: p.position.y, yaw: p.yaw, speed: p.speed, grounded: p.grounded, altitude: p.altitude, moving: v.moving }; };      // Blender coordinates
      return T;
    }
    const startH = startOf('heli'), startC = startOf('car');
    const heli = toy('heli', mk('heli', startH.spawn), 'rc_heli', 'RC helicopter', 'Land and put the transmitter down',
      ['W A S D or the arrow keys fly. Space lifts, Shift sinks.', 'Drag to fly. A second finger, dragged up or down, lifts and sinks.'], { distance: 1.05, height: 0.38 });
    const car = toy('car', mk('car', startC.spawn, { body: '#2743b0', accent: '#f6d21e' }), 'rc_car', 'RC car', 'Put the transmitter down',
      ['W A S D or the arrow keys drive. Space is the boost.', 'Drag to drive. A second finger is the boost.'], { distance: 0.75, height: 0.26 });
    const toys = [heli, car];
    heli.show(startH.here); car.show(startC.here);

    // ---- where the toys are, for the other pages of this visit
    function save() {
      for (const T of toys) {
        if (!T.present || (store[T.kind] && store[T.kind].room !== room)) continue;
        const p = T.pose();
        store[T.kind] = { room, pos: [+p.x.toFixed(4), +p.y.toFixed(4), +(T.kind === 'heli' ? p.z - T.v.test.body.down : fz).toFixed(4)], yaw: -p.yaw };
      }
      writeStore(store);
    }
    addEventListener('pagehide', save);

    // ---- through an opening into the next room
    const travel = { on: false, to: null, onTravel: null, url: null };
    const urlOf = (to, kind) => { const u = new URL(PAGES[to], document.baseURI); u.searchParams.set('arrive', 'rc'); u.searchParams.set('kind', kind); u.searchParams.set('from', room); return u.href; };
    function crossing(T) {
      const p = T.pose();
      for (const P of portals) {
        if (P.kinds && !P.kinds.includes(T.kind)) continue;
        if (p.x < P.lo[0] || p.x > P.hi[0] || p.y < P.lo[1] || p.y > P.hi[1] || p.z < P.lo[2] - 0.05 || p.z > P.hi[2]) continue;
        const vel = T.v.pose.velocity, out = vel.x * P.normal[0] - vel.z * P.normal[1];      // three.js velocity -> Blender plan, along the normal
        if (out < 0.05) continue;
        travel.on = true; travel.to = P.to; travel.url = urlOf(P.to, T.kind);
        store[T.kind] = { room: P.to }; writeStore(store);
        pageFade(true, instant);
        setTimeout(() => {
          if (travel.onTravel) { T.leave(); T.show(false); travel.on = false; pageFade(false, true); travel.onTravel(travel.url); return; }
          save();
          window.location.assign(travel.url);
        }, instant ? 0 : 380);
        return;
      }
    }

    // ---- arriving with a toy: it comes in driven (the room may not let us into a mode on the first frames: retry)
    let wantDrive = arriving && arriving.portal ? (arriving.kind === 'heli' ? heli : arriving.kind === 'car' ? car : null) : null;
    if (wantDrive) { forgetArrival(); store[wantDrive.kind] = { room }; writeStore(store); if (!instant) { pageFade(true, true); setTimeout(() => pageFade(false), 80); } }
    let driveTries = 0;
    const WHERE = { bedroom: 'in the bedroom', living: 'in the living room', kitchen: 'in the kitchen', pool: 'out in the backyard' };
    const tx = (T) => {
      if (T.present) return T.enter();
      ctx.say(T.name, `It was left ${WHERE[store[T.kind]?.room] || 'in another room'}.`, R[T.kind] ? (T.kind === 'heli' ? 'Click the landing pad to fetch it' : 'Click the parking bay to fetch it') : '', T.key, 3600);
      return false;
    };

    return {
      RUN: {
        rc_tx_heli: () => tx(heli), rc_heli: () => heli.enter(), rc_tx_car: () => tx(car), rc_car: () => car.enter(),
        helipad: () => heli.home(), car_bay: () => car.home(),
      },
      update(dt) {
        clock += dt;
        if (wantDrive) { if (wantDrive.enter(true) || ++driveTries > 120) wantDrive = null; }
        for (const T of toys) {
          if (!T.present) continue;
          if (!T.driving) { T.v.update(dt, null, clock); if (T.coast > 0) T.coast -= dt; }
          const p = T.v.pose.position; T.ball.center.set(p.x, p.y + T.v.height * 0.45, p.z);
          T.item.box.setFromCenterAndSize(T.ball.center, size.setScalar(T.ball.radius * 2));
        }
      },
      pick(ray) {
        let best = null;
        for (const T of toys) { if (!T.present) continue; const h = ray.intersectSphere(T.ball, hitP); if (h) { const d = h.distanceTo(ray.origin); if (!best || d < best.dist) best = { key: T.key, sub: 0, dist: d, point: h.clone() }; } }
        return best;
      },
      // the visitor started these: a helicopter settling after the transmitter was put down, a car rolling out
      busy: () => !!wantDrive || travel.on || toys.some((T) => T.present && !T.driving && T.coast > 0 && T.v.moving),
      test: {
        heli: heli.v, car: car.v, sticks, audio, world,
        get driving() { return active ? active.kind : null; },
        enter: (kind) => (kind === 'heli' ? heli : car).enter(), leave: () => { if (active) active.leave(); }, home: (kind) => (kind === 'heli' ? heli : car).home(),
        pose: (kind) => (kind === 'heli' ? heli : car).pose(),
        spawn: { heli: R.heli, car: R.car },
        room, portals, travel, present: (kind) => (kind === 'heli' ? heli : car).present,
        store: () => readStore(), clearStore: () => { try { sessionStorage.removeItem(STORE); } catch { /* */ } },
      },
    };
  },
};
