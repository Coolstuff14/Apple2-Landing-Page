// roomkit: the generic viewer for a baked room (docs/contracts.md section 5). The bedroom has its own viewer
// (main.js); every other room is  a bake  +  a page  +  site/src/rooms/<id>.js  on top of this file.
//
// ---------------------------------------------------------------------------------------------------------------
// HOW TO ADD A ROOM  (<id> = living, pool ...)
//
// 1. Bake.   blender/room_<id>.py (copy blender/room_demo.py), then
//              tools/draft.sh <id> scene=room_<id> quality=draft        -> site/assets_<id>/   (drafts)
//              tools/publish_room.sh <id> build/drafts/<id>             -> site/assets/<id>/   (what the page loads by default)
//            `npm run pack` then packs every site/assets/<id>/ that has lightmaps.json + room.glb into dist/.
//
// 2. Page.   site/<id>.html = a copy of site/dev/room.template.html with ROOM_ID replaced (three places) and your own
//            title / description / loader text. Keep every element id of the template: the kit, the stylesheet and
//            portable features (the train fades #fade) use them. Extra CSS goes in your own file, not styles.css.
//
// 3. Module. site/src/rooms/<id>.js default-exports the room's definition (reference: rooms/demo.js):
//
//      export default {
//        id: 'living',                         // room id: assets come from ./assets/<id>/ unless ?assets=<folder>
//        items: {                              // every item key of meta.items gets a label; same fields as the bedroom's items.js
//          sofa:  { label: 'Sofa', text: 'Three seats.', mode: 'hover' },             // description only
//          lamp:  { label: 'Floor lamp', mode: 'instant', verb: 'Click to switch' },   // acts on the first click (RUN)
//          shelf: { label: 'Shelf', text: '...', hint: 'Click again to ...' },         // default = examine: 1st click walks up, 2nd runs ACT
//        },                                    //   also: nohl (no hover lift), far, spread, perSub, view: '<other key>', silent, nopick (fx only)
//        lights: {                             // switchable lights -> light layers. Layers nobody claims stay on in meta.lights colour.
//          lamp: { layers: ['lamp'], color: [1, .74, .45], gain: 0.8, on: true, item: 'lamp' },
//          tv:   { layers: ['tv'], gain: 0.5, on: false },      // .color is a THREE.Color you may change every frame (+ ctx.lightsDirty())
//        },                                    //   on: true | false | 0..1;  item: key(s) whose click toggles it (no code needed);  proxy: weight in the ambient colour of unbaked things
//        tint(tints, { time, state, level }) {},                // optional: last word on the layer colours whenever lights are recomposited (no allocations)
//        fx: { fx_bulb: { light: 'lamp', intensity: 30, off: 0.02 } },   // unbaked meshes: emissive strength follows a light (also: color: 0xffd9a0). Unlisted fx_ meshes glow as exported.
//        exposure: 1.1, autoExposure({ level }) { return 1; },  // tone-mapping exposure and an optional multiplier (e.g. brighter when the lights are off)
//        camera: { dist: [0.4, 3.3], polar: [0.6, 1.95], azimuth: [-Infinity, Infinity] },   // orbit limits (defaults shown; meta.bounds may carry the same keys)
//        loading: 'Loading the living room…',
//        features: ['train', tvFeature],       // portable plug-ins: names in site/src/features/, or feature objects. ?features=a,b / ?nofeatures filter these.
//        setup(ctx) { return { RUN, ACT, DESCRIBE, update, pick, hover, busy, test }; },   // the room's own code: same shape as a feature's create(), always runs
//      };
//
//    Features and setup() get `ctx`. Everything marked ★ in docs/contracts.md section 1 is here with the same meaning, so a
//    feature file runs unchanged in the bedroom and in a kit room:
//      THREE scene camera canvas renderer meta ASSETS texLoader Q b2t reduceMotion still · say unsay hideTip · flyTo home
//      clampPos viewFor · modes · bus · items{get,add} RUN ACT DESCRIBE · pickAt project ptr · proxyMaterial emissiveMaterial ·
//      tints lightsDirty
//    Kit rooms add (not portable to the bedroom): room (id), state, setLight(name, on|level), lights, levels, fx, matByName,
//    shared, controls, gltfLoader, envTexture(roughness), setAtlasVisible(key, on), examine(key, sub), mode, examined, tween.
//    bus events from the kit: 'light' { name, on, level }.
//
//    fx materials: an fx_ mesh keeps an emissive stand-in unless you give it a material (ctx.fx.fx_tv.material = ...). A screen
//    is a CanvasTexture on such a mesh; there is no CSS3D layer and no desktop OS here, and the canvas is opaque.
//    Assets: load bake files through ctx.texLoader / ctx.gltfLoader (ctx.ASSETS + 'file'): they add this room's own cache
//    fingerprint (from its meta.json + lightmaps.json). Bake-independent files: './static/...'.
//
// 4. What the kit reads from meta.json (Blender coordinates; see blender/room_demo.py for each):
//      room {w,d,h} · lights · camera {pos, forward, hfov_deg, focus?} · pano {pos} · bounds {lo, hi, target?, above?, avoid?,
//      dist?, polar?, azimuth?, far?} · items · fx_items · views? {key: {pos, target}} (or hotspots [{id, view}]) · env_box? {lo, hi}
//
// Page query:  ?assets=<folder>  ?still  ?cam=x,y,z,tx,ty,tz (Blender coords)  ?features=a,b  ?nofeatures  ?fps=N (idle rate, 0 = off)
//              ?<light>=0|1|0.5  ?g<light>=<gain>  ?exposure=  ?tm=aces|agx|neutral|reinhard  ?lm=1 (lightmap only)  ?nofloat=1
// Train arrivals:  <page>?arrive=train&from=<room id>  — the kit passes the query through as ctx.Q and does nothing else; the
//              train feature (features/train.js) reads it and starts in ride mode at the portal that leads to <from>.
//              Pages: bedroom = index.html, living = living.html, pool = pool.html.
// Tests:       window.__room (frames, camera, controls, meta, project, probe, items, examine, mode, feat, modes, bus, state,
//              setLight, lights, tints, ctx, pixel(x, y), busy, why = what kept the last frame at full rate, composites ...)
//              and document.body.dataset.ready = '1' after the third frame, as in the bedroom.
//              PAGE=<id>.html ASSETS=assets_<id> node tools/drive.mjs <out> <scenario>      (the kit's own: `roomkit`, see tools/scenarios/roomkit.mjs)
// Performance: 30 fps when idle, 10 unfocused, display rate while `busy`. Lightmaps are recomposited (every atlas + the
//              reflection panoramas) only after setLight / ctx.lightsDirty(): throttle animated lights (a TV) to ~10 Hz.
//              ctx.lightsDirty() alone does not raise the frame rate; return true from busy() only for what the visitor started.
// ---------------------------------------------------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LayerCompositor, loadLayerTexture } from './lighting.js';
import { makeBakedMaterial, makeEmissiveMaterial, makeProxyMaterial } from './materials.js';

export const b2t = (v) => new THREE.Vector3(v[0], v[2], -v[1]);      // Blender (Z up) -> three.js (Y up)
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// materials.js switches the bedroom's vertex animations on by material name / atlas letter; a kit room has none of them
const BEDROOM_DEFINES = ['KEYS', 'MOUSE', 'SWAY', 'GLOBE', 'RAISE', 'GROW', 'WILT', 'FOLIAGE', 'HIDE_SUB', 'TANK', 'TANK_DETAIL'];
const RESERVED = new Set(['room', 'assets', 'cam', 'still', 'features', 'nofeatures', 'fps', 'exposure', 'tm', 'lm', 'nofloat', 'arrive', 'from']);

/** The page's standard elements (site/dev/room.template.html); anything a page left out is created. */
function dom() {
  const $ = (s) => document.querySelector(s);
  const make = (html, parent = document.body) => { const t = document.createElement('template'); t.innerHTML = html; const el = t.content.firstElementChild; parent.appendChild(el); return el; };
  const stage = $('#stage') || make('<div id="stage"></div>');
  const canvas = $('#gl') || make('<canvas id="gl"></canvas>', stage);
  if (!$('#grain')) make('<div id="grain" aria-hidden="true"></div>', stage);
  if (!$('#fade')) make('<div id="fade" aria-hidden="true"></div>', stage);
  const tip = $('#tip') || make('<div id="tip" role="tooltip" hidden><b></b><span></span><i></i></div>');
  const reset = $('#btn-reset') || make('<button type="button" id="btn-reset">Reset view</button>');
  const back = $('#btn-back') || make('<button type="button" id="btn-back" hidden>← Back <kbd>Esc</kbd></button>');
  const loader = $('#loader') || make('<div id="loader" role="status" aria-live="polite"><div class="box"><div class="name"></div><div class="sub"></div><div class="bar"><i id="bar"></i></div><div class="msg" id="msg"></div></div></div>');
  return { canvas, tip, reset, back, loader, bar: $('#bar'), msg: $('#msg'), title: $('#title'), hint: $('#hint') };
}

/** Start a room. Resolves to the room's API (also window.__room), or null after showing the error in the loader. */
export async function createRoom(cfg) {
  const ui = dom();
  try { return await boot(cfg, ui); } catch (err) {
    console.error(err);
    ui.loader.classList.remove('done'); ui.loader.classList.add('error');
    ui.msg.textContent = `Could not start: ${err.message || err}`;
    return null;
  }
}

async function boot(cfg, ui) {
  if (!cfg || !/^[\w-]+$/.test(cfg.id || '')) throw new Error('createRoom needs { id }');
  const Q = new URLSearchParams(location.search);
  const still = Q.has('still'), reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches, instant = still || reduceMotion;
  const num = (k, d) => (Q.has(k) && Number.isFinite(parseFloat(Q.get(k))) ? parseFloat(Q.get(k)) : d);
  const { canvas, tip, loader: loaderEl, bar: barEl, msg: msgEl, back: backBtn } = ui;
  document.body.dataset.room = cfg.id;
  if (ui.hint && matchMedia('(pointer: coarse)').matches) ui.hint.textContent = 'Drag to look around · pinch to move closer · tap things';
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) window.addEventListener(ev, () => ui.title?.classList.add('used'), { once: true, passive: true, capture: true });
  if (still) loaderEl.style.transition = 'none';
  const progress = (f, msg) => { if (barEl) barEl.style.width = `${Math.round(f * 100)}%`; if (msg && msgEl) msgEl.textContent = msg; };
  const loadingText = cfg.loading || 'Loading the room…';
  progress(0.03, loadingText);

  // ------------------------------------------------------------------ this room's files
  // room.glb, meta.json and the lightmaps come from one bake and the host caches assets/** for a day: the two small
  // JSON files are always revalidated and every other URL in this room's folder carries a fingerprint of them. The
  // fingerprint lives in this room's own LoadingManager (not THREE.DefaultLoadingManager, which the bedroom uses and
  // whose prefix './assets/' would also match './assets/<id>/').
  const folder = /^[\w-]+$/.test(Q.get('assets') || '') ? Q.get('assets') : (cfg.assets || `assets/${cfg.id}`);
  const ASSETS = `./${folder.replace(/^\.?\/+|\/+$/g, '')}/`;
  const [metaTxt, lmTxt] = await Promise.all(['meta.json', 'lightmaps.json'].map((f) => fetch(ASSETS + f, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`${ASSETS}${f}: HTTP ${r.status}`); return r.text(); })));
  const meta = JSON.parse(metaTxt), lmInfo = JSON.parse(lmTxt);
  let fp = 2166136261;
  for (const t of [metaTxt, lmTxt]) for (let i = 0; i < t.length; i++) fp = Math.imul(fp ^ t.charCodeAt(i), 16777619);
  const BAKE = (fp >>> 0).toString(36);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => (url.startsWith(ASSETS) && !url.includes('?') ? `${url}?v=${BAKE}` : url));
  const LAYERS = lmInfo.layers;
  const bus = { subs: {}, on(type, cb) { (this.subs[type] ||= []).push(cb); }, emit(type, data) { for (const cb of this.subs[type] || []) { try { cb(data); } catch (e) { console.warn(e); } } } };

  // ------------------------------------------------------------------ renderer
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = { aces: THREE.ACESFilmicToneMapping, agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping, reinhard: THREE.ReinhardToneMapping }[Q.get('tm') || cfg.toneMapping || 'neutral'] || THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1.5, 0.03, 60);

  // ------------------------------------------------------------------ assets
  const texLoader = new THREE.TextureLoader(manager);
  const jobs = [];
  let done = 0;
  let failed = false;
  // one more try after a failed request (a dropped connection must not leave the visitor with a dead page), then a readable error
  const load = (url, get) => get(url).catch(() => new Promise((res) => setTimeout(res, 400)).then(() => get(url))).catch(() => { failed = true; throw new Error(`${url} could not be loaded`); });
  const track = (p) => { jobs.push(p); p.then(() => { done++; if (!failed) progress(0.1 + 0.85 * done / jobs.length, loadingText); }, () => {}); return p; };
  const layerTex = (file) => load(ASSETS + file, (url) => loadLayerTexture(texLoader, url));
  // site/ serves lossless RGBM PNGs; dist/ (npm run pack) serves WebP brightness + chroma ("yc"), see tools/pack_site.py
  const LM_ENC = lmInfo.encoding || 'rgbm', ENV_ENC = lmInfo.env_encoding || 'rgbm';
  const lmTex = {}, envTex = {}, chromaTex = {};
  for (const key of Object.keys(lmInfo.atlases)) {
    lmTex[key] = {};
    for (const l of Object.keys(lmInfo.atlases[key].layers)) track(layerTex(lmInfo.atlases[key].layers[l].file).then((t) => { lmTex[key][l] = t; }));
    const ch = lmInfo.atlases[key].chroma;
    if (ch) track(layerTex(ch.file).then((t) => { t.wrapS = THREE.ClampToEdgeWrapping; chromaTex[key] = t; }));
  }
  for (const l of LAYERS) {
    envTex[l] = [];
    lmInfo.env[l].files.forEach((f, i) => track(layerTex(f).then((t) => { envTex[l][i] = t; })));
  }
  let gltf;
  const gltfLoader = new GLTFLoader(manager);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);   // dist/ geometry is meshopt-compressed (tools/pack_glb.mjs); unused for site/
  track(load(ASSETS + 'room.glb', (url) => gltfLoader.loadAsync(url)).then((g) => { gltf = g; }));
  await Promise.all(jobs);
  progress(0.97, loadingText);

  // ------------------------------------------------------------------ light compositors
  // HDR light sums need a float render target; fall back to scaled 8-bit where the GPU cannot render to one.
  const canFloat = Q.get('nofloat') !== '1' && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  const PACK_LM = canFloat ? 1 : 6, PACK_ENV = canFloat ? 1 : 12;
  const comps = [];
  const comp = {};
  for (const key of Object.keys(lmInfo.atlases)) {
    const info = lmInfo.atlases[key].layers;
    const names = Object.keys(info);          // each atlas carries only the light layers that apply to it
    const size = Math.max(...names.map((l) => info[l].size));
    const ch = lmInfo.atlases[key].chroma;
    if (ch && ch.order.join() !== names.join()) throw new Error(`chroma tiles of atlas ${key} are out of order`);
    comp[key] = new LayerCompositor(renderer, names.map((l) => ({ name: l, tex: lmTex[key][l], range: info[l].range })), size, size,
      { useFloat: canFloat, outScale: 1 / PACK_LM, encoding: LM_ENC, chroma: ch && { tex: chromaTex[key], tile: ch.tile, cols: ch.cols, rows: ch.rows } });
    comps.push(comp[key]);
  }
  const envComp = lmInfo.env_levels.map((w, i) => new LayerCompositor(renderer,
    LAYERS.map((l) => ({ name: l, tex: envTex[l][i], range: lmInfo.env[l].range })), w, w / 2, { wrapS: THREE.RepeatWrapping, useFloat: canFloat, outScale: 1 / PACK_ENV, encoding: ENV_ENC }));
  for (const c of envComp) comps.push(c);
  const envLevel = (rough) => (rough < 0.3 ? 0 : rough < 0.5 ? 1 : 2);

  // ------------------------------------------------------------------ materials
  const room = meta.room;
  const envBox = meta.env_box ? { lo: b2t(meta.env_box.lo), hi: b2t(meta.env_box.hi) } : { lo: new THREE.Vector3(0, 0, 0), hi: new THREE.Vector3(room.w, room.h, room.d) };
  const shared = {
    uDebug: { value: Q.get('lm') === '1' ? 1 : 0 },
    uLmScale: { value: PACK_LM }, uEnvScale: { value: PACK_ENV }, uPackSqrt: { value: canFloat ? 0 : 1 },
    uEnvPos: { value: b2t(meta.pano.pos) },
    uBoxMin: { value: new THREE.Vector3().copy(envBox.lo).min(envBox.hi) }, uBoxMax: { value: new THREE.Vector3().copy(envBox.lo).max(envBox.hi) },
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    uHover: { value: new THREE.Vector2(0, 0) },      // x = hovered item id, y = strength
    uProxyLight: { value: new THREE.Color(0.3, 0.26, 0.2) },
    // bedroom-only uniforms of makeBakedMaterial, at values that do nothing (their shader paths are stripped below as well)
    uKeys: { value: new Float32Array(112) }, uKeyDown: { value: new THREE.Vector3() }, uMouseItem: { value: -1 }, uMouseOff: { value: new THREE.Vector3() },
    uSway: { value: 0 }, uTime: { value: 0 }, uSpin: { value: 0 }, uRaise: { value: 0 }, uRaiseTop: { value: 0 }, uStage: { value: 99 }, uWilt: { value: 0 },
    uHideSub: { value: -1 }, uLeafFade: { value: 0 }, tankU: null,
  };
  const fx = {};
  const matCache = new Map();
  const pickables = [], matByName = {}, atlasMeshes = {};
  const fxNames = new Set(meta.fx || []);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    let atlas = null, name = o.name;
    for (let p = o; p; p = p.parent) {
      if (p.name && p.name.startsWith('fx_')) name = p.name;
      if (p.userData && p.userData.atlas) { atlas = p.userData.atlas; break; }
    }
    if (atlas) {
      const src = o.material;
      const k = atlas + ':' + src.uuid;
      if (!matCache.has(k)) {
        if (!comp[atlas]) throw new Error(`mesh ${o.name} is in atlas ${atlas}, which has no lightmap`);
        const m = makeBakedMaterial(src, comp[atlas].texture, envComp[envLevel(src.roughness)].texture, shared, atlas);
        for (const d of BEDROOM_DEFINES) delete m.defines[d];
        matCache.set(k, m);
      }
      o.material = matCache.get(k);
      if (!matByName[src.name]) matByName[src.name] = o.material;
      (atlasMeshes[atlas] ||= []).push(o); o.userData.atlasKey = atlas;
      pickables.push(o);
    } else {
      const fxName = fxNames.has(name) ? name : name.replace(/_\d+$/, '');     // a mesh with several materials arrives as name_1, name_2
      fx[fxName] = o;
      o.userData.fxName = fxName;
      // stand-in so nothing renders black: what the Blender material emits. Room code replaces it where it wants more.
      const src = o.material, glow = src.emissive && (src.emissive.r + src.emissive.g + src.emissive.b) > 0;
      const spec = cfg.fx?.[fxName] || {};
      o.material = makeEmissiveMaterial({ map: src.emissiveMap || src.map || null, color: spec.color ?? (glow ? src.emissive : src.color), intensity: spec.intensity ?? (glow ? src.emissiveIntensity ?? 1 : 1) });
      o.material.name = fxName;
    }
  });
  scene.add(gltf.scene);
  gltf.scene.updateMatrixWorld(true);

  // ------------------------------------------------------------------ lights: state -> layer tints
  const tints = {};                               // layer name -> THREE.Color, consumed by every compositor (ctx.tints, read-only for features)
  for (const l of LAYERS) tints[l] = new THREE.Color(0, 0, 0);
  const lights = {}, lightList = [], state = {}, levels = {}, proxyW = {};
  const claimed = new Set();
  const baseColor = (layer) => { const c = meta.lights?.[lmInfo.lights?.[layer] || layer]?.color; return c ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(1, 1, 1); };
  function addLight(name, def) {
    const layers = (def.layers || [name]).filter((l) => l in tints);
    const on = Q.has(name) && !RESERVED.has(name) ? num(name, 1) : (def.on ?? true);
    const L = { name, layers, color: def.color ? (def.color.isColor ? def.color : new THREE.Color(def.color[0], def.color[1], def.color[2])) : baseColor(layers[0] || name),
      gain: num('g' + name, def.gain ?? 1), ease: def.ease ?? 7, proxy: def.proxy ?? 0.3, items: [].concat(def.item || []), label: def.label || null,
      target: typeof on === 'number' ? clamp01(on) : (on ? 1 : 0), level: 0 };
    L.level = L.target; state[name] = typeof on === 'number' && on > 0 && on < 1 ? L.target : L.target > 0; levels[name] = L.level;
    for (const l of layers) { claimed.add(l); proxyW[l] = L.proxy; }
    lights[name] = L; lightList.push(L);
  }
  for (const name of Object.keys(cfg.lights || {})) addLight(name, cfg.lights[name]);
  for (const l of LAYERS) if (!claimed.has(l)) addLight(lights[l] ? `layer_${l}` : l, { layers: [l] });      // layers nobody declared: on, in the bake's own colour
  let lightsDirty = true;
  /** Switch a light: true / false, or a level 0..1 (a dimmer, time of day). */
  function setLight(name, v) {
    const L = lights[name]; if (!L) return false;
    L.target = typeof v === 'number' ? clamp01(v) : (v ? 1 : 0);
    state[name] = typeof v === 'number' ? L.target : !!v;
    lightsDirty = true; ptr.dirty = true;
    bus.emit('light', { name, on: L.target > 0, level: L.target });
    return true;
  }
  const lightInfo = { time: 0, state, level: levels };       // handed to cfg.tint / cfg.autoExposure (one object, reused)
  const fxBound = [];                                          // fx meshes whose glow follows a light
  for (const name of Object.keys(cfg.fx || {})) {
    const spec = cfg.fx[name], mesh = fx[name];
    if (mesh && spec.light && lights[spec.light]) fxBound.push({ u: mesh.material.uniforms.uI, L: lights[spec.light], hi: spec.intensity ?? mesh.material.uniforms.uI.value, off: spec.off ?? 0 });
  }
  const baseExposure = num('exposure', cfg.exposure ?? 1.1);
  let exposure = baseExposure;
  function computeTints(time) {
    for (let i = 0; i < LAYERS.length; i++) tints[LAYERS[i]].setRGB(0, 0, 0);
    for (let i = 0; i < lightList.length; i++) {
      const L = lightList[i], s = L.level * L.gain, c = L.color;
      for (let j = 0; j < L.layers.length; j++) { const t = tints[L.layers[j]]; t.r += c.r * s; t.g += c.g * s; t.b += c.b * s; }
    }
    lightInfo.time = time;
    if (cfg.tint) cfg.tint(tints, lightInfo);
    // one ambient colour for unbaked things (ctx.proxyMaterial): a weighted sum of the lights that are on
    const p = shared.uProxyLight.value.setRGB(0.02, 0.02, 0.025);
    for (let i = 0; i < LAYERS.length; i++) { const t = tints[LAYERS[i]], w = proxyW[LAYERS[i]] ?? 0.3; p.r += t.r * w; p.g += t.g * w; p.b += t.b * w; }
    for (let i = 0; i < fxBound.length; i++) { const b = fxBound[i]; b.u.value = b.hi * (b.off + (1 - b.off) * b.L.level); }
    exposure = baseExposure * (cfg.autoExposure ? cfg.autoExposure(lightInfo) : 1);
  }

  // ------------------------------------------------------------------ camera rig
  const B = meta.bounds || {}, CAMCFG = cfg.camera || {};
  const home = { pos: b2t(meta.camera.pos), target: null };
  home.target = home.pos.clone().addScaledVector(b2t(meta.camera.forward), meta.camera.focus ?? Math.min(2.4, 0.7 * Math.max(room.w, room.d)));
  camera.position.copy(home.pos);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(home.target);
  const lim = (k, d) => CAMCFG[k] || B[k] || d;
  const dist = lim('dist', [0.4, Math.max(3.3, 0.92 * Math.max(room.w, room.d))]), polar = lim('polar', [0.6, 1.95]), azimuth = lim('azimuth', [-Infinity, Infinity]);
  Object.assign(controls, { enableDamping: !still, dampingFactor: 0.08, rotateSpeed: 0.42, zoomSpeed: 0.7, panSpeed: 0.5,
    minDistance: dist[0], maxDistance: dist[1], minPolarAngle: polar[0], maxPolarAngle: polar[1], minAzimuthAngle: azimuth[0] ?? -Infinity, maxAzimuthAngle: azimuth[1] ?? Infinity });
  controls.update();
  const boxOf = (lo, hi) => { const a = b2t(lo), b = b2t(hi); return { min: a.clone().min(b), max: a.clone().max(b) }; };
  const camBox = B.lo && B.hi ? boxOf(B.lo, B.hi) : boxOf([0.3, -room.d + 0.3, 0.3], [room.w - 0.3, -0.3, room.h - 0.2]);
  const tgtBox = B.target ? boxOf(B.target.lo, B.target.hi) : boxOf([0.1, -room.d + 0.1, 0.1], [room.w - 0.1, -0.1, room.h - 0.1]);
  const above = (B.above || []).map((a) => ({ x0: a.lo[0], x1: a.hi[0], z0: -a.hi[1], z1: -a.lo[1], y: a.zmin }));      // stay above furniture
  const avoid = (B.avoid || []).map((a) => boxOf(a.lo, a.hi));                                                         // solid volumes: pushed out sideways
  function clampPos(p) {
    p.clamp(camBox.min, camBox.max);
    for (let i = 0; i < avoid.length; i++) {
      const a = avoid[i];
      if (p.x <= a.min.x || p.x >= a.max.x || p.y <= a.min.y || p.y >= a.max.y || p.z <= a.min.z || p.z >= a.max.z) continue;
      // out through the nearest side face that the camera may actually be on (a box against a wall has faces outside the room)
      let best = Infinity, axis = 0, to = 0;
      if (a.min.x >= camBox.min.x && p.x - a.min.x < best) { best = p.x - a.min.x; axis = 0; to = a.min.x; }
      if (a.max.x <= camBox.max.x && a.max.x - p.x < best) { best = a.max.x - p.x; axis = 0; to = a.max.x; }
      if (a.min.z >= camBox.min.z && p.z - a.min.z < best) { best = p.z - a.min.z; axis = 2; to = a.min.z; }
      if (a.max.z <= camBox.max.z && a.max.z - p.z < best) { best = a.max.z - p.z; axis = 2; to = a.max.z; }
      if (best === Infinity) { if (a.max.y <= camBox.max.y) p.y = a.max.y; }      // wall to wall: over the top
      else if (axis === 0) p.x = to; else p.z = to;
    }
    for (let i = 0; i < above.length; i++) { const a = above[i]; if (p.x > a.x0 && p.x < a.x1 && p.z > a.z0 && p.z < a.z1 && p.y < a.y) p.y = a.y; }
    return p;
  }
  function clampCamera() { controls.target.clamp(tgtBox.min, tgtBox.max); clampPos(camera.position); }
  const REF_ASPECT = 1.5, HFOV = THREE.MathUtils.degToRad(meta.camera.hfov_deg);
  let roomFov = 31;
  function fit() {
    const w = window.innerWidth, h = window.innerHeight, a = w / h;
    const v = a >= REF_ASPECT ? 2 * Math.atan(Math.tan(HFOV / 2) / REF_ASPECT) : Math.min(2 * Math.atan(Math.tan(HFOV / 2) / a), 1.35);
    roomFov = THREE.MathUtils.radToDeg(v);
    if (!ext?.ownsLens) camera.fov = roomFov;          // a feature's mode may own the lens
    camera.aspect = a; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  let mode = 'room', ext = null;                 // 'room' | 'ext' (a feature's mode is active: ext)
  const tw = { on: false, fromPos: new THREE.Vector3(), fromTarget: new THREE.Vector3(), toPos: new THREE.Vector3(), toTarget: new THREE.Vector3(), t0: 0, ms: 1, after: null };
  /** Fly the camera to view = { pos, target } (three.js coords) in ms, then call after(). */
  function flyTo(view, ms, after) {
    tw.fromPos.copy(camera.position); tw.fromTarget.copy(controls.target); tw.toPos.copy(view.pos); tw.toTarget.copy(view.target);
    controls.enabled = false;
    tw.t0 = performance.now(); tw.ms = instant ? 1 : Math.max(1, ms); tw.after = after || null; tw.on = true;
  }
  const backToOrbit = () => { controls.enabled = true; ptr.dirty = true; };

  // ------------------------------------------------------------------ items: every object answers
  // The export writes a per-vertex item id (_item) and sub index (_sub), so picking is a ray cast against the real
  // geometry. Texts come from cfg.items and from the features' own `items`.
  const FEATS = await loadFeatures(cfg, meta, Q);
  const ITEM_DEFS = { ...(cfg.items || {}) };
  for (const F of FEATS) Object.assign(ITEM_DEFS, F.items || {});
  const itemById = new Map(), itemByKey = new Map();
  for (const it of meta.items || []) {
    const rec = { ...it, ...(ITEM_DEFS[it.key] || { label: it.key, text: '' }), labelled: !!ITEM_DEFS[it.key], box: new THREE.Box3().setFromPoints([b2t(it.lo), b2t(it.hi)]) };
    itemById.set(it.id, rec); itemByKey.set(it.key, rec);
  }
  for (const name of Object.keys(fx)) {            // fx meshes carry no vertex ids: one item per mesh (meta.fx_items)
    const key = meta.fx_items?.[name], it = key && itemByKey.get(key);
    if (it && !it.nopick) { fx[name].userData.itemId = it.id; pickables.push(fx[name]); }
  }
  let runtimeId = 9100;                            // items that are not baked geometry (a train, a helicopter): registered by features
  const addItem = (key, def = {}, box = null) => { const rec = { id: runtimeId++, key, ...(ITEM_DEFS[key] || { label: key, text: '' }), ...def, labelled: true, box: box || new THREE.Box3() }; itemById.set(rec.id, rec); itemByKey.set(key, rec); return rec; };
  const feats = [];
  let pickList = pickables;
  /** Two-shape things (one atlas per shape): show / hide every mesh of an atlas; hidden ones are not picked either. */
  function setAtlasVisible(key, on) { for (const m of atlasMeshes[key] || []) m.visible = !!on; pickList = pickables.filter((m) => m.visible); ptr.dirty = true; }
  const authored = {};
  for (const h of meta.hotspots || []) if (h.view) authored[h.id] = { pos: b2t(h.view.pos), target: b2t(h.view.target) };
  for (const k of Object.keys(meta.views || {})) authored[k] = { pos: b2t(meta.views[k].pos), target: b2t(meta.views[k].target) };

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hits = [];
  function pickAt(x, y) {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    hits.length = 0; ray.intersectObjects(pickList, false, hits);
    let live = null;                               // unbaked things a feature draws itself: the nearest one wins over whatever is behind it
    for (let i = 0; i < feats.length; i++) { const c = feats[i].pick ? feats[i].pick(ray.ray) : null; if (c && (!live || c.dist < live.dist)) live = c; }
    if (live && (!hits.length || live.dist < hits[0].distance) && itemByKey.get(live.key)) return { item: itemByKey.get(live.key), sub: live.sub || 0, uv: null, point: live.point || ray.ray.at(live.dist, new THREE.Vector3()), mat: '', live };
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i], g = h.object.geometry; let id = h.object.userData.itemId, sub = 0;
      if (id == null && g.attributes._item && h.face) { id = Math.round(g.attributes._item.getX(h.face.a)); sub = Math.round(g.attributes._sub ? g.attributes._sub.getX(h.face.a) : 0); }
      const item = itemById.get(id);
      if (item) return { item, sub, uv: h.uv || null, point: h.point, mat: h.object.material?.name || '' };
    }
    return null;
  }

  // ---- the bubble: one small label next to the pointer, for hover descriptions and for click feedback
  const tipName = tip.querySelector('b'), tipText = tip.querySelector('span'), tipHint = tip.querySelector('i');
  const ptr = { x: 0, y: 0, on: false, dirty: false };
  const note = { on: false, key: null, until: 0, x: 0, y: 0 };      // click feedback pinned for a few seconds
  function paintTip(name, text, hint, x, y, handwritten = false) {
    tip.classList.toggle('note', !!handwritten);
    tipName.textContent = name; tipText.textContent = text || ''; tipText.hidden = !text; tipHint.textContent = hint || ''; tipHint.hidden = !hint;
    tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.hidden = false;
    tip.classList.toggle('flip-x', x > window.innerWidth - 250); tip.classList.toggle('flip-y', y > window.innerHeight - 96);
  }
  const hideTip = () => { tip.hidden = true; canvas.classList.remove('hot'); shared.uHover.value.x = 0; };
  function say(name, text, hint, key = null, ms = 4200, handwritten = false) { note.on = true; note.key = key; note.until = performance.now() + ms; note.x = ptr.x; note.y = ptr.y; paintTip(name, text, hint, ptr.x, ptr.y, handwritten); }
  const unsay = () => { note.on = false; };

  // ---- behaviour
  let examined = null;
  const RUN = {}, ACT = {}, DESCRIBE = {};        // first click acts (instant items) / second click on the examined item / what the label says
  const lightOfItem = {};
  for (const L of lightList) for (const k of L.items) { lightOfItem[k] = L; RUN[k] = () => setLight(L.name, !(L.target > 0)); }
  const tipFor = (hit) => { const L = lightOfItem[hit.item.key]; return L ? `${L.label || hit.item.label} — ${L.target > 0 ? 'on' : 'off'}` : hit.item.label; };
  const exKey = (hit) => (hit.item.perSub ? `${hit.item.key}:${hit.sub}` : hit.item.key);
  function describe(hit) {
    const it = hit.item, own = DESCRIBE[it.key2 || it.key]?.(hit);
    if (own) return own;
    if (it.mode === 'hover') return { name: tipFor(hit), text: it.text, hint: '' };
    if (it.mode === 'instant') return { name: tipFor(hit), text: it.text || '', hint: it.verb || '' };
    return { name: tipFor(hit), text: it.text, hint: examined === exKey(hit) ? (ACT[it.key] ? it.hint : '') : 'Click to look closer' };
  }
  const FAR = B.far ? b2t(B.far) : home.pos.clone();
  function viewFor(it, hit) {
    const a = authored[it.view || it.key];
    if (a) return { pos: a.pos.clone(), target: a.target.clone() };
    const spread = it.spread && hit?.point;             // items in several places: go to the part that was clicked
    const c = spread ? hit.point.clone() : it.box.getCenter(new THREE.Vector3());
    const r = spread ? 0.08 : THREE.MathUtils.clamp(it.box.getSize(new THREE.Vector3()).length() / 2, 0.05, 0.7);
    const target = c.clone().clamp(tgtBox.min, tgtBox.max);
    if (it.far) return { pos: clampPos(FAR.clone()), target };
    const v = THREE.MathUtils.degToRad(camera.fov);
    const d = THREE.MathUtils.clamp(r / Math.tan(v / 2) * 1.35, 0.45, 1.7);
    const dir = home.pos.clone().sub(c).normalize();
    return { pos: clampPos(target.clone().addScaledVector(dir, d)), target };   // clamped up front, so the pose holds after the tween
  }
  function examine(hit) {
    const it = hit.item; examined = exKey(hit);
    const d = describe(hit); say(d.name, d.text, d.hint, it.key, d.note ? 9000 : 6000, d.note);
    flyTo(viewFor(it, hit), 900, backToOrbit);
  }
  function clickItem(hit) {
    const it = hit.item;
    if (it.mode === 'instant') { unsay(); RUN[it.key2 || it.key]?.(hit); ptr.dirty = true; return; }
    if (it.mode === 'hover') { const d = describe(hit); say(d.name, d.text, '', it.key); return; }     // a tap on touch screens shows what hover shows
    if (examined === exKey(hit) && ACT[it.key]) { ACT[it.key](hit); return; }
    examine(hit);
  }

  // ---- feature modes: a feature can take the camera and the input for a while (ride the train, fly the helicopter)
  const backHtml = backBtn.innerHTML;
  const extSaved = { pos: new THREE.Vector3(), target: new THREE.Vector3(), near: 0.03 }, lookDir = new THREE.Vector3();
  const modes = {
    get current() { return mode; }, get active() { return ext; },
    /** m = { id, update(dt, time)?, requestExit()?, backLabel?, ownsLens?, scene?, exposure?, bodyClass? }. Only from the room view. */
    enter(m) {
      if (mode !== 'room' || tw.on || !m) return false;
      ext = m; mode = 'ext'; controls.enabled = false; examined = null; unsay(); hideTip();
      extSaved.pos.copy(camera.position); extSaved.target.copy(controls.target); extSaved.near = camera.near;
      document.body.classList.add('extmode'); if (m.bodyClass) document.body.classList.add(m.bodyClass);
      backBtn.innerHTML = `← ${m.backLabel || 'Back to the room'} <kbd>Esc</kbd>`; backBtn.hidden = false;
      return true;
    },
    /** The mode is over. view = { pos, target } (three.js coords) to end at, default where the camera was; fly = ms of camera travel (0 = cut). */
    leave({ view = null, fly = 900 } = {}) {
      if (mode !== 'ext') return;
      const m = ext; ext = null; mode = 'room';
      document.body.classList.remove('extmode'); if (m.bodyClass) document.body.classList.remove(m.bodyClass);
      backBtn.hidden = true; backBtn.innerHTML = backHtml;
      camera.near = extSaved.near; camera.up.set(0, 1, 0); fit(); lightsDirty = true; unsay(); hideTip();
      const v = view || extSaved;
      controls.target.copy(camera.position).add(camera.getWorldDirection(lookDir));      // start the way back from where the mode left the camera looking
      if (fly > 0) flyTo(v, fly, backToOrbit);
      else { camera.position.copy(v.pos); controls.target.copy(v.target); camera.lookAt(v.target); backToOrbit(); }
    },
  };
  function leaveExt() { if (ext?.requestExit) ext.requestExit(); else modes.leave(); }       // Esc / the back button

  // ---- what a feature gets to work with. The first block is the portable part (★ in docs/contracts.md section 1).
  const project = (bp) => { const v = b2t(bp).project(camera); return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight]; };
  const ctx = {
    THREE, scene, camera, canvas, renderer, meta, ASSETS, texLoader, Q, b2t, reduceMotion, still,
    say, unsay, hideTip,
    flyTo, home, clampPos, viewFor,
    modes, bus,
    items: { get: (k) => itemByKey.get(k), add: addItem }, RUN, ACT, DESCRIBE,
    pickAt, project, ptr,
    proxyMaterial: (o = {}) => makeProxyMaterial({ ...o, shared }), emissiveMaterial: makeEmissiveMaterial,
    tints, lightsDirty: () => { lightsDirty = true; },
    // kit rooms only
    room: cfg.id, state, setLight, lights, levels, fx, matByName, shared, controls, gltfLoader, setAtlasVisible,
    envTexture: (rough = 0) => envComp[envLevel(rough)].texture,
    examine: (key, sub = 0) => { const it = itemByKey.get(key); if (it) examine({ item: it, sub, uv: null, point: null, mat: '' }); return !!it; },
    get mode() { return mode; }, get examined() { return examined; }, get tween() { return tw.on; },
  };
  const start = async (id, create) => {
    try { const inst = (await create(ctx)) || {}; inst.id = id; feats.push(inst); Object.assign(RUN, inst.RUN || {}); Object.assign(ACT, inst.ACT || {}); Object.assign(DESCRIBE, inst.DESCRIBE || {}); }
    catch (e) { console.warn(`feature ${id} failed to start`, e); }
  };
  if (cfg.setup) await start('room', cfg.setup);            // the room's own code first: features may build on what it made
  for (const F of FEATS) await start(F.id, F.create);

  // ---- pointer
  let hover = null;
  function updateHover() {
    hover = ptr.on && mode === 'room' && !tw.on && !down ? pickAt(ptr.x, ptr.y) : null;
    shared.uHover.value.x = hover && hover.item.mode !== 'hover' && !hover.item.nohl ? hover.item.id : 0;
    canvas.classList.toggle('hot', !!hover && hover.item.mode !== 'hover');
    for (let i = 0; i < feats.length; i++) if (feats[i].hover) feats[i].hover(hover);
    if (note.on && performance.now() < note.until && (!hover || hover.item.key === note.key || (hover.item.key2 && hover.item.key2 === note.key) || Math.hypot(ptr.x - note.x, ptr.y - note.y) < 28)) return;
    note.on = false;
    if (!hover || hover.item.silent) { tip.hidden = true; return; }
    const d = describe(hover); paintTip(d.name, d.text, d.hint, ptr.x, ptr.y, d.note);
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (mode === 'room') canvas.classList.add('dragging');
    tip.hidden = true;
  });
  window.addEventListener('pointerup', (e) => {
    canvas.classList.remove('dragging');
    const d = down; down = null; ptr.dirty = true;
    if (!d || e.target !== canvas) return;
    const click = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6 && performance.now() - d.t < 500;
    if (!click || tw.on || mode !== 'room') return;
    ptr.x = e.clientX; ptr.y = e.clientY;            // touch has no hover: the bubble appears where the finger was
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) clickItem(hit); else unsay();
  });
  document.addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = e.target === canvas && !e.buttons; ptr.dirty = true; }, true);    // picked once per frame in tick()
  canvas.addEventListener('pointerleave', (e) => { ptr.on = false; if (e.pointerType !== 'touch') hideTip(); });      // touch: pointerleave follows every tap, and the tap's label must stay
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && mode === 'ext') leaveExt(); });
  // the only on-screen controls: reset view, and the back button a mode gets
  ui.reset.addEventListener('click', () => { if (mode !== 'room') return; examined = null; unsay(); flyTo(home, 900, backToOrbit); });
  backBtn.addEventListener('click', () => { if (mode === 'ext') leaveExt(); });

  // ------------------------------------------------------------------ loop
  window.addEventListener('resize', fit); fit();
  if (Q.has('cam')) {
    const c = Q.get('cam').split(',').map(Number);
    if (c.length >= 6 && c.every(Number.isFinite)) { camera.position.copy(b2t(c.slice(0, 3))); controls.target.copy(b2t(c.slice(3, 6))); controls.update(); }
  }
  const clock = new THREE.Clock();
  let frames = 0, composites = 0, drewOther = false;
  // Frame pacing. Full display rate while anything moves (input in the last 2 s, camera, tweens, lights easing, a
  // feature that says it is busy, a mode); otherwise IDLE_FPS (10 fps while the browser window is not focused).
  // ?fps=N overrides the idle rate (0 = never throttle).
  const IDLE_FPS = num('fps', 30), IDLE_MS = IDLE_FPS > 0 ? 1000 / IDLE_FPS : 0;
  let busy = true, lastTick = -1e9, lastInput = performance.now(), rafId = 0;
  for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) window.addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true, capture: true });
  const camPrev = new Float64Array(32);        // (not Float32: rounding a coordinate >= 2 m to float32 is off by more than the 1e-7 threshold, which reads as endless motion)
  const why = { mode: false, feature: false, camera: false, lights: false, tween: false, input: false };      // what kept the last frame at full rate (window.__room.why)
  function cameraMoved() {
    const a = camera.matrixWorld.elements, b = camera.projectionMatrix.elements; let moved = false;
    for (let i = 0; i < 16; i++) { if (Math.abs(a[i] - camPrev[i]) > 1e-7 || Math.abs(b[i] - camPrev[16 + i]) > 1e-7) moved = true; camPrev[i] = a[i]; camPrev[16 + i] = b[i]; }
    return moved;
  }
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (!busy && IDLE_FPS > 0 && now - lastTick < (document.hasFocus() ? IDLE_MS : Math.max(IDLE_MS, 100)) - 1) return;   // 10 fps while another window has focus
    lastTick = now;
    try { tick(); } catch (err) { cancelAnimationFrame(rafId); console.error(err); loaderEl.classList.remove('done'); loaderEl.classList.add('error'); if (msgEl) msgEl.textContent = `Renderer stopped: ${err.message || err}`; }
  }
  function render() {
    const other = mode === 'ext' && ext.scene ? ext.scene : null;       // a mode may draw its own scene instead of the room
    renderer.toneMappingExposure = other ? (ext.exposure ?? 1.0) : exposure;
    renderer.render(other || scene, camera);
    return other;
  }
  function tick() {
    const dt = Math.min(clock.getDelta(), 0.1), time = clock.elapsedTime;
    // ease light levels towards their targets
    let easing = false;
    for (let i = 0; i < lightList.length; i++) {
      const L = lightList[i], d = L.target - L.level;
      if (d === 0) continue;
      L.level = instant || Math.abs(d) <= 1e-3 ? L.target : L.level + d * (1 - Math.exp(-dt * L.ease));
      levels[L.name] = L.level; lightsDirty = true; easing = true;
    }
    for (let i = 0; i < feats.length; i++) if (feats[i].update) feats[i].update(dt, time);     // before the composite: a feature may change a light this frame
    if (lightsDirty) {            // every composite touches every atlas: only when a light changed
      lightsDirty = false;
      computeTints(time);
      for (let i = 0; i < comps.length; i++) comps[i].render(tints);
      composites++;
    }
    // item feedback
    if (note.on && performance.now() > note.until) { note.on = false; ptr.dirty = true; }
    if (ptr.dirty) { ptr.dirty = false; updateHover(); }
    shared.uHover.value.y = still ? 1 : 0.85 + 0.15 * Math.sin(time * 4.0);

    if (mode === 'ext' && !tw.on) { if (ext.update) ext.update(dt, time); }
    else if (tw.on) {
      const f = clamp01((performance.now() - tw.t0) / tw.ms), e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
      camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
      controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
      camera.lookAt(controls.target);
      if (f >= 1) { const after = tw.after; tw.on = false; tw.after = null; if (after) after(); }
    } else if (mode === 'room') {
      controls.update(); clampCamera(); camera.lookAt(controls.target);
    }
    const other = render();
    if (other) drewOther = true; else if (drewOther) { drewOther = false; lightsDirty = true; }
    const camMoved = cameraMoved();
    let featBusy = false;
    for (let i = 0; i < feats.length; i++) if (feats[i].busy && feats[i].busy()) { featBusy = true; break; }
    why.mode = mode === 'ext'; why.feature = featBusy; why.camera = camMoved; why.lights = easing; why.tween = tw.on; why.input = performance.now() - lastInput < 2000;
    busy = why.mode || why.feature || why.camera || why.lights || why.tween || why.input;
    if (++frames === 3) { loaderEl.classList.add('done'); document.body.dataset.ready = '1'; }
  }

  // ------------------------------------------------------------------ what tests (tools/drive.mjs) and the page get
  const probe = (x, y) => { const h = pickAt(x, y); return h ? { key: h.item.key, sub: h.sub, label: h.item.label, labelled: !!h.item.labelled, tip: tipFor(h), mode: h.item.mode || 'examine', hasText: !!h.item.text, hasAct: !!(RUN[h.item.key2 || h.item.key] || ACT[h.item.key]) } : null; };
  /** Average colour [r, g, b] (0-255, as displayed) of the (2r+1)^2 CSS pixels around x, y: renders a frame and reads it back. */
  function pixel(x, y, r = 2) {
    render();
    const gl = renderer.getContext(), pr = renderer.getPixelRatio(), n = Math.max(1, Math.round((2 * r + 1) * pr));
    const buf = new Uint8Array(n * n * 4);
    gl.readPixels(Math.round(x * pr - n / 2), Math.round((window.innerHeight - y) * pr - n / 2), n, n, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const out = [0, 0, 0];
    for (let i = 0; i < buf.length; i += 4) { out[0] += buf[i]; out[1] += buf[i + 1]; out[2] += buf[i + 2]; }
    return out.map((v) => v / (n * n));
  }
  const api = {
    id: cfg.id, ASSETS, bake: BAKE, encoding: LM_ENC, ctx,
    feat: Object.fromEntries(feats.map((f) => [f.id, f.test || f])), modes, bus, state, setLight, lights, tints, camera, controls, meta, project, probe, pixel,
    get items() { return [...itemByKey.values()].map((i) => ({ key: i.key, label: i.label, labelled: !!i.labelled, mode: i.mode || 'examine', text: i.text || '', run: !!RUN[i.key2 || i.key], act: !!ACT[i.key] })); },
    examine: ctx.examine, flyTo, home, setAtlasVisible,
    get frames() { return frames; }, get composites() { return composites; }, get mode() { return mode; }, get examined() { return examined; }, get busy() { return busy; }, why, get tween() { return tw.on; },
  };
  window.__room = api;
  rafId = requestAnimationFrame(frame);
  return api;
}

// Plug-ins: cfg.features lists names (site/src/features/<name>.js, the same files the bedroom loads) and / or feature
// objects { id, needs?(meta), items?, create(ctx) }. One that fails to load is skipped with a console warning.
//   ?features=train,tv   start only these        ?nofeatures   start none        (cfg.setup always runs)
async function loadFeatures(cfg, meta, Q) {
  if (Q.has('nofeatures')) return [];
  const only = Q.get('features') ? new Set(Q.get('features').split(',')) : null;
  const out = [];
  for (const f of cfg.features || []) {
    const id = typeof f === 'string' ? f : f?.id;
    if (!id || (only && !only.has(id))) continue;
    try {
      const F = typeof f === 'string' ? (await import(`./features/${f}.js`)).default : f;
      if (F && F.create && (!F.needs || F.needs(meta))) out.push(F);
    } catch (e) { console.warn(`feature ${id} failed to load`, e); }
  }
  return out;
}
