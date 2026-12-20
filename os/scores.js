// High scores for the games (contract: docs/contracts.md section 3). No imports, so any page can use it.
//
//   top(gameId)                    -> Promise<[{ name, score, date }]>   best first, at most 10
//   submit(gameId, name, score, { secs }?) -> Promise<{ ok, remote }>    name = three letters; secs = how long the run took
//   best(gameId)                   -> number    this browser's own best score (0 if none), synchronous
//   lastName()                     -> the initials used last time on this browser ('' if none)
//   localOnly(on)                  -> never talk to the server (tests); also forced by ?scores=local and ?selftest=1
//
// The server is the Lambda in backend/scores; its address is `scoresUrl` in site/config.json. With no address
// (the default), or when a request fails or takes too long, the table kept in this browser's localStorage is
// used instead. Nothing here ever throws or rejects.

const KEY = 'summit98.scores.v1', NAME_KEY = 'summit98.scores.name', TIMEOUT_MS = 4000, CACHE_MS = 20000;

let forcedLocal = false;
try { forcedLocal = /[?&](scores=local|selftest=)/.test(globalThis.location?.search || ''); } catch { /* no location */ }

const mem = {};                        // fallback when localStorage is unavailable
function readAll() {
  try { const v = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return mem; }
}
function writeAll(all) {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(all)); } catch { Object.assign(mem, all); }
}

const cleanName = n => (String(n || '').toUpperCase().replace(/[^A-Z]/g, '') + 'AAA').slice(0, 3);
const cleanScore = s => Math.max(0, Math.floor(Number(s)) || 0);
const cleanId = id => String(id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
function cleanList(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(r => r && typeof r === 'object').map(r => ({ name: cleanName(r.name), score: cleanScore(r.score), date: typeof r.date === 'string' ? r.date.slice(0, 30) : '' }))
    .sort((a, b) => b.score - a.score).slice(0, 10);
}

let configPromise = null, override = null;
function endpoint() {
  if (forcedLocal) return Promise.resolve('');
  if (override != null) return Promise.resolve(override);
  if (!configPromise) {
    configPromise = Promise.resolve().then(() => fetch(new URL('../config.json', import.meta.url), { cache: 'no-cache' }))
      .then(r => (r.ok ? r.json() : {}))
      .then(c => { const u = String((c && c.scoresUrl) || '').trim(); return /^https?:\/\//.test(u) ? u : ''; })
      .catch(() => '');
  }
  return configPromise;
}

function request(url, init) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), TIMEOUT_MS);
  return fetch(url, { ...init, signal: ctl ? ctl.signal : undefined, credentials: 'omit' })
    .then(r => { if (!r.ok) throw new Error('scores: HTTP ' + r.status); return r.json(); })
    .finally(() => clearTimeout(timer));
}

const cache = {};                      // gameId -> { at, list } from the server
const local = id => cleanList(readAll()[id]);

export function top(gameId) {
  const id = cleanId(gameId);
  return endpoint().then(url => {
    if (!url) return local(id);
    const c = cache[id];
    if (c && Date.now() - c.at < CACHE_MS) return c.list;
    return request(`${url}${url.includes('?') ? '&' : '?'}game=${encodeURIComponent(id)}`)
      .then(body => { const list = cleanList(body && body.top); cache[id] = { at: Date.now(), list }; return list; });
  }).catch(() => local(id));
}

export function submit(gameId, name, score, meta) {
  const id = cleanId(gameId), row = { name: cleanName(name), score: cleanScore(score), date: new Date().toISOString() };
  try {                                // always kept here too: it is this browser's own record and the offline table
    const all = readAll();
    all[id] = cleanList([...(Array.isArray(all[id]) ? all[id] : []), row]);
    writeAll(all);
    globalThis.localStorage.setItem(NAME_KEY, row.name);
  } catch { /* storage unavailable */ }
  return endpoint().then(url => {
    if (!url) return { ok: true, remote: false };
    const secs = meta && isFinite(meta.secs) ? Math.max(0, Math.round(meta.secs)) : undefined;
    // text/plain keeps this a "simple" cross-origin request (no preflight round trip)
    return request(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ game: id, name: row.name, score: row.score, secs }) })
      .then(body => { if (body && Array.isArray(body.top)) cache[id] = { at: Date.now(), list: cleanList(body.top) }; else delete cache[id]; return { ok: true, remote: true }; });
  }).catch(() => { delete cache[id]; return { ok: true, remote: false }; });
}

export function best(gameId) {
  const l = local(cleanId(gameId));
  return l.length ? l[0].score : 0;
}

export function lastName() {
  try { return cleanName(globalThis.localStorage.getItem(NAME_KEY) || '').replace(/^AAA$/, '') || ''; } catch { return ''; }
}

export function localOnly(on = true) { forcedLocal = !!on; }

/** Point at a server without config.json (tests, another page): configure({ url }) ; url '' = local only. */
export function configure({ url } = {}) { override = url == null ? null : String(url); for (const k in cache) delete cache[k]; }

/** Forget this browser's table for one game, or for all (tests, "clear scores"). */
export function clearLocal(gameId) {
  try {
    if (gameId == null) { globalThis.localStorage.removeItem(KEY); return; }
    const all = readAll(); delete all[cleanId(gameId)]; writeAll(all);
  } catch { /* storage unavailable */ }
}
