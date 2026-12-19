// test.mjs — headless proof the flight model and mission rules behave:
// throttle, stall, bank-to-turn, ring threading, fuel, cargo and landings,
// plus the entry files the gate expects. Run: node test.mjs

import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createFlightState, stepFlight, ringCrossingVerdict, landingVerdict,
  overRunwayStrip, fuelBurnPerSecond, applyRingRefuel, STALL_SPEED_KT,
} from './game/src/flight-physics.js';
import {
  SORTIES, TOTAL_RINGS, objectiveBriefing, createCargoSack, stepCargoSack,
  predictCargoLanding, cargoDropVerdict, routeStarRating,
} from './game/src/missions-rings-cargo.js';
import { RUNWAY, MAIL_TARGET, terrainHeightAt } from './game/src/terrain-world.js';

const root = dirname(fileURLToPath(import.meta.url));
let passed = 0;
function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}
const fly = (plane, input, seconds, environment = {}) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    stepFlight(plane, input, 1 / 60, { timeSeconds: t, ...environment });
  }
  return plane;
};

// --- Throttle buys speed; idle throttle and a climb spend it.
{
  const fast = fly(createFlightState({ throttle: 1, speedKt: 90 }), {}, 6);
  const slow = fly(createFlightState({ throttle: 0.05, speedKt: 90 }), {}, 6);
  check('full throttle accelerates past idle throttle', fast.speedKt > slow.speedKt + 25);
  check('fuel burns faster at full throttle',
    fuelBurnPerSecond(1, 140) > fuelBurnPerSecond(0.4, 100) * 2);
}

// --- Stall: slow flight drops the nose and sinks until speed returns.
{
  const plane = createFlightState({ speedKt: STALL_SPEED_KT - 14, throttle: 0.1, pitchDeg: 14, y: 400 });
  fly(plane, { pitch: 1 }, 2.5);
  check('stalled wing drops the nose despite full back-stick', plane.pitchDeg < 2);
  check('stalled aeroplane sinks', plane.verticalSpeedMs < 0 || plane.y < 400);
}

// --- Bank becomes turn; released controls level the wings.
{
  const plane = createFlightState({ headingDeg: 0, speedKt: 110 });
  fly(plane, { bank: 1 }, 4);
  check('right bank turns the heading east of north', plane.headingDeg > 18 && plane.headingDeg < 160);
  const bankAfterTurn = plane.bankDeg;
  fly(plane, {}, 2.5);
  check('wings level themselves when released', Math.abs(plane.bankDeg) < Math.abs(bankAfterTurn));
}

// --- Fuel: the sortie clock, refilled only by threading rings.
{
  const plane = createFlightState({ fuel: 40, throttle: 0.8 });
  fly(plane, {}, 10);
  check('fuel drains in flight', plane.fuel < 40);
  const gained = applyRingRefuel(plane, 15);
  check('ring refuel adds its reward, capped at full', gained > 10 && plane.fuel <= 100);
  const dry = createFlightState({ fuel: 0.4, throttle: 1, speedKt: 120 });
  fly(dry, {}, 4);
  check('empty tank stops the engine', dry.engineOut === true && dry.fuel === 0);
}

// --- Rings: through the disc threads, beside it misses, short of it nothing.
{
  const ring = { x: 0, y: 200, z: 1000, radius: 55, flowDeg: 0 };
  const threaded = ringCrossingVerdict({ x: 4, y: 206, z: 960 }, { x: 5, y: 205, z: 1040 }, ring);
  check('crossing inside the disc threads the ring', threaded.threaded && threaded.centredness > 0.8);
  const wide = ringCrossingVerdict({ x: 120, y: 200, z: 960 }, { x: 122, y: 200, z: 1040 }, ring);
  check('crossing wide of the disc misses', wide.crossed && !wide.threaded);
  const short = ringCrossingVerdict({ x: 0, y: 200, z: 900 }, { x: 0, y: 200, z: 950 }, ring);
  check('not reaching the ring is no verdict', !short.crossed);
  check('route holds 12 rings over 3 sorties', TOTAL_RINGS === 12 && SORTIES.length === 3);
  check('rings narrow as sorties harden',
    SORTIES[2].rings[0].radius < SORTIES[0].rings[0].radius);
}

// --- Objectives walk rings -> cargo -> landing.
{
  const state = { sortieIndex: 0, ringIndex: 2, phase: 'rings', sacksLeft: 2, plane: createFlightState() };
  check('ring objective names the ring', objectiveBriefing(state).title.includes('RING 3'));
  state.phase = 'cargo';
  check('cargo objective names the drop', objectiveBriefing(state).title.includes('DROP THE MAIL'));
  state.phase = 'landing';
  check('landing objective names the strip', objectiveBriefing(state).title.includes('LIGHTHOUSE'));
}

// --- Cargo: parachute caps the fall, prediction matches the real drop.
{
  const plane = createFlightState({ x: MAIL_TARGET.x - 260, y: 230, z: MAIL_TARGET.z - 420, headingDeg: 32, speedKt: 96 });
  const predicted = predictCargoLanding(plane, 250, 5, terrainHeightAt);
  const sack = createCargoSack(plane);
  for (let i = 0; i < 1800 && sack.y > terrainHeightAt(sack.x, sack.z) + 1; i++) {
    stepCargoSack(sack, 1 / 30, 250, 5);
  }
  check('parachute opens and caps descent', sack.canopyOpen && sack.vy > -9);
  check('predicted landing matches the flown drop',
    Math.hypot(predicted.x - sack.x, predicted.z - sack.z) < 6);
  const onPlaza = cargoDropVerdict({ x: MAIL_TARGET.x + 10, z: MAIL_TARGET.z - 8 });
  check('sack on the plaza is delivered', onPlaza.delivered && onPlaza.bullseye);
  const inSea = cargoDropVerdict({ x: MAIL_TARGET.x + 600, z: MAIL_TARGET.z });
  check('sack far from the plaza is lost', !inSea.delivered);
}

// --- Landings: slow, flat and aligned greases; fast and sideways crashes.
{
  const gentle = landingVerdict(
    createFlightState({ speedKt: 84, verticalSpeedMs: -2, bankDeg: 3, headingDeg: 2 }), RUNWAY);
  check('slow flat aligned arrival greases', gentle.grade === 'greased' && gentle.damage === 0);
  const firm = landingVerdict(
    createFlightState({ speedKt: 96, verticalSpeedMs: -4.4, bankDeg: 6, headingDeg: 8 }), RUNWAY);
  check('firm arrival costs a little hull', firm.grade === 'firm' && firm.damage > 0);
  const wreck = landingVerdict(
    createFlightState({ speedKt: 145, verticalSpeedMs: -13, bankDeg: 30, headingDeg: 70 }), RUNWAY);
  check('fast sideways arrival crashes', wreck.grade === 'crash');
  check('runway rectangle contains its centre',
    overRunwayStrip({ x: RUNWAY.x, z: RUNWAY.z }, RUNWAY));
  check('harbour plaza is not the runway',
    !overRunwayStrip({ x: MAIL_TARGET.x, z: MAIL_TARGET.z }, RUNWAY));
}

// --- Star rating rewards score, rings and an intact hull.
{
  check('perfect route earns three stars',
    routeStarRating({ score: 12000, ringsThreaded: 12, damage: 0, sortiesFlown: 3 }) === 3);
  check('barely-home route earns one star',
    routeStarRating({ score: 1800, ringsThreaded: 4, damage: 70, sortiesFlown: 3 }) === 1);
}

// --- Entry files exist and stay inside the gate's shape.
{
  const required = [
    'game/index.html', 'game/src/main.js', 'game/src/flight-physics.js',
    'game/src/terrain-world.js', 'game/src/render-sky-terrain.js',
    'game/src/aircraft-art.js', 'game/src/cockpit-instruments.js',
    'game/src/hud-tapes.js', 'game/src/missions-rings-cargo.js',
    'game/src/input-controls.js', 'game/src/audio-engine.js',
    'game/src/shot-scenes.js', 'main.ts', 'vendor/makefun-game.ts', 'LICENSE',
    'screenshots/1-cover.jpg', 'screenshots/2-cockpit.jpg',
    'screenshots/3-cargo.jpg', 'screenshots/4-landing.jpg',
  ];
  for (const file of required) check(`entry file present: ${file}`, existsSync(join(root, file)));
  const indexHtml = readFileSync(join(root, 'game/index.html'), 'utf8');
  check('index loads the game module', indexHtml.includes('./src/main.js'));
  check('index loads nothing over the network', !/https?:\/\//.test(indexHtml));
  for (const shot of required.filter((file) => file.endsWith('.jpg'))) {
    check(`screenshot within 256 KiB: ${shot}`, statSync(join(root, shot)).size <= 262144);
  }
}

console.log(`\nSKYWARD POST: all ${passed} checks passed.`);
