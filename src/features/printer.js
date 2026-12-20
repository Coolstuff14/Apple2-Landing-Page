// The dot matrix printer on the bookshelf (blender/feat_printer.py -> meta.printer). File > Print in Notepad or Paint
// (site/os/print.js) arrives here as 'os:print' with
//   job = { title, kind: 'text', text }  |  { title, kind: 'image', image: canvas | image | data URL }
// and is taken by setting job.accepted = true (job.queued = jobs ahead of it, job.where = where to look) before the event returns.
//
// A page is drawn once into a canvas the way nine pins and a ribbon would (5 x 7 dot characters, ordered dither for
// pictures) and then printed: the sheet is an unbaked strip that grows out of meta.printer.slot one head pass at a
// time. The canvas holds two forms, the previous page above the current one, and the strip shows the last form's
// worth of paper, so a second job pushes the first one up and over the rest like real fanfold. Nothing is uploaded
// per frame: the feed is the strip's length and UVs, the half-printed line is a mask in the shader.

const CW = 1140, CH = 840;                            // one 9.5 x 7 in form in canvas pixels, 120 to the inch
const EDGE = 60;                                      // tractor strip
const COLS = 80, CELL = 12, LINE = 20, TEXT_X = 90, TEXT_Y = 50, BODY_LINES = 32, MAX_PAGES = 4;
const PIC_Y = 100, PIC_W = 480, PIC_H = 340;          // picture area in printer dots (2 px each)
const V_TEXT = 2400, V_PIC = 2000, V_SEEK = 3800, V_FEED = 520, V_EJECT = 950;      // canvas px per second
const PARK = EDGE + 16, VOLUME = 0.05;
const PAPER = [243, 241, 233], INK = [26, 22, 44];
const FEED = 1, SEEK = 2, PASS = 3, EJECT = 4;

// 5 x 7 character set, ASCII 32..126: five column bytes per glyph, bit 0 = top row
const FONT = ('0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649552250 0005030000 001C224100 0041221C00 14083E0814 08083E0808 0050300000 0808080808 0060600000 2010080402 '
  + '3E5149453E 00427F4000 4261514946 2141454B31 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 0041221408 0201510906 '
  + '324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E '
  + '7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040 '
  + '0001020400 2054545478 7F48444438 3844444420 384444487F 3854545418 087E090102 0C5252523E 7F08040478 00447D4000 2040443D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 '
  + '7C14141408 081414187C 7C08040408 4854545420 043F444020 3C4040207C 1C2040201C 3C4030403C 4428102844 0C5050503C 4464544C44 0008364100 00007F0000 0041360800 0201020402').split(' ').map((g) => [0, 2, 4, 6, 8].map((i) => parseInt(g.slice(i, i + 2), 16)));
// g j p q y hang below the line on pins 8 and 9: nine-row columns for those
for (const [ch, cols] of [['g', [0xB8, 0x144, 0x144, 0x144, 0xFC]], ['j', [0x80, 0x100, 0x100, 0xFD, 0]], ['p', [0x1FC, 0x44, 0x44, 0x44, 0x38]], ['q', [0x38, 0x44, 0x44, 0x44, 0x1FC]], ['y', [0xBC, 0x140, 0x140, 0x140, 0xFC]]]) FONT[ch.charCodeAt(0) - 32] = cols;
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const PLAIN = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '--', '…': '...', ' ': ' ', '•': '*' };

/** Text as the printer would set it: 80 columns, tabs every 8, words wrapped. */
function layout(text) {
  const out = [];
  for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    let s = '';
    for (const ch0 of raw) {
      const ch = PLAIN[ch0] ?? ch0;
      if (ch === '\t') s += ' '.repeat(8 - (s.length % 8)); else for (const c of ch) s += c >= ' ' && c <= '~' ? c : '?';
    }
    s = s.replace(/\s+$/, '');
    while (s.length > COLS) {
      let cut = s.lastIndexOf(' ', COLS);
      if (cut < COLS / 2) cut = COLS;
      out.push(s.slice(0, cut).replace(/\s+$/, '')); s = s.slice(cut).replace(/^ +/, '');
    }
    out.push(s);
  }
  while (out.length > 1 && !out[out.length - 1]) out.pop();
  const max = BODY_LINES * MAX_PAGES;
  if (out.length > max) { const more = out.length - max + 1; out.length = max - 1; out.push(`[... ${more} more lines were not printed]`); }
  return out;
}

export default {
  id: 'printer',
  needs: (meta) => !!(meta.printer && meta.printer.slot),
  items: {
    printer: { label: 'Dot matrix printer', mode: 'instant', text: 'Nine pins and a ribbon, on the parallel port.', verb: 'Prints from Notepad and Paint: File > Print' },
    printout: { label: 'Printout', mode: 'instant', text: '', verb: 'Click to read it' },
  },
  async create(ctx) {
    const { THREE, scene, camera, meta, b2t } = ctx, P = meta.printer;
    const still = !!ctx.still, reduce = !!ctx.reduceMotion;
    let speed = Math.max(0.1, parseFloat(ctx.Q.get('printspeed')) || 1);

    // ---------------------------------------------------------------- the page: canvas, ink, bands
    const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH * 2;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.fillStyle = `rgb(${PAPER})`; g.fillRect(0, 0, CW, CH * 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = ctx.shared?.anisotropy || 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter;
    let ink = null, img = null, tmp = null;                    // made on the first job: ink coverage per pixel, the page as RGBA, a scratch canvas
    const band = { n: 0, y0: new Float32Array(64), y1: new Float32Array(64), x0: new Float32Array(64), x1: new Float32Array(64) };
    const addBand = (y0, y1, x0, x1) => { if (band.n < 64) { band.y0[band.n] = y0; band.y1[band.n] = y1; band.x0[band.n] = x0; band.x1[band.n] = x1; band.n++; } };
    function dot(cx, cy, a) {       // one pin strike: a soft 3 x 3 spot
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const k = (cy + j) * CW + cx + i, v = ink[k] + a * (i === 0 && j === 0 ? 255 : i === 0 || j === 0 ? 128 : 46);
        ink[k] = v > 255 ? 255 : v;
      }
    }
    function typeLine(str, row, col0 = 0) {
      let first = -1, last = -1;
      const y = TEXT_Y + row * LINE;
      for (let i = 0; i < str.length && col0 + i < COLS; i++) {
        const code = str.charCodeAt(i); if (code === 32) continue;
        const gl = FONT[code - 32] || FONT[31], x = TEXT_X + (col0 + i) * CELL;
        if (first < 0) first = col0 + i; last = col0 + i;
        const wear = 0.88 + 0.10 * Math.sin(x * 0.011 + row * 1.7);      // the ribbon is not new
        for (let c = 0; c < 5; c++) for (let r = 0; r < 9; r++) if (gl[c] >> r & 1) dot(x + 1 + c * 2, y + 2 + r * 2, wear * (0.92 + 0.08 * ((x * 7 + r * 13 + c * 5) % 10) / 10));
      }
      if (first >= 0) addBand(y, y + LINE, TEXT_X + first * CELL, TEXT_X + (last + 1) * CELL);
    }
    const centred = (s) => Math.max(0, Math.floor((COLS - s.length) / 2));
    function drawText(job, page) {
      typeLine(job.title.slice(0, COLS), 0, centred(job.title.slice(0, COLS)));
      for (let i = 0; i < BODY_LINES; i++) { const s = job.lines[page * BODY_LINES + i]; if (s) typeLine(s, 2 + i); }
      const foot = `Page ${page + 1}`; typeLine(foot, BODY_LINES + 3, centred(foot));
    }
    function drawPicture(job) {
      typeLine(job.title.slice(0, COLS), 0, centred(job.title.slice(0, COLS)));
      const src = job.image, sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
      if (!(sw > 0 && sh > 0)) return;
      const k = Math.min(PIC_W / sw, PIC_H / sh), gw = Math.max(1, Math.round(sw * k)), gh = Math.max(1, Math.round(sh * k));
      tmp ||= document.createElement('canvas'); tmp.width = gw; tmp.height = gh;
      const tg = tmp.getContext('2d', { willReadFrequently: true });
      tg.fillStyle = '#fff'; tg.fillRect(0, 0, gw, gh); tg.imageSmoothingEnabled = k < 1; tg.drawImage(src, 0, 0, gw, gh);
      const px = tg.getImageData(0, 0, gw, gh).data, x0 = Math.round((CW - gw * 2) / 2);
      for (let j0 = 0; j0 < gh; j0 += 8) {            // eight pins per pass
        let lo = gw, hi = -1;
        for (let j = j0; j < Math.min(gh, j0 + 8); j++) for (let i = 0; i < gw; i++) {
          const q = (j * gw + i) * 4, dark = 1 - (0.299 * px[q] + 0.587 * px[q + 1] + 0.114 * px[q + 2]) / 255;
          if (dark * 64 > BAYER[(j & 7) * 8 + (i & 7)] + 0.5) { dot(x0 + i * 2 + 1, PIC_Y + j * 2 + 1, 0.86); if (i < lo) lo = i; if (i > hi) hi = i; }
        }
        if (hi >= 0) addBand(PIC_Y + j0 * 2, PIC_Y + Math.min(gh, j0 + 8) * 2, x0 + lo * 2, x0 + hi * 2 + 2);
      }
    }
    /** Draw page `page` of `job` into the lower form of the canvas; what was there moves to the upper form. */
    function drawPage(job, page) {
      ink ||= new Uint8Array(CW * CH); img ||= g.createImageData(CW, CH);
      ink.fill(0); band.n = 0;
      if (job.kind === 'image') drawPicture(job); else drawText(job, page);
      const d = img.data;
      for (let k = 0, q = 0; k < CW * CH; k++, q += 4) {
        const a = ink[k] / 255, grain = ((k * 2654435761) >>> 28) - 8;      // a little tooth in the paper
        d[q] = PAPER[0] + grain * 0.3 + (INK[0] - PAPER[0]) * a; d[q + 1] = PAPER[1] + grain * 0.3 + (INK[1] - PAPER[1]) * a; d[q + 2] = PAPER[2] + grain * 0.3 + (INK[2] - PAPER[2]) * a; d[q + 3] = 255;
      }
      const perf = (x, y) => { const q = (y * CW + x) * 4; d[q] = 208; d[q + 1] = 205; d[q + 2] = 196; };
      for (let y = 0; y < CH; y++) if (y % 6 < 3) { perf(EDGE, y); perf(CW - EDGE, y); }                  // the strips tear off here
      for (let x = 0; x < CW; x++) if (x % 8 < 4) { perf(x, 0); perf(x, CH - 1); }                        // and the forms here
      g.drawImage(canvas, 0, CH, CW, CH, 0, 0, CW, CH);
      g.putImageData(img, 0, CH);
      tex.needsUpdate = true;
    }

    // ---------------------------------------------------------------- the sheet and the head (unbaked)
    const S = b2t(P.slot.pos), D = b2t(P.slot.dir).normalize(), N = b2t(P.slot.normal).normalize();
    const PW = P.slot.width, LEN = P.slot.length;
    const headMat = ctx.proxyMaterial({ color: 0x26262b });
    const pos = new Float32Array(12), uv = new Float32Array(8);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([N.x, N.y, N.z, N.x, N.y, N.z, N.x, N.y, N.z, N.x, N.y, N.z]), 3));
    geo.setIndex([0, 1, 2, 2, 1, 3]);
    geo.boundingSphere = new THREE.Sphere(S.clone().addScaledVector(D, LEN / 2), LEN);
    const sheetMat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: tex }, uLight: headMat.uniforms.uLight, uPaper: { value: new THREE.Color().setRGB(PAPER[0] / 255, PAPER[1] / 255, PAPER[2] / 255, THREE.SRGBColorSpace) },
        uBand: { value: new THREE.Vector4(0, 0, 0, 0) }, uHot: { value: 0 }, uGain: { value: new THREE.Vector3(0.56, 0.535, 0.49) },      // the sheet stands in the shelf's shade, in warm light
        uHole: { value: new THREE.Vector4(PW, 2 * P.paper.form / P.paper.hole_pitch, P.paper.hole_pitch, P.paper.hole_r) }, uIn: { value: P.paper.hole_in },
        uEdge: { value: (EDGE + 6) / CW },
      },
      vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vN; varying vec3 vP;
        void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: /* glsl */`
        precision highp float; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
        uniform sampler2D map; uniform vec3 uLight, uPaper; uniform vec4 uBand, uHole; uniform float uHot, uIn, uEdge; uniform vec3 uGain;
        void main() {
          // tractor holes: real ones, half an inch apart down both edges
          float ex = min(vUv.x, 1.0 - vUv.x) * uHole.x - uIn, ey = (fract(vUv.y * uHole.y) - 0.5) * uHole.z;
          if (ex * ex + ey * ey < uHole.w * uHole.w) discard;
          vec3 c = texture2D(map, vUv).rgb;
          bool ahead = uBand.w > 0.0 ? vUv.x > uBand.z : vUv.x < uBand.z;       // the part of the current line the head has not reached
          if (!gl_FrontFacing) c = uPaper * 0.92;
          else if (uBand.w != 0.0 && vUv.y > uBand.x && vUv.y <= uBand.y && ahead && vUv.x > uEdge && vUv.x < 1.0 - uEdge) c = uPaper;
          vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
          float lit = 0.62 + 0.38 * clamp(n.y, 0.0, 1.0);
          gl_FragColor = vec4(c * uLight * lit * uGain * (1.0 + 0.14 * uHot), 1.0);       // opaque: alpha 1 (the CRT is a hole in the canvas)
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.DoubleSide,
    });
    const sheet = new THREE.Mesh(geo, sheetMat); sheet.visible = false; sheet.frustumCulled = false; scene.add(sheet);
    const HA = b2t(P.head.a), HB = b2t(P.head.b), hs = P.head.size;
    const head = new THREE.Mesh(new THREE.BoxGeometry(hs[0], hs[2], hs[1]), headMat); scene.add(head);

    const led = {};
    for (const [name, color, i0] of [['power', 0x38ff5a, 2.6], ['online', 0x38ff5a, 2.6], ['data', 0xffa020, 0.25]]) {
      const m = ctx.fx?.['fx_printer_led_' + name]; if (!m) continue;
      m.material = ctx.emissiveMaterial({ color, intensity: i0 }); led[name] = m.material.uniforms.uI;
    }

    // ---------------------------------------------------------------- state
    const jobs = [];                 // waiting
    let cur = null, page = 0, phase = 0, next = 0, bi = 0, dir = 1;
    let feedY = 0, targetY = 0, headX = PARK, headTo = PARK, hasPrev = false, tray = 0;
    let work = 0, workAll = 1, pct = 0, lastPct = -1, tearT = -1, hot = false, lastLen = -1, lastFeed = -1, lastTitle = '';
    const visPx = () => (hasPrev ? CH : feedY);

    function startPage(job, p) {
      drawPage(job, p);
      hasPrev = hasPrev || feedY > 0;          // a page that was not torn off rides up ahead of this one
      feedY = 0; page = p; bi = 0; work = 0; workAll = CH;
      for (let i = 0; i < band.n; i++) workAll += band.x1[i] - band.x0[i];
      nextBand();
    }
    function nextBand() {
      if (bi < band.n) {
        targetY = band.y1[bi]; phase = FEED; next = SEEK;
        dir = Math.abs(headX - band.x0[bi]) <= Math.abs(headX - band.x1[bi]) ? 1 : -1;       // start from the nearer end
        headTo = dir > 0 ? band.x0[bi] : band.x1[bi];
      } else { targetY = CH; phase = EJECT; headTo = PARK; }
    }
    function startNext() {
      cur = null; phase = 0;
      if (tearT >= 0 || !jobs.length || !jobs[0].ready) return;
      cur = jobs.shift(); lastTitle = cur.title; soundOn();
      startPage(cur, 0);
    }
    /** Advance the mechanism by t seconds. */
    function step(t) {
      while (t > 1e-6) {
        if (!cur) { startNext(); if (!cur) return; }
        if (phase === FEED || phase === EJECT) {
          const v = phase === EJECT ? V_EJECT : V_FEED, need = targetY - feedY, can = v * t;
          if (phase === EJECT) headX += Math.max(-V_SEEK * t, Math.min(V_SEEK * t, headTo - headX));
          if (can < need) { feedY += can; work += can; return; }
          feedY = targetY; work += need; t -= need / v;
          if (phase === FEED) phase = next;
          else {                                          // the page is out
            headX = headTo; tray++;
            if (cur.pages > page + 1) startPage(cur, page + 1); else startNext();
          }
        } else if (phase === SEEK) {
          const need = Math.abs(headTo - headX), can = V_SEEK * t;
          if (can < need) { headX += Math.sign(headTo - headX) * can; return; }
          headX = headTo; t -= need / V_SEEK; phase = PASS; headTo = dir > 0 ? band.x1[bi] : band.x0[bi];
        } else if (phase === PASS) {
          const v = cur.kind === 'image' ? V_PIC : V_TEXT, need = Math.abs(headTo - headX), can = v * t;
          if (can < need) { headX += dir * can; work += can; return; }
          headX = headTo; work += need; t -= need / v; bi++; nextBand();
        } else return;
      }
    }
    const runAll = () => { for (let i = 0; i < 400 && (cur || (jobs.length && jobs[0].ready)); i++) step(1e6); lastLen = -1; };      // ?still=1: no waiting

    function onPrint(job) {
      if (!job || typeof job !== 'object') return;
      const title = String(job.title || 'Untitled').slice(0, 60);
      const rec = { title, kind: job.kind === 'image' ? 'image' : 'text', pages: 1, ready: true, lines: null, image: null };
      if (rec.kind === 'image') {
        if (!job.image) return;
        if (typeof job.image === 'string') {
          rec.ready = false; rec.image = new Image();
          rec.image.onload = () => { rec.ready = true; if (still) runAll(); };
          rec.image.onerror = () => { const i = jobs.indexOf(rec); if (i >= 0) jobs.splice(i, 1); };
          rec.image.src = job.image;
        } else rec.image = job.image;
      } else { rec.lines = layout(job.text ?? ''); rec.pages = Math.max(1, Math.ceil(rec.lines.length / BODY_LINES)); }
      job.accepted = true; job.queued = jobs.length + (cur ? 1 : 0); job.where = 'It is on the bookshelf, right of the desk.';
      jobs.push(rec);
      soundOn();
      if (still) runAll();
    }
    ctx.bus.on('os:print', onPrint);

    function tear() {
      if (cur || tearT >= 0 || visPx() <= 0) return false;
      if (still || reduce) { hasPrev = false; feedY = 0; tray = 0; lastLen = -1; } else tearT = 0;
      ctx.ptr.dirty = true;
      return true;
    }

    // ---------------------------------------------------------------- sound: a quiet synthesised rasp, only after the Print click
    let snd = null, sndState = 0, mutedSnd = false;
    function soundOn() {
      if (still || speed > 2.5 || document.hidden) return;
      if (!snd) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return;      // never without a gesture
        try {
          const ac = new AC(), sr = ac.sampleRate, n = Math.floor(sr * 1.3), buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
          let seed = 7, gate = 1, ph = 0; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), per = Math.floor(sr / 190);
          for (let i = 0; i < n; i++) {             // pins buzzing at about a kilohertz, chopped by the characters going by
            if (i % per === 0) gate = rnd() < 0.84 ? 0.55 + 0.45 * rnd() : 0.06;
            ph += 1080 / sr; d[i] = (((ph % 1) < 0.38 ? 0.7 : -0.42) + (rnd() * 2 - 1) * 0.5) * gate;
          }
          const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
          const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 0.7;
          const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
          const pass = ac.createGain(), feed = ac.createGain(), out = ac.createGain();
          pass.gain.value = 0; feed.gain.value = 0; out.gain.value = mutedSnd ? 0 : VOLUME;
          src.connect(bp); bp.connect(pass); pass.connect(out); src.connect(lp); lp.connect(feed); feed.connect(out); out.connect(ac.destination);
          src.start();
          snd = { ac, pass, feed, out };
        } catch (e) { snd = null; return; }
      }
      if (snd.ac.state === 'suspended') snd.ac.resume().catch(() => {});
    }
    function soundSet(st) {
      if (!snd || st === sndState) return;
      sndState = st; const t = snd.ac.currentTime;
      snd.pass.gain.setTargetAtTime(st === 1 ? 1 : 0, t, 0.012); snd.feed.gain.setTargetAtTime(st === 2 ? 0.9 : 0, t, 0.015);
    }
    function soundOff() {
      if (!snd) return;
      soundSet(0); snd.pass.gain.value = 0; snd.feed.gain.value = 0;
      if (snd.ac.state === 'running') snd.ac.suspend().catch(() => {});
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) soundOff(); else if (cur) soundOn(); });
    window.addEventListener('keydown', (e) => {          // M mutes, as everywhere else (not while typing at the computer)
      if (e.code !== 'KeyM' || e.repeat || ctx.mode !== 'room' || !cur || !snd) return;
      mutedSnd = !mutedSnd; snd.out.gain.value = mutedSnd ? 0 : VOLUME;
      ctx.say('Dot matrix printer', mutedSnd ? 'Sound off.' : 'Sound on.', '', 'printer', 1800);
    });

    // ---------------------------------------------------------------- the room's side: items, labels, camera
    const view = (v) => ({ pos: b2t(v.pos), target: b2t(v.target) });
    const READ = view(P.view.read), LOOK = view(P.view.look);
    let back = null;
    const afterFly = () => { if (ctx.controls) ctx.controls.enabled = true; ctx.ptr.dirty = true; };
    const pagesText = () => `${tray} page${tray === 1 ? '' : 's'} in the tray`;
    const status = () => (cur ? `Printing ${pct} %${jobs.length ? ` · ${jobs.length} more waiting` : ''}` : tray > 0 ? pagesText() : '');
    ctx.items.add('printout', {}, new THREE.Box3().setFromPoints([
      S.clone().addScaledVector(new THREE.Vector3(1, 0, 0), -PW / 2), S.clone().addScaledVector(new THREE.Vector3(1, 0, 0), PW / 2).addScaledVector(D, LEN)]));
    const near = () => camera.position.distanceTo(READ.pos) < 0.08;
    const RUN = {
      printout: () => {
        if (near() && back) { ctx.flyTo(back, 800, afterFly); back = null; return; }
        back = { pos: camera.position.clone(), target: ctx.controls ? ctx.controls.target.clone() : LOOK.target.clone() };
        ctx.flyTo({ pos: READ.pos.clone(), target: READ.target.clone() }, 900, afterFly);
        ctx.say(`Printout: ${lastTitle}`, status(), 'Click the printer to tear it off', 'printout', 3200);
      },
      printer: () => {
        if (cur) { ctx.say('Dot matrix printer', status(), 'Let it finish', 'printer'); return; }
        if (tear()) { ctx.say('Dot matrix printer', tray > 1 ? 'You tear the pages off.' : 'You tear the page off.', '', 'printer', 2600); return; }
        if (camera.position.distanceTo(LOOK.target) > 1.25) ctx.flyTo({ pos: LOOK.pos.clone(), target: LOOK.target.clone() }, 900, afterFly);
        ctx.say('Dot matrix printer', 'On line, paper loaded, nothing to print.', 'Print from Notepad or Paint: File > Print', 'printer', 6000);
      },
    };
    const DESCRIBE = {
      printer: () => (cur ? { name: 'Dot matrix printer', text: status(), hint: '' }
        : tray > 0 ? { name: 'Dot matrix printer', text: status(), hint: tray > 1 ? 'Click to tear them off' : 'Click to tear it off' }
          : { name: 'Dot matrix printer', text: 'Nine pins and a ribbon, on the parallel port.', hint: 'Prints from Notepad and Paint: File > Print' }),
      printout: () => ({ name: `Printout: ${lastTitle}`, text: status(), hint: near() ? 'Click to step back' : 'Click to read it' }),
    };

    // a ray against the visible part of the sheet
    const rel = new THREE.Vector3(), hitPoint = new THREE.Vector3(), hitRec = { key: 'printout', sub: 0, dist: 0, point: hitPoint };
    function pick(ray) {
      const len = visPx() / CH * LEN;
      if (len < 0.004 || tearT >= 0) return null;
      const dn = ray.direction.dot(N); if (Math.abs(dn) < 1e-5) return null;
      const t = rel.copy(S).sub(ray.origin).dot(N) / dn; if (t <= 0) return null;
      hitPoint.copy(ray.origin).addScaledVector(ray.direction, t); rel.copy(hitPoint).sub(S);
      const along = rel.dot(D); if (Math.abs(rel.x) > PW / 2 || along < 0 || along > len) return null;
      hitRec.dist = t; return hitRec;
    }

    function place() {
      const vis = visPx(), len = vis / CH * LEN;
      sheet.visible = len > 0.0005;
      if (len !== lastLen || feedY !== lastFeed) {
        lastLen = len; lastFeed = feedY;
        const hw = PW / 2;
        pos[0] = S.x - hw; pos[1] = S.y; pos[2] = S.z; pos[3] = S.x + hw; pos[4] = S.y; pos[5] = S.z;
        pos[6] = S.x - hw + D.x * len; pos[7] = S.y + D.y * len; pos[8] = S.z + D.z * len; pos[9] = S.x + hw + D.x * len; pos[10] = S.y + D.y * len; pos[11] = S.z + D.z * len;
        const vb = 0.5 + feedY / (2 * CH), vt = vb - vis / (2 * CH);
        uv[0] = 0; uv[1] = vb; uv[2] = 1; uv[3] = vb; uv[4] = 0; uv[5] = vt; uv[6] = 1; uv[7] = vt;
        geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
      }
      const f = (headX - EDGE) / (CW - 2 * EDGE);
      head.position.lerpVectors(HA, HB, f < 0 ? 0 : f > 1 ? 1 : f);
      const B = sheetMat.uniforms.uBand.value;
      if (cur && bi < band.n && phase !== EJECT) B.set((CH + band.y0[bi]) / (2 * CH), (CH + band.y1[bi]) / (2 * CH), phase === PASS ? headX / CW : (dir > 0 ? -1 : 2), dir);
      else B.w = 0;
    }
    place();

    return {
      RUN, DESCRIBE, pick,
      hover(hit) { const h = !!hit && hit.item.key === 'printout'; if (h !== hot) { hot = h; sheetMat.uniforms.uHot.value = h ? 1 : 0; } },
      busy: () => !!cur || tearT >= 0 || (jobs.length > 0 && jobs[0].ready),
      update(dt, time) {
        if (tearT >= 0) {                                   // the page comes away and is gone
          tearT += dt / 0.26;
          if (tearT >= 1) { tearT = -1; hasPrev = false; feedY = 0; tray = 0; sheet.position.set(0, 0, 0); lastLen = -1; ctx.ptr.dirty = true; }
          else sheet.position.copy(N).multiplyScalar(0.05 * tearT).addScaledVector(D, 0.035 * tearT * tearT);
        }
        const was = !!cur;
        if (cur || jobs.length) step(dt * speed);
        if (cur || was || lastLen < 0) place();
        if (cur) {
          pct = Math.min(99, Math.floor(100 * (page + Math.min(1, work / workAll)) / cur.pages));
          if (pct !== lastPct) { lastPct = pct; ctx.ptr.dirty = true; }
          soundSet(phase === PASS ? 1 : phase === FEED || phase === EJECT ? 2 : 0);
        } else if (was) { lastPct = -1; ctx.ptr.dirty = true; soundOff(); }
        if (led.data) led.data.value = cur ? (reduce || still || Math.floor(time * 4) % 2 === 0 ? 4 : 0.5) : 0.25;      // two blinks a second
      },
      test: {
        get state() { return cur ? 'printing' : tearT >= 0 ? 'tearing' : visPx() > 0 ? 'page' : 'idle'; },
        get progress() { return cur ? pct : visPx() > 0 ? 100 : 0; },
        get tray() { return tray; }, get queue() { return jobs.length; }, get title() { return lastTitle; }, get pageOf() { return cur ? [page + 1, cur.pages] : null; },
        get speed() { return speed; }, set speed(v) { speed = Math.max(0.1, +v || 1); },
        get sheetLength() { return visPx() / CH * LEN; },
        /** The part of the two-form canvas the sheet shows: [top, bottom] as fractions of its height. */
        get shown() { return [uv[5], uv[1]]; },
        get label() { return status(); },
        get sound() { return snd ? { context: snd.ac.state, state: sndState, muted: mutedSnd } : null; },
        /** Blender coordinates of a point on the visible sheet: u 0..1 across, t 0..1 from the print line to its top. */
        point(u = 0.5, t = 0.5) { const len = visPx() / CH * LEN, q = S.clone().addScaledVector(D, len * t); q.x += (u - 0.5) * PW; return [q.x, -q.z, q.y]; },
        /** Blender coordinates of the print head. */
        get head() { return [head.position.x, -head.position.z, head.position.y]; },
        /** Dark pixels on the page that is out (read back from the sheet's texture canvas). */
        ink() {
          const vis = Math.round(visPx()); if (vis < 1) return 0;
          const y1 = Math.round(CH + feedY), d = g.getImageData(0, y1 - vis, CW, vis).data; let n = 0;
          for (let q = 0; q < d.length; q += 4) if (d[q] + d[q + 1] + d[q + 2] < 330) n++;
          return n;
        },
        canvas, print: onPrint, tear, view: P.view,
      },
    };
  },
};
