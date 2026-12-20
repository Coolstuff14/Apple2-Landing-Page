// Light peg board: the backlit toy on the rug (blender/feat_pegboard.py -> meta.pegboard). The case, the screen with its
// holes, the tray of spare pegs and the button are baked; the pegs in the screen are drawn here, one InstancedMesh.
// Click the toy and the camera sits over it: pick a colour from the tray, click or drag across the holes to push pegs
// in, click a peg to pull it out, press the button for the bulb. The picture is kept in localStorage.
//   - no baked light for the bulb (all eight layers are taken): lit pegs are emissive, with an additive halo on the
//     screen around each one and a pin-point of light in the empty holes
//   - everything additive leaves the canvas alpha alone (the CRT is a hole in the canvas), opaque parts write alpha 1
const KEY = 'room1998.pegboard';
const LETTERS = 'ROYGBVPW';            // red orange yellow green blue violet pink white = the tray's wells, left to right
// The picture the toy starts with (odd rows sit half a hole to the right, like the real screens): a sailing boat.
const PICTURE = [
  '........................',
  '........................',
  '........................',
  '..................YYY...',
  '..........G.......YYYY..',
  '.........OGW......YYY...',
  '........OOGWW...........',
  '.......OOOGWWW..........',
  '......OOOOGWWWW.........',
  '.....OOOOOGWWWWW........',
  '....OOOOOOGWWWWWW.......',
  '..........G.............',
  '..RRRRRRRRRRRRRRRRRRR...',
  '...RRRRRRRRRRRRRRRRR....',
  '....RRRRRRRRRRRRRRR.....',
  'BB...BBB...BBB...BBB...B',
  '..BBB...BBB...BBB...BBB.',
  '........................',
];

export default {
  id: 'pegboard',
  needs: (meta) => !!meta.pegboard?.grid,
  items: {
    pegboard: { label: 'Light peg board', mode: 'instant', verb: 'Click to make a picture' },
    peg_tray: { label: 'Spare pegs', mode: 'instant', verb: 'Click to make a picture' },
    peg_switch: { label: 'Peg board bulb', mode: 'instant', verb: 'Click to switch' },
  },
  create(ctx) {
    const { THREE, scene, camera, canvas, meta, b2t } = ctx;
    const PB = meta.pegboard, G = PB.grid, COLS = G.cols, ROWS = G.rows, N = COLS * ROWS, NC = PB.colors.length;
    const PITCH = G.pitch, RP = G.row_pitch;
    const colors = PB.colors.map((c) => new THREE.Color(c.hex)), names = PB.colors.map((c) => c.name);
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const clamp = THREE.MathUtils.clamp;
    const tap = matchMedia('(pointer: coarse)').matches ? 'tap' : 'click';

    // ---- the screen's frame (three.js coordinates): hole (c, r) = O + DU * (c + half on odd rows) + DV * r
    const O = b2t(G.origin), DU = b2t(G.du), DV = b2t(G.dv), NRM = b2t(PB.board.n).normalize();
    const UH = DU.clone().normalize(), VH = DV.clone().normalize();          // along a row, down the rows
    const LIFT = 0.004;                                                      // pointing is done halfway up the peg heads
    const PO = O.clone().addScaledVector(NRM, LIFT);
    const holePos = (i, out) => { const r = (i / COLS) | 0, c = i - r * COLS; return out.copy(O).addScaledVector(DU, c + 0.5 * (r & 1)).addScaledVector(DV, r); };
    const corners = PB.board.corners.map(b2t);                               // bottom-left, bottom-right, top-right, top-left
    const bx = (p) => p.clone().sub(O).dot(UH), by = (p) => p.clone().sub(O).dot(VH);
    const BX0 = bx(corners[3]), BX1 = bx(corners[1]), BY0 = by(corners[3]), BY1 = by(corners[1]);
    const wells = PB.tray.wells.map(b2t), TC = b2t(PB.tray.center), TU = b2t(PB.tray.u), TV = b2t(PB.tray.v), TW = PB.tray.w, TD = PB.tray.d;
    const SW = b2t(PB.switch);

    // ---- state: which colour sits in which hole (-1 = empty), the bulb, the colour in hand
    const cells = new Int8Array(N).fill(-1);
    let on = true, sel = 0, level = 1, close = 0, active = false, dirty = true, hot = false, stroke = null, label = null, defaultCount = 0;
    function fromPicture() {
      cells.fill(-1);
      const c0 = Math.floor((COLS - PICTURE[0].length) / 2), r0 = Math.floor((ROWS - PICTURE.length) / 2);
      PICTURE.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          const k = LETTERS.indexOf(row[c]), cc = c + c0, rr = r + r0;
          if (k >= 0 && k < NC && cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS) cells[rr * COLS + cc] = k;
        }
      });
      dirty = true;
    }
    const countPegs = () => { let n = 0; for (let i = 0; i < N; i++) if (cells[i] >= 0) n++; return n; };
    const encode = () => { let s = ''; for (let i = 0; i < N; i++) s += cells[i] < 0 ? '.' : String.fromCharCode(48 + cells[i]); return s; };
    function load() {
      fromPicture(); defaultCount = countPegs();
      try {
        const d = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (d && d.cols === COLS && d.rows === ROWS && typeof d.cells === 'string' && d.cells.length === N) {      // a picture from another grid is dropped
          for (let i = 0; i < N; i++) { const k = d.cells.charCodeAt(i) - 48; cells[i] = k >= 0 && k < NC ? k : -1; }
          on = d.on !== false;
          if (d.sel >= 0 && d.sel < NC) sel = d.sel | 0;
        }
      } catch (e) { /* storage unavailable or damaged: the default picture */ }
      level = on ? 1 : 0;
    }
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify({ v: 1, cols: COLS, rows: ROWS, on, sel, cells: encode() })); } catch (e) { /* this visit only */ }
    }

    // ---- pegs: a dull translucent plastic by the room's ambient light, plus their own glow once the bulb is on
    const uLight = ctx.shared?.uProxyLight ? ctx.shared.uProxyLight : ctx.proxyMaterial({}).uniforms.uLight;
    const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };      // adds colour, leaves the canvas alpha as it is
    const INST = /* glsl */`
      #ifdef USE_INSTANCING
        mat4 im = modelMatrix * instanceMatrix;
      #else
        mat4 im = modelMatrix;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #else
        vC = uColor;
      #endif`;
    const pegMaterial = (glow) => new THREE.ShaderMaterial({
      uniforms: { uLight, uOn: { value: glow }, uColor: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */`uniform vec3 uColor; varying vec3 vN; varying vec3 vP; varying vec3 vC;
        void main() { ${INST}
          vec4 wp = im * vec4(position, 1.0); vP = wp.xyz; vN = normalize(mat3(im) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: /* glsl */`precision highp float; uniform vec3 uLight; uniform float uOn; varying vec3 vN; varying vec3 vP; varying vec3 vC;
        void main() {
          vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
          if (dot(N, V) < 0.0) N = -N;
          float ndv = dot(N, V);
          // unlit: the toy sits on the floor, well below the lamp the room's ambient colour is measured by
          vec3 L = normalize(vec3(-0.3, 0.85, 0.45));
          float dif = clamp(dot(N, L), 0.0, 1.0);
          vec3 dull = vC * (uLight * (0.05 + 0.26 * dif * sqrt(dif)) + 0.003) + uLight * 0.22 * pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 48.0);
          gl_FragColor = vec4(dull, 1.0);
          #include <tonemapping_fragment>
          // lit from behind, the peg is a light pipe: brightest where you look straight down it
          vec3 glow = vC * (0.32 + 0.9 * ndv * ndv) + vec3(0.40) * pow(ndv, 6.0);
          gl_FragColor.rgb = min(gl_FragColor.rgb + glow * uOn, vec3(1.0));
          #include <colorspace_fragment>
        }`,
      side: THREE.DoubleSide,
    });
    const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 10);
    const HEAD = PB.peg.head, STEM = PB.peg.r;
    const HEAD_PTS = [[HEAD * 0.96, 0], [HEAD, 0.0030], [HEAD * 0.86, 0.0058], [HEAD * 0.56, 0.0074], [0, 0.0080]];      // what stands proud of the screen
    const pegMat = pegMaterial(1), heldMat = pegMaterial(0.45);
    const pegs = new THREE.InstancedMesh(lathe(HEAD_PTS), pegMat, N);
    pegs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pegs.setColorAt(0, colors[0]); pegs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    pegs.boundingSphere = new THREE.Sphere(b2t(PB.board.center), 0.3);
    // the halo: a soft disc lying on the screen around every lit peg (shares the pegs' instance buffers)
    const haloMat = new THREE.ShaderMaterial({
      ...ADD, uniforms: { uI: { value: 0 }, uSize: { value: PITCH * 3.2 }, uColor: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */`uniform vec3 uColor; uniform float uSize; varying vec2 vUv; varying vec3 vC;
        void main() { ${INST}
          vUv = uv; gl_Position = projectionMatrix * viewMatrix * (im * vec4(position.x * uSize, 0.0007, position.z * uSize, 1.0)); }`,
      fragmentShader: /* glsl */`precision highp float; uniform float uI; varying vec2 vUv; varying vec3 vC;
        void main() {
          float a = max(0.0, 1.0 - length(vUv - 0.5) * 2.0);
          gl_FragColor = vec4(vC * a * a * uI, 0.0);
          #include <colorspace_fragment>
        }`,
    });
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), haloMat, N);
    halo.instanceMatrix = pegs.instanceMatrix; halo.instanceColor = pegs.instanceColor; halo.boundingSphere = pegs.boundingSphere;
    // the empty holes: a pin-point of the bulb's light in each (and a faint grey one to aim at while you sit over a dark board)
    const leakGeo = new THREE.BufferGeometry();
    leakGeo.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((p) => p.clone().addScaledVector(NRM, 0.0004).toArray()), 3));
    leakGeo.setAttribute('bc', new THREE.Float32BufferAttribute(corners.flatMap((p) => [bx(p), by(p)]), 2));
    leakGeo.setIndex([0, 1, 2, 0, 2, 3]);
    const leakMat = new THREE.ShaderMaterial({
      ...ADD, uniforms: { uColor: { value: new THREE.Color(0, 0, 0) }, uGrid: { value: new THREE.Vector4(PITCH, RP, COLS, ROWS) }, uR: { value: 0.0021 } },
      vertexShader: /* glsl */`attribute vec2 bc; varying vec2 vB; void main() { vB = bc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`precision highp float; uniform vec3 uColor; uniform vec4 uGrid; uniform float uR; varying vec2 vB;
        void main() {
          float r = clamp(floor(vB.y / uGrid.y + 0.5), 0.0, uGrid.w - 1.0), ox = 0.5 * uGrid.x * mod(r, 2.0);
          float c = clamp(floor((vB.x - ox) / uGrid.x + 0.5), 0.0, uGrid.z - 1.0);
          float d = length(vB - vec2(c * uGrid.x + ox, r * uGrid.y)), w = max(fwidth(d), 1e-6);
          float a = (1.0 - smoothstep(uR - w, uR + w, d)) * clamp(uR / (w * 1.5), 0.0, 1.0);      // fades out once a hole is smaller than a pixel
          gl_FragColor = vec4(uColor * a, 0.0);
          #include <colorspace_fragment>
        }`,
    });
    const leak = new THREE.Mesh(leakGeo, leakMat);
    // the peg in your hand: waits over the well of the chosen colour, hovers over the hole it would go into
    const held = new THREE.Mesh(lathe([[0, -0.0146], [STEM, -0.0138], [STEM * 1.15, -0.0004], ...HEAD_PTS]), heldMat);
    held.visible = false;
    scene.add(pegs, halo, leak, held);

    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), NRM), ONE = new THREE.Vector3(1, 1, 1);
    const m4 = new THREE.Matrix4(), p3 = new THREE.Vector3(), v3 = new THREE.Vector3();
    function rebuild() {
      let k = 0;
      for (let i = 0; i < N; i++) {
        if (cells[i] < 0) continue;
        m4.compose(holePos(i, p3), quat, ONE); pegs.setMatrixAt(k, m4); pegs.setColorAt(k, colors[cells[i]]); k++;
      }
      pegs.count = halo.count = k; pegs.visible = halo.visible = k > 0;
      pegs.instanceMatrix.needsUpdate = true; pegs.instanceColor.needsUpdate = true; dirty = false;
    }
    function parkHeld() { held.position.copy(wells[sel]); held.position.y += 0.026; held.quaternion.identity(); heldMat.uniforms.uColor.value.copy(colors[sel]); }
    function select(i) { sel = clamp(i | 0, 0, NC - 1); parkHeld(); save(); }
    function toggle() { on = !on; save(); }

    // ---- the seat over the board: along the screen's normal, tipped up a little so the tray shows, as close as the toy fits
    const view = { pos: new THREE.Vector3(), target: new THREE.Vector3(), aspect: 0, fov: 0 };
    const dirV = NRM.clone().multiplyScalar(Math.cos(0.24)).addScaledVector(VH, -Math.sin(0.24)).normalize();      // from the toy towards the camera
    const fwd = dirV.clone().negate(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), cup = new THREE.Vector3().crossVectors(right, fwd);
    const fitPts = [...corners.map((p, i) => p.clone().addScaledVector(UH, i === 0 || i === 3 ? -0.022 : 0.022)), SW.clone(),
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => TC.clone().addScaledVector(TU, a * (TW / 2 + 0.004)).addScaledVector(TV, b * (TD / 2 + 0.004)))];
    function computeView() {
      const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), th = tv * camera.aspect;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of fitPts) { const x = p.dot(right), y = p.dot(cup); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const base = corners[0];
      view.target.copy(base).addScaledVector(right, (x0 + x1) / 2 - base.dot(right)).addScaledVector(cup, (y0 + y1) / 2 - base.dot(cup));
      let d = 0.3;
      for (const p of fitPts) {
        v3.subVectors(p, view.target);
        const z = v3.dot(fwd), x = Math.abs(v3.dot(right)), y = Math.abs(v3.dot(cup));
        d = Math.max(d, x / (th * 0.9) - z, y / (tv * 0.8) - z);
      }
      view.pos.copy(view.target).addScaledVector(dirV, d); view.aspect = camera.aspect; view.fov = camera.fov;
    }
    const MODE = {
      id: 'pegboard', backLabel: 'Back to the room',
      update() {
        if (camera.aspect !== view.aspect || camera.fov !== view.fov) computeView();      // the window changed shape
        camera.position.copy(view.pos); camera.up.set(0, 1, 0); camera.lookAt(view.target);
        canvas.style.cursor = hot ? 'pointer' : 'default';
      },
      requestExit() { leave(); },
    };
    // labels inside the mode. On a narrow screen the room's label flips to the left of the pointer and off the screen: keep it right of it
    function sayAt(x, y, name, text, hint, ms) {
      ctx.ptr.x = window.innerWidth < 500 ? Math.min(x, window.innerWidth - 251) : x; ctx.ptr.y = y;
      ctx.say(name, text, hint, 'pegboard', ms);
    }
    function hintSpot() {            // beside the toy (wide windows) or under its tray (tall ones): never over the screen
      camera.updateMatrixWorld();
      const wide = camera.aspect > 1;
      if (wide) v3.copy(corners[3]).addScaledVector(UH, -0.03).project(camera); else v3.copy(TC).addScaledVector(TV, -(TD / 2 + 0.012)).project(camera);
      const x = (v3.x + 1) / 2 * window.innerWidth, y = (1 - v3.y) / 2 * window.innerHeight;
      return wide ? [Math.max(8, x - 250), y + 30] : [Math.max(8, x - 122), y + 4];
    }
    function enter(colour = -1) {
      if (active || !ctx.modes.enter(MODE)) return false;
      active = true; stroke = null; hot = false;
      if (colour >= 0) sel = clamp(colour | 0, 0, NC - 1);
      parkHeld(); held.visible = true; computeView();
      ctx.flyTo({ pos: view.pos.clone(), target: view.target.clone() }, 900, () => {
        if (active) { const at = hintSpot(); sayAt(at[0], at[1], 'Light peg board', `Pick a colour from the tray, then ${tap} or drag across the holes.`, `${cap(tap)} a peg to pull it out · the red button is the bulb`, 7000); }
      });
      return true;
    }
    function leave() {
      if (!active) return;
      active = false; stroke = null; hot = false; held.visible = false; canvas.style.cursor = '';      // (every change was saved when it was made)
      ctx.modes.leave({ fly: 900 });
    }

    // ---- pointing, inside the mode: the screen's plane, the tray's rim, the button
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), bp = new THREE.Vector2(), hit = { kind: '', i: -1 }, downAt = [0, 0];
    const live = () => active && ctx.modes.active === MODE && !ctx.tween;
    const setRay = (x, y) => { ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray; };
    function boardPoint(r, out) {
      const dn = r.direction.dot(NRM);
      if (dn > -1e-4) return false;
      const t = v3.subVectors(PO, r.origin).dot(NRM) / dn;
      if (t <= 0) return false;
      v3.copy(r.direction).multiplyScalar(t).add(r.origin).sub(PO); out.set(v3.dot(UH), v3.dot(VH));
      return true;
    }
    function holeAt(x, y) {          // nearest hole, if the point is close enough to one
      let best = -1, bd = (PITCH * 0.62) ** 2;
      const r0 = Math.floor(y / RP);
      for (let r = r0; r <= r0 + 1; r++) {
        if (r < 0 || r >= ROWS) continue;
        const ox = (r & 1) * PITCH * 0.5, c = Math.round((x - ox) / PITCH);
        if (c < 0 || c >= COLS) continue;
        const dx = x - (c * PITCH + ox), dy = y - r * RP, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = r * COLS + c; }
      }
      return best;
    }
    const wellAt = (p) => { v3.copy(p).sub(TC); return clamp(Math.floor((v3.dot(TU) + TW / 2) / (TW / NC)), 0, NC - 1); };
    function probe(x, y) {
      const r = setRay(x, y); hit.kind = ''; hit.i = -1;
      if (boardPoint(r, bp) && bp.x > BX0 && bp.x < BX1 && bp.y > BY0 && bp.y < BY1) { hit.kind = 'board'; hit.i = holeAt(bp.x, bp.y); return hit; }
      v3.subVectors(SW, r.origin);
      const along = v3.dot(r.direction);
      if (along > 0 && v3.lengthSq() - along * along < 0.022 * 0.022) { hit.kind = 'switch'; return hit; }
      if (r.direction.y < -1e-4) {
        const t = (TC.y - r.origin.y) / r.direction.y;
        v3.copy(r.direction).multiplyScalar(t).add(r.origin).sub(TC);
        const tx = v3.dot(TU), ty = v3.dot(TV);
        if (Math.abs(tx) < TW / 2 + 0.006 && Math.abs(ty) < TD / 2 + 0.01) { hit.kind = 'well'; hit.i = clamp(Math.floor((tx + TW / 2) / (TW / NC)), 0, NC - 1); }
      }
      return hit;
    }
    function apply(i) {              // one hole under the stroke: push the chosen colour in, or pull out what is there
      if (i < 0) return;
      const want = stroke.erase ? -1 : sel;
      if (cells[i] !== want) { cells[i] = want; dirty = true; stroke.n++; }
    }
    canvas.addEventListener('pointerdown', (e) => {
      if (!live() || stroke || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const h = probe(e.clientX, e.clientY);
      label = null; downAt[0] = e.clientX; downAt[1] = e.clientY;
      if (h.kind === 'board') {
        stroke = { id: e.pointerId, erase: h.i >= 0 && cells[h.i] >= 0, x: bp.x, y: bp.y, n: 0 };
        apply(h.i); parkHeld();
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
      } else if (h.kind === 'well') { select(h.i); label = [`${cap(names[sel])} pegs`, '', `${cap(tap)} or drag across the holes`]; }
      else if (h.kind === 'switch') { toggle(); label = ['Light peg board', on ? 'The bulb is on.' : 'The bulb is off.', '']; }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!live()) return;
      if (stroke) {
        if (e.pointerId !== stroke.id || !boardPoint(setRay(e.clientX, e.clientY), bp)) return;
        // walk the path since the last event, so a fast drag does not skip holes
        const dx = bp.x - stroke.x, dy = bp.y - stroke.y, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (PITCH * 0.33)));
        for (let s = 1; s <= steps; s++) apply(holeAt(stroke.x + dx * s / steps, stroke.y + dy * s / steps));
        stroke.x = bp.x; stroke.y = bp.y;
      } else if (e.pointerType === 'mouse') {
        const h = probe(e.clientX, e.clientY);
        hot = h.kind === 'switch' || h.kind === 'well' || (h.kind === 'board' && h.i >= 0);
        if (h.kind === 'board' && h.i >= 0 && cells[h.i] < 0) { holePos(h.i, held.position).addScaledVector(NRM, 0.016); held.quaternion.copy(quat); } else parkHeld();
      }
    });
    const endStroke = (e) => {
      if (stroke && e.pointerId === stroke.id) { const changed = stroke.n > 0; stroke = null; if (changed) save(); }
      if (label && live()) { sayAt(downAt[0], downAt[1], label[0], label[1], label[2], 2600); label = null; }      // after the room's own pointerdown handler, which hides the label
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
    window.addEventListener('blur', () => { if (stroke) { const changed = stroke.n > 0; stroke = null; if (changed) save(); } });

    load(); rebuild(); parkHeld();
    const WARM = new THREE.Color(1.0, 0.82, 0.55), GREY = new THREE.Color(0.5, 0.5, 0.55);
    const bulb = () => (on ? 'on' : 'off');
    const busy = () => level !== (on ? 1 : 0) || close !== (active ? 1 : 0);      // only while the bulb fades or the hole lights settle
    return {
      RUN: {
        pegboard: () => { enter(); },
        peg_tray: (h) => { enter(h && h.point ? wellAt(h.point) : -1); },
        peg_switch: () => { toggle(); ctx.say('Light peg board', on ? 'The bulb is on.' : 'The bulb is off.', 'Click to switch', 'peg_switch', 2600); },
      },
      DESCRIBE: {
        pegboard: () => ({ name: 'Light peg board', text: `Coloured pegs in a black screen with a bulb behind it. The bulb is ${bulb()}.`, hint: 'Click to make a picture' }),
        peg_tray: () => ({ name: 'Spare pegs', text: 'Eight colours, sorted for once.', hint: 'Click to make a picture' }),
        peg_switch: () => ({ name: `Peg board bulb — ${bulb()}`, text: '', hint: 'Click to switch' }),
      },
      update(dt) {
        if (dirty) rebuild();
        const t = on ? 1 : 0, c = active ? 1 : 0, cut = ctx.still || ctx.reduceMotion;
        if (level !== t) level = cut ? t : (t > level ? Math.min(t, level + dt / 0.2) : Math.max(t, level - dt / 0.3));
        if (close !== c) close = cut ? c : (c > close ? Math.min(c, close + dt / 0.6) : Math.max(c, close - dt / 0.6));
        pegMat.uniforms.uOn.value = level; haloMat.uniforms.uI.value = 0.06 * level;
        const kw = level * (0.022 + 0.05 * close), kg = (1 - level) * 0.07 * close;
        leakMat.uniforms.uColor.value.setRGB(WARM.r * kw + GREY.r * kg, WARM.g * kw + GREY.g * kg, WARM.b * kw + GREY.b * kg);
        leak.visible = level > 0 || close > 0;
      },
      busy,
      test: {
        get busy() { return busy(); },
        cols: COLS, rows: ROWS, colors: names, view,
        get on() { return on; }, get glow() { return level; }, get count() { return countPegs(); }, get drawn() { return pegs.count; }, get defaultCount() { return defaultCount; },
        get sel() { return sel; }, get active() { return active; }, get cells() { return encode(); },
        at: (c, r) => cells[r * COLS + c],
        hole: (c, r) => { holePos(r * COLS + c, p3).addScaledVector(NRM, LIFT); return [p3.x, -p3.z, p3.y]; },      // Blender coordinates, for the driver's project()
        well: (i) => PB.tray.wells[i], button: PB.switch,
        enter, leave, toggle, select,
        clear() { cells.fill(-1); dirty = true; save(); }, reset() { fromPicture(); save(); },
      },
    };
  },
};
