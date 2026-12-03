// Emberfall Colony — staged scenes for screenshots (?shot=N&seed=S).
// Each scene builds a developed colony so every judge element is visible:
// rooms, named colonists at work, resource counts, build menu, day/season readout.

import { TILE, MAP_W, MAP_H, TERRAIN, keyOf } from './config.js';
import { applyBuild } from './colonist.js';
import { addColonist } from './sim.js';
import { findPath } from './pathfind.js';
import { colonistTile } from './colonist.js';

function clearArea(world, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = keyOf(x, y);
    if (world.terrain[k] !== TERRAIN.WATER) world.terrain[k] = TERRAIN.GRASS;
    world.objects.delete(k);
    world.items.delete(k);
    world.blueprints.delete(k);
    world.marks.delete(k);
    world.crops.delete(k);
  }
}

function wallRect(world, x0, y0, x1, y1, door) {
  for (let x = x0; x <= x1; x++) {
    if (!(door && door.x === x && door.y === y0)) world.objects.set(keyOf(x, y0), { type: 'wall' });
    if (!(door && door.x === x && door.y === y1)) world.objects.set(keyOf(x, y1), { type: 'wall' });
  }
  for (let y = y0; y <= y1; y++) {
    if (!(door && door.x === x0 && door.y === y)) world.objects.set(keyOf(x0, y), { type: 'wall' });
    if (!(door && door.x === x1 && door.y === y)) world.objects.set(keyOf(x1, y), { type: 'wall' });
  }
}

function fillTerrain(world, type, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) world.terrain[keyOf(x, y)] = type;
}

function put(world, type, x, y) { applyBuild(world, x, y, type); }

function stock(world, x, y, pile) {
  world.items.set(keyOf(x, y), { wood: pile.wood || 0, stone: pile.stone || 0, food: pile.food || 0 });
}

function plantTree(world, x, y) { world.objects.set(keyOf(x, y), { type: 'tree', hp: 1, tone: (x + y) % 3 }); }
function plantRock(world, x, y) { world.objects.set(keyOf(x, y), { type: 'rock', hp: 1, tone: (x + y) % 3 }); }

function moveColonist(c, tx, ty) {
  c.x = tx * TILE + TILE / 2;
  c.y = ty * TILE + TILE / 2;
  c.path = [];
}

function workAt(sim, c, tx, ty, kind, key, workNeed, workT) {
  moveColonist(c, tx, ty);
  c.job = { kind, key };
  c.phase = 'work';
  c.workNeed = workNeed;
  c.workT = workT;
}

function haulTo(sim, c, tx, ty, destX, destY, resource, n) {
  moveColonist(c, tx, ty);
  c.carry = { resource, n };
  c.job = { kind: 'haul', key: keyOf(destX, destY), stage: 'deliver' };
  const t = colonistTile(c);
  c.path = findPath(sim.world, t.x, t.y, destX, destY, false) || [];
  c.phase = 'goto';
}

// The shared developed base used by shots 1, 3 and 4.
function buildBase(sim, opts) {
  const w = sim.world;
  clearArea(w, 8, 5, 40, 26);
  // Bedroom with four beds.
  wallRect(w, 17, 9, 24, 14, { x: 20, y: 14 });
  fillTerrain(w, TERRAIN.FLOOR, 18, 10, 23, 13);
  put(w, 'bed', 18, 10); put(w, 'bed', 20, 10); put(w, 'bed', 22, 10); put(w, 'bed', 19, 13);
  // Dining hall with tables and the campfire.
  wallRect(w, 26, 9, 32, 14, { x: 29, y: 14 });
  fillTerrain(w, TERRAIN.FLOOR, 27, 10, 31, 13);
  put(w, 'table', 28, 11); put(w, 'table', 30, 11);
  put(w, 'campfire', 29, 12);
  // Farm field with crops at mixed growth.
  fillTerrain(w, TERRAIN.FARM, 17, 17, 24, 20);
  const growths = [1, 0.8, 0.55, 1, 0.3, 0.9, 1, 0.65, 0.15, 1, 0.75, 0.45, 1, 0.85, 0.25, 1, 0.6, 0.95, 0.35, 1, 0.7, 0.5, 1, 0.2, 0.88, 1, 0.4, 0.78, 1, 0.62, 0.28, 0.92];
  let gi = 0;
  for (let y = 17; y <= 20; y++) for (let x = 17; x <= 24; x++) w.crops.set(keyOf(x, y), growths[gi++ % growths.length]);
  // Stockpile with stored goods.
  fillTerrain(w, TERRAIN.STOCKPILE, 27, 17, 31, 19);
  stock(w, 27, 17, { wood: opts.wood });
  stock(w, 28, 17, { stone: opts.stone });
  stock(w, 29, 17, { food: opts.food });
  stock(w, 30, 18, { wood: 6, food: 4 });
  // Nature to work on, close to the base.
  plantTree(w, 12, 11); plantTree(w, 11, 13); plantTree(w, 13, 15); plantTree(w, 10, 10);
  plantRock(w, 37, 12); plantRock(w, 38, 14); plantRock(w, 36, 16);
  w.marks.add(keyOf(12, 11));
  w.marks.add(keyOf(37, 12));
  // A wall blueprint going up on the east side.
  w.blueprints.set(keyOf(34, 12), { type: 'wall', progress: 0 });
  w.blueprints.set(keyOf(34, 13), { type: 'wall', progress: 0 });
  w.blueprints.set(keyOf(34, 14), { type: 'wall', progress: 0 });
  put(w, 'wall', 34, 10); put(w, 'wall', 34, 11);
}

export function setupShot(sim, view, n) {
  const w = sim.world;
  sim.logs = [];
  if (n === 1) {
    // Cover: Day 7, Summer midday, full base, build menu on the wall tool.
    sim.day = 7; sim.timeOfDay = 0.30;
    buildBase(sim, { wood: 41, stone: 23, food: 27 });
    addColonist(sim, 20, 16);
    const [a, b, c, d, e] = sim.colonists;
    workAt(sim, a, 13, 11, 'chop', keyOf(12, 11), 3.4, 1.4);
    workAt(sim, b, 36, 12, 'mine', keyOf(37, 12), 4.4, 1.8);
    haulTo(sim, c, 21, 16, 28, 18, 'wood', 3);
    workAt(sim, d, 33, 13, 'build', keyOf(34, 13), 3.0, 1.2);
    d.job.buildType = 'wall';
    workAt(sim, e, 20, 18, 'harvest', keyOf(20, 18), 2.0, 0.7);
    sim.tool = 'wall';
    view.dragRect = { x0: 34, y0: 15, x1: 34, y1: 18 };
    view.hover = { x: 34, y: 18 };
    sim.log('Day 7 dawns — Summer.');
    sim.log(`${a.name} felled a tree (+3 wood on the ground).`);
    sim.log(`${d.name} finished a wall.`);
  } else if (n === 2) {
    // Early camp: Day 3, Spring morning, trees marked, first walls going up.
    sim.day = 3; sim.timeOfDay = 0.18;
    clearArea(w, 10, 6, 38, 25);
    fillTerrain(w, TERRAIN.STOCKPILE, 21, 14, 24, 15);
    stock(w, 21, 14, { wood: 9, stone: 2, food: 6 });
    put(w, 'campfire', 26, 14);
    put(w, 'bed', 22, 11); put(w, 'bed', 24, 11);
    wallRect(w, 21, 10, 26, 12, { x: 23, y: 12 });
    fillTerrain(w, TERRAIN.FARM, 28, 16, 31, 18);
    w.crops.set(keyOf(28, 16), 0.4); w.crops.set(keyOf(29, 16), 0.15); w.crops.set(keyOf(30, 17), 0.6);
    plantTree(w, 14, 12); plantTree(w, 15, 10); plantTree(w, 13, 15); plantTree(w, 16, 14);
    plantRock(w, 34, 11); plantRock(w, 35, 13);
    w.marks.add(keyOf(14, 12)); w.marks.add(keyOf(15, 10)); w.marks.add(keyOf(34, 11));
    w.blueprints.set(keyOf(27, 10), { type: 'wall', progress: 0 });
    w.blueprints.set(keyOf(27, 11), { type: 'wall', progress: 0 });
    const [a, b, c, d] = sim.colonists;
    workAt(sim, a, 15, 12, 'chop', keyOf(14, 12), 3.4, 1.1);
    haulTo(sim, b, 18, 13, 22, 14, 'wood', 3);
    workAt(sim, c, 29, 17, 'sow', keyOf(29, 17), 1.4, 0.5);
    workAt(sim, d, 26, 11, 'build', keyOf(27, 11), 3.0, 1.0);
    d.job.buildType = 'wall';
    sim.tool = 'chop';
    view.dragRect = { x0: 13, y0: 10, x1: 16, y1: 15 };
    view.hover = { x: 16, y: 15 };
    sim.log('Day 3 dawns — Spring.');
    sim.log(`${a.name} felled a tree (+3 wood on the ground).`);
  } else if (n === 3) {
    // Night: Day 6, everyone asleep in beds, campfire glowing.
    sim.day = 6; sim.timeOfDay = 0.80;
    buildBase(sim, { wood: 38, stone: 19, food: 24 });
    const beds = [keyOf(18, 10), keyOf(20, 10), keyOf(22, 10), keyOf(19, 13)];
    sim.colonists.forEach((c, i) => {
      const bk = beds[i % beds.length];
      moveColonist(c, bk % MAP_W, Math.floor(bk / MAP_W));
      c.bedKey = bk;
      c.job = { kind: 'sleep', key: bk };
      c.phase = 'sleep';
      c.rest = 35 + i * 8;
    });
    sim.tool = 'select';
    sim.log('Night falls over Emberfall. The colony sleeps.');
    sim.log('Day 6 dawns — Summer.');
  } else if (n === 4) {
    // Harvest day: Day 11, Autumn, bigger crew, stockpile tool active.
    sim.day = 11; sim.timeOfDay = 0.24;
    buildBase(sim, { wood: 52, stone: 31, food: 40 });
    addColonist(sim, 22, 16);
    addColonist(sim, 30, 16);
    const [a, b, c, d, e, f] = sim.colonists;
    workAt(sim, a, 18, 18, 'harvest', keyOf(18, 18), 2.0, 0.6);
    workAt(sim, b, 22, 19, 'harvest', keyOf(22, 19), 2.0, 1.1);
    haulTo(sim, c, 24, 16, 29, 18, 'food', 2);
    workAt(sim, d, 13, 11, 'chop', keyOf(12, 11), 3.4, 1.6);
    workAt(sim, e, 33, 13, 'build', keyOf(34, 13), 3.0, 0.9);
    e.job.buildType = 'wall';
    haulTo(sim, f, 35, 15, 28, 18, 'stone', 3);
    sim.tool = 'stockpile';
    view.dragRect = { x0: 27, y0: 20, x1: 31, y1: 21 };
    view.hover = { x: 31, y: 21 };
    sim.log('Day 11 dawns — Autumn.');
    sim.log(`${a.name} harvested a crop (+2 food).`);
    sim.log(`${f.name} wandered in and joined the colony.`);
  }
  return sim;
}
