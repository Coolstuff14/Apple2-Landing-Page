// The room's plug-ins. Each file in this folder default-exports
//   { id, needs?(meta) -> bool, items?: { key: itemDef }, create(ctx) -> { RUN?, ACT?, DESCRIBE?, update?(dt, time), pick?(ray), hover?(hit), busy?(), test? } }
// and is only started when the bake it needs is present (needs). The contract is in docs/contracts.md.
// A feature that fails to load or start is skipped with a console warning; the room still runs.
//   ?features=train,printer   start only these        ?nofeatures   start none
export const FEATURE_NAMES = ['seasons', 'cdrack', 'train', 'pegboard', 'printer'];

export async function loadFeatures(meta, Q) {
  if (Q.has('nofeatures')) return [];
  const only = Q.get('features') ? new Set(Q.get('features').split(',')) : null;
  const out = [];
  for (const n of FEATURE_NAMES) {
    if (only && !only.has(n)) continue;
    try { const F = (await import(`./${n}.js`)).default; if (F && F.create && (!F.needs || F.needs(meta))) out.push(F); }
    catch (e) { console.warn(`feature ${n} failed to load`, e); }
  }
  return out;
}
