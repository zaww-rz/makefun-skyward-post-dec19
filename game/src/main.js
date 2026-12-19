// main.js — SKYWARD POST orchestration: fixed-timestep flight, mission flow
// (rings → mail drop → lighthouse landing, three sorties), particles, screen
// shake and the render pass that stacks world, mailplane, instruments and HUD.

import {
  createFlightState, stepFlight, ringCrossingVerdict, landingVerdict,
  overRunwayStrip, applyDamage, applyRingRefuel, metresToFeet,
  headingVector, clampFlightValue,
} from './flight-physics.js';
import { WEATHERS, RUNWAY, MAIL_TARGET, terrainHeightAt, WORLD_BOUND_METRES } from './terrain-world.js';
import {
  SORTIES, MAIL_SACKS_PER_SORTIE, ringThreadScore, mailDropScore, landingScore,
  createCargoSack, stepCargoSack, predictCargoLanding, cargoDropVerdict, routeStarRating,
} from './missions-rings-cargo.js';
import { createCamera, drawCoastWorld, projectPoint } from './render-sky-terrain.js';
import { drawChaseMailplane, drawAircraftShadow, drawWingtipContrails } from './aircraft-art.js';
import { drawChaseInstrumentStrip, drawFullCockpit } from './cockpit-instruments.js';
import {
  drawSpeedAndAltitudeTapes, drawHeadingTape, drawMissionBanner, drawScoreCluster,
  drawObjectiveMarker, drawCentreMessage, drawFloatingScores, drawTitleScreen,
  drawPauseAndHelp, drawDebriefScreen, drawSortieCompleteBanner,
} from './hud-tapes.js';
import { createPilotInput } from './input-controls.js';
import { createAudioEngine } from './audio-engine.js';
import { applyShotScene } from './shot-scenes.js';

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;
const FIXED_STEP_SECONDS = 1 / 60;

const canvas = document.getElementById('skyward-post');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;

const audio = createAudioEngine();

function freshRouteState() {
  return {
    mode: 'title', // title | playing | paused | sortie-complete | won | lost
    helpOpen: false,
    shotMode: false,
    camera: 'chase',
    sortieIndex: 0,
    weatherKey: SORTIES[0].weather,
    phase: 'rings', // rings | cargo | landing | done
    ringIndex: 0,
    ringResults: [false, false, false, false],
    ringsThreaded: 0,
    score: 0,
    time: 0,
    sacksLeft: MAIL_SACKS_PER_SORTIE,
    cargo: null,
    dropPrediction: null,
    plane: createFlightState(),
    particles: [],
    floaters: [],
    trail: [],
    message: '',
    messageUntil: 0,
    lostReason: '',
    stars: 0,
    shakeTrauma: 0,
    lastMissAt: -99,
    lastWarningAt: -99,
    trailTimer: 0,
    predictionTimer: 0,
  };
}

const state = freshRouteState();
// Title backdrop: the mailplane already flying the golden coast.
Object.assign(state.plane, { x: 96, y: 228, z: 742, headingDeg: 27, bankDeg: -14, speedKt: 112, fuel: 57 });
state.ringResults = [true, false, false, false];
state.ringIndex = 1;

function startSortie(sortieIndex, keepScore) {
  const sortie = SORTIES[sortieIndex];
  state.sortieIndex = sortieIndex;
  state.weatherKey = sortie.weather;
  state.phase = 'rings';
  state.ringIndex = 0;
  state.ringResults = sortie.rings.map(() => false);
  state.sacksLeft = MAIL_SACKS_PER_SORTIE;
  state.cargo = null;
  state.dropPrediction = null;
  state.plane = createFlightState({ fuel: sortie.startFuel });
  state.particles = [];
  state.floaters = [];
  state.trail = [];
  state.shakeTrauma = 0;
  if (!keepScore) {
    state.score = 0;
    state.ringsThreaded = 0;
    state.time = 0;
  }
  state.mode = 'playing';
  showMessage(`✉ ${sortie.name.toUpperCase()} — ${sortie.brief}`, 4.2);
}

function showMessage(text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function addFloater(text, colour = '#ffd76a', size = 34) {
  state.floaters.push({
    text, colour, size,
    x: VIEW_WIDTH / 2 + (Math.random() - 0.5) * 180,
    y: VIEW_HEIGHT * 0.34,
    bornAt: state.time,
  });
}

function burstParticles(x, y, z, colour, count = 44, speed = 16) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const lift = (Math.random() - 0.5) * 2;
    state.particles.push({
      x, y, z,
      vx: Math.cos(angle) * speed * (0.4 + Math.random()),
      vy: lift * speed * 0.7,
      vz: Math.sin(angle) * speed * (0.4 + Math.random()),
      bornAt: state.time, life: 0.9 + Math.random() * 0.8,
      colour, size: 2.6 + Math.random() * 2.6,
    });
  }
}

function loseSortie(reason) {
  if (state.mode !== 'playing') return;
  state.mode = 'lost';
  state.lostReason = reason;
  state.shakeTrauma = 1;
  audio.crash();
  burstParticles(state.plane.x, state.plane.y + 4, state.plane.z, '#ff8a5c', 70, 22);
}

function handlePilotAction(action) {
  audio.unlock();
  if (action === 'toggle-mute') {
    audio.setMuted(!audio.isMuted());
    showMessage(audio.isMuted() ? '🔇 SOUND OFF' : '🔊 SOUND ON', 1.4);
    return;
  }
  if (action === 'toggle-camera' && (state.mode === 'playing' || state.mode === 'paused')) {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    showMessage(state.camera === 'cockpit' ? '🛩 COCKPIT VIEW' : '🛩 CHASE VIEW', 1.4);
    return;
  }
  if (action === 'toggle-pause') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') { state.mode = 'playing'; state.helpOpen = false; }
    return;
  }
  if (action === 'toggle-help') {
    if (state.mode === 'playing') { state.mode = 'paused'; state.helpOpen = true; }
    else if (state.mode === 'paused' && state.helpOpen) { state.mode = 'playing'; state.helpOpen = false; }
    return;
  }
  if (action === 'confirm' || action === 'confirm-or-drop') {
    if (state.mode === 'title') { startSortie(0, false); return; }
    if (state.mode === 'won' || state.mode === 'lost') { startSortie(0, false); return; }
    if (state.mode === 'sortie-complete') { startSortie(state.sortieIndex + 1, true); return; }
    if (action === 'confirm-or-drop' && state.mode === 'playing') releaseMailSack();
    return;
  }
  if (action === 'drop-cargo' && state.mode === 'playing') releaseMailSack();
}

const pilotInput = createPilotInput(canvas, handlePilotAction);

function releaseMailSack() {
  if (state.phase !== 'cargo' || state.cargo || state.sacksLeft <= 0) {
    if (state.phase === 'rings') showMessage('✉ MAIL STAYS ABOARD UNTIL THE RINGS ARE DONE', 1.8);
    return;
  }
  state.cargo = createCargoSack(state.plane);
  state.sacksLeft -= 1;
  audio.cargoReleased();
  showMessage('✉ MAIL AWAY!', 1.8);
}

function threadActiveRing(verdict) {
  const sortie = SORTIES[state.sortieIndex];
  const ring = sortie.rings[state.ringIndex];
  const gained = applyRingRefuel(state.plane, ring.fuelReward);
  state.ringResults[state.ringIndex] = true;
  state.ringsThreaded += 1;
  const points = ringThreadScore(verdict.centredness, state.plane.fuel);
  state.score += points;
  burstParticles(ring.x, ring.y, ring.z, '#ffc440', 52, 18);
  addFloater(`+${points}  ⛽+${Math.round(gained)} FUEL`, '#ffd76a', 36);
  audio.ringThreaded(verdict.centredness);
  state.ringIndex += 1;
  if (state.ringIndex >= sortie.rings.length) {
    state.phase = 'cargo';
    showMessage('✉ ALL RINGS THREADED — DROP THE MAIL ON HARBOUR PLAZA (SPACE)', 4);
  } else {
    showMessage(`⛽ RING ${state.ringIndex} THREADED — NEXT RING AHEAD`, 2.4);
  }
}

function updateCargo(dt) {
  if (!state.cargo) return;
  const sortie = SORTIES[state.sortieIndex];
  stepCargoSack(state.cargo, dt, sortie.windDeg, sortie.windKt);
  const groundY = terrainHeightAt(state.cargo.x, state.cargo.z);
  if (state.cargo.y > groundY + 1) return;
  state.cargo.y = groundY + 1;
  state.cargo.landed = true;
  const verdict = cargoDropVerdict(state.cargo);
  const sack = state.cargo;
  state.cargo = null;
  if (verdict.delivered) {
    const points = mailDropScore(verdict.distanceMetres);
    state.score += points;
    burstParticles(sack.x, sack.y + 8, sack.z, '#5dff8a', 46, 14);
    addFloater(`+${points} MAIL DELIVERED${verdict.bullseye ? ' — BULLSEYE!' : ''}`, '#5dff8a', 34);
    audio.cargoDelivered(verdict.bullseye);
    state.phase = 'landing';
    showMessage('✓ MAIL DELIVERED — LAND ON LIGHTHOUSE STRIP BEFORE THE TANK RUNS DRY', 4);
  } else {
    burstParticles(sack.x, sack.y + 5, sack.z, '#c9b48a', 30, 10);
    audio.cargoMissed();
    if (state.sacksLeft > 0) {
      showMessage(`✉ SACK DOWN ${verdict.distanceMetres} m FROM THE PLAZA — ONE SACK LEFT, LINE UP AGAIN`, 4);
    } else {
      loseSortie(`Both mail sacks missed Harbour Plaza (last one ${verdict.distanceMetres} m away).`);
    }
  }
}

function touchdownOnGround(groundY) {
  const plane = state.plane;
  if (overRunwayStrip(plane, RUNWAY, 6)) {
    if (state.phase !== 'landing') {
      // Bounced off the strip with the mail still aboard: costly, not fatal.
      plane.y = groundY + 26;
      plane.verticalSpeedMs = 4;
      plane.pitchDeg = 8;
      if (applyDamage(plane, 14)) { loseSortie('The airframe gave up after one bounce too many.'); return; }
      state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.55);
      audio.touchdown('rough');
      showMessage('⚠ MAIL FIRST — THE STRIP WAITS UNTIL THE DROP IS DONE', 3.2);
      return;
    }
    const verdict = landingVerdict(plane, RUNWAY);
    audio.touchdown(verdict.grade);
    if (verdict.grade === 'crash') {
      plane.damage = 100;
      loseSortie(`Crashed on Lighthouse Strip: ${verdict.reasons.join(', ')}.`);
      return;
    }
    if (applyDamage(plane, verdict.damage)) {
      loseSortie('Landed, but the battered airframe folded on rollout.');
      return;
    }
    const points = landingScore(verdict.grade, plane.fuel);
    state.score += points;
    addFloater(`+${points} ${verdict.grade.toUpperCase()} LANDING`, '#5dff8a', 36);
    burstParticles(plane.x, groundY + 6, plane.z, '#e8dcc0', 36, 12);
    if (state.sortieIndex >= SORTIES.length - 1) {
      state.phase = 'done';
      state.mode = 'won';
      state.stars = routeStarRating({
        score: state.score, ringsThreaded: state.ringsThreaded,
        damage: plane.damage, sortiesFlown: SORTIES.length,
      });
      audio.sortieComplete();
    } else {
      state.mode = 'sortie-complete';
      audio.sortieComplete();
    }
    return;
  }
  // Anywhere else, the ground is the end of the sortie — with the reason named.
  const overSea = groundY < 1.5;
  plane.damage = 100;
  loseSortie(overSea
    ? 'Ditched in the sea short of the lighthouse.'
    : plane.stalled
      ? 'Stalled into the hillside — speed is life.'
      : 'Flew into the terrain.');
}

function updateFlight(dt) {
  const sortie = SORTIES[state.sortieIndex];
  const plane = state.plane;
  const previous = { x: plane.x, y: plane.y, z: plane.z };
  const controls = pilotInput.readControls(performance.now());
  stepFlight(plane, controls, dt, {
    windDeg: sortie.windDeg, windKt: sortie.windKt,
    gustStrength: sortie.gustStrength, timeSeconds: state.time,
  });

  // Ring crossing: threaded, near miss, or flown past wide.
  if (state.phase === 'rings') {
    const ring = sortie.rings[state.ringIndex];
    const verdict = ringCrossingVerdict(previous, plane, ring);
    if (verdict.threaded) threadActiveRing(verdict);
    else if (verdict.nearMiss && state.time - state.lastMissAt > 3) {
      state.lastMissAt = state.time;
      audio.ringMissed();
      showMessage(`⛽ MISSED THE RING BY ${Math.round(verdict.radialMetres - ring.radius)} m — TURN BACK, FUEL IS BURNING`, 3);
    }
  }

  updateCargo(dt);

  // Drop reticle prediction while the mail is aboard.
  state.predictionTimer -= dt;
  if (state.phase === 'cargo' && !state.cargo && state.predictionTimer <= 0) {
    state.predictionTimer = 0.12;
    state.dropPrediction = predictCargoLanding(plane, sortie.windDeg, sortie.windKt, terrainHeightAt);
  }

  // Ground contact.
  const groundY = overRunwayStrip(plane, RUNWAY, 6) ? RUNWAY.elevation : terrainHeightAt(plane.x, plane.z);
  if (plane.y <= groundY + 2 && state.mode === 'playing') {
    plane.y = groundY + 2;
    touchdownOnGround(groundY);
  }

  // Soft world edge: the coast is the route; turn back before the open sea.
  if (Math.abs(plane.x) > WORLD_BOUND_METRES || plane.z > WORLD_BOUND_METRES || plane.z < -1400) {
    showMessage('🧭 OPEN SEA — TURN BACK TO THE LIGHTHOUSE COAST', 2.4);
    plane.x = clampFlightValue(plane.x, -WORLD_BOUND_METRES, WORLD_BOUND_METRES);
    plane.z = clampFlightValue(plane.z, -1400, WORLD_BOUND_METRES);
  }
  plane.y = Math.min(plane.y, 900);

  // Contrail history.
  state.trailTimer -= dt;
  if (state.trailTimer <= 0) {
    state.trailTimer = 0.09;
    const forward = headingVector(plane.headingDeg);
    state.trail.push({ x: plane.x, y: plane.y - 2, z: plane.z, sideX: forward.z, sideZ: -forward.x });
    if (state.trail.length > 26) state.trail.shift();
  }

  // Warning sounds, throttled so they nag rather than scream.
  if (state.time - state.lastWarningAt > 1.6) {
    if (plane.stalled) { audio.stallWarning(); state.lastWarningAt = state.time; }
    else if (plane.fuel < 18 && plane.fuel > 0) { audio.fuelWarning(); state.lastWarningAt = state.time; }
  }
  if (plane.stalled) state.shakeTrauma = Math.min(0.5, state.shakeTrauma + dt * 0.7);
}

function updateParticles(dt) {
  state.particles = state.particles.filter((particle) => state.time - particle.bornAt < particle.life);
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt - 3.2 * dt;
    particle.z += particle.vz * dt;
  }
  state.floaters = state.floaters.filter((floater) => state.time - floater.bornAt < 1.7);
}

function drawParticles(camera) {
  for (const particle of state.particles) {
    const point = projectPoint(camera, particle.x, particle.y, particle.z);
    if (!point.visible || point.depth < 14) continue;
    const age = (state.time - particle.bornAt) / particle.life;
    ctx.globalAlpha = clampFlightValue(1 - age, 0, 1);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(point.x, point.y, clampFlightValue(particle.size * point.scale, 1.4, 9), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function renderFrame() {
  const weather = WEATHERS[state.weatherKey];
  const camera = createCamera(state, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.save();
  // Trauma-squared shake: small bumps whisper, crashes shout.
  if (state.shakeTrauma > 0.01) {
    const shake = state.shakeTrauma * state.shakeTrauma * 17;
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  drawCoastWorld(ctx, camera, weather, state);
  drawParticles(camera);
  if (state.camera === 'chase') {
    drawAircraftShadow(ctx, camera, state);
    drawWingtipContrails(ctx, camera, state);
    drawChaseMailplane(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
    drawChaseInstrumentStrip(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
  } else {
    drawFullCockpit(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
  }
  ctx.restore();

  if (state.mode !== 'title') {
    drawMissionBanner(ctx, state, VIEW_WIDTH);
    drawScoreCluster(ctx, state, VIEW_WIDTH);
    drawHeadingTape(ctx, state, VIEW_WIDTH);
    drawSpeedAndAltitudeTapes(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
    drawObjectiveMarker(ctx, camera, state);
    drawCentreMessage(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
    drawFloatingScores(ctx, state);
  }
  if (state.mode === 'title') drawTitleScreen(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
  else if (state.mode === 'paused') drawPauseAndHelp(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
  else if (state.mode === 'won' || state.mode === 'lost') drawDebriefScreen(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);
  else if (state.mode === 'sortie-complete') drawSortieCompleteBanner(ctx, state, VIEW_WIDTH, VIEW_HEIGHT);

  // Vignette to seat the frame.
  const vignette = ctx.createRadialGradient(
    VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.52,
    VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.98);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(4,10,20,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

// Deterministic screenshot scenes: ?shot=cover|cockpit|cargo|landing&seed=1
const query = new URLSearchParams(window.location.search);
const shotName = query.get('shot');
if (shotName) applyShotScene(state, shotName);

// Read-only state hook for automated play-testing: progression, never control.
Object.defineProperty(window, '__gameState', {
  get() {
    return Object.freeze({
      mode: state.mode,
      phase: state.phase,
      sortie: state.sortieIndex + 1,
      ringIndex: state.ringIndex,
      ringsThreaded: state.ringsThreaded,
      score: state.score,
      speedKt: Math.round(state.plane.speedKt),
      altitudeFt: Math.round(metresToFeet(state.plane.y)),
      headingDeg: Math.round(state.plane.headingDeg),
      fuel: Math.round(state.plane.fuel),
      damage: Math.round(state.plane.damage),
      camera: state.camera,
      cargoState: state.cargo ? 'falling' : state.sacksLeft > 0 ? 'aboard' : 'gone',
      mailTarget: { x: MAIL_TARGET.x, z: MAIL_TARGET.z },
    });
  },
});

let lastTimestamp = performance.now();
let accumulator = 0;
function gameLoop(timestamp) {
  const frameSeconds = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!state.shotMode) {
    if (state.mode === 'playing') {
      accumulator += frameSeconds;
      while (accumulator >= FIXED_STEP_SECONDS) {
        state.time += FIXED_STEP_SECONDS;
        updateFlight(FIXED_STEP_SECONDS);
        updateParticles(FIXED_STEP_SECONDS);
        accumulator -= FIXED_STEP_SECONDS;
        if (state.mode !== 'playing') { accumulator = 0; break; }
      }
    } else if (state.mode === 'title') {
      state.time += frameSeconds; // prop, lanterns and lighthouse stay alive
    }
    state.shakeTrauma = Math.max(0, state.shakeTrauma - frameSeconds * 1.7);
    audio.updateFlightSound(state.plane, state.mode === 'playing');
  }
  renderFrame();
  requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);
