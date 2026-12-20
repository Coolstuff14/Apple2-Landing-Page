// The demo room (blender/room_demo.py): the reference for site/src/rooms/<id>.js. See the header of ../roomkit.js.
//   site/dev/room.html?room=demo&assets=assets_demo        (after  tools/draft.sh demo scene=room_demo quality=draft)
const TIMES = [[1, 'Afternoon'], [0.35, 'Dusk'], [0, 'Night']];      // the window cycles the daylight

// A feature in the smallest useful form (docs/contracts.md section 1, ★ part of ctx only, so it would run in the bedroom
// too): an unbaked orb it draws and picks itself, and a mode that takes the camera. tools/scenarios/roomkit.mjs drives it.
const probe = {
  id: 'probe',
  items: { probe_orb: { label: 'Glass orb', mode: 'instant', verb: 'Click to circle the room' } },
  create(ctx) {
    const { THREE } = ctx, T = { updates: 0, modeUpdates: 0, exits: 0 };
    const c = ctx.b2t([0.35, -0.30, 0.46]), r = 0.055, v = new THREE.Vector3(), ball = new THREE.Sphere(c, r);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), ctx.proxyMaterial({ color: 0x58b8ff }));
    orb.position.copy(c); ctx.scene.add(orb);
    ctx.items.add('probe_orb', {}, new THREE.Box3().setFromCenterAndSize(c, v.set(2 * r, 2 * r, 2 * r)));
    let a = 0;
    const mode = { id: 'circle', backLabel: 'Stop circling',
      update(dt) { T.modeUpdates++; a += dt * 0.6; ctx.camera.position.set(1.5 + 0.9 * Math.cos(a), 1.5, 1.5 + 0.9 * Math.sin(a)); ctx.camera.lookAt(1.5, 1.0, 1.5); },
      requestExit() { T.exits++; ctx.modes.leave({ fly: 600 }); } };
    return {
      RUN: { probe_orb: () => { ctx.modes.enter(mode); } },
      update() { T.updates++; },
      pick(ray) { const p = ray.intersectSphere(ball, v); return p ? { key: 'probe_orb', sub: 0, dist: p.distanceTo(ray.origin), point: p.clone() } : null; },
      hover(hit) { orb.scale.setScalar(hit && hit.item.key === 'probe_orb' ? 1.12 : 1); },
      busy: () => false,
      test: T,
    };
  },
};

export default {
  id: 'demo',
  loading: 'Loading the demo room…',
  // one entry per item key of meta.items (blender/room_demo.py ITEM_RULES)
  items: {
    wall: { label: 'Wall', text: 'Painted plaster.', mode: 'hover' },
    floor: { label: 'Floor', text: 'Oak boards.', mode: 'hover' },
    ceiling: { label: 'Ceiling', text: '', mode: 'hover' },
    rug: { label: 'Rug', text: 'Wool, a bit worn.', mode: 'hover' },
    table: { label: 'Table', text: 'A plain side table.', mode: 'hover' },
    outside: { label: 'Outside', text: 'A bright, empty sky.', mode: 'hover' },
    window: { label: 'Window', mode: 'instant', verb: 'Click to change the time of day' },
    lamp: { label: 'Table lamp', mode: 'instant', verb: 'Click to switch' },                  // wired to the light below by `item`
    mug: { label: 'Mug', text: 'Cold tea.', hint: 'Click again to pick it up' },              // examine: authored view in meta.views.mug
    crate: { label: 'Crate', text: 'Cork-faced, empty.' },                                    // examine: the kit finds a view itself
    ball: { label: 'Ball', text: 'Red rubber.', hint: 'Click again to squeeze it' },
  },
  // light name -> baked layers. `color` defaults to the colour in meta.lights; gains are artistic and exact (each light is its own layer).
  lights: {
    sun: { layers: ['sun'], gain: 1.0, on: 1 },
    sky: { layers: ['sky'], gain: 2.2, on: 1 },
    lamp: { layers: ['lamp'], gain: 0.8, on: true, item: 'lamp' },
  },
  // last word on the layer colours: the sun reddens as it goes down. Called only when lights change; do not allocate here.
  tint(tints, { level }) { const s = level.sun; tints.sun.g *= 0.55 + 0.45 * s; tints.sun.b *= 0.3 + 0.7 * s; },
  // unbaked meshes whose glow follows a light (off = what is left when the light is off)
  fx: { fx_bulb: { light: 'lamp', intensity: 14, off: 0.02 }, fx_backdrop: { light: 'sky', intensity: 3.2, off: 0.03 } },
  exposure: 1.1,
  autoExposure: ({ level }) => 1 + 0.8 * (1 - level.sky) * (1 - 0.5 * level.lamp),      // eyes adapt when it gets dark
  features: [probe],
  // The room's own behaviour: same shape as a feature (RUN / ACT / DESCRIBE / update / pick / hover / busy / test).
  setup(ctx) {
    let time = 0, squeezed = 0;
    return {
      RUN: {
        window: () => { time = (time + 1) % TIMES.length; ctx.setLight('sun', TIMES[time][0]); ctx.setLight('sky', TIMES[time][0]); ctx.say('Window', TIMES[time][1], 'Click to change the time of day', 'window'); },
      },
      ACT: {
        mug: () => ctx.say('Mug', 'Still cold.', '', 'mug'),
        ball: () => { squeezed++; ctx.say('Ball', `Squeak. (${squeezed})`, '', 'ball'); },
      },
      DESCRIBE: { window: () => ({ name: `Window — ${TIMES[time][1].toLowerCase()}`, text: '', hint: 'Click to change the time of day' }) },
      test: { get time() { return time; }, get squeezed() { return squeezed; } },
    };
  },
};
