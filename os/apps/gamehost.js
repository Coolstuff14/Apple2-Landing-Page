// Game host: one window that runs one game from the floppy in drive A: (games/*.js through gamecore.js).
// A game is only available while its disk is in the drive: the program file on A: is what starts it, and
// taking the disk out closes the window. The whole game, with its score entry and top-10 table, is drawn in
// the canvas by gamecore.js; this file only supplies the window, the input and the sounds.
//   open('gamehost', { game: '<id>', seed? })      no game = whatever game disk is in the drive

import { h } from '../dom.js';
import { runGame, domInput } from '../gamecore.js';
import { GAMES, gameById } from '../games/index.js';
import * as scores from '../scores.js';

const VIEW_W = 480, VIEW_H = 360;          // CSS size of the 320x240 picture; the backing store is 3x (crisp under the room's 2x / 3x carrier)
const SFX = { point: 'gate', bad: 'miss', crash: 'crash', tick: 'click', move: 'menu', win: 'ding', over: 'close' };
const NO_DISK = 'There is no game disk in drive A:.\n\nThe games are on the floppy disks on the desk: click one to load it.';

/** id of the game whose program file is on the disk in A:, or null */
export function gameOnDisk(sys) {
  const f = sys.fs.list(['A:']).find(n => n.run === 'gamehost' && n.args && n.args.game);
  return f ? f.args.game : null;
}

export default {
  id: 'gamehost', title: 'Games', icon: 'game', single: true,
  open(sys, args) {
    const onDisk = gameOnDisk(sys);
    const id = (args && args.game) || onDisk;
    const game = gameById(id);
    if (!id) { sys.msgBox({ title: 'Games', icon: 'info', winIcon: 'game', w: 300, text: NO_DISK }); return null; }
    if (!game) { sys.msgBox({ title: 'Games', icon: 'error', winIcon: 'game', text: `Cannot find the game '${id}'.` }); return null; }
    if (onDisk !== game.id) {
      sys.msgBox({ title: game.title, icon: 'warn', winIcon: 'game', w: 300, text: `Please insert the ${game.title.toUpperCase()} disk in drive A:.\n\nIt is one of the floppy disks on the desk.` });
      return null;
    }

    const canvas = h('canvas.os-gh-canvas');
    canvas.style.width = VIEW_W + 'px'; canvas.style.height = VIEW_H + 'px';
    const body = h('div.os-gh', { tabindex: 0, 'data-game': game.id }, canvas);

    const win = sys.wm.open({
      appId: 'gamehost', title: game.title, icon: 'game', w: VIEW_W + 10, h: VIEW_H + 46, x: Math.round((640 - VIEW_W - 10) / 2), y: 18,
      resizable: false, color: game.color || [0.2, 0.3, 0.4], bodyClass: 'os-gh-wrap',
      menu: [
        { label: '&Game', items: () => [
          { label: '&New Game', hint: 'F2', action: () => { run.restart(); win.focus(); } },
          { label: run.phase === 'paused' ? '&Resume' : '&Pause', hint: 'P', disabled: run.phase !== 'playing' && run.phase !== 'paused', action: togglePause },
          { label: 'High &Scores', disabled: run.phase === 'entry', action: () => run.showScores() },
          { sep: true },
          { label: 'E&xit', action: () => win.close() },
        ] },
        { label: '&Help', items: [
          { label: '&How to Play', action: () => { run.pause(); sys.msgBox({ title: game.title, icon: 'info', winIcon: 'game', w: 320, text: game.howto + '\n\nKeys: arrows (or W A S D), Z or Space, X, Enter. P pauses.' }); } },
        ] },
      ],
    });
    win.body.append(body);
    win.focusEl = body;

    const input = domInput({ keys: win.el, canvas, w: game.w, h: game.h, ignore: e => !!e.target.closest?.('.os-menubar') });
    const run = runGame(game, {
      canvas, input, scores, scale: 3, seed: args && args.seed,
      sfx: name => sys.sfx(SFX[name] || name),
      hints: { start: 'PRESS ENTER OR CLICK TO START', again: 'ENTER OR CLICK: PLAY AGAIN', resume: 'PRESS ENTER OR CLICK', entry: ['TYPE THREE LETTERS, THEN ENTER', 'OR USE THE ARROWS / CLICK THE ARROWS'] },
      onChange(s) {
        body.dataset.phase = s.phase; body.dataset.state = s.state; body.dataset.score = s.score;
        if (s.phase === 'over') sys.room.send('game', { game: game.id, score: s.score });
      },
    });
    function togglePause() { if (run.phase === 'paused') run.resume(); else run.pause(); }
    const rest = () => { input.releaseAll(); run.pause(); };

    win.el.addEventListener('keydown', e => {
      if (e.key === 'F2') { e.preventDefault(); run.restart(); }
      else if ((e.key === 'p' || e.key === 'P') && (run.phase === 'playing' || run.phase === 'paused')) togglePause();
    });
    win.on('blur', rest);
    win.on('minimize', rest);
    win.el.addEventListener('focusout', e => { if (!win.el.contains(e.relatedTarget)) rest(); });
    // The room focuses the screen's mount when you sit down at the computer: pass that on, so Enter starts the game.
    const mount = sys.screen.parentElement;
    const onMountFocus = e => { if (e.target === mount && win.isActive() && !win.minimized) body.focus({ preventScroll: true }); };
    mount?.addEventListener('focusin', onMountFocus);
    // Without its disk the game is gone.
    const offMount = sys.fs.on('mount', () => { if (gameOnDisk(sys) !== game.id) win.close(true); });
    win.on('args', a => { if (a && a.game && a.game !== game.id) { win.close(true); sys.open('gamehost', a); } });
    win.on('close', () => { offMount(); mount?.removeEventListener('focusin', onMountFocus); run.stop(); input.destroy(); });
    return win;
  },
};

export { GAMES };
