// Drawing and maths helpers shared by the games and by gamecore.js. Pure: no DOM, no storage, no audio.
// The 5x7 pixel font keeps every screen identical on any host (a desktop window now, a TV picture later).

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Deterministic 0..1 noise of a number. */
export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Seeded generator (mulberry32): rnd() -> 0..1 */
export function seeded(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- 5x7 font: 35 bits per glyph, row by row -------------------------------------------------
const G = {
  ' ': '00000000000000000000000000000000000',
  0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111',
  3: '11111000100010000010000011000101110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010001001100',
  A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110',
  D: '11100100101000110001100011001011100', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
  G: '01110100011000010111100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110',
  J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111',
  M: '10001110111010110101100011000110001', N: '10001100011100110101100111000110001', O: '01110100011000110001100011000101110',
  P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001',
  S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110',
  V: '10001100011000110001100010101000100', W: '10001100011000110101101011010101010', X: '10001100010101000100010101000110001',
  Y: '10001100011000101010001000010000100', Z: '11111000010001000100010001000011111',
  '.': '00000000000000000000000000110001100', ',': '00000000000000000000011000010001000', ':': '00000011000110000000011000110000000',
  '-': '00000000000000011111000000000000000', '+': '00000001000010011111001000010000000', '!': '00100001000010000100001000000000100',
  '?': '01110100010000100010001000000000100', '/': '00001000100001000100010000100010000', "'": '00100001000100000000000000000000000',
  '(': '00010001000100001000010000010000010', ')': '01000001000001000010000100010001000', '%': '11000110010001000100010001001100011',
  '*': '00000001001010101110101010010000000', '<': '00010001000100010000010000010000010', '>': '01000001000001000001000100010001000',
  '=': '00000000001111100000111110000000000', '#': '01010010101111101010111110101001010', '_': '00000000000000000000000000000011111',
  '♥': '00000010101111111111011100010000000',      // heart
  '←': '00000001000100011111010000010000000', '→': '00000001000001011111000100010000000',      // left, right
  '↑': '00100011101010100100001000010000100', '↓': '00100001000010000100101010111000100',      // up, down
};
// each glyph as horizontal runs [col, row, length], so a letter is a handful of rectangles
const RUNS = {};
for (const ch in G) {
  const bits = G[ch], runs = [];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 5; c++) {
      if (bits[r * 5 + c] !== '1') continue;
      let n = 1;
      while (c + n < 5 && bits[r * 5 + c + n] === '1') n++;
      runs.push(c, r, n);
      c += n;
    }
  }
  RUNS[ch] = runs;
}

export const textWidth = (text, scale = 1) => (String(text).length * 6 - 1) * scale;

/**
 * drawText(g, 'SCORE 120', x, y, '#fff', { scale: 2, align: 'center' | 'right' | 'left', shadow: '#000' })
 * (x, y) is the top left (or top centre / top right) of the text; a glyph is 5x7, the advance 6.
 */
export function drawText(g, text, x, y, color = '#fff', opt) {
  const s = (opt && opt.scale) || 1, str = String(text).toUpperCase();
  const align = opt && opt.align;
  let x0 = Math.round(align === 'center' ? x - textWidth(str, s) / 2 : align === 'right' ? x - textWidth(str, s) : x);
  const y0 = Math.round(y);
  for (let pass = opt && opt.shadow ? 0 : 1; pass < 2; pass++) {
    g.fillStyle = pass ? color : opt.shadow;
    const o = pass ? 0 : s;
    let cx = x0 + o;
    for (let i = 0; i < str.length; i++, cx += 6 * s) {
      const runs = RUNS[str[i]] || RUNS['?'];
      for (let k = 0; k < runs.length; k += 3) g.fillRect(cx + runs[k] * s, y0 + o + runs[k + 1] * s, runs[k + 2] * s, s);
    }
  }
}

/** A flat panel with a one-pixel edge. */
export function panel(g, x, y, w, h, fill = '#101828', edge = '#e8f0ff') {
  g.fillStyle = edge; g.fillRect(x, y, w, h);
  g.fillStyle = fill; g.fillRect(x + 1, y + 1, w - 2, h - 2);
}

/** Is point (px, py) inside the rectangle? */
export const inRect = (px, py, x, y, w, h) => px >= x && px < x + w && py >= y && py < y + h;
