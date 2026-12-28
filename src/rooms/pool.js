// The backyard with the pool (blender/room_pool.py, room id `pool`). See the header of ../roomkit.js.
//   site/pool.html?assets=assets_pool        (after  tools/draft.sh pool scene=room_pool quality=draft)
//
// What this file adds to the kit:
//   water      `fx_pool_water` gets a surface shader (ripples, fresnel reflection of the sky / trees / house from the bake's
//              panoramas, sun glint, a soft line at the coping). Everything baked that lies below the water line is patched
//              with caustics where the sun reaches, absorption by the length of the sight line through the water, and the
//              glow round the underwater lamp. The swim ring and the chlorine floater bob (a vertex offset by item id).
//              All of it is ambient: it animates at the idle frame rate and never reports `busy`.
//   boat       an RC speedboat (kits/rc.js) floating in the pool. Click the transmitter on the patio table, or the boat:
//              a mode with the chase camera. W A S D / arrows / mouse / touch drive, Space = boost, M = sound, Esc = back.
//   time       click the sky: late afternoon -> golden hour -> dusk -> night (moonlight) -> ... The sun and sky layers are
//              re-tinted, the dome and the tree line follow, and the lamps come on at dusk. Every lamp is also clickable.
//   house      the sliding door is the door to the kitchen (meta.doors, features/doors.js walks you through). The kitchen's sink
//              window has its lower sash raised, with a dim stub of the kitchen behind it (lit by the `house` layer); the RC
//              helicopter flies in and out through it (meta.rc_toys, features/living_rc.js). The train no longer comes out here.
// Query:       ?tod=0..3 start at that time of day · the kit's own (?still ?cam= ?sun= ...).
import { ENV_GLSL } from '../materials.js';
import { createVehicle, createRcInput, createRcAudio, rcFromBlender } from '../kits/rc.js';
import rcFeature from '../features/living_rc.js';

const hover = (label, text = '') => ({ label, text, mode: 'hover' });
const lerp = (a, b, f) => a + (b - a) * f;

// ---- time of day: what the baked sun / sky layers, the dome and the tree line are multiplied with ---------------------
// (the sun's direction is baked: at night the same layer, dim and blue, is the moon standing where the sun stood)
const PHASES = [
  { name: 'late afternoon', sun: [1.00, 0.86, 0.66], sunG: 1.00, sky: [0.62, 0.76, 1.00], skyG: 1.00, dome: [1.00, 1.00, 1.00], hor: [0.00, 0.00, 0.00], trees: [1.00, 1.00, 1.00], night: 0.0, exp: 1.00, lamps: false },
  { name: 'golden hour',    sun: [1.00, 0.60, 0.27], sunG: 0.90, sky: [0.66, 0.68, 0.96], skyG: 0.78, dome: [0.98, 0.74, 0.54], hor: [1.20, 0.55, 0.14], trees: [1.00, 0.78, 0.50], night: 0.0, exp: 1.06, lamps: false },
  { name: 'dusk',           sun: [1.00, 0.50, 0.30], sunG: 0.00, sky: [0.48, 0.50, 0.98], skyG: 0.30, dome: [0.30, 0.33, 0.58], hor: [0.85, 0.34, 0.16], trees: [0.17, 0.20, 0.30], night: 0.3, exp: 1.30, lamps: true },
  { name: 'night',          sun: [0.46, 0.62, 1.00], sunG: 0.040, sky: [0.32, 0.42, 0.90], skyG: 0.055, dome: [0.035, 0.05, 0.10], hor: [0.00, 0.00, 0.00], trees: [0.030, 0.045, 0.075], night: 1.0, exp: 1.45, lamps: true },
];
const LAMPS = ['porch', 'string', 'poollight', 'house'];
const NOW = { sun: [1, 1, 1], sunG: 1, sky: [1, 1, 1], skyG: 1, dome: [1, 1, 1], hor: [0, 0, 0], trees: [1, 1, 1], night: 0, exp: 1 };      // the mix in use
function mixPhases(T) {
  const i = Math.floor(T), f = T - i, a = PHASES[((i % 4) + 4) % 4], b = PHASES[(((i + 1) % 4) + 4) % 4], e = f * f * (3 - 2 * f);
  for (const k of ['sun', 'sky', 'dome', 'hor', 'trees']) for (let c = 0; c < 3; c++) NOW[k][c] = lerp(a[k][c], b[k][c], e);
  NOW.sunG = lerp(a.sunG, b.sunG, e); NOW.skyG = lerp(a.skyG, b.skyG, e); NOW.night = lerp(a.night, b.night, e); NOW.exp = lerp(a.exp, b.exp, e);
}
mixPhases(0);
let afterTint = null;          // set in setup(): pushes the new light colours into the water and sky uniforms

// ---- GLSL -------------------------------------------------------------------------------------------------------
// The surface's slope. The first two terms are the kit's default swell (rc.js waterHeight), which is what the boat rides;
// the rest is wind ripple, far too small to move a hull.
const RIPPLE_GLSL = /* glsl */`
vec2 poolSlope(vec2 p, float t) {
  vec2 s = vec2(1.9 * 0.006 * cos(p.x * 1.9 + t * 1.5), 2.7 * 0.004 * cos(p.y * 2.7 - t * 2.1 + 1.0));
  vec2 q = p + 0.06 * vec2(sin(p.y * 3.1 + t * 0.7), cos(p.x * 2.7 - t * 0.6));
  s += vec2(0.80, 0.60) * 0.030 * cos(dot(q, vec2(0.80, 0.60)) * 9.0 + t * 2.3);
  s += vec2(-0.45, 0.89) * 0.026 * cos(dot(q, vec2(-0.45, 0.89)) * 14.0 - t * 2.9 + 1.3);
  s += vec2(0.96, -0.28) * 0.022 * cos(dot(q, vec2(0.96, -0.28)) * 21.0 + t * 3.6 + 2.1);
  s += vec2(0.30, 0.95) * 0.018 * cos(dot(q, vec2(0.30, 0.95)) * 33.0 - t * 4.4 + 0.4);
  s += vec2(-0.87, -0.50) * 0.012 * cos(dot(q, vec2(-0.87, -0.50)) * 55.0 + t * 5.7 + 4.0);
  return s;
}`;
const SURFACE_VERT = /* glsl */`
attribute float aEdge;
varying vec3 vP; varying float vEdge;
void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vEdge = aEdge; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const SURFACE_FRAG = /* glsl */`
precision highp float;
varying vec3 vP; varying float vEdge;
uniform float uTime, uRipple;
uniform vec3 uSunDir, uSunCol, uAmb, uFilm;
${ENV_GLSL}
${RIPPLE_GLSL}
void main() {
  vec3 V = normalize(cameraPosition - vP);
  float dist = length(cameraPosition - vP);
  vec2 s = poolSlope(vP.xz, uTime) * uRipple * (1.0 / (1.0 + dist * 0.05));       // far ripples would only sparkle
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 refl = envSample(vP, R);
  // the sun's own reflection: glitter. Facets far smaller than the ripples decide which points flash.
  vec2 hp = vP.xz * 85.0;
  vec2 jit = vec2(sin(hp.x * 1.7 + hp.y * 2.3 + uTime * 4.0), sin(hp.x * 2.9 - hp.y * 1.3 - uTime * 3.3)) * sin(hp.yx * 3.1 + uTime * 2.6);
  vec3 Rg = reflect(-V, normalize(N + vec3(jit.x, 0.0, jit.y) * 0.11)); Rg.y = abs(Rg.y);
  vec3 glint = uSunCol * (pow(max(dot(Rg, uSunDir), 0.0), 900.0) * 5.0 + pow(max(dot(R, uSunDir), 0.0), 90.0) * 0.03);
  float d = (1.0 - vEdge) * 2.0;                                                   // about the distance to the coping, metres
  float edge = 1.0 - smoothstep(0.0, 0.07, d);
  vec3 col = refl * F + glint + uFilm * (0.035 + 0.10 * edge);                     // a film of the water's own colour, lighter where it wets the tile
  float a = clamp(F + 0.035 + 0.16 * edge, 0.0, 1.0);
  gl_FragColor = vec4(col, a);                                                     // premultiplied: the blend is ONE, ONE_MINUS_SRC_ALPHA
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// injected into the kit's baked material (materials.js BAKED_FRAG) for everything that reaches below the water line
const WET_DECL = /* glsl */`
uniform float uWaterY, uWTime, uScatK;
uniform vec3 uCaus, uAbs, uScat, uLampPos, uLampCol;
float poolCaustic(vec3 P) {
  vec2 p = P.xz * 8.5 + P.y * vec2(2.9, 3.7); float t = uWTime;
  vec2 q = p + 1.7 * vec2(sin(p.y * 0.71 + t * 0.9), cos(p.x * 0.63 - t * 0.7));
  float a = sin(q.x * 1.3 + t) + sin(q.y * 1.7 - t * 1.2) + sin((q.x + q.y) * 0.9 + t * 0.6) + sin((q.x - q.y) * 1.1 - t * 0.8);
  vec2 r = q * 2.3 + 7.0;
  float b = sin(r.x * 1.3 - t * 1.1) + sin(r.y * 1.7 + t * 1.3) + sin((r.x + r.y) * 0.9 - t * 0.7) + sin((r.x - r.y) * 1.1 + t * 0.9);
  return 0.72 * pow(clamp(1.0 - abs(a) * 0.55, 0.0, 1.0), 4.0) + 0.28 * pow(clamp(1.0 - abs(b) * 0.55, 0.0, 1.0), 4.0);
}`;
const WET_LIGHT = /* glsl */`
  float wetDepth = uWaterY - vP.y;
  if (wetDepth > 0.0) {      // caustics: only where the composited light is about as bright as direct sun
    float sunLum = dot(uCaus, vec3(0.3333)) + 1e-4;
    float lit = smoothstep(0.55, 1.05, dot(irr, vec3(0.3333)) / (sunLum * 1.1));
    col += albedo * uCaus * (poolCaustic(vP) - 0.10) * lit * (0.35 + 0.65 * clamp(normalize(vN).y, 0.0, 1.0)) * smoothstep(0.0, 0.08, wetDepth);
  }`;
const WET_FOG = /* glsl */`
  if (wetDepth > 0.0) {      // seen through water: the red goes first, with the length of the way through it
    vec3 Vd = normalize(vP - cameraPosition);
    float path = min(wetDepth / max(-Vd.y, 0.14), 7.0) + wetDepth * 0.7;
    vec3 Tw = exp(-uAbs * path);
    vec3 dl = vP - uLampPos;
    vec3 glow = uLampCol / (1.0 + 1.6 * dot(dl, dl));
    col = col * Tw + (uScat + glow) * (1.0 - exp(-uScatK * path));
  }`;
const BOB_DECL = /* glsl */`
uniform vec4 uBobA, uBobB;      // x = item id, yzw = (lift, tilt about z, tilt about x)
uniform vec4 uBobCA, uBobCB;    // xz = centre
vec3 bobOf(float item, vec3 wp) {
  vec4 b = abs(item - uBobA.x) < 0.5 ? uBobA : (abs(item - uBobB.x) < 0.5 ? uBobB : vec4(0.0));
  vec4 c = abs(item - uBobA.x) < 0.5 ? uBobCA : uBobCB;
  return vec3(0.0, b.y + b.z * (wp.x - c.x) + b.w * (wp.z - c.z), 0.0);
}`;
const SKY_FRAG = /* glsl */`
precision highp float; varying vec2 vUv;
uniform sampler2D map; uniform vec3 uTint, uHor; uniform float uNight, uLevel; uniform vec2 uMoon; uniform float uSpan;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 c = texture2D(map, vUv).rgb * uTint;
  float el = vUv.y;                                               // 0 at the dome's lower edge .. 1 at the zenith
  float du = vUv.x - uMoon.x; du -= floor(du + 0.5);
  float toSun = exp(-du * du * 30.0);
  c += uHor * pow(clamp(1.0 - el, 0.0, 1.0), 5.0) * (0.35 + 0.65 * toSun);       // the glow along the horizon, strongest below the sun
  if (uNight > 0.001) {
    vec2 g = vUv * vec2(520.0, 150.0); vec2 id = floor(g); float h = h21(id);
    vec2 o = fract(g) - 0.5 - (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.6;
    float star = step(0.965, h) * smoothstep(0.16, 0.02, length(o)) * (0.35 + 0.65 * h21(id + 1.3));
    c += vec3(0.85, 0.90, 1.0) * star * uNight * smoothstep(0.12, 0.30, el) * 0.9;
    vec2 md = vec2(du * 6.2832 * cos((el * uSpan - 0.14)), (vUv.y - uMoon.y) * uSpan);
    float m = length(md);
    c += vec3(0.95, 0.96, 1.0) * uNight * uNight * (smoothstep(0.022, 0.017, m) * 1.6 + 0.10 * exp(-m * m * 60.0));
  }
  gl_FragColor = vec4(c * uLevel, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const TREES_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D map; uniform vec3 uColor; uniform float uI;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(uColor * t.rgb * uI, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const UV_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export default {
  id: 'pool',
  loading: 'Loading the backyard…',
  toneMapping: 'neutral',
  items: {
    sky: { label: 'Sky', mode: 'instant', verb: 'Click to change the time of day', nohl: true },
    trees: { ...hover('Trees', 'Maples and spruce on the lots behind. The cicadas are in there somewhere.'), nohl: true, nopick: true },      // picked below, by the texture's alpha
    beyond: { ...hover('Next door', 'The neighbours\' lawn. Theirs has no pool.'), nohl: true },
    roof: hover('Roof', 'Asphalt shingles, redone in \'94.'),
    house: hover('The house', 'Yellow clapboard, two storeys. The bedroom with the computer is upstairs.'),
    foundation: hover('Foundation', 'Poured concrete.'),
    windows: { label: 'Windows', mode: 'instant', verb: 'Click to switch the lights inside', text: 'The kitchen, propped open over the sink, and the bedrooms above.' },
    kitchen: { label: 'Kitchen', mode: 'instant', verb: 'Click to switch the lights inside', text: 'Through the open window: the sink, and supper on the stove.' },
    shutters: hover('Shutters', 'Dark green, and purely for show: they do not close.'),
    sliding_door: { label: 'Sliding door to the kitchen', mode: 'instant', verb: 'Click to go into the kitchen', text: 'Mind the track.' },
    doorstep: hover('Step', 'Concrete, and hot under bare feet by noon.'),
    porch_lamp: { label: 'Porch lamp', mode: 'instant', verb: 'Click to switch' },
    gate: hover('Gate', 'To the driveway. The latch sticks.'),
    fence: hover('Fence', 'Six feet of cedar: the town wants one round every pool.'),
    shed: hover('Shed', 'Pool chemicals, the mower, a deflated dinghy.'),
    lawn: hover('Lawn', 'Mown on Saturday.'),
    deck: hover('Pool deck', 'Broom-finished concrete. No running.'),
    stepping_stones: hover('Stepping stones', 'From the patio to the gate.'),
    flowerbed: hover('Flower bed', 'Bark mulch, renewed every spring.'),
    shrubs: hover('Hydrangeas', 'Blue where the soil is sour, pink where it is not.'),
    flowerpots: hover('Geraniums', 'Red ones, in terracotta.'),
    coping: hover('Coping', 'Precast bullnose, laid round the kidney in 1989.'),
    pool: hover('The pool', 'A kidney, three and a half feet at the steps, six at the deep end.'),
    water: { ...hover('The pool'), nohl: true, nopick: true },
    pool_steps: hover('Pool steps', 'Three of them. The top one is where you sit.'),
    ladder: hover('Ladder', 'Stainless, at the deep end.'),
    skimmer: hover('Skimmer', 'It swallows leaves, and once a frog.'),
    pool_fittings: hover('Pool fittings', 'Returns and the main drain.'),
    pool_light: { label: 'Pool light', mode: 'instant', verb: 'Click to switch' },
    loungers: hover('Sun loungers', 'Angled at the afternoon sun.'),
    towel: hover('Towel', 'Still damp.'),
    cooler: hover('Cooler', 'Ice, cans of soda, two ice pops.'),
    table: hover('Patio table', 'White resin, with a hole for the umbrella.'),
    chairs: hover('Chairs', 'They stack. They also stick to your legs.'),
    umbrella: hover('Umbrella', 'Teal and white. It gets cranked down when the wind picks up.'),
    rc_tx: { label: 'Transmitter', mode: 'instant', verb: 'Click to drive the boat', text: 'Two sticks and an aerial.' },
    rc_boat: { label: 'RC boat', mode: 'instant', verb: 'Click to drive it', text: 'A birthday present, fast enough to worry the floater.' },
    drinks: hover('Lemonade', 'From powder. The ice is long gone.'),
    grill: hover('Grill', 'A kettle grill. Burgers on Sunday.'),
    grill_lid: hover('Grill', 'A kettle grill. Burgers on Sunday.'),
    hose: hover('Garden hose', 'Tops the pool up after a hot week.'),
    swim_ring: hover('Swim ring', 'Pink, and slowly losing air.'),
    beach_ball: hover('Beach ball', 'Six panels, one slow leak.'),
    noodles: hover('Pool noodles', 'Good for floating. Better for sword fights.'),
    chlorinator: hover('Chlorine floater', 'Drifts about with a tablet inside.'),
    dive_rings: hover('Dive rings', 'Thrown in to be fetched from the bottom.'),
    kickboard: hover('Kickboard', 'From swimming lessons at the town pool.'),
    leaf_net: hover('Leaf net', 'A daily job from September on.'),
    toys: hover('Toys'),
    string_lights: { label: 'String lights', mode: 'instant', verb: 'Click to switch' },
  },
  lights: {
    sun: { layers: ['sun'], gain: 1.0, on: 1, proxy: 0.42 },
    sky: { layers: ['sky'], gain: 1.0, on: 1, proxy: 0.55 },
    poollight: { layers: ['poollight'], gain: 1.0, on: false, item: 'pool_light', proxy: 0.25 },
    porch: { layers: ['porch'], gain: 1.0, on: false, item: 'porch_lamp', proxy: 0.05 },
    string: { layers: ['string'], gain: 1.4, on: false, item: 'string_lights', proxy: 0.15 },
    house: { layers: ['house'], gain: 1.0, on: false, item: ['windows', 'kitchen'], label: 'Lights inside', proxy: 0.05 },
  },
  fx: {
    fx_poollight: { light: 'poollight', intensity: 9, off: 0.035 },
    fx_porch_bulb: { light: 'porch', intensity: 14, off: 0.03 },
    fx_string_bulbs: { light: 'string', intensity: 10, off: 0.04 },
    fx_house_glow: { light: 'house', intensity: 0.85, off: 0.0 },
    fx_house_glow_win: { light: 'house', intensity: 0.85, off: 0.0 },
    fx_kitchen_light: { light: 'house', intensity: 3.0, off: 0.04 },
  },
  exposure: 1.0,
  autoExposure: () => NOW.exp,
  // the last word on the daylight layers: the time of day (levels stay usable: ?sun=0, ?sky=0.3)
  tint(tints, { level }) {
    tints.sun.setRGB(NOW.sun[0], NOW.sun[1], NOW.sun[2]).multiplyScalar(NOW.sunG * level.sun);
    tints.sky.setRGB(NOW.sky[0], NOW.sky[1], NOW.sky[2]).multiplyScalar(NOW.skyG * level.sky);
    if (afterTint) afterTint(tints, level);
  },
  features: ['doors', rcFeature],

  setup(ctx) {
    const { THREE, meta, scene, camera } = ctx, P = meta.pool, b2t = ctx.b2t;
    const WATER_Y = P.water;
    const quiet = ctx.still ? 0 : (ctx.reduceMotion ? 0.3 : 1);          // ?still freezes the water; reduced motion slows it
    const T = { wet: 0, bob: 0, composites: 0 };

    // ------------------------------------------------------------ sky dome and tree line
    const sky = ctx.fx.fx_sky, trees = ctx.fx.fx_trees, S = meta.sky;
    const span = (90 - S.e0_deg) * Math.PI / 180;
    const skyU = { map: { value: sky ? sky.material.uniforms.map.value : null }, uTint: { value: new THREE.Color(1, 1, 1) }, uHor: { value: new THREE.Color(0, 0, 0) },
      uNight: { value: 0 }, uLevel: { value: 1 }, uSpan: { value: span },
      uMoon: { value: new THREE.Vector2((((S.sun_az_deg % 360) + 360) % 360) / 360, (S.sun_el_deg - S.e0_deg) / (90 - S.e0_deg)) } };
    if (sky) { sky.material = new THREE.ShaderMaterial({ name: 'fx_sky', uniforms: skyU, vertexShader: UV_VERT, fragmentShader: SKY_FRAG, side: THREE.DoubleSide }); }
    const treeU = { map: { value: trees ? trees.material.uniforms.map.value : null }, uColor: { value: new THREE.Color(1, 1, 1) }, uI: { value: 1 } };
    if (trees) trees.material = new THREE.ShaderMaterial({ name: 'fx_trees', uniforms: treeU, vertexShader: UV_VERT, fragmentShader: TREES_FRAG, side: THREE.DoubleSide });

    // The tree line is a strip with the crowns cut out by alpha: picked here, so that the sky between the trees is the sky.
    const ring = S.tree_ring, ringC = b2t(S.center), treeHit = new THREE.Vector3();
    let treeA = null, treeW = 0, treeH = 0;
    try {
      const img = treeU.map.value && treeU.map.value.image;
      if (img) { treeW = 512; treeH = 256; const cv = document.createElement('canvas'); cv.width = treeW; cv.height = treeH;
        const g2 = cv.getContext('2d', { willReadFrequently: true }); g2.drawImage(img, 0, 0, treeW, treeH);
        const d = g2.getImageData(0, 0, treeW, treeH).data; treeA = new Uint8Array(treeW * treeH); for (let i = 0; i < treeA.length; i++) treeA[i] = d[i * 4 + 3]; }
    } catch (e) { treeA = null; }
    const flipV = !!(treeU.map.value && treeU.map.value.flipY === false);      // glTF textures: v runs down the image
    function pickTrees(ray) {
      const ox = ray.origin.x - ringC.x, oz = ray.origin.z - ringC.z, dx = ray.direction.x, dz = ray.direction.z;
      const a = dx * dx + dz * dz; if (a < 1e-9) return null;
      const b = ox * dx + oz * dz, c = ox * ox + oz * oz - ring.r * ring.r, disc = b * b - a * c; if (disc < 0) return null;
      const t = (-b + Math.sqrt(disc)) / a; if (t <= 0) return null;
      const y = ray.origin.y + ray.direction.y * t; if (y < ring.z0 || y > ring.z1) return null;
      if (treeA) {
        const ang = Math.atan2(-(oz + dz * t), ox + dx * t), u = ((ang / (2 * Math.PI)) * ring.repeat % 1 + 1) % 1, v = (y - ring.z0) / (ring.z1 - ring.z0);
        const px = Math.min(treeW - 1, Math.floor(u * treeW)), py = Math.min(treeH - 1, Math.floor((flipV ? 1 - v : v) * treeH));
        if (treeA[py * treeW + px] < 128) return null;
      }
      return { key: 'trees', sub: 0, dist: t, point: treeHit.copy(ray.direction).multiplyScalar(t).add(ray.origin) };
    }

    // ------------------------------------------------------------ what lies under water
    const lamp = b2t(P.light.pos);
    const WET = {
      uWaterY: { value: WATER_Y }, uWTime: { value: 0 }, uScatK: { value: 0.20 },
      uCaus: { value: new THREE.Color(0, 0, 0) }, uAbs: { value: new THREE.Vector3(0.30, 0.070, 0.042) }, uScat: { value: new THREE.Color(0, 0, 0) },
      uLampPos: { value: lamp }, uLampCol: { value: new THREE.Color(0, 0, 0) },
    };
    const itemId = (key) => (meta.items.find((i) => i.key === key) || {}).id || -1;
    const centreOf = (what) => { const c = (meta.rc.colliders || []).find((k) => k.what === what); return c ? new THREE.Vector4((c.min[0] + c.max[0]) / 2, 0, -(c.min[1] + c.max[1]) / 2, 0) : new THREE.Vector4(); };
    const BOB = { uBobA: { value: new THREE.Vector4(itemId('swim_ring'), 0, 0, 0) }, uBobB: { value: new THREE.Vector4(itemId('chlorinator'), 0, 0, 0) },
      uBobCA: { value: centreOf('swim_ring') }, uBobCB: { value: centreOf('chlorinator') } };
    const put = (src, at, code, before = true) => { if (!src.includes(at)) throw new Error(`pool: the baked shader changed (no "${at}")`); return src.replace(at, before ? code + '\n' + at : at + '\n' + code); };
    const BOBBERS = new Set(['pool_pink', 'pool_white_plastic', 'pool_blue']);
    scene.traverse((o) => {
      const m = o.material;
      if (!o.isMesh || !o.userData.atlasKey || !m || !m.isShaderMaterial) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const wet = o.userData.atlasKey === 'E' || o.geometry.boundingBox.min.y < WATER_Y - 0.01;
      if (wet && !m.userData.wet) {
        m.userData.wet = true; T.wet++;
        Object.assign(m.uniforms, WET);
        let f = put(m.fragmentShader, 'void main() {', WET_DECL);
        f = put(f, 'if (uDebug > 0.5) col = irr * 0.5;', WET_LIGHT);
        f = put(f, 'float hl = (uHover.x', WET_FOG);
        m.fragmentShader = f;
      }
      if (o.userData.atlasKey === 'B' && BOBBERS.has(m.name) && !m.userData.bob) {
        m.userData.bob = true; T.bob++;
        Object.assign(m.uniforms, BOB);
        let v = put(m.vertexShader, 'void main() {', BOB_DECL);
        v = put(v, 'vec4 wp = modelMatrix * vec4(pos, 1.0);', '  wp.xyz += bobOf(_item, wp.xyz);', false);
        m.vertexShader = v;
      }
      if (m.userData.wet || m.userData.bob) m.needsUpdate = true;
    });
    // the window panes: slate-blue glass with a 20 % mirror of the yard (the baked material treats spec >= 0.7 as a tinted
    // metal and the pane's own colour is nearly black; uMetal 1.2 keeps a third of the diffuse, so a pane that mirrors
    // something dark still reads as glass in daylight)
    // the lit rooms are drawn over the panes by adding light, so that an unlit window is just its glass
    for (const n of ['fx_house_glow', 'fx_house_glow_win']) { const g = ctx.fx[n]; if (g) { Object.assign(g.material, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }); g.renderOrder = 2; } }
    const glass = ctx.matByName.pool_glass;
    if (glass) { glass.uniforms.uColor.value.setRGB(0.16, 0.19, 0.24); glass.uniforms.uMetal.value = 1.2; glass.uniforms.uSpec.value = 1.0; }

    // ------------------------------------------------------------ the water surface
    const water = ctx.fx.fx_pool_water;
    const SURF = {
      uTime: { value: 0 }, uRipple: { value: 1 }, uSunDir: { value: b2t(S.sun_dir).multiplyScalar(-1).normalize() }, uSunCol: { value: new THREE.Color(0, 0, 0) },
      uAmb: { value: new THREE.Color(0, 0, 0) }, uFilm: { value: new THREE.Color(0, 0, 0) },
      tEnv: { value: ctx.envTexture(0) }, uEnvPos: ctx.shared.uEnvPos, uBoxMin: ctx.shared.uBoxMin, uBoxMax: ctx.shared.uBoxMax, uEnvScale: ctx.shared.uEnvScale, uPackSqrt: ctx.shared.uPackSqrt,
    };
    if (water) {
      const g = water.geometry, pos = g.attributes.position, edge = new Float32Array(pos.count), v = new THREE.Vector3();
      const rim = P.outline.map((p) => [p[0], -p[1]]);
      water.updateMatrixWorld(true);
      for (let i = 0; i < pos.count; i++) {       // 1 on the outline, 0 at the fan's centre
        v.fromBufferAttribute(pos, i).applyMatrix4(water.matrixWorld);
        let d = 1e9; for (let k = 0; k < rim.length; k++) d = Math.min(d, Math.hypot(v.x - rim[k][0], v.z - rim[k][1]));
        edge[i] = d < 0.25 ? 1 : 0;
      }
      g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1));
      water.material = new THREE.ShaderMaterial({ name: 'fx_pool_water', uniforms: SURF, vertexShader: SURFACE_VERT, fragmentShader: SURFACE_FRAG,
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
      water.renderOrder = 5;
    }

    // ------------------------------------------------------------ time of day
    let phase = 0, tod = 0, todTarget = 0, lampsOn = false;
    const applyLamps = (on) => { if (on === lampsOn) return; lampsOn = on; for (const n of LAMPS) ctx.setLight(n, on); };
    afterTint = (tints, level) => {
      T.composites++;
      skyU.uTint.value.setRGB(NOW.dome[0], NOW.dome[1], NOW.dome[2]); skyU.uHor.value.setRGB(NOW.hor[0], NOW.hor[1], NOW.hor[2]);
      skyU.uNight.value = NOW.night; skyU.uLevel.value = 0.02 + 0.98 * level.sky;
      treeU.uColor.value.setRGB(NOW.trees[0], NOW.trees[1], NOW.trees[2]); treeU.uI.value = 0.02 + 0.98 * level.sky;
      const sun = tints.sun, sk = tints.sky, pl = tints.poollight, day = 1 - NOW.night;
      WET.uCaus.value.setRGB(sun.r, sun.g, sun.b).multiplyScalar(0.60 * day + 0.25 * NOW.night);      // moonlight ripples too, faintly
      // what the water itself scatters back: its own blue-green under the light that falls into it
      WET.uScat.value.setRGB(0.10 * (sun.r * 0.5 + sk.r * 0.6) + 0.05 * pl.r, 0.40 * (sun.g * 0.5 + sk.g * 0.6) + 0.26 * pl.g, 0.50 * (sun.b * 0.5 + sk.b * 0.6) + 0.32 * pl.b);
      WET.uLampCol.value.setRGB(pl.r * 0.10, pl.g * 0.42, pl.b * 0.50);
      SURF.uSunCol.value.copy(sun); SURF.uAmb.value.copy(sk);
      SURF.uFilm.value.setRGB(0.25 * (sun.r * 0.4 + sk.r), 0.75 * (sun.g * 0.4 + sk.g), 0.85 * (sun.b * 0.4 + sk.b));
    };
    function setPhase(i, instant = false) {
      const n = ((i % 4) + 4) % 4;
      todTarget += ((n - (((todTarget % 4) + 4) % 4)) + 4) % 4;      // always forwards: night runs on into the afternoon
      phase = n;
      if (instant || ctx.still || ctx.reduceMotion) { tod = todTarget = n; mixPhases(tod); }
      applyLamps(PHASES[n].lamps);
      ctx.lightsDirty();
    }
    const q = parseInt(ctx.Q.get('tod') || '0', 10);
    if (q > 0 && q < 4) { phase = q; tod = todTarget = q; mixPhases(q); if (PHASES[q].lamps) { lampsOn = true; for (const n of LAMPS) if (!ctx.Q.has(n)) ctx.setLight(n, true); } }
    ctx.lightsDirty();
    const skyName = () => `Sky — ${PHASES[phase].name}`;

    // ------------------------------------------------------------ the boat
    const rcw = rcFromBlender({ colliders: meta.rc.colliders, bounds: meta.rc.bounds, spawn: meta.rc.spawn });
    const B = meta.bounds;
    const waterHeight = (x, z, t) => WATER_Y + (0.006 * Math.sin(x * 1.9 + t * 1.5) + 0.004 * Math.sin(z * 2.7 - t * 2.1 + 1.0)) * (quiet > 0 ? 1 : 0);
    const boat = createVehicle('boat', { THREE, scene, colliders: rcw.colliders, bounds: rcw.bounds, spawn: rcw.spawn, waterY: WATER_Y, waterHeight,
      material: ctx.proxyMaterial, wakeRenderOrder: 6, colors: { body: '#d8362a' },
      cameraBounds: { min: [B.lo[0], 0.16, -B.hi[1]], max: [B.hi[0], 3.0, -B.lo[1]] } });
    const audio = createRcAudio();
    const sticks = createRcInput(ctx.canvas, { audio, onMute: (m) => ctx.say('RC boat', m ? 'Sound off.' : 'Sound on.', 'M = sound', 'rc_boat', 1800) });
    const boatItem = ctx.items.add('rc_boat', {}, new THREE.Box3());
    const ball = new THREE.Sphere(new THREE.Vector3(), Math.max(0.16, boat.radius * 1.1)), hitP = new THREE.Vector3();
    const ghost = new THREE.PerspectiveCamera(), from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    let driving = false, blend = 1, clockT = 0, coast = 0;
    const mode = {
      id: 'boat', backLabel: 'Put the transmitter down',
      update(dt) {
        boat.update(dt, sticks.read(dt), clockT);
        audio.update(boat);
        if (blend < 1) {       // the first second: from where the visitor stood to the chase camera
          blend = Math.min(1, blend + dt / 0.9);
          boat.chase(ghost, dt);
          const e = blend < 0.5 ? 4 * blend * blend * blend : 1 - Math.pow(-2 * blend + 2, 3) / 2;
          camera.position.lerpVectors(from.pos, ghost.position, e); camera.quaternion.slerpQuaternions(from.quat, ghost.quaternion, e);
        } else boat.chase(camera, dt);
      },
      requestExit() { leaveBoat(); },
    };
    function enterBoat() {
      if (driving || !ctx.modes.enter(mode)) return false;
      driving = true; sticks.enabled = true;
      from.pos.copy(camera.position); from.quat.copy(camera.quaternion);
      blend = ctx.still || ctx.reduceMotion ? 1 : 0;
      boat.chase(ghost, 0, { snap: true });
      if (blend >= 1) boat.chase(camera, 0, { snap: true });
      ctx.say('RC boat', matchMedia('(pointer: coarse)').matches ? 'Drag to steer. A second finger is the boost.' : 'W A S D or the arrow keys steer. Space is the boost.', 'M = sound · Esc = back', 'rc_boat', 5200);
      return true;
    }
    function leaveBoat() {
      if (!driving) return;
      driving = false; sticks.enabled = false; audio.stop(); coast = 4;
      ctx.modes.leave({ fly: ctx.still || ctx.reduceMotion ? 0 : 900 });
    }

    // ------------------------------------------------------------ per frame
    const lift = (t, a, b) => 0.005 * Math.sin(t * a) + 0.003 * Math.sin(t * b + 1.7);
    function update(dt, time) {
      clockT += dt * (quiet > 0 ? 1 : 0);
      const t = time * quiet;
      SURF.uTime.value = t; WET.uWTime.value = t * 1.15;
      BOB.uBobA.value.set(BOB.uBobA.value.x, lift(t, 1.5, 2.3), 0.012 * Math.sin(t * 1.1), 0.010 * Math.sin(t * 1.4 + 0.6));
      BOB.uBobB.value.set(BOB.uBobB.value.x, lift(t, 1.9, 2.9), 0.03 * Math.sin(t * 1.6 + 2.0), 0.03 * Math.sin(t * 1.3));
      if (tod !== todTarget) {
        tod = Math.min(todTarget, tod + dt / 2.6);
        if (tod === todTarget) { tod = todTarget = ((todTarget % 4) + 4) % 4; }
        mixPhases(tod); ctx.lightsDirty();
      }
      if (!driving) { boat.update(dt, null, clockT); if (coast > 0) coast -= dt; }
      const p = boat.pose.position; ball.center.set(p.x, p.y + 0.04, p.z);
      boatItem.box.setFromCenterAndSize(ball.center, hitP.set(0.5, 0.25, 0.5));
    }

    return {
      RUN: {
        sky: () => { setPhase(phase + 1); ctx.say(skyName(), '', 'Click to change the time of day', 'sky', 2600); },
        rc_tx: () => enterBoat(), rc_boat: () => enterBoat(),
      },
      DESCRIBE: { sky: () => ({ name: skyName(), text: '', hint: 'Click to change the time of day' }) },
      update,
      pick(ray) { const h = ray.intersectSphere(ball, hitP); return h ? { key: 'rc_boat', sub: 0, dist: h.distanceTo(ray.origin), point: h.clone() } : pickTrees(ray); },
      // the visitor started these: the time of day changing, a boat still gliding after the transmitter was put down
      busy: () => tod !== todTarget || (!driving && coast > 0 && boat.moving),
      test: {
        get phase() { return phase; }, get phaseName() { return PHASES[phase].name; }, get tod() { return tod; }, setPhase, phases: PHASES.map((p) => p.name),
        get driving() { return driving; }, get lampsOn() { return lampsOn; }, enterBoat, leaveBoat, boat, sticks, audio,
        boatPose: () => { const p = boat.pose; return { x: p.position.x, y: -p.position.z, z: p.position.y, yaw: p.yaw, speed: p.speed, moving: boat.moving }; },      // Blender coordinates
        counts: T, waterY: WATER_Y, uniforms: { WET, SURF, BOB, skyU, treeU },
      },
    };
  },
};
