// Silhouettes and pictograms shared by the channels (nature programme, news graphics, the guide). All drawn from paths.
import { TAU } from './util.js';

const LEGS = [-0.44, -0.30, 0.20, 0.33], GUMS = ['#e83a3a', '#3a8ae8', '#f0c020', '#3ac06a', '#e86ad0', '#f08a2a'];
/** A moose in profile, facing right (dir = -1: left), feet at (x, y), about 1.9 s wide and 1.35 s tall. `walk` = leg phase. */
export function moose(g, x, y, s, col, walk = 0, dir = 1, antlers = true) {
  g.save(); g.translate(x, y); g.scale(s * dir, s); g.fillStyle = col;
  for (let i = 0; i < 4; i++) {                                   // legs: long, knobbly, a little swing
    const lx = LEGS[i], sw = Math.sin(walk + i * 1.7) * 0.07;
    g.beginPath(); g.moveTo(lx - 0.05, -0.60); g.lineTo(lx + 0.05, -0.60); g.lineTo(lx + 0.03 + sw * 0.5, -0.30); g.lineTo(lx + 0.035 + sw, 0); g.lineTo(lx - 0.035 + sw, 0); g.lineTo(lx - 0.03 + sw * 0.5, -0.30); g.closePath(); g.fill();
  }
  g.beginPath(); g.ellipse(-0.05, -0.74, 0.50, 0.25, 0, 0, TAU); g.fill();                    // barrel
  g.beginPath(); g.ellipse(0.26, -0.90, 0.24, 0.22, -0.2, 0, TAU); g.fill();                  // shoulder hump
  g.beginPath(); g.moveTo(0.30, -1.04); g.lineTo(0.66, -1.06); g.quadraticCurveTo(0.90, -1.03, 1.00, -0.84); g.quadraticCurveTo(1.03, -0.70, 0.92, -0.69);   // head and that nose
  g.quadraticCurveTo(0.80, -0.70, 0.70, -0.78); g.lineTo(0.56, -0.66); g.lineTo(0.30, -0.62); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(0.64, -0.68, 0.035, 0.09, 0.1, 0, TAU); g.fill();                  // the bell under the chin
  g.beginPath(); g.moveTo(0.50, -1.04); g.lineTo(0.44, -1.17); g.lineTo(0.58, -1.06); g.closePath(); g.fill();   // ear
  g.beginPath(); g.moveTo(-0.53, -0.84); g.lineTo(-0.60, -0.70); g.lineTo(-0.50, -0.74); g.closePath(); g.fill(); // tail
  if (antlers) {
    g.beginPath(); g.ellipse(0.50, -1.23, 0.24, 0.075, -0.30, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { const ax = 0.34 + i * 0.09, ay = -1.20 - i * 0.03; g.beginPath(); g.moveTo(ax - 0.035, ay); g.lineTo(ax + 0.01, ay - 0.15); g.lineTo(ax + 0.05, ay - 0.01); g.closePath(); g.fill(); }
    g.beginPath(); g.moveTo(0.56, -1.05); g.lineTo(0.60, -1.20); g.lineTo(0.66, -1.19); g.lineTo(0.62, -1.05); g.closePath(); g.fill();
  }
  g.restore();
}
/** A loon on the water, facing right; (x, y) = waterline under the body, about 1.6 s long. */
export function loon(g, x, y, s, col, dir = 1) {
  g.save(); g.translate(x, y); g.scale(s * dir, s); g.fillStyle = col;
  g.beginPath(); g.moveTo(-0.80, -0.06); g.quadraticCurveTo(-0.40, -0.34, 0.20, -0.24); g.quadraticCurveTo(0.34, -0.50, 0.40, -0.60);
  g.quadraticCurveTo(0.50, -0.74, 0.66, -0.66); g.lineTo(0.96, -0.60); g.lineTo(0.66, -0.56); g.quadraticCurveTo(0.58, -0.40, 0.56, -0.18); g.quadraticCurveTo(0.50, 0, 0.30, 0.02); g.lineTo(-0.60, 0.02); g.closePath(); g.fill();
  g.restore();
}
/** A pine: trunk and three tiers, base at (x, y), height h. */
export function pine(g, x, y, h, col) {
  const w = h * 0.36;
  g.fillStyle = col; g.beginPath();
  g.moveTo(x - w * 0.08, y); g.lineTo(x - w * 0.08, y - h * 0.16); g.lineTo(x - w, y - h * 0.16); g.lineTo(x - w * 0.30, y - h * 0.46); g.lineTo(x - w * 0.72, y - h * 0.46); g.lineTo(x - w * 0.18, y - h * 0.74); g.lineTo(x - w * 0.46, y - h * 0.74);
  g.lineTo(x, y - h); g.lineTo(x + w * 0.46, y - h * 0.74); g.lineTo(x + w * 0.18, y - h * 0.74); g.lineTo(x + w * 0.72, y - h * 0.46); g.lineTo(x + w * 0.30, y - h * 0.46); g.lineTo(x + w, y - h * 0.16); g.lineTo(x + w * 0.08, y - h * 0.16); g.lineTo(x + w * 0.08, y);
  g.closePath(); g.fill();
}
/** A bird far off: a shallow M, wingspan w, flapping with `flap` (radians). */
export function bird(g, x, y, w, flap) {
  const d = Math.sin(flap) * w * 0.22;
  g.beginPath(); g.moveTo(x - w / 2, y - d); g.quadraticCurveTo(x - w / 4, y - w * 0.16 - d * 0.3, x, y); g.quadraticCurveTo(x + w / 4, y - w * 0.16 - d * 0.3, x + w / 2, y - d); g.stroke();
}

// ---- news pictograms: drawn in a 100x100 box centred on (0, 0); `a` = accent colour ----
export const PICTO = {
  moose(g) { moose(g, -8, 40, 52, '#3a2616'); },
  plow(g, a) {
    g.fillStyle = a; g.fillRect(-36, -14, 46, 34); g.fillRect(10, -2, 22, 22); g.fillStyle = '#bfe3ff'; g.fillRect(12, 0, 14, 10);
    g.fillStyle = '#222'; g.beginPath(); g.arc(-22, 24, 10, 0, TAU); g.arc(18, 24, 10, 0, TAU); g.fill();
    g.strokeStyle = '#e8e8e8'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(42, -10); g.quadraticCurveTo(34, 12, 46, 32); g.stroke();
    g.fillStyle = '#ffb000'; g.fillRect(-12, -22, 8, 8);
  },
  gavel(g, a) {
    g.save(); g.rotate(-0.6); g.fillStyle = '#7a4a22'; g.fillRect(-4, -8, 8, 52); g.fillStyle = a; g.fillRect(-26, -30, 52, 24); g.fillStyle = '#7a4a22'; g.fillRect(-30, -32, 8, 28); g.fillRect(22, -32, 8, 28); g.restore();
    g.fillStyle = '#7a4a22'; g.fillRect(-10, 30, 50, 10);
  },
  book(g, a) {
    g.fillStyle = a; g.beginPath(); g.moveTo(-40, -26); g.quadraticCurveTo(-18, -34, 0, -22); g.quadraticCurveTo(18, -34, 40, -26); g.lineTo(40, 28); g.quadraticCurveTo(18, 20, 0, 32); g.quadraticCurveTo(-18, 20, -40, 28); g.closePath(); g.fill();
    g.fillStyle = '#fff8e6'; g.beginPath(); g.moveTo(-34, -22); g.quadraticCurveTo(-16, -28, -2, -18); g.lineTo(-2, 26); g.quadraticCurveTo(-16, 16, -34, 22); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(34, -22); g.quadraticCurveTo(16, -28, 2, -18); g.lineTo(2, 26); g.quadraticCurveTo(16, 16, 34, 22); g.closePath(); g.fill();
    g.fillStyle = '#b8ae98'; for (let i = 0; i < 4; i++) { g.fillRect(-28, -12 + i * 8, 20, 2); g.fillRect(8, -12 + i * 8, 20, 2); }
  },
  bridge(g, a) {
    g.fillStyle = '#3a78c8'; g.fillRect(-46, 22, 92, 14);
    g.fillStyle = a; g.fillRect(-34, -10, 68, 30); g.fillStyle = '#5a2a1a'; g.beginPath(); g.moveTo(-42, -10); g.lineTo(0, -34); g.lineTo(42, -10); g.closePath(); g.fill();
    g.fillStyle = '#1c0e0a'; g.fillRect(-12, -2, 24, 22); g.fillStyle = '#6a6a6a'; g.fillRect(-46, 18, 14, 8); g.fillRect(32, 18, 14, 8);
  },
  pie(g, a) {
    g.fillStyle = '#c9c9d2'; g.beginPath(); g.ellipse(0, 20, 44, 10, 0, 0, TAU); g.fill();
    g.fillStyle = '#e0a04a'; g.beginPath(); g.moveTo(-40, 16); g.quadraticCurveTo(0, -42, 40, 16); g.closePath(); g.fill();
    g.strokeStyle = '#a8662a'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(-10, -2); g.lineTo(-4, -12); g.moveTo(4, -2); g.lineTo(4, -13); g.moveTo(16, 0); g.lineTo(12, -10); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(-6, -24); g.quadraticCurveTo(-12, -32, -4, -40); g.moveTo(10, -24); g.quadraticCurveTo(4, -32, 12, -40); g.stroke();
    g.fillStyle = a; g.fillRect(-44, 16, 88, 5);
  },
  cone(g, a) {
    g.fillStyle = '#2a2a2e'; g.beginPath(); g.ellipse(-4, 30, 40, 9, 0, 0, TAU); g.fill();
    g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(10, -38); g.lineTo(18, -38); g.lineTo(36, 26); g.lineTo(-8, 26); g.closePath(); g.fill(); g.fillRect(-14, 24, 56, 8);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(5, -18); g.lineTo(23, -18); g.lineTo(27, -4); g.lineTo(1, -4); g.closePath(); g.fill();
    g.fillStyle = a; g.fillRect(-46, 36, 92, 4);
  },
  mitten(g, a) {
    g.fillStyle = a; g.beginPath(); g.moveTo(-18, 22); g.lineTo(-18, -14); g.quadraticCurveTo(-18, -38, 4, -38); g.quadraticCurveTo(24, -38, 24, -14); g.lineTo(24, 22); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(-24, -2, 9, 16, 0.5, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.fillRect(-20, 20, 46, 16); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 6; i++) g.fillRect(-18 + i * 8, 20, 2, 16);
  },
  bus(g, a) {
    g.fillStyle = '#ffc61a'; g.fillRect(-44, -22, 80, 40); g.fillRect(36, -4, 10, 22); g.fillStyle = '#28323c'; for (let i = 0; i < 4; i++) g.fillRect(-38 + i * 18, -16, 13, 14);
    g.fillStyle = '#222'; g.fillRect(-44, 4, 90, 4); g.beginPath(); g.arc(-26, 20, 9, 0, TAU); g.arc(22, 20, 9, 0, TAU); g.fill(); g.fillStyle = a; g.fillRect(-48, -10, 5, 10);
  },
  puck(g, a) {
    g.strokeStyle = '#d8c090'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(34, -40); g.lineTo(2, 24); g.lineTo(-26, 30); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.ellipse(22, 30, 14, 6, 0, 0, TAU); g.fill(); g.fillRect(8, 24, 28, 6); g.fillStyle = '#333'; g.beginPath(); g.ellipse(22, 24, 14, 6, 0, 0, TAU); g.fill();
    g.fillStyle = a; g.fillRect(-46, 38, 92, 4);
  },
  computer(g, a) {
    g.fillStyle = '#d8d2c0'; g.fillRect(-30, -34, 60, 46); g.fillRect(-38, 18, 76, 14); g.fillRect(-8, 12, 16, 8);
    g.fillStyle = '#103a5a'; g.fillRect(-24, -28, 48, 34); g.fillStyle = a; g.fillRect(-18, -22, 22, 4); g.fillRect(-18, -14, 34, 4); g.fillRect(-18, -6, 12, 4);
    g.fillStyle = '#8a8474'; g.fillRect(14, 22, 18, 4);
  },
  paw(g, a) {
    g.fillStyle = a; g.beginPath(); g.ellipse(0, 12, 22, 18, 0, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-27 + i * 18, -16 - (i === 1 || i === 2 ? 10 : 0), 8, 11, (i - 1.5) * 0.25, 0, TAU); g.fill(); }
  },
  gumball(g, a) {
    g.fillStyle = a; g.fillRect(-16, 4, 32, 24); g.fillRect(-22, 26, 44, 8); g.fillStyle = '#eaf6ff'; g.beginPath(); g.arc(0, -14, 24, 0, TAU); g.fill();
    for (let i = 0; i < 9; i++) { g.fillStyle = GUMS[i % 6]; g.beginPath(); g.arc(-14 + (i % 4) * 9 + (i > 3 ? 4 : 0), -4 - Math.floor(i / 4) * 9, 5, 0, TAU); g.fill(); }
    g.fillStyle = '#222'; g.fillRect(-5, 12, 10, 8);
  },
};
