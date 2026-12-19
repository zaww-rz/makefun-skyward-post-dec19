// shot-scenes.js — deterministic staged scenes for the entry screenshots
// (?shot=cover|cockpit|cargo|landing&seed=1). Each scene places the real
// aeroplane, rings, cargo and weather in a genuine mid-mission state and
// freezes time, so the screenshots are renders of the game itself.

function ringBurstParticles(ring, colour) {
  const particles = [];
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2;
    particles.push({
      x: ring.x + Math.cos(angle) * ring.radius * 0.92,
      y: ring.y + Math.sin(angle) * ring.radius * 0.92,
      z: ring.z + Math.sin(angle * 3) * 9,
      vx: Math.cos(angle) * 13, vy: Math.sin(angle) * 13, vz: 4,
      bornAt: 0, life: 1.4, colour, size: 3.4,
    });
  }
  return particles;
}

export function applyShotScene(state, shotName) {
  state.shotMode = true;
  state.mode = 'playing';
  state.helpOpen = false;

  if (shotName === 'cover') {
    // Golden morning, banked toward the second gold ring with the coast,
    // harbour town and snow peak spread below: the whole game in one frame.
    state.sortieIndex = 0;
    state.weatherKey = 'golden';
    state.phase = 'rings';
    state.ringIndex = 1;
    state.ringResults = [true, false, false, false];
    state.ringsThreaded = 1;
    state.score = 1480;
    state.time = 38.4;
    state.camera = 'chase';
    Object.assign(state.plane, {
      x: 168, y: 232, z: 902, headingDeg: 30, pitchDeg: 3, bankDeg: -14,
      speedKt: 112, throttle: 0.68, fuel: 57, damage: 0, verticalSpeedMs: 2.4,
    });
    state.message = '⛽ RING 1 THREADED — +15 FUEL';
    state.messageUntil = state.time + 3;
    state.floaters = [{ text: '+612', x: 884, y: 330, bornAt: state.time - 0.35, size: 40, colour: '#ffd76a' }];
    state.particles = ringBurstParticles({ x: 30, y: 195, z: 560, radius: 58 }, '#ffc440');
    seedTrailBehind(state);
    return true;
  }

  if (shotName === 'cockpit') {
    // Ember dusk on final approach: lit dashboard, yoke banked a touch,
    // lighthouse strip and its beam through the windshield.
    state.sortieIndex = 1;
    state.weatherKey = 'dusk';
    state.phase = 'landing';
    state.ringIndex = 4;
    state.ringResults = [true, true, true, true];
    state.ringsThreaded = 8;
    state.score = 6940;
    state.time = 212.7;
    state.camera = 'cockpit';
    Object.assign(state.plane, {
      x: -348, y: 102, z: 2980, headingDeg: 3, pitchDeg: -2, bankDeg: 6,
      speedKt: 91, throttle: 0.4, fuel: 33, damage: 9, verticalSpeedMs: -2.8,
    });
    state.message = 'FINAL — LIGHTHOUSE STRIP AHEAD';
    state.messageUntil = state.time + 3;
    state.floaters = [];
    state.particles = [];
    seedTrailBehind(state);
    return true;
  }

  if (shotName === 'cargo') {
    // The mail sack under its parachute, falling toward the painted plaza
    // while the harbour town lights up below.
    state.sortieIndex = 0;
    state.weatherKey = 'golden';
    state.phase = 'cargo';
    state.ringIndex = 4;
    state.ringResults = [true, true, true, true];
    state.ringsThreaded = 4;
    state.score = 3260;
    state.time = 96.2;
    state.camera = 'chase';
    state.sacksLeft = 1;
    Object.assign(state.plane, {
      x: -220, y: 215, z: 1750, headingDeg: 30, pitchDeg: 1, bankDeg: 10,
      speedKt: 98, throttle: 0.55, fuel: 46, damage: 0, verticalSpeedMs: 0.4,
    });
    state.cargo = {
      x: 260, y: 155, z: 2280, vx: 9, vz: 16, vy: -6.2,
      canopyOpen: true, landed: false,
    };
    state.dropPrediction = { x: 452, z: 2702 };
    state.message = '✉ MAIL AWAY — PLAZA BELOW';
    state.messageUntil = state.time + 3;
    state.floaters = [{ text: 'DROP!', x: 820, y: 286, bornAt: state.time - 0.3, size: 34, colour: '#ffffff' }];
    state.particles = [];
    seedTrailBehind(state);
    return true;
  }

  if (shotName === 'landing') {
    // Dusk approach over the water: glide gates, edge lights, lighthouse
    // beam and a fuel gauge that says land now.
    state.sortieIndex = 1;
    state.weatherKey = 'dusk';
    state.phase = 'landing';
    state.ringIndex = 4;
    state.ringResults = [true, true, true, true];
    state.ringsThreaded = 8;
    state.score = 7180;
    state.time = 238.9;
    state.camera = 'chase';
    Object.assign(state.plane, {
      x: -318, y: 104, z: 2880, headingDeg: 1, pitchDeg: -2, bankDeg: -5,
      speedKt: 88, throttle: 0.36, fuel: 24, damage: 9, verticalSpeedMs: -2.6,
    });
    state.message = 'FINAL — 88 KT · SINK GENTLE · WINGS LEVEL';
    state.messageUntil = state.time + 3;
    state.floaters = [];
    state.particles = [];
    seedTrailBehind(state);
    return true;
  }

  return false;
}

// A short contrail history behind the staged aeroplane, along its heading.
function seedTrailBehind(state) {
  const plane = state.plane;
  const rad = plane.headingDeg * Math.PI / 180;
  const forwardX = Math.sin(rad), forwardZ = Math.cos(rad);
  state.trail = [];
  for (let i = 14; i >= 1; i--) {
    state.trail.push({
      x: plane.x - forwardX * i * 17,
      y: plane.y - 2 + i * 0.35,
      z: plane.z - forwardZ * i * 17,
      sideX: forwardZ, sideZ: -forwardX,
    });
  }
}
