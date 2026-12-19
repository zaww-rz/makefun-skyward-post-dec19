// flight-physics.js — the aeroplane itself: throttle, lift, stall, bank-to-turn,
// fuel burn and landing judgement. Pure functions, no DOM, so test.mjs can fly
// the same code the browser flies.

export const STALL_SPEED_KT = 62;
export const MAX_SPEED_KT = 168;
export const CRUISE_THROTTLE = 0.62;

const DEG = Math.PI / 180;
export const clampFlightValue = (value, low, high) => Math.max(low, Math.min(high, value));
export const knotsToMetresPerSecond = (knots) => knots * 0.514444;
export const metresToFeet = (metres) => metres * 3.28084;

// Heading 0 = north (+z), 90 = east (+x), the compass convention pilots read.
export function headingVector(headingDeg) {
  const rad = headingDeg * DEG;
  return { x: Math.sin(rad), z: Math.cos(rad) };
}

export function normaliseHeading(headingDeg) {
  return ((headingDeg % 360) + 360) % 360;
}

// Smallest signed turn from one heading to another, in degrees (-180..180).
export function headingDifferenceDeg(fromDeg, toDeg) {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

export function bearingToDeg(fromX, fromZ, toX, toZ) {
  return normaliseHeading(Math.atan2(toX - fromX, toZ - fromZ) / DEG);
}

export function distanceBetweenMetres(a, b) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function createFlightState(overrides = {}) {
  return {
    x: 0, y: 185, z: -260,
    headingDeg: 4, pitchDeg: 2, bankDeg: 0,
    speedKt: 104, throttle: CRUISE_THROTTLE,
    verticalSpeedMs: 0, fuel: 74, damage: 0,
    stalled: false, engineOut: false, gustDeg: 0,
    ...overrides,
  };
}

// Fuel is the sortie clock: full throttle buys speed and climb, and pays for
// both. A threaded ring is the only refuel station on the coast.
export function fuelBurnPerSecond(throttle, speedKt) {
  return 0.16 + throttle * throttle * 0.78 + Math.max(0, speedKt - 120) * 0.0016;
}

export function applyRingRefuel(plane, ringReward) {
  const before = plane.fuel;
  plane.fuel = clampFlightValue(plane.fuel + ringReward, 0, 100);
  return plane.fuel - before;
}

// One fixed-timestep step. input = {pitch, bank, throttleDelta} each -1..1-ish;
// environment = {windDeg, windKt, gustStrength, timeSeconds}.
export function stepFlight(plane, input, dt, environment = {}) {
  const windDeg = environment.windDeg ?? 250;
  const windKt = environment.windKt ?? 6;
  const gustStrength = environment.gustStrength ?? 0;
  const t = environment.timeSeconds ?? 0;

  // Throttle lever: R/F, Shift/Ctrl or the mouse wheel move it and it stays.
  plane.throttle = clampFlightValue(plane.throttle + (input.throttleDelta ?? 0) * dt, 0, 1);
  if (plane.fuel <= 0) { plane.fuel = 0; plane.engineOut = true; }
  const thrust = plane.engineOut ? 0 : plane.throttle;

  // Bank: ailerons roll toward the commanded bank, then the wing levels itself
  // slowly when released, so a turn is held, not tapped.
  const targetBank = clampFlightValue((input.bank ?? 0) * 52, -58, 58);
  const bankRate = (input.bank ?? 0) === 0 ? 34 : 95;
  plane.bankDeg += clampFlightValue(targetBank - plane.bankDeg, -bankRate * dt, bankRate * dt);

  // Pitch: elevator moves the nose; speed decides whether the wing agrees.
  const pitchCommand = clampFlightValue(input.pitch ?? 0, -1, 1);
  plane.pitchDeg += pitchCommand * 26 * dt;
  plane.pitchDeg += (0.5 - plane.pitchDeg) * 0.22 * dt; // gentle trim toward level
  plane.pitchDeg = clampFlightValue(plane.pitchDeg, -26, 24);

  // Stall: below the wing's speed the nose drops on its own and lift fades.
  plane.stalled = plane.speedKt < STALL_SPEED_KT;
  if (plane.stalled) {
    plane.pitchDeg = Math.max(-24, plane.pitchDeg - 30 * dt);
  }

  // Speed: thrust pushes, drag and climbing pull back, diving gives it back.
  const thrustAccel = thrust * 15.5;
  const dragAccel = 0.00085 * plane.speedKt * plane.speedKt + Math.abs(plane.bankDeg) * 0.045;
  const gravityAccel = -Math.sin(plane.pitchDeg * DEG) * 21;
  plane.speedKt = clampFlightValue(
    plane.speedKt + (thrustAccel - dragAccel + gravityAccel) * dt, 28, MAX_SPEED_KT);

  // Turn: banked lift curves the flight path; faster means a wider arc.
  const turnRateDeg = Math.tan(plane.bankDeg * DEG) * 1091 / Math.max(55, plane.speedKt);
  // Gusts shove the nose around; the pilot corrects, the heading tape shows it.
  plane.gustDeg = Math.sin(t * 0.9) * gustStrength + Math.sin(t * 2.37 + 1.7) * gustStrength * 0.55;
  plane.headingDeg = normaliseHeading(plane.headingDeg + (turnRateDeg + plane.gustDeg * 0.35) * dt);

  // Climb: pitch and spare speed become vertical speed; a stall sinks.
  const liftFactor = clampFlightValue((plane.speedKt - 46) / 58, 0, 1.15);
  const climbFromPitch = Math.sin(plane.pitchDeg * DEG) * knotsToMetresPerSecond(plane.speedKt) * 0.82;
  const sinkWhenStalled = plane.stalled ? -9.5 : 0;
  const powerClimb = (thrust - 0.52) * 4.0 * liftFactor;
  plane.verticalSpeedMs = climbFromPitch * liftFactor + powerClimb + sinkWhenStalled;
  plane.y += plane.verticalSpeedMs * dt;

  // Ground track: heading vector plus the wind pushing the airframe sideways.
  const forward = headingVector(plane.headingDeg);
  const wind = headingVector(windDeg);
  const airspeedMs = knotsToMetresPerSecond(plane.speedKt);
  const windMs = knotsToMetresPerSecond(windKt);
  plane.x += (forward.x * airspeedMs + wind.x * windMs) * dt;
  plane.z += (forward.z * airspeedMs + wind.z * windMs) * dt;

  if (!plane.engineOut) plane.fuel = Math.max(0, plane.fuel - fuelBurnPerSecond(thrust, plane.speedKt) * dt);
  return plane;
}

// Did the flight path thread the ring? The ring is a disc: its centre, its
// radius and the direction traffic flows through it. Crossing the disc plane
// inside the radius threads it; crossing near it is a visible miss.
export function ringCrossingVerdict(previous, current, ring) {
  const normal = headingVector(ring.flowDeg);
  const signedBefore = (previous.x - ring.x) * normal.x + (previous.z - ring.z) * normal.z;
  const signedAfter = (current.x - ring.x) * normal.x + (current.z - ring.z) * normal.z;
  if (signedBefore === 0 || Math.sign(signedBefore) === Math.sign(signedAfter)) {
    return { crossed: false, threaded: false, radialMetres: Infinity };
  }
  const fraction = Math.abs(signedBefore) / (Math.abs(signedBefore) + Math.abs(signedAfter));
  const crossX = previous.x + (current.x - previous.x) * fraction;
  const crossY = previous.y + (current.y - previous.y) * fraction;
  const crossZ = previous.z + (current.z - previous.z) * fraction;
  // Radial distance inside the disc: sideways offset plus height offset.
  const sideX = crossX - ring.x, sideZ = crossZ - ring.z;
  const alongNormal = sideX * normal.x + sideZ * normal.z;
  const lateral = Math.hypot(sideX - alongNormal * normal.x, sideZ - alongNormal * normal.z);
  const radialMetres = Math.hypot(lateral, crossY - ring.y);
  return {
    crossed: true,
    threaded: radialMetres <= ring.radius,
    nearMiss: radialMetres <= ring.radius * 1.9,
    radialMetres,
    centredness: clampFlightValue(1 - radialMetres / ring.radius, 0, 1),
  };
}

// Touchdown judgement: the runway forgives a slow, flat, aligned arrival and
// nothing else. Returns 'greased' | 'firm' | 'rough' | 'crash' with reasons.
export function landingVerdict(plane, runway) {
  const reasons = [];
  const alignment = Math.abs(headingDifferenceDeg(plane.headingDeg, runway.headingDeg));
  const reciprocal = Math.abs(headingDifferenceDeg(plane.headingDeg, runway.headingDeg + 180));
  const offAxisDeg = Math.min(alignment, reciprocal);
  if (offAxisDeg > 26) reasons.push('crossed the strip sideways');
  if (plane.speedKt > 118) reasons.push('far too fast');
  else if (plane.speedKt > 98) reasons.push('fast');
  if (plane.verticalSpeedMs < -8.5) reasons.push('dropped it in');
  else if (plane.verticalSpeedMs < -5) reasons.push('heavy sink');
  if (Math.abs(plane.bankDeg) > 20) reasons.push('wing down');
  if (offAxisDeg > 40 || plane.speedKt > 132 || plane.verticalSpeedMs < -12 || Math.abs(plane.bankDeg) > 34) {
    return { grade: 'crash', damage: 100, reasons };
  }
  if (reasons.length === 0 && plane.speedKt <= 92 && plane.verticalSpeedMs >= -3.4) {
    return { grade: 'greased', damage: 0, reasons: ['greased it on'] };
  }
  if (plane.speedKt > 108 || plane.verticalSpeedMs < -7 || Math.abs(plane.bankDeg) > 15) {
    return { grade: 'rough', damage: 34, reasons };
  }
  return { grade: 'firm', damage: 9, reasons: reasons.length ? reasons : ['firm arrival'] };
}

// Is the aeroplane over the runway rectangle (with a little grass margin)?
export function overRunwayStrip(plane, runway, marginMetres = 0) {
  const along = headingVector(runway.headingDeg);
  const dx = plane.x - runway.x, dz = plane.z - runway.z;
  const alongMetres = dx * along.x + dz * along.z;
  const acrossMetres = Math.abs(dx * along.z - dz * along.x);
  return Math.abs(alongMetres) <= runway.length / 2 + marginMetres
    && acrossMetres <= runway.width / 2 + marginMetres;
}

export function applyDamage(plane, amount) {
  plane.damage = clampFlightValue(plane.damage + amount, 0, 100);
  return plane.damage >= 100;
}
