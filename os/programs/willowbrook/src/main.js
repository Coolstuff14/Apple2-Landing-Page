import {
  SEASONS,
  WEATHER_TYPES,
  CROPS,
  ANIMAL_PRODUCTS,
  FISH_AND_FORAGE,
  PANTRY_RECIPES,
  UPGRADES,
  getRankTitle,
  getItemDef,
  generateDailyOrders,
  generateDailyLetter
} from './gameData.js';
import { audio } from './audio.js';
import {
  WORLD_W,
  WORLD_H,
  PLOT_SIZE,
  LANDMARKS,
  createInitialPlots,
  createInitialAnimals,
  isPointInBrook,
  renderWorld
} from './world.js';

const SAVE_KEY = 'willowbrook_transferware_v3';

const TOOLS = [
  {
    id: 'hoe',
    label: 'Hoe',
    key: '1',
    icon: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L16 8"/><path d="M13 5l6 6-3 1-4-4z"/></svg>`
  },
  {
    id: 'can',
    label: 'Can',
    key: '2',
    icon: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11h8v7H7z"/><path d="M15 13l4-3v2l-4 3"/><path d="M9 11V8a2 2 0 0 1 4 0v3"/><path d="M7 13H5a2 2 0 0 0 0 4h2"/></svg>`
  },
  {
    id: 'basket',
    label: 'Basket',
    key: '3',
    icon: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16l-2 8H6z"/><path d="M8 11a4 4 0 0 1 8 0"/><path d="M9 11v8M15 11v8"/></svg>`
  },
  {
    id: 'rod',
    label: 'Rod',
    key: '4',
    icon: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19L16 5"/><path d="M16 5c2 2 3 6 3 9a2 2 0 1 1-4 0"/></svg>`
  },
  {
    id: 'compost',
    label: 'Compost',
    key: '5',
    icon: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V9"/><path d="M12 13c-4 0-6-3-6-6 3 0 6 2 6 6z"/><path d="M12 11c4 0 6-3 6-6-3 0-6 2-6 6z"/></svg>`
  }
];

const SEED_ORDER = ['turnip', 'chamomile', 'strawberry', 'lavender', 'wheat', 'rose', 'saffron', 'orchid'];

// --- State ---
function createDefaultState() {
  return {
    day: 1,
    seasonIdx: 0,
    timeOfDay: 0.12, // 0..1 (Morning -> Midday -> Afternoon -> Dusk)
    weather: WEATHER_TYPES[0],
    coins: 25,
    reputation: 0,
    energy: 100,
    maxEnergy: 100,
    water: 8,
    maxWater: 8,
    compost: 2,
    selectedSlot: 'hoe',
    seeds: {
      turnip: 4,
      chamomile: 2,
      strawberry: 0,
      lavender: 0,
      wheat: 0,
      rose: 0,
      saffron: 0,
      orchid: 0
    },
    inventory: {
      turnip: 0,
      chamomile: 0,
      strawberry: 0,
      lavender: 0,
      wheat: 0,
      rose: 0,
      saffron: 0,
      orchid: 0,
      egg: 0,
      wool: 0,
      honey: 0,
      feather: 0,
      dace: 0,
      perch: 0,
      trout: 0,
      apple: 0,
      blackberry: 0,
      shard: 0
    },
    discovered: {},
    upgrades: {
      copper_can: false,
      east_meadow: false,
      apple_orchard: false,
      glasshouse: false,
      dovecote: false,
      second_hive: false,
      second_sheep: false,
      silk_line: false
    },
    forage: {
      hedgerowReady: true,
      applesReady: true,
      feathersReady: true
    },
    plots: createInitialPlots(),
    animals: createInitialAnimals(),
    orders: generateDailyOrders(1, false, false),
    letter: generateDailyLetter(1),
    fishing: {
      active: false,
      bobberX: 0,
      bobberY: 0,
      waitTimer: 0,
      bite: false,
      biteTimer: 0
    },
    player: {
      x: 278,
      y: 312,
      facingRight: true,
      moving: false,
      target: null
    },
    particles: [],
    floaters: [],
    hoveredPlotId: null
  };
}

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const def = createDefaultState();
    return {
      ...def,
      ...parsed,
      seeds: { ...def.seeds, ...(parsed.seeds || {}) },
      inventory: { ...def.inventory, ...(parsed.inventory || {}) },
      discovered: { ...(parsed.discovered || {}) },
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      forage: { ...def.forage, ...(parsed.forage || {}) },
      fishing: { ...def.fishing },
      player: { ...def.player, ...(parsed.player || {}), target: null, moving: false },
      particles: [],
      floaters: []
    };
  } catch {
    return createDefaultState();
  }
}

function saveState() {
  try {
    const toSave = {
      ...state,
      fishing: { active: false, bobberX: 0, bobberY: 0, waitTimer: 0, bite: false, biteTimer: 0 },
      particles: [],
      floaters: [],
      player: { ...state.player, target: null, moving: false }
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(toSave));
  } catch {
    // ignore
  }
}

// --- DOM References ---
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const hudRank = document.getElementById('hud-rank');
const hudDay = document.getElementById('hud-day');
const hudTime = document.getElementById('hud-time');
const hudWeather = document.getElementById('hud-weather');
const hudCoins = document.getElementById('hud-coins');
const hudWaterFill = document.getElementById('hud-water-fill');
const hudWaterText = document.getElementById('hud-water-text');
const hudEnergyFill = document.getElementById('hud-energy-fill');
const orderBadge = document.getElementById('order-badge');

const toolSlotsEl = document.getElementById('tool-slots');
const seedSlotsEl = document.getElementById('seed-slots');
const toastEl = document.getElementById('toast-banner');
const contextHintEl = document.getElementById('context-hint');

const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');

let currentModal = null;
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
}

function addFloater(x, y, text) {
  state.floaters.push({ x, y, text, life: 1.45, maxLife: 1.45 });
}

function spawnParticles(x, y, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 20 + Math.random() * 45;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 20,
      size: 1.6 + Math.random() * 1.4,
      life: 0.45 + Math.random() * 0.3,
      maxLife: 0.75
    });
  }
}

function recordDiscovery(itemId, qty = 1) {
  state.discovered[itemId] = (state.discovered[itemId] || 0) + qty;
}

// --- View Transform ---
let zoomedIn = false;
let view = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  updateCamera(1);
}

function updateCamera(lerp = 0.14) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const fitScale = Math.min(w / WORLD_W, h / WORLD_H);

  let targetScale = fitScale;
  let targetOX = (w - WORLD_W * fitScale) / 2;
  let targetOY = (h - WORLD_H * fitScale) / 2;

  if (zoomedIn) {
    targetScale = Math.max(fitScale * 1.48, 1.08);
    targetOX = clamp(w / 2 - state.player.x * targetScale, w - WORLD_W * targetScale, 0);
    targetOY = clamp(h / 2 - state.player.y * targetScale, h - WORLD_H * targetScale, 0);
  }

  view = {
    scale: view.scale + (targetScale - view.scale) * lerp,
    offsetX: view.offsetX + (targetOX - view.offsetX) * lerp,
    offsetY: view.offsetY + (targetOY - view.offsetY) * lerp,
    dpr
  };
}

function screenToWorld(clientX, clientY) {
  return {
    x: (clientX - view.offsetX) / view.scale,
    y: (clientY - view.offsetY) / view.scale
  };
}

function getTimeLabel(t) {
  if (t < 0.3) return 'Morning';
  if (t < 0.56) return 'Midday';
  if (t < 0.74) return 'Afternoon';
  return 'Dusk';
}

// --- HUD & Toolbar ---
function updateHUD() {
  const season = SEASONS[state.seasonIdx % SEASONS.length];
  hudRank.textContent = `· ${getRankTitle(state.reputation)}`;
  hudDay.textContent = `Day ${state.day} · ${season}`;
  hudTime.textContent = getTimeLabel(state.timeOfDay);
  hudWeather.textContent = state.weather.label;
  hudCoins.textContent = `${state.coins}s`;
  hudWaterText.textContent = `${state.water}/${state.maxWater}`;
  hudWaterFill.style.width = `${(state.water / state.maxWater) * 100}%`;
  hudEnergyFill.style.width = `${(state.energy / state.maxEnergy) * 100}%`;

  const readyOrders = state.orders.filter((o) => !o.fulfilled && canFulfillOrder(o)).length;
  if (readyOrders > 0) {
    orderBadge.textContent = String(readyOrders);
    orderBadge.classList.remove('hidden');
  } else {
    orderBadge.classList.add('hidden');
  }

  renderToolbar();
}

function renderToolbar() {
  toolSlotsEl.innerHTML = '';
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.className = `slot-btn${state.selectedSlot === t.id ? ' active' : ''}`;
    const countHtml = t.id === 'compost' ? `<span class="slot-count">${state.compost}</span>` : '';
    btn.innerHTML = `
      <span class="slot-key">${t.key}</span>
      ${countHtml}
      <span class="slot-icon">${t.icon}</span>
      <span class="slot-label">${t.label}</span>
    `;
    btn.onclick = () => {
      state.selectedSlot = t.id;
      renderToolbar();
    };
    toolSlotsEl.appendChild(btn);
  }

  seedSlotsEl.innerHTML = '';
  SEED_ORDER.forEach((cropId, idx) => {
    const count = state.seeds[cropId] || 0;
    const crop = CROPS[cropId];
    const slotId = `seed_${cropId}`;
    const btn = document.createElement('button');
    btn.className = `slot-btn${state.selectedSlot === slotId ? ' active' : ''}`;
    btn.title = `${crop.name} Seeds (${count})`;
    btn.innerHTML = `
      <span class="slot-key">${idx + 6 <= 9 ? idx + 6 : ''}</span>
      <span class="slot-count">${count}</span>
      <span class="slot-label">${crop.name.split(' ').pop()}</span>
    `;
    btn.onclick = () => {
      state.selectedSlot = slotId;
      renderToolbar();
    };
    seedSlotsEl.appendChild(btn);
  });
}

// --- Farming & World Interactions ---
function advanceTimeStep(amount = 0.025) {
  state.timeOfDay = Math.min(0.95, state.timeOfDay + amount);
}

function useEnergy(amount) {
  if (state.energy < amount) {
    showToast('Too weary — brew a Chamomile Tisane or Rest Till Dawn.');
    return false;
  }
  state.energy = Math.max(0, state.energy - amount);
  return true;
}

function interactWithPlot(plot) {
  if (!plot.unlocked) {
    showToast('East Meadow plots can be cleared at the Village Market.');
    return;
  }

  const cx = plot.x + PLOT_SIZE / 2;
  const cy = plot.y + PLOT_SIZE / 2;

  // Smart harvest
  if (plot.crop && plot.crop.stage === 3) {
    const cropDef = CROPS[plot.crop.id];
    const yieldQty = plot.fertilized ? 2 : 1;
    state.inventory[plot.crop.id] = (state.inventory[plot.crop.id] || 0) + yieldQty;
    recordDiscovery(plot.crop.id, yieldQty);
    plot.crop = null;
    plot.fertilized = false;
    state.reputation += yieldQty * 2;
    advanceTimeStep(0.02);
    audio.playHarvest();
    spawnParticles(cx, cy, 12);
    addFloater(cx, cy - 12, `+${yieldQty} ${cropDef.name}${yieldQty > 1 ? ' (Prize!)' : ''}`);
    saveState();
    updateHUD();
    return;
  }

  const slot = state.selectedSlot;

  if (slot === 'hoe') {
    if (plot.tilled) {
      showToast('Soil is already tilled and ready for seed.');
      return;
    }
    if (!useEnergy(4)) return;
    plot.tilled = true;
    if (state.weather.autoWater) plot.watered = true;
    advanceTimeStep(0.02);
    audio.playTill();
    spawnParticles(cx, cy, 8);
    saveState();
    updateHUD();
    return;
  }

  if (slot === 'can') {
    if (!plot.tilled) {
      showToast('Till the soil with the Hoe first.');
      return;
    }
    if (plot.watered) return;
    if (state.water <= 0) {
      showToast('Watering can is dry — refill at the Willow Brook.');
      return;
    }
    if (!useEnergy(2)) return;
    state.water -= 1;
    plot.watered = true;
    advanceTimeStep(0.015);
    audio.playWater();
    spawnParticles(cx, cy, 10);
    saveState();
    updateHUD();
    return;
  }

  if (slot === 'compost') {
    if (!plot.tilled) {
      showToast('Till the soil before spreading compost.');
      return;
    }
    if (plot.fertilized) {
      showToast('This bed is already enriched with compost.');
      return;
    }
    if (state.compost <= 0) {
      showToast('Out of Garden Compost — purchase more at the Market.');
      return;
    }
    state.compost -= 1;
    plot.fertilized = true;
    audio.playPlant();
    spawnParticles(cx, cy, 8);
    addFloater(cx, cy - 10, 'Enriched Soil (×2 Yield)');
    saveState();
    updateHUD();
    return;
  }

  if (slot.startsWith('seed_')) {
    const cropId = slot.replace('seed_', '');
    if (!plot.tilled) {
      showToast('Till the soil with the Hoe before sowing.');
      return;
    }
    if (plot.crop) {
      showToast('Something is already growing in this bed.');
      return;
    }
    if ((state.seeds[cropId] || 0) <= 0) {
      showToast(`No ${CROPS[cropId].name} seeds left — visit the Market Cart.`);
      return;
    }
    if (!useEnergy(2)) return;
    state.seeds[cropId] -= 1;
    plot.crop = { id: cropId, stage: 0, daysGrown: 0 };
    advanceTimeStep(0.015);
    audio.playPlant();
    spawnParticles(cx, cy, 6);
    addFloater(cx, cy - 10, `Sowed ${CROPS[cropId].name}`);
    saveState();
    updateHUD();
    return;
  }

  if (slot === 'basket') {
    if (plot.crop) {
      const def = CROPS[plot.crop.id];
      showToast(`${def.name}: ${plot.watered ? 'Watered' : 'Needs water'} (Stage ${plot.crop.stage + 1}/4)`);
    } else if (!plot.tilled) {
      showToast('Select the Hoe (1) to till this bed.');
    } else {
      showToast('Select a Seed Pouch (6–9) to sow.');
    }
  }
}

function refillWater() {
  state.water = state.maxWater;
  audio.playWater();
  spawnParticles(state.player.x, state.player.y - 10, 12);
  addFloater(state.player.x, state.player.y - 36, 'Can Refilled');
  saveState();
  updateHUD();
}

function startFishing(brookX, brookY) {
  if (state.fishing.active) return;
  if (!useEnergy(4)) return;
  state.player.facingRight = brookX > state.player.x;
  state.fishing = {
    active: true,
    bobberX: brookX,
    bobberY: brookY,
    waitTimer: 1.4 + Math.random() * 1.8,
    bite: false,
    biteTimer: 0
  };
  audio.playWater();
  spawnParticles(brookX, brookY, 6);
  showToast('Line cast into Willow Brook — wait for a nibble...');
  updateHUD();
}

function reelInFishing() {
  if (!state.fishing.active) return;
  const f = state.fishing;
  if (!f.bite) {
    state.fishing.active = false;
    showToast('Reeled in early — no fish on the line.');
    return;
  }

  // Catch table
  const roll = Math.random();
  const silk = state.upgrades.silk_line;
  let catchId = 'dace';
  if (roll > (silk ? 0.84 : 0.92)) catchId = 'shard';
  else if (roll > (silk ? 0.52 : 0.72)) catchId = 'trout';
  else if (roll > 0.34) catchId = 'perch';

  const def = FISH_AND_FORAGE[catchId];
  state.inventory[catchId] = (state.inventory[catchId] || 0) + 1;
  recordDiscovery(catchId, 1);
  state.reputation += catchId === 'shard' ? 8 : 3;
  advanceTimeStep(0.04);

  audio.playHarvest();
  spawnParticles(f.bobberX, f.bobberY, 12);
  addFloater(f.bobberX, f.bobberY - 14, `Caught ${def.name}!`);
  state.fishing.active = false;
  saveState();
  updateHUD();
}

function collectAnimal(type, obj) {
  if (type === 'hen' && obj.hasEgg) {
    obj.hasEgg = false;
    state.inventory.egg += 1;
    recordDiscovery('egg', 1);
    state.reputation += 2;
    audio.playHarvest();
    spawnParticles(obj.x, obj.y - 10, 8);
    addFloater(obj.x, obj.y - 24, '+1 Speckled Egg');
  } else if (type === 'sheep' && obj.hasWool) {
    obj.hasWool = false;
    state.inventory.wool += 1;
    recordDiscovery('wool', 1);
    state.reputation += 3;
    audio.playHarvest();
    spawnParticles(obj.x, obj.y - 12, 10);
    addFloater(obj.x, obj.y - 28, '+1 Cotswold Fleece');
  } else if (type === 'hive' && obj.hasHoney) {
    obj.hasHoney = false;
    state.inventory.honey += 1;
    recordDiscovery('honey', 1);
    state.reputation += 3;
    audio.playHarvest();
    spawnParticles(obj.x, obj.y - 18, 10);
    addFloater(obj.x, obj.y - 34, '+1 Wildflower Honey');
  } else {
    addFloater(obj.x, obj.y - 24, 'Resting peacefully');
  }
  saveState();
  updateHUD();
}

function forageHedgerow() {
  if (!state.forage.hedgerowReady) {
    showToast('The bramble hedgerow has been picked clean today.');
    return;
  }
  state.forage.hedgerowReady = false;
  state.inventory.blackberry += 2;
  recordDiscovery('blackberry', 2);
  audio.playHarvest();
  spawnParticles(748, 545, 10);
  addFloater(748, 520, '+2 Blackberries');
  saveState();
  updateHUD();
}

function harvestAppleTree() {
  if (!state.upgrades.apple_orchard) return;
  if (!state.forage.applesReady) {
    showToast('No ripe apples left on the boughs today.');
    return;
  }
  state.forage.applesReady = false;
  state.inventory.apple += 2;
  recordDiscovery('apple', 2);
  audio.playHarvest();
  spawnParticles(LANDMARKS.orchardTree.x, LANDMARKS.orchardTree.y - 30, 10);
  addFloater(LANDMARKS.orchardTree.x, LANDMARKS.orchardTree.y - 60, '+2 Russet Apples');
  saveState();
  updateHUD();
}

function harvestDovecote() {
  if (!state.upgrades.dovecote) return;
  if (!state.forage.feathersReady) {
    showToast('The doves have already shed their quills today.');
    return;
  }
  state.forage.feathersReady = false;
  state.inventory.feather += 1;
  recordDiscovery('feather', 1);
  state.reputation += 3;
  audio.playHarvest();
  spawnParticles(LANDMARKS.dovecote.x, LANDMARKS.dovecote.y - 20, 8);
  addFloater(LANDMARKS.dovecote.x, LANDMARKS.dovecote.y - 45, '+1 Dovecote Quill');
  saveState();
  updateHUD();
}

function advanceDay() {
  state.day += 1;
  state.timeOfDay = 0.1;
  state.fishing.active = false;
  if (state.day % 10 === 1) {
    state.seasonIdx = (state.seasonIdx + 1) % SEASONS.length;
  }

  const roll = Math.random();
  if (roll < 0.28) state.weather = WEATHER_TYPES[3];
  else if (roll < 0.52) state.weather = WEATHER_TYPES[1];
  else if (roll < 0.74) state.weather = WEATHER_TYPES[2];
  else state.weather = WEATHER_TYPES[0];

  state.energy = state.maxEnergy;

  let grownCount = 0;
  for (const plot of state.plots) {
    if (plot.crop && plot.watered && plot.crop.stage < 3) {
      plot.crop.daysGrown += 1;
      const def = CROPS[plot.crop.id];
      const progress = plot.crop.daysGrown / def.daysToGrow;
      if (progress >= 1) {
        plot.crop.stage = 3;
        grownCount++;
      } else if (progress >= 0.65) {
        plot.crop.stage = 2;
      } else if (progress >= 0.3) {
        plot.crop.stage = 1;
      }
    }
    plot.watered = state.weather.autoWater && plot.tilled;
  }

  for (const h of state.animals.hens) h.hasEgg = true;
  for (const s of state.animals.sheep) {
    if (s.unlocked) s.hasWool = true;
  }
  for (const hv of state.animals.hives) {
    if (hv.unlocked) hv.hasHoney = true;
  }
  state.forage.hedgerowReady = true;
  state.forage.applesReady = true;
  state.forage.feathersReady = true;

  state.orders = generateDailyOrders(state.day, state.upgrades.east_meadow, state.upgrades.apple_orchard);
  state.letter = generateDailyLetter(state.day);

  audio.playDawn();
  saveState();
  updateHUD();

  const rainNote = state.weather.autoWater ? ' Gentle rain watered your beds.' : '';
  const ripeNote = grownCount > 0 ? ` ${grownCount} crop(s) are ripe!` : '';
  showToast(`Dawn of Day ${state.day} (${state.weather.label}). A new letter awaits in your postbox.${rainNote}${ripeNote}`);
}

// --- Orders & Modals ---
function canFulfillOrder(order) {
  for (const [k, qty] of Object.entries(order.requirements)) {
    if ((state.inventory[k] || 0) < qty) return false;
  }
  return true;
}

function fulfillOrder(orderId) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order || order.fulfilled || !canFulfillOrder(order)) return;

  for (const [k, qty] of Object.entries(order.requirements)) {
    state.inventory[k] -= qty;
  }
  order.fulfilled = true;
  state.coins += order.reward;
  state.reputation += order.rep || 12;
  audio.playCoin();
  showToast(`Delivered to ${order.customer} (+${order.reward}s, +${order.rep || 12} Stewardship)!`);
  saveState();
  updateHUD();
  openModal('market');
}

function openModal(type) {
  currentModal = type;
  modalBackdrop.classList.remove('hidden');

  if (type === 'market') {
    modalTitle.textContent = 'Village Market & Daily Orders';
    renderMarketModal();
  } else if (type === 'pantry') {
    modalTitle.textContent = 'Cottage Tea & Pantry';
    renderPantryModal();
  } else if (type === 'postbox') {
    modalTitle.textContent = 'Village Postbox';
    renderPostboxModal();
  } else if (type === 'almanac') {
    modalTitle.textContent = 'Willowbrook Estate Ledger';
    renderAlmanacModal();
  }
}

function closeModal() {
  currentModal = null;
  modalBackdrop.classList.add('hidden');
}

function renderPostboxModal() {
  const l = state.letter;
  if (!l) {
    modalBody.innerHTML = `<p style="font-style:italic;">The postbox is empty today.</p>`;
    return;
  }

  modalBody.innerHTML = `
    <div class="order-card" style="flex-direction:column;align-items:flex-start;gap:10px;padding:16px;">
      <div style="width:100%;display:flex;justify-content:space-between;border-bottom:1px dashed var(--ink-light);padding-bottom:6px;">
        <strong>From: ${l.from}</strong>
        <span style="font-style:italic;">Day ${l.day}</span>
      </div>
      <div class="market-item-title">${l.subject}</div>
      <p style="margin:0;line-height:1.55;">“${l.body}”</p>
      <div style="width:100%;display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
        <span><strong>Enclosed Gift:</strong> ${l.giftText}</span>
        ${
          l.claimed
            ? `<em style="opacity:0.75;">Gift Claimed</em>`
            : `<button id="btn-claim-letter" class="engraved-btn">Accept Gift</button>`
        }
      </div>
    </div>
  `;

  const claimBtn = document.getElementById('btn-claim-letter');
  if (claimBtn) {
    claimBtn.onclick = () => {
      if (l.claimed) return;
      l.claimed = true;
      if (l.gift.coins) state.coins += l.gift.coins;
      if (l.gift.compost) state.compost += l.gift.compost;
      if (l.gift.seeds) {
        for (const [k, qty] of Object.entries(l.gift.seeds)) {
          state.seeds[k] = (state.seeds[k] || 0) + qty;
        }
      }
      audio.playCoin();
      showToast(`Accepted gift: ${l.giftText}!`);
      saveState();
      updateHUD();
      renderPostboxModal();
    };
  }
}

function renderMarketModal() {
  let html = `<div class="modal-section-title">Daily Village Orders</div>`;
  for (const ord of state.orders) {
    const reqList = Object.entries(ord.requirements)
      .map(([k, q]) => `${q}× ${getItemDef(k).name} (have ${state.inventory[k] || 0})`)
      .join(', ');
    const ready = !ord.fulfilled && canFulfillOrder(ord);
    html += `
      <div class="order-card ${ready ? 'ready' : ''}">
        <div>
          <div class="market-item-title">${ord.customer} &mdash; <strong>${ord.reward}s</strong></div>
          <div class="market-item-desc">${reqList}</div>
        </div>
        ${
          ord.fulfilled
            ? `<span><em>Delivered</em></span>`
            : `<button class="engraved-btn" data-order="${ord.id}" ${ready ? '' : 'disabled style="opacity:0.45;cursor:not-allowed"'}>Deliver</button>`
        }
      </div>
    `;
  }

  html += `<div class="modal-section-title">Seed &amp; Loam Merchant</div><div class="market-grid">`;
  html += `
    <div class="market-item">
      <div>
        <div class="market-item-title">Garden Compost <small>(have: ${state.compost})</small></div>
        <div class="market-item-desc">Enriches tilled soil for a &times;2 prize harvest.</div>
      </div>
      <div class="market-item-footer">
        <strong>5s</strong>
        <div>
          <button class="engraved-btn" id="btn-buy-compost-1">Buy 1</button>
          <button class="engraved-btn" id="btn-buy-compost-3">&times;3</button>
        </div>
      </div>
    </div>
  `;
  for (const id of SEED_ORDER) {
    const c = CROPS[id];
    html += `
      <div class="market-item">
        <div>
          <div class="market-item-title">${c.name} <small>(pouch: ${state.seeds[id] || 0})</small></div>
          <div class="market-item-desc">${c.desc} (${c.daysToGrow}d)</div>
        </div>
        <div class="market-item-footer">
          <strong>${c.seedCost}s</strong>
          <div>
            <button class="engraved-btn" data-buy-seed="${id}" data-qty="1">Buy 1</button>
            <button class="engraved-btn" data-buy-seed="${id}" data-qty="3">&times;3</button>
          </div>
        </div>
      </div>
    `;
  }
  html += `</div>`;

  const fairMult = state.day % 5 === 0 ? 1.25 : 1;
  const sellables = Object.entries(state.inventory).filter(([, qty]) => qty > 0);
  html += `<div class="modal-section-title">Sell Harvest, Fish &amp; Curiosities ${fairMult > 1 ? '<small>(Market Fair +25%!)</small>' : ''}</div>`;
  if (sellables.length === 0) {
    html += `<p style="font-style:italic;margin:4px 0 10px;">Your basket is currently empty.</p>`;
  } else {
    html += `<div class="market-grid">`;
    for (const [k, qty] of sellables) {
      const def = getItemDef(k);
      const unitPrice = Math.round(def.sellPrice * fairMult);
      html += `
        <div class="market-item">
          <div class="market-item-title">${def.name} (&times;${qty})</div>
          <div class="market-item-footer">
            <strong>${unitPrice}s each</strong>
            <button class="engraved-btn" data-sell="${k}">Sell All (+${unitPrice * qty}s)</button>
          </div>
        </div>
      `;
    }
    html += `</div>`;
  }

  html += `<div class="modal-section-title">Estate Improvements</div><div class="market-grid">`;
  for (const up of UPGRADES) {
    const owned = state.upgrades[up.id];
    html += `
      <div class="market-item">
        <div>
          <div class="market-item-title">${up.name}</div>
          <div class="market-item-desc">${up.desc}</div>
        </div>
        <div class="market-item-footer">
          <strong>${owned ? 'Owned' : `${up.cost}s`}</strong>
          ${owned ? '' : `<button class="engraved-btn" data-upgrade="${up.id}">Purchase</button>`}
        </div>
      </div>
    `;
  }
  html += `</div>`;

  modalBody.innerHTML = html;

  const buyCompost = (qty) => {
    const cost = 5 * qty;
    if (state.coins < cost) return showToast('Not enough shillings.');
    state.coins -= cost;
    state.compost += qty;
    audio.playCoin();
    saveState();
    updateHUD();
    renderMarketModal();
  };
  document.getElementById('btn-buy-compost-1').onclick = () => buyCompost(1);
  document.getElementById('btn-buy-compost-3').onclick = () => buyCompost(3);

  modalBody.querySelectorAll('[data-order]').forEach((btn) => {
    btn.onclick = () => fulfillOrder(btn.dataset.order);
  });

  modalBody.querySelectorAll('[data-buy-seed]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.buySeed;
      const qty = Number(btn.dataset.qty);
      const cost = CROPS[id].seedCost * qty;
      if (state.coins < cost) {
        showToast('Not enough shillings.');
        return;
      }
      state.coins -= cost;
      state.seeds[id] = (state.seeds[id] || 0) + qty;
      audio.playCoin();
      saveState();
      updateHUD();
      renderMarketModal();
    };
  });

  modalBody.querySelectorAll('[data-sell]').forEach((btn) => {
    btn.onclick = () => {
      const k = btn.dataset.sell;
      const qty = state.inventory[k] || 0;
      if (qty <= 0) return;
      const def = getItemDef(k);
      const fairMult = state.day % 5 === 0 ? 1.25 : 1;
      state.coins += Math.round(def.sellPrice * fairMult) * qty;
      state.inventory[k] = 0;
      audio.playCoin();
      saveState();
      updateHUD();
      renderMarketModal();
    };
  });

  modalBody.querySelectorAll('[data-upgrade]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.upgrade;
      const up = UPGRADES.find((u) => u.id === id);
      if (!up || state.upgrades[id]) return;
      if (state.coins < up.cost) {
        showToast('Not enough shillings for this improvement.');
        return;
      }
      state.coins -= up.cost;
      state.upgrades[id] = true;
      state.reputation += 15;
      if (id === 'copper_can') {
        state.maxWater = 16;
        state.water = 16;
      } else if (id === 'east_meadow') {
        state.plots.forEach((p) => {
          if (p.group === 'east') p.unlocked = true;
        });
      } else if (id === 'second_hive') {
        state.animals.hives[1].unlocked = true;
      } else if (id === 'second_sheep') {
        state.animals.sheep[1].unlocked = true;
      } else if (id === 'apple_orchard') {
        state.forage.applesReady = true;
      } else if (id === 'glasshouse') {
        state.plots.forEach((p) => {
          if (p.group === 'glasshouse') p.unlocked = true;
        });
      } else if (id === 'dovecote') {
        state.forage.feathersReady = true;
      }
      audio.playHarvest();
      showToast(`Acquired ${up.name}!`);
      saveState();
      updateHUD();
      renderMarketModal();
    };
  });
}

function renderPantryModal() {
  let html = `
    <p style="margin-top:0;font-style:italic;">
      Steep fragrant teas and bake country loaves from your harvest, or rest by the hearth until dawn.
    </p>
    <div style="margin-bottom:14px;">
      <button id="modal-sleep-btn" class="engraved-btn">Rest Till Dawn (Advance Day)</button>
    </div>
    <div class="modal-section-title">Cottage Recipes</div>
  `;

  for (const r of PANTRY_RECIPES) {
    const ingStr = Object.entries(r.ingredients)
      .map(([k, q]) => `${q}× ${getItemDef(k).name} (have ${state.inventory[k] || 0})`)
      .join(', ');
    const canMake = Object.entries(r.ingredients).every(([k, q]) => (state.inventory[k] || 0) >= q);

    html += `
      <div class="order-card ${canMake ? 'ready' : ''}">
        <div>
          <div class="market-item-title">${r.name}</div>
          <div class="market-item-desc">${r.desc}</div>
          <div class="market-item-desc"><strong>Requires:</strong> ${ingStr}</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button class="engraved-btn" data-cook="${r.id}" data-mode="eat" ${canMake ? '' : 'disabled style="opacity:0.45"'}>Partake (+${r.energy} Vigour)</button>
          <button class="engraved-btn" data-cook="${r.id}" data-mode="sell" ${canMake ? '' : 'disabled style="opacity:0.45"'}>Sell (${r.sellPrice}s)</button>
        </div>
      </div>
    `;
  }

  modalBody.innerHTML = html;

  document.getElementById('modal-sleep-btn').onclick = () => {
    closeModal();
    advanceDay();
  };

  modalBody.querySelectorAll('[data-cook]').forEach((btn) => {
    btn.onclick = () => {
      const r = PANTRY_RECIPES.find((x) => x.id === btn.dataset.cook);
      if (!r) return;
      for (const [k, q] of Object.entries(r.ingredients)) {
        if ((state.inventory[k] || 0) < q) return;
      }
      for (const [k, q] of Object.entries(r.ingredients)) {
        state.inventory[k] -= q;
      }
      state.reputation += 4;
      if (btn.dataset.mode === 'eat') {
        state.energy = Math.min(state.maxEnergy, state.energy + r.energy);
        audio.playChime(587.33);
        showToast(`Enjoyed ${r.name}! Vigour restored.`);
      } else {
        state.coins += r.sellPrice;
        audio.playCoin();
        showToast(`Sold ${r.name} for ${r.sellPrice}s!`);
      }
      saveState();
      updateHUD();
      renderPantryModal();
    };
  });
}

function renderAlmanacModal() {
  const allKeys = [...Object.keys(CROPS), ...Object.keys(ANIMAL_PRODUCTS), ...Object.keys(FISH_AND_FORAGE)];
  const discoveredCount = allKeys.filter((k) => (state.discovered[k] || 0) > 0).length;

  let ledgerGrid = `<div class="market-grid">`;
  for (const k of allKeys) {
    const def = getItemDef(k);
    const count = state.discovered[k] || 0;
    ledgerGrid += `
      <div class="market-item" style="padding:7px 10px;opacity:${count > 0 ? 1 : 0.55}">
        <div class="market-item-title">${count > 0 ? def.name : '???'}</div>
        <div class="market-item-desc">${count > 0 ? `Gathered: ${count}` : 'Not yet discovered'}</div>
      </div>
    `;
  }
  ledgerGrid += `</div>`;

  modalBody.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <span><strong>Rank:</strong> ${getRankTitle(state.reputation)} (${state.reputation} Stewardship)</span>
      <span><strong>Discovered:</strong> ${discoveredCount} / ${allKeys.length}</span>
    </div>
    <div class="modal-section-title">Harvest &amp; Curiosity Ledger</div>
    ${ledgerGrid}
    <div class="modal-section-title">Field Guide &amp; Controls</div>
    <ul class="guide-list">
      <li><strong>Move:</strong> <strong>WASD / Arrows</strong> or <strong>Click</strong> anywhere to walk &amp; interact.</li>
      <li><strong>Tools (1–5) &amp; Seeds (6–9):</strong> Hoe (1), Watering Can (2), Basket (3), Angling Rod (4), Compost (5).</li>
      <li><strong>Angling in Willow Brook:</strong> Select the <strong>Rod (4)</strong> and click the brook to cast. Click or press <strong>Space</strong> when <em>Pull!</em> appears.</li>
      <li><strong>Postbox &amp; Foraging:</strong> Check the Pillar Postbox daily for letters &amp; gifts, and pick blackberries from the East Meadow hedgerow.</li>
      <li><strong>Shortcuts:</strong> <strong>M</strong> Market, <strong>P</strong> Pantry, <strong>H</strong> Ledger, <strong>R</strong> Rest Till Dawn.</li>
    </ul>
    <button id="btn-reset-save" class="engraved-btn">Begin a Fresh Estate</button>
  `;

  document.getElementById('btn-reset-save').onclick = () => {
    localStorage.removeItem(SAVE_KEY);
    state = createDefaultState();
    saveState();
    updateHUD();
    closeModal();
    showToast('Welcome to Willowbrook Croft.');
  };
}

// --- Input Handling ---
const keys = new Set();

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && currentModal) {
    closeModal();
    return;
  }
  if (currentModal) return;

  const k = e.key.toLowerCase();
  keys.add(k);

  if (k === '1') { state.selectedSlot = 'hoe'; renderToolbar(); }
  else if (k === '2') { state.selectedSlot = 'can'; renderToolbar(); }
  else if (k === '3') { state.selectedSlot = 'basket'; renderToolbar(); }
  else if (k === '4') { state.selectedSlot = 'rod'; renderToolbar(); }
  else if (k === '5') { state.selectedSlot = 'compost'; renderToolbar(); }
  else if (k >= '6' && k <= '9') {
    const idx = Number(k) - 6;
    if (SEED_ORDER[idx]) {
      state.selectedSlot = `seed_${SEED_ORDER[idx]}`;
      renderToolbar();
    }
  } else if (k === 'm') openModal('market');
  else if (k === 'p') openModal('pantry');
  else if (k === 'h') openModal('almanac');
  else if (k === 'z') {
    zoomedIn = !zoomedIn;
    document.getElementById('btn-zoom').textContent = zoomedIn ? 'Full View' : 'Zoom';
  }
  else if (k === 'r') advanceDay();
  else if (k === ' ' || k === 'e') {
    e.preventDefault();
    if (state.fishing.active) reelInFishing();
    else interactNearest();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

function interactNearest() {
  const px = state.player.x;
  const py = state.player.y;

  for (const plot of state.plots) {
    const cx = plot.x + PLOT_SIZE / 2;
    const cy = plot.y + PLOT_SIZE / 2;
    if (Math.hypot(px - cx, py - cy) < 48) {
      interactWithPlot(plot);
      return;
    }
  }

  if (Math.hypot(px - LANDMARKS.cottageDoor.x, py - LANDMARKS.cottageDoor.y) < 60) {
    openModal('pantry');
    return;
  }
  if (Math.hypot(px - LANDMARKS.marketCart.x, py - LANDMARKS.marketCart.y) < 65) {
    openModal('market');
    return;
  }
  if (Math.hypot(px - LANDMARKS.postbox.x, py - LANDMARKS.postbox.y) < 55) {
    openModal('postbox');
    return;
  }
  if (isPointInBrook(px + 34, py) || isPointInBrook(px - 34, py)) {
    if (state.selectedSlot === 'rod') {
      const bx = isPointInBrook(px + 34, py) ? px + 44 : px - 44;
      startFishing(bx, py);
    } else {
      refillWater();
    }
  }
}

canvas.addEventListener('mousemove', (e) => {
  const { x, y } = screenToWorld(e.clientX, e.clientY);
  let hovered = null;
  let hint = '';

  for (const plot of state.plots) {
    if (x >= plot.x && x <= plot.x + PLOT_SIZE && y >= plot.y && y <= plot.y + PLOT_SIZE) {
      hovered = plot.id;
      if (!plot.unlocked) hint = 'Locked East Meadow Plot (Unlock at Market)';
      else if (plot.crop && plot.crop.stage === 3) hint = `Click to Harvest ${CROPS[plot.crop.id].name}`;
      else if (plot.crop) hint = `${CROPS[plot.crop.id].name} (${plot.watered ? 'Watered' : 'Needs Water'}${plot.fertilized ? ' · Enriched' : ''})`;
      else if (plot.tilled) hint = `Tilled Soil${plot.fertilized ? ' (Enriched)' : ''} — Sow Seed or Water`;
      else hint = 'Meadow Plot — Till with Hoe (1)';
      break;
    }
  }

  if (!hint) {
    if (Math.hypot(x - LANDMARKS.cottageDoor.x, y - LANDMARKS.cottageDoor.y) < 42) {
      hint = 'Cottage Door — Tea Pantry & Rest';
    } else if (Math.hypot(x - LANDMARKS.marketCart.x, y - LANDMARKS.marketCart.y) < 50) {
      hint = 'Village Market Cart — Orders, Seeds & Improvements';
    } else if (Math.hypot(x - LANDMARKS.postbox.x, y - LANDMARKS.postbox.y) < 34) {
      hint = 'Village Postbox — Read Morning Correspondence';
    } else if (Math.hypot(x - LANDMARKS.hedgerow.x, y - LANDMARKS.hedgerow.y) < 46) {
      hint = 'Bramble Hedgerow — Forage Wild Blackberries';
    } else if (state.upgrades.apple_orchard && Math.hypot(x - LANDMARKS.orchardTree.x, y - LANDMARKS.orchardTree.y) < 48) {
      hint = 'Russet Apple Tree — Gather Orchard Apples';
    } else if (state.upgrades.dovecote && Math.hypot(x - LANDMARKS.dovecote.x, y - LANDMARKS.dovecote.y) < 40) {
      hint = 'Stone Dovecote — Collect Dovecote Quill';
    } else if (isPointInBrook(x, y)) {
      hint = state.selectedSlot === 'rod'
        ? 'Willow Brook — Click to Cast Angling Line'
        : 'Willow Brook — Click to Refill Can (or equip Rod 4 to fish)';
    }
  }

  state.hoveredPlotId = hovered;
  if (hint) {
    contextHintEl.textContent = hint;
    contextHintEl.classList.remove('hidden');
  } else {
    contextHintEl.classList.add('hidden');
  }
});

canvas.addEventListener('click', (e) => {
  if (currentModal) return;
  if (state.fishing.active) {
    reelInFishing();
    return;
  }

  const { x, y } = screenToWorld(e.clientX, e.clientY);

  if (Math.hypot(x - LANDMARKS.cottageDoor.x, y - LANDMARKS.cottageDoor.y) < 42) {
    walkToAndAct(LANDMARKS.cottageDoor.x, LANDMARKS.cottageDoor.y + 12, () => openModal('pantry'));
    return;
  }

  if (Math.hypot(x - LANDMARKS.marketCart.x, y - LANDMARKS.marketCart.y) < 52) {
    walkToAndAct(LANDMARKS.marketCart.x + 42, LANDMARKS.marketCart.y + 16, () => openModal('market'));
    return;
  }

  if (Math.hypot(x - LANDMARKS.postbox.x, y - LANDMARKS.postbox.y) < 34) {
    walkToAndAct(LANDMARKS.postbox.x + 28, LANDMARKS.postbox.y + 14, () => openModal('postbox'));
    return;
  }

  if (Math.hypot(x - LANDMARKS.hedgerow.x, y - LANDMARKS.hedgerow.y) < 48) {
    walkToAndAct(LANDMARKS.hedgerow.x, LANDMARKS.hedgerow.y - 22, () => forageHedgerow());
    return;
  }

  if (state.upgrades.apple_orchard && Math.hypot(x - LANDMARKS.orchardTree.x, y - LANDMARKS.orchardTree.y) < 50) {
    walkToAndAct(LANDMARKS.orchardTree.x - 16, LANDMARKS.orchardTree.y + 16, () => harvestAppleTree());
    return;
  }

  if (state.upgrades.dovecote && Math.hypot(x - LANDMARKS.dovecote.x, y - LANDMARKS.dovecote.y) < 42) {
    walkToAndAct(LANDMARKS.dovecote.x, LANDMARKS.dovecote.y + 38, () => harvestDovecote());
    return;
  }

  for (const h of state.animals.hens) {
    if (Math.hypot(x - h.x, y - h.y) < 24) {
      walkToAndAct(h.x, h.y + 16, () => collectAnimal('hen', h));
      return;
    }
  }
  for (const s of state.animals.sheep) {
    if (s.unlocked && Math.hypot(x - s.x, y - s.y) < 28) {
      walkToAndAct(s.x, s.y + 18, () => collectAnimal('sheep', s));
      return;
    }
  }
  for (const hv of state.animals.hives) {
    if (hv.unlocked && Math.hypot(x - hv.x, y - (hv.y - 14)) < 28) {
      walkToAndAct(hv.x, hv.y + 14, () => collectAnimal('hive', hv));
      return;
    }
  }

  for (const plot of state.plots) {
    if (x >= plot.x && x <= plot.x + PLOT_SIZE && y >= plot.y && y <= plot.y + PLOT_SIZE) {
      const cx = plot.x + PLOT_SIZE / 2;
      const cy = plot.y + PLOT_SIZE / 2;
      walkToAndAct(cx, cy, () => interactWithPlot(plot));
      return;
    }
  }

  if (isPointInBrook(x, y)) {
    const bankX = state.player.x < 570 ? x - 44 : x + 44;
    if (state.selectedSlot === 'rod') {
      walkToAndAct(bankX, y, () => startFishing(x, y));
    } else {
      walkToAndAct(bankX, y, () => refillWater());
    }
    return;
  }

  state.player.target = { x: clamp(x, 30, WORLD_W - 30), y: clamp(y, 235, WORLD_H - 30), onArrive: null };
});

function walkToAndAct(tx, ty, onArrive) {
  const dist = Math.hypot(state.player.x - tx, state.player.y - ty);
  if (dist < 44) {
    onArrive();
  } else {
    state.player.target = { x: tx, y: ty, onArrive };
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// --- Top-level UI Button Bindings ---
document.getElementById('btn-market').onclick = () => openModal('market');
document.getElementById('btn-pantry').onclick = () => openModal('pantry');
document.getElementById('btn-almanac').onclick = () => openModal('almanac');
document.getElementById('btn-zoom').onclick = () => {
  zoomedIn = !zoomedIn;
  document.getElementById('btn-zoom').textContent = zoomedIn ? 'Full View' : 'Zoom';
};
document.getElementById('btn-sleep').onclick = () => advanceDay();
document.getElementById('modal-close').onclick = closeModal;
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

const audioBtn = document.getElementById('btn-audio');
audioBtn.onclick = () => {
  const on = audio.toggle();
  audioBtn.textContent = on ? '♪ On' : '♪ Off';
};

// --- Main Loop ---
let lastTime = performance.now();

function update(dt) {
  // Gentle ambient time-of-day drift
  if (!currentModal && state.timeOfDay < 0.94) {
    const prevLabel = getTimeLabel(state.timeOfDay);
    state.timeOfDay = Math.min(0.94, state.timeOfDay + dt * 0.0055);
    if (getTimeLabel(state.timeOfDay) !== prevLabel) {
      hudTime.textContent = getTimeLabel(state.timeOfDay);
    }
  }

  // Fishing mini-game timer
  if (state.fishing.active) {
    const f = state.fishing;
    if (!f.bite) {
      f.waitTimer -= dt;
      if (f.waitTimer <= 0) {
        f.bite = true;
        f.biteTimer = 2.6;
        audio.playChime(659.25, 0.12);
      }
    } else {
      f.biteTimer -= dt;
      if (f.biteTimer <= 0) {
        f.active = false;
        showToast('The fish slipped away!');
      }
    }
  }

  const p = state.player;
  const speed = 155;
  let dx = 0;
  let dy = 0;

  if (!currentModal && !state.fishing.active) {
    if (keys.has('w') || keys.has('arrowup')) dy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dy += 1;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
  }

  if (dx !== 0 || dy !== 0) {
    p.target = null;
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    tryMovePlayer(dx * speed * dt, dy * speed * dt);
    p.moving = true;
    if (dx !== 0) p.facingRight = dx > 0;
  } else if (p.target) {
    const tdx = p.target.x - p.x;
    const tdy = p.target.y - p.y;
    const dist = Math.hypot(tdx, tdy);
    if (dist < 10) {
      const cb = p.target.onArrive;
      p.target = null;
      p.moving = false;
      if (cb) cb();
    } else {
      const step = Math.min(dist, speed * dt);
      const vx = (tdx / dist) * step;
      const vy = (tdy / dist) * step;
      const crossingBrook =
        (p.x < 530 && p.target.x > 610) || (p.x > 610 && p.target.x < 530);
      if (crossingBrook && (p.y < 342 || p.y > 392)) {
        const bridgeY = 368;
        const bdy = bridgeY - p.y;
        tryMovePlayer(vx * 0.4, Math.sign(bdy) * step * 0.9);
      } else {
        tryMovePlayer(vx, vy);
      }
      p.moving = true;
      if (Math.abs(tdx) > 1) p.facingRight = tdx > 0;
    }
  } else {
    p.moving = false;
  }

  for (const h of state.animals.hens) {
    updateAnimal(h, dt, 38, 22);
  }
  for (const s of state.animals.sheep) {
    if (s.unlocked) updateAnimal(s, dt, 55, 16);
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 90 * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.floaters.length - 1; i >= 0; i--) {
    const fl = state.floaters[i];
    fl.y -= 24 * dt;
    fl.life -= dt;
    if (fl.life <= 0) state.floaters.splice(i, 1);
  }
}

function tryMovePlayer(dx, dy) {
  const p = state.player;
  const nx = clamp(p.x + dx, 28, WORLD_W - 28);
  const ny = clamp(p.y + dy, 232, WORLD_H - 24);
  if (!isPointInBrook(nx, p.y)) p.x = nx;
  if (!isPointInBrook(p.x, ny)) p.y = ny;
}

function updateAnimal(a, dt, radius, speed) {
  a.timer -= dt;
  if (a.timer <= 0) {
    if (a.vx !== 0 || a.vy !== 0) {
      a.vx = 0;
      a.vy = 0;
      a.timer = 1.6 + Math.random() * 2.5;
    } else {
      const ang = Math.random() * Math.PI * 2;
      const tx = a.homeX + Math.cos(ang) * radius * 0.7;
      const ty = a.homeY + Math.sin(ang) * radius * 0.5;
      const d = Math.hypot(tx - a.x, ty - a.y) || 1;
      a.vx = ((tx - a.x) / d) * speed;
      a.vy = ((ty - a.y) / d) * speed;
      a.timer = 0.8 + Math.random() * 1.2;
    }
  }
  const nx = a.x + a.vx * dt;
  const ny = a.y + a.vy * dt;
  if (!isPointInBrook(nx, ny)) {
    a.x = nx;
    a.y = ny;
  } else {
    a.vx = -a.vx;
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  update(dt);
  updateCamera(0.12);

  ctx.save();
  ctx.scale(view.dpr, view.dpr);
  ctx.fillStyle = '#F6F1E5';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

  ctx.translate(view.offsetX, view.offsetY);
  ctx.scale(view.scale, view.scale);
  renderWorld(ctx, state, now / 1000, view);
  ctx.restore();

  requestAnimationFrame(frame);
}

// --- Boot ---
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
updateHUD();
requestAnimationFrame(frame);
