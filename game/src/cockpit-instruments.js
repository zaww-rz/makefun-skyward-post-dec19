// cockpit-instruments.js — lit gauges that look flown, not drawn: airspeed,
// altimeter, artificial horizon, fuel, throttle quadrant and warning lamps.
// The same instruments serve the chase-view panel strip and the full cockpit.

import { clampFlightValue, metresToFeet, STALL_SPEED_KT } from './flight-physics.js';

function gaugeFace(ctx, x, y, radius, label) {
  const bezel = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.2, x, y, radius);
  bezel.addColorStop(0, '#4a4238');
  bezel.addColorStop(0.82, '#241f1a');
  bezel.addColorStop(1, '#0f0d0b');
  ctx.fillStyle = bezel;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#141a20';
  ctx.beginPath(); ctx.arc(x, y, radius * 0.86, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.25)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x, y, radius * 0.86, 0, Math.PI * 2); ctx.stroke();
  // Glass glint across the upper-left of every dial.
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = radius * 0.1;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.72, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
  ctx.fillStyle = '#e8dcc0';
  ctx.font = `700 ${Math.max(8, radius * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + radius * 0.58);
}

function gaugeNeedle(ctx, x, y, radius, fraction, colour = '#ffb03a') {
  const angle = Math.PI * 0.75 + clampFlightValue(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, radius * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * radius * 0.18, y - Math.sin(angle) * radius * 0.18);
  ctx.lineTo(x + Math.cos(angle) * radius * 0.72, y + Math.sin(angle) * radius * 0.72);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath(); ctx.arc(x, y, radius * 0.11, 0, Math.PI * 2); ctx.fill();
}

function gaugeTicks(ctx, x, y, radius, count, redFromFraction = null) {
  for (let i = 0; i <= count; i++) {
    const fraction = i / count;
    const angle = Math.PI * 0.75 + fraction * Math.PI * 1.5;
    const inner = radius * (i % 2 === 0 ? 0.62 : 0.7);
    ctx.strokeStyle = redFromFraction !== null && fraction >= redFromFraction
      ? '#ff5c48' : 'rgba(240,230,205,0.9)';
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * radius * 0.8, y + Math.sin(angle) * radius * 0.8);
    ctx.stroke();
  }
}

export function drawAirspeedGauge(ctx, x, y, radius, plane) {
  gaugeFace(ctx, x, y, radius, 'KNOTS');
  // Stall arc in red at the slow end: the needle must never live there.
  ctx.strokeStyle = '#ff5c48';
  ctx.lineWidth = radius * 0.13;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.74, Math.PI * 0.75, Math.PI * 0.75 + (STALL_SPEED_KT / 180) * Math.PI * 1.5);
  ctx.stroke();
  gaugeTicks(ctx, x, y, radius, 9);
  gaugeNeedle(ctx, x, y, radius, plane.speedKt / 180);
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 ${radius * 0.4}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(plane.speedKt)), x, y - radius * 0.3);
}

export function drawAltimeterGauge(ctx, x, y, radius, plane) {
  gaugeFace(ctx, x, y, radius, 'FEET');
  gaugeTicks(ctx, x, y, radius, 10);
  const feet = Math.max(0, metresToFeet(plane.y));
  gaugeNeedle(ctx, x, y, radius, (feet % 1000) / 1000);
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 ${radius * 0.34}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(feet / 10) * 10), x, y - radius * 0.3);
}

export function drawArtificialHorizon(ctx, x, y, radius, plane) {
  gaugeFace(ctx, x, y, radius, 'HORIZON');
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, radius * 0.82, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bankDeg * Math.PI / 180);
  const pitchOffset = clampFlightValue(plane.pitchDeg, -25, 25) * radius * 0.028;
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-radius, -radius + pitchOffset, radius * 2, radius);
  ctx.fillStyle = '#8a6535';
  ctx.fillRect(-radius, pitchOffset, radius * 2, radius);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-radius, pitchOffset); ctx.lineTo(radius, pitchOffset); ctx.stroke();
  ctx.restore();
  // Fixed aeroplane symbol over the moving horizon.
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = Math.max(2, radius * 0.08);
  ctx.beginPath();
  ctx.moveTo(x - radius * 0.55, y); ctx.lineTo(x - radius * 0.16, y);
  ctx.lineTo(x, y + radius * 0.14); ctx.lineTo(x + radius * 0.16, y);
  ctx.lineTo(x + radius * 0.55, y);
  ctx.stroke();
  ctx.fillStyle = '#e8dcc0';
  ctx.font = `700 ${Math.max(8, radius * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', x, y + radius * 0.58);
}

export function drawFuelGauge(ctx, x, y, radius, plane, time) {
  gaugeFace(ctx, x, y, radius, 'FUEL');
  gaugeTicks(ctx, x, y, radius, 8, 0.75);
  const lowFuel = plane.fuel < 22;
  const flash = lowFuel && (time * 2.2) % 1 < 0.55;
  gaugeNeedle(ctx, x, y, radius, plane.fuel / 100, flash ? '#ff5c48' : '#5dff8a');
  ctx.fillStyle = flash ? '#ff5c48' : '#ffd76a';
  ctx.font = `800 ${radius * 0.38}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(plane.fuel)}%`, x, y - radius * 0.3);
  if (lowFuel) {
    ctx.fillStyle = flash ? '#ff5c48' : 'rgba(255,92,72,0.35)';
    ctx.font = `900 ${radius * 0.3}px system-ui, sans-serif`;
    ctx.fillText('LOW', x, y + radius * 0.34);
  }
}

export function drawVerticalSpeedGauge(ctx, x, y, radius, plane) {
  gaugeFace(ctx, x, y, radius, 'CLIMB');
  gaugeTicks(ctx, x, y, radius, 8);
  gaugeNeedle(ctx, x, y, radius, 0.5 + clampFlightValue(plane.verticalSpeedMs, -14, 14) / 28);
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 ${radius * 0.32}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const feetPerMinute = Math.round(plane.verticalSpeedMs * 197 / 50) * 50;
  ctx.fillText(`${feetPerMinute > 0 ? '+' : ''}${feetPerMinute}`, x, y - radius * 0.3);
}

function drawWarningLamp(ctx, x, y, radius, label, lit, colour) {
  ctx.fillStyle = lit ? colour : '#2a2f36';
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  if (lit) {
    const glow = ctx.createRadialGradient(x, y, 1, x, y, radius * 2.6);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius * 2.6, y - radius * 2.6, radius * 5.2, radius * 5.2);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = lit ? '#14100c' : '#7d8794';
  ctx.font = `900 ${radius * 0.78}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + radius * 0.3);
}

function drawThrottleQuadrant(ctx, x, y, width, height, plane) {
  ctx.fillStyle = '#1c1712';
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.3)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Slot, detents and the lever itself, pushed forward for power.
  const slotX = x + width / 2;
  const slotTop = y + height * 0.16, slotBottom = y + height * 0.84;
  ctx.strokeStyle = '#0a0908';
  ctx.lineWidth = width * 0.2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(slotX, slotTop); ctx.lineTo(slotX, slotBottom); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#e8dcc0';
  ctx.font = `700 ${Math.max(8, width * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('THR', slotX, y + height * 0.12);
  const leverY = slotBottom - plane.throttle * (slotBottom - slotTop);
  ctx.strokeStyle = '#c9b48a';
  ctx.lineWidth = width * 0.13;
  ctx.beginPath(); ctx.moveTo(slotX, slotBottom); ctx.lineTo(slotX, leverY); ctx.stroke();
  ctx.fillStyle = '#d63c2a';
  ctx.beginPath(); ctx.arc(slotX, leverY, width * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 ${Math.max(9, width * 0.34)}px system-ui, sans-serif`;
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, slotX, y + height + 18);
}

// Chase view: a lit instrument strip along the bottom of the frame, so the
// aircraft, the terrain and the gauges share every screenshot.
export function drawChaseInstrumentStrip(ctx, state, width, height) {
  const panelHeight = 122;
  const panelY = height - panelHeight;
  const gradient = ctx.createLinearGradient(0, panelY, 0, height);
  gradient.addColorStop(0, 'rgba(38,32,26,0.94)');
  gradient.addColorStop(0.12, 'rgba(24,20,16,0.96)');
  gradient.addColorStop(1, 'rgba(12,10,8,0.98)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 22, width, panelY + 26);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,106,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 22, width, panelY + 26);
  ctx.stroke();

  const plane = state.plane;
  const gaugeY = panelY + 62;
  const radius = 46;
  const spacing = 118;
  const firstX = width / 2 - spacing * 2;
  drawAirspeedGauge(ctx, firstX, gaugeY, radius, plane);
  drawArtificialHorizon(ctx, firstX + spacing, gaugeY, radius, plane);
  drawAltimeterGauge(ctx, firstX + spacing * 2, gaugeY, radius, plane);
  drawFuelGauge(ctx, firstX + spacing * 3, gaugeY, radius, plane, state.time);
  drawVerticalSpeedGauge(ctx, firstX + spacing * 4, gaugeY, radius, plane);

  drawThrottleQuadrant(ctx, width - 118, panelY + 14, 52, 84, plane);
  drawWarningLamp(ctx, 62, panelY + 44, 17, 'STALL', plane.stalled && (state.time * 3) % 1 < 0.6, '#ff5c48');
  drawWarningLamp(ctx, 62, panelY + 92, 17, 'FUEL', plane.fuel < 22, '#ffb03a');
  drawWarningLamp(ctx, 128, panelY + 44, 17, 'DMG', plane.damage > 45, '#ff5c48');
  ctx.fillStyle = '#e8dcc0';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`HULL ${Math.round(100 - plane.damage)}%`, 108, panelY + 98);
  ctx.fillStyle = 'rgba(232,220,192,0.75)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('C cockpit · P pause · M mute', width - 300, panelY + 104);
}

// Cockpit view: full dashboard, windshield frame and a yoke that moves with
// the pilot's bank and pitch, terrain and rings through the glass.
export function drawFullCockpit(ctx, state, width, height) {
  const plane = state.plane;
  // Windshield pillars and glareshield.
  ctx.fillStyle = '#221c16';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(width * 0.13, 0); ctx.lineTo(width * 0.2, height * 0.52);
  ctx.lineTo(0, height * 0.62); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width, 0); ctx.lineTo(width * 0.87, 0); ctx.lineTo(width * 0.8, height * 0.52);
  ctx.lineTo(width, height * 0.62); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, width, height * 0.055);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  ctx.moveTo(width * 0.24, height * 0.06); ctx.lineTo(width * 0.42, height * 0.06);
  ctx.lineTo(width * 0.3, height * 0.5); ctx.lineTo(width * 0.18, height * 0.5);
  ctx.closePath(); ctx.fill();

  const panelY = height * 0.52;
  const gradient = ctx.createLinearGradient(0, panelY, 0, height);
  gradient.addColorStop(0, '#3a3128');
  gradient.addColorStop(0.14, '#241e18');
  gradient.addColorStop(1, '#100d0a');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelY + 70);
  ctx.quadraticCurveTo(width / 2, panelY - 46, width, panelY + 70);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,106,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 70);
  ctx.quadraticCurveTo(width / 2, panelY - 46, width, panelY + 70);
  ctx.stroke();

  // Rivets along the panel edge.
  ctx.fillStyle = 'rgba(220,200,160,0.65)';
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * width;
    const y = panelY + 62 - Math.sin((i / 24) * Math.PI) * 52;
    ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  }

  const gaugeY = panelY + 128;
  const radius = 62;
  const spacing = 150;
  const firstX = width / 2 - spacing * 2;
  drawAirspeedGauge(ctx, firstX, gaugeY, radius, plane);
  drawArtificialHorizon(ctx, firstX + spacing, gaugeY, radius, plane);
  drawAltimeterGauge(ctx, firstX + spacing * 2, gaugeY, radius, plane);
  drawFuelGauge(ctx, firstX + spacing * 3, gaugeY, radius, plane, state.time);
  drawVerticalSpeedGauge(ctx, firstX + spacing * 4, gaugeY, radius, plane);

  drawWarningLamp(ctx, width * 0.16, panelY + 96, 20, 'STALL', plane.stalled && (state.time * 3) % 1 < 0.6, '#ff5c48');
  drawWarningLamp(ctx, width * 0.16, panelY + 156, 20, 'FUEL', plane.fuel < 22, '#ffb03a');
  drawWarningLamp(ctx, width * 0.84, panelY + 96, 20, 'DMG', plane.damage > 45, '#ff5c48');
  drawThrottleQuadrant(ctx, width * 0.845, panelY + 140, 62, 120, plane);

  // Placard and compass card.
  ctx.fillStyle = '#e8dcc0';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✉ SKYWARD POST', width / 2, panelY + 226);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(232,220,192,0.8)';
  ctx.fillText(`HDG ${String(Math.round(plane.headingDeg)).padStart(3, '0')}° · HULL ${Math.round(100 - plane.damage)}%`,
    width / 2, panelY + 250);

  drawControlYoke(ctx, state, width, height);
}

function drawControlYoke(ctx, state, width, height) {
  const plane = state.plane;
  const yokeX = width / 2;
  const yokeY = height * 0.9 - plane.pitchDeg * 2.4;
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(plane.bankDeg * 0.9 * Math.PI / 180);
  ctx.strokeStyle = '#171310';
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-118, -34);
  ctx.quadraticCurveTo(-118, 22, -52, 30);
  ctx.lineTo(52, 30);
  ctx.quadraticCurveTo(118, 22, 118, -34);
  ctx.stroke();
  ctx.strokeStyle = '#3a3128';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-118, -34);
  ctx.quadraticCurveTo(-118, 22, -52, 30);
  ctx.lineTo(52, 30);
  ctx.quadraticCurveTo(118, 22, 118, -34);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#241e18';
  ctx.beginPath();
  ctx.roundRect(-44, 8, 88, 46, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✉', 0, 40);
  ctx.restore();
  // Column down to the panel.
  ctx.strokeStyle = '#171310';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(yokeX, yokeY + 34);
  ctx.lineTo(yokeX, height);
  ctx.stroke();
}
