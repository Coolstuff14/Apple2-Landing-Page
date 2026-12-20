// Channel 9: the community bulletin board and TV guide, in glorious text mode. The listings come straight from the
// other channels' own `listing(T)` functions, so the guide cannot disagree with what is actually on.
import { W, H, F, hash, text, fit, clock12 } from './util.js';
import { epiano, bass, hit } from './synth.js';

const F_HEAD = `bold 22px ${F.mono}`, F_TITLE = `bold 30px ${F.mono}`, F_LINE = `bold 22px ${F.mono}`, F_ROW = `bold 21px ${F.mono}`, F_SMALL = `bold 16px ${F.mono}`;
const BLUE = '#0a0aa8', YEL = '#ffff55', CYAN = '#55ffff', WHITE = '#ffffff', GREEN = '#55ff55', PINK = '#ff77ff';
const NOTES = [
  ['BEAN SUPPER', 'Grange Hall, Saturday at 5 PM.', 'Bring a chair. Bring a bean.'],
  ['LOST', 'One mitten. Left. Red.', 'Sentimental value.  555-0142'],
  ['FOUND', 'One mitten. Right. Blue.', 'Not the same mitten.  555-0117'],
  ['TOWN MEETING', 'Moved to Tuesday,', 'on account of bingo.'],
  ['FREE ZUCCHINI', 'Any quantity. Please.', 'Left on your porch if you don\'t call.'],
  ['SNOWBLOWER REPAIR', 'Ask for Walt.  555-0163', 'No answer? He\'s fixing one.'],
  ['STORY HOUR', 'Library, Thursday at 10 AM.', 'This week: a book about a duck.'],
  ['REMINDER', 'The transfer station is closed Monday.', 'It has always been closed Monday.'],
  ['FOR SALE', 'Computer desk, like new.', 'Kid says he needs a bigger one.  555-0109'],
  ['CABLE NOTICE', 'Channel 11 is scrambled on purpose.', 'Adjusting your set will not help.'],
];
const NOTE_T = 8, PAGE_T = 7, PER_PAGE = 4, COUNT = NOTES.map((_, i) => `${i + 1}/${NOTES.length}`);

export default {
  id: 'guide', number: 9, name: 'Community Board',
  listing: () => 'Bulletin Board & TV Guide',
  create(env) {
    let minute = -1, rows = [], slotLabel = '';
    function listings(c) {                                             // rebuilt once a minute
      const m = Math.floor(c.T / 60); if (m === minute) return; minute = m;
      rows = env.lineup.map((ch) => [String(ch.number).padStart(2, ' '), ch.name.toUpperCase(), ch.listing ? ch.listing(c.T, env.seed) : '']);
      const half = Math.floor(c.t / 1800); slotLabel = `ON NOW  (${clock12(Math.floor(half / 2) % 24, half % 2 ? 30 : 0)})`;
    }
    function frame(g, x, y, w, h, col) { g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3); g.strokeRect(x + 7.5, y + 7.5, w - 15, h - 15); }
    return {
      draw(g, c) {
        listings(c);
        g.fillStyle = BLUE; g.fillRect(0, 0, W, H);
        g.fillStyle = CYAN; g.fillRect(32, 28, 576, 30);
        text(g, 'BIRCHWICK COMMUNITY BOARD', 42, 50, F_HEAD, BLUE); text(g, c.time, 598, 50, F_HEAD, BLUE, 'right');
        // the notice
        const ni = (Math.floor(c.T / NOTE_T) + Math.floor(hash(c.day, env.seed, 91) * NOTES.length)) % NOTES.length, note = NOTES[ni];
        frame(g, 32, 68, 576, 138, YEL);
        text(g, note[0], W / 2, 108, F_TITLE, YEL, 'center');
        fit(g, note[1], W / 2, 144, 536, F_LINE, WHITE, 'center'); fit(g, note[2], W / 2, 174, 536, F_LINE, WHITE, 'center');
        text(g, COUNT[ni], 590, 196, F_SMALL, CYAN, 'right');
        // the guide
        const pages = Math.ceil(rows.length / PER_PAGE), pg = Math.floor(c.T / PAGE_T) % pages;
        g.fillStyle = GREEN; g.fillRect(32, 216, 576, 28);
        text(g, 'CH  WHAT\'S ON CABLE', 42, 237, F_HEAD, BLUE); text(g, slotLabel, 598, 237, F_HEAD, BLUE, 'right');
        for (let i = 0; i < PER_PAGE; i++) {
          const r = rows[pg * PER_PAGE + i]; if (!r) break;
          const y = 270 + i * 46;
          text(g, r[0], 42, y, F_ROW, YEL); fit(g, r[1], 82, y, 516, F_ROW, YEL);
          fit(g, r[2], 82, y + 21, 516, F_ROW, WHITE);
        }
        g.fillStyle = PINK; for (let i = 0; i < pages; i++) g.fillRect(304 - pages * 9 + i * 18, 446, 12, i === pg ? 8 : 3);
        if (c.reduceMotion || c.T % 1 < 0.5) { g.fillStyle = WHITE; g.fillRect(42, 440, 13, 4); }               // the cursor, of course
      },
      // Hold music: a slow bossa on the electric piano, as heard while waiting for the cable company.
      audio: {
        step: 60 / 108 / 2,
        tick(A, n, t) {
          const s = ((n % 8) + 8) % 8, bar = Math.floor(n / 8), b = ((bar % 4) + 4) % 4, st = 60 / 108 / 2;
          const CH = [[36, 52, 55, 59, 62], [33, 52, 55, 60, 64], [38, 53, 57, 60, 64], [43, 53, 57, 59, 62]][b];
          if (s === 0 || s === 3 || s === 6) for (let i = 1; i < 5; i++) epiano(A, CH[i], t + i * 0.01, st * 2.2, 0.045);
          if (s === 0 || s === 3 || s === 4 || s === 7) bass(A, s === 3 || s === 7 ? CH[0] + 7 : CH[0], t, st * 1.8, 0.2);
          hit(A, t, 0.03, s % 2 ? 0.03 : 0.015, { f: 9000 });
          if (b === 3 && s === 6) epiano(A, 79, t, st * 4, 0.05);
        },
      },
    };
  },
};
