// Channel 11: Movie Vault, the premium channel nobody in this house pays for. The picture underneath is real (the
// nature programme at another hour); it arrives with its lines sheared sideways, its colours inverted and a bar
// rolling through it, exactly clear enough to keep trying.
import { W, H, F, hash, text } from './util.js';
import nature from './nature.js';

const F_NOTE = `bold 17px ${F.mono}`;
const STRIP = 4;

export default {
  id: 'scrambled', number: 11, name: 'Movie Vault',
  listing: () => 'Scrambled. Ask your parents.',
  create(env) {
    const inner = nature.create(env), cv = env.makeCanvas(W, H), cg = cv.getContext('2d', { alpha: false });
    const c2 = {};
    return {
      draw(g, c) {
        for (const k in c) c2[k] = c[k];
        c2.T = c.T + 47111; c2.t = (c.t + 47111) % 86400; c2.plain = true;
        cg.save(); inner.draw(cg, c2); cg.restore();
        const T = c.reduceMotion ? Math.floor(c.T * 0.5) : c.T, roll = (T * 90) % (H + 120) - 60, jump = Math.floor(T * 3);
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        for (let y = 0; y < H; y += STRIP) {                              // no sync: every line starts somewhere else, sheared, with the odd tear
          let off = 250 + y * 0.55 + Math.sin(y * 0.045 + T * 5) * 34 + Math.sin(y * 0.19 - T * 9) * 9 + (hash(Math.floor(y / 40), jump, 95) < 0.22 ? 120 : 0) + T * 40;
          off = ((off % W) + W) % W;
          g.drawImage(cv, 0, y, W, STRIP, off, y, W, STRIP); g.drawImage(cv, 0, y, W, STRIP, off - W, y, W, STRIP);
          g.fillStyle = '#fff'; g.fillRect(off - 18, y, 36, STRIP); g.fillStyle = '#8a8a8a'; g.fillRect(off - 30, y, 12, STRIP);       // the blanking bar, mid-picture (white here = black after the inversion)
        }
        g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);                  // negative picture
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = '#000'; g.globalAlpha = 0.85; g.fillRect(0, roll, W, 44); g.globalAlpha = 0.3; g.fillRect(0, roll - 22, W, 88); g.globalAlpha = 1;
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(170, 412, 300, 28); text(g, 'MOVIE VAULT 11 - NOT SUBSCRIBED', W / 2, 432, F_NOTE, '#fff', 'center');
      },
      audio: {
        gain: 2.5,
        start(A) {                                                       // the sound is scrambled too: a buzz with a wobble
          const ctx = A.ctx, o = ctx.createOscillator(), lfo = ctx.createOscillator(), d = ctx.createGain(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.value = 59.94; lfo.frequency.value = 3.1; d.gain.value = 18; lfo.connect(d); d.connect(o.frequency);
          f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.8; gn.gain.value = 0.07; o.connect(f); f.connect(gn); gn.connect(A.out); o.start(); lfo.start();
          return () => { try { o.stop(); lfo.stop(); } catch { /* already stopped */ } };
        },
      },
    };
  },
};
