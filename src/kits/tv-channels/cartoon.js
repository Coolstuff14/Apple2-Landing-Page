// Channel 7: "Stick & Dot", an original cartoon drawn in a school notebook: a stick figure and a red ball.
// Three short gags and their title cards loop every 58 seconds; the whole thing is a function of the time,
// including the "boiling" wobble of the lines (re-rolled eight times a second).
import { W, H, F, TAU, hash, clamp, lerp, ease, smooth, text } from './util.js';
import { mallet, tone, hit, hz } from './synth.js';

const F_BIG = `bold 62px ${F.comic}`, F_IN = `bold 30px ${F.comic}`, F_SAY = `bold 24px ${F.comic}`, F_PAGE = `bold 15px ${F.comic}`, F_BUG = `bold 16px ${F.comic}`, F_SMALL = `bold 18px ${F.comic}`;
const INK = '#20201e', PAPER = '#f6f0dc', RED = '#e23b2e', G = 372;
const CARD = 2.5, GAGS = [['FETCH', 18], ['GONE FISHIN\'', 16], ['UP', 14]], CYCLE = CARD * 4 + 18 + 16 + 14;
const HOPS = [45, 100, 170, 240], GRAV = 900;
const HOP_T = HOPS.reduce((a, h) => a + 2 * Math.sqrt(2 * h / GRAV), 0);        // seconds from the first bounce to the launch

export default {
  id: 'cartoon', number: 7, name: 'Toon Shed',
  listing: (T) => { let u = ((T % CYCLE) + CYCLE) % CYCLE; for (const [name, len] of GAGS) { if (u < CARD + len) return `Stick & Dot: "${name}"`; u -= CARD + len; } return 'Stick & Dot'; },
  create() {
    let q = 0, jit = 1;
    const w = (i) => (hash(q, i) - 0.5) * 2.2 * jit;                       // line wobble for point i this eighth of a second
    const P = { dir: 1, lean: 0, hl: 0, kl: 0, hr: 0, kr: 0, sl: 0, el: 0, sr: 0, er: 0, tilt: 0, face: 0, rot: 0, sit: false, handX: 0, handY: 0, headX: 0, headY: 0 };
    function rest() { P.dir = 1; P.lean = 0; P.hl = 0.16; P.kl = 0; P.hr = -0.16; P.kr = 0; P.sl = 0.22; P.el = 0.2; P.sr = -0.22; P.er = 0.2; P.tilt = 0; P.face = 0; P.rot = 0; P.sit = false; }
    function walk(ph) { P.hl = Math.sin(ph) * 0.62; P.kl = -Math.max(0, Math.cos(ph)) * 0.8; P.hr = -Math.sin(ph) * 0.62; P.kr = -Math.max(0, -Math.cos(ph)) * 0.8; P.sl = -Math.sin(ph) * 0.7; P.sr = Math.sin(ph) * 0.7; P.el = 0.5; P.er = 0.5; P.lean = 0.08; }
    /** Draw Stick with feet (or, sitting, hips) at (x, y) in the pose P. Angles: 0 = straight down, + = towards where he faces. */
    function stick(g, x, y) {
      const d = P.dir;
      g.save(); g.translate(x, y); if (P.rot) g.rotate(P.rot * d);
      const lkx = Math.sin(P.hl) * 26 * d, lky = Math.cos(P.hl) * 26, lfx = lkx + Math.sin(P.hl + P.kl) * 26 * d, lfy = lky + Math.cos(P.hl + P.kl) * 26;
      const rkx = Math.sin(P.hr) * 26 * d, rky = Math.cos(P.hr) * 26, rfx = rkx + Math.sin(P.hr + P.kr) * 26 * d, rfy = rky + Math.cos(P.hr + P.kr) * 26;
      const hy = P.sit ? 0 : -Math.max(lfy, rfy, 10), sx = Math.sin(P.lean) * 44 * d, sy = hy - Math.cos(P.lean) * 44;
      const ax = sx * 0.84, ay = hy + (sy - hy) * 0.84, hx = sx + Math.sin(P.lean + P.tilt) * 17 * d, hd = sy - Math.cos(P.lean + P.tilt) * 17;
      const lex = ax + Math.sin(P.sl) * 21 * d, ley = ay + Math.cos(P.sl) * 21, lhx = lex + Math.sin(P.sl + P.el) * 21 * d, lhy = ley + Math.cos(P.sl + P.el) * 21;
      const rex = ax + Math.sin(P.sr) * 21 * d, rey = ay + Math.cos(P.sr) * 21, rhx = rex + Math.sin(P.sr + P.er) * 21 * d, rhy = rey + Math.cos(P.sr + P.er) * 21;
      g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
      g.moveTo(w(1), hy + w(2)); g.lineTo(lkx + w(3), hy + lky + w(4)); g.lineTo(lfx + w(5), hy + lfy); g.lineTo(lfx + 7 * d, hy + lfy);
      g.moveTo(w(1), hy + w(2)); g.lineTo(rkx + w(6), hy + rky + w(7)); g.lineTo(rfx + w(8), hy + rfy); g.lineTo(rfx + 7 * d, hy + rfy);
      g.moveTo(w(1), hy + w(2)); g.lineTo(sx + w(9), sy + w(10));
      g.moveTo(ax, ay); g.lineTo(lex + w(11), ley + w(12)); g.lineTo(lhx + w(13), lhy + w(14));
      g.moveTo(ax, ay); g.lineTo(rex + w(15), rey + w(16)); g.lineTo(rhx + w(17), rhy + w(18));
      g.stroke();
      g.fillStyle = PAPER; g.beginPath(); g.ellipse(hx + w(19), hd + w(20), 14.5, 14, 0, 0, TAU); g.fill(); g.stroke();
      const e1 = hx + d * 2, e2 = hx + d * 9, ey = hd - 2;
      g.lineWidth = 2.5; g.fillStyle = INK; g.beginPath();
      if (P.face === 1) { for (let k = 0; k < 2; k++) { const e = k ? e2 : e1; g.moveTo(e - 2.5, ey - 2.5); g.lineTo(e + 2.5, ey + 2.5); g.moveTo(e + 2.5, ey - 2.5); g.lineTo(e - 2.5, ey + 2.5); } g.moveTo(hx + d * 2, hd + 7); g.lineTo(hx + d * 5, hd + 5); g.lineTo(hx + d * 8, hd + 7); g.stroke(); }
      else if (P.face === 2) { g.arc(e1, ey + 1, 2.6, Math.PI, TAU); g.moveTo(e2 + 2.6, ey + 1); g.arc(e2, ey + 1, 2.6, TAU, Math.PI, true); g.moveTo(hx + d * 1, hd + 5); g.quadraticCurveTo(hx + d * 5, hd + 10, hx + d * 10, hd + 5); g.stroke(); }
      else if (P.face === 3) { g.arc(e1, ey, 3, 0, TAU); g.moveTo(e2 + 3, ey); g.arc(e2, ey, 3, 0, TAU); g.moveTo(hx + d * 5 + 2.5, hd + 7); g.arc(hx + d * 5, hd + 7, 2.5, 0, TAU); g.stroke(); }
      else if (P.face === 4) { g.moveTo(e1 - 3, ey); g.lineTo(e1 + 3, ey); g.moveTo(e2 - 3, ey); g.lineTo(e2 + 3, ey); g.moveTo(hx + d * 3, hd + 7); g.lineTo(hx + d * 8, hd + 7); g.stroke(); }   // asleep / unimpressed
      else { g.arc(e1, ey, 1.9, 0, TAU); g.arc(e2, ey, 1.9, 0, TAU); g.fill(); g.beginPath(); g.moveTo(hx + d * 3, hd + 7); g.lineTo(hx + d * 8, hd + 6.5); g.stroke(); }
      g.restore();
      P.handX = x + rhx; P.handY = y + rhy; P.headX = x + hx; P.headY = y + hd;                            // (ignores rot: only used while upright)
    }
    /** Dot: a red ball with eyes, bottom at (x, y). `sq` < 1 squashes it; (lx, ly) is where it is looking. */
    function dot(g, x, y, sq = 1, lx = 0, ly = 0) {
      g.save(); g.translate(x, y); g.scale(1 / sq, sq);
      g.fillStyle = RED; g.strokeStyle = INK; g.lineWidth = 3.5; g.beginPath(); g.ellipse(w(30) * 0.5, -13, 13, 13, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-4, -16, 3.6, 0, TAU); g.arc(5, -16, 3.6, 0, TAU); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(-4 + lx * 1.6, -16 + ly * 1.6, 1.7, 0, TAU); g.arc(5 + lx * 1.6, -16 + ly * 1.6, 1.7, 0, TAU); g.fill();
      g.restore();
    }
    function paper(g, page) {
      g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
      g.fillStyle = '#b9d3ea'; for (let y = 58; y < H; y += 30) g.fillRect(0, y, W, 1.5);
      g.fillStyle = '#e8a0a0'; g.fillRect(52, 0, 2, H);
      g.fillStyle = '#d9d2bc'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(26, 90 + i * 150, 8, 0, TAU); g.fill(); }
      text(g, page, 604, 462, F_PAGE, '#9a927c', 'right');
    }
    function ground(g, x0 = 54, x1 = W) {
      g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, G + w(40));
      for (let x = x0 + 40; x <= x1; x += 40) g.lineTo(x, G + w(40 + x));
      g.stroke();
    }
    function sun(g, T) {
      g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(560 + w(50), 82 + w(51), 22, 0, TAU);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.floor(T * 2) * 0.2; g.moveTo(560 + Math.cos(a) * 30, 82 + Math.sin(a) * 30); g.lineTo(560 + Math.cos(a) * 41, 82 + Math.sin(a) * 41); }
      g.stroke();
    }
    function cloud(g, x, y) {
      g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 16, Math.PI * 0.9, Math.PI * 1.9); g.arc(x + 24, y - 6, 20, Math.PI * 1.1, Math.PI * 1.95); g.arc(x + 48, y + 2, 15, Math.PI * 1.3, Math.PI * 0.4); g.lineTo(x - 12, y + 10 + w(60)); g.closePath(); g.stroke();
    }
    function say(g, str, x, y, a = 1) { g.globalAlpha = clamp(a); text(g, str, x + w(70), y + w(71), F_SAY, INK, 'center'); g.globalAlpha = 1; }

    // ---- gag 1: Stick kicks Dot away; Dot comes back the long way round ----
    function fetch(g, u, T) {
      sun(g, T); cloud(g, 150 + T % 3, 110); cloud(g, 350, 80); ground(g);
      rest();
      let sx = 232, sy = G, dx = 300, dy = G, sq = 1, lookX = -1, lookY = 0;
      if (u < 3) { sx = lerp(-30, 232, u / 3); walk(u * 9); sy = G - Math.abs(Math.sin(u * 9)) * 3; }
      else if (u < 3.6) { const k = (u - 3) / 0.6; P.hr = -0.9 * k; P.kr = -0.5 * k; P.lean = -0.1 * k; P.sl = 0.8 * k; P.sr = -0.8 * k; }                      // wind up
      else if (u < 4.1) { const k = (u - 3.6) / 0.5; P.hr = lerp(-0.9, 1.3, ease(k * 2)); P.kr = -0.1; P.lean = 0.15; P.sl = -0.9; P.sr = 0.9; P.face = 2; }    // kick!
      else if (u < 8.2) { P.face = 2; P.sr = 2.5; P.er = 1.15; P.lean = 0.12; P.tilt = 0.1; }                                                              // shading his eyes: where did it go?
      else if (u < 10.6) { P.sl = 1.2; P.el = -1.9; P.sr = -1.2; P.er = 1.9; P.tilt = Math.sin(u * 3) * 0.12; }                                                // hands on hips. Hm.
      else if (u < 15.6) { P.face = 1; P.rot = Math.PI / 2 * ease((u - 10.6) / 0.45); P.sl = 2.6; P.sr = 2.9; P.hl = 0.05; P.hr = -0.05; }                      // flat on his face
      else if (u < 16.8) { P.rot = Math.PI / 2 * (1 - ease((u - 15.6) / 0.9)); P.face = 3; }
      else { sx = 232 + (u - 16.8) * 190; walk((u - 16.8) * 11); P.face = 2; }
      if (u >= 3.75 && u < 6.4) { const k = (u - 3.75) / 2.2; dx = 300 + k * 520; dy = G - Math.sin(Math.min(1, k * 1.15) * Math.PI) * 215; lookX = 1; }           // away it goes
      else if (u >= 6.4 && u < 9.7) dx = -100;
      else if (u >= 9.7 && u < 10.6) { const k = (u - 9.7) / 0.9; dx = lerp(-40, 230, k); dy = lerp(170, G - 104, k) - Math.sin(k * Math.PI) * 50; lookX = 1; }  // ...and round the world
      else if (u >= 10.6 && u < 15.6) { const t = u - 10.6, b = Math.abs(Math.sin(t * 4.2)) * 64 * Math.exp(-t * 0.6); dx = lerp(230, 286, clamp(t * 2)); dy = lerp(G - 104, G - 9, clamp(t * 2.4)) - b; sq = b < 3 ? 0.85 : 1; lookX = 0; lookY = 1; }
      else if (u >= 15.6) { const t = u - 15.6; dx = 286 + t * 175; dy = G - (dx < 320 ? 9 * (1 - t * 3) : 0) - Math.abs(Math.sin(t * 7)) * 42; lookX = 1; }
      if (u >= 3.75 && u < 4.4) { g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(292 - i * 4, G - 30 + i * 12); g.lineTo(270 - i * 6, G - 34 + i * 14); } g.stroke(); say(g, 'thwack', 336, G - 78); }
      if (u >= 5.2 && u < 8.2) say(g, '?', sx + 30, G - 128, (u - 5.2) * 2);
      stick(g, sx, sy - 7 * Math.sin(P.rot));                             // lying down, he is on the line, not in it
      if (u >= 11 && u < 15.6) {                                           // stars round his head
        g.strokeStyle = INK; g.lineWidth = 2.5;
        for (let i = 0; i < 3; i++) { const a = T * 3.4 + i * TAU / 3, x = sx + 96 + Math.cos(a) * 26, y = G - 34 + Math.sin(a) * 8; g.beginPath(); for (let k = 0; k < 5; k++) { const b = k * TAU * 0.4 - 1.57; g.lineTo(x + Math.cos(b) * 7, y + Math.sin(b) * 7); } g.closePath(); g.stroke(); }
      }
      if (u >= 10.6 && u < 11.3) say(g, 'BONK', 250, G - 150, 1);
      dot(g, dx, dy, sq, lookX, lookY);
    }
    // ---- gag 2: fishing off the dock, with Dot as the bobber ----
    function fishing(g, u, T) {
      const WY = 336, rise = smooth(7.2, 9.4, u) * (1 - smooth(12.2, 14, u)), dip = (u > 4 && u < 4.35) || (u > 4.8 && u < 5.2) ? 9 : 0, under = u >= 5.6 && u < 7.4;
      sun(g, T); cloud(g, 300, 96);
      g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath();                                   // the dock
      g.moveTo(54, 300 + w(80)); g.lineTo(236, 300 + w(81)); g.lineTo(236, 314); g.lineTo(54, 314); g.moveTo(90, 314); g.lineTo(90, 420); g.moveTo(206, 314); g.lineTo(206, 420); g.stroke();
      // the fish comes up behind the water line
      if (rise > 0) {
        const fy = WY + 150 - rise * 280;
        g.save(); g.beginPath(); g.rect(240, 0, 400, WY + 2); g.clip();
        g.fillStyle = '#cfe4f2'; g.strokeStyle = INK; g.lineWidth = 4.5; g.beginPath(); g.ellipse(450 + w(82), fy + 150, 104, 170, 0, Math.PI, TAU); g.lineTo(554, WY + 40); g.lineTo(346, WY + 40); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(468, fy - 16); g.quadraticCurveTo(500, fy - 54, 520, fy + 10); g.stroke();       // fin
        g.fillStyle = '#fff'; g.beginPath(); g.arc(404, fy + 62, 17, 0, TAU); g.fill(); g.stroke();
        const blink = u > 10.6 && u < 10.8;
        g.fillStyle = INK; g.beginPath(); if (blink) g.rect(388, fy + 60, 32, 4); else g.arc(398, fy + 64, 7, 0, TAU); g.fill();
        g.lineWidth = 4; g.beginPath(); g.moveTo(352, fy + 112); g.quadraticCurveTo(392, fy + 122 + w(83), 430, fy + 108); g.stroke();
        g.restore();
        if (u > 9.8 && u < 11.8) say(g, 'blub.', 306, fy + 84, (u - 9.8) * 3);
      }
      g.strokeStyle = '#3a7fb8'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(238, WY);                             // water
      for (let x = 238; x <= W; x += 14) g.quadraticCurveTo(x + 7, WY - 5 + Math.sin(T * 2 + x * 0.05) * 2.5, x + 14, WY + Math.sin(T * 1.6 + x * 0.08) * 1.5);
      g.stroke();
      g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i < 5; i++) { const x = 270 + i * 76 + Math.sin(T + i) * 6, y = 366 + (i % 2) * 34; g.moveTo(x, y); g.quadraticCurveTo(x + 12, y - 6, x + 24, y); } g.stroke();
      // Stick, sitting on the end of the dock
      rest(); P.sit = true; P.hl = 1.5; P.kl = -1.45 + Math.sin(T * 1.3) * 0.12; P.hr = 1.45; P.kr = -1.4 + Math.sin(T * 1.3 + 2) * 0.12;
      const asleep = u < 4, startled = (u >= 4 && u < 5.6) || (u >= 7.6 && u < 12.6);
      P.sl = 0.9; P.el = 0.7; P.sr = 1.0; P.er = 0.75; P.lean = asleep ? 0.22 : under ? -0.28 : startled && u > 7.6 ? -0.3 : 0.05; P.tilt = asleep ? 0.3 + Math.sin(T * 1.2) * 0.08 : 0;
      P.face = asleep ? 4 : startled ? 3 : u >= 14 ? 4 : 0;
      stick(g, 222, 300);
      const tipX = P.handX + 118, tipY = P.handY - 96 + (under ? 46 : 0), bx = under ? 404 + Math.sin(T * 9) * 16 : rise > 0 ? 404 : 404 + Math.sin(T * 0.8) * 3;
      const by = rise > 0.02 ? Math.min(WY + 6, WY + 150 - rise * 280 + 1) : under ? WY + 40 : WY + 6 + Math.sin(T * 2.1) * 2.5 + dip;
      g.strokeStyle = INK; g.lineWidth = 3.5; g.beginPath(); g.moveTo(P.handX - 10, P.handY + 8); g.quadraticCurveTo(P.handX + 60, P.handY - 60 + (under ? 10 : 0), tipX, tipY); g.stroke();   // rod
      g.lineWidth = 1.6; g.beginPath(); g.moveTo(tipX, tipY); g.lineTo(bx, by - (under ? 0 : 24)); g.stroke();                                                                             // line
      if (!under) dot(g, bx, by, 1, rise > 0.5 ? -1 : 0, rise > 0.5 ? 0 : 1);
      if (asleep) for (let i = 0; i < 3; i++) { const k = ((T * 0.5 + i / 3) % 1); g.globalAlpha = 1 - k; text(g, 'z', P.headX + 16 + k * 26 + i * 4, P.headY - 14 - k * 46, i === 2 ? F_SAY : F_SMALL, INK, 'center'); g.globalAlpha = 1; }
      if (u >= 4 && u < 5.6) say(g, '!', P.headX + 4, P.headY - 26);
      if (u >= 14.4) say(g, '. . .', P.headX + 10, P.headY - 28, (u - 14.4) * 2);
    }
    // ---- gag 3: the trampoline ----
    function up(g, u, T) {
      const BED = G - 46, t = u - 1.4;
      let h = 0, since = 9, idx = -1, gone = false, x = 320, floatDown = false;
      rest();
      if (u < 1) { x = lerp(-30, 214, u); walk(u * 10); }
      else if (u < 1.4) { x = lerp(214, 320, (u - 1) / 0.4); P.sl = 2.4; P.sr = -2.4; P.kl = -0.7; P.kr = -0.7; }                                     // hops aboard
      else if (u < 10.4) {
        let tt = t;
        for (let i = 0; i < HOPS.length; i++) { const d = 2 * Math.sqrt(2 * HOPS[i] / GRAV); if (tt < d) { h = Math.sqrt(2 * GRAV * HOPS[i]) * tt - 0.5 * GRAV * tt * tt; since = tt; idx = i; break; } tt -= d; }
        if (idx < 0) { h = 1500 * tt; since = tt; idx = 4; gone = h > 520; }
        const rising = idx === 4 || since < Math.sqrt(2 * HOPS[idx] / GRAV);
        P.sl = rising ? 2.7 : 1.5 + Math.sin(T * 30) * (idx >= 2 ? 0.6 : 0); P.sr = rising ? -2.7 : -1.5 - Math.sin(T * 30 + 1) * (idx >= 2 ? 0.6 : 0); P.el = 0.2; P.er = 0.2;
        P.kl = rising ? -0.1 : -0.9; P.kr = rising ? -0.1 : -0.9; P.hl = rising ? 0.1 : 0.7; P.hr = rising ? -0.1 : 0.5; P.face = idx >= 3 ? 3 : idx >= 1 ? 2 : 0;
      } else if (u < 13.2) { floatDown = true; const k = (u - 10.4) / 2.8; h = lerp(470, 0, k); x = 320 + Math.sin(k * 7) * 26 * (1 - k); P.sr = 3.05; P.er = 0.05; P.sl = 0.5; P.hl = 0.25; P.hr = -0.1; P.face = 2; P.lean = Math.sin(k * 7 + 1) * 0.12; }
      else { P.lean = 0.95 * Math.sin(clamp((u - 13.2) / 0.8) * Math.PI); P.sl = 1.2; P.sr = -1.0; P.face = 2; }
      const onBed = u >= 1.4, dipT = u >= 1.4 && u < 10.4 ? since : u >= 13.2 ? u - 13.2 : 9, sag = onBed ? Math.max(0, 1 - dipT * 7) * 16 + (h <= 0.5 && u >= 13.2 ? 5 : 0) : 0;
      sun(g, T); cloud(g, 120, 90); cloud(g, 400, 130); ground(g);
      g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath();                                   // the trampoline
      g.moveTo(232, BED); g.lineTo(222, G); g.moveTo(408, BED); g.lineTo(418, G); g.moveTo(232, BED + w(90)); g.quadraticCurveTo(320, BED + sag * 2 + (gone ? Math.sin(T * 40) * 3 * Math.max(0, 1 - (t - HOP_T) * 0.8) : 0), 408, BED + w(91)); g.stroke();
      g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 8; i++) { g.moveTo(240 + i * 23, BED + 3); g.lineTo(244 + i * 23, BED + 12); } g.stroke();
      const dh = Math.abs(Math.sin(T * 5.2)) * 26 * (gone ? 0 : 1);
      dot(g, 470, G - dh, dh < 3 && !gone ? 0.86 : 1, -1, gone || floatDown || h > 80 ? -1 : 0);
      if (!gone) {
        const k = (u - 1) / 0.4;
        stick(g, x, u < 1 ? G : u < 1.4 ? G - 46 * k - Math.sin(k * Math.PI) * 40 : BED + sag - Math.max(0, h));
        if (floatDown) {                                                   // the umbrella, obviously
          const ux = P.handX, uy = P.handY;
          g.strokeStyle = INK; g.lineWidth = 3.5; g.beginPath(); g.moveTo(ux, uy); g.lineTo(ux, uy - 54); g.stroke();
          g.fillStyle = RED; g.beginPath(); g.moveTo(ux - 52, uy - 52); g.quadraticCurveTo(ux, uy - 112, ux + 52, uy - 52); g.quadraticCurveTo(ux + 39, uy - 62, ux + 26, uy - 52); g.quadraticCurveTo(ux + 13, uy - 62, ux, uy - 52); g.quadraticCurveTo(ux - 13, uy - 62, ux - 26, uy - 52); g.quadraticCurveTo(ux - 39, uy - 62, ux - 52, uy - 52); g.closePath(); g.fill(); g.stroke();
        }
      } else if (u > 7.2 && u < 9.8) say(g, '. . .', 470, G - 62, (u - 7.2) * 2);
      if (idx >= 0 && idx < 4 && since < 0.22 && t > 0.05) say(g, idx === 3 ? 'BOING!' : 'boing', 320 + (idx % 2 ? 96 : -96), BED - 14 - idx * 6);
      if (idx === 4 && !gone) say(g, 'whee', 392, 120);
      if (u >= 13.4) say(g, 'ta-da', 404, BED - 96, (u - 13.4) * 3);
    }
    function card(g, top, bottom, T) {
      text(g, top, W / 2 + w(100), 200 + w(101), F_BIG, INK, 'center');
      g.strokeStyle = RED; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(130, 222 + w(102)); g.quadraticCurveTo(320, 236 + w(103), 510, 220 + w(104)); g.stroke();
      text(g, bottom, W / 2 + w(105), 290 + w(106), F_IN, INK, 'center');
      rest(); P.sr = 2.6; P.er = 0.4 + Math.sin(T * 9) * 0.35; P.face = 2; stick(g, 150, 420); dot(g, 500, 420 - Math.abs(Math.sin(T * 5)) * 30, 1, -1, 0);
    }
    const SCENES = [fetch, fishing, up], PAGES = ['p. 7', 'p. 8', 'p. 9', 'p. 10'], INS = GAGS.map(([name]) => `in  "${name}"`);
    return {
      draw(g, c) {
        q = Math.floor(c.T * 8); jit = c.reduceMotion ? 0 : 1;
        let u = ((c.T % CYCLE) + CYCLE) % CYCLE, i = 0;
        for (; i < GAGS.length; i++) { const len = CARD + GAGS[i][1]; if (u < len) break; u -= len; }
        paper(g, PAGES[i]);
        if (i === GAGS.length) card(g, 'THE END', '(for now)', c.T);
        else if (u < CARD) card(g, 'STICK & DOT', INS[i], c.T);
        else SCENES[i](g, u - CARD, c.T);
        g.globalAlpha = 0.75; text(g, 'TOON SHED 7', 600, 44, F_BUG, '#8a8270', 'right'); g.globalAlpha = 1;
      },
      // A tune for mallets and tuba, plus the cartoon's own noises on cue (boing, bonk, the slide whistle).
      audio: {
        gain: 1.3,
        step: 0.1,
        tick(A, n, t) {
          const cyc = ((n % 580) + 580) % 580, s = ((n % 32) + 32) % 32;
          if (n % 2 === 0) {
            const e = s / 2, bar = Math.floor(n / 32), root = [60, 65, 67, 60][((bar % 4) + 4) % 4], TUNE = [0, 4, 7, 4, 9, 7, 4, null, 0, 4, 7, 12, 11, 7, 4, null];
            if (e % 2 === 0) tone(A, 'triangle', hz(e % 4 === 0 ? root - 24 : root - 17), t, 0.16, 0.16);
            const m = TUNE[(e + (bar % 2) * 8) % 16]; if (m !== null) mallet(A, root + 12 + m, t, 0.07, 0.22);
            if (e % 4 === 2) hit(A, t, 0.03, 0.05, { type: 'bandpass', f: 2600, q: 3 });
          }
          const at = (sec) => cyc === Math.round(sec * 10);
          if (at(CARD + 3.7)) tone(A, 'sine', 240, t, 0.3, 0.16, { to: 900, glide: 0.25 });                                   // the kick
          if (at(CARD + 10.6)) { mallet(A, 48, t, 0.25, 0.3); hit(A, t, 0.12, 0.12, { type: 'lowpass', f: 700 }); }             // bonk
          if (at(CARD * 2 + 18 + 9.9)) tone(A, 'sine', 150, t, 0.4, 0.2, { to: 70, glide: 0.3 });                                // blub
          const g3 = CARD * 3 + 34 + 1.4;
          for (let i = 0, acc = 0; i < HOPS.length; i++) { if (at(g3 + acc)) tone(A, 'sine', 180 + i * 50, t, 0.25, 0.14, { to: 420 + i * 120, glide: 0.2 }); acc += 2 * Math.sqrt(2 * HOPS[i] / GRAV); }
          if (at(g3 + HOP_T)) tone(A, 'sine', 400, t, 0.9, 0.14, { to: 2400, glide: 0.8, hold: true });                           // up he goes
          if (at(CARD * 3 + 34 + 10.4)) tone(A, 'sine', 1800, t, 2.6, 0.08, { to: 500, glide: 2.6, hold: true });                // and gently down
        },
      },
    };
  },
};
