// Extra desktop programs, added without touching os.js: export an object { id: appDefinition } (same shape as the
// apps in this folder: { id, title, icon, single?, open(sys, args) }). Ids must be lower-case.
import gamehost from './gamehost.js';
import farm from './farm.js';

export default { gamehost, farm };
