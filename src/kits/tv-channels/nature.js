// Channel 6: "Granite & Water", the nature programme that is always on. A lake under mountains, panning slowly,
// in one of four lights (a new one every five minutes); a moose, a loon or a skein of geese passes through, and a
// caption card says something true-ish about it. Terrain, trees, stars and ripples are all generated from the slot.
import { W, H, F, TAU, hash, fbm1, clamp, smooth, text, fit, widthOf } from './util.js';
import { moose, loon, pine, bird } from './art.js';
import { pad, tone } from './synth.js';

const F_TITLE = `bold 46px ${F.serif}`, F_PART = `italic 24px ${F.serif}`, F_CAP = `bold 23px ${F.serif}`, F_LATIN = `italic 17px ${F.serif}`, F_FACT = `21px ${F.serif}`, F_BUG = `bold 15px ${F.serif}`;
const EP = 300, ACT = 30, WATER = 318;
// sky top / middle / horizon, sun or moon colour and height, far / mid / near ridges, water near horizon / at our feet, foreground, part title
const LIGHT = [
  { sky: ['#33448a', '#e08a80', '#ffdca6'], orb: '#fff4c8', oy: 262, ox: 452, far: '#8f7fae', mid: '#5c5186', near: '#2c2b4c', water: ['#f4be98', '#3b3b6c'], fg: '#15152a', glow: 'rgba(255,220,160,', part: 'The Lake at Dawn' },
  { sky: ['#2466cc', '#86bcf0', '#dceeff'], orb: '#fffbe0', oy: 84, ox: 470, far: '#7d9cc2', mid: '#4a7c6c', near: '#244c34', water: ['#acd2f0', '#1b4b7c'], fg: '#0f2819', glow: 'rgba(255,255,230,', part: 'A Perfectly Good Afternoon' },
  { sky: ['#1b1b4c', '#aa3c6c', '#ff9c3c'], orb: '#ffd476', oy: 296, ox: 190, far: '#6c3c6c', mid: '#432550', near: '#1f1332', water: ['#ff9e5e', '#1b153a'], fg: '#0c0816', glow: 'rgba(255,190,110,', part: 'Dusk, More or Less' },
  { sky: ['#02030c', '#0a1132', '#1c2c5c'], orb: '#eef1ff', oy: 96, ox: 150, far: '#1b2549', mid: '#121b38', near: '#090e20', water: ['#24376e', '#04060f'], fg: '#02030a', glow: 'rgba(200,215,255,', part: 'The Lake After Dark' },
];
const CAST = [
  ['MOOSE', 'Alces alces', 'Weighs as much as a small car. Has the right of way.'],
  ['COMMON LOON', 'Gavia immer', 'Can dive 200 feet. Mostly chooses not to.'],
  ['CANADA GEESE', 'Branta canadensis', 'Heading south. They did not ask for directions.'],
];
const FACTS = [
  ['EASTERN WHITE PINE', 'Pinus strobus', 'Has been standing here longer than your street.'],
  ['THE LAKE', 'Lacus frigidus', 'Cold. Colder than that.'],
  ['GRANITE', 'Saxum immobile', 'Has not moved in 400 million years. No plans to.'],
  ['THE BLACK FLY', 'Simulium, alas', 'Not pictured. You would know.'],
  ['FOG', 'Nebula matutina', 'The lake, thinking it over.'],
];
const lightAt = (T, seed) => (Math.floor(T / EP) + Math.floor(hash(seed, 60) * 4)) % 4;
const actAt = (T, seed) => (Math.floor(T / ACT) + Math.floor(hash(Math.floor(T / EP), seed, 61) * 3)) % 3;

export default {
  id: 'nature', number: 6, name: 'The Quiet Channel',
  listing: (T, seed) => 'Granite & Water: ' + LIGHT[lightAt(T, seed)].part,
  create(env) {
    const grads = [null, null, null, null];
    function ridge(g, pan, seed, base, amp, freq, yMax) {                     // one mountain layer as a filled polygon down to yMax
      g.beginPath(); g.moveTo(-8, yMax);
      for (let x = -8; x <= W + 8; x += 8) g.lineTo(x, base - amp * fbm1((x + pan) * freq, seed));
      g.lineTo(W + 8, yMax); g.closePath(); g.fill();
    }
    function land(g, L, pan, seed) {
      g.fillStyle = L.far; ridge(g, pan * 0.18, seed + 1, 250, 190, 0.0052, WATER + 2);
      g.fillStyle = L.mid; ridge(g, pan * 0.42, seed + 2, 286, 120, 0.0075, WATER + 2);
    }
    function caption(g, row, a) {
      if (a <= 0) return;
      g.globalAlpha = a * 0.62; g.fillStyle = '#000'; g.fillRect(36, 344, 568, 86);
      g.globalAlpha = a; g.fillStyle = '#e8c468'; g.fillRect(36, 344, 5, 86);
      text(g, row[0], 54, 372, F_CAP, '#fff'); const w = widthOf(g, row[0], F_CAP);
      text(g, row[1], 66 + w, 372, F_LATIN, '#e8c468');
      fit(g, row[2], 54, 410, 536, F_FACT, '#fff');
      g.globalAlpha = 1;
    }
    return {
      draw(g, c) {
        const slot = Math.floor(c.T / EP), u = c.T - slot * EP, li = lightAt(c.T, env.seed), L = LIGHT[li], seed = slot * 31 + env.seed, pan = u * 5, night = li === 3;
        if (!grads[li]) {
          const s = g.createLinearGradient(0, 0, 0, WATER); s.addColorStop(0, L.sky[0]); s.addColorStop(0.62, L.sky[1]); s.addColorStop(1, L.sky[2]);
          const w = g.createLinearGradient(0, WATER, 0, H); w.addColorStop(0, L.water[0]); w.addColorStop(1, L.water[1]);
          const o = g.createRadialGradient(L.ox, L.oy, 4, L.ox, L.oy, 150); o.addColorStop(0, L.glow + '0.75)'); o.addColorStop(1, L.glow + '0)');
          grads[li] = [s, w, o];
        }
        g.fillStyle = grads[li][0]; g.fillRect(0, 0, W, WATER + 2);
        if (night) for (let i = 0; i < 70; i++) {                               // stars
          const tw = 0.55 + 0.45 * Math.sin(c.T * (0.8 + hash(i, 5) * 2) + i);
          g.globalAlpha = tw * (0.4 + hash(i, 6) * 0.6); g.fillStyle = '#fff'; const sz = hash(i, 7) < 0.15 ? 2 : 1;
          g.fillRect(Math.floor(hash(i, seed, 8) * W), Math.floor(hash(i, seed, 9) * 230), sz, sz);
        }
        g.globalAlpha = 1;
        g.fillStyle = grads[li][2]; g.fillRect(L.ox - 150, L.oy - 150, 300, 300);
        g.fillStyle = L.orb; g.beginPath(); g.arc(L.ox, L.oy, night ? 22 : 26, 0, TAU); g.fill();
        if (night) { g.fillStyle = '#c9cfe6'; g.beginPath(); g.arc(L.ox - 7, L.oy - 6, 5, 0, TAU); g.arc(L.ox + 8, L.oy + 4, 6.5, 0, TAU); g.arc(L.ox - 3, L.oy + 11, 3.5, 0, TAU); g.fill(); }
        g.fillStyle = night ? '#1a2244' : '#fff';                                // a few long clouds
        for (let i = 0; i < 4; i++) {
          const x = ((hash(i, seed, 10) * 900 + c.T * (2 + i)) % 900) - 130, y = 50 + hash(i, seed, 11) * 120, w = 70 + hash(i, seed, 12) * 80;
          g.globalAlpha = night ? 0.5 : 0.36; g.beginPath(); g.ellipse(x, y, w, 9, 0, 0, TAU); g.ellipse(x + w * 0.3, y - 7, w * 0.5, 8, 0, 0, TAU); g.fill();
        }
        g.globalAlpha = 1;
        const act = actAt(c.T, env.seed), au = c.T - Math.floor(c.T / ACT) * ACT;
        if (act === 2) {                                                          // geese, in their V, crossing the sky
          g.strokeStyle = L.fg; g.lineWidth = 2.5; g.lineCap = 'round';
          const gx = -90 + au * 27, gy = 120 - au * 1.2;
          for (let i = 0; i < 9; i++) { const k = Math.ceil(i / 2), sd = i % 2 ? 1 : -1; bird(g, gx - k * 20, gy + k * 11 * sd + Math.sin(c.T * 0.9 + i) * 2, 21, c.T * 7 + i * 0.6); }
        }
        land(g, L, pan, seed);
        g.fillStyle = L.near; ridge(g, pan * 0.8, seed + 3, 316, 64, 0.011, WATER + 2);
        const p8 = pan * 0.8, i0 = Math.floor((p8 - 40) / 31);                    // pines along the near ridge
        for (let i = i0; i < i0 + 24; i++) {
          if (hash(i, seed, 13) < 0.3) continue;
          const x = i * 31 + hash(i, seed, 14) * 20 - p8, hgt = 22 + hash(i, seed, 15) * 34;
          pine(g, x, 318 - 64 * fbm1((x + p8) * 0.011, seed + 3) + 4, hgt, L.near);
        }
        // the water: its own gradient, the land upside down in it, then ripples
        g.fillStyle = grads[li][1]; g.fillRect(0, WATER, W, H - WATER);
        g.save(); g.beginPath(); g.rect(0, WATER, W, H - WATER); g.clip();
        g.transform(1, 0, 0, -0.62, 0, WATER * 1.62); g.globalAlpha = 0.42; land(g, L, pan, seed); g.fillStyle = L.near; ridge(g, pan * 0.8, seed + 3, 316, 64, 0.011, WATER + 2);
        g.restore();
        g.fillStyle = L.orb;                                                       // the sun's (or moon's) road on the water
        for (let r = 0; r < 20; r++) {
          const y = WATER + 4 + r * r * 0.36 + r * 1.5, w = (10 + r * 4.5) * (0.5 + 0.5 * Math.sin(c.T * 1.7 + r * 1.3));
          g.globalAlpha = 0.55 - r * 0.02; g.fillRect(L.ox - w / 2 + Math.sin(c.T * 0.9 + r) * 4, y, w, 1.5 + r * 0.12);
        }
        g.fillStyle = '#fff';
        for (let r = 0; r < 26; r++) {                                             // ripples: short bright dashes, bigger towards us
          const y = WATER + 5 + r * r * 0.2 + r * 1.2;
          for (let k = 0; k < 3; k++) {
            const x = ((hash(r, k, seed) * 760 + c.T * (5 + r * 0.6) * (k % 2 ? 1 : -1)) % 760 + 760) % 760 - 60, w = (14 + r * 3) * (0.4 + 0.6 * Math.abs(Math.sin(c.T * 0.8 + r * 2.1 + k)));
            g.globalAlpha = night ? 0.07 : 0.16; g.fillRect(x, y, w, 1 + r * 0.06);
          }
        }
        g.globalAlpha = 1;
        if (act === 0) {                                                           // a moose in the shallows, in no hurry, and its reflection
          const mx = 560 - au * 9, wade = c.T * 2.2;
          g.save(); g.beginPath(); g.rect(0, 0, W, WATER + 9); g.clip(); moose(g, mx, WATER + 15, 46, L.fg, wade, -1); g.restore();
          g.save(); g.beginPath(); g.rect(0, WATER + 9, W, 90); g.clip(); g.globalAlpha = 0.3; g.transform(1, 0, 0, -0.7, 0, (WATER + 9) * 1.7 + 6 * 0.7); moose(g, mx, WATER + 15, 46, L.fg, wade, -1); g.restore();
          g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.globalAlpha = 0.4;
          for (let i = 0; i < 2; i++) { const rr = ((c.T * 7 + i * 13) % 26) + 10; g.beginPath(); g.ellipse(mx + 4, WATER + 10, rr * 1.6, rr * 0.22, 0, 0, TAU); g.stroke(); }
          g.globalAlpha = 1;
        }
        if (act === 1) {                                                           // a loon: glides, dives, comes up somewhere else
          const cyc = au % 12, lx = 540 - au * 12, ly = 340;
          if (cyc < 8.5) {
            loon(g, lx, ly, 32, L.fg, -1);
            g.strokeStyle = '#fff'; g.lineWidth = 1.3; g.globalAlpha = 0.45; g.beginPath(); g.moveTo(lx - 10, ly + 2); g.lineTo(lx + 60, ly - 5); g.moveTo(lx - 10, ly + 3); g.lineTo(lx + 70, ly + 12); g.stroke();
          } else {
            g.strokeStyle = '#fff'; g.lineWidth = 1.4; const rr = (cyc - 8.5) * 16; g.globalAlpha = clamp(0.6 - (cyc - 8.5) * 0.17);
            g.beginPath(); g.ellipse(lx, ly, 8 + rr, 2 + rr * 0.2, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(lx, ly, 3 + rr * 0.5, 1 + rr * 0.1, 0, 0, TAU); g.stroke();
          }
          g.globalAlpha = 1;
        }
        // our shore: a dark bank, reeds, two big pines, fireflies when it is late
        const pf = pan * 1.25; g.fillStyle = L.fg;
        g.beginPath(); g.moveTo(-8, H);
        for (let x = -8; x <= W + 8; x += 8) g.lineTo(x, 468 - 54 * smooth(0.52, 0.9, fbm1((x + pf) * 0.004, seed + 4, 3)) - 10 * fbm1((x + pf) * 0.03, seed + 5, 2));
        g.lineTo(W + 8, H); g.closePath(); g.fill();
        const j0 = Math.floor((pf - 100) / 210);
        for (let j = j0; j < j0 + 5; j++) { if (hash(j, seed, 16) < 0.5) continue; const x = j * 210 + hash(j, seed, 17) * 120 - pf; pine(g, x, 476, 96 + hash(j, seed, 18) * 60, L.fg); }
        g.strokeStyle = L.fg; g.lineWidth = 2; g.beginPath();
        const r0 = Math.floor((pf - 20) / 9);
        for (let r = r0; r < r0 + 78; r++) { if (hash(r, seed, 19) < 0.62) continue; const x = r * 9 - pf, sway = Math.sin(c.T * 1.1 + r) * 3; g.moveTo(x, 470); g.quadraticCurveTo(x + 1, 452, x + 3 + sway, 438 - hash(r, seed, 20) * 16); }
        g.stroke();
        if (li >= 2) { g.fillStyle = '#eaff8a'; for (let i = 0; i < 9; i++) { const ph = c.T * (0.25 + hash(i, 21) * 0.2) + i * 9, on = Math.sin(c.T * (0.9 + hash(i, 22)) + i * 4); if (on < 0.2) continue; g.globalAlpha = (on - 0.2) * 1.1; g.fillRect(40 + hash(i, seed, 23) * 560 + Math.sin(ph) * 22, 372 + hash(i, seed, 24) * 70 + Math.cos(ph * 1.3) * 10, 3, 3); } g.globalAlpha = 1; }
        // words
        if (c.plain) return;                                                       // (the scrambled channel borrows this picture without the words)
        if (u < 10) {
          const a = smooth(0.4, 1.6, u) * (1 - smooth(8.2, 9.8, u));
          g.globalAlpha = a; text(g, 'GRANITE & WATER', W / 2, 190, F_TITLE, '#fff', 'center', 'rgba(0,0,0,0.55)', 3); text(g, L.part, W / 2, 226, F_PART, '#fff', 'center', 'rgba(0,0,0,0.55)'); g.globalAlpha = 1;
        } else {
          const fact = FACTS[Math.floor(hash(Math.floor(c.T / ACT), env.seed, 62) * FACTS.length)];
          caption(g, CAST[act], smooth(3, 4, au) * (1 - smooth(12, 13, au)));
          caption(g, fact, smooth(17.5, 18.5, au) * (1 - smooth(26, 27, au)));
        }
        g.globalAlpha = 0.6; text(g, 'QUIET 6', 600, 52, F_BUG, '#fff', 'right'); g.globalAlpha = 1;
      },
      // Wind in the pines (looped noise, slowly swelling), a held chord that changes every eight seconds, and, when the
      // loon is on screen, its call.
      audio: {
        gain: 2.2,
        step: 2,
        start(A) {
          const ctx = A.ctx, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), gn = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
          src.buffer = A.noise; src.loop = true; bp.type = 'bandpass'; bp.frequency.value = 480; bp.Q.value = 0.5; gn.gain.value = 0.10;
          lfo.frequency.value = 0.11; depth.gain.value = 0.06; lfo.connect(depth); depth.connect(gn.gain);
          src.connect(bp); bp.connect(gn); gn.connect(A.out); src.start(); lfo.start();
          return () => { try { src.stop(); lfo.stop(); } catch { /* already stopped */ } };
        },
        tick(A, n, t) {
          const T = n * 2, CH = [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 55, 59, 62, 69], [45, 52, 57, 61, 64]];
          if (n % 4 === 0) pad(A, CH[((Math.floor(n / 4) % 4) + 4) % 4], t, 8.4, 0.022, 700);
          if (actAt(T, A.seed) === 1 && n % 6 === 2) {                              // the wail: up a fifth, hold, fall away
            const o = tone(A, 'sine', 587, t, 1.7, 0.09, { attack: 0.12, hold: true });
            o.frequency.setValueAtTime(587, t + 0.2); o.frequency.linearRampToValueAtTime(880, t + 0.5); o.frequency.setValueAtTime(880, t + 1.1); o.frequency.linearRampToValueAtTime(700, t + 1.7);
          }
        },
      },
    };
  },
};
