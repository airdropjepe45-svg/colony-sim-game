# Emberfall Colony

[![make.fun](https://make.fun/badge/best-colony-sim-game-20261203-0200.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200)
[![rank](https://make.fun/badge/best-colony-sim-game-20261203-0200/airdropjepe45-svg/colony-sim-game/rank.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200)
[![reward](https://make.fun/badge/best-colony-sim-game-20261203-0200/airdropjepe45-svg/colony-sim-game/reward.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200)

A top-down colony simulation game that runs in a desktop browser from plain
static files — no build step, no network, no libraries. Four colonists make
landfall on a wild shore; you mark trees and rocks for work, raise walls and
rooms, till farm plots and stockpile wood, stone and food while the seasons
turn. Colonists pathfind to their jobs, haul what they gather, eat when they
are hungry and sleep in the beds you build for them. Winter stops the crops,
so a colony that did not stockpile in autumn starves.

## How to play

Open `game/index.html` in a desktop browser (serve the folder with any static
server, e.g. `python3 -m http.server` inside `game/`).

- **Select tool** — click a colonist to inspect them; click a tree or rock to
  mark it for chopping or mining.
- **Build menu** — pick a tool, then click or drag on the map: walls, floors,
  beds, tables, a campfire, farm plots and stockpile zones. Materials are
  paid from the stockpile when placed; a colonist does the building.
- **Chop / Mine tools** — drag over trees or rocks to designate work.
- **Cancel tool** — remove blueprints, marks and zones (materials refunded).
- **Time controls** — pause and 1x/2x/4x buttons in the top bar, or
  `Space` and `1` `2` `3`. `Esc` or right-click returns to the select tool.

Colonists need food and rest: they eat from the stockpile, sleep in beds at
night, and wander to the campfire when idle. A new wanderer joins every few
days while the stores hold food. The day counter and season sit in the top
bar next to the wood, stone and food counts.

Tip: sow the farm plots early in spring and keep the stockpile stocked —
harvests stop in winter, and a hungry colony stops working.

## Layout

- `game/` — the playable game (`index.html` plus ES modules under `src/`,
  one job per file: config, rng, world, pathfinding, colonists, simulation,
  rendering, UI, input, screenshot scenes, boot).
- `main.ts` — the make.fun hand-in program: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — renders of the game taken by its maker.
