// Emberfall Colony — colonists: needs (food, rest), job choice, movement and work.

import { TILE, MAP_W, MAP_H, TERRAIN, keyOf } from './config.js';
import { findPath } from './pathfind.js';
import {
  terrainAt, objectAt, isWalkable, dropItem, pileAt, pileTotal, takeFromPile,
  isStockpile, nearestStockpileTile, storedResources, spendFromStockpile,
} from './world.js';

const WALK_SPEED = 58;          // pixels per second
const CARRY_CAP = 5;
const WORK_TIME = { chop: 3.4, mine: 4.4, build: 3.0, sow: 1.4, harvest: 2.0, eat: 2.2 };

export function makeColonist(name, color, tx, ty) {
  return {
    name, color,
    x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2,
    path: [], job: null, phase: 'idle',
    workT: 0, workNeed: 0,
    hunger: 85, rest: 90, health: 100,
    carry: null, bob: 0, facing: 1,
    bedKey: null, thinkT: Math.random() * 0.5,
  };
}

export function colonistTile(c) {
  return { x: Math.floor(c.x / TILE), y: Math.floor(c.y / TILE) };
}

export function jobLabel(c) {
  if (!c.job) return c.phase === 'sleep' ? 'Sleeping' : 'Idle';
  switch (c.job.kind) {
    case 'chop': return 'Chopping tree';
    case 'mine': return 'Mining rock';
    case 'haul': return c.carry ? `Hauling ${c.carry.resource}` : 'Fetching items';
    case 'build': return `Building ${c.job.buildType}`;
    case 'sow': return 'Sowing crops';
    case 'harvest': return 'Harvesting';
    case 'eat': return 'Eating';
    case 'sleep': return 'Sleeping';
    default: return 'Working';
  }
}

function claimedByOthers(sim, self, kind, key) {
  return sim.colonists.some(o => o !== self && o.job && o.job.kind === kind && o.job.key === key);
}

function sendTo(sim, c, tx, ty, adjacent) {
  const t = colonistTile(c);
  const path = findPath(sim.world, t.x, t.y, tx, ty, adjacent);
  if (!path) return false;
  c.path = path;
  c.phase = 'goto';
  return true;
}

function nearestOf(sim, c, candidates) {
  const t = colonistTile(c);
  let best = null, bestD = Infinity;
  for (const cand of candidates) {
    const d = Math.abs(cand.x - t.x) + Math.abs(cand.y - t.y);
    if (d < bestD) { bestD = d; best = cand; }
  }
  return best;
}

function freeBed(sim, c) {
  const beds = [];
  for (const [k, obj] of sim.world.objects) {
    if (obj.type !== 'bed') continue;
    const taken = sim.colonists.some(o => o !== c && o.bedKey === k);
    if (!taken) beds.push({ x: k % MAP_W, y: Math.floor(k / MAP_W), key: k });
  }
  return nearestOf(sim, c, beds);
}

function chooseJob(sim, c) {
  const world = sim.world;
  const t = colonistTile(c);
  const isNight = sim.timeOfDay > 0.56;

  // Eat when hungry and there is food in store.
  if (c.hunger < 32 && storedResources(world).food > 0) {
    const sp = nearestStockpileTile(world, t.x, t.y);
    if (sp && sendTo(sim, c, sp.x, sp.y, false)) { c.job = { kind: 'eat', key: keyOf(sp.x, sp.y) }; return; }
  }
  // Sleep when tired, or at night when not fully rested.
  if (c.rest < 16 || (isNight && c.rest < 55)) {
    const bed = freeBed(sim, c);
    if (bed && sendTo(sim, c, bed.x, bed.y, false)) {
      c.bedKey = bed.key;
      c.job = { kind: 'sleep', key: bed.key };
      return;
    }
    c.job = { kind: 'sleep', key: keyOf(t.x, t.y) };
    c.phase = 'sleep';
    c.path = [];
    return;
  }
  c.bedKey = null;

  // Build blueprints.
  const blueprints = [];
  for (const [k, bp] of world.blueprints) {
    if (claimedByOthers(sim, c, 'build', k)) continue;
    blueprints.push({ x: k % MAP_W, y: Math.floor(k / MAP_W), key: k, buildType: bp.type });
  }
  const bp = nearestOf(sim, c, blueprints);
  if (bp) {
    const onTile = bp.buildType === 'floor' || bp.buildType === 'farm' || bp.buildType === 'stockpile';
    if (sendTo(sim, c, bp.x, bp.y, !onTile)) { c.job = { kind: 'build', key: bp.key, buildType: bp.buildType }; return; }
  }

  // Haul loose piles to the stockpile.
  const piles = [];
  for (const [k, pile] of world.items) {
    if (world.terrain[k] === TERRAIN.STOCKPILE) continue;
    if (pileTotal(pile) === 0) continue;
    if (claimedByOthers(sim, c, 'haul', k)) continue;
    piles.push({ x: k % MAP_W, y: Math.floor(k / MAP_W), key: k });
  }
  const pile = nearestOf(sim, c, piles);
  if (pile && nearestStockpileTile(world, t.x, t.y)) {
    if (sendTo(sim, c, pile.x, pile.y, false)) { c.job = { kind: 'haul', key: pile.key, stage: 'pickup' }; return; }
  }

  // Harvest ripe crops, then sow empty farm plots.
  const ripe = [], empty = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (world.terrain[keyOf(x, y)] !== TERRAIN.FARM) continue;
    const g = world.crops.get(keyOf(x, y));
    if (g === undefined) { if (!claimedByOthers(sim, c, 'sow', keyOf(x, y))) empty.push({ x, y, key: keyOf(x, y) }); }
    else if (g >= 1 && !claimedByOthers(sim, c, 'harvest', keyOf(x, y))) ripe.push({ x, y, key: keyOf(x, y) });
  }
  const hv = nearestOf(sim, c, ripe);
  if (hv && sendTo(sim, c, hv.x, hv.y, false)) { c.job = { kind: 'harvest', key: hv.key }; return; }
  const sw = nearestOf(sim, c, empty);
  if (sw && sendTo(sim, c, sw.x, sw.y, false)) { c.job = { kind: 'sow', key: sw.key }; return; }

  // Chop and mine designated nature.
  const trees = [], rocks = [];
  for (const k of world.marks) {
    const obj = world.objects.get(k);
    if (!obj) continue;
    if (obj.type === 'tree' && !claimedByOthers(sim, c, 'chop', k)) trees.push({ x: k % MAP_W, y: Math.floor(k / MAP_W), key: k });
    if (obj.type === 'rock' && !claimedByOthers(sim, c, 'mine', k)) rocks.push({ x: k % MAP_W, y: Math.floor(k / MAP_W), key: k });
  }
  const tree = nearestOf(sim, c, trees);
  if (tree && sendTo(sim, c, tree.x, tree.y, true)) { c.job = { kind: 'chop', key: tree.key }; return; }
  const rock = nearestOf(sim, c, rocks);
  if (rock && sendTo(sim, c, rock.x, rock.y, true)) { c.job = { kind: 'mine', key: rock.key }; return; }

  // Nothing to do: drift toward the campfire or the middle of camp.
  c.job = null;
  c.phase = 'idle';
  const fire = nearestCampfire(sim, c);
  const dest = fire || { x: Math.floor(MAP_W / 2) + (c.name.length % 3) - 1, y: Math.floor(MAP_H / 2) };
  sendTo(sim, c, dest.x, dest.y, fire != null);
  c.phase = c.path.length ? 'goto' : 'idle';
}

function nearestCampfire(sim, c) {
  const fires = [];
  for (const [k, obj] of sim.world.objects) {
    if (obj.type === 'campfire') fires.push({ x: k % MAP_W, y: Math.floor(k / MAP_W) });
  }
  return nearestOf(sim, c, fires);
}

function startWork(c, need) {
  c.phase = 'work';
  c.workT = 0;
  c.workNeed = need;
}

function finishWork(sim, c) {
  const world = sim.world;
  const job = c.job;
  if (!job) { c.phase = 'idle'; return; }
  const x = job.key % MAP_W, y = Math.floor(job.key / MAP_W);
  switch (job.kind) {
    case 'chop': {
      world.objects.delete(job.key);
      world.marks.delete(job.key);
      dropItem(world, x, y, 'wood', 3);
      sim.log(`${c.name} felled a tree (+3 wood on the ground).`);
      break;
    }
    case 'mine': {
      world.objects.delete(job.key);
      world.marks.delete(job.key);
      dropItem(world, x, y, 'stone', 3);
      sim.log(`${c.name} broke up a rock (+3 stone on the ground).`);
      break;
    }
    case 'build': {
      const bp = world.blueprints.get(job.key);
      if (bp) {
        world.blueprints.delete(job.key);
        applyBuild(world, x, y, bp.type);
        sim.log(`${c.name} finished a ${bp.type}.`);
      }
      break;
    }
    case 'sow': {
      world.crops.set(job.key, 0.02);
      break;
    }
    case 'harvest': {
      world.crops.delete(job.key);
      dropItem(world, x, y, 'food', 2);
      sim.log(`${c.name} harvested a crop (+2 food).`);
      break;
    }
    case 'eat': {
      if (spendFromStockpile(world, 'food', 1)) c.hunger = 100;
      break;
    }
    default: break;
  }
  c.job = null;
  c.phase = 'idle';
  c.thinkT = 0;
}

export function applyBuild(world, x, y, type) {
  const k = keyOf(x, y);
  if (type === 'wall' || type === 'bed' || type === 'table' || type === 'campfire') {
    world.objects.set(k, { type });
    world.crops.delete(k);
  } else if (type === 'floor') {
    world.terrain[k] = TERRAIN.FLOOR;
    world.crops.delete(k);
  } else if (type === 'farm') {
    world.terrain[k] = TERRAIN.FARM;
  } else if (type === 'stockpile') {
    world.terrain[k] = TERRAIN.STOCKPILE;
    world.crops.delete(k);
  }
}

function updateHaul(sim, c) {
  const world = sim.world;
  const job = c.job;
  const x = job.key % MAP_W, y = Math.floor(job.key / MAP_W);
  if (job.stage === 'pickup') {
    const got = takeFromPile(world, x, y, CARRY_CAP);
    if (!got) { c.job = null; c.phase = 'idle'; return; }
    c.carry = got;
    const t = colonistTile(c);
    const sp = nearestStockpileTile(world, t.x, t.y);
    if (!sp) { // nowhere to store: put it back down
      dropItem(world, x, y, got.resource, got.n);
      c.carry = null; c.job = null; c.phase = 'idle';
      return;
    }
    job.stage = 'deliver';
    job.key = keyOf(sp.x, sp.y);
    if (!sendTo(sim, c, sp.x, sp.y, false)) {
      dropItem(world, x, y, got.resource, got.n);
      c.carry = null; c.job = null; c.phase = 'idle';
    }
  } else {
    if (c.carry) {
      dropItem(world, x, y, c.carry.resource, c.carry.n);
      c.carry = null;
    }
    c.job = null;
    c.phase = 'idle';
    c.thinkT = 0;
  }
}

export function updateColonist(sim, c, dt) {
  // Needs drain over time.
  c.hunger = Math.max(0, c.hunger - dt * (100 / 150));
  if (c.phase !== 'sleep') c.rest = Math.max(0, c.rest - dt * (100 / 130));
  if (c.hunger <= 0) c.health = Math.max(0, c.health - dt * 1.2);
  else c.health = Math.min(100, c.health + dt * 0.4);

  if (c.phase === 'sleep') {
    const inBed = c.bedKey != null;
    c.rest = Math.min(100, c.rest + dt * (inBed ? 7 : 3.5));
    if (c.rest >= 98 || (sim.timeOfDay < 0.5 && c.rest > 60)) {
      c.phase = 'idle';
      c.job = null;
      c.bedKey = null;
      c.thinkT = 0;
    }
    return;
  }

  if (c.phase === 'goto') {
    if (!c.path.length) {
      arrive(sim, c);
      return;
    }
    const next = c.path[0];
    if (!isWalkable(sim.world, next.x, next.y)) {
      // The way was blocked (a wall went up): repath or give up the job.
      const job = c.job;
      c.path = [];
      if (job && job.kind !== 'haul') {
        const tx = job.key % MAP_W, ty = Math.floor(job.key / MAP_W);
        const adj = job.kind === 'chop' || job.kind === 'mine' || job.kind === 'build';
        if (!sendTo(sim, c, tx, ty, adj)) { c.job = null; c.phase = 'idle'; }
      } else if (!job) {
        c.phase = 'idle';
      } else {
        c.job = null; c.phase = 'idle';
      }
      return;
    }
    const px = next.x * TILE + TILE / 2, py = next.y * TILE + TILE / 2;
    const dx = px - c.x, dy = py - c.y;
    const dist = Math.hypot(dx, dy);
    const step = WALK_SPEED * dt;
    if (dist <= step) {
      c.x = px; c.y = py;
      c.path.shift();
      if (!c.path.length) arrive(sim, c);
    } else {
      c.x += (dx / dist) * step;
      c.y += (dy / dist) * step;
      c.facing = dx < 0 ? -1 : 1;
      c.bob += dt * 10;
    }
    return;
  }

  if (c.phase === 'work') {
    c.workT += dt;
    c.bob += dt * 6;
    if (c.workT >= c.workNeed) finishWork(sim, c);
    return;
  }

  // Idle: think about a new job a few times a second.
  c.thinkT -= dt;
  if (c.thinkT <= 0) {
    c.thinkT = 0.4;
    chooseJob(sim, c);
  }
}

function arrive(sim, c) {
  const job = c.job;
  if (!job) { c.phase = 'idle'; return; }
  switch (job.kind) {
    case 'chop': startWork(c, WORK_TIME.chop); break;
    case 'mine': startWork(c, WORK_TIME.mine); break;
    case 'build': startWork(c, WORK_TIME.build); break;
    case 'sow': startWork(c, WORK_TIME.sow); break;
    case 'harvest': startWork(c, WORK_TIME.harvest); break;
    case 'eat': startWork(c, WORK_TIME.eat); break;
    case 'sleep': c.phase = 'sleep'; break;
    case 'haul': updateHaul(sim, c); break;
    default: c.phase = 'idle'; break;
  }
}
