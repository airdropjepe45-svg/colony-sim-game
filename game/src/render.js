// Emberfall Colony — canvas rendering: terrain, buildings, colonists, day and night.

import { TILE, MAP_W, MAP_H, TERRAIN, keyOf } from './config.js';
import { seasonOf } from './sim.js';
import { pileTotal } from './world.js';

const GRASS_TONES = ['#6a8f42', '#64883f', '#719647', '#5f8140'];
const GRASS_WINTER = ['#aebfa8', '#a4b59d', '#b7c6b1', '#9fb198'];
const GRASS_AUTUMN = ['#8a8f45', '#948a42', '#7f8a40', '#9c8f47'];

function grassPalette(season) {
  if (season === 3) return GRASS_WINTER;
  if (season === 2) return GRASS_AUTUMN;
  return GRASS_TONES;
}

export function drawWorld(ctx, sim, view, nowMs) {
  const world = sim.world;
  const season = seasonOf(sim.day);
  const palette = grassPalette(season);

  // Terrain.
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const k = keyOf(x, y);
      const t = world.terrain[k];
      const px = x * TILE, py = y * TILE;
      if (t === TERRAIN.WATER) {
        ctx.fillStyle = '#3a6ea8';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        const wob = Math.sin(nowMs / 700 + (x + y) * 0.7) * 2;
        ctx.fillRect(px + 3 + wob, py + 6, 9, 2);
        ctx.fillRect(px + 7 - wob, py + 13, 8, 2);
      } else if (t === TERRAIN.SAND) {
        ctx.fillStyle = '#d9c48f';
        ctx.fillRect(px, py, TILE, TILE);
      } else if (t === TERRAIN.FLOOR) {
        ctx.fillStyle = '#a87f52';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(px, py + 6, TILE, 1);
        ctx.fillRect(px, py + 13, TILE, 1);
        ctx.fillRect(px + ((x + y) % 2) * 10, py, 1, TILE);
      } else if (t === TERRAIN.FARM) {
        ctx.fillStyle = '#6d4c2f';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(px + 2, py + 4, TILE - 4, 2);
        ctx.fillRect(px + 2, py + 9, TILE - 4, 2);
        ctx.fillRect(px + 2, py + 14, TILE - 4, 2);
        drawCrop(ctx, px, py, world.crops.get(k));
      } else if (t === TERRAIN.STOCKPILE) {
        ctx.fillStyle = '#8d7a52';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(240,220,170,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      } else {
        ctx.fillStyle = palette[world.grassTone[k]];
        ctx.fillRect(px, py, TILE, TILE);
      }
    }
  }

  // Loose item piles.
  for (const [k, pile] of world.items) {
    if (pileTotal(pile) === 0) continue;
    const x = k % MAP_W, y = Math.floor(k / MAP_W);
    drawPile(ctx, x * TILE, y * TILE, pile, world.terrain[k] === TERRAIN.STOCKPILE);
  }

  // Blueprints (ghost outlines waiting for a builder).
  for (const [k, bp] of world.blueprints) {
    const x = k % MAP_W, y = Math.floor(k / MAP_W);
    drawBlueprint(ctx, x * TILE, y * TILE, bp.type);
  }

  // Objects, drawn row by row so southern things overlap northern ones.
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const obj = world.objects.get(keyOf(x, y));
      if (!obj) continue;
      drawObject(ctx, x * TILE, y * TILE, obj, nowMs);
      if (world.marks.has(keyOf(x, y))) drawMark(ctx, x * TILE, y * TILE, obj.type);
    }
  }

  // Colonists.
  const sorted = [...sim.colonists].sort((a, b) => a.y - b.y);
  for (const c of sorted) drawColonist(ctx, c, sim, nowMs);

  // Hover tile and drag rectangle.
  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(view.hover.x * TILE + 1, view.hover.y * TILE + 1, TILE - 2, TILE - 2);
  }
  if (view.dragRect) {
    const r = view.dragRect;
    ctx.fillStyle = 'rgba(232,163,61,0.30)';
    ctx.fillRect(r.x0 * TILE, r.y0 * TILE, (r.x1 - r.x0 + 1) * TILE, (r.y1 - r.y0 + 1) * TILE);
    ctx.strokeStyle = '#e8a33d';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x0 * TILE + 1, r.y0 * TILE + 1, (r.x1 - r.x0 + 1) * TILE - 2, (r.y1 - r.y0 + 1) * TILE - 2);
  }

  // Night tint.
  const darkness = nightDarkness(sim.timeOfDay);
  if (darkness > 0) {
    ctx.fillStyle = `rgba(10,14,44,${darkness})`;
    ctx.fillRect(0, 0, MAP_W * TILE, MAP_H * TILE);
    // Warm light around campfires at night.
    if (darkness > 0.15) {
      for (const [k, obj] of world.objects) {
        if (obj.type !== 'campfire') continue;
        const x = (k % MAP_W) * TILE + TILE / 2, y = Math.floor(k / MAP_W) * TILE + TILE / 2;
        const grad = ctx.createRadialGradient(x, y, 4, x, y, 56);
        grad.addColorStop(0, 'rgba(255,180,80,0.34)');
        grad.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x - 56, y - 56, 112, 112);
      }
    }
  }
}

export function nightDarkness(t) {
  // t: 0 = dawn. Full day until 0.56, dusk to 0.68, night until 0.97, dawn after.
  if (t < 0.56) return 0;
  if (t < 0.68) return (t - 0.56) / 0.12 * 0.52;
  if (t < 0.97) return 0.52;
  return (1 - t) / 0.03 * 0.52;
}

function drawCrop(ctx, px, py, growth) {
  if (growth === undefined) return;
  const stage = growth >= 1 ? 3 : growth > 0.55 ? 2 : growth > 0.2 ? 1 : 0;
  const greens = ['#7fae56', '#6da34a', '#5c9a3e', '#c9a13b'];
  ctx.fillStyle = greens[stage];
  const h = [3, 6, 9, 11][stage];
  for (const ox of [5, 10, 15]) {
    ctx.fillRect(px + ox - 1, py + TILE - 3 - h, 2, h);
    ctx.beginPath();
    ctx.arc(px + ox, py + TILE - 4 - h, stage === 3 ? 3 : 2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (stage === 3) {
    ctx.fillStyle = '#e8c95a';
    ctx.fillRect(px + 4, py + 3, 3, 3);
    ctx.fillRect(px + 13, py + 5, 3, 3);
  }
}

function drawPile(ctx, px, py, pile, stored) {
  if (stored) {
    // Crates and sacks in the stockpile.
    if (pile.wood > 0) {
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(px + 2, py + 10, 9, 7);
      ctx.fillStyle = '#a8703a';
      ctx.fillRect(px + 2, py + 10, 9, 2);
    }
    if (pile.stone > 0) {
      ctx.fillStyle = '#9aa3a8';
      ctx.beginPath();
      ctx.moveTo(px + 11, py + 17); ctx.lineTo(px + 13, py + 11); ctx.lineTo(px + 18, py + 12); ctx.lineTo(px + 18, py + 17);
      ctx.closePath(); ctx.fill();
    }
    if (pile.food > 0) {
      ctx.fillStyle = '#c98f4e';
      ctx.beginPath();
      ctx.ellipse(px + 10, py + 7, 5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7fb069';
      ctx.fillRect(px + 8, py + 2, 4, 2);
    }
  } else {
    if (pile.wood > 0) {
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(px + 3, py + 13, 11, 3);
      ctx.fillRect(px + 4, py + 10, 10, 3);
    }
    if (pile.stone > 0) {
      ctx.fillStyle = '#9aa3a8';
      ctx.beginPath();
      ctx.arc(px + 14, py + 15, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pile.food > 0) {
      ctx.fillStyle = '#c98f4e';
      ctx.beginPath();
      ctx.arc(px + 6, py + 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBlueprint(ctx, px, py, type) {
  ctx.fillStyle = 'rgba(120,180,255,0.35)';
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = 'rgba(190,220,255,0.9)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 2]);
  ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(type[0].toUpperCase(), px + TILE / 2, py + TILE / 2 + 3);
}

function drawMark(ctx, px, py, type) {
  ctx.fillStyle = type === 'tree' ? '#ffd166' : '#e0e6ea';
  ctx.beginPath();
  ctx.arc(px + TILE - 4, py + 4, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#333';
  ctx.font = 'bold 7px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(type === 'tree' ? 'X' : 'M', px + TILE - 4, py + 6.5);
}

function drawObject(ctx, px, py, obj, nowMs) {
  switch (obj.type) {
    case 'tree': {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(px + 10, py + 17, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d4c2f';
      ctx.fillRect(px + 9, py + 11, 3, 6);
      const greens = ['#3e6b2f', '#477a35', '#35602a'];
      ctx.fillStyle = greens[obj.tone || 0];
      ctx.beginPath(); ctx.arc(px + 10, py + 8, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(px + 7, py + 5, 3.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rock': {
      const grays = ['#8d959b', '#7e878e', '#9aa3a8'];
      ctx.fillStyle = grays[obj.tone || 0];
      ctx.beginPath();
      ctx.moveTo(px + 2, py + 17); ctx.lineTo(px + 5, py + 7); ctx.lineTo(px + 12, py + 4);
      ctx.lineTo(px + 18, py + 9); ctx.lineTo(px + 18, py + 17);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath();
      ctx.moveTo(px + 5, py + 7); ctx.lineTo(px + 12, py + 4); ctx.lineTo(px + 13, py + 10); ctx.lineTo(px + 7, py + 12);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'wall': {
      ctx.fillStyle = '#7c5a36';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#966f43';
      ctx.fillRect(px, py, TILE, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(px, py + TILE - 2, TILE, 2);
      ctx.fillRect(px + 6, py + 5, 1.5, TILE - 5);
      ctx.fillRect(px + 13, py + 5, 1.5, TILE - 5);
      break;
    }
    case 'bed': {
      ctx.fillStyle = '#6d4c2f';
      ctx.fillRect(px + 2, py + 3, 16, 14);
      ctx.fillStyle = '#4a6fa5';
      ctx.fillRect(px + 3, py + 8, 14, 8);
      ctx.fillStyle = '#e8e2d0';
      ctx.fillRect(px + 4, py + 4, 12, 4);
      break;
    }
    case 'table': {
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(px + 1, py + 4, 18, 12);
      ctx.fillStyle = '#a8703a';
      ctx.fillRect(px + 1, py + 4, 18, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(px + 9, py + 4, 1.5, 12);
      break;
    }
    case 'campfire': {
      ctx.fillStyle = '#5a5a5a';
      ctx.beginPath(); ctx.arc(px + 10, py + 12, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d4c2f';
      ctx.fillRect(px + 4, py + 12, 12, 3);
      const fl = 5 + Math.sin(nowMs / 90) * 1.6;
      ctx.fillStyle = '#e8734a';
      ctx.beginPath();
      ctx.moveTo(px + 6, py + 13); ctx.lineTo(px + 10, py + 13 - fl - 3); ctx.lineTo(px + 14, py + 13);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4c95d';
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 13); ctx.lineTo(px + 10, py + 13 - fl); ctx.lineTo(px + 12, py + 13);
      ctx.closePath(); ctx.fill();
      break;
    }
    default: break;
  }
}

function drawColonist(ctx, c, sim, nowMs) {
  const bobY = (c.phase === 'goto' || c.phase === 'work') ? Math.abs(Math.sin(c.bob)) * 1.6 : 0;
  const x = c.x, y = c.y - bobY;
  const sleeping = c.phase === 'sleep';

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, c.y + 6, 6, 2.4, 0, 0, Math.PI * 2); ctx.fill();

  if (sleeping) {
    // Lying down: a rounded lump with a Zzz.
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 7, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8c39e';
    ctx.beginPath(); ctx.arc(x - 5, y + 1, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfe3ff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    const zz = 1 + Math.floor((nowMs / 600) % 3);
    ctx.fillText('z'.repeat(zz), x + 4, y - 4);
  } else {
    // Body and head.
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(x, y + 1, 6.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8c39e';
    ctx.beginPath(); ctx.arc(x, y - 4.6, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a4230';
    ctx.beginPath(); ctx.arc(x, y - 6.2, 4.0, Math.PI, Math.PI * 2); ctx.fill();
    // Carried item above the head.
    if (c.carry) {
      const colors = { wood: '#8a5a2e', stone: '#9aa3a8', food: '#7fb069' };
      ctx.fillStyle = colors[c.carry.resource];
      ctx.fillRect(x - 4, y - 16, 8, 5);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.strokeRect(x - 4, y - 16, 8, 5);
    }
  }

  // Work progress bar.
  if (c.phase === 'work' && c.workNeed > 0) {
    const p = Math.min(1, c.workT / c.workNeed);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 8, y - 22, 16, 3.4);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(x - 7.4, y - 21.4, 14.8 * p, 2.2);
  }

  // Name tag.
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(c.name).width;
  ctx.fillStyle = 'rgba(20,14,8,0.72)';
  ctx.fillRect(x - tw / 2 - 3, y - 32, tw + 6, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(c.name, x, y - 22.6);

  // Selection ring.
  if (sim.selected === c) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, c.y + 1, 10, 0, Math.PI * 2); ctx.stroke();
  }
}
