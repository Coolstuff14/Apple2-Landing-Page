// Willowbrook: the cozy English farm game (Orca project EnglishCozyFarm), installed as a desktop program.
// The game is a full-page web app, copied unchanged into os/programs/willowbrook/ by tools/sync_farm.sh.
// It runs in an iframe laid out at SCALE x the window body and shrunk back, because its HUD needs about
// 950 CSS px of width and the screen is 640. Same origin, so input is wired from here, not from the game:
//   - a click in the game focuses this window (events inside an iframe do not reach the window manager);
//   - Escape with no dialog open in the game goes on to the room (step back from the computer).

import { h } from '../dom.js';

const SRC = new URL('../programs/willowbrook/index.html', import.meta.url).href;
const SCALE = 1.5;

export default {
  id: 'farm', title: 'Willowbrook', deskLabel: 'Willowbrook', icon: 'farm', single: true,
  open(sys) {
    const frame = h('iframe.os-farm-frame', { src: SRC, title: 'Willowbrook', tabindex: 0 });
    frame.setAttribute('allow', 'autoplay');
    const body = h('div.os-farm', null, frame);
    const win = sys.wm.open({ appId: 'farm', title: 'Willowbrook', icon: 'farm', w: 640, h: 452, x: 0, y: 0, minW: 320, minH: 240, color: [0.96, 0.94, 0.9] });
    win.body.append(body);
    win.focusEl = frame;
    win.toggleMax();

    const fit = () => {
      const w = body.clientWidth, hh = body.clientHeight;
      frame.style.width = Math.round(w * SCALE) + 'px';
      frame.style.height = Math.round(hh * SCALE) + 'px';
      frame.style.transform = `scale(${1 / SCALE})`;
    };
    win.on('resize', fit);
    requestAnimationFrame(fit);

    frame.addEventListener('load', () => {
      let doc, cw;
      try { doc = frame.contentDocument; cw = frame.contentWindow; } catch { return; }
      if (!doc || !cw) return;
      doc.addEventListener('pointerdown', () => { if (!win.isActive()) win.focus(); frame.focus({ preventScroll: true }); }, true);
      cw.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const modal = doc.getElementById('modal-backdrop');
        if (modal && !modal.classList.contains('hidden')) return;     // the game closes its own dialog
        win.el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      }, true);
      frame.focus({ preventScroll: true });
    });
    return win;
  },
};
