# NEON TIDE UFO: Drift-Charge Laser Duels — 16 Pilots · 10 UFO Styles ×5 Colours · 10 Pilot Styles ×5 Skins · 25 Scenes ×2 = 50 Layouts · 3 Surfaces · 8 Items · 4 Modes · Cup Medals

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/qwenyunan/neon-tide-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/qwenyunan/neon-tide-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**16 alien pilots (10 pilot styles × 5 skin colours) in UFOs of 10 hull styles × 5 hull colours · 25 landmark scenes ×
forward/reverse = 50 layouts · 3 road surfaces (realistic asphalt / neon
light-track / metal deck) · 8 items (incl. cute mothership abduction) · drift-charge laser + hover boost ·
slipstream · perfect-start boost · gravity-tide flux channel · cup with
points + gold/silver/bronze medals · ghost time trial · 2P split-screen ·
live 16-UFO standings · confetti podium.** An original, complete UFO racer
that plays offline in a desktop browser from its own static files — every
pixel and sound is procedural code, no assets, no network request.

## Drift, charge, fire

Drifting banks **charge**. Spend 1 charge to **laser the rival ahead**
(one shot, spins them out) or to **hover-boost** over sandbars and rough
ground. Tucking in behind a rival builds **slipstream** — full slipstream
bursts into boost + charge. Hitting the gas in the last instant before GO
earns a **perfect start** (+charge); holding it early bogs you down. The
**gravity tide** floods a fast flux channel at high tide and exposes
dragging sandbars at low tide, rising every lap.

## 25 scenes × 2 = 50 layouts

White House · Eiffel Tower · Coral Tide Coast · Moon Base · Mars Canyon ·
Nebula Ringway · Mothership Deck · Pyramids · Great Wall · Liberty Harbor ·
Mt. Fuji · Aurora Icefield · Shibuya · Sydney Opera Bay · Rio · Dubai Spire ·
Rome Colosseum · London Clocktower · Table Mountain · Iceland Volcano ·
Sahara Oasis · Amazon Canopy · Atlantis Deep · Orbital Station · Grand
Canyon — each forward **and mirrored reverse**, on asphalt, neon or metal.

## Modes

- **Grand Prix** — 16 UFOs, 3 laps, live standings with gaps
- **Cup · Medals** — 4 races, points table, gold/silver/bronze medal saved
- **Ghost TT** — race your recorded best run (saved per layout)
- **2P Split** — P1 WASD + F/G, P2 arrows + , . / on one keyboard

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **Arrows / WASD** — steer, accelerate, brake (menu: pick layout)
- **[ ]** — pick your alien pilot · **G/C/T/V** — mode
- **Shift** (steering) — drift; release for turbo + 1 charge
- **F** — laser ahead (1 charge) · **G** — hover boost (1 charge)
- **Space** — use item (Warp Core, Plasma Mine, Lightning Shield, Tractor
  Beam, Comet, Cloak, EMP Pulse, Star Fuel) from `?` boxes
- **P / Esc** pause · **R** restart · **Q** menu · **M** mute · **N** next cup race

## Layout

- `game/src/config.js` — 10 UFO styles ×5 hull colours, 10 pilot styles ×5 skins, 16 pilots, 8 items (incl. cute mothership abduction), 25 scenes ×2, modes
- `game/src/track.js` — road construction, scenery, pickups, projection
- `game/src/render.js` — landmarks, 3 surfaces, UFOs, lasers, HUD, menu, podium, split-screen
- `game/src/main.js` — physics, AI, items, laser/hover, slipstream, perfect start, cup/ghost/versus
- `game/src/audio.js` — procedural WebAudio
- `main.ts` — hand-in program writing `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 50-layout menu with 16 UFOs, White House laser + hover +
  slipstream, Eiffel neon final lap, gold-medal cup podium

## Verify

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

MIT licensed; see `LICENSE`.


## Strong learning AI · weather · season save · unlocks

- **Strong adaptive AI**: rubber-banding, slipstream, drift-charge laser/hover,
  item use, mine dodging and racing-line defence.
- **Opponent learning**: the game profiles your laser, drift, hover and lane
  habits (saved locally). Rivals then weave against your laser, charge faster
  against your drift, block your favourite lane and hover when you hover.
- **Weather (E in menu cycles)**: ☀ Sunny, ⛈ Thunderstorm or ❄ Snow.
  Storm: rain, thunder and 18% less grip. **Lightning randomly targets a
  racer** (warning reticle first, then the bolt spins them out); the
  **shield item blocks one strike** and drops far more often in storms.
  **Rain puddles aquaplane**: standing-water zones on the road kill your
  steering and slide you wide with splash spray — hover boost flies over
  them, and rivals steer around them. Snow: falling flakes, 14% less grip,
  and the same zones freeze into **ice patches** that slide even harder,
  plus short **snowdrift patches** piled on the left/right road edges that
  drag and slide whichever side rides through them.
- **Season save**: points, wins, podiums and unlocks persist in localStorage.
  Reverse layouts unlock with season points (🔒 on the menu cards).
- **Sound**: fully procedural WebAudio — engine, laser, hover, slipstream,
  countdown, thunder and music. No audio files.

- **Mothership item** (one of the 8, no extra items): a cute pink mothership abducts the nearest rival ahead, lifts them for exactly 1 second, then drops them back onto the track spinning.
- **3D feel, coloured shadows**: extruded UFO hulls with coloured side walls, radial-lit decks, bevel rims and hull-tinted cast shadows; three parallax backdrop layers, horizon haze, raised track bed with sunlit/shadow embankments, wide raised 3D kerb blocks (bright top face, dark outer slope, inner bevel highlight, block joints, violet cast shadow on the grass and a step shadow on the road edge), and teal-violet cast shadows under every roadside prop and landmark — volume is shaped by coloured shadow, never grey.
- **Polished procedural art**: gradient glass HUD with speed gauge and highlighted standings, shaded clouds/stars, ridgeline-lit parallax hills, detailed White House/Eiffel landmarks, textured asphalt/neon/metal surfaces with wet sheen, gradient UFO hulls with panel lines, side pods, glowing rim lights and particle trails, denser two-row roadside scenery, and a soft vignette — still zero assets.
