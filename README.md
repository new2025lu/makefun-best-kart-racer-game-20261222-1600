# Lantern Drift: Harbor Cup 🏮🏁

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/new2025lu/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/new2025lu/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original kart racer set on a lantern-lit harbor circuit at dusk.
Eight karts, three laps, gift-box items and drift boosts — you start
last on the grid, so every place is earned.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server). No network, no build step, no dependencies.

- **↑ / W** accelerate, **↓ / S** brake, **← → / A D** steer
- **SHIFT** while steering: drift — hold the slide to charge a boost,
  release to fire it (pink sparks = super boost)
- **SPACE / click**: use the item in your slot
- Mouse: hold to accelerate and steer toward the pointer
- **P** pause, **M** mute, **R** restart

## The race

- **Track**: harbor straight, lantern sweeper, lighthouse climb, market
  hairpins, the causeway with boost pads, and the home straight — with a
  live minimap showing all eight karts.
- **Items** from gift boxes, weighted by position so comebacks happen:
  Lantern Boost, Tide Orb (hunts the kart ahead), Ink Slick (dropped
  behind), Shield Lantern, and Triple Lanterns for the back of the pack.
- **Rivals**: seven named racers with their own pace, racing lines,
  drift habits and item use; leaders ease off a touch, stragglers push.
- **Feel**: centrifugal push in bends, off-shore slowdown, kart-to-kart
  bumps, spin-outs, procedural engine/drift/item audio (WebAudio).

## Layout

- `game/` — the playable game (static files, zero network requests)
  - `game/src/track.js` — circuit segments, scenery, minimap outline
  - `game/src/karts.js` — racers, rival driving, laps and places
  - `game/src/items.js` — pickups and their position-weighted draw
  - `game/src/render.js` — pseudo-3D road, sprites, HUD, overlays
  - `game/src/audio.js` — synthesized engine and effects
  - `game/src/main.js` — state, input, physics, collisions
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes the dossier with `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged
- `screenshots/` — real Chromium renders (`?shot=grid|race|drift|finish`)

Entered in make.fun's best kart racer game bounty:
https://make.fun/bounty/best-kart-racer-game-20261222-1600

MIT licensed.
