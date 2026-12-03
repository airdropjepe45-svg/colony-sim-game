// Emberfall Colony — A* pathfinding over the tile grid.

import { MAP_W, MAP_H, keyOf } from './config.js';
import { isWalkable } from './world.js';

// Returns a list of {x, y} steps from (sx, sy) to (tx, ty), or null when unreachable.
// With adjacent=true the path ends next to the target instead of on it (for work targets
// like trees and rocks that colonists cannot stand on).
export function findPath(world, sx, sy, tx, ty, adjacent = false) {
  if (sx === tx && sy === ty) return [];
  const goalOk = (x, y) => adjacent
    ? Math.abs(x - tx) + Math.abs(y - ty) === 1
    : x === tx && y === ty;
  if (goalOk(sx, sy)) return [];

  const open = [{ x: sx, y: sy, g: 0, f: 0 }];
  const came = new Map();
  const gScore = new Map([[keyOf(sx, sy), 0]]);
  const closed = new Set();
  const h = (x, y) => Math.abs(x - tx) + Math.abs(y - ty);

  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    const ck = keyOf(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (goalOk(cur.x, cur.y)) {
      const path = [];
      let k = ck, node = cur;
      while (came.has(k)) {
        path.unshift({ x: node.x, y: node.y });
        node = came.get(k);
        k = keyOf(node.x, node.y);
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (!isWalkable(world, nx, ny)) continue;
      const nk = keyOf(nx, ny);
      const g = cur.g + 1;
      if (g < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, g);
        came.set(nk, cur);
        open.push({ x: nx, y: ny, g, f: g + h(nx, ny) });
      }
    }
  }
  return null;
}
