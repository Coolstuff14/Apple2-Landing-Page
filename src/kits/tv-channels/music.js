// Channel 8: Video Attic, wall-to-wall music videos by bands that never existed. Four songs of three minutes each
// in rotation; the picture moves on the beat of the song's own synthesised track (both run off the same clock), and
// the credit sits in the lower left at the start and the end, the way it always did.
// Nothing flashes: the beat moves things (squash, zoom, sway), it never blinks the whole screen.
import { W, H, F, TAU, hash, clamp, fract, smooth, text, fit, rrect } from './util.js';
import { PICTO, pine } from './art.js';
import { kick, snare, hat, hit, tone, bass, mallet, pad, hz } from './synth.js';

const F_BAND = `bold 25px ${F.sans}`, F_SONG = `italic bold 23px ${F.sans}`, F_ALB = `19px ${F.sans}`, F_BUG = `italic bold 18px ${F.impact}`, F_BUG2 = `bold 11px ${F.sans}`;
const LEN = 180;                                   // every song: 3 minutes = a whole number of bars at any tempo that is a multiple of 4
// roots = one chord per bar (4-bar loop); drums = 16 steps each of kick / snare / hat ('x' hit, 'o' open hat)
const SONGS = [
  { band: 'The Lawn Flamingos', song: '"Dial-Up Heart"', album: '56K Summer', label: 'Garage Door Records', bpm: 120, look: 'band',
    roots: [57, 53, 48, 55], minor: [1, 0, 0, 0], k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx', lead: 'square', bassType: 'triangle', dens: 0.55 },
  { band: 'DJ Snowplow', song: '"Frost Heave (Radio Edit)"', album: 'Route 9 After Dark', label: 'Mud Season Recordings', bpm: 136, look: 'tunnel',
    roots: [45, 45, 48, 43], minor: [1, 1, 0, 0], k: 'x...x...x...x...', s: '....x.......x...', h: '..o...o...o...o.', lead: 'sawtooth', bassType: 'sawtooth', dens: 0.7, acid: true },
  { band: 'Velvet Modem', song: '"Call Waiting"', album: 'Busy Signal', label: 'Second Line Tapes', bpm: 92, look: 'lava',
    roots: [50, 50, 46, 48], minor: [1, 1, 0, 0], k: 'x.....x...x.....', s: '....x.......x..x', h: 'x..x..x.x..x..x.', lead: 'mallet', bassType: 'triangle', dens: 0.35 },
  { band: 'Screen Door Slam', song: '"Flannel in July"', album: 'Black Fly Season', label: 'Woodshed Sound', bpm: 104, look: 'grid',
    roots: [52, 55, 57, 50], minor: [0, 0, 0, 0], k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', lead: 'sawtooth', bassType: 'sawtooth', dens: 0.45, chug: true },
];
const songAt = (T, seed) => SONGS[(Math.floor(T / LEN) + Math.floor(hash(seed, 80) * SONGS.length)) % SONGS.length];
const NEON = ['#ff3ea5', '#35e0ff', '#ffe23a', '#6aff6a', '#b06aff', '#ff8a2a'];

function eyes(g, x, y, look) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 9, y, 7, 0, TAU); g.arc(x + 9, y, 7, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(x - 9 + look, y + 1, 3, 0, TAU); g.arc(x + 9 + look, y + 1, 3, 0, TAU); g.fill(); }
function legs(g, x, y, sway) { g.strokeStyle = '#111'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 12, y); g.lineTo(x - 14 + sway, y + 34); g.lineTo(x - 22 + sway, y + 34); g.moveTo(x + 12, y); g.lineTo(x + 14 + sway, y + 34); g.lineTo(x + 22 + sway, y + 34); g.stroke(); }
// ---- the videos. b = beats since the song began, p = 1 on each beat falling to 0, T = seconds ----
function band(g, b, p, T) {
  g.fillStyle = '#140a2a'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(0, -62);                                         // the stage sits high, leaving the lower left for the credit
  g.fillStyle = '#2a1648'; g.fillRect(0, 300, W, 260);
  for (let i = 0; i < 16; i++) {                                         // the graphic equaliser on the back wall
    const hgt = 30 + 150 * (0.35 + 0.65 * hash(i, Math.floor(b * 2), 81)) * (0.55 + 0.45 * p);
    g.fillStyle = NEON[i % 6]; g.globalAlpha = 0.5; g.fillRect(40 + i * 36, 300 - hgt, 26, hgt);
  }
  g.globalAlpha = 1;
  g.fillStyle = '#3a2260'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(320 + (i - 4) * 60, 300); g.lineTo(320 + (i - 3.6) * 60, 300); g.lineTo(320 + (i - 3.6) * 260, 560); g.lineTo(320 + (i - 4) * 260, 560); g.closePath(); g.fill(); }
  for (let i = 0; i < 3; i++) {                                           // three spotlights, swinging
    const x = 150 + i * 170, a = Math.sin(b * 0.5 + i * 2.1) * 0.35;
    g.fillStyle = NEON[(i * 2 + Math.floor(b / 8)) % 6]; g.globalAlpha = 0.16; g.beginPath(); g.moveTo(x - 8, 62); g.lineTo(x + 8, 62); g.lineTo(x + Math.sin(a) * 440 + 90, 500); g.lineTo(x + Math.sin(a) * 440 - 90, 500); g.closePath(); g.fill();
  }
  g.globalAlpha = 1; g.lineCap = 'round';
  // Square, on drums
  const dy = -p * 8, hitL = fract(b * 2) < 0.5;
  legs(g, 470, 344, 0); g.fillStyle = '#35e0ff'; rrect(g, 434, 274 + dy, 72, 72, 8); g.fill(); eyes(g, 470, 300 + dy, -2);
  g.strokeStyle = '#111'; g.lineWidth = 4; g.beginPath(); g.moveTo(462, 322 + dy); g.lineTo(478, 322 + dy); g.stroke();
  g.fillStyle = '#e8e8f0'; g.beginPath(); g.ellipse(410, 372, 36, 11, 0, 0, TAU); g.ellipse(530, 372, 36, 11, 0, 0, TAU); g.fill(); g.fillStyle = '#c8102e'; g.fillRect(374, 372, 72, 36); g.fillRect(494, 372, 72, 36);
  g.strokeStyle = '#ffe23a'; g.lineWidth = 4; g.beginPath(); g.moveTo(560, 300); g.lineTo(604, 292 + p * 6); g.moveTo(582, 296); g.lineTo(582, 400); g.stroke();
  g.strokeStyle = '#f0d8a0'; g.lineWidth = 4; g.beginPath(); g.moveTo(438, 318 + dy); g.lineTo(412, hitL ? 362 : 330); g.moveTo(502, 318 + dy); g.lineTo(528, hitL ? 330 : 362); g.stroke();
  // Triangle, on keys
  const sw = Math.sin(b * Math.PI) * 6;
  legs(g, 160, 350, 0); g.fillStyle = '#ffe23a'; g.beginPath(); g.moveTo(160 + sw, 256 - p * 6); g.lineTo(206, 352); g.lineTo(114, 352); g.closePath(); g.fill(); eyes(g, 160 + sw * 0.5, 320, 2);
  g.fillStyle = '#111'; g.fillRect(100, 366, 130, 8); g.fillRect(108, 374, 6, 60); g.fillRect(216, 374, 6, 60); g.fillStyle = '#fff'; g.fillRect(100, 352, 130, 14);
  g.fillStyle = '#111'; for (let i = 0; i < 9; i++) g.fillRect(108 + i * 14, 352, 5, 8);
  g.fillStyle = '#ff3ea5'; g.fillRect(104 + Math.floor(hash(Math.floor(b * 2), 82) * 8) * 14, 356, 12, 10);
  // Circle, singing
  const cy = 330 - p * 14, open = 5 + 9 * Math.abs(Math.sin(b * Math.PI * 2));
  legs(g, 320, 372 - p * 4, Math.sin(b * Math.PI) * 5); g.fillStyle = '#ff3ea5'; g.beginPath(); g.arc(320, cy, 46, 0, TAU); g.fill(); eyes(g, 320, cy - 12, 0);
  g.fillStyle = '#5a0a2a'; g.beginPath(); g.ellipse(320, cy + 16, 11, open, 0, 0, TAU); g.fill();
  g.strokeStyle = '#c8c8d8'; g.lineWidth = 4; g.beginPath(); g.moveTo(366, 440); g.lineTo(366, cy + 20); g.lineTo(348, cy + 14); g.stroke(); g.fillStyle = '#333'; g.beginPath(); g.arc(344, cy + 13, 8, 0, TAU); g.fill();
  g.restore();
}
function tunnel(g, b, p, T) {
  g.fillStyle = '#04040c'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(320, 240);
  for (let i = 13; i >= 0; i--) {                                         // squares rushing past
    const s = fract((i + b * 0.5) / 14), size = Math.pow(s, 1.7) * 760 + 6;
    g.save(); g.rotate(b * 0.08 + s * 1.2); g.strokeStyle = NEON[(i + Math.floor(b / 4)) % 6]; g.lineWidth = 2 + s * 9; g.globalAlpha = clamp(s * 2.5) * 0.9; g.strokeRect(-size / 2, -size / 2, size, size); g.restore();
  }
  g.globalAlpha = 1; g.fillStyle = '#fff';
  for (let i = 0; i < 46; i++) {                                          // snow in the headlights
    const z = fract(hash(i, 83) + T * (0.25 + hash(i, 84) * 0.3)), a = hash(i, 85) * TAU, r = z * z * 420;
    g.globalAlpha = clamp(z * 2); g.fillRect(Math.cos(a) * r, Math.sin(a) * r * 0.75, 1 + z * 4, 1 + z * 4);
  }
  g.globalAlpha = 1; g.translate(0, 56 - p * 10 + Math.sin(b * Math.PI * 0.5) * 6); g.rotate(Math.sin(b * Math.PI * 0.25) * 0.06);
  g.fillStyle = 'rgba(255,240,170,0.16)'; g.beginPath(); g.moveTo(54, 4); g.lineTo(330, -90); g.lineTo(330, 120); g.closePath(); g.fill();
  g.scale(1.9, 1.9); PICTO.plow(g, '#ff8a2a'); g.restore();
}
function lava(g, b, p, T) {
  g.fillStyle = '#16082c'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(320, 240);
  for (let k = 0; k < 6; k++) {                                           // six-fold kaleidoscope of slow blobs
    g.rotate(TAU / 6);
    for (let i = 0; i < 5; i++) {
      const r = 60 + i * 44 + Math.sin(T * 0.35 + i * 1.3) * 26, a = Math.sin(T * 0.21 + i) * 0.42, sz = 24 + i * 7 + p * 5;
      g.fillStyle = NEON[(i + Math.floor(b / 16)) % 6]; g.globalAlpha = 0.34; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, sz, 0, TAU); g.fill();
    }
  }
  g.globalAlpha = 1; g.rotate(Math.sin(T * 0.4) * 0.3); const s = 1 + p * 0.06; g.scale(s, s);
  g.strokeStyle = '#fff'; g.lineWidth = 20; g.lineCap = 'round'; g.beginPath(); g.arc(0, 26, 62, Math.PI * 1.12, Math.PI * 1.88); g.stroke();            // a telephone receiver, waiting
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-60, 6, 22, 15, -0.9, 0, TAU); g.ellipse(60, 6, 22, 15, 0.9, 0, TAU); g.fill();
  g.restore();
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (let i = 0; i < 3; i++) { const r = 110 + fract(b / 4 + i / 3) * 90; g.globalAlpha = 0.5 * (1 - fract(b / 4 + i / 3)); g.beginPath(); g.arc(320, 240, r, -0.5, 0.5); g.stroke(); g.beginPath(); g.arc(320, 240, r, Math.PI - 0.5, Math.PI + 0.5); g.stroke(); }
  g.globalAlpha = 1;
}
function grid(g, b, p, T, sky, sunG) {
  g.fillStyle = sky; g.fillRect(0, 0, W, 300);
  const r = 96 + p * 5;
  g.save(); g.beginPath(); g.arc(320, 236, r, 0, TAU); g.clip(); g.fillStyle = sunG; g.fillRect(200, 120, 240, 240);
  g.fillStyle = '#2a0a3a'; for (let i = 0; i < 6; i++) { const y = 246 + i * 16 + fract(b / 8) * 16; g.fillRect(200, y, 240, 3 + i * 1.6); }
  g.restore();
  for (let i = 0; i < 16; i++) pine(g, i * 46 - 16 + hash(i, 86) * 20, 304, 40 + hash(i, 87) * 46, '#12041e');
  g.fillStyle = '#12041e'; g.fillRect(0, 300, W, 180);
  g.strokeStyle = '#ff3ea5'; g.lineWidth = 2; g.beginPath();
  for (let i = -12; i <= 12; i++) { g.moveTo(320 + i * 22, 300); g.lineTo(320 + i * 150, 480); }
  for (let i = 0; i < 9; i++) { const z = fract(i / 9 + b / 18), y = 300 + z * z * 180; g.moveTo(0, y); g.lineTo(W, y); }
  g.stroke();
  g.globalAlpha = 0.15; g.fillStyle = '#c8102e';                         // the flannel
  for (let i = 0; i < 7; i++) g.fillRect(i * 100 - 20 + Math.sin(b * Math.PI * 0.5) * 6, 0, 46, 300);
  g.fillStyle = '#111'; for (let i = 0; i < 4; i++) g.fillRect(0, 22 + i * 78, W, 30);
  g.globalAlpha = 1;
}

export default {
  id: 'music', number: 8, name: 'Video Attic',
  listing: (T, seed) => { const s = songAt(T, seed); return `${s.band}: ${s.song}`; },
  create(env) {
    let sky = null, sunG = null;
    return {
      draw(g, c) {
        const slot = Math.floor(c.T / LEN), u = c.T - slot * LEN, s = songAt(c.T, env.seed), b = u * s.bpm / 60, p = c.reduceMotion ? 0 : Math.exp(-fract(b) * 5), T = c.reduceMotion ? c.T * 0.3 : c.T;
        if (!sky) { sky = g.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, '#1a0a4a'); sky.addColorStop(0.6, '#a8266a'); sky.addColorStop(1, '#ff8a3a'); sunG = g.createLinearGradient(0, 130, 0, 340); sunG.addColorStop(0, '#fff06a'); sunG.addColorStop(1, '#ff3ea5'); }
        const bb = c.reduceMotion ? b * 0.25 : b;
        if (s.look === 'band') band(g, bb, p, T); else if (s.look === 'tunnel') tunnel(g, bb, p, T); else if (s.look === 'lava') lava(g, bb, p, T); else grid(g, bb, p, T, sky, sunG);
        const a = Math.max(smooth(1.5, 2.5, u) * (1 - smooth(13, 14, u)), smooth(LEN - 14, LEN - 13, u) * (1 - smooth(LEN - 2, LEN - 1, u)));
        if (a > 0) {                                                     // the credit
          g.globalAlpha = a;
          text(g, s.band, 44, 364, F_BAND, '#fff', 'left', '#000'); fit(g, s.song, 44, 392, 420, F_SONG, '#fff', 'left', '#000');
          text(g, s.album, 44, 417, F_ALB, '#fff', 'left', '#000'); text(g, s.label, 44, 440, F_ALB, '#fff', 'left', '#000');
          g.globalAlpha = 1;
        }
        g.globalAlpha = 0.85; g.fillStyle = '#000'; rrect(g, 508, 30, 100, 40, 6); g.fill(); g.globalAlpha = 1;
        text(g, 'VIDEO ATTIC', 558, 52, F_BUG, '#ffe23a', 'center'); text(g, 'MUSIC · CHANNEL 8', 558, 65, F_BUG2, '#fff', 'center');
      },
      // One small band for all four songs: drums from the song's patterns, a bass line on its roots, a lead that plays a
      // hook generated from the song's seed (the same every four bars), a pad in the chorus. Eight-bar sections.
      audio: {
        gain: 0.5,
        step: (T) => 60 / songAt(T, env.seed).bpm / 4,
        tick(A, n, t, T) {
          const sg = songAt(T + 0.001, A.seed), st = 60 / sg.bpm / 4, id = SONGS.indexOf(sg);
          const inSong = Math.round((T - Math.floor((T + 0.001) / LEN) * LEN) / st), s = inSong % 16, bar = Math.floor(inSong / 16), sec = Math.floor(bar / 8) % 4;
          const root = sg.roots[bar % 4], third = sg.minor[bar % 4] ? 3 : 4, drums = !(sec === 3 && bar % 8 < 4);
          if (drums && sg.k[s] === 'x') kick(A, t, 0.5);
          if (drums && sg.s[s] === 'x') snare(A, t, 0.22);
          if (sg.h[s] !== '.') hat(A, t, 0.05, sg.h[s] === 'o');
          if (sg.acid) { if (s % 2 === 0 || hash(id, s, 88) < 0.4) { const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 9; f.frequency.setValueAtTime(300 + 1800 * (0.5 + 0.5 * Math.sin(bar * 0.8)), t); f.frequency.exponentialRampToValueAtTime(180, t + st); f.connect(A.out); tone(A, 'sawtooth', hz(root - 12 + (s % 8 === 6 ? 12 : 0)), t, st * 0.9, 0.13, { dest: f }); } }
          else if (sg.chug) { if (s % 2 === 0) { tone(A, 'sawtooth', hz(root - 12), t, st * 1.6, 0.085); tone(A, 'square', hz(root - 5), t, st * 1.6, 0.04); } }
          else if (s % 4 === 0 || s === 6 || s === 14) bass(A, root - 12 + (s === 14 ? 7 : 0), t, st * 3, 0.24, sg.bassType);
          if (sec > 0 && s % 2 === 0 && hash(id, (bar % 4) * 16 + s, 89) < sg.dens) {
            const SC = [0, third, 7, 12, 12 + third, 19, 10, 5], m = root + 12 + SC[Math.floor(hash(id, (bar % 4) * 16 + s, 90) * SC.length)];
            if (sg.lead === 'mallet') mallet(A, m + 12, t, 0.09, 0.7); else tone(A, sg.lead, hz(m), t, st * 2.2, sg.lead === 'square' ? 0.05 : 0.045);
          }
          if (sec === 2 && s === 0) pad(A, [root, root + third, root + 7, root + 12], t, st * 16, 0.03, 1400);
        },
      },
    };
  },
};
