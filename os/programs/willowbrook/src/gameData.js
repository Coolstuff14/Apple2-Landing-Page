export const SEASONS = ['Spring', 'Summer', 'Autumn'];

export const WEATHER_TYPES = [
  { id: 'fair', label: 'Fair & Mild', autoWater: false },
  { id: 'breezy', label: 'Breezy Clouds', autoWater: false },
  { id: 'misty', label: 'Morning Mist', autoWater: false },
  { id: 'drizzle', label: 'Soft English Drizzle', autoWater: true }
];

export const RANKS = [
  { minRep: 0, title: 'Cottager' },
  { minRep: 40, title: 'Yeoman' },
  { minRep: 100, title: 'Meadow Warden' },
  { minRep: 200, title: 'Master of Willowbrook' }
];

export function getRankTitle(rep) {
  let title = RANKS[0].title;
  for (const r of RANKS) {
    if (rep >= r.minRep) title = r.title;
  }
  return title;
}

export const CROPS = {
  turnip: {
    id: 'turnip',
    name: 'White Turnip',
    seedCost: 4,
    sellPrice: 10,
    daysToGrow: 2,
    desc: 'Crisp heritage root, quick to mature in damp loam.'
  },
  chamomile: {
    id: 'chamomile',
    name: 'Chamomile',
    seedCost: 6,
    sellPrice: 15,
    daysToGrow: 2,
    desc: 'Fragrant meadow blossoms prized for evening tea.'
  },
  strawberry: {
    id: 'strawberry',
    name: 'Strawberries',
    seedCost: 9,
    sellPrice: 24,
    daysToGrow: 3,
    desc: 'Sweet Cotswold berries for tarts and preserves.'
  },
  lavender: {
    id: 'lavender',
    name: 'English Lavender',
    seedCost: 10,
    sellPrice: 28,
    daysToGrow: 3,
    desc: 'Aromatic purple spikes beloved by honeybees.'
  },
  wheat: {
    id: 'wheat',
    name: 'Maris Wheat',
    seedCost: 7,
    sellPrice: 20,
    daysToGrow: 3,
    desc: 'Tall bearded grain milled for cottage loaves.'
  },
  rose: {
    id: 'rose',
    name: 'Heritage Rose',
    seedCost: 16,
    sellPrice: 44,
    daysToGrow: 4,
    desc: 'Prized English damask rose for rosewater & bouquets.'
  },
  saffron: {
    id: 'saffron',
    name: 'Saffron Crocus',
    seedCost: 22,
    sellPrice: 62,
    daysToGrow: 4,
    desc: 'Precious crimson threads prized by Manor bakers.'
  },
  orchid: {
    id: 'orchid',
    name: 'Glasshouse Orchid',
    seedCost: 30,
    sellPrice: 88,
    daysToGrow: 5,
    desc: 'Rare Victorian conservatory bloom of great renown.'
  }
};

export const ANIMAL_PRODUCTS = {
  egg: { id: 'egg', name: 'Speckled Egg', sellPrice: 12 },
  wool: { id: 'wool', name: 'Cotswold Fleece', sellPrice: 26 },
  honey: { id: 'honey', name: 'Wildflower Honey', sellPrice: 22 },
  feather: { id: 'feather', name: 'Dovecote Quill', sellPrice: 24 }
};

export const FISH_AND_FORAGE = {
  dace: { id: 'dace', name: 'Silver Dace', sellPrice: 14, desc: 'Quick silver minnow of the Willow Brook.' },
  perch: { id: 'perch', name: 'River Perch', sellPrice: 22, desc: 'Striped perch resting beneath the stone arch.' },
  trout: { id: 'trout', name: 'Brook Trout', sellPrice: 34, desc: 'Speckled Cotswold trout, prized at the Vicarage.' },
  apple: { id: 'apple', name: 'Russet Apple', sellPrice: 18, desc: 'Crisp, nutty orchard apple from the East Meadow.' },
  blackberry: { id: 'blackberry', name: 'Blackberries', sellPrice: 12, desc: 'Wild hedgerow bramble berries.' },
  shard: { id: 'shard', name: 'Transferware Shard', sellPrice: 40, desc: 'An antique red-and-cream pottery fragment from the brook.' }
};

export function getItemDef(key) {
  return CROPS[key] || ANIMAL_PRODUCTS[key] || FISH_AND_FORAGE[key] || { id: key, name: key, sellPrice: 10 };
}

export const PANTRY_RECIPES = [
  {
    id: 'chamomile_tea',
    name: 'Chamomile Tisane',
    desc: 'Steeped in a warm porcelain pot. Restores vigour or sells to travellers.',
    ingredients: { chamomile: 2 },
    sellPrice: 38,
    energy: 35
  },
  {
    id: 'berry_scone',
    name: 'Devonshire Berry Scone',
    desc: 'Flaky wheat scone with crushed strawberries.',
    ingredients: { wheat: 1, strawberry: 2 },
    sellPrice: 78,
    energy: 50
  },
  {
    id: 'apple_tart',
    name: 'Russet Apple & Bramble Tart',
    desc: 'Spiced orchard tart baked golden in the cottage hearth.',
    ingredients: { wheat: 1, apple: 1, blackberry: 1 },
    sellPrice: 66,
    energy: 55
  },
  {
    id: 'potted_trout',
    name: 'Potted Brook Trout',
    desc: 'Slow-baked trout with garden herbs in an earthenware ramekin.',
    ingredients: { trout: 1, chamomile: 1 },
    sellPrice: 72,
    energy: 65
  },
  {
    id: 'honey_lavender_cake',
    name: 'Lavender Honey Loaf',
    desc: 'Scented with garden lavender, speckled egg, and skep honey.',
    ingredients: { wheat: 1, lavender: 1, egg: 1, honey: 1 },
    sellPrice: 118,
    energy: 75
  },
  {
    id: 'rose_cordial',
    name: 'Rosewater Cordial',
    desc: 'Delicate cottage cordial bottled in etched glass.',
    ingredients: { rose: 1, honey: 1 },
    sellPrice: 82,
    energy: 45
  },
  {
    id: 'lavender_sachet',
    name: 'Spun Lavender Sachet',
    desc: 'Cotswold wool pouch filled with dried garden lavender.',
    ingredients: { wool: 1, lavender: 2 },
    sellPrice: 98,
    energy: 25
  },
  {
    id: 'orchard_cider',
    name: 'Spiced Orchard Cider',
    desc: 'Pressed russet apples fermented with wildflower honey.',
    ingredients: { apple: 2, honey: 1 },
    sellPrice: 74,
    energy: 60
  },
  {
    id: 'saffron_cake',
    name: 'Cornish Saffron Loaf',
    desc: 'Golden festive tea loaf studded with saffron & egg.',
    ingredients: { wheat: 1, saffron: 1, egg: 1 },
    sellPrice: 126,
    energy: 80
  }
];

export const UPGRADES = [
  {
    id: 'copper_can',
    name: 'Copper Watering Can',
    desc: 'Holds 16 measures of brook water instead of 8.',
    cost: 45
  },
  {
    id: 'east_meadow',
    name: 'East Meadow Plots',
    desc: 'Clear 9 fertile garden beds across the stone footbridge.',
    cost: 65
  },
  {
    id: 'apple_orchard',
    name: 'Russet Apple Tree',
    desc: 'Plant a heritage apple tree in the East Meadow (bears 2 apples every morning).',
    cost: 60
  },
  {
    id: 'glasshouse',
    name: 'Victorian Glasshouse',
    desc: 'Erect a wrought-iron conservatory with 3 heated beds.',
    cost: 95
  },
  {
    id: 'dovecote',
    name: 'Stone Dovecote',
    desc: 'House white doves in the West Croft (yields Dovecote Quills daily).',
    cost: 75
  },
  {
    id: 'second_hive',
    name: 'Second Straw Skep',
    desc: 'Add another honeybee skep beside the hedgerow.',
    cost: 55
  },
  {
    id: 'second_sheep',
    name: 'Cotswold Ewe',
    desc: 'Welcome a second woolly sheep to the pasture.',
    cost: 70
  },
  {
    id: 'silk_line',
    name: 'Silk Angling Line',
    desc: 'Higher chance of hooking Brook Trout and antique Transferware Shards.',
    cost: 50
  }
];

const ORDER_CUSTOMERS = [
  'The Vicarage',
  'Mrs. Higgins’ Bakery',
  'Willowbrook Apothecary',
  'The Manor Kitchen',
  'Stationmaster’s Tea Room',
  'Squire Finch'
];

export function generateDailyOrders(day, unlockedEast, hasOrchard) {
  const pool = ['turnip', 'chamomile', 'strawberry', 'wheat', 'lavender', 'blackberry'];
  if (day >= 2) pool.push('dace');
  if (day >= 3 || unlockedEast) pool.push('rose', 'perch');
  if (hasOrchard) pool.push('apple');

  const orders = [];
  for (let i = 0; i < 3; i++) {
    const c1 = pool[(day * 3 + i * 2) % pool.length];
    const c2 = pool[(day * 5 + i + 1) % pool.length];
    const req = {};
    req[c1] = 1 + ((day + i) % 2);
    if (c2 !== c1) {
      req[c2] = 1;
    } else {
      req[c1] += 1;
    }
    if (i === 2 && day >= 2) {
      const bonusPool = ['egg', 'honey', 'trout'];
      const b = bonusPool[(day + i) % bonusPool.length];
      req[b] = 1;
    }

    let baseValue = 0;
    for (const [k, qty] of Object.entries(req)) {
      const item = getItemDef(k);
      baseValue += (item ? item.sellPrice : 12) * qty;
    }

    orders.push({
      id: `ord_${day}_${i}`,
      customer: ORDER_CUSTOMERS[(day + i * 2) % ORDER_CUSTOMERS.length],
      requirements: req,
      reward: Math.round(baseValue * 1.45) + 10,
      rep: 10 + i * 5,
      fulfilled: false
    });
  }
  return orders;
}

export function generateDailyLetter(day) {
  const letters = [
    {
      from: 'Vicar Thomas',
      subject: 'A Warm Welcome to the Parish',
      body: 'The church bells sounded clear across the valley this morning. Do try casting an angling line into the Willow Brook—trout gather beneath the old stone arch.',
      giftText: '+2 Chamomile Seeds',
      gift: { seeds: { chamomile: 2 } }
    },
    {
      from: 'Mrs. Higgins',
      subject: 'Fresh Flour & Berry Tarts',
      body: 'My ovens are lit from dawn! If you gather wild blackberries from the hedgerow or harvest strawberries, the bakery will pay handsomely.',
      giftText: '+2 Strawberry Seeds',
      gift: { seeds: { strawberry: 2 } }
    },
    {
      from: 'Apothecary Clara',
      subject: 'Loam & Prize Blossoms',
      body: 'I am enclosing a small sack of rich garden compost. Spread it upon tilled soil before watering for prize-grade blooms.',
      giftText: '+2 Garden Compost',
      gift: { compost: 2 }
    },
    {
      from: 'Squire Finch',
      subject: 'Heirlooms in the Brook',
      body: 'Years ago a crate of red transferware porcelain slipped off the old bridge. Keep a keen eye when angling—you may hook a shard!',
      giftText: '+15s Purse',
      gift: { coins: 15 }
    },
    {
      from: 'The Stationmaster',
      subject: 'Autumn Tea Train',
      body: 'Travellers from London adore Cotswold lavender and honey loaves. Your croft is becoming quite the talk of the shire!',
      giftText: '+2 Lavender Seeds',
      gift: { seeds: { lavender: 2 } }
    }
  ];

  const template = letters[(day - 1) % letters.length];
  return {
    id: `letter_${day}`,
    day,
    ...template,
    claimed: false
  };
}
