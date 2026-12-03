// Emberfall Colony — the simulation: clock, seasons, crops, arrivals and player orders.

import {
  MAP_W, MAP_H, TERRAIN, DAY_SECONDS, DAYS_PER_SEASON, SEASONS, SEASON_GROWTH,
  BUILDINGS, COLONIST_NAMES, COLONIST_COLORS, MAX_COLONISTS, keyOf, inBounds,
} from './config.js';
import { makeWorld, terrainAt, objectAt, storedResources, spendFromStockpile } from './world.js';
import { makeColonist, updateColonist, applyBuild } from './colonist.js';
import { rngInt, rngPick } from './rng.js';

export function seasonOf(day) {
  return Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length;
}

export function dayPhase(timeOfDay) {
  if (timeOfDay < 0.06) return 'Dawn';
  if (timeOfDay < 0.28) return 'Morning';
  if (timeOfDay < 0.42) return 'Midday';
  if (timeOfDay < 0.56) return 'Afternoon';
  if (timeOfDay < 0.68) return 'Dusk';
  return 'Night';
}

export function makeSim(rng) {
  const sim = {
    world: makeWorld(rng),
    colonists: [],
    day: 1,
    timeOfDay: 0.08,
    speed: 1,
    paused: false,
    logs: [],
    tool: 'select',
    selected: null,
    rng,
    nextArrivalDay: 3,
    usedNames: new Set(),
    log(msg) {
      this.logs.unshift(msg);
      if (this.logs.length > 40) this.logs.pop();
    },
  };
  // Starting camp: a small stockpile with supplies and four colonists.
  const cx = Math.floor(MAP_W / 2), cy = Math.floor(MAP_H / 2);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 1; dx++) {
    const x = cx + dx, y = cy + dy;
    sim.world.terrain[keyOf(x, y)] = TERRAIN.STOCKPILE;
    sim.world.objects.delete(keyOf(x, y));
  }
  sim.world.items.set(keyOf(cx - 1, cy), { wood: 12, stone: 4, food: 8 });
  sim.world.objects.set(keyOf(cx + 2, cy), { type: 'campfire' });
  for (let i = 0; i < 4; i++) addColonist(sim, cx + i - 1, cy + 3);
  sim.log('Four colonists make landfall at Emberfall. Build beds, a farm and walls before winter.');
  return sim;
}

export function addColonist(sim, tx, ty) {
  const free = COLONIST_NAMES.filter(n => !sim.usedNames.has(n));
  const name = free.length ? rngPick(sim.rng, free) : `Colonist ${sim.colonists.length + 1}`;
  sim.usedNames.add(name);
  const color = COLONIST_COLORS[sim.colonists.length % COLONIST_COLORS.length];
  const c = makeColonist(name, color, tx, ty);
  sim.colonists.push(c);
  return c;
}

export function resources(sim) {
  return storedResources(sim.world);
}

export function canAfford(sim, cost) {
  const have = resources(sim);
  return Object.entries(cost).every(([r, n]) => have[r] >= n);
}

function payCost(sim, cost) {
  for (const [r, n] of Object.entries(cost)) {
    if (n > 0) spendFromStockpile(sim.world, r, n);
  }
}

// Place one blueprint (or instant zone) at a tile. Returns true when placed.
export function placeBuild(sim, type, x, y) {
  const world = sim.world;
  if (!inBounds(x, y)) return false;
  const k = keyOf(x, y);
  const def = BUILDINGS[type];
  if (!def) return false;
  if (world.terrain[k] === TERRAIN.WATER) return false;
  const obj = world.objects.get(k);
  if (obj) return false;
  if (world.blueprints.has(k)) return false;
  if (!canAfford(sim, def.cost)) {
    sim.log(`Not enough resources for a ${def.name.toLowerCase()}.`);
    return false;
  }
  payCost(sim, def.cost);
  // Zones and floors are instant; furniture and walls need a builder.
  if (type === 'stockpile' || type === 'floor' || type === 'farm') {
    applyBuild(world, x, y, type);
    world.marks.delete(k);
    return true;
  }
  world.blueprints.set(k, { type, progress: 0 });
  return true;
}

export function designate(sim, x, y, on = true) {
  const world = sim.world;
  if (!inBounds(x, y)) return;
  const k = keyOf(x, y);
  const obj = world.objects.get(k);
  if (!obj || (obj.type !== 'tree' && obj.type !== 'rock')) return;
  if (on) world.marks.add(k); else world.marks.delete(k);
}

export function eraseAt(sim, x, y) {
  const world = sim.world;
  if (!inBounds(x, y)) return;
  const k = keyOf(x, y);
  if (world.blueprints.has(k)) {
    const bp = world.blueprints.get(k);
    // Refund the materials.
    const def = BUILDINGS[bp.type];
    const sp = world.items.get(k) || { wood: 0, stone: 0, food: 0 };
    for (const [r, n] of Object.entries(def.cost)) sp[r] += n;
    world.items.set(k, sp);
    world.blueprints.delete(k);
    return;
  }
  if (world.marks.has(k)) { world.marks.delete(k); return; }
  if (world.terrain[k] === TERRAIN.STOCKPILE || world.terrain[k] === TERRAIN.FARM || world.terrain[k] === TERRAIN.FLOOR) {
    world.terrain[k] = TERRAIN.GRASS;
    world.crops.delete(k);
  }
}

function growCrops(sim, dt) {
  const rate = SEASON_GROWTH[seasonOf(sim.day)];
  if (rate <= 0) return;
  for (const [k, g] of sim.world.crops) {
    sim.world.crops.set(k, Math.min(1, g + dt * rate / 55));
  }
}

function advanceClock(sim, dt) {
  sim.timeOfDay += dt / DAY_SECONDS;
  while (sim.timeOfDay >= 1) {
    sim.timeOfDay -= 1;
    sim.day++;
    const season = SEASONS[seasonOf(sim.day)];
    sim.log(`Day ${sim.day} dawns — ${season}.`);
    if (season === 'Winter') sim.log('Winter is here: crops stop growing. Live off your stores.');
    // A wanderer joins when the colony has food to spare.
    if (sim.day >= sim.nextArrivalDay && sim.colonists.length < MAX_COLONISTS) {
      if (resources(sim).food >= 6) {
        const c = addColonist(sim, 2, Math.floor(MAP_H / 2));
        sim.log(`${c.name} wandered in and joined the colony.`);
        sim.nextArrivalDay = sim.day + rngInt(sim.rng, 2, 4);
      } else {
        sim.nextArrivalDay = sim.day + 1;
      }
    }
  }
}

export function updateSim(sim, dtReal) {
  if (sim.paused) return;
  const dt = dtReal * sim.speed;
  advanceClock(sim, dt);
  growCrops(sim, dt);
  for (const c of [...sim.colonists]) {
    updateColonist(sim, c, dt);
    if (c.health <= 0) {
      sim.colonists = sim.colonists.filter(o => o !== c);
      sim.log(`${c.name} has died of hunger. The colony mourns.`);
      if (sim.selected === c) sim.selected = null;
    }
  }
}
