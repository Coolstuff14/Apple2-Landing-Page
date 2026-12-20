// trainkit: a model train running on the track described by meta.train (docs/contracts.md section 6, built by
// blender/trainlib.py). Pure module: it takes THREE, a scene and plain config, and knows nothing about rooms, bakes or
// the page. site/src/features/train.js wraps it for a room (items, riding, travel between rooms).
//
//   const kit = createTrain({ THREE, scene, train: meta.train, b2t, material, emissive, reduceMotion, still });
//   kit.update(dt)                      every frame: moves the train, eases the lever / knob / lamps (no allocations)
//   kit.setPower(on) / togglePower()    the power pack
//   kit.setSwitch(i) / cycleSwitch()    0 = loop, k = the tunnel of spur k-1
//   kit.pick(ray)                       -> { key: 'train_loco' | 'train_ctrl' | 'train_switch', sub, dist, point } | null
//   kit.cab(pos, look)                  where a rider's eye is and what it looks at (leading end of the train)
//   kit.arrive(k)                       put the train inside tunnel k, coming out
//   kit.on(type, cb)                    'portal' (k): the leading end reaches the tunnel mouth · 'inside' (k): the whole train
//                                       is in · 'emerge' (k) · 'switch' (i) · 'power' (on) · 'reverse'
//   kit.hold = true                     keep a train that is inside a tunnel there (until kit.release())
//   kit.state                           { route, x, o, m, v, power, sw, phase, hidden } (read-only)
//
// How it moves. The train's nose is at coordinate x of a route: the loop (arc length, wraps), or a spur, where
// u >= 0 is the spur's own arc length and u < 0 is the loop before the switch. o = +1 when the cars trail towards
// smaller coordinates; m = +1 when it moves towards larger ones (m != o: the locomotive pushes).
// A spur is a facing turnout for trains running in its `dir`. Running the other way with the switch set, the train
// clears the points, stops, and backs in: whichever way it goes, throwing the switch gets it into the tunnel.
// Trains leave a tunnel locomotive first, running against `dir`, and the switch springs back to the loop.
// Throwing the switch to a tunnel behind the train (it is still coming out of it, or cleared its points less than
// half a lap ago) stops the train and backs it in: the way back from a room is never a full lap.

export const PAGES = { bedroom: 'index.html', living: 'living.html', pool: 'pool.html' };
export const pageOf = (room) => PAGES[room] || `${room}.html`;

const PAL = ['#1f5a46', '#e9dfc0', '#b23a2b', '#232529', '#55585e', '#a9aeb4', '#c9a23a', '#3f5f86', '#5b3d27', '#7f9fb3', '#dcdcdc', '#141414', '#7a1f18', '#2c2f35'];
const C = { green: 0, cream: 1, red: 2, black: 3, grey: 4, silver: 5, mustard: 6, blue: 7, brown: 8, glass: 9, white: 10, knob: 11, darkred: 12, iron: 13 };
const mod = (a, n) => ((a % n) + n) % n;

// ---- geometry: boxes and cylinders in one buffer, coloured through a palette texture
function builder(THREE) {
  const pos = [], nor = [], uv = [], idx = [];
  const put = (p, n, ci) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push((ci + 0.5) / PAL.length, 0.5); };
  const quad = (a, b, c, d, n, ci) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
    const o = pos.length / 3;
    for (const p of flip ? [a, d, c, b] : [a, b, c, d]) put(p, n, ci);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const B = {
    /** box x0..x1 (along the vehicle), y0..y1 (up from the rail top), z0..z1 (across) */
    box(x0, x1, y0, y1, z0, z1, ci) {
      quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], ci); quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0], ci);
      quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], ci); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], ci);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], ci); quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], ci);
      return B;
    },
    /** cylinder along axis 0|1|2 from `a` to `b` on that axis, centred at (c1, c2) on the other two (in x, y, z order) */
    cyl(axis, a, b, c1, c2, r, ci, seg = 10, capCi = ci) {
      const P = (t, ang) => { const u = c1 + r * Math.cos(ang), v = c2 + r * Math.sin(ang); return axis === 0 ? [t, u, v] : axis === 1 ? [u, t, v] : [u, v, t]; };
      const N = (ang, t = 0) => { const u = Math.cos(ang), v = Math.sin(ang); return axis === 0 ? [t, u, v] : axis === 1 ? [u, t, v] : [u, v, t]; };
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        quad(P(a, a0), P(a, a1), P(b, a1), P(b, a0), N((a0 + a1) / 2), ci);
        for (const [t, s] of [[a, -1], [b, 1]]) {
          const ctr = axis === 0 ? [t, c1, c2] : axis === 1 ? [c1, t, c2] : [c1, c2, t];
          quad(ctr, P(t, a0), P(t, a1), ctr, N(0, s).map((x, k) => (k === axis ? s : 0)), capCi);
        }
      }
      return B;
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
      return g;
    },
  };
  return B;
}

const WHEEL_R = 0.0085;
function truck(b, xc, len = 0.04) {                       // two axles under a frame
  b.box(xc - len / 2, xc + len / 2, 0.006, 0.015, -0.0215, 0.0215, C.black);
  for (const dx of [-len * 0.32, len * 0.32]) for (const z of [-0.0185, 0.0185]) b.cyl(2, z - 0.0022, z + 0.0022, xc + dx, WHEEL_R, WHEEL_R, C.grey, 10, C.silver);
}
function underframe(b, L, w = 0.05) {
  b.box(-L / 2 + 0.003, L / 2 - 0.003, 0.015, 0.021, -w / 2, w / 2, C.iron);
  truck(b, -L / 2 + 0.034); truck(b, L / 2 - 0.034);
  b.box(L / 2 - 0.004, L / 2 + 0.004, 0.011, 0.018, -0.004, 0.004, C.black).box(-L / 2 - 0.004, -L / 2 + 0.004, 0.011, 0.018, -0.004, 0.004, C.black);   // couplers
}
// Original toy designs, no railway's livery: a green centre-cab-ish diesel, a mustard boxcar, a black tank car, a blue
// gondola with a load, a red caboose. x = forward, y = up from the rail top, z = across. Lengths in VEHICLES below.
const BUILD = {
  loco(b, L) {
    underframe(b, L, 0.054);
    b.box(-0.022, 0.022, 0.005, 0.015, -0.017, 0.017, C.black);                                  // fuel tank
    b.box(-L / 2 + 0.004, L / 2 - 0.004, 0.021, 0.024, -0.028, 0.028, C.darkred);                 // running board
    b.box(-0.012, 0.092, 0.024, 0.062, -0.0195, 0.0195, C.green).box(-0.008, 0.088, 0.062, 0.066, -0.014, 0.014, C.green);      // long hood
    b.box(-0.092, -0.050, 0.024, 0.052, -0.0195, 0.0195, C.green);                                // short hood
    b.box(-0.052, -0.010, 0.024, 0.078, -0.0265, 0.0265, C.green);                                // cab
    b.box(-0.056, -0.006, 0.078, 0.083, -0.029, 0.029, C.cream);                                  // cab roof
    for (const z of [-0.0268, 0.0268]) b.box(-0.046, -0.016, 0.054, 0.071, z - 0.0004, z + 0.0004, C.glass);
    for (const x of [-0.0522, -0.0098]) b.box(x - 0.0004, x + 0.0004, 0.056, 0.071, -0.021, 0.021, C.glass);
    for (const z of [-0.0198, 0.0198]) b.box(-0.092, 0.092, 0.034, 0.041, z - 0.0005, z + 0.0005, C.cream);                      // the stripe
    b.box(0.030, 0.040, 0.066, 0.072, -0.005, 0.005, C.black).box(0.056, 0.066, 0.066, 0.072, -0.005, 0.005, C.black);          // exhaust stacks
    b.box(0.090, 0.0935, 0.049, 0.060, -0.0065, 0.0065, C.black);                                 // headlight housing
    b.box(0.094, 0.098, 0.008, 0.024, -0.026, 0.026, C.darkred).box(-0.098, -0.094, 0.008, 0.024, -0.026, 0.026, C.darkred);    // pilots
  },
  boxcar(b, L) {
    underframe(b, L);
    b.box(-L / 2 + 0.005, L / 2 - 0.005, 0.021, 0.074, -0.027, 0.027, C.mustard);
    b.box(-L / 2 + 0.004, L / 2 - 0.004, 0.074, 0.077, -0.0275, 0.0275, C.grey).box(-L / 2 + 0.012, L / 2 - 0.012, 0.077, 0.079, -0.006, 0.006, C.brown);
    for (const z of [-0.0274, 0.0274]) b.box(-0.017, 0.017, 0.024, 0.071, z - 0.0005, z + 0.0005, C.brown);                      // doors
  },
  tank(b, L) {
    underframe(b, L, 0.046);
    b.cyl(0, -L / 2 + 0.009, L / 2 - 0.009, 0.043, 0, 0.0215, C.black, 14, C.grey);
    b.cyl(1, 0.062, 0.073, 0, 0, 0.009, C.silver, 10).box(-L / 2 + 0.02, L / 2 - 0.02, 0.0195, 0.024, -0.012, 0.012, C.iron);
    for (const x of [-0.035, 0.035]) b.cyl(0, x - 0.002, x + 0.002, 0.043, 0, 0.0222, C.mustard, 14);                            // two bands
  },
  gondola(b, L) {
    underframe(b, L);
    for (const z of [-0.0265, 0.0265]) b.box(-L / 2 + 0.005, L / 2 - 0.005, 0.021, 0.046, z - 0.0012, z + 0.0012, C.blue);
    for (const x of [-L / 2 + 0.006, L / 2 - 0.006]) b.box(x - 0.0012, x + 0.0012, 0.021, 0.046, -0.0265, 0.0265, C.blue);
    b.box(-L / 2 + 0.007, L / 2 - 0.007, 0.021, 0.040, -0.0253, 0.0253, C.brown);                                                // the load
    b.box(-0.045, -0.005, 0.040, 0.047, -0.018, 0.016, C.brown).box(0.004, 0.05, 0.040, 0.045, -0.014, 0.02, C.brown);
  },
  caboose(b, L) {
    underframe(b, L);
    b.box(-L / 2 + 0.012, L / 2 - 0.012, 0.021, 0.064, -0.025, 0.025, C.red);
    b.box(-L / 2 + 0.006, L / 2 - 0.006, 0.064, 0.067, -0.027, 0.027, C.iron);
    b.box(-0.016, 0.016, 0.067, 0.081, -0.018, 0.018, C.red).box(-0.019, 0.019, 0.081, 0.084, -0.021, 0.021, C.iron);            // cupola
    for (const z of [-0.0183, 0.0183]) b.box(-0.011, 0.011, 0.070, 0.079, z - 0.0004, z + 0.0004, C.glass);
    for (const z of [-0.0253, 0.0253]) for (const x of [-0.034, 0.034]) b.box(x - 0.008, x + 0.008, 0.042, 0.056, z - 0.0004, z + 0.0004, C.glass);
    for (const x of [-L / 2 + 0.004, L / 2 - 0.004]) b.box(x - 0.0008, x + 0.0008, 0.021, 0.04, -0.024, 0.024, C.iron);          // end railings
  },
};
const VEHICLES = [['loco', 0.196], ['boxcar', 0.150], ['tank', 0.150], ['gondola', 0.150], ['caboose', 0.142]];
const GAP = 0.011, BOGIE = 0.034, EYE_UP = 0.104, EYE_BACK = 0.07, TINT = 0.84;      // TINT: the shelf is in the dim top of a room; a train lit like the room's middle would glare

function polyline(THREE, pts, closed) {
  const n = pts.length, cum = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) cum[i] = cum[i - 1] + (i < n ? pts[i].distanceTo(pts[i - 1]) : closed ? pts[0].distanceTo(pts[n - 1]) : 0);
  const length = closed ? cum[n] : cum[n - 1], last = closed ? n - 1 : n - 2;
  return {
    pts, cum, length, closed,
    /** point at arc length s (closed: wraps; open: runs on straight past either end) */
    at(s, out) {
      if (closed) s = mod(s, length);
      let lo = 0, hi = last;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid - 1; }
      const a = pts[lo], b = pts[(lo + 1) % n], seg = cum[lo + 1] - cum[lo] || 1e-9;
      return out.copy(b).sub(a).multiplyScalar((s - cum[lo]) / seg).add(a);
    },
  };
}

export function createTrain({ THREE, scene, train, b2t, material, emissive, reduceMotion = false, still = false, speed = 0.32 }) {
  const loop = polyline(THREE, train.loop.map(b2t), true), L = loop.length;
  const spurs = (train.spurs || []).map((s, k) => {
    const path = polyline(THREE, s.path.map(b2t), false), portal = b2t(s.portal);
    let ps = s.portal_s;
    if (ps == null) { ps = 0; let best = 1e9; const q = new THREE.Vector3(); for (let u = 0; u <= path.length; u += 0.005) { const d = path.at(u, q).distanceTo(portal); if (d < best) { best = d; ps = u; } } }
    return { k, to: s.to, at: s.at, dir: s.dir || 1, path, portal, normal: s.normal ? b2t(s.normal) : null, ps, stand: s.stand ? b2t(s.stand) : null, sign: s.sign ? b2t(s.sign) : null };
  });
  const group = new THREE.Group(); group.name = 'train_live'; scene.add(group);

  // ---- palette + materials
  const cv = document.createElement('canvas'); cv.width = PAL.length * 4; cv.height = 4;
  { const g = cv.getContext('2d'); PAL.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 4, 0, 4, 4); }); }
  const palette = new THREE.CanvasTexture(cv); palette.colorSpace = THREE.SRGBColorSpace; palette.magFilter = palette.minFilter = THREE.NearestFilter; palette.generateMipmaps = false;
  const matTrain = material({ map: palette }), matCtl = material({ map: palette });
  const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };       // adds colour, leaves the canvas alpha alone (the CRT is a hole in it)

  // ---- vehicles
  const cars = []; let off = 0;
  for (const [kind, len] of VEHICLES) {
    const b = builder(THREE); BUILD[kind](b, len);
    const mesh = new THREE.Mesh(b.geometry(), matTrain); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.name = 'train_' + kind;
    group.add(mesh);
    cars.push({ kind, len, off, mesh, box: mesh.geometry.boundingBox.clone().expandByScalar(0.004), inv: new THREE.Matrix4() });
    off += len + GAP;
  }
  const LEN = off - GAP;
  // headlight: a lens that glows and a soft halo in front of it
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0048, 12), emissive({ color: 0xfff1c8, intensity: 2.2 }));
  lens.position.set(0.0938, 0.0545, 0); lens.rotation.y = Math.PI / 2; cars[0].mesh.add(lens);
  const hc = document.createElement('canvas'); hc.width = hc.height = 64;
  { const g = hc.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.25, 'rgba(255,220,150,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const haloTex = new THREE.CanvasTexture(hc); haloTex.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, ...ADD, color: 0x80705a }));
  halo.scale.setScalar(0.07); halo.position.set(0.099, 0.0545, 0); cars[0].mesh.add(halo);
  // and the pool of light it throws on the track ahead (added colour only: no baked light can move)
  const bc = document.createElement('canvas'); bc.width = 128; bc.height = 32;
  { const g = bc.getContext('2d'), id = g.createImageData(128, 32);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) { const u = x / 127, v = (y - 15.5) / 15.5, w = 0.35 + 0.65 * u, a = Math.max(0, 1 - (v / w) * (v / w)) * Math.min(1, u * 6) * (1 - u) * (1 - u); const i = (y * 128 + x) * 4; id.data[i] = 255 * a; id.data[i + 1] = 225 * a; id.data[i + 2] = 160 * a; id.data[i + 3] = 255; }
    g.putImageData(id, 0, 0); }
  const beamTex = new THREE.CanvasTexture(bc); beamTex.colorSpace = THREE.SRGBColorSpace;
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), new THREE.MeshBasicMaterial({ map: beamTex, ...ADD, color: 0x4a4030 }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(0.1 + 0.23, 0.0035, 0); cars[0].mesh.add(beam);

  // ---- the power pack's moving parts and the switch lamps
  const ctl = train.controller || null;
  let knob = null, lever = null, led = null, ledMat = null;
  const cN = new THREE.Vector3(), cR = new THREE.Vector3(), cU = new THREE.Vector3(), leverAt = new THREE.Vector3(), knobAt = new THREE.Vector3();
  const nPos = spurs.length + 1;
  if (ctl) {
    cN.copy(b2t(ctl.normal || [0, -1, 0])).normalize(); cR.copy(b2t(ctl.right || [1, 0, 0])).normalize(); cU.copy(b2t(ctl.up || [0, 0, 1])).normalize();
    const basis = new THREE.Matrix4().makeBasis(cR, cU, cN);              // local z = out of the panel
    { const b = builder(THREE); b.cyl(2, 0, 0.004, 0, 0, 0.023, C.knob, 20).cyl(2, 0.004, 0.015, 0, 0, 0.0175, C.knob, 20, C.iron).box(-0.0016, 0.0016, 0.004, 0.0185, 0.0150, 0.0162, C.white);
      knob = new THREE.Mesh(b.geometry(), matCtl); knobAt.copy(b2t(ctl.throttle)); knob.position.copy(knobAt); group.add(knob); knob.userData.basis = new THREE.Quaternion().setFromRotationMatrix(basis); }
    { const b = builder(THREE); b.cyl(2, 0, 0.026, 0, 0, 0.0028, C.silver, 8).cyl(2, 0.024, 0.036, 0, 0, 0.0075, C.red, 12);
      lever = new THREE.Mesh(b.geometry(), matCtl); leverAt.copy(b2t(ctl.lever)); lever.userData.basis = new THREE.Quaternion().setFromRotationMatrix(basis); group.add(lever); }
    if (ctl.led) { ledMat = emissive({ color: 0xff3020, intensity: 1.6 }); led = new THREE.Mesh(new THREE.CircleGeometry(0.0038, 10), ledMat); led.position.copy(b2t(ctl.led)).addScaledVector(cN, 0.0006); led.quaternion.setFromRotationMatrix(basis); group.add(led); }
  }
  const lamps = spurs.map((s) => {
    if (!s.stand) return null;
    const m = emissive({ color: 0x30ff60, intensity: 1.0 }), mesh = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.010, 0.008), m);
    mesh.position.copy(s.stand); group.add(mesh); return { mesh, mat: m };
  });

  // ---- state
  const S = { route: -1, x: mod(train.start ?? L * 0.30, L), o: 1, m: 1, v: 0, power: !reduceMotion, sw: 0, phase: 'run', hidden: false, wait: 0, spur: -1 };
  const kit = { group, loop, spurs, cars, length: LEN, state: S, hold: false, speed, tunnelWait: 3.5, accel: 0.35 };
  const subs = {};
  kit.on = (type, cb) => { (subs[type] ||= []).push(cb); };
  const emit = (type, a) => { const l = subs[type]; if (l) for (let i = 0; i < l.length; i++) l[i](a); };
  let leverPos = 0, knobPos = S.power ? 1 : 0, portalFired = false;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);
  const vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3();

  /** Point on a route: -1 = the loop (arc length), k = spur k (u >= 0 on the spur, u < 0 back along the loop). */
  function point(route, u, out) {
    if (route < 0) return loop.at(u, out);
    const s = spurs[route];
    return u >= 0 ? s.path.at(u, out) : loop.at(s.at + s.dir * u, out);
  }
  kit.point = point;
  const lead = () => (S.m === S.o ? S.x : S.x - S.o * LEN), rear = () => (S.m === S.o ? S.x - S.o * LEN : S.x);

  function place() {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      point(S.route, S.x - S.o * (c.off + BOGIE), pa); point(S.route, S.x - S.o * (c.off + c.len - BOGIE), pb);
      vx.copy(pa).sub(pb).normalize(); vz.crossVectors(vx, UP).normalize(); vy.crossVectors(vz, vx);
      pc.copy(pa).add(pb).multiplyScalar(0.5);
      c.mesh.matrix.makeBasis(vx, vy, vz).setPosition(pc); c.mesh.matrixWorldNeedsUpdate = true; c.mesh.visible = !S.hidden;
    }
  }
  function showControls(dt) {
    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt * 12);
    leverPos += (S.sw - leverPos) * k; knobPos += ((S.power ? 1 : 0) - knobPos) * k;
    if (knob) knob.quaternion.copy(knob.userData.basis).multiply(qa.setFromAxisAngle(ZAX, 2.1 - knobPos * 2.6));
    if (lever) {
      const f = nPos > 1 ? leverPos / (nPos - 1) - 0.5 : 0;
      lever.position.copy(leverAt).addScaledVector(cR, f * (ctl.slot || 0.044) * 0.8);
      lever.quaternion.copy(lever.userData.basis).multiply(qa.setFromAxisAngle(UP, f * 0.9));       // local y = the panel's up: the stick leans along the slot
    }
    if (ledMat) ledMat.uniforms.uI.value = S.power ? 1.6 : 0.12;
    for (let i = 0; i < lamps.length; i++) if (lamps[i]) lamps[i].mat.uniforms.uColor.value.setHex(S.sw === i + 1 ? 0xffa018 : 0x38d868);
  }
  kit.busy = () => Math.abs(leverPos - S.sw) > 0.01 || Math.abs(knobPos - (S.power ? 1 : 0)) > 0.01;

  kit.setPower = (on) => { on = !!on; if (S.power !== on) { S.power = on; emit('power', on); } };
  kit.togglePower = () => { kit.setPower(!S.power); return S.power; };
  kit.setSwitch = (i) => { i = mod(i | 0, nPos); if (S.sw !== i) { S.sw = i; emit('switch', i); } };
  kit.cycleSwitch = () => { kit.setSwitch(S.sw + 1); return S.sw; };

  function toSpur(k) {                       // loop coordinates -> spur k's
    const s = spurs[k]; let u = s.dir * (S.x - s.at); u = mod(u + L / 2, L) - L / 2;
    S.x = u; S.o *= s.dir; S.m *= s.dir; S.route = k; S.spur = k; portalFired = false;
  }
  function toLoop() {
    const s = spurs[S.route];
    S.x = mod(s.at + s.dir * S.x, L); S.o *= s.dir; S.m *= s.dir; S.route = -1; S.spur = -1;
  }
  function emerge() {
    const s = spurs[S.route];
    S.o = -1; S.m = -1; S.x = s.ps + 0.06; S.v = Math.max(S.v, kit.speed * 0.5); S.phase = 'run'; S.hidden = false; kit.hold = false;
    if (S.sw === s.k + 1) kit.setSwitch(0);
    emit('emerge', s.k);
  }
  /** Send a train that is in a tunnel (or on its way in) back out now. */
  kit.release = () => { if (S.route >= 0 && (S.phase === 'tunnel' || S.m > 0)) emerge(); else kit.hold = false; };
  /** The train is inside tunnel k and about to come out (a rider arriving from the room at the other end). */
  kit.arrive = (k, inside = 0.12) => {
    const s = spurs[k]; if (!s) return false;
    S.route = k; S.spur = k; S.o = -1; S.m = -1; S.x = s.ps + inside; S.v = kit.speed; S.power = true; S.phase = 'run'; S.hidden = false; knobPos = 1;
    if (S.sw === k + 1) kit.setSwitch(0);
    place(); return true;
  };
  /** test / setup: put the nose at loop arc length s, running forwards */
  kit.placeAt = (s, m = 1) => { S.route = -1; S.spur = -1; S.x = mod(s, L); S.o = m; S.m = m; S.phase = 'run'; S.hidden = false; kit.hold = false; place(); };

  function advance(d) {
    if (S.route < 0) {
      if (S.sw > 0 && S.phase === 'run') {
        const s = spurs[S.sw - 1];
        if (S.m === s.dir) {                                            // facing: take the turnout when the leading end reaches the points
          const ahead = mod(s.dir * (s.at - lead()), L);
          if (ahead <= d) { S.x += S.m * d; toSpur(s.k); return; }
        } else if (mod(s.dir * (rear() - s.at), L) <= d || mod(s.dir * (s.at - rear()), L) < L / 2) S.phase = 'brake';     // trailing: the last car has cleared
                                                                        // the points (just now, or less than half a lap ago: backing up is the shorter way)
      }
      S.x = mod(S.x + S.m * d, L);
      return;
    }
    const s = spurs[S.route];
    S.x += S.m * d;
    if (S.m > 0) {
      if (!portalFired && lead() >= s.ps - 0.03) { portalFired = true; emit('portal', s.k); }
      if (rear() >= s.ps + 0.05) { S.phase = 'tunnel'; S.v = 0; S.wait = kit.tunnelWait; S.hidden = true; emit('inside', s.k); }
    } else if (Math.max(S.x, S.x - S.o * LEN) < 0) toLoop();
    else if (S.sw === s.k + 1 && S.phase === 'run' && !S.hidden) S.phase = 'brake';        // coming out and the switch is thrown to this tunnel again: stop, go back in
  }

  kit.update = (dt) => {
    if (still) dt = 0;
    if (dt > 0) {
      if (S.phase === 'tunnel') {
        if (S.power && !kit.hold) { S.wait -= dt; if (S.wait <= 0) emerge(); }
      } else if (S.phase === 'pause') {
        S.wait -= dt;
        if (S.wait <= 0) {                                              // back in, unless the switch was thrown back meanwhile
          const s = S.sw > 0 ? spurs[S.sw - 1] : null;
          const fwd = !s ? S.m : S.route < 0 ? s.dir : S.route === s.k ? 1 : S.m;       // on a spur, +1 is into its tunnel
          if (S.m !== fwd) { S.m = -S.m; emit('reverse'); }
          S.phase = 'run';
        }
      } else {
        const want = S.power && S.phase === 'run' ? kit.speed : 0, a = kit.accel * dt;
        S.v += Math.max(-a, Math.min(a, want - S.v));
        if (S.phase === 'brake' && S.v < 1e-4) { S.v = 0; S.phase = 'pause'; S.wait = 0.6; }
        if (S.v > 0) advance(S.v * dt);
      }
    }
    place(); showControls(dt);
  };

  /** Eye of a rider at the leading end and the point ahead it looks at (three.js coords). */
  kit.cab = (pos, look) => {
    const l = lead();
    point(S.route, l - S.m * EYE_BACK, pos); pos.y += EYE_UP;
    point(S.route, l + S.m * 0.55, look); look.y += 0.06;
  };
  /** route coordinate of the leading end, and of the rider's eye */
  kit.leadU = lead; kit.eyeU = () => lead() - S.m * EYE_BACK;
  /** middle of the locomotive, for projecting it to the screen */
  kit.locoPos = (out) => out.setFromMatrixPosition(cars[0].mesh.matrix).setY(out.y + 0.045);

  // ---- picking: the vehicles as oriented boxes, the lever and the knob, the switch lamps
  const lray = new THREE.Ray(), hit = new THREE.Vector3(), sph = new THREE.Sphere(), res = { key: '', sub: 0, dist: 0, point: new THREE.Vector3() };
  kit.pick = (ray) => {
    let best = Infinity, key = '', sub = 0;
    if (!S.hidden) for (let i = 0; i < cars.length; i++) {
      const c = cars[i]; c.inv.copy(c.mesh.matrix).invert(); lray.copy(ray).applyMatrix4(c.inv);
      if (lray.intersectBox(c.box, hit)) { const d = hit.applyMatrix4(c.mesh.matrix).distanceTo(ray.origin); if (d < best) { best = d; key = 'train_loco'; sub = i; } }
    }
    const ball = (centre, r, k, sb) => { sph.center.copy(centre); sph.radius = r; if (ray.intersectSphere(sph, hit)) { const d = hit.distanceTo(ray.origin); if (d < best) { best = d; key = k; sub = sb; } } };
    if (lever) {
      ball(pa.copy(lever.position).addScaledVector(cN, 0.02), 0.021, 'train_switch', 0);
      const dn = ray.direction.dot(cN);                                  // the slot and its lettering belong to the switch too, wherever the lever stands
      if (dn < -1e-4) {
        const d = pb.copy(leverAt).sub(ray.origin).dot(cN) / dn; ray.at(d, hit).sub(leverAt);
        if (d > 0 && d < best && Math.abs(hit.dot(cR)) < 0.034 && hit.dot(cU) > -0.021 && hit.dot(cU) < 0.012) { best = d - 1e-4; key = 'train_switch'; sub = 0; }
      }
    }
    if (knob) ball(pa.copy(knobAt).addScaledVector(cN, 0.008), 0.024, 'train_ctrl', 0);
    for (let i = 0; i < lamps.length; i++) if (lamps[i]) ball(lamps[i].mesh.position, 0.016, 'train_switch', i + 1);
    if (best === Infinity) return null;
    res.key = key; res.sub = sub; res.dist = best; ray.at(best, res.point);
    return res;
  };
  /** faint lift of what the pointer is on: 'train_loco' | 'train_ctrl' | 'train_switch' | null */
  kit.highlight = (key) => {
    matTrain.uniforms.uColor.value.setScalar(key === 'train_loco' ? TINT * 1.18 : TINT);
    matCtl.uniforms.uColor.value.setScalar(key === 'train_ctrl' || key === 'train_switch' ? 1.25 : 1);
  };

  kit.highlight(null); place(); showControls(0);
  return kit;
}

// ---- sound for a ride: wheel rumble, rail joints, a toy horn. Everything is synthesised; start() needs a user gesture.
export function createTrainAudio() {
  let ac = null, master = null, rumble = null, noise = null, muted = false, dist = 0, on = false;
  const A = { get on() { return on; }, get muted() { return muted; } };
  function click(t, f, g) {
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 3;
    const e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
    src.connect(bp).connect(e).connect(master); src.start(t, Math.random() * 0.5); src.stop(t + 0.09);
  }
  A.start = () => {
    if (on) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      if (!ac) {
        ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
        const n = ac.sampleRate, buf = ac.createBuffer(1, n, n), d = buf.getChannelData(0); let last = 0;
        for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 3 + w * 0.25; }
        noise = buf;
        const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170;
        rumble = ac.createGain(); rumble.gain.value = 0; src.connect(lp).connect(rumble).connect(master); src.start();
      }
      if (ac.state === 'suspended') ac.resume();
      on = true; return true;
    } catch (e) { return false; }
  };
  A.stop = () => { if (!on) return; on = false; rumble.gain.setTargetAtTime(0, ac.currentTime, 0.15); setTimeout(() => { if (!on && ac && ac.state === 'running') ac.suspend(); }, 700); };
  A.toggleMute = () => { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ac.currentTime, 0.03); return muted; };
  A.horn = () => {
    if (!on) return; const t = ac.currentTime + 0.02;
    for (const f of [311, 392]) for (const [t0, len] of [[0, 0.22], [0.3, 0.45]]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300;
      const e = ac.createGain(); e.gain.setValueAtTime(0, t + t0); e.gain.linearRampToValueAtTime(0.11, t + t0 + 0.03); e.gain.setValueAtTime(0.11, t + t0 + len - 0.05); e.gain.linearRampToValueAtTime(0, t + t0 + len);
      o.connect(lp).connect(e).connect(master); o.start(t + t0); o.stop(t + t0 + len + 0.02);
    }
  };
  /** every frame while riding: v = speed in m/s, dt in s; dark = inside a tunnel (duller) */
  A.update = (v, dt, dark = false) => {
    if (!on || !ac) return;
    rumble.gain.setTargetAtTime(Math.min(0.5, v * 1.3) * (dark ? 1.4 : 1), ac.currentTime, 0.1);
    dist += v * dt;
    if (dist > 0.27) { dist -= 0.27; const t = ac.currentTime + 0.01, f = dark ? 700 : 1500; click(t, f, 0.5); click(t + 0.085, f * 0.9, 0.4); }
  };
  return A;
}
