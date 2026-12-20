// Seasons: turning the wall calendar changes what is outside the window.
// main.js emits 'calendar' (month 0-11) on every page turn. The month picks a season; the season picks the panorama
// on the backdrop arc (site/static/seasons/<name>.jpg, drawn by tools/gen_textures_seasons.py) and a slight tint of the
// daylight (ctx.seasonTint). Autumn is the room as it was baked: the texture that came with the bake and neutral tints.
// Known limits: the lightmaps keep their dappled leaf shadows in winter, and the baked reflections keep the autumn trees.

const SEASON_OF = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
// Multipliers on the sun layer, the sky layer and the picture outside. Kept close to 1: the bake is an autumn evening.
const LOOK = {
  winter: { file: 'winter.jpg', sun: [0.76, 0.84, 0.98], sky: [0.92, 1.00, 1.12], backdrop: [0.95, 0.99, 1.06] },
  spring: { file: 'spring.jpg', sun: [1.00, 1.01, 0.96], sky: [1.00, 1.03, 1.00], backdrop: [1.00, 1.00, 1.00] },
  summer: { file: 'summer.jpg', sun: [1.04, 1.02, 0.93], sky: [0.94, 1.06, 0.92], backdrop: [1.00, 1.00, 1.00] },
  autumn: { file: null, sun: [1, 1, 1], sky: [1, 1, 1], backdrop: [1, 1, 1] },
};
const FADE_S = 0.7;

export default {
  id: 'seasons',
  needs: () => true,
  async create(ctx) {
    const { THREE, backdrop, seasonTint } = ctx;
    const mat = backdrop?.mat, mesh = backdrop?.mesh, orig = mat?.uniforms.map.value || null;
    if (!mat || !mesh || !orig || !seasonTint) return {};
    const cut = ctx.reduceMotion || ctx.still;
    const dir = './static/seasons/';

    // ---- pictures: loaded once, set up like the baked-in one, and uploaded ahead of their first use
    const tex = { autumn: orig }, loading = {};
    function load(name) {
      if (tex[name]) return Promise.resolve(tex[name]);
      return (loading[name] ||= ctx.texLoader.loadAsync(dir + LOOK[name].file).then((t) => {
        t.flipY = orig.flipY; t.colorSpace = orig.colorSpace; t.wrapS = orig.wrapS; t.wrapT = orig.wrapT; t.anisotropy = orig.anisotropy;
        if (!orig.isCompressedTexture) { t.minFilter = orig.minFilter; t.magFilter = orig.magFilter; t.generateMipmaps = orig.generateMipmaps; }
        t.name = name;
        t.needsUpdate = true; ctx.renderer.initTexture(t);
        return (tex[name] = t);
      }, (e) => { loading[name] = null; throw e; }));          // a later page turn may try again
    }
    let preloaded = null;
    const preload = () => (preloaded ||= (async () => { for (const n of ['winter', 'spring', 'summer']) await load(n).catch(() => {}); })());

    // ---- crossfade: for its duration the arc wears a two-picture copy of the backdrop material that shares the
    // original's colour and intensity uniforms, so the room's own time-of-day changes keep applying.
    const fadeMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: orig }, mapB: { value: orig }, uMix: { value: 0 }, uColor: mat.uniforms.uColor, uI: mat.uniforms.uI },
      vertexShader: mat.vertexShader,
      fragmentShader: /* glsl */`
        precision highp float; varying vec2 vUv; uniform sampler2D map, mapB; uniform float uMix, uI; uniform vec3 uColor;
        void main() {
          vec3 c = uColor * mix(texture2D(map, vUv).rgb, texture2D(mapB, vUv).rgb, uMix) * uI;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: mat.side,
    });
    const KEYS = ['sun', 'sky', 'backdrop'];
    const from = { sun: new THREE.Color(), sky: new THREE.Color(), backdrop: new THREE.Color() };
    const to = { sun: new THREE.Color(1, 1, 1), sky: new THREE.Color(1, 1, 1), backdrop: new THREE.Color(1, 1, 1) };
    let month = 9, wanted = 'autumn', shown = 'autumn', fade = 0, failed = false;      // fade: 0 = idle, else progress in (0, 1]

    function finish() {
      mat.uniforms.map.value = tex[shown]; mesh.material = mat; fade = 0;
      for (const k of KEYS) seasonTint[k].copy(to[k]);
      ctx.lightsDirty();
    }
    function show(name) {
      if (fade) finish();                                    // a page turned during a fade: land it, then go on from there
      if (name === shown) return;
      const L = LOOK[name];
      for (const k of KEYS) { from[k].copy(seasonTint[k]); to[k].fromArray(L[k]); }
      const prev = shown; shown = name;
      if (cut) return finish();
      fadeMat.uniforms.map.value = tex[prev]; fadeMat.uniforms.mapB.value = tex[name]; fadeMat.uniforms.uMix.value = 0;
      mesh.material = fadeMat; fade = 1e-6;
    }
    function want(name) {
      wanted = name;
      if (tex[name]) return show(name);
      load(name).then(() => { if (wanted === name) show(name); }, (e) => { if (!failed) { failed = true; console.warn('seasons: no picture for ' + name, e); } });
    }

    function setMonth(m) {
      const before = SEASON_OF[month]; month = ((m % 12) + 12) % 12;
      if (SEASON_OF[month] !== before) want(SEASON_OF[month]);
    }
    ctx.bus.on('calendar', setMonth);

    let started = false;
    return {
      // hovering the calendar: main.js's own label in autumn, a mention of the season otherwise (the label of the click
      // that turns the page, "<Month> 1998", is main.js's)
      DESCRIBE: {
        calendar: () => {
          const season = SEASON_OF[month], it = ctx.items.get('calendar');
          if (season === 'autumn' || !it) return undefined;
          return { name: it.label, text: `${it.text} It is ${season} outside.`, hint: ctx.examined === 'calendar' ? it.hint : 'Click to look closer' };
        },
      },
      update(dt) {
        if (!started) { started = true; preload(); }          // first rendered frame: the room is up, fetch the other seasons
        if (!fade) return;
        fade = Math.min(1, fade + dt / FADE_S);
        const k = fade * fade * (3 - 2 * fade);
        fadeMat.uniforms.uMix.value = k;
        for (const key of KEYS) seasonTint[key].copy(from[key]).lerp(to[key], k);
        ctx.lightsDirty();
        if (fade >= 1) finish();
      },
      busy: () => fade > 0,
      test: {
        get month() { return month; }, get season() { return SEASON_OF[month]; }, get shown() { return shown; }, get fading() { return fade > 0; },
        get picture() { const t = mat.uniforms.map.value; return t === orig ? 'original' : (t?.name || '?'); },      // what the backdrop material really shows
        get onMesh() { return mesh.material === mat; },
        get tint() { return Object.fromEntries(KEYS.map((k) => [k, seasonTint[k].toArray().map((v) => +v.toFixed(3))])); },
        get loaded() { return Object.keys(tex); }, get uI() { return mat.uniforms.uI.value; },
        preload, LOOK, SEASON_OF,
        set: (m) => { setMonth(m); },                          // the driver's shortcut for screenshots (the calendar page itself is not turned)
      },
    };
  },
};
