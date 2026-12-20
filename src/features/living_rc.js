// The living room's radio-controlled toys: a helicopter on its landing pad and a car in its parking bay (kits/rc.js).
// Room `living` only: it needs meta.rc from blender/room_living.py ({ colliders: [{ name, lo, hi }], bounds { lo, hi },
// heli / car { pos, dir } }, Blender coordinates).
//   - click a transmitter on the coffee table, or the toy itself: fly / drive it from the chase camera (a mode)
//     helicopter: W A S D or arrows fly, Space / E up, Shift / Q down; mouse: position steers, button = up, right button = down;
//                 touch: drag = stick, a second finger dragged up / down = lift.     car: W A S D or arrows, Space = boost.
//   - Esc (or the back button): the helicopter sets itself down where it is, the car stops; they stay where they were left
//   - click the landing pad / the parking bay: the toy is carried home
//   - M = sound (only while driving). The furniture, the walls, the board game on the table are obstacles.
import { createVehicle, createRcInput, createRcAudio, rcFromBlender } from '../kits/rc.js';

const ITEMS = {
  rc_tx_heli: { label: 'Helicopter transmitter', mode: 'instant', verb: 'Click to fly the helicopter', text: 'Two sticks and an aerial.' },
  rc_tx_car: { label: 'Car transmitter', mode: 'instant', verb: 'Click to drive the car', text: 'Two sticks and an aerial.' },
  rc_heli: { label: 'RC helicopter', mode: 'instant', verb: 'Click to fly it', text: 'Two rotors, one on top of the other. It mostly goes where you want.' },
  rc_car: { label: 'RC car', mode: 'instant', verb: 'Click to drive it', text: 'An off-road buggy. The coffee table is a tunnel.' },
};

export default {
  id: 'living_rc',
  needs: (meta) => !!(meta.rc && meta.rc.heli && meta.rc.car),
  items: ITEMS,
  create(ctx) {
    const { THREE, scene, camera, meta } = ctx, R = meta.rc;
    const coarse = matchMedia('(pointer: coarse)').matches, instant = ctx.still || ctx.reduceMotion;
    const extra = (ctx.living && ctx.living.colliders) || [];                    // things drawn live by other features (the board, the game boxes)
    const world = rcFromBlender({ colliders: R.colliders.map((c) => ({ min: c.lo, max: c.hi })).concat(extra), bounds: { min: R.bounds.lo, max: R.bounds.hi } });
    const spawnOf = (p) => rcFromBlender({ spawn: { pos: p.pos, yaw: Math.atan2(p.dir[1], p.dir[0]) } }).spawn;      // Blender heading, counter-clockwise from +x
    const camBox = { min: [0.16, 0.10, 0.16], max: [meta.room.w - 0.16, 2.36, meta.room.d - 0.16] };                 // the chase camera stays in the room
    // ... and is not pushed about by thin things overhead or on poles (the toy still collides with them)
    const camCols = rcFromBlender({ colliders: R.colliders.filter((c) => !/^(ceiling_fan|floor_lamp_shade|table_lamp|tv_antenna)$/.test(c.name)).map((c) => ({ min: c.lo, max: c.hi })).concat(extra) }).colliders;
    // meta.rc.bounds is the box the helicopter may fly in (clear of walls and shelf); the car keeps to the floor and goes right up to the walls
    const floorBox = rcFromBlender({ bounds: { min: [0.03, -meta.room.d + 0.03, 0], max: [meta.room.w - 0.03, -0.03, 1.0] } }).bounds;
    const mk = (kind, park, colors) => createVehicle(kind, { THREE, scene, colliders: world.colliders, bounds: kind === 'car' ? floorBox : world.bounds, floorY: R.floor_z || 0, spawn: spawnOf(park),
      material: ctx.proxyMaterial, colors, cameraBounds: camBox, cameraColliders: camCols });
    const audio = createRcAudio();
    let active = null;
    const sticks = createRcInput(ctx.canvas, { audio, onMute: (m) => { if (active) ctx.say(active.name, m ? 'Sound off.' : 'Sound on.', 'M = sound', active.key, 1800); } });
    const ghost = new THREE.PerspectiveCamera(), from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, size = new THREE.Vector3(), hitP = new THREE.Vector3();
    let clock = 0;

    function toy(kind, v, key, name, backLabel, help, chase) {
      const T = { kind, v, key, name, driving: false, blend: 1, coast: 0, ball: new THREE.Sphere(new THREE.Vector3(), Math.max(0.13, v.radius * 1.05)), item: ctx.items.add(key, ITEMS[key], new THREE.Box3()) };
      T.mode = {
        id: 'living_rc_' + kind, backLabel,
        update(dt) {
          v.update(dt, sticks.read(dt), clock);
          audio.update(v);
          if (T.blend < 1) {       // the first second: from where the visitor stood to the chase camera
            T.blend = Math.min(1, T.blend + dt / 0.9);
            v.chase(ghost, dt, chase);
            const e = T.blend < 0.5 ? 4 * T.blend ** 3 : 1 - Math.pow(-2 * T.blend + 2, 3) / 2;
            camera.position.lerpVectors(from.pos, ghost.position, e); camera.quaternion.slerpQuaternions(from.quat, ghost.quaternion, e);
          } else v.chase(camera, dt, chase);
        },
        requestExit() { T.leave(); },
      };
      T.enter = () => {
        if (active || !ctx.modes.enter(T.mode)) return false;
        active = T; T.driving = true; sticks.enabled = true;
        v.setColliders(world.colliders.concat(toys.filter((o) => o !== T).map((o) => o.solid())));      // the other toy, where it stands now, is in the way too
        from.pos.copy(camera.position); from.quat.copy(camera.quaternion);
        T.blend = instant ? 1 : 0;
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
      };
      T.home = () => {
        if (T.driving) return false;
        v.reset(); T.coast = 0;
        ctx.say(name, kind === 'heli' ? 'Back on its pad.' : 'Back in its bay.', '', key, 2200);
        return true;
      };
      T.solid = () => { const p = v.pose.position, r = v.radius * 0.9; return { min: [p.x - r, p.y - 0.02, p.z - r], max: [p.x + r, p.y + v.height, p.z + r] }; };
      T.pose = () => { const p = v.pose; return { x: p.position.x, y: -p.position.z, z: p.position.y, yaw: p.yaw, speed: p.speed, grounded: p.grounded, altitude: p.altitude, moving: v.moving }; };      // Blender coordinates
      return T;
    }
    const heli = toy('heli', mk('heli', R.heli), 'rc_heli', 'RC helicopter', 'Land and put the transmitter down',
      ['W A S D or the arrow keys fly. Space lifts, Shift sinks.', 'Drag to fly. A second finger, dragged up or down, lifts and sinks.'], { distance: 1.05, height: 0.38 });
    const car = toy('car', mk('car', R.car, { body: '#2743b0', accent: '#f6d21e' }), 'rc_car', 'RC car', 'Put the transmitter down',
      ['W A S D or the arrow keys drive. Space is the boost.', 'Drag to drive. A second finger is the boost.'], { distance: 0.75, height: 0.26 });
    const toys = [heli, car];

    return {
      RUN: {
        rc_tx_heli: () => heli.enter(), rc_heli: () => heli.enter(), rc_tx_car: () => car.enter(), rc_car: () => car.enter(),
        helipad: () => heli.home(), car_bay: () => car.home(),
      },
      update(dt) {
        clock += dt;
        for (const T of toys) {
          if (!T.driving) { T.v.update(dt, null, clock); if (T.coast > 0) T.coast -= dt; }
          const p = T.v.pose.position; T.ball.center.set(p.x, p.y + T.v.height * 0.45, p.z);
          T.item.box.setFromCenterAndSize(T.ball.center, size.setScalar(T.ball.radius * 2));
        }
      },
      pick(ray) {
        let best = null;
        for (const T of toys) { const h = ray.intersectSphere(T.ball, hitP); if (h) { const d = h.distanceTo(ray.origin); if (!best || d < best.dist) best = { key: T.key, sub: 0, dist: d, point: h.clone() }; } }
        return best;
      },
      // the visitor started these: a helicopter settling after the transmitter was put down, a car rolling out
      busy: () => toys.some((T) => !T.driving && T.coast > 0 && T.v.moving),
      test: {
        heli: heli.v, car: car.v, sticks, audio, world,
        get driving() { return active ? active.kind : null; },
        enter: (kind) => (kind === 'heli' ? heli : car).enter(), leave: () => { if (active) active.leave(); }, home: (kind) => (kind === 'heli' ? heli : car).home(),
        pose: (kind) => (kind === 'heli' ? heli : car).pose(),
        spawn: { heli: R.heli, car: R.car },
      },
    };
  },
};
