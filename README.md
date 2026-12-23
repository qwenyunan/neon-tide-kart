# Neon Tide Kart

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/qwenyunan/neon-tide-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/qwenyunan/neon-tide-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)


An original, complete kart racer that plays offline in a desktop browser from
its own static files. Eight karts on a starting grid, three laps, item boxes,
drift boosts, pearl lines, live standings and a podium ceremony — every pixel
and sound is procedural code, with no image, font, audio or library files and
no network request.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through any static file server. Keyboard and mouse:

- **Arrows / WASD** — steer, accelerate, brake
- **Shift** (while steering) — drift; release for a mini-turbo, longer drift
  for a super turbo
- **Space** — use the item in your slot (Turbo Pearl, Soap Bubble, Shell
  Shield, Pearl Magnet); drive through a floating `?` box to draw one, with
  stronger items for racers further back
- **P / Esc** pause · **R** restart · **Q** menu · **M** mute
- Mouse: click track cards, difficulty and Start; hold left/right of the
  screen to steer while racing

## What's in the race

- **3 original circuits** — Coral Coast Circuit (lighthouse bends), Sunset
  Dune Dash (drift sweepers), Neon Night Harbor (glowing chicanes), each with
  its own palette, hills and scenery
- **7 rival drivers** with distinct karts, racing lines, curve braking,
  bubble/kart avoidance, item use and gentle rubber-banding; 3 difficulties
  (Cruise / Cup / Storm)
- **Race structure** — starting grid and lights, countdown with launch boost,
  lap counter with lap/best times, live position and standings with gaps,
  progress bar, off-road slowdown, kart contact, spin-outs, shield saves,
  final-lap banner, projected finishing times and a confetti podium
- **Feel** — pseudo-3D road with hills and fog, speed lines, drift smoke and
  sparks, exhaust flames, synthesized engine/pickup/fanfare audio and a
  marimba loop (WebAudio, no files)

## Layout

- `game/index.html` — page shell; loads the ES modules under `game/src/`
- `game/src/config.js` — racers, items, circuits, difficulties, helpers
- `game/src/track.js` — road construction, scenery/pickup placement, projection
- `game/src/render.js` — canvas road, vector karts/scenery, HUD, menu, podium
- `game/src/main.js` — state, input, physics, rival AI, items, race flow,
  deterministic `?shot=` scenes used for the screenshots
- `game/src/audio.js` — procedural WebAudio engine, effects and music
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — menu starting grid with item boxes, Sunset Dune lap-2
  drift, Neon Night final lap at the item boxes, and the podium

## Verify

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

MIT licensed; see `LICENSE`.
