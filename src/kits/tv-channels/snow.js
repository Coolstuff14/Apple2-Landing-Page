// Snow: what an untuned set shows. Used between channels, on dead channel numbers, and under the scrambled channel.
// Three pre-rendered noise tiles are blitted at shifting offsets, so a frame costs four drawImage calls and allocates nothing.
import { W, H, hash } from './util.js';

const TW = 320, TH = 240;
let tiles = null;
function build() {
  tiles = [];
  let s = 0x2F6E2B1 | 0;
  for (let k = 0; k < 3; k++) {
    const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
    const g = cv.getContext('2d'), img = g.createImageData(TW, TH), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;                       // xorshift: the same snow in every browser
      const r = (s >>> 0) / 4294967296, v = 14 + 236 * r * r;
      d[i] = v; d[i + 1] = v; d[i + 2] = v * 1.03; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); tiles.push(cv);
  }
}
/** Fill the 640x480 picture with snow. `n` picks the frame (any integer); `alpha` lets a picture show through. */
export function drawSnow(g, n, alpha = 1) {
  if (!tiles) build();
  const tile = tiles[Math.floor(hash(n, 1) * 3)], ox = Math.floor(hash(n, 2) * TW) * 2, oy = Math.floor(hash(n, 3) * TH) * 2;
  const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false; g.globalAlpha = alpha;
  g.drawImage(tile, -ox, -oy, W, H); g.drawImage(tile, W - ox, -oy, W, H); g.drawImage(tile, -ox, H - oy, W, H); g.drawImage(tile, W - ox, H - oy, W, H);
  g.imageSmoothingEnabled = sm;
  // two soft dark bars drifting up the tube, as on a set with no sync to lock to
  g.fillStyle = '#000';
  for (let b = 0; b < 2; b++) {
    const y = H + 70 - ((n * 9 + b * 310) % (H + 140));
    g.globalAlpha = alpha * 0.22; g.fillRect(0, y, W, 46); g.globalAlpha = alpha * 0.12; g.fillRect(0, y - 14, W, 74);
  }
  g.globalAlpha = 1;
}

export default {
  id: 'snow', number: 0, name: 'No signal',
  listing: () => 'No signal',
  create: () => ({ draw(g, c) { drawSnow(g, c.reduceMotion ? Math.floor(c.T * 2) : c.frame); } }),
};
