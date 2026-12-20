// The games, in the order of their disks. Each is host-independent (contract: docs/contracts.md section 3):
//   { id, title, w, h, create({ rnd }) -> { start(), update(dt, input), draw(g), state, score, message? } }
// plus what the hosts show around it: blurb / controls (title card lines), howto (help text), about (one line),
// file (name of its program file on the floppy), bounds { max, perSec } (what the score server accepts; the
// same numbers are in backend/scores/src/games.mjs, and a backend test compares them).
import powderday from './powderday.js';
import longhaul from './longhaul.js';
import icefall from './icefall.js';
import gravelcup from './gravelcup.js';
import crevasse from './crevasse.js';

export const GAMES = [powderday, longhaul, icefall, gravelcup, crevasse];
export const gameById = id => GAMES.find(g => g.id === id) || null;

/** What is on a game's floppy: { label, about, run, args, files } (the shape site/src/floppies.js and os.mountDisk use). */
export function gameDisk(id) {
  const g = gameById(id);
  if (!g) return null;
  const readme = `${g.title.toUpperCase()}\r\n${'='.repeat(g.title.length)}\r\n\r\n${g.howto.replace(/\n/g, '\r\n')}\r\n\r\nDouble-click ${g.file}.EXE to play.\r\nThe ten best scores are kept on the table: three initials each.`;
  return {
    label: g.title.toUpperCase(), about: g.about, run: 'gamehost', args: { game: g.id },
    files: [{ name: `${g.file}.EXE`, run: 'gamehost', args: { game: g.id } }, { name: 'README.TXT', content: readme }],
  };
}
