// missions-rings-cargo.js — the postal route itself: three sorties, twelve
// refuelling rings, a parachute mail drop and a lighthouse landing in each.
// The twist is physical and visible: the giant glowing rings ARE the fuel
// stations, so the route you fly is the fuel decision you make.

import { MAIL_TARGET, RUNWAY } from './terrain-world.js';
import { clampFlightValue, distanceBetweenMetres } from './flight-physics.js';

// Ring flowDeg is the direction traffic threads the ring; radius shrinks and
// the fuel reward grows as the sorties harden.
export const SORTIES = [
  {
    name: 'Sortie 1 — Golden Post', weather: 'golden',
    windDeg: 250, windKt: 5, gustStrength: 0.4, startFuel: 74,
    brief: 'Thread 4 rings, drop the mail on Harbour Plaza, land by the light.',
    rings: [
      { x: 30, y: 195, z: 560, radius: 58, flowDeg: 4, fuelReward: 15 },
      { x: 330, y: 240, z: 1180, radius: 56, flowDeg: 26, fuelReward: 15 },
      { x: -140, y: 275, z: 1780, radius: 54, flowDeg: -38, fuelReward: 16 },
      { x: 210, y: 225, z: 2320, radius: 52, flowDeg: 32, fuelReward: 16 },
    ],
  },
  {
    name: 'Sortie 2 — Ember Post', weather: 'dusk',
    windDeg: 285, windKt: 9, gustStrength: 1.1, startFuel: 70,
    brief: 'Dusk rings run narrower. The town lights mark your drop.',
    rings: [
      { x: -220, y: 215, z: 520, radius: 50, flowDeg: -18, fuelReward: 17 },
      { x: 260, y: 300, z: 1120, radius: 48, flowDeg: 38, fuelReward: 17 },
      { x: -330, y: 250, z: 1720, radius: 47, flowDeg: -44, fuelReward: 18 },
      { x: 90, y: 205, z: 2300, radius: 46, flowDeg: 24, fuelReward: 18 },
    ],
  },
  {
    name: 'Sortie 3 — Storm Post', weather: 'storm',
    windDeg: 310, windKt: 14, gustStrength: 2.3, startFuel: 68,
    brief: 'Storm gusts shove the nose. Thread tight rings or glide home dry.',
    rings: [
      { x: 260, y: 235, z: 500, radius: 44, flowDeg: 24, fuelReward: 19 },
      { x: -300, y: 320, z: 1100, radius: 42, flowDeg: -46, fuelReward: 19 },
      { x: 330, y: 265, z: 1700, radius: 41, flowDeg: 42, fuelReward: 20 },
      { x: -60, y: 215, z: 2280, radius: 40, flowDeg: -20, fuelReward: 20 },
    ],
  },
];

export const TOTAL_RINGS = SORTIES.reduce((sum, sortie) => sum + sortie.rings.length, 0);
export const MAIL_SACKS_PER_SORTIE = 2;

// The current objective in plain pilot language, for the mission banner.
export function objectiveBriefing(state) {
  const sortie = SORTIES[state.sortieIndex];
  if (state.phase === 'rings') {
    const ring = sortie.rings[state.ringIndex];
    return {
      kind: 'ring',
      title: `THREAD RING ${state.ringIndex + 1} OF ${sortie.rings.length}`,
      detail: `Gold ring = fuel station · +${ring.fuelReward} fuel`,
      target: ring,
    };
  }
  if (state.phase === 'cargo') {
    return {
      kind: 'cargo',
      title: 'DROP THE MAIL — SPACE',
      detail: `Space: parachute mail onto ${MAIL_TARGET.name}`,
      target: MAIL_TARGET,
    };
  }
  if (state.phase === 'landing') {
    return {
      kind: 'landing',
      title: 'LAND ON LIGHTHOUSE STRIP',
      detail: 'Below 95 kt · gentle sink · wings level',
      target: { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z - RUNWAY.length / 2 },
    };
  }
  return { kind: 'done', title: 'ROUTE COMPLETE', detail: '', target: null };
}

export function objectiveDistanceMetres(state) {
  const objective = objectiveBriefing(state);
  if (!objective.target) return 0;
  return Math.round(distanceBetweenMetres(state.plane, objective.target));
}

// Score for threading a ring: base, plus how centred, plus fuel discipline.
export function ringThreadScore(centredness, fuelAfter) {
  return Math.round(300 + centredness * 350 + Math.max(0, 40 - fuelAfter) * 2);
}

export function mailDropScore(distanceFromPlazaCentre) {
  return Math.round(clampFlightValue(900 - distanceFromPlazaCentre * 6, 150, 900));
}

export function landingScore(grade, fuelRemaining) {
  const base = { greased: 1000, firm: 650, rough: 300, crash: 0 }[grade] ?? 0;
  return base + Math.round(fuelRemaining * 4);
}

// A falling mail sack: thrown with the aeroplane's velocity, then the
// parachute caps its descent and the wind walks it sideways. Where it will
// land is predictable, which is what makes the drop a skill shot.
export function createCargoSack(plane) {
  const forwardSpeed = plane.speedKt * 0.514444;
  const rad = plane.headingDeg * Math.PI / 180;
  return {
    x: plane.x, y: plane.y - 4, z: plane.z,
    vx: Math.sin(rad) * forwardSpeed, vz: Math.cos(rad) * forwardSpeed,
    vy: plane.verticalSpeedMs, canopyOpen: false, landed: false,
  };
}

export function stepCargoSack(sack, dt, windDeg, windKt) {
  if (sack.landed) return sack;
  const windRad = windDeg * Math.PI / 180;
  const windMs = windKt * 0.514444;
  if (!sack.canopyOpen && sack.vy < -7) sack.canopyOpen = true;
  const drag = sack.canopyOpen ? 0.55 : 0.06;
  sack.vx += ((Math.sin(windRad) * windMs) - sack.vx) * drag * dt;
  sack.vz += ((Math.cos(windRad) * windMs) - sack.vz) * drag * dt;
  const terminalSink = sack.canopyOpen ? -6.2 : -42;
  sack.vy += (terminalSink - sack.vy) * (sack.canopyOpen ? 1.6 : 0.25) * dt;
  sack.x += sack.vx * dt;
  sack.y += sack.vy * dt;
  sack.z += sack.vz * dt;
  return sack;
}

// Predict the sack's landing spot from the aeroplane's present state, for the
// drop reticle painted on the ground. Same integrator, run ahead silently.
export function predictCargoLanding(plane, windDeg, windKt, groundHeightAt) {
  const sack = createCargoSack(plane);
  for (let i = 0; i < 2400; i++) {
    stepCargoSack(sack, 1 / 30, windDeg, windKt);
    if (sack.y <= groundHeightAt(sack.x, sack.z) + 1) break;
  }
  return { x: sack.x, z: sack.z };
}

export function cargoDropVerdict(sack) {
  const distance = Math.hypot(sack.x - MAIL_TARGET.x, sack.z - MAIL_TARGET.z);
  return {
    distanceMetres: Math.round(distance),
    delivered: distance <= MAIL_TARGET.radius,
    bullseye: distance <= 32,
  };
}

// Star rating for a finished route: score, rings and hull all count.
export function routeStarRating({ score, ringsThreaded, damage, sortiesFlown }) {
  const maxScore = sortiesFlown * 4200;
  const share = score / Math.max(1, maxScore);
  const ringShare = ringsThreaded / TOTAL_RINGS;
  const hullShare = 1 - damage / 100;
  const merit = share * 0.55 + ringShare * 0.3 + hullShare * 0.15;
  if (merit >= 0.78) return 3;
  if (merit >= 0.52) return 2;
  return 1;
}
