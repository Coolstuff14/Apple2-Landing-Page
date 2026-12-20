// The computer opponent thinks here, off the main thread. Request { id, kind, state, level, opts } -> reply { id, move, ... }.
import { GAMES } from './index.js';

self.onmessage = (e) => {
  const { id, kind, state, level, opts } = e.data;
  let out;
  try { out = GAMES[kind].choose(state, level, opts); } catch (err) { out = { move: null, error: String(err && err.message || err) }; }
  self.postMessage({ id, ...out });
};
