// Channel 2: color bars and a tone. The cable company's own channel, which has nothing on.
// The only picture that does not move.
import { W, H, F, text } from './util.js';

const F_NAME = `bold 31px ${F.sans}`, F_WHERE = `bold 17px ${F.sans}`, F_BACK = `italic 20px ${F.serif}`;
const TOP = ['#bfbfbf', '#bfbf00', '#00bfbf', '#00bf00', '#bf00bf', '#bf0000', '#0000bf'];
const MID = ['#0000bf', '#111111', '#bf00bf', '#111111', '#00bfbf', '#111111', '#bfbfbf'];

export default {
  id: 'testcard', number: 2, name: 'Birchwick Cable',
  listing: (T) => { const h = Math.floor(T / 3600) % 24; return h >= 6 && h < 18 ? 'Color bars (all day)' : 'Color bars (all night)'; },
  create: () => ({
    draw(g) {
      const bw = W / 7, y1 = Math.round(H * 0.66), y2 = Math.round(H * 0.75);
      for (let i = 0; i < 7; i++) {
        const x = Math.round(i * bw), w = Math.round((i + 1) * bw) - x;
        g.fillStyle = TOP[i]; g.fillRect(x, 0, w, y1);
        g.fillStyle = MID[i]; g.fillRect(x, y1, w, y2 - y1);
      }
      const q = Math.round(W * 5 / 28);                                  // bottom row: dark blue, white, purple, black, three near-blacks, black
      g.fillStyle = '#00214c'; g.fillRect(0, y2, q, H - y2);
      g.fillStyle = '#ffffff'; g.fillRect(q, y2, q, H - y2);
      g.fillStyle = '#32006a'; g.fillRect(q * 2, y2, q, H - y2);
      g.fillStyle = '#131313'; g.fillRect(q * 3, y2, W - q * 3, H - y2);
      const p = Math.round(bw / 3), px = Math.round(bw * 5);
      g.fillStyle = '#090909'; g.fillRect(px, y2, p, H - y2);
      g.fillStyle = '#1d1d1d'; g.fillRect(px + p * 2, y2, p, H - y2);
      // the plate
      g.fillStyle = '#000'; g.fillRect(140, 150, 360, 132);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(147.5, 157.5, 345, 117);
      text(g, 'BIRCHWICK CABLE', W / 2, 198, F_NAME, '#fff', 'center');
      text(g, 'CHANNEL 2  ·  BIRCHWICK, N.H.', W / 2, 226, F_WHERE, '#bfbf00', 'center');
      text(g, 'Back at 6:00 AM. Probably.', W / 2, 258, F_BACK, '#fff', 'center');
    },
    audio: {
      start(A) {                                             // the tone: a kilohertz sine, kept quiet
        const o = A.ctx.createOscillator(), gn = A.ctx.createGain();
        o.frequency.value = 1000; gn.gain.value = 0.07; o.connect(gn); gn.connect(A.out); o.start();
        return () => { try { o.stop(A.ctx.currentTime + 0.1); } catch { /* already stopped */ } };
      },
    },
  }),
};
