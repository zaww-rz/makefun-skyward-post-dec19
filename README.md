# ✉ SKYWARD POST — thread 12 storm rings to refuel, drop the mail, land the runway: 3 sorties, 12 rings, 1 lighthouse coast

[![verify](https://github.com/zaww-rz/makefun-skyward-post-dec19/actions/workflows/verify.yml/badge.svg)](https://github.com/zaww-rz/makefun-skyward-post-dec19/actions/workflows/verify.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zaww-rz/makefun-skyward-post-dec19/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zaww-rz/makefun-skyward-post-dec19/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

![Skyward Post cover — banked toward the gold refuelling ring over the lighthouse coast](screenshots/1-cover.jpg)

**The twist is physical and visible: the giant glowing rings in the sky ARE the fuel
stations.** Thread a gold ring and the tank refills (+15…+20 fuel, score for how centred
you pass). Miss one and the engine starves while you turn back. Every sortie is the same
postal run flown harder: **thread 4 rings → parachute the mail sack onto Harbour Plaza →
land on Lighthouse Strip before the tank runs dry** — across golden morning, ember dusk and
storm light, with rings narrowing 58 m → 40 m and gusts rising 5 kt → 14 kt.

## The depth, in numbers

- **3 sorties, 12 rings, 2 mail sacks each, 1 runway** — a full route is ~4–6 minutes.
- **Real flight decisions:** stall below 62 kt (nose drops, warning lamp, sink), bank-to-turn
  with speed-dependent turn radius, throttle that buys climb and burns fuel quadratically,
  wind drift on the ground track and on the falling sack, gust shoves in the storm sortie.
- **Fuel as the clock:** start at 68–74%, burn 0.16–0.95 %/s by throttle; each ring is the
  only refuel. Engine-out is a glide, not a game over — if the strip is in reach.
- **Landings judged like landings:** greased (≤92 kt, sink ≥ −3.4 m/s, aligned) pays 1000 +
  fuel bonus; firm costs hull; fast/sideways/wing-down crashes, with the reason named.
- **Damage matters:** rough arrivals and strip bounces eat the hull; 100% ends the route.
- **Scoring:** centred rings, bullseye mail drops (≤32 m), landing grade, star rating
  (score + rings + hull) on the debrief.

## How to fly

| Input | Action |
|---|---|
| **Enter / Click** | Take off / restart (playable in under 5 seconds) |
| **W/S or ↑/↓** | Pitch — climb / descend |
| **A/D or ←/→** | Bank — turn left / right |
| **Shift/Ctrl or R/F** (or mouse wheel) | Throttle up / down |
| **Mouse** | Steer gently |
| **Space / Click** | Drop the mail sack (green reticle = predicted landing) |
| **C** | Chase ⇄ cockpit camera (lit gauges, moving yoke) |
| **P · M · H** | Pause · mute · handbook |

The HUD never hides the essentials: speed and altitude tapes, a heading strip with a gold
objective bug, mission banner with the fuel bar, and a diamond marker with distance to the
next ring, plaza or threshold.

## Run it

Static files, no build step, no network: serve `game/` with any static server and open it.

```sh
npx serve game        # or: python3 -m http.server -d game
node test.mjs         # flight-model + mission + entry checks
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in: copies game/ + screenshots/, writes dossier.json
```

Screenshot scenes are deterministic renders of the game itself:
`?shot=cover|cockpit|cargo|landing&seed=1`.

## Structure — one clear job per file

| File | Job |
|---|---|
| `game/src/main.js` | Fixed-timestep loop, mission flow, particles, shake |
| `game/src/flight-physics.js` | Throttle, lift, stall, bank-to-turn, fuel, landing verdicts (pure, tested) |
| `game/src/terrain-world.js` | The lighthouse coast: islands, peaks, harbour town, runway, weathers |
| `game/src/render-sky-terrain.js` | Pseudo-3D projection: sky, sea, town, lighthouse, fuel rings |
| `game/src/aircraft-art.js` | The mailplane: livery, propeller arc, contrails, shadow |
| `game/src/cockpit-instruments.js` | Lit gauges, warning lamps, throttle quadrant, yoke |
| `game/src/hud-tapes.js` | Speed/altitude/heading tapes, mission banner, screens |
| `game/src/missions-rings-cargo.js` | 3 sorties, 12 rings, cargo ballistics, scoring |
| `game/src/input-controls.js` | Keyboard + mouse pilot controls |
| `game/src/audio-engine.js` | Procedural WebAudio engine, wind, chimes, thumps |
| `game/src/shot-scenes.js` | Deterministic screenshot scenes |
| `main.ts` | Hand-in program (kit dossier builder in `vendor/`) |

Built for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200)
(pool $100). Original idea, art, names and sounds; pure Canvas 2D, zero dependencies.
MIT licensed.
