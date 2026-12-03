// Emberfall Colony — shared constants: map size, tile kinds, buildable things, seasons.

export const TILE = 20;
export const MAP_W = 46;
export const MAP_H = 30;

export const TERRAIN = {
  GRASS: 0,
  WATER: 1,
  SAND: 2,
  FLOOR: 3,
  FARM: 4,
  STOCKPILE: 5,
};

// How long one in-game day lasts at speed 1, in seconds.
export const DAY_SECONDS = 100;
export const DAYS_PER_SEASON = 4;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
// Crop growth multiplier per season; winter crops do not grow.
export const SEASON_GROWTH = [1.0, 1.4, 0.8, 0.0];

export const MAX_COLONISTS = 8;

// Everything the build menu offers. cost is paid from the stockpile when placed.
export const BUILDINGS = {
  wall:      { name: 'Wall',        key: 'W', cost: { wood: 2 },            drag: true,  hint: 'Drag to raise a row of wooden walls. Leave a gap for a doorway.' },
  floor:     { name: 'Floor',       key: 'F', cost: { wood: 1 },            drag: true,  hint: 'Drag to lay plank floors inside your rooms.' },
  bed:       { name: 'Bed',         key: 'B', cost: { wood: 5 },            drag: false, hint: 'A bed lets one colonist sleep well and recover rest fast.' },
  table:     { name: 'Table',       key: 'T', cost: { wood: 4 },            drag: false, hint: 'Colonists eat at a table when one is free.' },
  campfire:  { name: 'Campfire',    key: 'C', cost: { wood: 3, stone: 2 },  drag: false, hint: 'A warm gathering spot. Idle colonists linger here.' },
  farm:      { name: 'Farm plot',   key: 'G', cost: { wood: 1 },            drag: true,  hint: 'Drag to till soil. Colonists sow and harvest automatically.' },
  stockpile: { name: 'Stockpile',   key: 'Z', cost: {},                     drag: true,  hint: 'Drag a zone where colonists haul wood, stone and food.' },
};

export const TOOLS = {
  select: { name: 'Select', key: 'Q', hint: 'Select tool: click a colonist to inspect, click a tree or rock to mark it for chopping or mining.' },
  chop:   { name: 'Chop trees', key: 'X', hint: 'Drag over trees to mark them for chopping. Each tree drops wood.' },
  mine:   { name: 'Mine rocks', key: 'M', hint: 'Drag over rocks to mark them for mining. Each rock drops stone.' },
  erase:  { name: 'Cancel', key: 'E', hint: 'Click or drag to cancel blueprints, marks and zones.' },
};

export const COLONIST_NAMES = [
  'Mara', 'Tobin', 'Ines', 'Juno', 'Rurik', 'Sela', 'Bram', 'Odette',
  'Felix', 'Wren', 'Caspar', 'Lioba', 'Hagen', 'Mira', 'Otto', 'Freya',
];

export const COLONIST_COLORS = [
  '#d95d39', '#3f7fbf', '#7fb069', '#e8a33d',
  '#9b5de5', '#ef476f', '#06d6a0', '#f4d35e',
];

export const RESOURCE_LABEL = { wood: 'Wood', stone: 'Stone', food: 'Food' };

export function keyOf(x, y) { return y * MAP_W + x; }
export function inBounds(x, y) { return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H; }
export function costText(cost) {
  const parts = Object.entries(cost).filter(([, n]) => n > 0).map(([r, n]) => `${n} ${r}`);
  return parts.length ? parts.join(' + ') : 'free';
}
