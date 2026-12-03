// Emberfall Colony — the map: terrain generation and everything that stands on it.

import { MAP_W, MAP_H, TERRAIN, keyOf, inBounds } from './config.js';
import { rngInt, rngChance } from './rng.js';

export function makeWorld(rng) {
  const world = {
    terrain: new Uint8Array(MAP_W * MAP_H),
    grassTone: new Uint8Array(MAP_W * MAP_H),
    objects: new Map(),      // key -> {type, ...} tree, rock, wall, bed, table, campfire
    items: new Map(),        // key -> {wood, stone, food} loose piles on the ground
    blueprints: new Map(),   // key -> {type, progress, need}
    marks: new Set(),        // keys designated for chop/mine
    crops: new Map(),        // key -> growth 0..1 (only on FARM terrain)
    waterSeed: rngInt(rng, 1, 9999),
  };
  generateTerrain(world, rng);
  scatterNature(world, rng);
  return world;
}

function generateTerrain(world, rng) {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      world.terrain[keyOf(x, y)] = TERRAIN.GRASS;
      world.grassTone[keyOf(x, y)] = rngInt(rng, 0, 3);
    }
  }
  // A lake in one corner with a sandy shore.
  const lakeX = rngInt(rng, 2, 8);
  const lakeY = rngInt(rng, MAP_H - 9, MAP_H - 4);
  const lakeR = rngInt(rng, 3, 5);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const d = Math.hypot(x - lakeX, y - lakeY) + rng() * 1.4;
      if (d < lakeR) world.terrain[keyOf(x, y)] = TERRAIN.WATER;
      else if (d < lakeR + 1.3) world.terrain[keyOf(x, y)] = TERRAIN.SAND;
    }
  }
}

function scatterNature(world, rng) {
  // Forest patches and rock outcrops, kept away from the central clearing.
  const cx = MAP_W / 2, cy = MAP_H / 2;
  for (let i = 0; i < 46; i++) {
    const px = rngInt(rng, 1, MAP_W - 2), py = rngInt(rng, 1, MAP_H - 2);
    if (Math.hypot(px - cx, py - cy) < 7) continue;
    const patch = rngInt(rng, 2, 6);
    for (let j = 0; j < patch; j++) {
      const x = px + rngInt(rng, -2, 2), y = py + rngInt(rng, -2, 2);
      if (!inBounds(x, y)) continue;
      const k = keyOf(x, y);
      if (world.terrain[k] !== TERRAIN.GRASS || world.objects.has(k)) continue;
      world.objects.set(k, { type: 'tree', hp: 1, tone: rngInt(rng, 0, 2) });
    }
  }
  for (let i = 0; i < 16; i++) {
    const px = rngInt(rng, 1, MAP_W - 2), py = rngInt(rng, 1, MAP_H - 2);
    if (Math.hypot(px - cx, py - cy) < 8) continue;
    const patch = rngInt(rng, 1, 4);
    for (let j = 0; j < patch; j++) {
      const x = px + rngInt(rng, -1, 1), y = py + rngInt(rng, -1, 1);
      if (!inBounds(x, y)) continue;
      const k = keyOf(x, y);
      if (world.terrain[k] !== TERRAIN.GRASS || world.objects.has(k)) continue;
      world.objects.set(k, { type: 'rock', hp: 1, tone: rngInt(rng, 0, 2) });
    }
  }
}

export function terrainAt(world, x, y) {
  return inBounds(x, y) ? world.terrain[keyOf(x, y)] : TERRAIN.WATER;
}

export function objectAt(world, x, y) {
  return inBounds(x, y) ? world.objects.get(keyOf(x, y)) : undefined;
}

// Can a colonist stand on this tile?
export function isWalkable(world, x, y) {
  if (!inBounds(x, y)) return false;
  const t = world.terrain[keyOf(x, y)];
  if (t === TERRAIN.WATER) return false;
  const obj = world.objects.get(keyOf(x, y));
  if (obj && (obj.type === 'wall' || obj.type === 'tree' || obj.type === 'rock' || obj.type === 'campfire')) return false;
  return true;
}

export function dropItem(world, x, y, resource, n) {
  const k = keyOf(x, y);
  const pile = world.items.get(k) || { wood: 0, stone: 0, food: 0 };
  pile[resource] += n;
  world.items.set(k, pile);
}

export function pileAt(world, x, y) {
  return world.items.get(keyOf(x, y));
}

export function pileTotal(pile) {
  return pile ? pile.wood + pile.stone + pile.food : 0;
}

export function takeFromPile(world, x, y, capacity) {
  const k = keyOf(x, y);
  const pile = world.items.get(k);
  if (!pile) return null;
  for (const r of ['wood', 'stone', 'food']) {
    if (pile[r] > 0) {
      const n = Math.min(capacity, pile[r]);
      pile[r] -= n;
      if (pileTotal(pile) === 0) world.items.delete(k);
      return { resource: r, n };
    }
  }
  return null;
}

export function isStockpile(world, x, y) {
  return terrainAt(world, x, y) === TERRAIN.STOCKPILE;
}

export function nearestStockpileTile(world, fromX, fromY) {
  let best = null, bestD = Infinity;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (world.terrain[keyOf(x, y)] !== TERRAIN.STOCKPILE) continue;
      const d = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

export function stockpileTiles(world) {
  const out = [];
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++)
      if (world.terrain[keyOf(x, y)] === TERRAIN.STOCKPILE) out.push({ x, y });
  return out;
}

// Count everything stored on stockpile tiles — that is the colony's usable store.
export function storedResources(world) {
  const total = { wood: 0, stone: 0, food: 0 };
  for (const [k, pile] of world.items) {
    if (world.terrain[k] === TERRAIN.STOCKPILE) {
      total.wood += pile.wood; total.stone += pile.stone; total.food += pile.food;
    }
  }
  return total;
}

export function spendFromStockpile(world, resource, n) {
  let left = n;
  for (const [k, pile] of world.items) {
    if (left <= 0) break;
    if (world.terrain[k] !== TERRAIN.STOCKPILE) continue;
    const take = Math.min(left, pile[resource]);
    pile[resource] -= take;
    left -= take;
    if (pileTotal(pile) === 0) world.items.delete(k);
  }
  return left === 0;
}
