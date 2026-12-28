// The living room (blender/room_living.py, room id `living`). See the header of ../roomkit.js.
//   site/living.html?assets=assets_living      (after  tools/draft.sh living scene=room_living quality=draft features=none)
//
// What this file adds to the kit:
//   lights     six baked layers. Floor lamp, table lamp and the fan's light kit (also the switch by the door) are
//              clickable; the `tv` layer belongs to features/living_tv.js, which colours it with the picture.
//              Opening state: late afternoon, both lamps on, ceiling light off, the television on (silent).
//   time       click a window: late afternoon -> dusk -> night. Sun and sky layers and the view outside follow.
//   exposure   the eye adapts: with the lamps off and the daylight gone the television's glow lights the room.
//   shades     the two fabric lamp shades glow with their lamp and are plain cloth when it is off; the VCR blinks 12:00;
//              the answering machine blinks its one message. All ambient: none of it reports `busy`.
//   kitchen    the front door stands open: beyond it a stub of the kitchen (its own light layer, `kitchen`, always on). The
//              doorway is item `doorway_kitchen`, meta.doors (features/doors.js walks you through); meta.rc.portals lets the
//              RC toys go through it.
//   features   the model railway (portable, features/train.js; one tunnel, to the bedroom); walking through doors
//              (features/doors.js); the television, its remote, the couch seats and the game console (features/living_tv.js);
//              board games on the coffee table (features/living_board.js); the radio-controlled helicopter and car
//              (features/living_rc.js).
// Query:       ?tod=0..2 start at that time of day · the kit's own (?still ?cam= ?lamp=0 ...).
import tvFeature from '../features/living_tv.js';
import boardFeature from '../features/living_board.js';
import rcFeature from '../features/living_rc.js';

const hover = (label, text = '') => ({ label, text, mode: 'hover' });
const sw = (label) => ({ label, mode: 'instant', verb: 'Click to switch' });
const win = (label, text) => ({ label, text, mode: 'instant', verb: 'Click to change the time of day' });
const sit = (label, text, verb = 'Click to sit down') => ({ label, text, mode: 'instant', verb });

const TIMES = [
  { name: 'late afternoon', sun: 1.0, sky: 1.0 },
  { name: 'dusk', sun: 0.0, sky: 0.34 },
  { name: 'night', sun: 0.0, sky: 0.045 },
];
let tvColor = null;            // the television's light colour (set in setup): part of what the eye adapts to
let outside = [];              // uColor of the two views through the windows (set in setup)

const SHADE_VERT = /* glsl */`varying vec3 vP; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const SHADE_FRAG = /* glsl */`
precision highp float; varying vec3 vP;
uniform float uI, uY0, uY1, uBulbY; uniform vec3 uGlow, uFabric, uLight;
void main() {
  float d = (vP.y - uBulbY) / (uY1 - uY0);
  float shape = 0.50 + 0.50 * exp(-d * d * 5.0);                 // brightest at the height of the bulb
  float weave = 0.97 + 0.03 * sin(vP.y * 900.0);
  vec3 c = uFabric * uLight * 1.15 + uGlow * uI * shape * weave * (gl_FrontFacing ? 1.0 : 1.5);      // the inside faces the bulb
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export default {
  id: 'living',
  loading: 'Loading the living room…',
  items: {
    // the room itself
    wall: hover('Wall', 'Cream paint, white trim.'), floor: hover('Floor', 'Oak strip, a little worn by the door.'), ceiling: hover('Ceiling'),
    rug: hover('Braided rug', 'Wool, oval, older than the house rules about shoes.'),
    window: win('Window', 'Six over six. The neighbours have their lights on.'), window_side: win('Side window', 'The low sun comes in here.'),
    curtains: hover('Curtains'), curtains_side: hover('Curtains'), outside: { ...win('Outside', 'Late October.'), nohl: true },
    heater: hover('Baseboard heater', 'Ticks when it comes on.'), door: hover('Door', 'Propped open, so the kitchen hears the television.'),
    doorway_kitchen: { label: 'Doorway to the kitchen', mode: 'instant', verb: 'Click to go into the kitchen', text: 'Linoleum, the fridge, the light left on.' }, thermostat: hover('Thermostat', 'Set to 68. Do not touch.'),
    clock: hover('Clock', 'Twenty past five.'),
    picture_lighthouse: hover('Lighthouse', 'A print of the point at sunset.'), picture_autumn: hover('Autumn hills', 'A barn, and every colour the trees have.'),
    picture_sailboats: hover('Sailboats', 'Three boats on the bay.'), picture_bridge: hover('Covered bridge', 'In the snow.'),
    // furniture
    couch: sit('Couch', 'Plaid, three seats.', 'Click to sit down and watch'), afghan: hover('Afghan', 'A ripple afghan, crocheted by hand.'), pillows: hover('Throw pillows'),
    armchair: sit('Armchair', 'The good seat.', 'Click to sit down and watch'),
    coffee_table: sit('Coffee table', 'Oak. The middle is kept clear for games.', 'Click to sit down to the game'),
    end_table: hover('End table'), tv_stand: hover('TV stand'), bookcase: hover('Bookcase'), game_shelf: hover('Game shelf'), sideboard: hover('Sideboard'),
    books: hover('Books'), games: hover('Board games', 'The ones nobody has out right now.'), tapes: hover('Video tapes', 'Mostly taped off the air.'),
    plant: hover('Corn plant', 'It likes this corner.'), basket: hover('Knitting basket', 'The next afghan.'), slippers: hover('Slippers'),
    mug: hover('Mug', 'Cocoa, gone cold.'), magazine: hover('TV listings', 'October 18 - 24, 1998.'), photos: hover('Family photos'),
    phone: hover('Answering machine', 'One new message.'), antenna: hover('Rabbit ears', 'For when the cable is out.'),
    helipad: { label: 'Landing pad', mode: 'instant', verb: 'Click to bring the helicopter home', text: 'Painted cardboard.' },
    car_bay: { label: 'Parking bay', mode: 'instant', verb: 'Click to bring the car home', text: 'Grey card and masking tape.' },
    // lights (wired to the layers below)
    floor_lamp: sw('Floor lamp'), table_lamp: sw('Table lamp'), ceiling_fan: sw('Ceiling fan light'), light_switch: sw('Light switch'),
    // the television, the console, the toys, the board game: features/living_*.js bring their own definitions
  },
  // light name -> baked layers. Gains are artistic; every light is its own layer, so they are exact.
  // proxy = the light's weight in the one ambient colour of things drawn live (the toys, the board, the train).
  lights: {
    sun: { layers: ['sun'], gain: 1.0, on: 1, proxy: 0.10 },
    sky: { layers: ['sky'], gain: 1.5, on: 1, proxy: 0.55 },
    lamp: { layers: ['lamp'], gain: 0.75, on: true, item: 'floor_lamp', proxy: 0.22 },
    table: { layers: ['table'], gain: 0.75, on: true, item: 'table_lamp', proxy: 0.20 },
    ceiling: { layers: ['ceiling'], gain: 0.55, on: false, item: ['ceiling_fan', 'light_switch'], label: 'Ceiling light', proxy: 0.40 },
    tv: { layers: ['tv'], gain: 5.0, on: 1, color: [0, 0, 0], proxy: 0.12 },          // coloured by features/living_tv.js, never switched here
    kitchen: { layers: ['kitchen'], gain: 1.0, on: 1, proxy: 0.03 },                 // the kitchen beyond the open door: always on
  },
  fx: {
    fx_lamp_shade: { light: 'lamp', intensity: 2.2, off: 0.0 }, fx_lamp_bulb: { light: 'lamp', intensity: 14, off: 0.02 },
    fx_table_shade: { light: 'table', intensity: 2.0, off: 0.0 }, fx_table_bulb: { light: 'table', intensity: 14, off: 0.02 },
    fx_fan_shade0: { light: 'ceiling', intensity: 4, off: 0.07 }, fx_fan_shade1: { light: 'ceiling', intensity: 4, off: 0.07 },
    fx_fan_shade2: { light: 'ceiling', intensity: 4, off: 0.07 }, fx_fan_shade3: { light: 'ceiling', intensity: 4, off: 0.07 },
    fx_backdrop: { light: 'sky', intensity: 1.5, off: 0.03 }, fx_backdrop_side: { light: 'sky', intensity: 1.5, off: 0.03 },
    fx_kitchen_light: { light: 'kitchen', intensity: 3.0, off: 0.05 },
  },
  exposure: 1.1,
  // The eye adapts to what is on: m is roughly the mean brightness of the room (layer means of the bake times the gains).
  autoExposure({ level }) {
    const tv = tvColor ? (tvColor.r + tvColor.g + tvColor.b) / 3 : 0;
    const m = 0.33 * level.lamp + 0.10 * level.table + 0.27 * level.ceiling + 0.06 * level.sun + 0.03 * level.sky + 0.26 * tv * level.tv;
    const lit = Math.min(1, m / 0.012), k = lit * lit * (3 - 2 * lit);          // with nothing on at all the eye gives up: a black room stays black
    return 1.2 + (Math.min(3.0, Math.max(0.72, 1 / (0.34 + 1.55 * m))) - 1.2) * k;
  },
  // the last word on the daylight layers: the low sun is orange already; the sky goes bluer as it fades
  tint(tints, { level }) {
    const f = 1 - level.sky; tints.sky.r *= 1 - 0.45 * f; tints.sky.g *= 1 - 0.25 * f;
    for (const c of outside) c.setRGB(1 - 0.72 * f, 1 - 0.60 * f, 1 - 0.25 * f);          // the afterglow outside goes blue, then nearly black
  },
  features: ['train', 'doors', tvFeature, boardFeature, rcFeature],

  setup(ctx) {
    const { THREE, meta } = ctx, b2t = ctx.b2t;
    const quiet = ctx.still || ctx.reduceMotion;
    ctx.living = { colliders: [] };                     // shared with the living_* features (extra obstacles for the toys, the television)
    tvColor = ctx.lights.tv.color;
    outside = ['fx_backdrop', 'fx_backdrop_side'].map((n) => ctx.fx[n]).filter(Boolean).map((m) => m.material.uniforms.uColor.value);

    // ---- touch: a finger that lifts also "leaves" the canvas, and the kit hides the label on pointerleave, so the label a tap
    // has just produced would be gone at once. Put it back (the kit still takes it away when its time is up).
    { const tipEl = document.querySelector('#tip'); let shown = false;
      document.addEventListener('pointerleave', (e) => { if (e.target === ctx.canvas) shown = !!tipEl && !tipEl.hidden; }, true);
      ctx.canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch' && shown && tipEl) setTimeout(() => { tipEl.hidden = false; }, 0); }); }      // after the kit's own handler, which is added later

    // ---- fabric lamp shades: cloth in the room's light, plus the lamp's glow (the kit drives uI from the light's level)
    const shade = (name, bulb, glow) => {
      const m = ctx.fx[name]; if (!m) return;
      const box = new THREE.Box3().setFromObject(m), uI = m.material.uniforms.uI;
      m.material = new THREE.ShaderMaterial({ name, vertexShader: SHADE_VERT, fragmentShader: SHADE_FRAG, side: THREE.DoubleSide,
        uniforms: { uI, uY0: { value: box.min.y }, uY1: { value: box.max.y }, uBulbY: { value: b2t(bulb).y }, uGlow: { value: new THREE.Color(glow) },
          uFabric: { value: new THREE.Color(0.78, 0.72, 0.60) }, uLight: ctx.shared.uProxyLight } });
    };
    shade('fx_lamp_shade', meta.lamps.lamp, 0xffd9a6);
    shade('fx_table_shade', meta.lamps.table, 0xffd49c);

    // ---- VCR clock: 12:00, blinking as it has since the last power cut
    const clock = ctx.fx.fx_vcr_clock;
    let clockU = null;
    if (clock) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 76;
      const g = cv.getContext('2d'); g.fillStyle = '#020807'; g.fillRect(0, 0, 256, 76);
      g.fillStyle = '#6ff5e6'; g.font = 'bold 54px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('12:00', 128, 40);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false;
      clock.material = ctx.emissiveMaterial({ map: tex, color: 0xffffff, intensity: 1.3 });
      clock.material.name = 'fx_vcr_clock'; clockU = clock.material.uniforms.uI;
    }
    const phoneU = ctx.fx.fx_side_phone_led ? ctx.fx.fx_side_phone_led.material.uniforms.uI : null;

    // ---- time of day (the windows)
    let time = 0;
    function setTime(i, announce = true) {
      time = ((i % TIMES.length) + TIMES.length) % TIMES.length;
      ctx.setLight('sun', TIMES[time].sun); ctx.setLight('sky', TIMES[time].sky);
      if (announce) ctx.say(`Window — ${TIMES[time].name}`, '', 'Click to change the time of day', 'window', 2600);
    }
    const q = parseInt(ctx.Q.get('tod') || '0', 10);
    if (q > 0 && q < TIMES.length) { time = q; if (!ctx.Q.has('sun')) ctx.setLight('sun', TIMES[q].sun); if (!ctx.Q.has('sky')) ctx.setLight('sky', TIMES[q].sky); }
    const cycle = () => setTime(time + 1);
    const tell = (label) => () => ({ name: `${label} — ${TIMES[time].name}`, text: '', hint: 'Click to change the time of day' });

    return {
      RUN: { window: cycle, window_side: cycle, outside: cycle },
      DESCRIBE: { window: tell('Window'), window_side: tell('Side window'), outside: tell('Outside') },
      update(dt, t) {
        if (clockU) clockU.value = quiet || (t % 1.0) < 0.6 ? 1.3 : 0.06;                 // one blink a second
        if (phoneU) phoneU.value = quiet || (t % 1.6) < 0.35 ? 3.0 : 0.15;
      },
      busy: () => false,
      test: { get time() { return time; }, get timeName() { return TIMES[time].name; }, setTime, times: TIMES.map((x) => x.name) },
    };
  },
};
