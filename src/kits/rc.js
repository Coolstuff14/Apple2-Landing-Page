// Radio-controlled toys the visitor drives: a coaxial toy helicopter, an off-road buggy and a speedboat.
// A pure kit: it knows nothing about rooms or bakes and does not import three.js (the host passes THREE).
// Harness: site/dev/rc.html (?kind=heli|car|boat). Scenario: PAGE=dev/rc.html node tools/drive.mjs <out> rc
//
//   const v = createVehicle(kind, {
//     THREE, scene,                    // scene (optional): the kit adds v.object3d and its effects (shadow, wake) to it
//     colliders: [{ min: [x, y, z], max: [x, y, z] }, ...],   // axis-aligned boxes, three.js coordinates, metres
//     bounds: { min: [x, y, z], max: [x, y, z], polygon?: [[x, z], ...] },   // outer box; polygon = plan outline to stay inside
//     floorY,                          // car, heli: floor height (default bounds.min[1])
//     waterY, waterHeight(x, z, t),    // boat: still water level, and the moving surface (default: small waves on waterY)
//     spawn: { pos: [x, y, z], yaw },  // pos = the point UNDER the toy (floor / table top / water); yaw 0 faces +x, +yaw turns right
//     material: ({ map }) => Material, // one material for the whole toy (rooms pass ctx.proxyMaterial); default: MeshStandardMaterial
//     colors: { body: '#...' },        // optional palette overrides (see the COLORS tables), number: '7' (the racing number)
//     cameraBounds, cameraColliders,   // what chase() respects (default: bounds / colliders; boat: the bounds box above the water)
//     shadow: true,                    // soft blob under the car / helicopter
//   });
//   v.update(dt, input, time?)         // input = { steer, throttle, lift, boost } (-1..1, bool) or null = sticks released
//   v.chase(camera, dt, opts?)         // third-person camera; opts = { distance, height, lookAhead, lookUp, minDistance, yawRate, margin, snap }
//   v.reset(spawn?)  v.land()          // back to the spawn; land(): the helicopter sets itself down (until lift is given again)
//   v.pose                             // { position, velocity, yaw, pitch, roll, speed, grounded, altitude, rotor, steer } (live)
//   v.radius, v.height                 // plan radius and height of the collision shape
//   v.moving                           // false once it has come to rest (use it for the feature's busy())
//   v.hit                              // strength (m/s) of the hardest bump during the last update, else 0
//   v.sound                            // { load, speed, rotor } 0..1, what createRcAudio().update(v) plays
//   v.setColliders(list, bounds?), v.setVisible(bool), v.dispose()
//   v.test                             // { warp(x, y, z, yaw), penetration(), footprint(out), body, state }
//
//   rcFromBlender({ colliders, bounds, spawn })             // room meta (Blender coordinates) -> the three.js ones used here
//
//   const rc = createRcInput(canvas, { audio, onMute })     // rc.enabled = true while the visitor drives
//   rc.read(dt) -> { steer, throttle, lift, boost }         // WASD / arrows; Space or E = up, Shift or Q = down (also boost);
//                                                           // mouse: position steers (x) and drives (y), button = boost + up,
//                                                           // right button = down; touch: drag = stick, 2nd finger = lift + boost
//   const audio = createRcAudio()      // audio.start() from a user gesture (createRcInput does it), audio.update(v) every frame,
//                                      // audio.stop(), audio.toggleMute() (createRcInput binds M)
//
// Physics is arcade: fixed-size sub-steps (<= 1/120 s) so 30 and 120 fps behave the same; the collision shape is one
// to five plan circles along the heading with a vertical span (a row of upright cylinders) against the boxes, the
// bounds and the polygon. A pose that still overlaps after resolution is thrown away (back to the last good one), so
// the toy cannot tunnel or end up inside furniture. Nothing is allocated per frame.

const TAU = Math.PI * 2, H_MAX = 1 / 120, EPS = 1e-5;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (rate, h) => 1 - Math.exp(-rate * h);
const wrapPi = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

// ───────────────────────────────────────────────────────────────── collision world

function makeWorld(colliders, bounds) {
  const list = colliders || [], n = list.length, box = new Float64Array(n * 6);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    box[i * 6 + a] = Math.min(list[i].min[a], list[i].max[a]); box[i * 6 + 3 + a] = Math.max(list[i].min[a], list[i].max[a]);
  }
  const W = { n, box, x0: -Infinity, y0: -Infinity, z0: -Infinity, x1: Infinity, y1: Infinity, z1: Infinity, poly: null, pn: 0 };
  if (bounds) {
    if (bounds.min) { W.x0 = bounds.min[0]; W.y0 = bounds.min[1]; W.z0 = bounds.min[2]; }
    if (bounds.max) { W.x1 = bounds.max[0]; W.y1 = bounds.max[1]; W.z1 = bounds.max[2]; }
    const p = bounds.polygon;
    if (p && p.length >= 3) { W.pn = p.length; W.poly = new Float64Array(W.pn * 2); for (let i = 0; i < W.pn; i++) { W.poly[i * 2] = p[i][0]; W.poly[i * 2 + 1] = p[i][1]; } }
  }
  return W;
}
function inPoly(W, x, z) {
  let c = false; const p = W.poly;
  for (let i = 0, j = W.pn - 1; i < W.pn; j = i++) {
    const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const NQ = { x: 0, z: 0, d: 0 };                       // scratch: nearest point on a segment / on the outline
function segNearest(ax, az, bx, bz, x, z) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez, t = l2 > 0 ? clamp(((x - ax) * ex + (z - az) * ez) / l2, 0, 1) : 0;
  NQ.x = ax + ex * t; NQ.z = az + ez * t; NQ.d = Math.hypot(x - NQ.x, z - NQ.z);
}
function polyNearest(W, x, z) {
  let qx = 0, qz = 0, qd = Infinity; const p = W.poly;
  for (let i = 0, j = W.pn - 1; i < W.pn; j = i++) { segNearest(p[j * 2], p[j * 2 + 1], p[i * 2], p[i * 2 + 1], x, z); if (NQ.d < qd) { qd = NQ.d; qx = NQ.x; qz = NQ.z; } }
  NQ.x = qx; NQ.z = qz; NQ.d = qd;
}

/** Velocity response of body B to a contact with normal n at plan lever (lx, lz) from its centre. */
function respond(B, nx, ny, nz, lx, lz) {
  if (ny > 0.5) B.ground = true;
  const vn = B.vx * nx + B.vy * ny + B.vz * nz;
  if (vn >= 0) return;
  const j = -(1 + (ny > 0.5 ? B.eGround : B.e)) * vn;
  B.vx += j * nx; B.vy += j * ny; B.vz += j * nz;
  if (-vn > B.hit) B.hit = -vn;
  if (ny === 0) {
    const rub = 1 - 0.25 * Math.min(1, -vn);              // scraping along a wall costs a little speed
    B.vx *= rub; B.vz *= rub;
    B.yawRate += B.kick * (lx * nz - lz * nx) * -vn;      // an off-centre knock turns the toy
    B.nx = nx; B.nz = nz;
  }
}

/** Push body B out of the boxes, back inside the bounds box and the polygon. */
function collide(B, W) {
  B.ground = false;
  const bx = W.box;
  for (let it = 0; it < 4; it++) {
    let any = false;
    const fx = Math.cos(B.yaw), fz = Math.sin(B.yaw);
    for (let c = 0; c < B.nc; c++) {
      const r = B.cr[c], lx = fx * B.co[c] - fz * B.cs[c], lz = fz * B.co[c] + fx * B.cs[c];
      for (let i = 0, k = 0; i < W.n; i++, k += 6) {
        const y0 = B.y - B.down, y1 = B.y + B.up;
        if (y1 <= bx[k + 1] || y0 >= bx[k + 4]) continue;
        const cx = B.x + lx, cz = B.z + lz;
        const qx = cx < bx[k] ? bx[k] : cx > bx[k + 3] ? bx[k + 3] : cx, qz = cz < bx[k + 2] ? bx[k + 2] : cz > bx[k + 5] ? bx[k + 5] : cz;
        const dx = cx - qx, dz = cz - qz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        let ph, nx, nz;
        if (d2 > 1e-14) { const d = Math.sqrt(d2); ph = r - d; nx = dx / d; nz = dz / d; }
        else {                                            // centre over the box: leave by the nearest side
          const a = cx - bx[k], b = bx[k + 3] - cx, e = cz - bx[k + 2], f = bx[k + 5] - cz, m = Math.min(a, b, e, f);
          nx = m === a ? -1 : m === b ? 1 : 0; nz = nx !== 0 ? 0 : m === e ? -1 : 1; ph = m + r;
        }
        if (B.vert) {
          const up = bx[k + 4] - y0, dn = y1 - bx[k + 1];
          if (Math.min(up, dn) < ph) { const s = up < dn ? 1 : -1; B.y += s * (Math.min(up, dn) + EPS); respond(B, 0, s, 0, 0, 0); any = true; continue; }
        }
        B.x += nx * (ph + EPS); B.z += nz * (ph + EPS); respond(B, nx, 0, nz, lx, lz); any = true;
      }
      let cx = B.x + lx, cz = B.z + lz;
      if (cx - r < W.x0) { B.x += W.x0 - (cx - r); respond(B, 1, 0, 0, lx, lz); any = true; } else if (cx + r > W.x1) { B.x += W.x1 - (cx + r); respond(B, -1, 0, 0, lx, lz); any = true; }
      if (cz - r < W.z0) { B.z += W.z0 - (cz - r); respond(B, 0, 0, 1, lx, lz); any = true; } else if (cz + r > W.z1) { B.z += W.z1 - (cz + r); respond(B, 0, 0, -1, lx, lz); any = true; }
      if (W.pn) {
        const p = W.poly;
        cx = B.x + lx; cz = B.z + lz;
        if (!inPoly(W, cx, cz)) {                         // got outside: back through the nearest point of the outline
          polyNearest(W, cx, cz);
          if (NQ.d > 1e-9) { const nx = (NQ.x - cx) / NQ.d, nz = (NQ.z - cz) / NQ.d, push = NQ.d + r + EPS; B.x += nx * push; B.z += nz * push; cx += nx * push; cz += nz * push; respond(B, nx, 0, nz, lx, lz); any = true; }
        }
        for (let i = 0, j = W.pn - 1; i < W.pn; j = i++) {
          segNearest(p[j * 2], p[j * 2 + 1], p[i * 2], p[i * 2 + 1], cx, cz);
          if (NQ.d >= r || NQ.d < 1e-9) continue;
          const nx = (cx - NQ.x) / NQ.d, nz = (cz - NQ.z) / NQ.d, push = r - NQ.d + EPS;
          B.x += nx * push; B.z += nz * push; cx += nx * push; cz += nz * push; respond(B, nx, 0, nz, lx, lz); any = true;
        }
      }
    }
    if (B.vert) {
      if (B.y - B.down < W.y0) { B.y = W.y0 + B.down; respond(B, 0, 1, 0, 0, 0); any = true; }
      else if (B.y + B.up > W.y1) { B.y = W.y1 - B.up; respond(B, 0, -1, 0, 0, 0); any = true; }
    }
    if (!any) break;
  }
}

/** How far (m) body B reaches into a box or beyond the bounds; 0 when it is clear. */
function depth(B, W) {
  let m = 0; const fx = Math.cos(B.yaw), fz = Math.sin(B.yaw), y0 = B.y - B.down, y1 = B.y + B.up, bx = W.box;
  for (let c = 0; c < B.nc; c++) {
    const r = B.cr[c], cx = B.x + fx * B.co[c] - fz * B.cs[c], cz = B.z + fz * B.co[c] + fx * B.cs[c];
    for (let i = 0, k = 0; i < W.n; i++, k += 6) {
      if (y1 <= bx[k + 1] || y0 >= bx[k + 4]) continue;
      const dx = cx - clamp(cx, bx[k], bx[k + 3]), dz = cz - clamp(cz, bx[k + 2], bx[k + 5]), d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      let p = d2 > 1e-14 ? r - Math.sqrt(d2) : r + Math.min(cx - bx[k], bx[k + 3] - cx, cz - bx[k + 2], bx[k + 5] - cz);
      if (B.vert) p = Math.min(p, bx[k + 4] - y0, y1 - bx[k + 1]);
      if (p > m) m = p;
    }
    m = Math.max(m, W.x0 - (cx - r), cx + r - W.x1, W.z0 - (cz - r), cz + r - W.z1);
    if (W.pn) { polyNearest(W, cx, cz); m = Math.max(m, inPoly(W, cx, cz) ? r - NQ.d : r + NQ.d); }
  }
  if (B.vert) m = Math.max(m, W.y0 - y0, y1 - W.y1);
  return m;
}

/** First t in [0, 1] at which the segment o + d t enters a box grown by m, or crosses the polygon outline. */
function rayLimit(W, ox, oy, oz, dx, dy, dz, m) {
  let tm = 1; const bx = W.box;
  for (let i = 0, k = 0; i < W.n; i++, k += 6) {
    let g = m;
    if (ox > bx[k] - g && ox < bx[k + 3] + g && oy > bx[k + 1] - g && oy < bx[k + 4] + g && oz > bx[k + 2] - g && oz < bx[k + 5] + g) g = 0;   // starting inside the grown box: test the box itself
    let t0 = 0, t1 = tm, lo, hi, a, b;
    lo = bx[k] - g; hi = bx[k + 3] + g;
    if (Math.abs(dx) < 1e-9) { if (ox <= lo || ox >= hi) continue; } else { a = (lo - ox) / dx; b = (hi - ox) / dx; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
    lo = bx[k + 1] - g; hi = bx[k + 4] + g;
    if (Math.abs(dy) < 1e-9) { if (oy <= lo || oy >= hi) continue; } else { a = (lo - oy) / dy; b = (hi - oy) / dy; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
    lo = bx[k + 2] - g; hi = bx[k + 5] + g;
    if (Math.abs(dz) < 1e-9) { if (oz <= lo || oz >= hi) continue; } else { a = (lo - oz) / dz; b = (hi - oz) / dz; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
    tm = t0;
  }
  if (W.pn) {
    const p = W.poly, len = Math.hypot(dx, dz);
    for (let i = 0, j = W.pn - 1; i < W.pn; j = i++) {
      const ax = p[j * 2], az = p[j * 2 + 1], ex = p[i * 2] - ax, ez = p[i * 2 + 1] - az, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((ax - ox) * ez - (az - oz) * ex) / den, u = ((ax - ox) * dz - (az - oz) * dx) / den;
      if (t >= 0 && u >= 0 && u <= 1) { const tt = t - m / Math.max(len, 1e-6); if (tt < tm) tm = tt; }
    }
  }
  return tm < 0 ? 0 : tm;
}

// ───────────────────────────────────────────────────────────────── model building

/** One texture per toy: a row of flat colours (every plain part points all its UVs at one swatch) plus painted decals. */
function makeSkin(THREE, colors, paint) {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), uv = {};
  Object.keys(colors).forEach((n, i) => {
    const x = (i % 16) * 32, y = Math.floor(i / 16) * 32;
    g.fillStyle = colors[n]; g.fillRect(x, y, 32, 32); uv[n] = [(x + 16) / S, 1 - (y + 16) / S];
  });
  paint(g);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return { tex, uv, S };
}
function roundel(g, cx, cy, rx, ry, rot, text, C, bg) {
  g.save(); g.translate(cx, cy); g.scale(rx / 50, ry / 50); g.rotate(rot);
  if (bg) { g.fillStyle = bg; g.fillRect(-50, -50, 100, 100); }
  g.fillStyle = C.white; g.beginPath(); g.arc(0, 0, 44, 0, TAU); g.fill();
  g.lineWidth = 6; g.strokeStyle = C.dark; g.stroke();
  g.fillStyle = C.dark; g.font = `bold ${text.length > 1 ? 50 : 66}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 0, 4);
  g.restore();
}

/** Collects primitives into a few merged meshes. Transform options: s (scale), r (['x', angle, 'z', angle, ...] applied in order), p (position). */
function makeBuilder(THREE, skin, K = 1) {
  const parts = new Map(), M = new THREE.Matrix4(), R = new THREE.Matrix4();
  const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3();
  const part = (name) => { let p = parts.get(name); if (!p) parts.set(name, p = { pos: [], nor: [], uv: [] }); return p; };
  const put = (P, col, u, v) => {
    if (typeof col === 'string') { const c = skin.uv[col]; if (!c) throw new Error('rc: no colour ' + col); P.uv.push(c[0], c[1]); }
    else P.uv.push((col[0] + u * col[2]) / skin.S, 1 - (col[1] + (1 - v) * col[3]) / skin.S);
  };
  const b = {
    /** geo: any BufferGeometry (consumed); col: a colour name or a decal rectangle [x, y, w, h] in canvas pixels. */
    add(name, geo, col, o = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo, P = part(name);
      M.identity();
      if (o.s) M.makeScale(o.s[0], o.s[1], o.s[2]);
      if (o.r) for (let i = 0; i < o.r.length; i += 2) { R['makeRotation' + o.r[i].toUpperCase()](o.r[i + 1]); M.premultiply(R); }
      if (o.p) M.premultiply(R.makeTranslation(o.p[0], o.p[1], o.p[2]));
      if (K !== 1) M.premultiply(R.makeScale(K, K, K));
      g.applyMatrix4(M);
      const pos = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv ? g.attributes.uv.array : null;
      for (let i = 0; i < pos.length; i += 3) { P.pos.push(pos[i], pos[i + 1], pos[i + 2]); P.nor.push(nor[i], nor[i + 1], nor[i + 2]); put(P, col, uv ? uv[i / 3 * 2] : 0.5, uv ? uv[i / 3 * 2 + 1] : 0.5); }
      if (g !== geo) g.dispose(); geo.dispose();
      return b;
    },
    /** A flat triangle; `out` = a direction its normal should agree with. uvs (optional) = [[u, v] x 3] inside a decal rectangle. */
    tri(name, A, B2, C, col, out, uvs) {
      const P = part(name);
      a3.fromArray(A); b3.fromArray(B2); c3.fromArray(C);
      const n = b3.clone().sub(a3).cross(c3.clone().sub(a3)).normalize();
      let pts = [A, B2, C], uu = uvs;
      if (out && n.x * out[0] + n.y * out[1] + n.z * out[2] < 0) { n.negate(); pts = [A, C, B2]; if (uvs) uu = [uvs[0], uvs[2], uvs[1]]; }
      pts.forEach((q, i) => { P.pos.push(q[0] * K, q[1] * K, q[2] * K); P.nor.push(n.x, n.y, n.z); put(P, col, uu ? uu[i][0] : 0.5, uu ? uu[i][1] : 0.5); });
      return b;
    },
    /** A quad A-B-C-D (uv 00, 10, 11, 01). */
    quad(name, A, B2, C, D, col, out) {
      b.tri(name, A, B2, C, col, out, [[0, 0], [1, 0], [1, 1]]); b.tri(name, A, C, D, col, out, [[0, 0], [1, 1], [0, 1]]); return b;
    },
    mesh(name, material) {
      const P = parts.get(name), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(P.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material); m.name = 'rc_' + name;
      return m;
    },
  };
  return b;
}

/** Things the kit shades itself: they blend over the picture without touching the canvas alpha. */
const fxProps = (THREE) => ({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });

function softDot(THREE, inner = 0.0) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 32 * inner, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

const COLORS = {
  heli: { body: '#d42a1f', trim: '#f4c41c', white: '#eeeee6', dark: '#1d1e24', glass: '#15324f', grey: '#8a9098', blade: '#26272d', orange: '#f07a18' },
  car: { body: '#12a79b', accent: '#dc2590', trim: '#f6d21e', white: '#f0f0ea', dark: '#1c1d22', glass: '#14253a', grey: '#8a9098', tyre: '#15151a', lug: '#33343a', spring: '#d6281e', orange: '#f07a18' },
  boat: { body: '#d6281e', trim: '#f6c81e', white: '#f2f2ec', dark: '#1c1d22', glass: '#16304e', grey: '#8a9098', brass: '#c79a3a', orange: '#f07a18', seat: '#2a4f9a' },
};

// Nose at +x, y up, +z = starboard (right-hand side).
function buildHeli(THREE, material, o) {
  const C = { ...COLORS.heli, ...(o.colors || {}) }, K = 0.87, num = o.number || '8';
  const SKIN = [0, 96, 512, 320];                         // the pod's own wrap: u runs round the body (0 = top, 1/4 = starboard), v from tail to nose
  const skin = makeSkin(THREE, C, (g) => {
    const [X, Y, Wd, H] = SKIN;
    g.fillStyle = C.body; g.fillRect(X, Y, Wd, H);
    g.fillStyle = C.trim; g.fillRect(X + Wd * 0.36, Y, Wd * 0.28, H);                                  // belly
    g.fillStyle = C.white; g.fillRect(X + Wd * 0.335, Y, Wd * 0.02, H); g.fillRect(X + Wd * 0.645, Y, Wd * 0.02, H);   // pinstripes
    roundel(g, X + Wd * 0.235, Y + H * 0.62, 33, 18, -Math.PI / 2, num, C);
    roundel(g, X + Wd * 0.765, Y + H * 0.62, 33, 18, Math.PI / 2, num, C);
  });
  const b = makeBuilder(THREE, skin, K), mat = material({ map: skin.tex });
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cyl = (rt, rb, h, n = 10) => new THREE.CylinderGeometry(rt, rb, h, n), Sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
  const PI = Math.PI;
  // fuselage
  b.add('body', Sph(1, 28, 18), SKIN, { s: [0.052, 0.105, 0.046], r: ['z', -PI / 2], p: [0.02, 0, 0] });
  b.add('body', Sph(1, 20, 14), 'glass', { s: [0.043, 0.064, 0.0435], r: ['z', -PI / 2], p: [0.078, 0.016, 0] });
  b.add('body', Box(0.07, 0.022, 0.04), 'grey', { p: [-0.006, 0.053, 0] });
  b.add('body', Cyl(0.014, 0.017, 0.012, 12), 'dark', { p: [0, 0.069, 0] });
  b.add('body', Cyl(0.0035, 0.0035, 0.075, 8), 'dark', { p: [0, 0.098, 0] });
  b.add('body', Sph(0.008), 'white', { p: [0.1, -0.037, 0] });                                         // searchlight
  // tail
  b.add('body', Cyl(0.006, 0.0115, 0.19, 10), 'white', { r: ['z', PI / 2 - 0.07], p: [-0.165, 0.014, 0] });
  b.add('body', Cyl(0.0098, 0.0104, 0.016, 10), 'body', { r: ['z', PI / 2 - 0.07], p: [-0.125, 0.0112, 0] });
  const fin = (pts, col) => b.add('body', new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1]))), { depth: 0.004, bevelEnabled: false }), col, { p: [-0.247, 0.017, -0.002] });
  fin([[0.022, 0], [-0.012, 0.075], [-0.04, 0.075], [-0.026, 0]], 'trim');
  fin([[0.014, 0], [-0.02, 0], [-0.03, -0.034], [-0.018, -0.034]], 'body');
  b.add('body', Box(0.032, 0.003, 0.086), 'body', { p: [-0.2, 0.019, 0] });
  b.add('body', Cyl(0.003, 0.003, 0.014, 6), 'dark', { r: ['x', PI / 2], p: [-0.262, 0.052, 0.007] });
  // skids
  for (const s of [-1, 1]) {
    b.add('body', Cyl(0.0038, 0.0038, 0.19, 8), 'dark', { r: ['z', PI / 2], p: [0.02, -0.074, s * 0.047] });
    b.add('body', Cyl(0.0038, 0.0038, 0.035, 8), 'dark', { r: ['z', -0.97], p: [0.129, -0.064, s * 0.047] });
    for (const x of [0.066, -0.03]) b.add('body', Cyl(0.003, 0.003, 0.046, 6), 'dark', { r: ['x', -s * 0.486], p: [x, -0.056, s * 0.0375] });
  }
  // two rotors, one above the other, turning opposite ways; the upper one carries the weighted bar of a toy coaxial
  for (const name of ['rotL', 'rotU']) {
    b.add(name, Cyl(0.009, 0.009, 0.008, 10), 'grey');
    for (const s of [-1, 1]) {
      b.add(name, Box(0.118, 0.0016, 0.019), 'blade', { r: ['x', s * 0.14], p: [s * 0.067, 0, 0] });
      b.add(name, Box(0.026, 0.0018, 0.0192), 'trim', { r: ['x', s * 0.14], p: [s * 0.137, 0, 0] });
    }
  }
  b.add('rotU', Cyl(0.0012, 0.0012, 0.12, 5), 'grey', { r: ['x', PI / 2], p: [0, 0.016, 0] });
  for (const s of [-1, 1]) b.add('rotU', Cyl(0.005, 0.005, 0.016, 8), 'orange', { r: ['x', PI / 2], p: [0, 0.016, s * 0.06] });
  b.add('rotU', Sph(0.006), 'dark', { p: [0, 0.019, 0] });
  b.add('tail', Cyl(0.005, 0.005, 0.004, 8), 'grey', { r: ['x', PI / 2] });
  b.add('tail', Box(0.054, 0.009, 0.0012), 'white');

  const root = new THREE.Group(); root.name = 'rc_heli';
  const rotL = b.mesh('rotL', mat), rotU = b.mesh('rotU', mat), tail = b.mesh('tail', mat);
  rotL.position.y = 0.1 * K; rotU.position.y = 0.118 * K; tail.position.set(-0.262 * K, 0.052 * K, 0.015 * K);
  // the blur of the turning blades
  const blurMat = new THREE.MeshBasicMaterial({ color: 0x1c1d22, opacity: 0, side: THREE.DoubleSide, ...fxProps(THREE) });
  const blurGeo = new THREE.RingGeometry(0.02 * K, 0.15 * K, 40, 1); blurGeo.rotateX(-PI / 2);
  const blur = new THREE.Mesh(blurGeo, blurMat); blur.position.y = 0.109 * K; blur.userData.rcFx = true; blur.renderOrder = 3; blur.visible = false;
  root.add(b.mesh('body', mat), rotL, rotU, tail, blur);
  return { root, mat, skin, own: [blurMat], rotL, rotU, tail, blur };
}

function buildCar(THREE, material, o) {
  const C = { ...COLORS.car, ...(o.colors || {}) }, num = o.number || '7', PIV = 0.045;
  const NUM = [0, 64, 128, 128], ZIG = [128, 64, 256, 128];
  const skin = makeSkin(THREE, C, (g) => {
    roundel(g, NUM[0] + 64, NUM[1] + 64, 64, 64, 0, num, C, C.body);
    g.fillStyle = C.body; g.fillRect(ZIG[0], ZIG[1], ZIG[2], ZIG[3]);                                   // bonnet: zigzag in the colours of the decade
    const zig = (y, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'miter'; g.beginPath(); for (let i = 0; i <= 8; i++) g[i ? 'lineTo' : 'moveTo'](ZIG[0] + 12 + i * 29, ZIG[1] + y + (i % 2 ? -17 : 17)); g.stroke(); };
    zig(44, 15, C.trim); zig(82, 15, C.accent);
    g.fillStyle = C.white; for (const [x, y] of [[150, 12], [196, 110], [330, 14], [368, 112]]) { g.beginPath(); g.moveTo(x, ZIG[1] + y - 6); g.lineTo(x + 7, ZIG[1] + y + 6); g.lineTo(x - 7, ZIG[1] + y + 6); g.fill(); }
  });
  const b = makeBuilder(THREE, skin), mat = material({ map: skin.tex });
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cyl = (rt, rb, h, n = 10) => new THREE.CylinderGeometry(rt, rb, h, n), Sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  const PI = Math.PI;
  // chassis: what does not lean
  b.add('chassis', Box(0.27, 0.01, 0.085), 'dark', { p: [0, 0.036, 0] });
  b.add('chassis', Box(0.012, 0.018, 0.14), 'dark', { p: [0.167, 0.046, 0] });
  for (const s of [-1, 1]) b.add('chassis', Box(0.026, 0.007, 0.007), 'dark', { p: [0.152, 0.046, s * 0.034] });
  b.add('chassis', Box(0.01, 0.012, 0.12), 'dark', { p: [-0.152, 0.046, 0] });
  for (const [x, r] of [[0.0875, 0.041], [-0.0875, 0.046]]) {
    b.add('chassis', Cyl(0.004, 0.004, 0.17, 6), 'grey', { r: ['x', PI / 2], p: [x, r, 0] });
    for (const s of [-1, 1]) b.add('chassis', Cyl(0.0065, 0.0065, 0.05, 8), 'spring', { r: ['x', s * 0.55], p: [x, 0.066, s * 0.05] });
  }
  // body shell (leans on its springs): a wedge with a cab, extruded from its side view
  const prof = [[0.150, 0.048], [0.152, 0.066], [0.070, 0.082], [0.030, 0.112], [-0.045, 0.114], [-0.080, 0.090], [-0.138, 0.086], [-0.142, 0.056], [-0.100, 0.046]];
  b.add('body', new THREE.ExtrudeGeometry(new THREE.Shape(prof.map((q) => new THREE.Vector2(q[0], q[1]))), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2, curveSegments: 4 }), 'body', { p: [0, -PIV, -0.05] });
  b.add('body', Box(0.046, 0.002, 0.094), 'glass', { r: ['z', -0.6435], p: [0.0527, 0.1006 - PIV, 0] });          // windscreen
  b.add('body', Box(0.036, 0.002, 0.09), 'glass', { r: ['z', 0.601], p: [-0.065, 0.1057 - PIV, 0] });             // rear window
  for (const s of [-1, 1]) {
    b.add('body', Box(0.064, 0.02, 0.002), 'glass', { p: [-0.008, 0.099 - PIV, s * 0.0553] });
    b.add('body', new THREE.PlaneGeometry(0.032, 0.032), NUM, { r: ['y', s < 0 ? PI : 0], p: [-0.012, 0.071 - PIV, s * 0.0556] });
    b.add('body', Box(0.11, 0.012, 0.016), 'dark', { p: [0, 0.05 - PIV, s * 0.062] });                             // nerf bars
    b.add('body', Cyl(0.008, 0.008, 0.004, 10), 'white', { r: ['z', PI / 2], p: [0.158, 0.059 - PIV, s * 0.032] }); // headlights
    b.add('body', Box(0.006, 0.052, 0.006), 'dark', { p: [-0.125, 0.115 - PIV, s * 0.03] });                       // wing posts
    b.add('body', Box(0.058, 0.03, 0.003), 'accent', { p: [-0.135, 0.146 - PIV, s * 0.071] });
  }
  b.add('body', new THREE.PlaneGeometry(0.05, 0.05), NUM, { r: ['x', -PI / 2, 'y', -PI / 2], p: [-0.008, 0.1182 - PIV, 0] });
  b.add('body', new THREE.PlaneGeometry(0.094, 0.07), ZIG, { r: ['x', -PI / 2, 'y', -PI / 2, 'z', -0.193], p: [0.112, 0.0788 - PIV, 0] });
  b.add('body', Box(0.052, 0.004, 0.142), 'accent', { r: ['z', -0.18], p: [-0.135, 0.151 - PIV, 0] });             // rear wing
  b.add('body', Box(0.008, 0.008, 0.09), 'dark', { p: [0.02, 0.121 - PIV, 0] });                                   // roof light bar
  for (const z of [-0.034, -0.0115, 0.0115, 0.034]) b.add('body', Cyl(0.0078, 0.0078, 0.007, 10), 'trim', { r: ['z', PI / 2], p: [0.025, 0.127 - PIV, z] });
  // aerial with a pennant
  b.add('aerial', Cyl(0.0011, 0.0016, 0.235, 5), 'white', { p: [0, 0.1175, 0] });
  b.add('aerial', Sph(0.0042), 'orange', { p: [0, 0.236, 0] });
  b.tri('aerial', [0, 0.226, 0], [0, 0.198, 0], [-0.046, 0.212, 0], 'accent', [0, 0, 1]);
  // wheels: knobbly tyres, a bright hub and a cross on it so the turning shows
  const wheel = (name, r, w) => {
    b.add(name, Cyl(r - 0.004, r - 0.004, w, 20), 'tyre', { r: ['x', PI / 2] });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.add(name, Box(0.012, 0.008, w + 0.002), 'lug', { r: ['z', a - PI / 2], p: [Math.cos(a) * (r - 0.004), Math.sin(a) * (r - 0.004), 0] }); }
    b.add(name, Cyl(r * 0.56, r * 0.56, w + 0.003, 14), 'trim', { r: ['x', PI / 2] });
    for (const a of [0, PI / 2]) b.add(name, Box(r * 1.02, r * 0.2, w + 0.006), 'dark', { r: ['z', a] });
  };
  wheel('wf', 0.041, 0.038); wheel('wr', 0.046, 0.052);

  const root = new THREE.Group(); root.name = 'rc_car';
  const body = new THREE.Group(); body.position.y = PIV; body.add(b.mesh('body', mat));
  const aerial = b.mesh('aerial', mat); aerial.position.set(-0.088, 0.088 - PIV, -0.036); body.add(aerial);
  const wf = b.mesh('wf', mat), wr = b.mesh('wr', mat), wheels = [], steers = [];
  for (const [x, z, m, r, front] of [[0.0875, 0.088, wf, 0.041, 1], [0.0875, -0.088, wf, 0.041, 1], [-0.0875, 0.092, wr, 0.046, 0], [-0.0875, -0.092, wr, 0.046, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, r, z);
    const w = new THREE.Mesh(m.geometry, mat); w.name = m.name; pivot.add(w); root.add(pivot);
    wheels.push(w); if (front) steers.push(pivot);
  }
  root.add(b.mesh('chassis', mat), body);
  return { root, mat, skin, own: [], body, aerial, wheels, steers, PIV };
}

function buildBoat(THREE, material, o) {
  const C = { ...COLORS.boat, ...(o.colors || {}) }, num = o.number || '12';
  const NUM = [0, 64, 128, 128];
  const skin = makeSkin(THREE, C, (g) => roundel(g, 64, 128, 64, 64, 0, num, C, C.body));
  const b = makeBuilder(THREE, skin), mat = material({ map: skin.tex });
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cyl = (rt, rb, h, n = 10) => new THREE.CylinderGeometry(rt, rb, h, n), Sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  const PI = Math.PI, L = 0.45, X0 = -0.225;
  // hull: a hard-chine deep V lofted through stations from the transom (s = 0) to the stem (s = 1); y = 0 is the waterline
  const sec = (s) => {
    const t = Math.max(0, (s - 0.36) / 0.64), hb = Math.max(0.0022, 0.074 * (1 - Math.pow(t, 2.3)) * (0.93 + 0.07 * Math.min(1, s / 0.2)));
    const yS = 0.036 + 0.026 * s * s, t2 = Math.max(0, (s - 0.5) / 0.5), yK = -0.03 + (yS + 0.026) * Math.pow(t2, 2.6);
    return { x: X0 + L * s, hb, yS, yK, yC: yK + (yS - yK) * 0.4, bC: hb * 0.84, yD: yS + 0.007 * hb / 0.074 };
  };
  const N = 20, st = []; for (let i = 0; i <= N; i++) st.push(sec(i / N));
  for (let i = 0; i < N; i++) {
    const a = st[i], c = st[i + 1];
    for (const s of [-1, 1]) {
      b.quad('hull', [a.x, a.yK, 0], [c.x, c.yK, 0], [c.x, c.yC, s * c.bC], [a.x, a.yC, s * a.bC], 'white', [0, -1, s * 0.4]);         // bottom
      b.quad('hull', [a.x, a.yC, s * a.bC], [c.x, c.yC, s * c.bC], [c.x, c.yS, s * c.hb], [a.x, a.yS, s * a.hb], 'body', [0, -0.2, s]);   // side
      b.quad('hull', [a.x, a.yS, s * a.hb], [c.x, c.yS, s * c.hb], [c.x, c.yD, 0], [a.x, a.yD, 0], 'white', [0, 1, 0]);                 // deck
      const P = (q, f, out) => [q.x, q.yC + (q.yS - q.yC) * f + 0.0002, s * (q.bC + (q.hb - q.bC) * f + out)];
      if (i >= 2 && i < N - 1) b.quad('hull', P(a, 0.62, 0.0007), P(c, 0.62, 0.0007), P(c, 0.84, 0.0007), P(a, 0.84, 0.0007), 'trim', [0, -0.2, s]);   // stripe
      if (i >= 9 && i < 19) { const hw = (q) => Math.min(0.011, q.hb * 0.3); b.quad('hull', [a.x, a.yD + 0.0006 - 0.007 * hw(a) / 0.074, s * hw(a)], [c.x, c.yD + 0.0006 - 0.007 * hw(c) / 0.074, s * hw(c)], [c.x, c.yD + 0.0008, 0], [a.x, a.yD + 0.0008, 0], 'body', [0, 1, 0]); }   // foredeck stripe
    }
  }
  { const a = st[0];                                      // transom
    for (const s of [-1, 1]) { b.tri('hull', [a.x, a.yD, 0], [a.x, a.yK, 0], [a.x, a.yC, s * a.bC], 'body', [-1, 0, 0]); b.tri('hull', [a.x, a.yD, 0], [a.x, a.yC, s * a.bC], [a.x, a.yS, s * a.hb], 'body', [-1, 0, 0]); } }
  for (const s of [-1, 1]) {                              // the racing number on each side
    const q0 = sec(0.47), q1 = sec(0.555), P = (q, f) => [q.x, q.yC + (q.yS - q.yC) * f, s * (q.bC + (q.hb - q.bC) * f + 0.0012)];
    const A = s > 0 ? q0 : q1, B2 = s > 0 ? q1 : q0;
    b.quad('hull', P(A, 0.06), P(B2, 0.06), P(B2, 0.94), P(A, 0.94), NUM, [0, -0.2, s]);
  }
  // cockpit
  b.add('hull', Box(0.125, 0.003, 0.088), 'dark', { p: [-0.06, 0.047, 0] });
  for (const s of [-1, 1]) {
    b.add('hull', Box(0.125, 0.012, 0.006), 'body', { p: [-0.06, 0.05, s * 0.046] });
    b.add('hull', Box(0.032, 0.026, 0.003), 'glass', { r: ['y', -s * 0.3], p: [-0.004, 0.06, s * 0.046] });
    b.add('hull', Box(0.03, 0.012, 0.03), 'seat', { p: [-0.072, 0.054, s * 0.02] });
    b.add('hull', Box(0.008, 0.03, 0.03), 'seat', { p: [-0.09, 0.066, s * 0.02] });
  }
  b.add('hull', Box(0.004, 0.036, 0.09), 'glass', { r: ['z', 0.55], p: [0.016, 0.063, 0] });
  b.add('hull', Box(0.012, 0.014, 0.084), 'dark', { p: [-0.002, 0.054, 0] });
  b.add('hull', Box(0.016, 0.022, 0.022), 'white', { p: [-0.074, 0.07, 0.02] });                      // the skipper
  b.add('hull', Sph(0.0115), 'trim', { p: [-0.072, 0.09, 0.02] });
  b.add('hull', Box(0.004, 0.006, 0.017), 'dark', { p: [-0.0625, 0.091, 0.02] });
  b.add('hull', Box(0.07, 0.01, 0.1), 'white', { p: [-0.172, 0.046, 0] });                             // engine deck
  b.add('hull', Sph(0.005), 'grey', { p: [0.2, 0.066, 0] });
  b.add('hull', Cyl(0.001, 0.0013, 0.2, 5), 'white', { p: [-0.15, 0.148, -0.05] });                    // aerial
  b.add('hull', Sph(0.004), 'orange', { p: [-0.15, 0.249, -0.05] });
  b.add('hull', Cyl(0.001, 0.001, 0.085, 5), 'white', { r: ['z', 0.25], p: [-0.213, 0.09, 0.05] });    // ensign staff
  b.tri('hull', [-0.2225, 0.129, 0.05], [-0.2165, 0.106, 0.05], [-0.262, 0.112, 0.05], 'trim', [0, 0, 1]);
  // outboard motor (turns with the helm), propeller
  b.add('drive', Box(0.014, 0.03, 0.034), 'dark', { p: [-0.007, 0.002, 0] });
  b.add('drive', Box(0.052, 0.046, 0.042), 'dark', { p: [-0.038, 0.04, 0] });
  b.add('drive', Box(0.053, 0.009, 0.043), 'body', { p: [-0.038, 0.044, 0] });
  b.add('drive', Box(0.042, 0.008, 0.034), 'white', { p: [-0.038, 0.066, 0] });
  b.add('drive', Box(0.014, 0.085, 0.009), 'grey', { p: [-0.038, -0.024, 0] });
  b.add('drive', Box(0.044, 0.002, 0.026), 'grey', { p: [-0.042, -0.042, 0] });
  b.add('drive', Box(0.018, 0.024, 0.002), 'grey', { p: [-0.038, -0.076, 0] });
  b.add('prop', Cyl(0.0045, 0.002, 0.014, 8), 'brass', { r: ['z', PI / 2] });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; b.add('prop', Box(0.002, 0.016, 0.011), 'brass', { r: ['y', 0.5, 'x', a], p: [0, Math.cos(a) * 0.011, Math.sin(a) * 0.011] }); }

  const root = new THREE.Group(); root.name = 'rc_boat';
  const drive = new THREE.Group(); drive.position.set(-0.226, 0.03, 0); drive.add(b.mesh('drive', mat));
  const prop = b.mesh('prop', mat); prop.position.set(-0.052, -0.058, 0); drive.add(prop);
  root.add(b.mesh('hull', mat), drive);
  return { root, mat, skin, own: [], drive, prop };
}

// co / cs / cr: the plan circles (offset along the heading, offset to starboard, radius); down / up: the vertical span about the origin.
const KINDS = {
  heli: { build: buildHeli, co: [0, -0.2], cs: [0, 0], cr: [0.16, 0.055], down: 0.068, up: 0.15, vert: true, e: 0.45, eGround: 0.18, kick: 5,
    cam: { distance: 0.8, height: 0.33, lookAhead: 0.3, lookUp: 0.03, yawRate: 3.2, near: 0.5 } },
  car: { build: buildCar, co: [0.085, 0.085, -0.085, -0.085], cs: [0.035, -0.035, 0.035, -0.035], cr: [0.09, 0.09, 0.09, 0.09], down: -0.02, up: 0.165, vert: false, e: 0.32, eGround: 0, kick: 12,
    cam: { distance: 0.66, height: 0.29, lookAhead: 0.3, lookUp: 0.07, yawRate: 4.5, near: 0.45 } },
  boat: { build: buildBoat, co: [-0.235, -0.11, 0, 0.11, 0.195], cs: [0, 0, 0, 0, 0], cr: [0.058, 0.078, 0.078, 0.07, 0.032], down: 0.05, up: 0.1, vert: false, e: 0.25, eGround: 0, kick: 4,
    cam: { distance: 0.9, height: 0.37, lookAhead: 0.35, lookUp: 0.05, yawRate: 3.2, near: 0.55 } },
};

// ───────────────────────────────────────────────────────────────── the vehicle

export function createVehicle(kind, opts = {}) {
  const THREE = opts.THREE, def = KINDS[kind];
  if (!THREE) throw new Error('rc: createVehicle needs THREE');
  if (!def) throw new Error(`rc: unknown kind "${kind}" (heli, car, boat)`);
  const scene = opts.scene || null;
  const material = opts.material || ((o) => new THREE.MeshStandardMaterial({ ...o, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide }));
  const model = def.build(THREE, material, opts), root = model.root;
  const isHeli = kind === 'heli', isCar = kind === 'car', isBoat = kind === 'boat';

  let W, CW, floorY = 0;
  const waterY = opts.waterY ?? 0;
  const waterHeight = opts.waterHeight || ((x, z, t) => waterY + 0.006 * Math.sin(x * 1.9 + t * 1.5) + 0.004 * Math.sin(z * 2.7 - t * 2.1 + 1.0));
  let curBounds = opts.bounds;
  function setColliders(list, bounds = curBounds) {
    curBounds = bounds;
    W = makeWorld(list, bounds);
    floorY = opts.floorY ?? (W.y0 > -Infinity ? W.y0 : 0);
    if (isHeli) W.y0 = floorY;
    let cb = opts.cameraBounds;
    if (!cb && bounds) cb = isBoat ? { min: [W.x0, waterY + 0.06, W.z0], max: [W.x1, waterY + 3, W.z1] } : bounds;
    CW = makeWorld(opts.cameraColliders || list, cb);
  }
  setColliders(opts.colliders, opts.bounds);

  // the body the collision code moves
  const B = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, yawRate: 0, nc: def.co.length, co: def.co, cs: def.cs, cr: def.cr, down: def.down, up: def.up, vert: def.vert,
    e: def.e, eGround: def.eGround, kick: def.kick, hit: 0, ground: false, nx: 0, nz: 0, ok: false, ox: 0, oy: 0, oz: 0, oyaw: 0, stuck: 0 };
  // everything else that changes
  const S = { t: 0, clock: 0, vf: 0, vl: 0, th: 0, aLong: 0,
    rpm: 0, grounded: true, idle: 9, land: false, gy: 0, rot: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, pitchT: 0, rollT: 0,   // heli (pitch, roll: all)
    steerA: 0, spinF: 0, spinR: 0, bounce: 0, bounceV: 0, antX: 0, antXV: 0, antZ: 0, antZV: 0,                                // car
    rud: 0, y: 0, yV: 0, yT: 0, propA: 0, sprayAcc: 0 };                                                                        // boat
  const pose = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 0, grounded: true, altitude: 0, rotor: 0, steer: 0 };
  const sound = { load: 0, speed: 0, rotor: 0 };
  const spawn = { x: 0, y: 0, z: 0, yaw: 0 };
  const cam = { yaw: 0, tx: 0, ty: 0, tz: 0, t: 1, init: false };

  // ---- effects the kit draws itself
  const fx = fxProps(THREE), extras = [];
  let shadow = null, wake = null, spray = null;
  if (!isBoat && opts.shadow !== false) {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    shadow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x000000, map: softDot(THREE, 0.15), opacity: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...fx }));
    shadow.name = 'rc_shadow'; shadow.renderOrder = 1; shadow.userData.rcFx = true; extras.push(shadow);
  }
  const NW = 44, LIFE = 2.4, NS = 72;
  if (isBoat) {
    // wake: three ribbons laid along the path of the stern (foam in the middle, the two arms of the V spreading outwards)
    const nv = 3 * NW * 2, idx = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < NW - 1; i++) { const a = (r * NW + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 4).fill(1), 4));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: opts.wakeColor ?? 0xffffff, vertexColors: true, side: THREE.DoubleSide, ...fx }));
    mesh.name = 'rc_wake'; mesh.frustumCulled = false; mesh.renderOrder = opts.wakeRenderOrder ?? 2; mesh.userData.rcFx = true;
    wake = { mesh, pos: g.attributes.position, col: g.attributes.color, nx: new Float32Array(NW), nz: new Float32Array(NW), px: new Float32Array(NW), pz: new Float32Array(NW),
      born: new Float32Array(NW), str: new Float32Array(NW), head: 0, count: 0 };
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3));
    sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NS * 4).fill(1), 4));
    const pts = new THREE.Points(sg, new THREE.PointsMaterial({ color: opts.wakeColor ?? 0xffffff, size: 0.016, sizeAttenuation: true, map: softDot(THREE), vertexColors: true, ...fx }));
    pts.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, scale * 0.045);\n#include <logdepthbuf_vertex>'); };
    pts.name = 'rc_spray'; pts.frustumCulled = false; pts.renderOrder = (opts.wakeRenderOrder ?? 2) + 1; pts.userData.rcFx = true;
    spray = { pts, pos: sg.attributes.position, col: sg.attributes.color, vel: new Float32Array(NS * 3), life: new Float32Array(NS), next: 0, alive: 0 };
    for (let i = 0; i < NS; i++) spray.col.array[i * 4 + 3] = 0;
    extras.push(mesh, pts);
  }
  if (scene) { scene.add(root); for (const e of extras) scene.add(e); }

  function groundBelow() {
    let g = floorY; if (!isHeli) return g;
    const bx = W.box, yb = B.y - B.down + 0.012, r = B.cr[0] * 0.6;
    for (let i = 0, k = 0; i < W.n; i++, k += 6) { const top = bx[k + 4]; if (top > g && top <= yb && B.x > bx[k] - r && B.x < bx[k + 3] + r && B.z > bx[k + 2] - r && B.z < bx[k + 5] + r) g = top; }
    return g;
  }

  // ---- one sub-step of each toy
  function stepHeli(h, st, th, li, boost) {
    if (S.land) { if (li > 0.05) S.land = false; else li = -0.75; }
    const want = !S.grounded ? 0.92 + 0.08 * Math.max(0, li) : li > 0.05 ? 1 : S.idle < 1.5 ? 0.32 : 0;
    S.rpm += (want - S.rpm) * damp(want > S.rpm ? 3.4 : 1.5, h);                      // the rotor takes its time, both ways
    if (want === 0 && S.rpm < 0.004) S.rpm = 0;
    if (S.grounded) {
      S.idle = li > 0.05 ? 0 : S.idle + h;
      B.vx = B.vy = B.vz = 0; B.yawRate *= Math.exp(-h * 12); S.vf = S.vl = 0; S.pitchT = S.rollT = 0;
      if (li > 0.05 && S.rpm > 0.86) { S.grounded = false; B.vy = 0.15; }             // lift-off only once it is up to speed
      return li;
    }
    const auth = clamp((S.rpm - 0.5) / 0.4, 0, 1);
    S.t += h;
    B.yawRate += (st * (boost ? 3.2 : 2.6) * auth - B.yawRate) * damp(8, h);
    B.yaw += B.yawRate * h;
    const fx2 = Math.cos(B.yaw), fz2 = Math.sin(B.yaw);
    let vf = B.vx * fx2 + B.vz * fz2, vl = -B.vx * fz2 + B.vz * fx2;
    vf += th * (boost ? 3.5 : 2.6) * auth * h;
    vf *= Math.exp(-h * (Math.abs(th) > 0.05 ? 1.5 : 2.4));                          // sticks released: it brakes itself and hovers
    vl *= Math.exp(-h * 3);
    B.vx = fx2 * vf - fz2 * vl + 0.035 * Math.sin(S.t * 0.83 + 1.3) * auth * h;      // a hover is never quite still
    B.vz = fz2 * vf + fx2 * vl + 0.035 * Math.cos(S.t * 0.61) * auth * h;
    const alt = B.y - B.down - S.gy;
    let vyT = li >= 0 ? li * 1.05 : li * 0.95;
    if (vyT < 0) { const cap = 0.16 + 0.79 * clamp(alt / 0.45, 0, 1); if (vyT < -cap) vyT = -cap; }   // ground effect: it settles, it does not drop
    if (li > -0.05 && alt < 0.07) vyT += (0.07 - alt) * 2.5;                         // ... and floats on its own cushion
    vyT += 0.02 * Math.sin(S.t * 1.7);
    B.vy += (vyT - B.vy) * damp(vyT > B.vy && alt < 0.5 ? 13 : 5.5, h) * auth - 9.8 * (1 - auth) * h;   // quick to check a descent near the ground
    B.x += B.vx * h; B.y += B.vy * h; B.z += B.vz * h;
    const low = clamp(0.3 + alt / 0.08, 0.3, 1);                                     // tilt into the motion, less so right above the ground
    S.pitchT = clamp(th * 0.26 * auth - (Math.abs(th) < 0.05 ? vf * 0.13 : 0), -0.3, 0.3) * low;
    S.rollT = clamp(B.yawRate * vf * 0.09 - vl * 0.2, -0.3, 0.3) * low;
    S.vf = vf; S.vl = vl;
    return li;
  }
  function stepCar(h, st, th, boost) {
    const top = boost ? 3.3 : 2.3;
    S.steerA += (st * (0.5 - 0.27 * clamp(Math.abs(S.vf) / 3, 0, 1)) - S.steerA) * damp(14, h);
    let yawT = S.vf * Math.tan(S.steerA) / 0.175;                                    // bicycle model: wheelbase 17.5 cm
    const grip = boost ? 8.5 : 9.5, lat = Math.abs(S.vf * yawT);
    if (lat > grip) yawT *= grip / lat;                                              // the front tyres only bite so hard
    B.yawRate += (yawT - B.yawRate) * damp(18, h);
    B.yaw += B.yawRate * h;
    const fx2 = Math.cos(B.yaw), fz2 = Math.sin(B.yaw);
    let vf = B.vx * fx2 + B.vz * fz2, vl = -B.vx * fz2 + B.vz * fx2;
    const vf0 = vf;
    if (th > 0.02) { if (vf < -0.05) vf = Math.min(0, vf + 10 * th * h); else vf += th * 6.5 * h * Math.max(0, 1 - vf / top); }
    else if (th < -0.02) { if (vf > 0.05) vf = Math.max(0, vf + 10 * th * h); else vf += th * 4.5 * h * Math.max(0, 1 + vf / 1.6); }
    vf *= Math.exp(-h * (Math.abs(th) > 0.02 ? 0.25 : 1.6));
    if (Math.abs(th) <= 0.02) vf = Math.abs(vf) <= 0.9 * h ? 0 : vf - Math.sign(vf) * 0.9 * h;       // rolling resistance: it does stop
    const fr = (boost ? 7.5 : 11) * h;                                               // sideways the tyres grip, up to a point: then it slides
    vl = Math.abs(vl) <= fr ? 0 : vl - Math.sign(vl) * fr;
    B.vx = fx2 * vf - fz2 * vl; B.vz = fz2 * vf + fx2 * vl;
    B.x += B.vx * h; B.z += B.vz * h;
    S.aLong += ((vf - vf0) / h - S.aLong) * damp(20, h);
    S.vf = vf; S.vl = vl; S.th = th;
    S.rollT = clamp(-vf * B.yawRate * 0.012, -0.13, 0.13); S.pitchT = clamp(-S.aLong * 0.008, -0.08, 0.08);
  }
  function stepBoat(h, st, th, boost) {
    S.rud += (st - S.rud) * damp(9, h);
    const vf0 = B.vx * Math.cos(B.yaw) + B.vz * Math.sin(B.yaw), wash = th > 0 ? th * (boost ? 1.25 : 1) : 0;
    B.yawRate += (clamp(S.rud * (0.72 * vf0 + 0.8 * wash), -2.3, 2.3) - B.yawRate) * damp(3.2, h);   // the rudder needs way on, or the propeller's wash
    B.yaw += B.yawRate * h;
    const fx2 = Math.cos(B.yaw), fz2 = Math.sin(B.yaw);
    let vf = B.vx * fx2 + B.vz * fz2, vl = -B.vx * fz2 + B.vz * fx2;
    vf += (th > 0 ? th * (boost ? 3.8 : 2.5) : th * 1.2) * h;
    vf *= Math.exp(-h * (0.6 + 0.45 * Math.abs(vf)));
    vl *= Math.exp(-h * (1.6 + 1.2 * Math.abs(vl)));                                 // it keeps sliding sideways for a while: drift
    if (Math.abs(th) < 0.02 && Math.abs(vf) < 0.02 && Math.abs(vl) < 0.02) vf = vl = 0;
    B.vx = fx2 * vf - fz2 * vl; B.vz = fz2 * vf + fx2 * vl;
    B.x += B.vx * h; B.z += B.vz * h;
    S.aLong += ((vf - vf0) / h - S.aLong) * damp(12, h);
    S.vf = vf; S.vl = vl; S.th = th;
  }

  function burst(n, x, y, z, vx, vz, up, spread) {
    if (!spray) return;
    for (let i = 0; i < n; i++) {
      const k = spray.next; spray.next = (k + 1) % NS;
      const a = Math.random() * TAU, s = Math.random() * spread;
      spray.pos.array[k * 3] = x; spray.pos.array[k * 3 + 1] = y; spray.pos.array[k * 3 + 2] = z;
      spray.vel[k * 3] = vx + Math.cos(a) * s; spray.vel[k * 3 + 1] = up * (0.6 + 0.4 * Math.random()); spray.vel[k * 3 + 2] = vz + Math.sin(a) * s;
      spray.life[k] = 0.35 + 0.3 * Math.random();
    }
  }

  // ---- once per frame: springs, transforms, effects
  function spring(key, vkey, target, k, c, h) { S[vkey] += (k * (target - S[key]) - c * S[vkey]) * h; S[key] += S[vkey] * h; }
  function settle(h) {
    if (isHeli) { spring('pitch', 'pitchV', S.pitchT, 70, 10, h); spring('roll', 'rollV', S.rollT, 70, 10, h); }
    else if (isCar) {
      spring('pitch', 'pitchV', S.pitchT, 160, 14, h); spring('roll', 'rollV', S.rollT, 160, 14, h); spring('bounce', 'bounceV', 0, 260, 16, h);
      spring('antZ', 'antZV', clamp(S.aLong * 0.035, -0.5, 0.5), 60, 3.5, h); spring('antX', 'antXV', clamp(-S.vf * B.yawRate * 0.035, -0.5, 0.5), 60, 3.5, h);
    } else { spring('y', 'yV', S.yT, 90, 9, h); spring('pitch', 'pitchV', S.pitchT, 70, 8, h); spring('roll', 'rollV', S.rollT, 70, 8, h); }
  }
  function knock(imp) {                                    // a bump shakes the toy
    const fx2 = Math.cos(B.yaw), fz2 = Math.sin(B.yaw), nf = B.nx * fx2 + B.nz * fz2, nr = -B.nx * fz2 + B.nz * fx2, k = Math.min(imp, 2);
    if (isHeli) { S.pitchV += nf * k * 3; S.rollV += nr * k * 3; }
    else if (isCar) { S.bounceV += k * 0.25; S.pitchV -= nf * k * 1.2; S.rollV += nr * k * 1.2; S.antZV -= nf * k * 3; S.antXV += nr * k * 3; }
    else { S.yV -= k * 0.06; S.pitchV += nf * k * 0.8; S.rollV += nr * k * 1.5; burst(Math.min(16, 4 + k * 10 | 0), B.x - B.nx * 0.08, waterY + 0.01, B.z - B.nz * 0.08, B.nx * 0.3, B.nz * 0.3, 0.9 + k * 0.4, 0.45); }
  }

  function sync(dt) {
    const fx2 = Math.cos(B.yaw), fz2 = Math.sin(B.yaw), t = S.clock;
    let y = B.y;
    if (isHeli) {
      S.rot = (S.rot + S.rpm * 34 * dt) % (TAU * 50);
      model.rotL.rotation.y = S.rot; model.rotU.rotation.y = -S.rot * 0.94 + Math.PI / 2; model.tail.rotation.z = S.rot * 2.3;
      const o = clamp((S.rpm - 0.25) / 0.6, 0, 1) * 0.2; model.blur.material.opacity = o; model.blur.visible = o > 0.002;
      root.rotation.set(S.roll, -B.yaw, -S.pitch, 'YZX');
      pose.altitude = B.y - B.down - S.gy; pose.rotor = S.rpm;
      if (shadow) { const a = clamp(pose.altitude, 0, 3), s = 0.34 + a * 0.22; shadow.position.set(B.x, S.gy + 0.002, B.z); shadow.scale.set(s, 1, s); shadow.rotation.y = 0; shadow.material.opacity = 0.42 * (1 - 0.75 * clamp(a / 1.5, 0, 1)); }
      sound.rotor = S.rpm; sound.speed = Math.min(1, Math.hypot(B.vx, B.vz) / 2.4);
    } else if (isCar) {
      S.spinF = (S.spinF + S.vf / 0.041 * dt) % (TAU * 100); S.spinR = (S.spinR + (S.vf + (S.th > 0 ? S.th * Math.max(0, 1 - Math.abs(S.vf)) * 2.5 : 0)) / 0.046 * dt) % (TAU * 100);   // the rear wheels spin up first
      for (let i = 0; i < 4; i++) model.wheels[i].rotation.z = -(i < 2 ? S.spinF : S.spinR);
      model.steers[0].rotation.y = model.steers[1].rotation.y = -S.steerA;
      model.body.rotation.set(S.roll, 0, -S.pitch); model.body.position.y = model.PIV + S.bounce;
      model.aerial.rotation.set(S.antX, 0, S.antZ);
      root.rotation.set(0, -B.yaw, 0);
      pose.altitude = 0; pose.rotor = 0;
      if (shadow) { shadow.position.set(B.x, floorY + 0.002, B.z); shadow.scale.set(0.44, 1, 0.32); shadow.rotation.y = -B.yaw; }
      sound.rotor = 0; sound.speed = Math.min(1, Math.abs(S.vf) / 3.3);
    } else {
      y = S.y;
      S.propA = (S.propA + (S.th * 60 + S.vf * 12) * dt) % (TAU * 100);
      model.prop.rotation.x = S.propA; model.drive.rotation.y = S.rud * 0.45;
      root.rotation.set(S.roll, -B.yaw, S.pitch, 'YZX');
      pose.altitude = 0; pose.rotor = 0;
      sound.rotor = 0; sound.speed = Math.min(1, Math.hypot(B.vx, B.vz) / 2.5);
      // wake
      const sx = B.x - fx2 * 0.23, sz = B.z - fz2 * 0.23, w = wake, sp = Math.hypot(B.vx, B.vz), str = clamp((sp - 0.08) / 1.1, 0, 1);
      if (dt > 0) {
        while (w.count > 0 && t - w.born[(w.head - w.count + 1 + NW * 2) % NW] > LIFE) w.count--;
        const lx = w.count ? w.nx[w.head] : sx + 9, lz = w.count ? w.nz[w.head] : sz;
        if (str > 0 && Math.hypot(sx - lx, sz - lz) > Math.max(0.04, sp * 0.055)) {
          w.head = (w.head + 1) % NW; if (w.count < NW - 1) w.count++;
          w.nx[w.head] = sx; w.nz[w.head] = sz; w.px[w.head] = -fz2; w.pz[w.head] = fx2; w.born[w.head] = t; w.str[w.head] = str;
        }
      }
      const P = w.pos.array, Cc = w.col.array;
      let nx = sx, nz = sz, px = -fz2, pz = fx2, age = 0, s0 = str;
      for (let j = 0; j < NW; j++) {
        const live = j <= w.count;
        if (live && j > 0) { const k = (w.head - (j - 1) + NW * 2) % NW; nx = w.nx[k]; nz = w.nz[k]; px = w.px[k]; pz = w.pz[k]; age = t - w.born[k]; s0 = w.str[k]; }
        const tail = live ? clamp((w.count - j + 1) / 5, 0, 1) : 0;                   // nodes past the end sit on the last one, invisible
        for (let r = 0; r < 3; r++) {
          const side = r === 0 ? 0 : r === 1 ? 1 : -1, v = (r * NW + j) * 2;
          const off = side * (0.035 + 0.2 * age), hw = r === 0 ? 0.014 + 0.05 * age : 0.007 + 0.012 * age;
          const cx = nx + px * off, cz = nz + pz * off;
          const a = tail * (r === 0 ? s0 * 0.7 * clamp(1 - age / 1.5, 0, 1) : s0 * 0.5 * clamp(1 - age / LIFE, 0, 1) * Math.min(1, j * 0.5));
          const wy = live ? waterHeight(cx, cz, t) + 0.004 : P[v * 3 + 1];
          P[v * 3] = cx - px * hw; P[v * 3 + 1] = wy; P[v * 3 + 2] = cz - pz * hw; P[v * 3 + 3] = cx + px * hw; P[v * 3 + 4] = wy; P[v * 3 + 5] = cz + pz * hw;
          Cc[v * 4 + 3] = a; Cc[v * 4 + 7] = a;
        }
      }
      w.pos.needsUpdate = true; w.col.needsUpdate = true;
      // spray
      const sp2 = spray, SP = sp2.pos.array, SC = sp2.col.array; let alive = 0;
      if (dt > 0) {
        if (S.vf > 0.9) { S.sprayAcc += dt * (10 + S.vf * 14); while (S.sprayAcc >= 1) { S.sprayAcc -= 1; const s = Math.random() < 0.5 ? -1 : 1; burst(1, B.x + fx2 * 0.1 - fz2 * s * 0.05, y + 0.005, B.z + fz2 * 0.1 + fx2 * s * 0.05, B.vx * 0.5 - fz2 * s * 0.5, B.vz * 0.5 + fx2 * s * 0.5, 0.55, 0.12); } }
        if (S.th > 0.5 && sound.load > 0.99 && S.vf > 1.2) { S.sprayAcc += dt * 20; if (S.sprayAcc >= 1) { S.sprayAcc -= 1; burst(1, sx, y + 0.01, sz, B.vx * 0.4, B.vz * 0.4, 1.3, 0.15); } }
        for (let i = 0; i < NS; i++) {
          if (sp2.life[i] <= 0) continue;
          sp2.life[i] -= dt; sp2.vel[i * 3 + 1] -= 4.2 * dt;
          SP[i * 3] += sp2.vel[i * 3] * dt; SP[i * 3 + 1] += sp2.vel[i * 3 + 1] * dt; SP[i * 3 + 2] += sp2.vel[i * 3 + 2] * dt;
          if (SP[i * 3 + 1] < waterY - 0.02) sp2.life[i] = 0;
          SC[i * 4 + 3] = sp2.life[i] > 0 ? Math.min(1, sp2.life[i] * 4) * 0.85 : 0; if (sp2.life[i] > 0) alive++;
        }
        sp2.alive = alive; sp2.pos.needsUpdate = true; sp2.col.needsUpdate = true;
      }
    }
    root.position.set(B.x, y, B.z);
    pose.position.set(B.x, y, B.z); pose.velocity.set(B.vx, B.vy, B.vz);
    pose.yaw = B.yaw; pose.pitch = S.pitch; pose.roll = S.roll; pose.speed = S.vf; pose.grounded = isHeli ? S.grounded : true; pose.steer = isCar ? S.steerA : isBoat ? S.rud : 0;
  }

  function update(dt, input, time) {
    if (!(dt > 0)) { if (time !== undefined) S.clock = time; sync(0); return; }
    if (dt > 0.1) dt = 0.1;
    const st = input ? clamp(+input.steer || 0, -1, 1) : 0, th = input ? clamp(+input.throttle || 0, -1, 1) : 0;
    let li = input ? clamp(+input.lift || 0, -1, 1) : 0;
    const boost = !!(input && input.boost);
    const n = Math.max(1, Math.ceil(dt / H_MAX - 1e-9)), h = dt / n;
    S.clock = time !== undefined ? time : S.clock + dt;
    B.hit = 0;
    if (isHeli) S.gy = groundBelow();
    if (isBoat) {                                          // where the water is under the hull: what the hull is sprung to
      const fx2 = Math.cos(B.yaw), fz2 = Math.sin(B.yaw), t = S.clock, plane = clamp(S.vf / 2, 0, 1);
      const hb = waterHeight(B.x + fx2 * 0.17, B.z + fz2 * 0.17, t), hs = waterHeight(B.x - fx2 * 0.15, B.z - fz2 * 0.15, t);
      const hr = waterHeight(B.x - fz2 * 0.06, B.z + fx2 * 0.06, t), hl = waterHeight(B.x + fz2 * 0.06, B.z - fx2 * 0.06, t);
      S.yT = (hb + hs + hr + hl) / 4 + 0.012 * plane;
      S.pitchT = (hb - hs) / 0.32 + 0.1 * plane + clamp(S.aLong * 0.02, -0.05, 0.08);         // bow up as it gets on the plane
      S.rollT = (hl - hr) / 0.12 * 0.8 + clamp(B.yawRate * S.vf * 0.11, -0.32, 0.32);         // leans into its turns
    }
    for (let i = 0; i < n; i++) {
      const hit0 = B.hit;
      if (isHeli) li = stepHeli(h, st, th, li, boost); else if (isCar) stepCar(h, st, th, boost); else stepBoat(h, st, th, boost);
      collide(B, W);
      if (isHeli && !S.grounded && B.ground && li <= 0.05 && B.vy < 0.08) {          // skids on something flat, and no lift asked for: landed
        S.grounded = true; S.idle = 0; S.land = false; B.vx = B.vy = B.vz = 0; if (B.hit < 0.12) B.hit = 0.12;
      }
      if (depth(B, W) > 2e-4) { if (B.ok) { B.x = B.ox; B.y = B.oy; B.z = B.oz; B.yaw = B.oyaw; B.vx = B.vy = B.vz = 0; B.yawRate = 0; B.stuck++; } }
      else { B.ox = B.x; B.oy = B.y; B.oz = B.z; B.oyaw = B.yaw; B.ok = true; }
      if (B.hit > hit0 && B.hit > 0.15) knock(B.hit);
      settle(h);
    }
    if (isCar) sound.load = Math.abs(th); else if (isBoat) sound.load = Math.abs(th) * (boost ? 1 : 0.8); else sound.load = S.grounded ? 0 : clamp(0.5 + 0.5 * li, 0, 1);
    sync(dt);
  }

  function chase(camera, dt, o) {
    const c = def.cam, dist = (o && o.distance) ?? c.distance, height = (o && o.height) ?? c.height, ahead = (o && o.lookAhead) ?? c.lookAhead;
    const m = (o && o.margin) ?? 0.06, snap = !cam.init || !!(o && o.snap);
    const tx = B.x, ty = root.position.y + ((o && o.lookUp) ?? c.lookUp), tz = B.z;
    if (snap) { cam.yaw = B.yaw; cam.tx = tx; cam.ty = ty; cam.tz = tz; cam.init = true; }
    else if (dt > 0) {
      cam.yaw += wrapPi(B.yaw - cam.yaw) * damp((o && o.yawRate) ?? c.yawRate, dt);
      const k = damp(14, dt); cam.tx += (tx - cam.tx) * k; cam.ty += (ty - cam.ty) * k; cam.tz += (tz - cam.tz) * k;
    }
    // where it would like to be: behind and above, inside the camera's bounds
    const px = clamp(cam.tx - Math.cos(cam.yaw) * dist, CW.x0 + m, CW.x1 - m), py = clamp(cam.ty + height, CW.y0 + m, CW.y1 - m), pz = clamp(cam.tz - Math.sin(cam.yaw) * dist, CW.z0 + m, CW.z1 - m);
    // ... and no further from the toy than the first thing in between
    const dx = px - tx, dy = py - ty, dz = pz - tz, lim = rayLimit(CW, tx, ty, tz, dx, dy, dz, m);
    if (snap || lim < cam.t) cam.t = lim; else if (dt > 0) cam.t += (lim - cam.t) * damp(3, dt);
    let cx = tx + dx * cam.t, cy = ty + dy * cam.t, cz = tz + dz * cam.t;
    const near = (o && o.minDistance) ?? c.near, hd2 = (cx - tx) * (cx - tx) + (cz - tz) * (cz - tz);
    if (hd2 + (cy - ty) * (cy - ty) < near * near) {       // squeezed (backed up against a wall): look down from higher up instead
      const up = Math.min(Math.sqrt(near * near - hd2), CW.y1 - m - ty);
      if (up > cy - ty) { const l2 = rayLimit(CW, tx, ty, tz, cx - tx, up, cz - tz, m); cx = tx + (cx - tx) * l2; cy = ty + up * l2; cz = tz + (cz - tz) * l2; }
    }
    camera.position.set(cx, cy, cz);
    camera.up.set(0, 1, 0);
    const la = ahead * clamp(Math.hypot(cx - tx, cz - tz) / (0.6 * dist), 0.3, 1);      // from above, look at the toy rather than ahead of it
    camera.lookAt(tx + Math.cos(cam.yaw) * la, ty, tz + Math.sin(cam.yaw) * la);
  }

  function place(x, y, z, yaw) {
    B.x = x; B.z = z; B.yaw = yaw || 0; B.vx = B.vy = B.vz = 0; B.yawRate = 0; B.hit = 0; B.ok = false;
    for (const k in S) if (typeof S[k] === 'number' && k !== 'clock') S[k] = 0;
    S.land = false; S.idle = 9; S.grounded = true;
    if (isHeli) {
      B.y = Math.max(y ?? floorY, floorY) + B.down; S.gy = groundBelow();
      if (B.y - B.down - S.gy > 0.01) { S.grounded = false; S.rpm = 0.92; }           // put down in mid-air: it hovers there
    } else if (isCar) B.y = floorY;
    else { B.y = waterY; S.y = S.yT = waterHeight(x, z, S.clock); }
    if (wake) { wake.count = 0; spray.life.fill(0); for (let i = 0; i < NS; i++) spray.col.array[i * 4 + 3] = 0; spray.col.needsUpdate = true; spray.alive = 0; }
    if (depth(B, W) <= 2e-4) { B.ox = B.x; B.oy = B.y; B.oz = B.z; B.oyaw = B.yaw; B.ok = true; }
    cam.init = false; cam.t = 1;
    sync(0);
  }
  function reset(sp) {
    if (sp) { const p = sp.pos || sp.position || [0, 0, 0]; spawn.x = p[0]; spawn.y = p[1]; spawn.z = p[2]; spawn.yaw = sp.yaw || 0; }
    place(spawn.x, spawn.y, spawn.z, spawn.yaw);
  }
  {
    const sp = opts.spawn || {}, p = sp.pos || sp.position;
    const cx = W.x0 > -Infinity && W.x1 < Infinity ? (W.x0 + W.x1) / 2 : 0, cz = W.z0 > -Infinity && W.z1 < Infinity ? (W.z0 + W.z1) / 2 : 0;
    reset({ pos: p || [cx, floorY, cz], yaw: sp.yaw || 0 });
  }

  let radius = 0; for (let i = 0; i < def.co.length; i++) radius = Math.max(radius, Math.hypot(def.co[i], def.cs[i]) + def.cr[i]);
  return {
    kind, object3d: root, pose, sound, radius, height: def.down + def.up, wake: wake ? wake.mesh : null, spray: spray ? spray.pts : null, shadow,
    update, chase, reset, setColliders,
    land() { if (isHeli && !S.grounded) S.land = true; },
    get hit() { return B.hit; },
    get moving() {
      if (isHeli) return !S.grounded || S.rpm > 0;
      if (isCar) return Math.abs(S.vf) > 0.005 || Math.abs(S.vl) > 0.005 || Math.abs(B.yawRate) > 0.01 || Math.abs(S.bounceV) > 0.01;
      return Math.hypot(B.vx, B.vz) > 0.02 || wake.count > 0 || spray.alive > 0;
    },
    setVisible(v) { root.visible = v; for (const e of extras) e.visible = v; },
    dispose() {
      root.removeFromParent(); for (const e of extras) { e.removeFromParent(); e.geometry.dispose(); if (e.material.map) e.material.map.dispose(); e.material.dispose(); }
      const seen = new Set(); root.traverse((n) => { if (n.geometry && !seen.has(n.geometry)) { seen.add(n.geometry); n.geometry.dispose(); } });
      model.skin.tex.dispose(); model.mat.dispose(); for (const m of model.own) m.dispose();
    },
    test: {
      body: B, state: S, spawn, cam,
      warp(x, y, z, yaw) { place(x, y, z, yaw ?? B.yaw); },
      penetration: () => depth(B, W),
      /** fills out with x, z, r per circle; returns the vertical span [y0, y1] in out.y0 / out.y1 */
      footprint(out = []) { const fx2 = Math.cos(B.yaw), fz2 = Math.sin(B.yaw); out.length = 0; for (let i = 0; i < B.nc; i++) out.push(B.x + fx2 * B.co[i] - fz2 * B.cs[i], B.z + fz2 * B.co[i] + fx2 * B.cs[i], B.cr[i]); out.y0 = B.y - B.down; out.y1 = B.y + B.up; return out; },
    },
  };
}

/**
 * Room meta is in Blender coordinates (z up); the kit works in three.js ones: (x, y, z) -> (x, z, -y).
 * Converts collider boxes, a bounds box with its plan polygon [[x, y], ...], and a spawn { pos, yaw }
 * (yaw: Blender heading about +z, counter-clockwise from +x seen from above).
 */
export function rcFromBlender({ colliders, bounds, spawn } = {}) {
  const box = (b) => ({ min: [Math.min(b.min[0], b.max[0]), Math.min(b.min[2], b.max[2]), Math.min(-b.min[1], -b.max[1])],
    max: [Math.max(b.min[0], b.max[0]), Math.max(b.min[2], b.max[2]), Math.max(-b.min[1], -b.max[1])] });
  const out = { colliders: (colliders || []).map(box) };
  if (bounds) { out.bounds = box(bounds); if (bounds.polygon) out.bounds.polygon = bounds.polygon.map((p) => [p[0], -p[1]]); }
  if (spawn) out.spawn = { pos: [spawn.pos[0], spawn.pos[2], -spawn.pos[1]], yaw: -(spawn.yaw || 0) };
  return out;
}

// ───────────────────────────────────────────────────────────────── input

/**
 * Keyboard, mouse and touch for one driver. Listeners stay installed and act only while `enabled` is true.
 * Whichever device was used last steers: the mouse takes over when it moves, the keyboard when a key goes down.
 */
export function createRcInput(dom, { audio = null, onMute = null } = {}) {
  const input = { steer: 0, throttle: 0, lift: 0, boost: false };
  const keys = new Set();
  const P = { nx: 0, ny: 0, has: false, down: false, right: false, armed: false, ax: 0, ay: 0 };
  const T = { a: -1, ax: 0, ay: 0, adx: 0, ady: 0, b: -1, by: 0, bdy: 0 };
  let wheel = 0, on = false;
  const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyQ', 'PageUp', 'PageDown']);
  const gesture = () => { if (audio) audio.start(); };
  const clear = () => { keys.clear(); P.has = P.down = P.right = P.armed = false; T.a = T.b = -1; wheel = 0; };
  const norm = (e) => {
    const r = dom.getBoundingClientRect(), s = Math.min(r.width, r.height) * 0.42 || 1;
    P.nx = (e.clientX - (r.left + r.width / 2)) / s; P.ny = (e.clientY - (r.top + r.height / 2)) / s;
  };
  const L = [];
  const listen = (el, type, fn, o) => { el.addEventListener(type, fn, o); L.push([el, type, fn, o]); };
  listen(window, 'keydown', (e) => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS.has(e.code)) { keys.add(e.code); P.has = false; P.armed = false; e.preventDefault(); gesture(); }
    else if (e.code === 'KeyM' && !e.repeat && audio) { const m = audio.toggleMute(); if (onMute) onMute(m); }
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  listen(window, 'blur', clear);
  listen(window, 'pointermove', (e) => {
    if (!on) return;
    if (e.pointerType === 'touch') {
      if (e.pointerId === T.a) { T.adx = e.clientX - T.ax; T.ady = e.clientY - T.ay; } else if (e.pointerId === T.b) T.bdy = e.clientY - T.by;
      return;
    }
    norm(e);
    if (P.has) return;
    if (!P.armed) { P.armed = true; P.ax = e.clientX; P.ay = e.clientY; }           // a mouse that merely lies there does not steer
    else if (Math.hypot(e.clientX - P.ax, e.clientY - P.ay) > 6) P.has = true;
  }, true);
  listen(dom, 'pointerdown', (e) => {
    if (!on) return;
    gesture();
    if (e.pointerType === 'touch') {
      if (T.a < 0) { T.a = e.pointerId; T.ax = e.clientX; T.ay = e.clientY; T.adx = T.ady = 0; }
      else if (T.b < 0) { T.b = e.pointerId; T.by = e.clientY; T.bdy = 0; }
      return;
    }
    norm(e); P.has = true;
    if (e.button === 2) P.right = true; else P.down = true;
  });
  const up = (e) => {
    if (e.pointerType === 'touch') { if (e.pointerId === T.a) T.a = -1; else if (e.pointerId === T.b) T.b = -1; return; }
    if (e.button === 2) P.right = false; else P.down = false;
  };
  listen(window, 'pointerup', up); listen(window, 'pointercancel', up);
  listen(dom, 'pointerleave', (e) => { if (e.pointerType !== 'touch' && !P.down) { P.has = false; P.armed = false; } });
  listen(dom, 'contextmenu', (e) => { if (on) e.preventDefault(); });
  listen(dom, 'wheel', (e) => { if (!on) return; wheel = clamp(wheel - Math.sign(e.deltaY) * 0.7, -1, 1); e.preventDefault(); }, { passive: false });

  const has = (a, b, c, d) => keys.has(a) || keys.has(b) || (c !== undefined && keys.has(c)) || (d !== undefined && keys.has(d));
  const api = {
    input, keys,
    get enabled() { return on; },
    set enabled(v) { v = !!v; if (v !== on) { on = v; clear(); if (!v) { input.steer = input.throttle = input.lift = 0; input.boost = false; } } },
    /** Call once per frame; returns the (smoothed) sticks. */
    read(dt) {
      let x = 0, y = 0, lift = 0;
      if (on) {
        if (T.a >= 0) { x = T.adx / 70; y = T.ady / 70; } else if (P.has) { x = P.nx; y = P.ny; }
        const l = Math.hypot(x, y), dead = 0.1;
        if (l < dead) { x = 0; y = 0; } else { const k = Math.min(1, (l - dead) / (1 - dead)) / l; x *= k; y *= k; }
        if (has('ArrowLeft', 'KeyA')) x -= 1; if (has('ArrowRight', 'KeyD')) x += 1;
        if (has('ArrowUp', 'KeyW')) y -= 1; if (has('ArrowDown', 'KeyS')) y += 1;
        if (has('Space', 'KeyE', 'PageUp') || P.down) lift += 1;
        if (has('ShiftLeft', 'ShiftRight', 'KeyQ', 'PageDown') || P.right) lift -= 1;
        if (T.b >= 0) lift -= T.bdy / 70;
        lift += wheel; wheel *= Math.exp(-dt * 3); if (Math.abs(wheel) < 0.02) wheel = 0;
        input.boost = has('Space', 'ShiftLeft', 'ShiftRight') || P.down || T.b >= 0;
      }
      const k = Math.min(1, dt * 9);
      input.steer += (clamp(x, -1, 1) - input.steer) * k; input.throttle += (clamp(-y, -1, 1) - input.throttle) * k; input.lift += (clamp(lift, -1, 1) - input.lift) * Math.min(1, dt * 12);
      return input;
    },
    /** Test hook: hold the sticks as if by keyboard (steer, throttle, lift in -1 / 0 / 1). */
    hold(steer = 0, throttle = 0, lift = 0) {
      P.has = false; keys.clear();
      if (steer < 0) keys.add('KeyA'); if (steer > 0) keys.add('KeyD'); if (throttle > 0) keys.add('KeyW'); if (throttle < 0) keys.add('KeyS');
      if (lift > 0) keys.add('KeyE'); if (lift < 0) keys.add('KeyQ');
    },
    dispose() { for (const [el, type, fn, o] of L) el.removeEventListener(type, fn, o); L.length = 0; on = false; },
  };
  return api;
}

// ───────────────────────────────────────────────────────────────── sound

/**
 * Motor, rotor and water, all synthesised. Nothing sounds until start() (call it from a user gesture; createRcInput does).
 * update(vehicle) once per frame sets the pitch and level from vehicle.sound and plays a thud / splash for vehicle.hit.
 */
export function createRcAudio({ volume = 0.5 } = {}) {
  let ctx = null, master, o1, o2, mF, mG, lfo, chop, rG, wF, wG, noise, on = false, muted = false, lastHit = -1, sleep = 0;
  function ensure() {
    if (ctx) return ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(); return s; };
      // motor: two detuned oscillators through a low-pass
      mF = ctx.createBiquadFilter(); mF.type = 'lowpass'; mF.frequency.value = 900; mF.Q.value = 1.2;
      mG = ctx.createGain(); mG.gain.value = 0; mF.connect(mG); mG.connect(master);
      o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 90; o1.connect(mF); o1.start();
      o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 181; const o2g = ctx.createGain(); o2g.gain.value = 0.35; o2.connect(o2g); o2g.connect(mF); o2.start();
      // rotor: noise chopped at the blade rate
      const rF = ctx.createBiquadFilter(); rF.type = 'bandpass'; rF.frequency.value = 520; rF.Q.value = 0.7;
      chop = ctx.createGain(); chop.gain.value = 0.5; rG = ctx.createGain(); rG.gain.value = 0;
      src().connect(rF); rF.connect(chop); chop.connect(rG); rG.connect(master);
      lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 8; const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(chop.gain); lfo.start();
      // water / tyres: a hiss
      wF = ctx.createBiquadFilter(); wF.type = 'bandpass'; wF.frequency.value = 1500; wF.Q.value = 0.5;
      wG = ctx.createGain(); wG.gain.value = 0; src().connect(wF); wF.connect(wG); wG.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }
  const set = (p, v, tc = 0.06) => p.setTargetAtTime(v, ctx.currentTime, tc);
  function shot(kindOf, s) {
    if (!ctx || !on) return;
    const t = ctx.currentTime, k = clamp(s, 0.1, 1.5), n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise; n.loop = true;
    if (kindOf === 'splash') { f.type = 'bandpass'; f.frequency.setValueAtTime(1700, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.35); f.Q.value = 0.6; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28 * k, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); }
    else { f.type = 'lowpass'; f.frequency.value = 420; g.gain.setValueAtTime(0.5 * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12); og.gain.setValueAtTime(0.35 * k, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.14); o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.16); }
    n.connect(f); f.connect(g); g.connect(master); n.start(t); n.stop(t + 0.5);
  }
  return {
    /** From a user gesture. */
    start() {
      if (!ensure()) return false;
      clearTimeout(sleep);
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (!on) { on = true; set(master.gain, muted ? 0 : volume, 0.08); }
      return true;
    },
    stop() {
      if (!ctx || !on) return;
      on = false; set(master.gain, 0, 0.08); set(mG.gain, 0); set(rG.gain, 0); set(wG.gain, 0);
      clearTimeout(sleep); sleep = setTimeout(() => { if (!on && ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }, 600);
    },
    update(v) {
      if (!ctx || !on || !v) return;
      const s = v.sound, k = v.kind;
      if (k === 'heli') {
        set(o1.frequency, 130 + 330 * s.rotor); set(o2.frequency, (130 + 330 * s.rotor) * 2.01); set(mF.frequency, 700 + 900 * s.rotor); set(mG.gain, 0.03 * s.rotor);
        set(lfo.frequency, 5 + 19 * s.rotor); set(rG.gain, 0.42 * s.rotor * s.rotor * (0.8 + 0.4 * s.load)); set(wG.gain, 0);
      } else if (k === 'car') {
        const f = 70 + 400 * s.speed + 50 * s.load;
        set(o1.frequency, f); set(o2.frequency, f * 2.02); set(mF.frequency, 500 + 2400 * s.speed); set(mG.gain, (0.025 + 0.07 * s.load) * Math.min(1, s.speed * 8 + s.load));
        set(rG.gain, 0); set(wF.frequency, 800); set(wG.gain, 0.05 * s.speed);
      } else {
        const f = 52 + 130 * s.load + 80 * s.speed;
        set(o1.frequency, f); set(o2.frequency, f * 1.5); set(mF.frequency, 380 + 900 * s.load); set(mG.gain, (0.03 + 0.08 * s.load) * Math.min(1, s.speed * 4 + s.load));
        set(rG.gain, 0); set(wF.frequency, 1500); set(wG.gain, 0.2 * s.speed);
      }
      if (v.hit > 0.15 && ctx.currentTime - lastHit > 0.14) { lastHit = ctx.currentTime; shot(k === 'boat' ? 'splash' : 'bump', v.hit); }
    },
    bump(s = 0.6) { shot('bump', s); },
    splash(s = 0.6) { shot('splash', s); },
    toggleMute() { muted = !muted; if (ctx && on) set(master.gain, muted ? 0 : volume, 0.03); return muted; },
    get muted() { return muted; },
    get running() { return !!ctx && on && ctx.state === 'running'; },
    dispose() { clearTimeout(sleep); on = false; if (ctx) { ctx.close().catch(() => {}); ctx = null; } },
  };
}
