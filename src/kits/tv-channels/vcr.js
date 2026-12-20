// Channel 10 ("VCR"): the owner's own videos, played one after another like a tape; with no videos, the blue screen
// of a VCR with nothing in it, its clock blinking 12:00 as it has since the day it was plugged in.
// The video element is created and given a source only when this channel is first watched, is paused whenever the
// channel is left or the set is off, and stays muted until tv.audio.start() has run from a user gesture.
import { W, H, F, clamp, pix, fit, pad2 } from './util.js';
import { drawSnow } from './snow.js';

const F_TITLE = `bold 22px ${F.mono}`;
const BLUE = '#1018c0';

export default {
  id: 'vcr', number: 10, name: 'Home Video', osd: 'VCR',
  listing: () => 'Home Video (whatever is in the VCR)',
  create() {
    let list = [], idx = 0, el = null, loaded = -1, bad = 0, watching = false, audible = false, vol = 0.3, since = 0, sec = -1, counter = '0:00:00', fails = [], shown = false;
    function play() { if (el && watching) { const p = el.play(); if (p && p.catch) p.catch(() => {}); } }       // muted autoplay may still be refused: the blue screen stays
    function load(i) {
      if (!list.length) return;
      idx = ((i % list.length) + list.length) % list.length; loaded = idx; since = 0; shown = false;
      if (!el) {
        el = document.createElement('video'); el.playsInline = true; el.muted = true; el.preload = 'auto'; el.crossOrigin = 'anonymous'; el.disableRemotePlayback = true;
        el.addEventListener('ended', () => load(idx + 1));
        el.addEventListener('error', () => { fails[loaded] = true; bad = fails.filter(Boolean).length; if (bad < list.length) load(idx + 1); });
      }
      el.muted = !audible; el.volume = clamp(vol * 2);
      el.src = list[idx].url; play();
      if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(() => { shown = true; }); else shown = true;      // a frame has really been decoded
    }
    function blue(g, c, l1, l2) {
      g.fillStyle = BLUE; g.fillRect(0, 0, W, H);
      pix(g, 'VCR', 44, 40, 5, '#fff');
      if (c.reduceMotion || c.T % 1 < 0.5) pix(g, '12:00', 596, 40, 5, '#fff', 'right');                         // one blink a second
      pix(g, l1, W / 2, 178, 8, '#fff', 'center'); pix(g, l2, W / 2, 252, 6, '#fff', 'center');
      pix(g, 'BE KIND - REWIND', W / 2, 402, 3, '#9aa2ff', 'center');
    }
    return {
      draw(g, c) {
        if (!list.length) { blue(g, c, 'NO TAPE', 'IN THE VCR'); return; }
        if (bad >= list.length) { blue(g, c, 'UH OH', 'THE VCR ATE THE TAPE'); return; }
        const ready = el && shown && el.readyState >= 2 && el.videoWidth > 0;
        if (ready) since += c.dt;
        g.fillStyle = ready ? '#000' : BLUE; g.fillRect(0, 0, W, H);
        if (ready) {                                                     // fit inside 4:3, black bars for anything wider or taller
          const k = Math.min(W / el.videoWidth, H / el.videoHeight), w = el.videoWidth * k, h = el.videoHeight * k;
          g.drawImage(el, (W - w) / 2, (H - h) / 2, w, h);
        }
        if (!ready || since < 0.9) {                                     // tracking noise while the tape settles
          g.save(); g.beginPath(); g.rect(0, ready ? 380 + since * 70 : 300, W, 60); g.clip(); drawSnow(g, c.reduceMotion ? 0 : c.frame, 0.85); g.restore();
        }
        if (since < 4 || !ready) {
          pix(g, 'PLAY >', 44, 40, 5, '#fff');
          const s = el ? Math.floor(el.currentTime || 0) : 0;
          if (s !== sec) { sec = s; counter = `${Math.floor(s / 3600)}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`; }
          pix(g, counter, 596, 40, 5, '#fff', 'right');
          if (list[idx].title) fit(g, list[idx].title, W / 2, 428, 540, F_TITLE, '#fff', 'center', '#000');
        }
      },
      enter() { watching = true; if (!list.length) return; if (loaded < 0) load(idx); else play(); },
      leave() { watching = false; if (el) el.pause(); },
      /** Called by the set whenever power, channel, mute or volume changes. */
      setSound(on, volume) { audible = on; vol = volume; if (el) { el.muted = !on; el.volume = clamp(volume * 2); } },
      addVideos(more) {
        for (const v of more) if (v && v.url) list.push({ title: v.title || '', url: v.url });
        if (watching && loaded < 0) load(idx);
      },
      get state() { return { count: list.length, index: idx, bad, time: el ? el.currentTime : 0, paused: el ? el.paused : true, muted: el ? el.muted : true, ready: !!(el && shown && el.readyState >= 2) }; },
      dispose() { if (el) { el.pause(); el.removeAttribute('src'); el.load(); el = null; } },
    };
  },
};
