// aircraft-art.js — the Skyward Post mailplane in chase view: cream-and-red
// livery, spinning propeller arc, navigation lights, mail sacks strapped to
// the fuselage, contrails off the wingtips and its shadow racing below.

import { projectPoint } from './render-sky-terrain.js';
import { terrainHeightAt } from './terrain-world.js';
import { clampFlightValue } from './flight-physics.js';

// Soft shadow on sea or land, shrinking as the aeroplane climbs: the oldest
// altitude cue in flying, and the one that makes low passes feel low.
export function drawAircraftShadow(ctx, camera, state) {
  const plane = state.plane;
  const groundY = terrainHeightAt(plane.x, plane.z);
  const point = projectPoint(camera, plane.x, groundY + 1, plane.z);
  if (!point.visible || point.depth < 20) return;
  const heightAboveGround = Math.max(0, plane.y - groundY);
  const size = clampFlightValue(1500 / (heightAboveGround + 60), 8, 120);
  ctx.fillStyle = `rgba(10,25,40,${clampFlightValue(0.42 - heightAboveGround / 900, 0.06, 0.42)})`;
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, size, size * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wing bar of the shadow.
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, size * 1.5, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Twin contrails streaming from the wingtips, fed by the trail the main loop
// records behind the aeroplane.
export function drawWingtipContrails(ctx, camera, state) {
  if (!state.trail || state.trail.length < 3) return;
  for (const sideSign of [-1, 1]) {
    ctx.beginPath();
    let started = false;
    state.trail.forEach((crumb, index) => {
      const point = projectPoint(camera,
        crumb.x + sideSign * 15 * crumb.sideX, crumb.y, crumb.z + sideSign * 15 * crumb.sideZ);
      if (!point.visible) return;
      if (!started) { ctx.moveTo(point.x, point.y); started = true; }
      else ctx.lineTo(point.x, point.y);
      void index;
    });
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
}

// The mailplane from behind-above: big in frame, banked with the turn,
// pitching against the horizon, propeller a translucent arc of speed.
export function drawChaseMailplane(ctx, state, width, height) {
  const plane = state.plane;
  const centreX = width / 2;
  const centreY = height * 0.71 - plane.pitchDeg * 2.1
    + Math.sin(state.time * 7.3) * (plane.stalled ? 3.4 : 0.8);
  const span = width * 0.46;

  ctx.save();
  ctx.translate(centreX, centreY);
  ctx.rotate(plane.bankDeg * 0.82 * Math.PI / 180);

  drawPropellerArc(ctx, state, span);
  drawMainWing(ctx, span, state);
  drawTailFeathers(ctx, span);
  drawFuselage(ctx, span, state);
  drawCanopyAndPilot(ctx, span);
  drawMailSacksAndGear(ctx, span, state);
  drawNavigationLights(ctx, span, state);
  ctx.restore();
}

function drawPropellerArc(ctx, state, span) {
  const plane = state.plane;
  const radiusX = span * 0.21;
  const radiusY = span * 0.155;
  const hubY = -span * 0.145;
  // Translucent disc: the blur a real propeller makes at cruise rpm.
  const disc = ctx.createRadialGradient(0, hubY, 4, 0, hubY, radiusX);
  disc.addColorStop(0, 'rgba(240,240,235,0.05)');
  disc.addColorStop(0.82, 'rgba(240,240,235,0.16)');
  disc.addColorStop(0.97, 'rgba(60,50,40,0.34)');
  disc.addColorStop(1, 'rgba(60,50,40,0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.ellipse(0, hubY, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  // Two blades caught mid-spin, angle from engine speed and time.
  const bladeAngle = state.time * (14 + plane.throttle * 30);
  ctx.strokeStyle = 'rgba(52,40,30,0.75)';
  ctx.lineWidth = span * 0.016;
  ctx.lineCap = 'round';
  for (const offset of [0, Math.PI]) {
    const angle = bladeAngle + offset;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * radiusX * 0.16, hubY + Math.sin(angle) * radiusY * 0.16);
    ctx.lineTo(Math.cos(angle) * radiusX * 0.96, hubY + Math.sin(angle) * radiusY * 0.96);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function drawMainWing(ctx, span, state) {
  const half = span / 2;
  const wingY = -span * 0.028;
  for (const sideSign of [-1, 1]) {
    // Tapered wing with a red tip and cream upper surface, shaded by bank.
    const gradient = ctx.createLinearGradient(0, wingY - span * 0.05, 0, wingY + span * 0.06);
    gradient.addColorStop(0, '#fdf6e3');
    gradient.addColorStop(0.7, '#f3e2b8');
    gradient.addColorStop(1, '#d9bd85');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(sideSign * span * 0.045, wingY - span * 0.052);
    ctx.lineTo(sideSign * half * 0.97, wingY - span * 0.018);
    ctx.quadraticCurveTo(sideSign * half, wingY + span * 0.012, sideSign * half * 0.94, wingY + span * 0.032);
    ctx.lineTo(sideSign * span * 0.05, wingY + span * 0.062);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Red tip band and aileron hinge line.
    ctx.fillStyle = '#d63c2a';
    ctx.beginPath();
    ctx.moveTo(sideSign * half * 0.8, wingY - span * 0.026);
    ctx.lineTo(sideSign * half * 0.97, wingY - span * 0.018);
    ctx.quadraticCurveTo(sideSign * half, wingY + span * 0.012, sideSign * half * 0.94, wingY + span * 0.032);
    ctx.lineTo(sideSign * half * 0.8, wingY + span * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,0.5)';
    ctx.beginPath();
    ctx.moveTo(sideSign * half * 0.3, wingY + span * 0.028);
    ctx.lineTo(sideSign * half * 0.78, wingY + span * 0.006);
    ctx.stroke();
    // Roundel on each wing.
    const roundelX = sideSign * half * 0.74;
    const roundelY = wingY + span * 0.004;
    const roundelR = span * 0.037;
    ctx.fillStyle = '#1f5fa8';
    ctx.beginPath(); ctx.ellipse(roundelX, roundelY, roundelR, roundelR * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fdf6e3';
    ctx.beginPath(); ctx.ellipse(roundelX, roundelY, roundelR * 0.62, roundelR * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d63c2a';
    ctx.beginPath(); ctx.ellipse(roundelX, roundelY, roundelR * 0.3, roundelR * 0.19, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Livery lettering split across the wings, clear of the fuselage.
  ctx.fillStyle = 'rgba(160,44,32,0.92)';
  ctx.font = `900 ${span * 0.03}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SKYWARD', -span * 0.27, wingY + span * 0.02);
  ctx.fillText('POST ✉', span * 0.27, wingY + span * 0.02);
  void state;
}

function drawTailFeathers(ctx, span) {
  const tailY = span * 0.185;
  // Horizontal stabiliser.
  const gradient = ctx.createLinearGradient(0, tailY - span * 0.03, 0, tailY + span * 0.04);
  gradient.addColorStop(0, '#fdf6e3');
  gradient.addColorStop(1, '#dcbf8a');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(-span * 0.2, tailY - span * 0.012);
  ctx.quadraticCurveTo(0, tailY - span * 0.045, span * 0.2, tailY - span * 0.012);
  ctx.lineTo(span * 0.185, tailY + span * 0.035);
  ctx.quadraticCurveTo(0, tailY + span * 0.055, -span * 0.185, tailY + span * 0.035);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Vertical fin with the post-horn badge.
  ctx.fillStyle = '#d63c2a';
  ctx.beginPath();
  ctx.moveTo(-span * 0.012, tailY + span * 0.01);
  ctx.quadraticCurveTo(-span * 0.01, tailY - span * 0.17, span * 0.035, tailY - span * 0.185);
  ctx.quadraticCurveTo(span * 0.075, tailY - span * 0.1, span * 0.06, tailY + span * 0.015);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fdf6e3';
  ctx.font = `900 ${span * 0.042}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('✉', span * 0.026, tailY - span * 0.07);
}

function drawFuselage(ctx, span, state) {
  const topY = -span * 0.19;
  const bottomY = span * 0.21;
  const gradient = ctx.createLinearGradient(-span * 0.075, 0, span * 0.075, 0);
  gradient.addColorStop(0, '#cbb27f');
  gradient.addColorStop(0.32, '#fdf6e3');
  gradient.addColorStop(0.62, '#f7ead0');
  gradient.addColorStop(1, '#bfa06e');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, topY);
  ctx.bezierCurveTo(span * 0.075, topY + span * 0.05, span * 0.082, -span * 0.02, span * 0.058, span * 0.1);
  ctx.bezierCurveTo(span * 0.04, span * 0.17, span * 0.018, bottomY, 0, bottomY);
  ctx.bezierCurveTo(-span * 0.018, bottomY, -span * 0.04, span * 0.17, -span * 0.058, span * 0.1);
  ctx.bezierCurveTo(-span * 0.082, -span * 0.02, -span * 0.075, topY + span * 0.05, 0, topY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Red cheatline and engine cowling vents.
  ctx.fillStyle = '#d63c2a';
  ctx.beginPath();
  ctx.ellipse(0, -span * 0.115, span * 0.068, span * 0.02, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,60,50,0.65)';
  ctx.lineWidth = span * 0.006;
  for (const offset of [-0.038, -0.02, 0.02, 0.038]) {
    ctx.beginPath();
    ctx.moveTo(offset * span, -span * 0.165);
    ctx.lineTo(offset * span * 1.15, -span * 0.13);
    ctx.stroke();
  }
  // Exhaust puffs when the engine works hard.
  if (state.plane.throttle > 0.72 && !state.plane.engineOut) {
    ctx.fillStyle = 'rgba(230,230,225,0.5)';
    for (let i = 0; i < 3; i++) {
      const puff = (state.time * 3 + i / 3) % 1;
      ctx.beginPath();
      ctx.ellipse(span * 0.07 + puff * span * 0.05, -span * 0.08 + puff * span * 0.12,
        span * (0.012 + puff * 0.03), span * (0.009 + puff * 0.02), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCanopyAndPilot(ctx, span) {
  const canopyY = -span * 0.055;
  const glass = ctx.createLinearGradient(-span * 0.045, canopyY - span * 0.05, span * 0.045, canopyY + span * 0.04);
  glass.addColorStop(0, '#bfe6f7');
  glass.addColorStop(0.45, '#5d9ec4');
  glass.addColorStop(1, '#2c5d80');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, canopyY, span * 0.04, span * 0.054, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6535';
  ctx.lineWidth = span * 0.007;
  ctx.stroke();
  // Pilot's helmet and scarf inside the glass.
  ctx.fillStyle = '#7a4a2b';
  ctx.beginPath();
  ctx.arc(0, canopyY - span * 0.012, span * 0.024, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath();
  ctx.arc(0, canopyY + span * 0.004, span * 0.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d63c2a';
  ctx.beginPath();
  ctx.ellipse(span * 0.03, canopyY + span * 0.028, span * 0.032, span * 0.011, 0.5, 0, Math.PI * 2);
  ctx.fill();
  // Glass glint.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = span * 0.008;
  ctx.beginPath();
  ctx.arc(0, canopyY, span * 0.036, Math.PI * 1.15, Math.PI * 1.55);
  ctx.stroke();
}

function drawMailSacksAndGear(ctx, span, state) {
  // Mail sacks strapped either side of the rear fuselage.
  for (const sideSign of [-1, 1]) {
    const sackX = sideSign * span * 0.085;
    const sackY = span * 0.085;
    ctx.fillStyle = '#b98a4e';
    ctx.beginPath();
    ctx.roundRect(sackX - span * 0.032, sackY - span * 0.045, span * 0.064, span * 0.09, span * 0.026);
    ctx.fill();
    ctx.strokeStyle = '#8a6535';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff7e0';
    ctx.font = `800 ${span * 0.02}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('POST', sackX, sackY + span * 0.008);
  }
  // Fixed gear with spats, always down on a bush mailplane.
  for (const sideSign of [-1, 1]) {
    const legX = sideSign * span * 0.11;
    ctx.strokeStyle = '#5a4a38';
    ctx.lineWidth = span * 0.013;
    ctx.beginPath();
    ctx.moveTo(sideSign * span * 0.045, span * 0.055);
    ctx.lineTo(legX, span * 0.15);
    ctx.stroke();
    ctx.fillStyle = '#2e2a26';
    ctx.beginPath();
    ctx.ellipse(legX, span * 0.165, span * 0.026, span * 0.037, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d63c2a';
    ctx.beginPath();
    ctx.ellipse(legX, span * 0.165, span * 0.012, span * 0.018, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  void state;
}

function drawNavigationLights(ctx, span, state) {
  const blink = (state.time * 1.4) % 1 < 0.14;
  const lights = [
    { x: -span * 0.5, y: -span * 0.012, colour: '#ff3b30' },
    { x: span * 0.5, y: -span * 0.012, colour: '#34e07a' },
  ];
  for (const light of lights) {
    const glow = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, span * 0.045);
    glow.addColorStop(0, light.colour);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(light.x - span * 0.045, light.y - span * 0.045, span * 0.09, span * 0.09);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(light.x, light.y, span * 0.008, 0, Math.PI * 2);
    ctx.fill();
  }
  if (blink) {
    ctx.fillStyle = 'rgba(255,70,50,0.9)';
    ctx.beginPath();
    ctx.arc(0, span * 0.2, span * 0.011, 0, Math.PI * 2);
    ctx.fill();
  }
}
