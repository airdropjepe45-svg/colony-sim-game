// Emberfall Colony — the side panels: build menu, colonist cards, clock and log.

import { BUILDINGS, TOOLS, costText } from './config.js';
import { resources, seasonOf, dayPhase } from './sim.js';
import { jobLabel } from './colonist.js';
import { SEASONS } from './config.js';

const el = (id) => document.getElementById(id);

export function buildUi(sim, onTool) {
  const grid = el('buildgrid');
  grid.innerHTML = '';
  const addButton = (id, def, isTool) => {
    const btn = document.createElement('button');
    btn.className = 'buildbtn';
    btn.dataset.tool = id;
    const cost = isTool ? '' : `<span class="bcost">${costText(def.cost)}</span>`;
    btn.innerHTML = `<span class="bkey">${def.key}</span><span class="bname">${def.name}</span>${cost}`;
    btn.addEventListener('click', () => onTool(id));
    grid.appendChild(btn);
  };
  for (const [id, def] of Object.entries(TOOLS)) addButton(id, def, true);
  for (const [id, def] of Object.entries(BUILDINGS)) addButton(id, def, false);
  refreshToolButtons(sim);
}

export function refreshToolButtons(sim) {
  document.querySelectorAll('.buildbtn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tool === sim.tool);
  });
  const hint = TOOLS[sim.tool]?.hint || BUILDINGS[sim.tool]?.hint || '';
  el('toolhint').textContent = hint;
}

export function refreshTopBar(sim) {
  const r = resources(sim);
  el('res-wood').textContent = r.wood;
  el('res-stone').textContent = r.stone;
  el('res-food').textContent = r.food;
  el('res-pop').textContent = sim.colonists.length;
  el('clock-day').textContent = `Day ${sim.day}`;
  el('clock-season').textContent = SEASONS[seasonOf(sim.day)];
  el('clock-phase').textContent = sim.paused ? 'Paused' : dayPhase(sim.timeOfDay);
  for (let i = 0; i <= 3; i++) {
    const active = sim.paused ? i === 0 : sim.speed === [0, 1, 2, 4][i];
    el(`spd-${i}`).classList.toggle('active', active);
  }
}

export function refreshColonists(sim, onSelect) {
  const box = el('colonists');
  box.innerHTML = '';
  for (const c of sim.colonists) {
    const div = document.createElement('div');
    div.className = 'colonist' + (sim.selected === c ? ' selected' : '');
    div.innerHTML = `
      <span class="swatch" style="background:${c.color}"></span>
      <span><span class="cname">${c.name}</span><br><span class="cjob">${jobLabel(c)}</span></span>
      <span class="meters">
        <span class="meter food"><div style="width:${Math.round(c.hunger)}%"></div></span>
        <span class="meter rest"><div style="width:${Math.round(c.rest)}%"></div></span>
      </span>`;
    div.addEventListener('click', () => onSelect(c));
    box.appendChild(div);
  }
}

export function refreshSelected(sim, infoText) {
  el('selinfo').textContent = infoText;
}

export function refreshLog(sim) {
  const box = el('logbar');
  box.innerHTML = sim.logs.slice(0, 5)
    .map((line, i) => `<div class="logline"${i === 0 ? ' style="color:var(--ink)"' : ''}>${escapeHtml(line)}</div>`)
    .join('');
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
