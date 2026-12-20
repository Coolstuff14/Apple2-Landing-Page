// Channel 5: Deal Den, the all-night shopping channel. One invented gadget every ten minutes, a countdown to the
// end of the offer (the end of the ten minutes), a dwindling stock number and a phone number from the block that
// is reserved for fiction (555-01xx).
import { W, F, TAU, hash, text, fit, crawl, rrect, pad2 } from './util.js';
import { mallet, bass, hat, hit } from './synth.js';

const F_LOGO = `italic bold 30px ${F.impact}`, F_ITEM = `bold 13px ${F.sans}`, F_NAME = `bold 31px ${F.impact}`, F_TAGLINE = `italic bold 19px ${F.sans}`, F_WAS = `bold 19px ${F.sans}`,
  F_PRICE = `bold 68px ${F.impact}`, F_PAY = `bold 17px ${F.sans}`, F_BOX = `bold 13px ${F.sans}`, F_TIME = `bold 30px ${F.mono}`, F_CALL = `bold 25px ${F.impact}`, F_PHONE = `bold 36px ${F.impact}`,
  F_FINE = `bold 18px ${F.sans}`, F_BURST = `bold 17px ${F.impact}`, F_OPS = `italic bold 14px ${F.sans}`, F_FIND = `bold 9px ${F.sans}`;
const OFFER = 600;
const PHONE = '1-800-555-0198';

// ---- the merchandise, each drawn around (0, 0) in a box about 220 x 240 ----
function spatulamp(g, T) {
  g.fillStyle = '#3a3a44'; g.beginPath(); g.ellipse(0, 104, 62, 14, 0, 0, TAU); g.fill(); g.fillStyle = '#56566a'; g.beginPath(); g.ellipse(0, 98, 62, 14, 0, 0, TAU); g.fill();
  g.fillStyle = '#c0392b'; rrect(g, -9, -10, 18, 110, 8); g.fill();                              // handle
  g.fillStyle = '#d8dce6'; g.fillRect(-5, -44, 10, 40);                                           // shank
  g.fillStyle = '#e9edf5'; rrect(g, -40, -112, 80, 72, 10); g.fill();                             // the spatula's blade...
  g.fillStyle = '#7a8296'; for (let i = 0; i < 4; i++) { rrect(g, -28 + i * 16, -100, 8, 46, 4); g.fill(); }
  const glow = 0.75 + 0.25 * Math.sin(T * 2.2);
  g.fillStyle = '#ffec96'; g.globalAlpha = 0.20 * glow; g.beginPath(); g.arc(0, -76, 96, 0, TAU); g.fill();    // ...which is also, somehow, a lamp
  g.globalAlpha = 0.30 * glow; g.beginPath(); g.arc(0, -76, 62, 0, TAU); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = '#ffe98a'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath();
  for (let i = 0; i < 7; i++) { const a = -Math.PI + i * Math.PI / 6; g.moveTo(Math.cos(a) * 64, -76 + Math.sin(a) * 64); g.lineTo(Math.cos(a) * 80, -76 + Math.sin(a) * 80); }
  g.stroke();
}
function sock(g, x, y, col, flip) {
  g.save(); g.translate(x, y); g.scale(flip, 1);
  g.fillStyle = col; g.beginPath(); g.moveTo(-16, -46); g.lineTo(14, -46); g.lineTo(14, 4); g.quadraticCurveTo(44, 10, 44, 28); g.quadraticCurveTo(44, 44, 20, 44); g.lineTo(-2, 44); g.quadraticCurveTo(-16, 44, -16, 26); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.fillRect(-16, -46, 30, 12); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(-16, -22, 30, 6); g.fillRect(-16, -8, 30, 6);
  g.restore();
}
function sockfinder(g, T) {
  g.fillStyle = '#2a2f3a'; rrect(g, -46, -30, 92, 120, 12); g.fill(); g.fillStyle = '#12161e'; rrect(g, -34, -16, 68, 44, 6); g.fill();
  g.strokeStyle = '#40ff70'; g.lineWidth = 2; g.beginPath(); g.arc(0, 6, 16, 0, TAU); g.moveTo(0, 6); g.lineTo(Math.cos(T * 2) * 16, 6 + Math.sin(T * 2) * 16); g.stroke();
  g.fillStyle = Math.sin(T * TAU) > 0 ? '#ff4040' : '#5a1010'; g.beginPath(); g.arc(-22, 50, 7, 0, TAU); g.fill();
  g.fillStyle = '#c8ccd6'; g.fillRect(-6, 44, 36, 6); g.fillRect(-6, 56, 36, 6); g.fillRect(-6, 68, 22, 6);
  g.strokeStyle = '#c8ccd6'; g.lineWidth = 4; g.beginPath(); g.moveTo(28, -30); g.lineTo(44, -96); g.stroke(); g.fillStyle = '#ff4040'; g.beginPath(); g.arc(44, -98, 6, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3;
  for (let i = 0; i < 3; i++) { const r = 14 + ((T * 22 + i * 12) % 36); g.globalAlpha = 1 - (r - 14) / 36; g.beginPath(); g.arc(44, -98, r, -2.4, -0.7); g.stroke(); }
  g.globalAlpha = 1;
  sock(g, -84, 52, '#e84a8a', 1); sock(g, 90, 44, '#3aa0e8', -1);
}
function remote(g, x, y, s, buttons, col) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = col; rrect(g, -22, -70, 44, 140, 12); g.fill();
  if (buttons) { g.fillStyle = '#d8dce6'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(-11 + (i % 3) * 11, -34 + Math.floor(i / 3) * 16, 3.6, 0, TAU); g.fill(); } g.fillStyle = '#e84a4a'; g.beginPath(); g.arc(-11, -54, 4.5, 0, TAU); g.fill(); }
  else { g.fillStyle = '#e84a4a'; g.beginPath(); g.arc(0, -18, 15, 0, TAU); g.fill(); text(g, 'FIND', 0, -15, F_FIND, '#fff', 'center'); }
  g.restore();
}
function remoteremote(g, T) {
  remote(g, -46, 14, 1.25, false, '#2f3440'); remote(g, 72, 44, 0.8, true, '#4a4f5e');
  g.strokeStyle = '#ffe24a'; g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const r = 26 + ((T * 30 + i * 18) % 54); g.globalAlpha = 1 - (r - 26) / 54; g.beginPath(); g.arc(-46, -10, r, -0.9, 0.5); g.stroke(); }
  g.globalAlpha = 1;
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(92, -34); g.lineTo(100, -48); g.moveTo(102, -24); g.lineTo(116, -30); g.moveTo(78, -38); g.lineTo(76, -54); g.stroke();   // "here I am"
}
function everice(g, T) {
  g.fillStyle = 'rgba(210,235,255,0.22)'; g.beginPath(); g.moveTo(-66, -70); g.lineTo(66, -70); g.lineTo(50, 100); g.lineTo(-50, 100); g.closePath(); g.fill();
  g.fillStyle = 'rgba(120,190,255,0.45)'; g.beginPath(); g.moveTo(-60, -16); g.lineTo(60, -16); g.lineTo(50, 100); g.lineTo(-50, 100); g.closePath(); g.fill();
  const bob = Math.sin(T * 1.4) * 4;
  g.save(); g.translate(0, 18 + bob); g.rotate(0.18);
  g.fillStyle = '#8a8f98'; g.beginPath(); g.moveTo(-34, -22); g.lineTo(12, -34); g.lineTo(38, -10); g.lineTo(30, 26); g.lineTo(-14, 34); g.lineTo(-40, 8); g.closePath(); g.fill();
  g.fillStyle = '#a8adb6'; g.beginPath(); g.moveTo(-34, -22); g.lineTo(12, -34); g.lineTo(38, -10); g.lineTo(-4, 0); g.closePath(); g.fill();
  g.fillStyle = '#6e737c'; g.beginPath(); g.moveTo(-4, 0); g.lineTo(38, -10); g.lineTo(30, 26); g.lineTo(-14, 34); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(-66, -70); g.lineTo(-50, 100); g.lineTo(50, 100); g.lineTo(66, -70); g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.moveTo(36, -100); g.lineTo(14, 20); g.stroke();                                                               // straw
  g.strokeStyle = '#e84a4a'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(32 - i * 4, -92 + i * 22); g.lineTo(38 - i * 4, -86 + i * 22); } g.stroke();
}
// [name line 1, line 2, tagline, was, now, payments, fine print, art]
const ITEMS = [
  ['THE SPATU-LAMP', '3000', 'It flips. It illuminates.', '$49.95', '$19.95', '3 easy payments of $6.65', 'Do not flip the lamp. Do not read by the pancake.', spatulamp],
  ['TURBO', 'SOCK FINDER', 'Never lose a sock again!*', '$39.99', '$14.99', '2 easy payments of $7.50', '*Finds one sock at a time. Results vary by dryer.', sockfinder],
  ['THE REMOTE', 'REMOTE', 'The remote that finds your remote.', '$34.95', '$12.95', '2 easy payments of $6.48', 'Remote Remote finder sold separately.', remoteremote],
  ['EVER-ICE', 'FOREVER CUBE', 'The ice cube that never melts!*', '$29.95', '$9.95', '1 easy payment of $9.95', '*It is a rock. A very clean rock.', everice],
];
const SAYS = ['"I own six." - Dot, Lower Birchwick', '"I was asleep and then I had one." - Walt, Loon Notch', '"My sister has the other one." - Bev, E. Mittenfield', '"It came in a box." - Earl, Fiddlehead Falls'];

export default {
  id: 'shopping', number: 5, name: 'Deal Den',
  listing: (T, seed) => 'Deal Den: ' + ITEMS[Math.floor(hash(Math.floor(T / OFFER), seed, 50) * ITEMS.length)].slice(0, 2).join(' ').replace('THE ', ''),
  create(env) {
    let bg = null, stage = null, sec = -1, left = '', stock = '', strip = '', was = '', pay = '', item = '';
    return {
      draw(g, c) {
        if (!bg) {
          bg = g.createLinearGradient(0, 0, 640, 480); bg.addColorStop(0, '#0e7a8a'); bg.addColorStop(0.5, '#3a2a9a'); bg.addColorStop(1, '#8a1a7a');
          stage = g.createRadialGradient(182, 222, 10, 182, 222, 190); stage.addColorStop(0, '#fff6c8'); stage.addColorStop(0.5, '#ffc04a'); stage.addColorStop(1, 'rgba(255,120,40,0)');
        }
        const slot = Math.floor(c.T / OFFER), u = c.T - slot * OFFER, k = Math.floor(hash(slot, env.seed, 50) * ITEMS.length), it = ITEMS[k], T = c.reduceMotion ? 0 : c.T;
        if (sec !== Math.floor(c.T)) {                                   // text that changes once a second is built once a second
          sec = Math.floor(c.T); const r = Math.ceil(OFFER - u);
          left = `${pad2(Math.floor(r / 60))}:${pad2(r % 60)}`; stock = `ONLY ${Math.max(3, 2418 - Math.floor(u * 4) - Math.floor(hash(sec >> 2, 51) * 3))} LEFT!`;
          strip = `${it[6]}     ${SAYS[k]}     Operators are standing by. Both of them.     Offer ends when the clock does.     `;
          was = 'WAS ' + it[3]; pay = 'or ' + it[5]; item = 'DD-' + pad2(k + 41) + '7';
        }
        g.fillStyle = bg; g.fillRect(0, 0, W, 480);
        // the stage: turning rays, a glow, the product on its turntable
        g.save(); g.translate(182, 222); g.rotate(T * 0.12); g.fillStyle = 'rgba(255,255,255,0.10)';
        for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.beginPath(); g.moveTo(0, 0); g.lineTo(-34, -330); g.lineTo(34, -330); g.closePath(); g.fill(); }
        g.restore();
        g.fillStyle = stage; g.fillRect(0, 30, 372, 384);
        g.save(); g.translate(182, 226 + Math.sin(T * 1.1) * 3); g.rotate(Math.sin(T * 0.7) * 0.05); it[7](g, T); g.restore();
        g.fillStyle = '#fff';
        for (let i = 0; i < 5; i++) {                                   // twinkles
          const x = 182 + Math.cos(i * 2.4 + 0.6) * (118 + (i % 2) * 26), y = 216 + Math.sin(i * 2.4 + 0.6) * 118, s = 4 + 9 * Math.max(0, Math.sin(T * 2.4 + i * 1.9));
          g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s); g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill();
        }
        // logo and the starburst
        g.fillStyle = '#ffe23a'; rrect(g, 30, 30, 170, 42, 8); g.fill(); g.fillStyle = '#c8102e'; rrect(g, 34, 34, 162, 34, 6); g.fill();
        text(g, 'DEAL DEN', 115, 62, F_LOGO, '#fff', 'center', '#5a0010');
        g.save(); g.translate(306, 92); g.rotate(-0.22 + Math.sin(T * 1.6) * 0.04); g.fillStyle = '#e8102e'; g.beginPath();
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = i % 2 ? 36 : 47; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill(); text(g, 'AS SEEN', 0, -3, F_BURST, '#ffe23a', 'center'); text(g, 'RIGHT HERE', 0, 15, F_BOX, '#fff', 'center'); g.restore();
        // the offer
        g.fillStyle = 'rgba(10,6,40,0.78)'; rrect(g, 372, 30, 240, 340, 10); g.fill();
        fit(g, it[0], 492, 70, 220, F_NAME, '#fff', 'center', '#000'); fit(g, it[1], 492, 104, 220, F_NAME, '#ffe23a', 'center', '#000');
        fit(g, it[2], 492, 132, 222, F_TAGLINE, '#9fe8ff', 'center');
        text(g, was, 492, 164, F_WAS, '#c8c8d8', 'center'); g.strokeStyle = '#ff4040'; g.lineWidth = 3; g.beginPath(); g.moveTo(432, 162); g.lineTo(554, 152); g.stroke();
        text(g, it[4], 492, 230, F_PRICE, '#ffe23a', 'center', '#c8102e', 3);
        fit(g, pay, 492, 256, 222, F_PAY, '#fff', 'center');
        g.fillStyle = '#000'; rrect(g, 386, 270, 104, 60, 6); g.fill(); rrect(g, 498, 270, 100, 60, 6); g.fill();
        text(g, 'OFFER ENDS IN', 438, 287, F_BOX, '#ff8a8a', 'center'); text(g, left, 438, 320, F_TIME, '#ff4040', 'center');
        text(g, 'ITEM NO.', 548, 287, F_BOX, '#9fe8ff', 'center'); text(g, item, 548, 318, F_CALL, '#fff', 'center');
        fit(g, stock, 492, 356, 216, F_WAS, c.reduceMotion || Math.sin(c.T * TAU * 0.5) > -0.3 ? '#ffe23a' : '#fff', 'center');
        // the phone bar
        g.fillStyle = '#ffe23a'; g.fillRect(0, 378, W, 44); g.fillStyle = '#c8102e'; g.fillRect(0, 378, 172, 44);
        g.beginPath(); g.moveTo(172, 378); g.lineTo(190, 400); g.lineTo(172, 422); g.closePath(); g.fill();
        text(g, 'CALL NOW!', 88, 409, F_CALL, c.reduceMotion || Math.sin(c.T * TAU) > 0 ? '#fff' : '#ffe23a', 'center');
        text(g, PHONE, 346, 413, F_PHONE, '#1a0a3a', 'center');
        text(g, 'toll-free,', 604, 397, F_OPS, '#7a1a2a', 'right'); text(g, 'pretend', 604, 414, F_OPS, '#7a1a2a', 'right');
        g.fillStyle = '#1a0a3a'; g.fillRect(0, 422, W, 30);
        crawl(g, strip, c.T, 444, F_FINE, '#fff', 70, 0);
      },
      // Sales music: oom-pah bass, a bright arpeggio that never resolves, a clap on two and four.
      audio: {
        gain: 1.6,
        step: 60 / 132 / 2,
        tick(A, n, t) {
          const s = ((n % 8) + 8) % 8, bar = Math.floor(n / 8), ROOT = [48, 45, 41, 43][((bar % 4) + 4) % 4], minor = ((bar % 4) + 4) % 4 === 1;
          if (s % 2 === 0) bass(A, s % 4 === 0 ? ROOT - 12 : ROOT - 5, t, 0.2, 0.2, 'square');
          const AR = [0, minor ? 3 : 4, 7, 12, 7, minor ? 3 : 4, 12, 7];
          mallet(A, ROOT + 24 + AR[s], t, 0.07, 0.25);
          if (s === 2 || s === 6) hit(A, t, 0.12, 0.09, { type: 'bandpass', f: 1500, q: 0.9 });
          hat(A, t, s % 2 ? 0.03 : 0.015);
          if (s === 0 && bar % 4 === 0) { mallet(A, 96, t, 0.06, 0.9); mallet(A, 100, t + 0.08, 0.05, 0.9); }                // the "ding" of a sale
        },
      },
    };
  },
};
