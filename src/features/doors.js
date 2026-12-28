// Doors between rooms: the visitor walks (docs/contracts.md section 8). Portable to every kit room with meta.doors:
//   "doors": [{ "to": "kitchen", "item": "doorway_kitchen", "label": "Doorway to the kitchen", "view": { "pos", "target" } }]
//   - a click on the door's item fades to black and loads the other room's page with ?arrive=door&from=<this room>
//   - ?arrive=door&from=<room>: the camera starts at the view of the door that leads back to <room>, out of black
// The fade is the page's #fade (roomkit's template); with ctx.reduceMotion / ctx.still the page changes at once.
// test: { doors, go(to), onTravel (set a function to receive the URL instead of navigating), arrived }

export const PAGES = { bedroom: 'index.html', living: 'living.html', kitchen: 'kitchen.html', pool: 'pool.html' };
export const ROOM_NAMES = { bedroom: 'bedroom', living: 'living room', kitchen: 'kitchen', pool: 'backyard' };
export const roomOfPage = () => ({ 'living.html': 'living', 'kitchen.html': 'kitchen', 'pool.html': 'pool' }[location.pathname.split('/').pop()] || 'bedroom');

/** Fade the page to black (on) or back (off); returns the element. */
export function pageFade(on, instant = false) {
  let el = document.getElementById('fade');
  if (!el) { el = document.createElement('div'); el.id = 'fade'; document.body.appendChild(el); }
  if (!el.classList.contains('door-fade')) {
    el.classList.add('door-fade');
    el.style.cssText += ';position:fixed;inset:0;z-index:4;background:#000;pointer-events:none;transition:opacity .35s linear';
  }
  if (instant) el.style.transition = 'none';
  el.style.opacity = on ? '1' : '0';
  if (instant) { void el.offsetWidth; el.style.transition = 'opacity .35s linear'; }
  return el;
}

/** After an arrival is handled: take arrive / kind / from out of the address, so a reload does not arrive again. */
export function forgetArrival() {
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has('arrive')) return;
    for (const k of ['arrive', 'kind', 'from']) u.searchParams.delete(k);
    history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash);
  } catch { /* not allowed: harmless */ }
}

export default {
  id: 'doors',
  needs: (meta) => Array.isArray(meta.doors) && meta.doors.length > 0,
  create(ctx) {
    const { meta, Q, camera, b2t } = ctx;
    const room = ctx.room || roomOfPage();
    const doors = meta.doors.filter((d) => PAGES[d.to]);
    const quick = ctx.reduceMotion || ctx.still;
    const test = { doors, onTravel: null, arrived: null, went: null };
    let leaving = false;

    const urlOf = (to) => { const u = new URL(PAGES[to], document.baseURI); u.searchParams.set('arrive', 'door'); u.searchParams.set('from', room); return u.href; };
    function go(to) {
      if (leaving || !PAGES[to]) return false;
      leaving = true; test.went = to;
      const url = urlOf(to);
      pageFade(true, quick);
      setTimeout(() => { if (test.onTravel) { test.onTravel(url); leaving = false; pageFade(false, true); } else window.location.assign(url); }, quick ? 0 : 380);
      return true;
    }

    const RUN = {}, DESCRIBE = {};
    for (const d of doors) {
      const it = ctx.items.get(d.item);
      if (!it) { console.warn(`doors: no item ${d.item}`); continue; }
      const name = d.label || `Door to the ${ROOM_NAMES[d.to]}`, verb = `Click to go into the ${ROOM_NAMES[d.to]}`;
      Object.assign(it, { label: name, mode: 'instant', verb, labelled: true });
      RUN[d.item] = () => go(d.to);
      DESCRIBE[d.item] = () => ({ name, text: it.text || '', hint: verb });
    }

    // arriving through a door: stand where that door's view says, coming out of black
    if (Q.get('arrive') === 'door') {
      const d = doors.find((x) => x.to === Q.get('from'));
      if (d && d.view) {
        const p = b2t(d.view.pos), t = b2t(d.view.target);
        camera.position.copy(p);
        if (ctx.controls) { ctx.controls.target.copy(t); ctx.controls.update(); } else camera.lookAt(t);
        test.arrived = d.to; forgetArrival();
        if (!quick) { pageFade(true, true); setTimeout(() => pageFade(false), 60); }
      }
    }

    return { RUN, DESCRIBE, test: Object.assign(test, { go }) };
  },
};
