// Emberfall Colony — mouse and keyboard: tools, drag placement, selection.

import { TILE, TERRAIN, BUILDINGS, TOOLS, keyOf } from './config.js';
import { placeBuild, designate, eraseAt } from './sim.js';
import { terrainAt, objectAt, pileAt, pileTotal } from './world.js';
import { jobLabel } from './colonist.js';

export function makeInput(sim, canvas, view, onUiChange) {
  const state = { dragStart: null, dragging: false };

  function tileAtEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / TILE);
    const y = Math.floor((e.clientY - rect.top) / TILE);
    return { x, y };
  }

  function setTool(tool) {
    sim.tool = tool;
    state.dragStart = null;
    view.dragRect = null;
    onUiChange();
  }

  function applyAt(x, y) {
    const tool = sim.tool;
    if (tool === 'select') {
      selectAt(sim, x, y, onUiChange);
    } else if (tool === 'chop') {
      const obj = objectAt(sim.world, x, y);
      if (obj && obj.type === 'tree') designate(sim, x, y, true);
    } else if (tool === 'mine') {
      const obj = objectAt(sim.world, x, y);
      if (obj && obj.type === 'rock') designate(sim, x, y, true);
    } else if (tool === 'erase') {
      eraseAt(sim, x, y);
    } else if (BUILDINGS[tool]) {
      placeBuild(sim, tool, x, y);
    }
    onUiChange();
  }

  function applyRect(r) {
    for (let y = r.y0; y <= r.y1; y++)
      for (let x = r.x0; x <= r.x1; x++)
        applyAt(x, y);
  }

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    setTool('select');
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) { setTool('select'); return; }
    if (e.button !== 0) return;
    const t = tileAtEvent(e);
    const draggy = sim.tool !== 'select';
    if (draggy) {
      state.dragStart = t;
      state.dragging = true;
      view.dragRect = { x0: t.x, y0: t.y, x1: t.x, y1: t.y };
    } else {
      applyAt(t.x, t.y);
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    const t = tileAtEvent(e);
    view.hover = t;
    if (state.dragging && state.dragStart) {
      view.dragRect = {
        x0: Math.min(state.dragStart.x, t.x), y0: Math.min(state.dragStart.y, t.y),
        x1: Math.max(state.dragStart.x, t.x), y1: Math.max(state.dragStart.y, t.y),
      };
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (!state.dragging) return;
    state.dragging = false;
    if (view.dragRect) applyRect(view.dragRect);
    view.dragRect = null;
    state.dragStart = null;
  });

  canvas.addEventListener('mouseleave', () => { view.hover = null; });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (e.key === ' ') {
      e.preventDefault();
      sim.paused = !sim.paused;
      onUiChange();
      return;
    }
    if (k === '1') { sim.speed = 1; sim.paused = false; }
    else if (k === '2') { sim.speed = 2; sim.paused = false; }
    else if (k === '3') { sim.speed = 4; sim.paused = false; }
    else if (e.key === 'Escape') { setTool('select'); return; }
    else {
      for (const [id, def] of Object.entries(TOOLS)) if (def.key.toLowerCase() === k) { setTool(id); return; }
      for (const [id, def] of Object.entries(BUILDINGS)) if (def.key.toLowerCase() === k) { setTool(id); return; }
      return;
    }
    onUiChange();
  });

  for (let i = 0; i <= 3; i++) {
    document.getElementById(`spd-${i}`).addEventListener('click', () => {
      if (i === 0) sim.paused = true;
      else { sim.paused = false; sim.speed = [0, 1, 2, 4][i]; }
      onUiChange();
    });
  }

  return { setTool };
}

function selectAt(sim, x, y, onUiChange) {
  const world = sim.world;
  // Colonist on or near the tile?
  const c = sim.colonists.find(col =>
    Math.floor(col.x / TILE) === x && Math.floor(col.y / TILE) === y);
  if (c) {
    sim.selected = c;
    onUiChange();
    return;
  }
  sim.selected = null;
  const obj = objectAt(world, x, y);
  const t = terrainAt(world, x, y);
  const pile = pileAt(world, x, y);
  let text;
  if (world.blueprints.has(keyOf(x, y))) {
    text = `Blueprint: ${world.blueprints.get(keyOf(x, y)).type}. A colonist will build it when free.`;
  } else if (obj) {
    const marked = world.marks.has(keyOf(x, y));
    if (obj.type === 'tree') {
      designate(sim, x, y, !marked);
      text = marked ? 'Tree unmarked.' : 'Tree marked for chopping. A colonist will fell it for wood.';
    } else if (obj.type === 'rock') {
      designate(sim, x, y, !marked);
      text = marked ? 'Rock unmarked.' : 'Rock marked for mining. A colonist will break it for stone.';
    } else {
      text = `${obj.type[0].toUpperCase()}${obj.type.slice(1)} — part of your settlement.`;
    }
  } else if (pile && pileTotal(pile) > 0) {
    text = `Loose items: ${pile.wood} wood, ${pile.stone} stone, ${pile.food} food. Colonists haul them to a stockpile.`;
  } else if (t === TERRAIN.FARM) {
    const g = world.crops.get(keyOf(x, y));
    text = g === undefined ? 'Farm plot, empty. A colonist will sow it.'
      : g >= 1 ? 'Crop ripe — ready to harvest.'
      : `Crop growing (${Math.round(g * 100)}%).`;
  } else if (t === TERRAIN.STOCKPILE) {
    text = 'Stockpile zone. Stored items here count toward your resources.';
  } else if (t === TERRAIN.WATER) {
    text = 'The lake. Colonists cannot cross water.';
  } else {
    text = 'Open ground. Mark trees and rocks for work, or place a building.';
  }
  sim.selectionText = text;
  onUiChange();
}

export function selectionInfo(sim) {
  if (sim.selected) {
    const c = sim.selected;
    const carry = c.carry ? `, carrying ${c.carry.n} ${c.carry.resource}` : '';
    return `${c.name} — ${jobLabel(c)}${carry}. Food ${Math.round(c.hunger)}%, rest ${Math.round(c.rest)}%, health ${Math.round(c.health)}%.`;
  }
  return sim.selectionText || 'Nothing selected. Click a colonist, a tree, a rock or a building.';
}
