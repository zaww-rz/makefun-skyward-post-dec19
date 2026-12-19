// hud-tapes.js — the glass-cockpit overlay: speed and altitude tapes, the
// heading strip with its objective bug, mission banner, score, warnings and
// the title / pause / debrief screens. Altitude, speed and heading are always
// readable, in every view, at screenshot size.

import { objectiveBriefing, objectiveDistanceMetres, SORTIES, TOTAL_RINGS } from './missions-rings-cargo.js';
import { projectPoint } from './render-sky-terrain.js';
import { CONTROL_LINES } from './input-controls.js';
import {
  clampFlightValue, metresToFeet, bearingToDeg, headingDifferenceDeg, normaliseHeading,
} from './flight-physics.js';

function roundedPanel(ctx, x, y, width, height, radius, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
}

function hudText(ctx, text, x, y, size, colour = '#ffffff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(8,18,32,0.55)';
  ctx.fillText(text, x + 1.6, y + 1.6);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

// Vertical tape: current value boxed in the middle, scale scrolling past it.
function drawVerticalTape(ctx, x, centreY, height, value, step, format, label, dangerBelow = null) {
  const width = 86;
  roundedPanel(ctx, x - width / 2, centreY - height / 2, width, height, 10, 'rgba(8,20,36,0.58)');
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x - width / 2, centreY - height / 2, width, height, 10);
  ctx.clip();
  const pixelsPerStep = 34;
  const firstStep = Math.floor((value - (height / 2 / pixelsPerStep) * step) / step);
  const lastStep = Math.ceil((value + (height / 2 / pixelsPerStep) * step) / step);
  for (let mark = firstStep; mark <= lastStep; mark++) {
    const markValue = mark * step;
    if (markValue < 0) continue;
    const y = centreY - ((markValue - value) / step) * pixelsPerStep;
    const major = mark % 2 === 0;
    ctx.strokeStyle = dangerBelow !== null && markValue < dangerBelow
      ? 'rgba(255,92,72,0.95)' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x - width / 2 + 6, y);
    ctx.lineTo(x - width / 2 + (major ? 24 : 16), y);
    ctx.stroke();
    if (major) hudText(ctx, format(markValue), x + width / 2 - 8, y + 5, 15, '#eaf4ff', 'right', 700);
  }
  ctx.restore();
  // Current-value box with a pointer.
  roundedPanel(ctx, x - width / 2 - 4, centreY - 19, width + 8, 38, 8, 'rgba(10,26,46,0.92)');
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - width / 2 - 4, centreY - 19, width + 8, 38, 8);
  ctx.stroke();
  hudText(ctx, format(Math.round(value)), x, centreY + 8, 24, '#ffd76a', 'center', 900);
  hudText(ctx, label, x, centreY - height / 2 - 10, 14, '#cfe6ff', 'center', 800);
}

export function drawSpeedAndAltitudeTapes(ctx, state, width, height) {
  const tapeCentreY = height * 0.45;
  const tapeHeight = height * 0.38;
  drawVerticalTape(ctx, 74, tapeCentreY, tapeHeight, state.plane.speedKt, 10,
    (value) => String(value), 'SPEED KT', 62);
  drawVerticalTape(ctx, width - 74, tapeCentreY, tapeHeight,
    Math.max(0, metresToFeet(state.plane.y)), 200,
    (value) => String(value), 'ALTITUDE FT');
}

// Heading strip across the top, with a gold bug where the objective lies.
export function drawHeadingTape(ctx, state, width) {
  const stripWidth = 452;
  const stripX = width / 2 - stripWidth / 2;
  const stripY = 14;
  roundedPanel(ctx, stripX, stripY, stripWidth, 46, 10, 'rgba(8,20,36,0.6)');
  const heading = state.plane.headingDeg;
  const pixelsPerDegree = stripWidth / 90;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(stripX, stripY, stripWidth, 46, 10);
  ctx.clip();
  for (let mark = -50; mark <= 50; mark += 5) {
    const markHeading = normaliseHeading(Math.round((heading + mark) / 5) * 5);
    const offset = headingDifferenceDeg(heading, markHeading);
    const x = width / 2 + offset * pixelsPerDegree;
    const major = markHeading % 30 === 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, stripY + 30);
    ctx.lineTo(x, stripY + (major ? 16 : 23));
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[markHeading]
        ?? String(markHeading / 10).padStart(2, '0');
      hudText(ctx, label, x, stripY + 14, 15, '#ffffff', 'center', 800);
    }
  }
  // Objective bug: turn until the gold diamond sits under the centre caret.
  const objective = objectiveBriefing(state);
  if (objective.target) {
    const bearing = bearingToDeg(state.plane.x, state.plane.z, objective.target.x, objective.target.z);
    const offset = clampFlightValue(headingDifferenceDeg(heading, bearing), -46, 46);
    const bugX = width / 2 + offset * pixelsPerDegree;
    ctx.fillStyle = '#ffc440';
    ctx.beginPath();
    ctx.moveTo(bugX, stripY + 32);
    ctx.lineTo(bugX + 9, stripY + 41);
    ctx.lineTo(bugX, stripY + 50);
    ctx.lineTo(bugX - 9, stripY + 41);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Centre caret and digital heading.
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 9, stripY + 46);
  ctx.lineTo(width / 2 + 9, stripY + 46);
  ctx.lineTo(width / 2, stripY + 58);
  ctx.closePath();
  ctx.fill();
  roundedPanel(ctx, width / 2 - 44, stripY + 58, 88, 32, 8, 'rgba(10,26,46,0.92)');
  hudText(ctx, `${String(Math.round(heading)).padStart(3, '0')}°`, width / 2, stripY + 82, 22, '#ffd76a', 'center', 900);
}

export function drawMissionBanner(ctx, state, width) {
  const sortie = SORTIES[state.sortieIndex];
  const objective = objectiveBriefing(state);
  const distance = objectiveDistanceMetres(state);
  roundedPanel(ctx, 18, 14, 396, 112, 14, 'rgba(8,20,36,0.66)');
  ctx.strokeStyle = 'rgba(255,196,64,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(18, 14, 396, 112, 14);
  ctx.stroke();
  hudText(ctx, `✉ ${sortie.name.toUpperCase()}`, 34, 40, 16, '#ffd76a');
  hudText(ctx, objective.title, 34, 69, 24, '#ffffff');
  hudText(ctx, `${objective.detail}`, 34, 92, 15, '#cfe6ff', 'left', 600);
  // Fuel bar inside the banner: the decision the rings exist to solve.
  const barX = 34, barY = 108, barWidth = 264;
  roundedPanel(ctx, barX, barY, barWidth, 0.1, 1, 'rgba(0,0,0,0)');
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.roundRect(barX, barY, barWidth, 8, 4); ctx.fill();
  const fuelFraction = clampFlightValue(state.plane.fuel / 100, 0, 1);
  ctx.fillStyle = state.plane.fuel < 22 ? '#ff5c48' : state.plane.fuel < 42 ? '#ffb03a' : '#5dff8a';
  ctx.beginPath();
  ctx.roundRect(barX, barY, Math.max(8, barWidth * fuelFraction), 8, 4);
  ctx.fill();
  hudText(ctx, `⛽ ${Math.round(state.plane.fuel)}%`, 398, barY + 6, 17,
    state.plane.fuel < 22 ? '#ff8a7a' : '#cfe6ff', 'right', 900);
  void width;
  void distance;
}

export function drawScoreCluster(ctx, state, width) {
  const minutes = Math.floor(state.time / 60);
  const seconds = Math.floor(state.time % 60);
  const clock = `${minutes}:${String(seconds).padStart(2, '0')}`;
  roundedPanel(ctx, width - 272, 14, 254, 112, 14, 'rgba(8,20,36,0.66)');
  hudText(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, width - 36, 48, 26, '#ffd76a', 'right', 900);
  hudText(ctx, `RINGS ${state.ringsThreaded}/${TOTAL_RINGS}  ·  ⏱ ${clock}`, width - 36, 78, 17, '#ffffff', 'right');
  hudText(ctx, `SORTIE ${state.sortieIndex + 1}/3 · ${state.phase.toUpperCase()}`,
    width - 36, 104, 14, '#cfe6ff', 'right', 700);
}

// Diamond marker on the objective, clamped to the screen edge with an arrow
// when it is off-frame, so the next goal is never lost.
export function drawObjectiveMarker(ctx, camera, state) {
  const objective = objectiveBriefing(state);
  if (!objective.target || state.mode !== 'playing') return;
  const point = projectPoint(camera, objective.target.x, objective.target.y, objective.target.z);
  const margin = 90;
  const markerFloorY = state.camera === 'cockpit' ? camera.height * 0.46 : camera.height * 0.62;
  const onScreen = point.depth > 20
    && point.x > margin && point.x < camera.width - margin;
  const distance = objectiveDistanceMetres(state);
  if (onScreen && objective.kind === 'ring') return; // the ring wears its own label
  if (onScreen) {
    point.y = clampFlightValue(point.y, 150, markerFloorY);
    const pulse = 1 + Math.sin(state.time * 4) * 0.14;
    ctx.strokeStyle = '#ffc440';
    ctx.lineWidth = 3.4;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-15 * pulse, -15 * pulse, 30 * pulse, 30 * pulse);
    ctx.restore();
    hudText(ctx, `${distance} m`, point.x, point.y + 44, 17, '#ffd76a', 'center', 900);
    return;
  }
  const bearing = bearingToDeg(state.plane.x, state.plane.z, objective.target.x, objective.target.z);
  const relative = headingDifferenceDeg(state.plane.headingDeg, bearing);
  const angle = (relative - 90) * Math.PI / 180;
  const arrowX = camera.width / 2 + Math.cos(angle) * (camera.width * 0.36);
  const arrowY = camera.height * 0.42 + Math.sin(angle) * (camera.height * 0.3);
  ctx.save();
  ctx.translate(arrowX, arrowY);
  ctx.rotate(angle + Math.PI / 2);
  ctx.fillStyle = '#ffc440';
  ctx.beginPath();
  ctx.moveTo(0, -30); ctx.lineTo(20, 16); ctx.lineTo(0, 6); ctx.lineTo(-20, 16);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  hudText(ctx, `${distance} m`, arrowX, arrowY + 44, 17, '#ffd76a', 'center', 900);
}

export function drawCentreMessage(ctx, state, width, height) {
  if (state.message && state.time < state.messageUntil) {
    const fade = clampFlightValue((state.messageUntil - state.time) / 0.5, 0, 1);
    ctx.globalAlpha = fade;
    ctx.font = '900 25px system-ui, sans-serif';
    const messageWidth = Math.min(860, ctx.measureText(state.message).width + 56);
    roundedPanel(ctx, width / 2 - messageWidth / 2, height * 0.185, messageWidth, 56, 14, 'rgba(8,20,36,0.72)');
    hudText(ctx, state.message, width / 2, height * 0.185 + 38, 25, '#ffffff', 'center', 900);
    ctx.globalAlpha = 1;
  }
  // Hard warnings flash where the pilot cannot miss them.
  const warnings = [];
  if (state.plane.stalled && state.mode === 'playing') warnings.push(['⚠ STALL — NOSE DOWN, ADD POWER', '#ff5c48']);
  else if (state.plane.fuel <= 0 && state.mode === 'playing') warnings.push(['⛽ ENGINE OUT — GLIDE TO THE STRIP', '#ff5c48']);
  else if (state.plane.fuel < 18 && state.mode === 'playing') warnings.push(['⛽ LOW FUEL — THREAD THE GOLD RING', '#ffb03a']);
  if (warnings.length && (state.time * 2.4) % 1 < 0.72) {
    hudText(ctx, warnings[0][0], width / 2, height * 0.16, 30, warnings[0][1], 'center', 900);
  }
}

export function drawFloatingScores(ctx, state) {
  for (const floater of state.floaters) {
    const age = state.time - floater.bornAt;
    if (age > 1.6) continue;
    ctx.globalAlpha = clampFlightValue(1 - age / 1.6, 0, 1);
    hudText(ctx, floater.text, floater.x, floater.y - age * 56, floater.size ?? 30,
      floater.colour ?? '#ffd76a', 'center', 900);
    ctx.globalAlpha = 1;
  }
}

export function drawTitleScreen(ctx, state, width, height) {
  const shade = ctx.createLinearGradient(0, 0, width * 0.72, 0);
  shade.addColorStop(0, 'rgba(6,16,34,0.82)');
  shade.addColorStop(0.75, 'rgba(6,16,34,0.45)');
  shade.addColorStop(1, 'rgba(6,16,34,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  hudText(ctx, '✉ SKYWARD POST', 56, 118, 74, '#ffd76a', 'left', 900);
  hudText(ctx, 'Thread 12 storm rings to refuel, drop the mail,', 60, 164, 27, '#ffffff', 'left', 700);
  hudText(ctx, 'land the lighthouse runway. 3 sorties, 1 coast.', 60, 200, 27, '#ffffff', 'left', 700);
  hudText(ctx, 'The gold rings ARE the fuel stations — miss one and the engine starves.',
    60, 240, 19, '#ffc440', 'left', 800);
  let lineY = 292;
  for (const [keys, meaning] of CONTROL_LINES) {
    hudText(ctx, keys, 60, lineY, 18, '#ffd76a', 'left', 800);
    hudText(ctx, meaning, 330, lineY, 18, '#eaf4ff', 'left', 600);
    lineY += 31;
  }
  const pulse = 0.72 + Math.sin(state.time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  roundedPanel(ctx, 56, lineY + 14, 470, 58, 14, '#d63c2a');
  hudText(ctx, '▶  ENTER / CLICK — TAKE OFF', 291, lineY + 53, 26, '#ffffff', 'center', 900);
  ctx.globalAlpha = 1;
}

export function drawPauseAndHelp(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(6,16,34,0.62)';
  ctx.fillRect(0, 0, width, height);
  hudText(ctx, state.helpOpen ? 'PILOT HANDBOOK' : 'PAUSED', width / 2, height * 0.24, 52, '#ffd76a', 'center', 900);
  let lineY = height * 0.34;
  for (const [keys, meaning] of CONTROL_LINES) {
    hudText(ctx, keys, width / 2 - 300, lineY, 20, '#ffd76a', 'left', 800);
    hudText(ctx, meaning, width / 2 - 30, lineY, 20, '#ffffff', 'left', 600);
    lineY += 36;
  }
  hudText(ctx, state.helpOpen ? 'H — back to the sky' : 'P — resume flying', width / 2, lineY + 26, 22, '#cfe6ff', 'center', 800);
}

export function drawDebriefScreen(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(6,16,34,0.58)';
  ctx.fillRect(0, 0, width, height);
  const panelWidth = 720, panelHeight = 430;
  const panelX = width / 2 - panelWidth / 2, panelY = height / 2 - panelHeight / 2;
  roundedPanel(ctx, panelX, panelY, panelWidth, panelHeight, 22, 'rgba(10,24,44,0.94)');
  ctx.strokeStyle = '#ffc440';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, panelWidth, panelHeight, 22);
  ctx.stroke();
  const won = state.mode === 'won';
  hudText(ctx, won ? '🏆 ROUTE COMPLETE — ALL MAIL DELIVERED' : '✉ SORTIE LOST',
    width / 2, panelY + 72, 36, won ? '#ffd76a' : '#ff8a7a', 'center', 900);
  if (!won && state.lostReason) {
    hudText(ctx, state.lostReason, width / 2, panelY + 116, 22, '#ffffff', 'center', 700);
  }
  if (won) {
    const stars = '★★★'.slice(0, state.stars) + '☆☆☆'.slice(0, 3 - state.stars);
    hudText(ctx, stars, width / 2, panelY + 138, 58, '#ffc440', 'center', 900);
  }
  const minutes = Math.floor(state.time / 60);
  const seconds = Math.floor(state.time % 60);
  const rows = [
    ['Final score', state.score.toLocaleString('en-US')],
    ['Rings threaded', `${state.ringsThreaded} / ${TOTAL_RINGS}`],
    ['Sorties flown', `${state.sortieIndex + 1} / 3`],
    ['Hull remaining', `${Math.round(100 - state.plane.damage)}%`],
    ['Route time', `${minutes}:${String(seconds).padStart(2, '0')}`],
  ];
  let rowY = panelY + 196;
  for (const [label, value] of rows) {
    hudText(ctx, label, panelX + 90, rowY, 22, '#cfe6ff', 'left', 700);
    hudText(ctx, value, panelX + panelWidth - 90, rowY, 22, '#ffd76a', 'right', 900);
    rowY += 40;
  }
  const pulse = 0.72 + Math.sin(state.time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  roundedPanel(ctx, width / 2 - 250, panelY + panelHeight - 76, 500, 54, 13, '#d63c2a');
  hudText(ctx, 'ENTER — FLY THE ROUTE AGAIN', width / 2, panelY + panelHeight - 40, 24, '#ffffff', 'center', 900);
  ctx.globalAlpha = 1;
}

export function drawSortieCompleteBanner(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(6,16,34,0.45)';
  ctx.fillRect(0, 0, width, height);
  hudText(ctx, `✓ ${SORTIES[state.sortieIndex].name.toUpperCase()} DELIVERED`,
    width / 2, height * 0.36, 46, '#5dff8a', 'center', 900);
  hudText(ctx, `Score ${state.score.toLocaleString('en-US')} · rings ${state.ringsThreaded}/${TOTAL_RINGS}`,
    width / 2, height * 0.36 + 52, 26, '#ffffff', 'center', 800);
  hudText(ctx, `Next: ${SORTIES[state.sortieIndex + 1].name} — ${SORTIES[state.sortieIndex + 1].brief}`,
    width / 2, height * 0.36 + 98, 22, '#ffd76a', 'center', 700);
  hudText(ctx, 'ENTER — NEXT SORTIE', width / 2, height * 0.36 + 156, 28, '#ffffff', 'center', 900);
}
