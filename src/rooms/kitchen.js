// The kitchen (blender/room_kitchen.py, room id `kitchen`). See the header of ../roomkit.js and docs/contracts.md section 8.
//   site/kitchen.html?assets=assets_kitchen      (after  tools/draft.sh kitchen scene=room_kitchen quality=draft features=none)
//
// What this file adds to the kit:
//   lights     six baked layers. The ceiling dome (the switch by the doorway, or the dome itself), the can over the sink and
//              the bulb under the range hood are clickable; the sun and sky come in through the slider and the sink window;
//              `living` is the lamp in the living room beyond the doorway (always on).
//              Opening state: late afternoon, sink light and hood light on (supper is on), ceiling light off.
//   glass      the slider's panes and the closed window panes are faint, see-through glass (fx meshes): the yard outside is
//              the unbaked fx_outside_* (ground, fence faces with the trees and the sky, painted from the pool scene's textures).
//   clocks     the microwave's green display says 5:22 like every other clock in the house (the colon blinks: ambient, not busy).
//   features   doors (features/doors.js: the doorway to the living room, the slider to the yard; reads meta.doors) and the
//              radio-controlled toys (features/living_rc.js, generic: reads meta.rc_toys; nothing is parked here, the toys
//              arrive from the living room). Both by name, so a missing or broken file is skipped with a warning.
// Query:       the kit's own (?still ?cam= ?ceiling=1 ?sink=0 ...).

const hover = (label, text = '') => ({ label, text, mode: 'hover' });
const sw = (label, text = '') => ({ label, text, mode: 'instant', verb: 'Click to switch' });

export default {
  id: 'kitchen',
  loading: 'Loading the kitchen…',
  items: {
    // the room
    wall: hover('Wall', 'Butter yellow. It was in a magazine.'), border: hover('Wallpaper border', 'Ivy and gingham, put up one long Saturday.'),
    floor: hover('Linoleum', 'Red and cream squares. It shows every crumb.'), ceiling: hover('Ceiling'),
    window: hover('Window over the sink', 'The bottom half of the right one is propped open for the breeze.'),
    valance: hover('Valance', 'Red gingham, to match the chair cushions.'), outside: { ...hover('The backyard', 'The patio, the pool, the fence that still needs staining.'), nohl: true },
    rug: hover('Rag rug', 'Braided, by the sink, where the drips land.'),
    blinds: hover('Vertical blinds', 'Pushed back. They clack when the door is open.'),
    // the two ways out (features/doors.js brings its own click-to-walk definitions for these)
    doorway: hover('Doorway to the living room', 'The television is on in there.'), slider: hover('Sliding door', 'Out to the patio. It sticks a little.'),
    door: hover('Door', 'Propped open all day.'),
    // walls
    clock: hover('Clock', 'Twenty-two past five.'), calendar: hover('Calendar', 'October 1998. Dentist on the ninth, Grandma on the twenty-second.'),
    phone: hover('Wall phone', 'The cord stretches to the stove, just.'),
    // appliances
    fridge: hover('Refrigerator', 'Almond, humming. Somebody put the ice trays back empty.'),
    drawing: hover('Drawing', 'Our house, in crayon. The sun is very happy about it.'),
    fridge_notes: hover('Fridge door', 'The lunch menu, a grocery list, a school photo, Aunt Bev\'s chili, the pizza number.'),
    range: hover('Range', 'Four coil burners. The back left one is the good one.'), range_knobs: hover('Burner knobs', 'Off, low, medium, high, and "smells hot".'),
    pot: hover('Stock pot', 'Chili, simmering since four.'), towel: hover('Dish towel'),
    microwave: hover('Microwave', 'It knows popcorn and reheat, and the time.'),
    dishwasher: hover('Dishwasher', 'Clean or dirty? Nobody is sure.'),
    sink: hover('Sink', 'Double, stainless. Somebody has to dry.'), faucet: hover('Faucet', 'One lever. It drips if you push it too far left.'),
    sink_things: hover('Dish soap and spoons'), toaster: hover('Toaster', 'Two slots, one of them works.'),
    cookie_jar: hover('Cookie jar', 'Empty. Suspiciously.'), canisters: hover('Canisters', 'Flour, sugar, coffee.'), paper_towels: hover('Paper towels'),
    plant: hover('African violet', 'On the sill since Mother\'s Day.'),
    // furniture
    table: hover('Kitchen table', 'Oak, round. Homework happens here.'), chairs: hover('Chairs'), cushions: hover('Chair cushions', 'Tie-on, gingham.'),
    fruit_bowl: hover('Fruit bowl', 'Apples from the orchard trip, and bananas going spotty.'), table_things: hover('Napkins, salt and pepper'),
    cabinets: hover('Cabinets', 'Pots, pans, and the lid that fits nothing.'), cabinets_upper: hover('Cabinets', 'Glasses on the left, mugs on the right.'),
    counter: hover('Counter', 'Almond laminate.'), backsplash: hover('Tile', 'One of them has a blue flower. Nobody remembers why.'),
    // lights (wired to the layers below)
    light_switch: sw('Light switch'), ceiling_light: sw('Ceiling light'), sink_light: sw('Light over the sink'),
    range_hood: sw('Range hood', 'The fan only has one speed: loud.'),
  },
  // light name -> baked layers; proxy = weight in the ambient colour of things drawn live (the RC toys)
  lights: {
    sun: { layers: ['sun'], gain: 1.0, on: 1, proxy: 0.12 },
    sky: { layers: ['sky'], gain: 1.3, on: 1, proxy: 0.55 },
    ceiling: { layers: ['ceiling'], gain: 0.8, on: false, item: ['light_switch', 'ceiling_light'], label: 'Ceiling light', proxy: 0.45 },
    sink: { layers: ['sink'], gain: 0.8, on: true, item: 'sink_light', label: 'Light over the sink', proxy: 0.15 },
    hood: { layers: ['hood'], gain: 0.9, on: true, item: 'range_hood', label: 'Range hood light', proxy: 0.06 },
    living: { layers: ['living'], gain: 0.9, on: 1, proxy: 0.04 },
  },
  fx: {
    fx_dome: { light: 'ceiling', intensity: 3.2, off: 0.05 }, fx_can_lens: { light: 'sink', intensity: 6, off: 0.05 },
    fx_hood_lens: { light: 'hood', intensity: 4, off: 0.05 }, fx_stub_shade: { light: 'living', intensity: 1.8, off: 0.0 },
    fx_outside_yard: { light: 'sky', intensity: 1.0, off: 0.03 }, fx_outside_fence: { light: 'sky', intensity: 1.05, off: 0.03 },
  },
  exposure: 1.05,
  features: ['doors', 'living_rc'],

  setup(ctx) {
    const { THREE } = ctx;
    const quiet = ctx.still || ctx.reduceMotion;
    // ---- glass: faint, see-through, a touch of sky in it; it still answers the pointer (the slider is the way out)
    for (const name of ['fx_slider_glass', 'fx_win_glass']) {
      const m = ctx.fx[name];
      if (!m) continue;
      m.material = new THREE.MeshBasicMaterial({ name, color: 0xd4e2ec, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
      m.renderOrder = 2;
    }
    // ---- the microwave clock: 5:22 in green, the colon blinking once a second
    const clock = ctx.fx.fx_micro_clock;
    let draw = null, colon = true;
    if (clock) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
      const g = cv.getContext('2d');
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false;
      draw = (on) => {
        g.fillStyle = '#030805'; g.fillRect(0, 0, 256, 96);
        g.fillStyle = '#5cff9a'; g.font = 'bold 66px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(on ? '5:22' : '5 22', 128, 52);
        tex.needsUpdate = true;
      };
      draw(true);
      clock.material = ctx.emissiveMaterial({ map: tex, color: 0xffffff, intensity: 1.4 });
      clock.material.name = 'fx_micro_clock';
    }
    return {
      update(dt, t) {
        if (!draw || quiet) return;
        const on = (t % 1.0) < 0.55;
        if (on !== colon) { colon = on; draw(on); }
      },
      busy: () => false,
      test: { get colon() { return colon; } },
    };
  },
};
