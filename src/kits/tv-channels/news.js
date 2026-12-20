// Channel 4: Birchwick News 4. Headlines from a town where not much happens, a spinning logo, a clock and a ticker.
// Every story is invented; the stories on air are picked by the hour, one every twelve seconds.
import { W, F, TAU, hash, ease, text, fit, crawl, rrect } from './util.js';
import { PICTO } from './art.js';
import { tone, hit, hz, pad } from './synth.js';

const F_TITLE = `italic bold 34px ${F.sans}`, F_TAG = `bold 15px ${F.sans}`, F_HEAD = `bold 33px ${F.sans}`, F_SUB = `italic 23px ${F.serif}`, F_TICK = `bold 22px ${F.sans}`,
  F_SMALL = `bold 13px ${F.sans}`, F_CLOCK = `bold 20px ${F.sans}`, F_LOGO = `bold 50px ${F.impact}`, F_BUG = `bold 17px ${F.sans}`, F_COUNT = `bold 14px ${F.sans}`;
// [desk, headline line 1, headline line 2, the detail, pictogram, accent]
const STORIES = [
  ['WILDLIFE', 'MOOSE CROSSES', 'MAIN STREET', 'Used the crosswalk. Looked both ways.', 'moose', '#e8b030'],
  ['ROADS', 'TOWN PLOW', 'NAMED "GERALD"', 'Fourth graders win the naming contest.', 'plow', '#e8842a'],
  ['TOWN HALL', 'SELECTMEN TABLE', 'MOTION TO TABLE', 'The motion had already been tabled.', 'gavel', '#c8a060'],
  ['LIBRARY', 'BOOK RETURNED', '31 YEARS LATE', 'Fine waived. "We\'re just glad it\'s home."', 'book', '#b03a3a'],
  ['INSPECTIONS', 'COVERED BRIDGE', 'STILL COVERED', 'Officials confirm after annual look.', 'bridge', '#a8342a'],
  ['COMMUNITY', 'BAKE SALE', 'RAISES $212', 'Money will buy a new bake sale table.', 'pie', '#d04a4a'],
  ['ROADS', 'MILL ROAD POTHOLE', 'TURNS THREE', 'Neighbors are planning a small party.', 'cone', '#f0c020'],
  ['LOST & FOUND', 'MITTEN FOUND', 'ON FENCE POST', 'It matches no known mitten.', 'mitten', '#d83a3a'],
  ['SCHOOLS', 'THURSDAY LUNCH:', 'AMERICAN CHOP SUEY', 'Friday is pizza. As is tradition.', 'bus', '#d83a3a'],
  ['SPORTS', 'OTTERS 3,', 'PLOWS 2 (OT)', 'Birchwick wins on a goal nobody saw.', 'puck', '#3a8ae8'],
  ['TECHNOLOGY', 'Y2K COMMITTEE', 'HOLDS MEETING', 'Adjourned until January 2000.', 'computer', '#40e070'],
  ['WILDLIFE', 'MOUNTAIN LION WAS', '"PROBABLY A CAT"', 'Fish & Game answers its 14th call.', 'paw', '#c89a50'],
  ['BUSINESS', 'GENERAL STORE ADDS', '2ND GUMBALL MACHINE', 'Economy "booming," owner says.', 'gumball', '#d83a3a'],
  ['ROADS', 'FROST HEAVES', 'RETURN TO ROUTE 9', 'Speed limit now "more of a wish."', 'cone', '#f0c020'],
];
const TICKER = 'TRANSFER STATION closed Monday, as it has been since 1971  •  BIRCHWICK INDEX:  MAPLE ▲ 1/8   FLANNEL ▲ 1/4   ROAD SALT ▼ 3/8   FIREWOOD unch.  •  Bean supper Saturday, 5 PM, Grange Hall  •  Lost cat "Mittens" has come home on her own  •  Town clock still four minutes fast; residents adjusting  •  Snowblower raffle: you must be present to win, and to carry it  •';
const EDITION = (h) => (h < 5 ? 'LATE, LATE EDITION' : h < 12 ? 'MORNING EDITION' : h < 17 ? 'MIDDAY EDITION' : h < 22 ? 'EVENING EDITION' : 'LATE EDITION');
const STORY_T = 12;

export default {
  id: 'news', number: 4, name: 'Birchwick News 4',
  listing: (T) => { const h = Math.floor(T / 3600) % 24; return 'News 4: ' + EDITION(h).replace(' EDITION', '').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) + ' Edition'; },
  create(env) {
    let bg = null, band = null, coin = null;
    const COUNT = STORIES.map((_, i) => `STORY ${i + 1} OF ${STORIES.length}`);
    return {
      draw(g, c) {
        if (!bg) {
          bg = g.createLinearGradient(0, 0, 640, 480); bg.addColorStop(0, '#0a1440'); bg.addColorStop(0.6, '#1a2a78'); bg.addColorStop(1, '#3a1458');
          band = g.createLinearGradient(0, 30, 0, 110); band.addColorStop(0, '#c8102e'); band.addColorStop(1, '#7a0a1c');
          coin = g.createLinearGradient(0, -40, 0, 40); coin.addColorStop(0, '#fff2a8'); coin.addColorStop(0.5, '#e8b020'); coin.addColorStop(1, '#a86a08');
        }
        g.fillStyle = bg; g.fillRect(0, 0, W, 480);
        // a slow globe of rings behind everything
        g.save(); g.translate(500, 250); g.strokeStyle = 'rgba(140,170,255,0.16)'; g.lineWidth = 2;
        for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(0, 0, Math.abs(Math.cos(c.T * 0.12 + i * TAU / 12)) * 210 + 0.5, 210, 0, 0, TAU); g.stroke(); }
        for (let i = 1; i < 5; i++) { const y = -210 + i * 84, r = Math.sqrt(Math.max(0, 210 * 210 - y * y)); g.beginPath(); g.moveTo(-r, y); g.lineTo(r, y); g.stroke(); }
        g.restore();
        // masthead
        g.fillStyle = band; g.fillRect(0, 30, W, 80); g.fillStyle = '#ffd24a'; g.fillRect(0, 30, W, 3); g.fillRect(0, 107, W, 3);
        text(g, 'BIRCHWICK NEWS', 132, 76, F_TITLE, '#fff', 'left', '#3a0008');
        text(g, EDITION(c.h), 134, 98, F_TAG, '#ffd24a');
        text(g, c.timeS, 606, 66, F_CLOCK, '#fff', 'right', '#3a0008');
        text(g, c.date, 606, 90, F_TAG, '#ffd24a', 'right');
        // the logo: a coin with a 4 on it, turning
        const a = c.T * 1.6, cs = Math.cos(a), wx = Math.max(0.06, Math.abs(cs));
        g.save(); g.translate(78, 70);
        g.fillStyle = '#6a4204'; g.beginPath(); g.ellipse(Math.sin(a) > 0 ? 3 : -3, 0, 42 * wx + 2, 42, 0, 0, TAU); g.fill();
        g.scale(wx, 1); g.fillStyle = coin; g.beginPath(); g.arc(0, 0, 42, 0, TAU); g.fill();
        g.strokeStyle = '#7a4a06'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 35, 0, TAU); g.stroke();
        text(g, '4', 0, 19, F_LOGO, '#7a1010', 'center');
        g.restore();
        // the story
        const slot = Math.floor(c.T / STORY_T), u = c.T - slot * STORY_T, hour = Math.floor(c.T / 3600);
        const i = (Math.floor(hash(hour, env.seed, 40) * STORIES.length) + (slot % 300) * 5) % STORIES.length, st = STORIES[i];   // 5 is coprime with 14: a full tour before a repeat
        const slide = c.reduceMotion ? 0 : (1 - ease(u / 0.45)) * 660 - (u > STORY_T - 0.35 ? ease((u - STORY_T + 0.35) / 0.35) * 660 : 0);
        g.save(); g.translate(slide, 0);
        g.fillStyle = 'rgba(4,8,32,0.72)'; rrect(g, 36, 132, 568, 236, 8); g.fill();
        g.fillStyle = st[5]; g.fillRect(36, 132, 8, 236);
        g.save(); g.translate(132, 250);
        g.fillStyle = '#e9eef8'; rrect(g, -70, -70, 140, 140, 10); g.fill();
        g.scale(1.25, 1.25); PICTO[st[4]](g, st[5]); g.restore();
        g.fillStyle = '#c8102e'; g.fillRect(222, 150, 12 + st[0].length * 11.5, 26);
        text(g, st[0], 229, 169, F_TAG, '#fff');
        fit(g, st[1], 222, 222, 368, F_HEAD, '#fff', 'left', '#000');
        fit(g, st[2], 222, 260, 368, F_HEAD, '#fff', 'left', '#000');
        fit(g, st[3], 222, 306, 368, F_SUB, '#ffd24a', 'left', '#000');
        text(g, COUNT[i], 590, 352, F_COUNT, '#8ea0d8', 'right');
        g.restore();
        // ticker
        g.fillStyle = '#060a24'; g.fillRect(0, 392, W, 52); g.fillStyle = '#ffd24a'; g.fillRect(0, 390, W, 2); g.fillRect(0, 444, W, 2);
        crawl(g, TICKER, c.T, 427, F_TICK, '#fff', 78, 60, 0, W);
        g.fillStyle = '#c8102e'; g.fillRect(0, 392, 104, 52); g.fillStyle = '#060a24'; g.beginPath(); g.moveTo(104, 392); g.lineTo(118, 418); g.lineTo(104, 444); g.closePath(); g.fillStyle = '#c8102e'; g.fill();
        text(g, 'NEWS 4', 52, 416, F_BUG, '#fff', 'center');
        text(g, 'TOWN WIRE', 52, 434, F_SMALL, '#ffd24a', 'center');
      },
      // The bed: an urgent sixteenth-note pulse, a low drum on the bar, a brassy chord every other bar.
      audio: {
        step: 60 / 126 / 4,
        tick(A, n, t) {
          const s = ((n % 32) + 32) % 32, st = 60 / 126 / 4;
          tone(A, 'square', hz(s % 8 === 6 ? 53 : 50), t, st * 0.7, s % 4 === 0 ? 0.035 : 0.022);
          if (s % 16 === 0) { tone(A, 'sine', 92, t, 0.5, 0.3, { to: 55, glide: 0.2 }); hit(A, t, 0.2, 0.05, { type: 'lowpass', f: 400 }); }
          if (s === 0) pad(A, [62, 66, 69, 74], t, st * 10, 0.035, 2200);
          if (s === 22) pad(A, [60, 64, 67, 72], t, st * 5, 0.03, 2200);
          if (s === 28 || s === 30) tone(A, 'sine', 80, t, 0.3, 0.2, { to: 52, glide: 0.15 });
        },
      },
    };
  },
};
