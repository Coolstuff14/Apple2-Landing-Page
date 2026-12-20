// Shared helpers for the television's channels: seeded hashes, noise, time formatting, type and a 5x7 pixel font.
// Channels draw in a 640x480 logical picture and are pure functions of the clock `c` they are given
// (see tv.js): nothing here keeps state between frames, so a given moment always draws the same picture.

export const W = 640, H = 480;
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const fract = (x) => x - Math.floor(x);
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const pad2 = (n) => (n < 10 ? '0' + n : '' + n);

/** Integer hash -> 0..1. The building block for everything "random" on screen. */
export function hash(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 0x9E3779B1) ^ Math.imul((b | 0) + 0x7F4A7C15, 0x85EBCA77) ^ Math.imul((c | 0) + 0x165667B1, 0xC2B2AE3D)) | 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
export const pick = (arr, k) => arr[Math.min(arr.length - 1, Math.floor(k * arr.length))];
/** Smooth 1D value noise, 0..1. */
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i, seed), hash(i + 1, seed), u);
}
export function fbm1(x, seed = 0, oct = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let o = 0; o < oct; o++) { s += a * noise1(x, seed + o * 17); n += a; x *= 2.03; a *= 0.5; }
  return s / n;
}
/** Smooth 2D value noise, 0..1. */
export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(ix, iy, seed), hash(ix + 1, iy, seed), ux), lerp(hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed), ux), uy);
}

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "11:42 PM" */
export const clock12 = (h, m) => `${h % 12 || 12}:${pad2(m)} ${h < 12 ? 'AM' : 'PM'}`;
/** "11:42:07 PM" */
export const clock12s = (h, m, s) => `${h % 12 || 12}:${pad2(m)}:${pad2(s)} ${h < 12 ? 'AM' : 'PM'}`;
/** "3:27" from seconds */
export const mmss = (sec) => `${Math.floor(sec / 60)}:${pad2(Math.floor(sec % 60))}`;

// Fonts that exist on both Macs and Windows machines (and fall back sensibly elsewhere).
export const F = {
  sans: 'Arial, Helvetica, sans-serif',
  narrow: '"Arial Narrow", Arial, Helvetica, sans-serif',
  mono: '"Courier New", Courier, monospace',
  serif: 'Georgia, "Times New Roman", Times, serif',
  comic: '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive',
  impact: 'Impact, "Arial Black", "Helvetica Neue", sans-serif',
};
/** One line of text. `shadow` = colour of a hard drop shadow (the character-generator look), or 0. */
export function text(g, str, x, y, font, color, align = 'left', shadow = 0, off = 2) {
  g.font = font; g.textAlign = align; g.textBaseline = 'alphabetic';
  if (shadow) { g.fillStyle = shadow; g.fillText(str, x + off, y + off); }
  g.fillStyle = color; g.fillText(str, x, y);
}
/** Text squeezed to at most `max` pixels wide. */
export function fit(g, str, x, y, max, font, color, align = 'left', shadow = 0) {
  g.font = font; g.textAlign = align; g.textBaseline = 'alphabetic';
  if (shadow) { g.fillStyle = shadow; g.fillText(str, x + 2, y + 2, max); }
  g.fillStyle = color; g.fillText(str, x, y, max);
}
export function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
const WIDTHS = new Map();
/** Width of `str` in `font`, measured once and remembered (measureText allocates; frames should not). */
export function widthOf(g, str, font) {
  let m = WIDTHS.get(font); if (!m) WIDTHS.set(font, m = new Map());
  let w = m.get(str);
  if (w === undefined) { if (m.size > 400) m.clear(); g.font = font; w = g.measureText(str).width; m.set(str, w); }
  return w;
}
/** A crawl: `str` repeated end to end, moving left at `speed` px/s, drawn at baseline y. */
export function crawl(g, str, T, y, font, color, speed = 70, gap = 80, x0 = 0, x1 = W) {
  const w = widthOf(g, str, font) + gap;
  g.font = font; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = color;
  let x = x0 - ((T * speed) % w);
  for (; x < x1; x += w) g.fillText(str, x, y);
}

// ---- 5x7 pixel font: the television's own on-screen display and the VCR's ----
const GLYPHS = {
  0: '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', 1: '..#..|.##..|..#..|..#..|..#..|..#..|.###.', 2: '.###.|#...#|....#|...#.|..#..|.#...|#####',
  3: '#####|...#.|..#..|...#.|....#|#...#|.###.', 4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', 5: '#####|#....|####.|....#|....#|#...#|.###.',
  6: '..##.|.#...|#....|####.|#...#|#...#|.###.', 7: '#####|....#|...#.|..#..|.#...|.#...|.#...', 8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  9: '.###.|#...#|#...#|.####|....#|...#.|.##..',
  A: '.###.|#...#|#...#|#...#|#####|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.', C: '.###.|#...#|#....|#....|#....|#...#|.###.',
  D: '###..|#..#.|#...#|#...#|#...#|#..#.|###..', E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#', I: '.###.|..#..|..#..|..#..|..#..|..#..|.###.',
  J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..', K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#', O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  P: '####.|#...#|#...#|####.|#....|#....|#....', Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..', U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
  V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..', W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|#...#|.#.#.|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  '-': '.....|.....|.....|#####|.....|.....|.....', ':': '.....|.##..|.##..|.....|.##..|.##..|.....', '.': '.....|.....|.....|.....|.....|.##..|.##..',
  '!': '..#..|..#..|..#..|..#..|..#..|.....|..#..', '/': '....#|....#|...#.|..#..|.#...|#....|#....', '>': '#....|##...|###..|####.|###..|##...|#....',
  '|': '#####|#####|#####|#####|#####|#####|#####', '_': '.....|.....|.....|..#..|.....|.....|.....', ' ': '.....|.....|.....|.....|.....|.....|.....',
};
const BITS = {};
for (const k in GLYPHS) BITS[k] = GLYPHS[k].split('|').map((row) => [...row].reduce((n, ch) => n * 2 + (ch === '#' ? 1 : 0), 0));
export const pixWidth = (str, s) => str.length * 6 * s - s;
/** Chunky 5x7 text, each pixel `s` wide, top-left at (x, y). `align` 'right' puts the right edge at x. */
export function pix(g, str, x, y, s, color, align = 'left', shadow = '#000') {
  if (align === 'right') x -= pixWidth(str, s); else if (align === 'center') x -= pixWidth(str, s) / 2;
  for (let pass = shadow ? 0 : 1; pass < 2; pass++) {
    g.fillStyle = pass ? color : shadow;
    const o = pass ? 0 : Math.max(1, s * 0.5);
    for (let i = 0; i < str.length; i++) {
      const rows = BITS[str[i]] || BITS[' '], gx = x + i * 6 * s + o;
      for (let r = 0; r < 7; r++) {
        const bits = rows[r];
        for (let b = 0; b < 5; b++) if (bits & (16 >> b)) {
          let run = 1; while (b + run < 5 && (bits & (16 >> (b + run)))) run++;
          g.fillRect(gx + b * s, y + r * s + o, run * s, s); b += run - 1;
        }
      }
    }
  }
}
