# Aurora Harbor GP — 8 Karts, 3 Laps, 6 Items, 1 Pier Shortcut

![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ZyanMicky/kart-dec23-v2-src/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ZyanMicky/kart-dec23-v2-src/reward.svg)

A complete original kart racer built for [make.fun](https://make.fun/c/best-kart-racer-game-20261222-1600):
pseudo-3D chase-cam racing around an aurora-lit harbour circuit at dusk.

## The race

- **8 karts** — you start at the back of the grid against 7 named rivals (Mira, Orin, Pip, Sable, Tomo, Lux, Bram), each with their own colours, pace and aggression.
- **3 laps** of a segment-built circuit: lighthouse sweep, crane esses, market hairpin, aurora climb and a dock chicane, with hills that hide the road ahead.
- **6 items** from glowing ? crates, weighted by position so comebacks happen: Turbo Chili boost, Bubble Shield, Homing Gull, Oil Puddle, Magnet Anchor surge and the Aurora Crown.
- **Drift boost** — hold SHIFT through a bend, release for flames; off-road dock concrete slows you, and the wooden **pier shortcut** rewards the brave line on the right.
- Live position tower, lap counter, minimap, speedometer, item box, countdown lights, pause, finish podium and procedural WebAudio engine/item sounds. Keyboard, mouse and touch all drive.

## Play

Serve `game/` with any static server, or run `node serve.ts` and open the printed address.
Controls: ↑ drive, ↓ brake, ←/→ steer, SHIFT drift, SPACE use item, P pause, M mute.

## Layout

- `game/src/track.js` — circuit segments, hills, crates, pier shortcut
- `game/src/karts.js` — racer roster and starting grid
- `game/src/items.js` — the six harbour items and position-weighted rolls
- `game/src/race.js` — deterministic simulation: physics, AI, items, laps
- `game/src/render.js` — pseudo-3D chase-cam renderer and HUD
- `game/src/audio.js` — procedural WebAudio, no audio files
- `game/src/main.js` — input, loop, menus, screenshot staging
- `main.ts` — hand-in: copies `game/` + `screenshots/` and builds `dossier.json`
- `selftest.mjs` — deterministic race + item checks (`node selftest.mjs`)

Built with an AI coding agent for make.fun. Join via my referral: https://make.fun/?ref=3p4skphc
