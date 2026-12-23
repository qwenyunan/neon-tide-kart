# Neon Tide Kart — 12 Tide-Shifting Circuits, 8-Kart Item Chaos, Storm Surges

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/qwenyunan/neon-tide-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/qwenyunan/neon-tide-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**12 circuits · 8 karts · 3 laps · 4 items · drift turbos · a living tide that
floods a shortcut channel mid-race · reverse / dusk / storm layouts · pearl
lines · soap-bubble spin-outs · shell shields · live standings with gaps ·
confetti-and-fireworks podium.** An original, complete kart racer that plays
offline in a desktop browser from its own static files — every pixel and sound
is procedural code, with no image, font, audio or library files and no network
request.

## The tide is the track

The signature mechanic: the tide rises and falls on a ~36-second cycle and its
baseline climbs every lap, so lap 3 is wetter and slicker than lap 1.

- **High tide** floods the left **tide channel** — ride it for a current boost
  past the pack — but the wet asphalt cuts steering grip and charges drift
  turbos faster.
- **Low tide** exposes **sandbars** that drag both edges of the road, forcing
  everyone onto the racing line.
- A live **tide gauge** in the HUD calls the state (rising / high / falling /
  low) and banners announce the channel opening and closing. Rival AI reads
  the tide too: some dive for the channel, all avoid the sandbars.

## 12 circuits, 4 weathers

Three coasts, each in four layouts that drive differently — not just recolors:

| Coast | Layouts |
|---|---|
| Coral Coast Circuit | forward · **Reverse** (every bend mirrored) · **at Dusk** · **Storm Surge** |
| Sunset Dune Dash | forward · Reverse · at Dusk · Storm Surge |
| Neon Night Harbor | forward · Reverse · at Dusk · Storm Surge |

Reverse mirrors every curve, dusk slicks the cooling asphalt, and storm surge
adds rain, the lowest grip and the fastest tide. Pick any of the 12 from the
menu grid (arrow keys / mouse / number keys).

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through any static file server. Keyboard and mouse:

- **Arrows / WASD** — steer, accelerate, brake (menu: pick circuit)
- **Shift** (while steering) — drift; release for a mini-turbo, longer drift
  for a super turbo (charges faster on wet high-tide asphalt)
- **Space** — use the item in your slot (Turbo Pearl, Soap Bubble, Shell
  Shield, Pearl Magnet); drive through a floating `?` box to draw one, with
  stronger items for racers further back
- **P / Esc** pause · **R** restart · **Q** menu · **M** mute
- Mouse: click circuit cards, difficulty and Start; hold left/right of the
  screen to steer while racing

## What's in the race

- **7 rival drivers** with distinct karts, racing lines, curve braking,
  bubble/kart avoidance, item use, tide awareness and gentle rubber-banding;
  3 difficulties (Cruise / Cup / Storm)
- **Race structure** — 8-kart starting grid and lights, countdown with launch
  boost, lap counter with lap/best times, live position and standings with
  gaps, progress bar, off-road slowdown, kart contact, spin-outs, shield
  saves, final-lap banner, projected finishing times, confetti + fireworks
  podium with full final standings
- **Feel** — pseudo-3D road with hills and fog, parallax coasts and lighthouse,
  grandstands with crowds, storm rain, tide water lapping the verges, speed
  lines, drift smoke and sparks, exhaust flames, synthesized
  engine/pickup/fanfare audio and a marimba loop (WebAudio, no files)

## Layout

- `game/index.html` — page shell; loads the ES modules under `game/src/`
- `game/src/config.js` — racers, items, 12 generated circuits, difficulties
- `game/src/track.js` — road construction, scenery/pickup placement, projection
- `game/src/render.js` — canvas road, tide water, storm rain, vector
  karts/scenery, HUD with tide gauge, 12-circuit menu, podium
- `game/src/main.js` — state, input, physics, tide simulation, rival AI,
  items, race flow, deterministic `?shot=` scenes used for the screenshots
- `game/src/audio.js` — procedural WebAudio engine, effects and music
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 12-circuit menu grid, high-tide drift turbo at dusk,
  storm-surge final lap at the item boxes, and the fireworks podium

## Verify

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

MIT licensed; see `LICENSE`.
