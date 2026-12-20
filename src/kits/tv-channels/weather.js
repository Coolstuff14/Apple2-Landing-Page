// Channel 3: the local forecast for Birchwick, N.H. (a town that does not exist). Five pages in rotation, a jerky
// looping radar, a crawl, and soft jazz. The weather is invented per day from the season; the clock is the real one.
import { W, F, TAU, hash, noise2, clamp, lerp, text, fit, crawl, clock12, DAYS, rrect } from './util.js';
import { epiano, bass, hat, mallet } from './synth.js';

const F_bold_12px_sans = `bold 12px ${F.sans}`, F_bold_15px_mono = `bold 15px ${F.mono}`, F_bold_16px_sans = `bold 16px ${F.sans}`, F_bold_19px_sans = `bold 19px ${F.sans}`, F_bold_20px_sans = `bold 20px ${F.sans}`, F_bold_21px_sans = `bold 21px ${F.sans}`, F_bold_22px_sans = `bold 22px ${F.sans}`, F_bold_24px_sans = `bold 24px ${F.sans}`, F_bold_25px_sans = `bold 25px ${F.sans}`, F_bold_26px_sans = `bold 26px ${F.sans}`, F_bold_27px_sans = `bold 27px ${F.sans}`, F_bold_28px_sans = `bold 28px ${F.sans}`, F_bold_38px_sans = `bold 38px ${F.sans}`, F_bold_84px_sans = `bold 84px ${F.sans}`, F_italic_22px_sans = `italic 22px ${F.sans}`, F_italic_bold_11px_sans = `italic bold 11px ${F.sans}`, F_italic_bold_27px_sans = `italic bold 27px ${F.sans}`;
const F_bold_15px_sans = `bold 15px ${F.sans}`, DASH = [6, 6], NODASH = [];
const HI = [29, 33, 42, 55, 67, 76, 81, 79, 71, 59, 46, 34], LO = [9, 12, 22, 32, 43, 52, 57, 55, 47, 36, 28, 16];
const season = (m) => (m === 11 || m <= 1 ? 0 : m <= 4 ? 1 : m <= 7 ? 2 : 3);
// [icon, by day, by night, radar cover, the forecaster's aside]
const WX = [
  [['snow', 'Snow', 'Snow', 0.75, 'Shovel early, shovel often.'], ['snow', 'Flurries', 'Flurries', 0.4, 'Just enough to be annoying.'], ['cloud', 'Cloudy', 'Cloudy', 0.12, 'Gray, with a chance of more gray.'],
    ['sun', 'Sunny & Cold', 'Clear & Cold', 0, 'Bright. Deceptively so.'], ['mix', 'Wintry Mix', 'Wintry Mix', 0.65, 'A little of everything. None of it good.'], ['sun', 'Sunny', 'Clear', 0, 'Good sledding. Wear a hat.']],
  [['rain', 'Rain', 'Rain', 0.75, 'The ducks send their regards.'], ['rain', 'Showers', 'Showers', 0.45, 'Umbrella: yes. Dignity: optional.'], ['partly', 'Partly Sunny', 'Partly Cloudy', 0.06, 'Partly sunny. So, partly not.'],
    ['cloud', 'Cloudy', 'Cloudy', 0.12, 'Mud season continues. Good luck.'], ['sun', 'Sunny', 'Clear', 0, 'Open a window. You earned it.'], ['fog', 'Fog', 'Fog', 0.05, 'Visibility: your own mailbox, maybe.']],
  [['sun', 'Sunny', 'Clear', 0, 'The lake is that way.'], ['sun', 'Hot & Hazy', 'Warm & Muggy', 0, 'Hazy, hot and humid. Move slowly.'], ['storm', 'T-Storms', 'T-Storms', 0.65, 'Unplug the computer.'],
    ['partly', 'Partly Sunny', 'Partly Cloudy', 0.06, 'A fine day to do very little.'], ['rain', 'Showers', 'Showers', 0.4, 'Good for the tomatoes.'], ['sun', 'Sunny', 'Clear', 0, 'Not a cloud. We checked.']],
  [['sun', 'Crisp & Clear', 'Clear & Chilly', 0, 'Sweater weather. Finally.'], ['rain', 'Rain', 'Rain', 0.7, 'There go the leaves.'], ['fog', 'Fog', 'Fog', 0.05, 'Visibility: your own mailbox, maybe.'],
    ['cloud', 'Cloudy', 'Cloudy', 0.12, 'Gray, with a chance of more gray.'], ['partly', 'Partly Sunny', 'Partly Cloudy', 0.06, 'Rake now or rake later.'], ['sun', 'Sunny', 'Frost', 0, 'Cover the tomatoes. You know who you are.']],
];
const CRAWL = [
  'WINTER PARKING BAN in effect whenever it looks like it should be ...  Ski report: machine-groomed granular, which is a kind of ice ...  If you can read this, the cable is still up ...',
  'MUD SEASON ADVISORY for Mill Road, Old Mill Road and New Old Mill Road ...  Black fly index: RISING. They can smell fear ...  Frost heaves reported everywhere, as usual ...',
  'LAKE TEMPERATURE: refreshing. (Cold.) ...  Thunderstorms possible after 3 PM: unplug the computer ...  Mosquito index: yes ...  Corn is knee-high. We measured ...',
  'FROST ADVISORY for low-lying pumpkins until 8 AM ...  Foliage report: PEAK, tell your relatives ...  Woolly bear caterpillars predict a long winter. They always do ...',
];
const PAGES = ['Current Conditions', 'Local Radar', 'Your Forecast', 'Extended Forecast', 'Almanac'];
const PAGE_T = 9;
const TOWNS = [[320, 250, 'BIRCHWICK', 1], [196, 168, 'UPPER BIRCHWICK', 0], [246, 336, 'LOWER BIRCHWICK', 0], [468, 196, 'E. MITTENFIELD', 0], [458, 330, 'LOON NOTCH', 0], [130, 290, 'FIDDLEHEAD FALLS', 0]];
const RADAR_COLS = ['#1c8a2c', '#35c840', '#e6e022', '#f08c1a', '#e03a20'];
const MOON = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];

function cloud(g, x, y, s, col) {
  g.fillStyle = col; g.beginPath();
  g.arc(x - s * 0.34, y + s * 0.06, s * 0.24, 0, TAU); g.arc(x - s * 0.06, y - s * 0.12, s * 0.32, 0, TAU); g.arc(x + s * 0.30, y + s * 0.02, s * 0.27, 0, TAU);
  g.rect(x - s * 0.36, y + s * 0.04, s * 0.68, s * 0.26); g.fill();
}
function sun(g, x, y, r, T) {
  g.strokeStyle = '#ffd21e'; g.lineWidth = Math.max(2, r * 0.16); g.lineCap = 'round'; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + T * 0.25; g.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3); g.lineTo(x + Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 1.7); }
  g.stroke(); g.fillStyle = '#ffd21e'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
function moon(g, x, y, r, back) {
  g.fillStyle = '#f2ecc8'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = back; g.beginPath(); g.arc(x + r * 0.45, y - r * 0.2, r * 0.9, 0, TAU); g.fill();
}
/** A weather symbol about `s` pixels across, centred on (x, y). `back` = the colour behind it (for the crescent). */
function icon(g, kind, x, y, s, T, night, back) {
  if (kind === 'sun') { if (night) moon(g, x, y, s * 0.36, back); else sun(g, x, y, s * 0.25, T); return; }
  if (kind === 'fog') {
    g.strokeStyle = '#c9d3e6'; g.lineWidth = s * 0.09; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < 4; i++) { const o = Math.sin(T * 0.6 + i * 1.7) * s * 0.06, yy = y - s * 0.3 + i * s * 0.2; g.moveTo(x - s * 0.4 + o, yy); g.lineTo(x + s * 0.4 + o, yy); }
    g.stroke(); return;
  }
  if (kind === 'partly') { if (night) moon(g, x + s * 0.18, y - s * 0.16, s * 0.24, back); else sun(g, x + s * 0.18, y - s * 0.16, s * 0.17, T); cloud(g, x - s * 0.04, y + s * 0.08, s * 0.8, '#e9eef8'); return; }
  cloud(g, x, y - s * 0.12, s, kind === 'cloud' ? '#dfe6f2' : '#aab6cc');
  if (kind === 'storm') { g.fillStyle = '#ffe23a'; g.beginPath(); g.moveTo(x + s * 0.04, y + s * 0.06); g.lineTo(x - s * 0.16, y + s * 0.30); g.lineTo(x - s * 0.02, y + s * 0.30); g.lineTo(x - s * 0.10, y + s * 0.50); g.lineTo(x + s * 0.18, y + s * 0.22); g.lineTo(x + s * 0.04, y + s * 0.22); g.lineTo(x + s * 0.14, y + s * 0.06); g.closePath(); g.fill(); }
  if (kind === 'rain' || kind === 'mix' || kind === 'storm') {
    g.strokeStyle = '#6fc3ff'; g.lineWidth = Math.max(2, s * 0.05); g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < 4; i++) { if (kind !== 'rain' && i % 2) continue; const f = (T * 1.1 + i * 0.37) % 1, xx = x - s * 0.30 + i * s * 0.2 - f * s * 0.06, yy = y + s * 0.18 + f * s * 0.26; g.moveTo(xx, yy); g.lineTo(xx - s * 0.04, yy + s * 0.11); }
    g.stroke();
  }
  if (kind === 'snow' || kind === 'mix') {
    g.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) { if (kind === 'mix' && !(i % 2)) continue; const f = (T * 0.45 + i * 0.23) % 1, xx = x - s * 0.34 + i * s * 0.17 + Math.sin(T * 1.3 + i * 2) * s * 0.03, yy = y + s * 0.18 + f * s * 0.32, r = s * 0.045; g.fillRect(xx - r, yy - r, r * 2, r * 2); }
  }
}

export default {
  id: 'weather', number: 3, name: 'Birchwick Weather',
  listing: (T) => (Math.floor(T / 1800) % 2 ? 'Local Forecast' : 'Local Forecast & Radar'),
  create(env) {
    let bg = null, bar = null, key = -1, night = false;
    const fc = [], cur = { temp: '', sky: '', rows: [] }, out = [], ext = [], alm = [];
    const MINS = Array.from({ length: 12 }, (_, i) => (i === 11 ? 'NOW' : `-${(11 - i) * 5} MIN`));
    /** Everything that is text is rebuilt once an hour, not once a frame. */
    function forecast(c) {
      const k = c.day * 24 + c.h; if (key === k) return; key = k;
      const set = WX[season(c.month)];
      for (let i = 0; i < 6; i++) {
        const d = c.day + i, wk = Math.floor(d / 6), w = set[((hash(wk, env.seed, 10) < 0.5 ? 1 : 5) * (d % 6) + Math.floor(hash(wk, env.seed, 11) * 6)) % 6];   // six days, six different skies
        const swing = (hash(d, env.seed, 12) - 0.5) * 14;
        fc[i] = { icon: w[0], label: w[1], night: w[2], cover: w[3], aside: w[4], hi: Math.round(HI[c.month] + swing), lo: Math.round(LO[c.month] + swing * 0.8 - hash(d, env.seed, 13) * 4) };
      }
      night = c.h < 6 || c.h >= 18;
      const w = fc[0], t = Math.round(lerp(w.lo, w.hi, 0.5 - 0.5 * Math.cos((c.h + 0.5 - 3) / 24 * TAU))), wind = 3 + Math.floor(hash(c.day, c.h, 5) * 14), dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      cur.temp = `${t}°`; cur.sky = night ? w.night : w.label;
      cur.rows = [['Humidity', `${45 + Math.floor(hash(c.day, c.h, 6) * 50)}%`], ['Wind', `${dirs[Math.floor(hash(c.day, c.h >> 2, 7) * 8)]} ${wind} mph`], ['Barometer', `${(29.6 + hash(c.day, c.h, 8) * 0.8).toFixed(2)} in`],
        [t < 45 ? 'Wind Chill' : 'Feels Like', `${t < 45 ? t - Math.round(wind * 0.7) : t + (t > 78 ? 4 : 0)}°`], ['Visibility', w.icon === 'fog' ? '0.1 mi' : `${6 + Math.floor(hash(c.day, c.h, 9) * 5)} mi`]];
      const names = night ? ['TONIGHT', 'TOMORROW', 'TOMORROW NIGHT'] : ['TODAY', 'TONIGHT', 'TOMORROW'];
      for (let i = 0; i < 3; i++) {
        const dark = names[i].endsWith('NIGHT'), f = fc[names[i].startsWith('TOMORROW') ? 1 : 0];
        out[i] = [names[i], `${dark ? f.night : f.label}. ${dark ? 'Low' : 'High'} ${dark ? f.lo : f.hi}.`, f.aside];
      }
      for (let i = 0; i < 4; i++) ext[i] = [DAYS[(c.dow + i + 1) % 7].slice(0, 3).toUpperCase(), `${fc[i + 1].hi}°`, `Lo ${fc[i + 1].lo}°`];
      const doy = c.month * 30.4 + c.dom, len = 12.15 + 3.2 * Math.cos((doy - 172) / 365 * TAU), hm = (x) => clock12(Math.floor(x), Math.floor((x % 1) * 60));
      const age = ((c.day - 10957.76) % 29.53 + 29.53) % 29.53, ph = Math.floor(age / 29.53 * 8 + 0.5) % 8;
      const extra = [['Ski Report', 'Loose granular (ice)'], ['Mud Depth', 'Lost a boot'], ['Black Fly Index', 'Bring a hat'], ['Foliage', c.month === 9 ? 'PEAK' : c.month === 10 ? 'On the lawn' : 'Just starting']][season(c.month)];
      alm.length = 0;
      alm.push(['Sunrise', hm(12.2 - len / 2)], ['Sunset', hm(12.2 + len / 2)], ['Moon', MOON[ph]], ['Record High', `${HI[c.month] + 21}° (1954)`], extra, ['Woolly Bear Says', 'Long winter']);
    }
    function header(g, c, title) {
      g.fillStyle = bar; g.fillRect(32, 28, 576, 50);
      g.fillStyle = '#fff3c4'; g.fillRect(32, 28, 576, 2); g.fillStyle = '#7a2a00'; g.fillRect(32, 76, 576, 2);
      text(g, 'BIRCHWICK WEATHER 3', 46, 45, F_bold_12px_sans, '#3a1400');
      text(g, title, 44, 71, F_italic_bold_27px_sans, '#fff', 'left', '#5a1c00');
      text(g, c.timeS, 596, 51, F_bold_20px_sans, '#fff', 'right', '#5a1c00');
      text(g, c.date, 596, 71, F_bold_16px_sans, '#3a1400', 'right');
    }
    function current(g, c) {
      text(g, 'BIRCHWICK TOWN COMMON', 320, 122, F_bold_21px_sans, '#ffe14a', 'center', '#00103a');
      icon(g, fc[0].icon, 150, 204, 130, c.T, night, '#14309a');
      text(g, cur.temp, 158, 340, F_bold_84px_sans, '#fff', 'center', '#00103a', 3);
      fit(g, cur.sky, 150, 376, 220, F_bold_25px_sans, '#ffe14a', 'center', '#00103a');
      for (let i = 0; i < cur.rows.length; i++) {
        text(g, cur.rows[i][0], 296, 178 + i * 46, F_bold_25px_sans, '#bfd4ff', 'left', '#00103a');
        text(g, cur.rows[i][1], 590, 178 + i * 46, F_bold_27px_sans, '#fff', 'right', '#00103a');
      }
    }
    function radar(g, c) {
      g.fillStyle = '#0c2a14'; g.fillRect(40, 92, 560, 306);
      g.fillStyle = '#123a1c'; g.beginPath(); g.moveTo(40, 300); g.bezierCurveTo(170, 210, 300, 330, 430, 250); g.bezierCurveTo(500, 210, 560, 240, 600, 200); g.lineTo(600, 398); g.lineTo(40, 398); g.closePath(); g.fill();
      g.fillStyle = '#16407c'; g.beginPath(); g.ellipse(398, 282, 42, 20, -0.3, 0, TAU); g.fill();                    // Mitten Lake
      g.beginPath(); g.ellipse(430, 262, 12, 9, 0.4, 0, TAU); g.fill();                                               // (the thumb)
      g.strokeStyle = '#5a6a5a'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 232); g.bezierCurveTo(200, 262, 330, 238, 600, 300); g.moveTo(300, 92); g.bezierCurveTo(330, 210, 250, 300, 268, 398); g.stroke();
      g.strokeStyle = '#3d5a44'; g.setLineDash(DASH); g.beginPath(); g.moveTo(40, 150); g.lineTo(250, 130); g.lineTo(380, 160); g.lineTo(600, 132); g.moveTo(380, 160); g.lineTo(404, 240); g.moveTo(420, 300); g.lineTo(440, 398); g.stroke(); g.setLineDash(NODASH);
      // precipitation: a twelve-frame loop that holds on its last frame, the way the real ones stutter
      const fr = Math.min(11, Math.floor((c.T % 6) / 6 * 15)), drift = fr * 0.16, th = lerp(0.76, 0.44, fc[0].cover);
      for (let y = 0; y < 38; y++) for (let x = 0; x < 70; x++) {
        const n = noise2(x * 0.075 - drift, y * 0.09 + drift * 0.3, c.day) * 0.62 + noise2(x * 0.21 - drift * 1.6, y * 0.23, c.day + 9) * 0.38;
        if (n < th) continue;
        g.fillStyle = RADAR_COLS[Math.min(4, Math.floor((n - th) / 0.065))]; g.fillRect(40 + x * 8, 94 + y * 8, 8, 8);
      }
      for (let i = 0; i < TOWNS.length; i++) {
        const tw = TOWNS[i], x = tw[0], y = tw[1], star = tw[3];
        g.fillStyle = star ? '#ffe14a' : '#fff'; g.fillRect(x - (star ? 5 : 3), y - (star ? 5 : 3), star ? 10 : 6, star ? 10 : 6);
        text(g, tw[2], x + 9, y + 6, star ? F_bold_19px_sans : F_bold_15px_sans, star ? '#ffe14a' : '#fff', 'left', '#000', 1);
      }
      text(g, 'MITTEN LAKE', 398, 316, F_italic_bold_11px_sans, '#9cc4ff', 'center', '#000', 1);
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(48, 364, 222, 28);
      text(g, 'LIGHT', 54, 383, F_bold_12px_sans, '#fff');
      for (let i = 0; i < 5; i++) { g.fillStyle = RADAR_COLS[i]; g.fillRect(100 + i * 21, 371, 21, 14); }
      text(g, 'HEAVY', 212, 383, F_bold_12px_sans, '#fff');
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(508, 364, 86, 28);
      text(g, MINS[fr], 588, 384, F_bold_15px_mono, '#fff', 'right');
      g.strokeStyle = '#bfd4ff'; g.lineWidth = 2; g.strokeRect(40, 92, 560, 306);
    }
    function outlook(g) {
      for (let i = 0; i < 3; i++) {
        const y = 128 + i * 96;
        text(g, out[i][0], 48, y, F_bold_24px_sans, '#ffe14a', 'left', '#00103a');
        fit(g, out[i][1], 48, y + 31, 544, F_bold_26px_sans, '#fff', 'left', '#00103a');
        fit(g, out[i][2], 48, y + 60, 544, F_italic_22px_sans, '#bfd4ff', 'left', '#00103a');
      }
    }
    function extended(g, c) {
      for (let i = 0; i < 4; i++) {
        const w = fc[i + 1], x = 40 + i * 142;
        g.fillStyle = 'rgba(8,20,80,0.75)'; rrect(g, x, 100, 134, 290, 10); g.fill(); g.strokeStyle = '#7f9cf0'; g.lineWidth = 2; g.stroke();
        text(g, ext[i][0], x + 67, 136, F_bold_28px_sans, '#ffe14a', 'center', '#00103a');
        icon(g, w.icon, x + 67, 204, 96, c.T + i, false, '#0c1a5c');
        fit(g, w.label, x + 67, 290, 122, F_bold_19px_sans, '#fff', 'center', '#00103a');
        text(g, ext[i][1], x + 67, 336, F_bold_38px_sans, '#fff', 'center', '#00103a');
        text(g, ext[i][2], x + 67, 372, F_bold_22px_sans, '#9cc4ff', 'center', '#00103a');
      }
    }
    function almanac(g) {
      for (let i = 0; i < alm.length; i++) {
        text(g, alm[i][0], 52, 132 + i * 48, F_bold_25px_sans, '#ffe14a', 'left', '#00103a');
        fit(g, alm[i][1], 588, 132 + i * 48, 300, F_bold_26px_sans, '#fff', 'right', '#00103a');
      }
    }
    const PAGE_FN = [current, radar, outlook, extended, almanac];
    return {
      draw(g, c) {
        if (!bg) { bg = g.createLinearGradient(0, 0, 0, 480); bg.addColorStop(0, '#1a3fb8'); bg.addColorStop(0.55, '#14309a'); bg.addColorStop(1, '#070f4a'); bar = g.createLinearGradient(0, 28, 0, 78); bar.addColorStop(0, '#ffb62e'); bar.addColorStop(1, '#e06a10'); }
        forecast(c);
        const page = Math.floor(c.T / PAGE_T) % PAGES.length;
        g.fillStyle = bg; g.fillRect(0, 0, W, 480);
        header(g, c, PAGES[page]);
        PAGE_FN[page](g, c);
        g.fillStyle = '#060a2c'; g.fillRect(0, 408, W, 40); g.fillStyle = '#ffb62e'; g.fillRect(0, 406, W, 2); g.fillRect(0, 448, W, 2);
        crawl(g, CRAWL[season(c.month)], c.T, 436, F_bold_22px_sans, '#fff', 64, 120);
      },
      // Soft jazz in swung eighths: electric piano comping, walking bass, a brush on the ride, a few vibraphone notes.
      audio: {
        gain: 1.3,
        step: 60 / 84 / 3,
        tick(A, n, t) {
          const s = ((n % 12) + 12) % 12, barN = Math.floor(n / 12), b = ((barN % 8) + 8) % 8, st = 60 / 84 / 3;
          const CH = [[38, 53, 57, 60, 64], [43, 53, 59, 64, 69], [36, 52, 55, 59, 62], [45, 49, 55, 58, 64], [38, 53, 57, 60, 64], [43, 53, 59, 64, 69], [40, 52, 55, 59, 62], [45, 49, 55, 59, 64]];
          const ch = CH[b], next = CH[(b + 1) % 8];
          if (s === 0 || (s === 5 && hash(barN, 1) < 0.6) || (s === 8 && hash(barN, 2) < 0.3)) for (let i = 1; i < 5; i++) epiano(A, ch[i], t + i * 0.012, s === 0 ? st * 7 : st * 2.5, 0.05);
          if (s % 3 === 0) { const q = s / 3, m = q === 0 ? ch[0] : q === 1 ? ch[0] + 4 - (b === 0 || b === 4 || b === 6 ? 1 : 0) : q === 2 ? ch[0] + 7 : next[0] + (hash(barN, 3) < 0.5 ? 1 : -1); bass(A, m, t, st * 2.8, 0.2); }
          if (s % 3 === 0 || s === 5 || s === 11) hat(A, t, s % 3 === 0 ? 0.035 : 0.02, s === 0);
          const SC = [72, 74, 76, 79, 81, 84, 86, 88];
          if ((s % 3 !== 1) && hash(n, 4) < (Math.floor(barN / 4) % 2 ? 0.42 : 0.14)) mallet(A, SC[Math.floor(clamp(noise2(n * 0.31, 0.5, 21) * 1.2 - 0.1) * 7.99)], t, 0.05, 0.6);
        },
      },
    };
  },
};
