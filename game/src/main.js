// Emberfall Colony — boot: wire the sim, renderer, input and panels together.

import { makeRng } from './rng.js';
import { makeSim, updateSim, placeBuild, resources } from './sim.js';
import { drawWorld } from './render.js';
import { makeInput, selectionInfo } from './input.js';
import { buildUi, refreshToolButtons, refreshTopBar, refreshColonists, refreshSelected, refreshLog } from './ui.js';
import { setupShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || (Date.now() % 100000);
const rng = makeRng(seed);
const sim = makeSim(rng);

const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');
const view = { hover: null, dragRect: null };

const shot = Number(params.get('shot')) || 0;
if (shot >= 1 && shot <= 4) setupShot(sim, view, shot);

let uiDirty = true;
function onUiChange() { uiDirty = true; }

const input = makeInput(sim, canvas, view, onUiChange);
buildUi(sim, (tool) => input.setTool(tool));

let last = performance.now();
let uiTimer = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateSim(sim, dt);
  drawWorld(ctx, sim, view, now);
  uiTimer -= dt;
  if (uiDirty || uiTimer <= 0) {
    uiTimer = 0.25;
    uiDirty = false;
    refreshToolButtons(sim);
    refreshTopBar(sim);
    refreshColonists(sim, (c) => { sim.selected = c; onUiChange(); });
    refreshSelected(sim, selectionInfo(sim));
    refreshLog(sim);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated smoke tests: read state, place a build, step the sim.
window.__colony = {
  sim,
  resources: () => resources(sim),
  colonistCount: () => sim.colonists.length,
  colonistTiles: () => sim.colonists.map(c => `${Math.floor(c.x / 20)},${Math.floor(c.y / 20)}`),
  placeBuild: (type, x, y) => placeBuild(sim, type, x, y),
  step: (seconds) => { for (let t = 0; t < seconds; t += 0.1) updateSim(sim, 0.1); },
  day: () => sim.day,
};
