// render-sky-terrain.js — the pseudo-3D coast: sky, sun, sea, islands, snow
// peaks, the harbour town, lighthouse, runway and the glowing fuel rings.
// Everything is projected from world metres through one chase/cockpit camera,
// so screenshots show the real game world, never a painted backdrop.

import {
  ISLANDS, MOUNTAINS, HARBOUR_BUILDINGS, PINE_TREES, BOATS, CLOUD_BANKS,
  MAIL_TARGET, LIGHTHOUSE, RUNWAY, seededScatter, terrainHeightAt,
} from './terrain-world.js';
import { SORTIES } from './missions-rings-cargo.js';
import { headingVector, headingDifferenceDeg, clampFlightValue } from './flight-physics.js';

const DEG = Math.PI / 180;

// Camera sits behind and above the aeroplane in chase view, at the pilot's
// eyes in cockpit view. Horizon height follows pitch; roll follows bank.
export function createCamera(state, width, height) {
  const plane = state.plane;
  const forward = headingVector(plane.headingDeg);
  const chase = state.camera === 'chase';
  const back = chase ? 40 : 2;
  return {
    x: plane.x - forward.x * back,
    y: plane.y + (chase ? 14 : 3),
    z: plane.z - forward.z * back,
    headingDeg: plane.headingDeg,
    pitchDeg: plane.pitchDeg,
    bankDeg: plane.bankDeg,
    focal: height * 1.28,
    cx: width / 2,
    cy: height * 0.42 + plane.pitchDeg * height * 0.011,
    width, height,
  };
}

function toCameraSpace(camera, x, y, z) {
  const forward = headingVector(camera.headingDeg);
  const dx = x - camera.x, dz = z - camera.z;
  return {
    side: dx * forward.z - dz * forward.x,
    depth: dx * forward.x + dz * forward.z,
    up: y - camera.y,
  };
}

export function projectPoint(camera, x, y, z) {
  const point = toCameraSpace(camera, x, y, z);
  if (point.depth < 4) return { x: 0, y: 0, depth: point.depth, scale: 0, visible: false };
  let screenX = camera.cx + (point.side / point.depth) * camera.focal;
  let screenY = camera.cy - (point.up / point.depth) * camera.focal;
  // World counter-rolls against the bank, the way a real horizon does.
  const roll = -camera.bankDeg * DEG;
  const relX = screenX - camera.cx, relY = screenY - camera.cy;
  screenX = camera.cx + relX * Math.cos(roll) - relY * Math.sin(roll);
  screenY = camera.cy + relX * Math.sin(roll) + relY * Math.cos(roll);
  return {
    x: screenX, y: screenY, depth: point.depth,
    scale: camera.focal / point.depth,
    visible: screenX > -260 && screenX < camera.width + 260
      && screenY > -260 && screenY < camera.height + 260,
  };
}

// Clip a world polygon against the near plane in camera space, then fill it.
// Ground polygons sliding under the camera stay solid instead of tearing.
function fillWorldPolygon(ctx, camera, points, fillStyle, strokeStyle = null, lineWidth = 1) {
  let clipped = points.map((p) => toCameraSpace(camera, p.x, p.y, p.z));
  const near = 14;
  const output = [];
  for (let i = 0; i < clipped.length; i++) {
    const current = clipped[i];
    const previous = clipped[(i + clipped.length - 1) % clipped.length];
    const currentIn = current.depth >= near;
    const previousIn = previous.depth >= near;
    if (currentIn !== previousIn) {
      const f = (near - previous.depth) / (current.depth - previous.depth);
      output.push({
        side: previous.side + (current.side - previous.side) * f,
        depth: near,
        up: previous.up + (current.up - previous.up) * f,
      });
    }
    if (currentIn) output.push(current);
  }
  clipped = output;
  if (clipped.length < 3) return false;
  ctx.beginPath();
  clipped.forEach((point, index) => {
    let screenX = camera.cx + (point.side / point.depth) * camera.focal;
    let screenY = camera.cy - (point.up / point.depth) * camera.focal;
    const roll = -camera.bankDeg * DEG;
    const relX = screenX - camera.cx, relY = screenY - camera.cy;
    screenX = camera.cx + relX * Math.cos(roll) - relY * Math.sin(roll);
    screenY = camera.cy + relX * Math.sin(roll) + relY * Math.cos(roll);
    if (index === 0) ctx.moveTo(screenX, screenY); else ctx.lineTo(screenX, screenY);
  });
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  return true;
}

function ellipseGroundPoints(cx, cz, radiusX, radiusZ, y, segments = 30) {
  const points = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    points.push({ x: cx + Math.cos(angle) * radiusX, y, z: cz + Math.sin(angle) * radiusZ });
  }
  return points;
}

export function drawSkySunAndSea(ctx, camera, weather, state) {
  const { width, height } = camera;
  const sky = ctx.createLinearGradient(0, 0, 0, camera.cy + 60);
  sky.addColorStop(0, weather.sky[0]);
  sky.addColorStop(0.62, weather.sky[1]);
  sky.addColorStop(1, weather.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Sun disc with a halo, placed by its true azimuth against the heading.
  const sunOffset = headingDifferenceDeg(state.plane.headingDeg, weather.sunAzimuthDeg);
  if (Math.abs(sunOffset) < 85) {
    const sunX = camera.cx + Math.tan(sunOffset * DEG) * camera.focal;
    const sunY = camera.cy - weather.sunElevation * height * 0.72;
    const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    halo.addColorStop(0, 'rgba(255,246,200,0.95)');
    halo.addColorStop(0.18, 'rgba(255,224,150,0.55)');
    halo.addColorStop(1, 'rgba(255,224,150,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sea from the horizon down, with moving shimmer bands and a sun glitter.
  const sea = ctx.createLinearGradient(0, camera.cy, 0, height);
  sea.addColorStop(0, weather.sea[1]);
  sea.addColorStop(0.35, weather.sea[0]);
  sea.addColorStop(1, weather.sea[0]);
  ctx.save();
  ctx.translate(camera.cx, camera.cy);
  ctx.rotate(-camera.bankDeg * DEG);
  ctx.fillStyle = sea;
  ctx.fillRect(-width, 0, width * 2, height);
  const shimmer = seededScatter(7);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 90; i++) {
    const bandY = 8 + Math.pow(shimmer(), 1.7) * (height - camera.cy);
    const bandX = (shimmer() - 0.5) * width * 1.7;
    const drift = ((state.time * (6 + bandY * 0.05) + i * 37) % 90) - 45;
    ctx.lineWidth = 1 + bandY / 160;
    ctx.beginPath();
    ctx.moveTo(bandX + drift, bandY);
    ctx.lineTo(bandX + drift + 14 + bandY * 0.16, bandY);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMountain(ctx, camera, peak, weather) {
  const centre = projectPoint(camera, peak.x, peak.height, peak.z);
  if (centre.depth < 60 || centre.depth > 9000) return;
  const segments = 18;
  for (let i = 0; i < segments; i++) {
    const a1 = (i / segments) * Math.PI * 2;
    const a2 = ((i + 1) / segments) * Math.PI * 2;
    const wobble = 0.82 + 0.3 * Math.abs(Math.sin(i * 2.7 + peak.x));
    const base1 = { x: peak.x + Math.cos(a1) * peak.radius * wobble, y: 0, z: peak.z + Math.sin(a1) * peak.radius * wobble };
    const base2 = { x: peak.x + Math.cos(a2) * peak.radius * wobble, y: 0, z: peak.z + Math.sin(a2) * peak.radius * wobble };
    const shade = 0.88 + 0.16 * Math.cos(a1 - 2.2);
    fillWorldPolygon(ctx, camera, [base1, base2, { x: peak.x, y: peak.height, z: peak.z }],
      shadeColour('#7288a2', shade * weather.ambient));
    // Snow cap: the same cone, top slice.
    const snowY = peak.height * 0.68;
    const snowR = peak.radius * 0.34 * wobble;
    fillWorldPolygon(ctx, camera, [
      { x: peak.x + Math.cos(a1) * snowR, y: snowY, z: peak.z + Math.sin(a1) * snowR },
      { x: peak.x + Math.cos(a2) * snowR, y: snowY, z: peak.z + Math.sin(a2) * snowR },
      { x: peak.x, y: peak.height, z: peak.z },
    ], shadeColour('#f4f8fc', shade));
  }
}

function shadeColour(hex, factor) {
  const value = parseInt(hex.slice(1), 16);
  const r = clampFlightValue(((value >> 16) & 255) * factor, 0, 255);
  const g = clampFlightValue(((value >> 8) & 255) * factor, 0, 255);
  const b = clampFlightValue((value & 255) * factor, 0, 255);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawIsland(ctx, camera, island, weather) {
  const centre = projectPoint(camera, island.x, 0, island.z);
  if (centre.depth < -island.radiusZ) return;
  // Foam rim, beach, then two green terraces so the island has relief.
  fillWorldPolygon(ctx, camera,
    ellipseGroundPoints(island.x, island.z, island.radiusX * 1.06, island.radiusZ * 1.06, 0.6),
    'rgba(240,250,255,0.75)');
  fillWorldPolygon(ctx, camera,
    ellipseGroundPoints(island.x, island.z, island.radiusX, island.radiusZ, 2.5),
    weather.sand);
  fillWorldPolygon(ctx, camera,
    ellipseGroundPoints(island.x, island.z, island.radiusX * 0.88, island.radiusZ * 0.88, island.height * 0.45),
    shadeColour(weather.land, 0.86 * weather.ambient));
  fillWorldPolygon(ctx, camera,
    ellipseGroundPoints(island.x, island.z, island.radiusX * 0.66, island.radiusZ * 0.66, island.height * 0.85),
    shadeColour(weather.land, 1.08 * weather.ambient));
  // Field patches: chequered farmland reads as civilisation from altitude.
  const random = seededScatter(island.seed * 13);
  for (let i = 0; i < 7; i++) {
    const angle = random() * Math.PI * 2;
    const reach = 0.25 + random() * 0.45;
    const px = island.x + Math.cos(angle) * island.radiusX * reach;
    const pz = island.z + Math.sin(angle) * island.radiusZ * reach;
    const size = 60 + random() * 90;
    const y = terrainHeightAt(px, pz) + 1.2;
    fillWorldPolygon(ctx, camera, [
      { x: px - size, y, z: pz - size * 0.7 }, { x: px + size, y, z: pz - size * 0.7 },
      { x: px + size, y, z: pz + size * 0.7 }, { x: px - size, y, z: pz + size * 0.7 },
    ], i % 2 ? 'rgba(214,190,92,0.5)' : 'rgba(90,160,80,0.45)');
  }
}

function drawPineTrees(ctx, camera, weather) {
  const visible = [];
  for (const tree of PINE_TREES) {
    const point = projectPoint(camera, tree.x, terrainHeightAt(tree.x, tree.z), tree.z);
    if (point.visible && point.depth > 30 && point.depth < 3000) visible.push({ tree, point });
  }
  visible.sort((a, b) => b.point.depth - a.point.depth);
  for (const { tree, point } of visible) {
    const heightPx = tree.size * point.scale;
    if (heightPx < 3) continue;
    const widthPx = heightPx * 0.42;
    ctx.fillStyle = shadeColour('#1e5c34', weather.ambient);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - heightPx);
    ctx.lineTo(point.x - widthPx, point.y);
    ctx.lineTo(point.x + widthPx, point.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shadeColour('#2c7a45', weather.ambient);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - heightPx);
    ctx.lineTo(point.x, point.y);
    ctx.lineTo(point.x + widthPx, point.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBoat(ctx, camera, boat, time) {
  const point = projectPoint(camera, boat.x, 2, boat.z);
  if (!point.visible || point.depth < 40 || point.depth > 3400) return;
  const size = boat.size * point.scale;
  if (size < 4) return;
  const bob = Math.sin(time * 1.4 + boat.x) * size * 0.05;
  ctx.save();
  ctx.translate(point.x, point.y + bob);
  ctx.fillStyle = `hsl(${boat.hue} 55% 38%)`;
  ctx.beginPath();
  ctx.moveTo(-size, 0); ctx.lineTo(size, 0); ctx.lineTo(size * 0.62, size * 0.34);
  ctx.lineTo(-size * 0.62, size * 0.34); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.5); ctx.lineTo(0, -size * 0.1); ctx.lineTo(size * 0.72, -size * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = Math.max(1, size * 0.08);
  ctx.beginPath();
  ctx.moveTo(-size * 0.8, size * 0.42); ctx.lineTo(-size * 2.1, size * 0.62);
  ctx.stroke();
  ctx.restore();
}

function drawHarbourBuilding(ctx, camera, building, weather) {
  const halfW = building.width / 2, halfD = building.depth / 2;
  const baseY = terrainHeightAt(building.x, building.z);
  const corners = [
    { x: building.x - halfW, z: building.z - halfD },
    { x: building.x + halfW, z: building.z - halfD },
    { x: building.x + halfW, z: building.z + halfD },
    { x: building.x - halfW, z: building.z + halfD },
  ];
  const centre = projectPoint(camera, building.x, baseY + building.height / 2, building.z);
  if (!centre.visible || centre.depth < 30 || centre.depth > 4200) return;
  const wall = `hsl(${building.hue} 42% ${Math.round(58 * weather.ambient)}%)`;
  const wallDark = `hsl(${building.hue} 45% ${Math.round(42 * weather.ambient)}%)`;
  // Two side faces plus the roof; the face toward the camera gets windows.
  for (let face = 0; face < 4; face++) {
    const a = corners[face], b = corners[(face + 1) % 4];
    const midX = (a.x + b.x) / 2 - building.x, midZ = (a.z + b.z) / 2 - building.z;
    const facing = (camera.x - building.x) * midX + (camera.z - building.z) * midZ;
    if (facing <= 0) continue;
    fillWorldPolygon(ctx, camera, [
      { x: a.x, y: baseY, z: a.z }, { x: b.x, y: baseY, z: b.z },
      { x: b.x, y: baseY + building.height, z: b.z }, { x: a.x, y: baseY + building.height, z: a.z },
    ], face % 2 ? wallDark : wall);
    drawLitWindows(ctx, camera, building, a, b, baseY);
  }
  fillWorldPolygon(ctx, camera,
    corners.map((c) => ({ x: c.x, y: baseY + building.height, z: c.z })),
    `hsl(${building.hue} 50% ${Math.round(30 * weather.ambient)}%)`);
  if (building.spire) {
    const apex = projectPoint(camera, building.x, baseY + building.height + 46, building.z);
    const left = projectPoint(camera, building.x - halfW, baseY + building.height, building.z);
    const right = projectPoint(camera, building.x + halfW, baseY + building.height, building.z);
    ctx.fillStyle = '#33415e';
    ctx.beginPath();
    ctx.moveTo(left.x, left.y); ctx.lineTo(apex.x, apex.y); ctx.lineTo(right.x, right.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(apex.x, apex.y, Math.max(2, 3.2 * centre.scale), 0, Math.PI * 2); ctx.fill();
  }
}

function drawLitWindows(ctx, camera, building, a, b, baseY) {
  const random = seededScatter(building.seed);
  const rows = Math.max(2, Math.floor(building.height / 16));
  const cols = 4;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const lit = random() < building.lit;
      if (!lit) continue;
      const f = (col + 0.5) / cols;
      const wx = a.x + (b.x - a.x) * f;
      const wz = a.z + (b.z - a.z) * f;
      const wy = baseY + ((row + 0.5) / rows) * building.height;
      const point = projectPoint(camera, wx, wy, wz);
      if (!point.visible) continue;
      const size = Math.max(1.4, 3.4 * point.scale);
      ctx.fillStyle = 'rgba(255,214,110,0.95)';
      ctx.fillRect(point.x - size / 2, point.y - size / 2, size, size * 1.25);
    }
  }
}

function drawMailTargetPlaza(ctx, camera, state) {
  const rings = [MAIL_TARGET.radius, MAIL_TARGET.radius * 0.62, MAIL_TARGET.radius * 0.3];
  const colours = ['rgba(255,92,72,0.85)', 'rgba(255,255,255,0.9)', 'rgba(255,92,72,0.95)'];
  rings.forEach((radius, index) => {
    fillWorldPolygon(ctx, camera,
      ellipseGroundPoints(MAIL_TARGET.x, MAIL_TARGET.z, radius, radius, MAIL_TARGET.y + 1 + index * 0.4, 36),
      colours[index]);
  });
  // Corner flags so the plaza reads as a target, not a roundabout.
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2 + Math.PI / 4;
    const fx = MAIL_TARGET.x + Math.cos(angle) * MAIL_TARGET.radius;
    const fz = MAIL_TARGET.z + Math.sin(angle) * MAIL_TARGET.radius;
    const base = projectPoint(camera, fx, MAIL_TARGET.y, fz);
    const top = projectPoint(camera, fx, MAIL_TARGET.y + 26, fz);
    if (!base.visible) continue;
    ctx.strokeStyle = '#f5f5f5';
    ctx.lineWidth = Math.max(1, 1.6 * base.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.fillStyle = '#ff5c48';
    const flagSize = Math.max(4, 11 * base.scale);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + flagSize, top.y + flagSize * 0.32);
    ctx.lineTo(top.x, top.y + flagSize * 0.64);
    ctx.closePath(); ctx.fill();
  }
  // Predicted landing reticle while the mail is still aboard.
  if (state.phase === 'cargo' && state.dropPrediction) {
    const predicted = state.dropPrediction;
    const point = projectPoint(camera, predicted.x, terrainHeightAt(predicted.x, predicted.z) + 2, predicted.z);
    if (point.visible && point.depth > 30) {
      const size = clampFlightValue(26 * point.scale, 9, 44);
      const inside = Math.hypot(predicted.x - MAIL_TARGET.x, predicted.z - MAIL_TARGET.z) <= MAIL_TARGET.radius;
      ctx.strokeStyle = inside ? '#5dff8a' : '#ffd76a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(point.x, point.y, size, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(point.x - size * 1.4, point.y); ctx.lineTo(point.x + size * 1.4, point.y);
      ctx.moveTo(point.x, point.y - size * 1.4); ctx.lineTo(point.x, point.y + size * 1.4);
      ctx.stroke();
    }
  }
}

function drawRunwayStrip(ctx, camera, state) {
  const along = headingVector(RUNWAY.headingDeg);
  const side = { x: along.z, z: -along.x };
  const corner = (alongM, acrossM, y = RUNWAY.elevation + 1) => ({
    x: RUNWAY.x + along.x * alongM + side.x * acrossM, y,
    z: RUNWAY.z + along.z * alongM + side.z * acrossM,
  });
  const halfL = RUNWAY.length / 2, halfW = RUNWAY.width / 2;
  fillWorldPolygon(ctx, camera,
    [corner(-halfL - 26, -halfW - 18), corner(halfL + 26, -halfW - 18),
     corner(halfL + 26, halfW + 18), corner(-halfL - 26, halfW + 18)],
    '#7a8a5a');
  fillWorldPolygon(ctx, camera,
    [corner(-halfL, -halfW), corner(halfL, -halfW), corner(halfL, halfW), corner(-halfL, halfW)],
    '#3c4148');
  // Threshold piano keys at both ends.
  for (const endSign of [-1, 1]) {
    for (let stripe = -2; stripe <= 2; stripe++) {
      fillWorldPolygon(ctx, camera, [
        corner(endSign * (halfL - 34), stripe * 11 - 3.4, RUNWAY.elevation + 1.6),
        corner(endSign * (halfL - 4), stripe * 11 - 3.4, RUNWAY.elevation + 1.6),
        corner(endSign * (halfL - 4), stripe * 11 + 3.4, RUNWAY.elevation + 1.6),
        corner(endSign * (halfL - 34), stripe * 11 + 3.4, RUNWAY.elevation + 1.6),
      ], '#f2f5f7');
    }
  }
  // Centreline dashes and edge lights.
  for (let alongM = -halfL + 60; alongM < halfL - 40; alongM += 64) {
    fillWorldPolygon(ctx, camera, [
      corner(alongM, -2.2, RUNWAY.elevation + 1.6), corner(alongM + 34, -2.2, RUNWAY.elevation + 1.6),
      corner(alongM + 34, 2.2, RUNWAY.elevation + 1.6), corner(alongM, 2.2, RUNWAY.elevation + 1.6),
    ], '#ffd76a');
  }
  for (let alongM = -halfL; alongM <= halfL; alongM += 78) {
    for (const acrossM of [-halfW - 7, halfW + 7]) {
      const point = projectPoint(camera,
        RUNWAY.x + along.x * alongM + side.x * acrossM, RUNWAY.elevation + 4,
        RUNWAY.z + along.z * alongM + side.z * acrossM);
      if (!point.visible) continue;
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath();
      ctx.arc(point.x, point.y, clampFlightValue(3.4 * point.scale, 1.6, 6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Glide-path gates on final approach while landing is the objective.
  if (state.phase === 'landing') {
    for (let gate = 1; gate <= 4; gate++) {
      const gateAlong = -halfL - gate * 230;
      const gateY = RUNWAY.elevation + gate * 34;
      const left = projectPoint(camera, RUNWAY.x + side.x * -52, gateY, RUNWAY.z + gateAlong);
      const right = projectPoint(camera, RUNWAY.x + side.x * 52, gateY, RUNWAY.z + gateAlong);
      const top = projectPoint(camera, RUNWAY.x, gateY + 30, RUNWAY.z + gateAlong);
      if (!left.visible || !right.visible) continue;
      ctx.strokeStyle = `rgba(93,255,138,${0.75 - gate * 0.12})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(left.x, left.y); ctx.lineTo(top.x, top.y); ctx.lineTo(right.x, right.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawLighthouse(ctx, camera, weather, time) {
  const baseY = terrainHeightAt(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const base = projectPoint(camera, LIGHTHOUSE.x, baseY, LIGHTHOUSE.z);
  if (!base.visible || base.depth < 40 || base.depth > 6000) return;
  const bands = 6;
  for (let band = 0; band < bands; band++) {
    const y0 = baseY + (band / bands) * LIGHTHOUSE.height;
    const y1 = baseY + ((band + 1) / bands) * LIGHTHOUSE.height;
    const r0 = 17 - band * 1.5, r1 = 17 - (band + 1) * 1.5;
    fillWorldPolygon(ctx, camera, [
      { x: LIGHTHOUSE.x - r0, y: y0, z: LIGHTHOUSE.z }, { x: LIGHTHOUSE.x + r0, y: y0, z: LIGHTHOUSE.z },
      { x: LIGHTHOUSE.x + r1, y: y1, z: LIGHTHOUSE.z }, { x: LIGHTHOUSE.x - r1, y: y1, z: LIGHTHOUSE.z },
    ], band % 2 ? '#e8452f' : '#f6f2e8');
  }
  const lamp = projectPoint(camera, LIGHTHOUSE.x, baseY + LIGHTHOUSE.height + 9, LIGHTHOUSE.z);
  const lampSize = clampFlightValue(11 * lamp.scale, 4, 26);
  ctx.fillStyle = '#2c3444';
  ctx.fillRect(lamp.x - lampSize, lamp.y - lampSize * 0.4, lampSize * 2, lampSize * 0.8);
  const glow = ctx.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, lampSize * 5);
  glow.addColorStop(0, 'rgba(255,240,170,0.95)');
  glow.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lamp.x - lampSize * 5, lamp.y - lampSize * 5, lampSize * 10, lampSize * 10);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(lamp.x, lamp.y, lampSize * 0.55, 0, Math.PI * 2); ctx.fill();
  // Rotating beam, strongest at dusk.
  const beamAngle = time * 0.55;
  const beamEnd = projectPoint(camera,
    LIGHTHOUSE.x + Math.sin(beamAngle) * 620, baseY + LIGHTHOUSE.height - 26,
    LIGHTHOUSE.z + Math.cos(beamAngle) * 620);
  if (beamEnd.visible) {
    ctx.strokeStyle = weather.label === 'Ember dusk'
      ? 'rgba(255,240,170,0.4)' : 'rgba(255,240,170,0.16)';
    ctx.lineWidth = clampFlightValue(16 * lamp.scale, 3, 30);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lamp.x, lamp.y); ctx.lineTo(beamEnd.x, beamEnd.y); ctx.stroke();
    ctx.lineCap = 'butt';
  }
}

function drawCloudBanks(ctx, camera, weather, state) {
  const drift = state.time * (state.weatherKey === 'storm' ? 14 : 5);
  const visible = [];
  for (const cloud of CLOUD_BANKS) {
    const point = projectPoint(camera, cloud.x + drift % 400, cloud.y, cloud.z);
    if (point.depth > 90 && point.depth < 5200 && point.visible) visible.push({ cloud, point });
  }
  visible.sort((a, b) => b.point.depth - a.point.depth);
  for (const { cloud, point } of visible) {
    const random = seededScatter(cloud.seed);
    const size = cloud.size * point.scale * 0.52;
    ctx.fillStyle = weather.cloudShade;
    for (let puff = 0; puff < cloud.puffs; puff++) {
      const offsetX = (random() - 0.5) * size * 1.5;
      const offsetY = (random() - 0.5) * size * 0.34;
      const radius = size * (0.32 + random() * 0.3);
      ctx.globalAlpha = clampFlightValue(0.3 + point.depth / 4200, 0.3, 0.78);
      ctx.beginPath();
      ctx.ellipse(point.x + offsetX, point.y + offsetY, radius, radius * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// One fuel ring: a glowing torus of lanterns with a light column to the sea,
// so the refuel station reads from a kilometre away.
function drawFuelRing(ctx, camera, ring, style, time, label) {
  const centre = projectPoint(camera, ring.x, ring.y, ring.z);
  if (centre.depth < 18 || centre.depth > 5200) return;
  const flow = headingVector(ring.flowDeg);
  const side = { x: flow.z, z: -flow.x };
  const segments = 44;
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    points.push(projectPoint(camera,
      ring.x + side.x * Math.cos(angle) * ring.radius,
      ring.y + Math.sin(angle) * ring.radius,
      ring.z + side.z * Math.cos(angle) * ring.radius));
  }
  if (style === 'active') {
    // Translucent disc + light column: fly through the gold, gain fuel.
    ctx.fillStyle = 'rgba(255,196,64,0.13)';
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath(); ctx.fill();
    const foot = projectPoint(camera, ring.x, 0, ring.z);
    if (foot.visible) {
      const column = ctx.createLinearGradient(centre.x, centre.y, foot.x, foot.y);
      column.addColorStop(0, 'rgba(255,210,90,0.34)');
      column.addColorStop(1, 'rgba(255,210,90,0)');
      ctx.strokeStyle = column;
      ctx.lineWidth = clampFlightValue(ring.radius * 0.5 * centre.scale, 4, 60);
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y + ring.radius * centre.scale * 0.8);
      ctx.lineTo(foot.x, foot.y); ctx.stroke();
    }
  }
  const tubeWidth = clampFlightValue(4.2 * centre.scale, 2.5, 30);
  const strokeRing = (colour, width) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let pen = false;
    for (const point of points) {
      if (point.depth < 16) { pen = false; continue; }
      if (!pen) { ctx.moveTo(point.x, point.y); pen = true; } else ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
  };
  if (style === 'active') {
    strokeRing('rgba(255,170,30,0.4)', tubeWidth * 2.6);
    strokeRing('#ffc440', tubeWidth);
    strokeRing('#fff3c4', tubeWidth * 0.42);
  } else if (style === 'threaded') {
    strokeRing('rgba(93,255,138,0.75)', tubeWidth * 0.8);
  } else {
    strokeRing('rgba(220,235,255,0.55)', tubeWidth * 0.7);
  }
  // Lanterns chase around the active ring, pointing the way through.
  if (style === 'active') {
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + time * 1.6;
      const lantern = projectPoint(camera,
        ring.x + side.x * Math.cos(angle) * ring.radius,
        ring.y + Math.sin(angle) * ring.radius,
        ring.z + side.z * Math.cos(angle) * ring.radius);
      if (!lantern.visible) continue;
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath();
      ctx.arc(lantern.x, lantern.y, clampFlightValue(3.6 * lantern.scale, 2, 11), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (label && centre.visible) {
    ctx.font = `800 ${clampFlightValue(17 * centre.scale, 13, 30)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,30,50,0.72)';
    const text = label;
    const width = ctx.measureText(text).width + 22;
    const labelY = centre.y - ring.radius * centre.scale + 38;
    ctx.beginPath();
    ctx.roundRect(centre.x - width / 2, labelY - 24, width, 32, 9);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(text, centre.x, labelY);
  }
}

export function drawObjectiveRings(ctx, camera, state) {
  const sortie = SORTIES[state.sortieIndex];
  const ordered = sortie.rings
    .map((ring, index) => ({ ring, index, depth: projectPoint(camera, ring.x, ring.y, ring.z).depth }))
    .sort((a, b) => b.depth - a.depth);
  for (const { ring, index } of ordered) {
    if (state.phase !== 'rings' && state.ringResults[index]) continue; // done rings fade away
    let style = 'future';
    if (state.ringResults[index]) style = 'threaded';
    else if (state.phase === 'rings' && index === state.ringIndex) style = 'active';
    const distance = Math.round(Math.hypot(state.plane.x - ring.x, state.plane.z - ring.z));
    const label = style === 'active' ? `⛽ RING ${index + 1} · +${ring.fuelReward} FUEL · ${distance} m` : null;
    drawFuelRing(ctx, camera, ring, style, state.time, label);
  }
}

// The falling mail sack under its striped parachute, lines and all.
export function drawFallingMailSack(ctx, camera, sack, time) {
  if (!sack) return;
  const point = projectPoint(camera, sack.x, sack.y, sack.z);
  if (!point.visible || point.depth < 12) return;
  const size = clampFlightValue(19 * point.scale, 10, 115);
  const sway = Math.sin(time * 2.1) * size * 0.16;
  ctx.save();
  ctx.translate(point.x + sway, point.y);
  if (sack.canopyOpen) {
    for (let stripe = 0; stripe < 5; stripe++) {
      ctx.fillStyle = stripe % 2 ? '#f6f2e8' : '#e8452f';
      ctx.beginPath();
      const startAngle = Math.PI + (stripe / 5) * Math.PI;
      const endAngle = Math.PI + ((stripe + 1) / 5) * Math.PI;
      ctx.moveTo(0, -size * 0.55);
      ctx.arc(0, -size * 0.55, size * 1.25, startAngle, endAngle);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,40,50,0.8)';
    ctx.lineWidth = Math.max(1, size * 0.045);
    for (const anchorX of [-1.15, -0.4, 0.4, 1.15]) {
      ctx.beginPath();
      ctx.moveTo(anchorX * size, -size * 0.62);
      ctx.lineTo(0, size * 0.42);
      ctx.stroke();
    }
  }
  // The sack itself, stencilled POST.
  ctx.fillStyle = '#b98a4e';
  ctx.beginPath();
  ctx.roundRect(-size * 0.52, size * 0.4, size * 1.04, size * 0.92, size * 0.3);
  ctx.fill();
  ctx.fillStyle = '#8a6535';
  ctx.fillRect(-size * 0.52, size * 0.62, size * 1.04, size * 0.16);
  ctx.fillStyle = '#fff7e0';
  ctx.font = `800 ${Math.max(7, size * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('POST', 0, size * 1.08);
  ctx.restore();
}

// Whole world pass, far to near, ready for the aeroplane to be drawn over it.
export function drawCoastWorld(ctx, camera, weather, state) {
  drawSkySunAndSea(ctx, camera, weather, state);
  const peaks = [...MOUNTAINS].sort((a, b) =>
    Math.hypot(b.x - camera.x, b.z - camera.z) - Math.hypot(a.x - camera.x, a.z - camera.z));
  for (const peak of peaks) drawMountain(ctx, camera, peak, weather);
  const islands = [...ISLANDS].sort((a, b) =>
    Math.hypot(b.x - camera.x, b.z - camera.z) - Math.hypot(a.x - camera.x, a.z - camera.z));
  for (const island of islands) drawIsland(ctx, camera, island, weather);
  for (const boat of BOATS) drawBoat(ctx, camera, boat, state.time);
  drawRunwayStrip(ctx, camera, state);
  drawMailTargetPlaza(ctx, camera, state);
  const buildings = [...HARBOUR_BUILDINGS].sort((a, b) =>
    Math.hypot(b.x - camera.x, b.z - camera.z) - Math.hypot(a.x - camera.x, a.z - camera.z));
  for (const building of buildings) drawHarbourBuilding(ctx, camera, building, weather);
  drawPineTrees(ctx, camera, weather);
  drawLighthouse(ctx, camera, weather, state.time);
  drawObjectiveRings(ctx, camera, state);
  drawFallingMailSack(ctx, camera, state.cargo, state.time);
  drawCloudBanks(ctx, camera, weather, state);
  if (state.weatherKey === 'storm') drawStormRain(ctx, camera, state);
}

function drawStormRain(ctx, camera, state) {
  const random = seededScatter(311);
  ctx.strokeStyle = 'rgba(210,230,245,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 110; i++) {
    const x = random() * camera.width;
    const speed = 620 + random() * 380;
    const y = (random() * camera.height + state.time * speed) % camera.height;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
  // Occasional lightning wash over the whole frame.
  const flashPhase = state.time % 7.3;
  if (flashPhase < 0.09) {
    ctx.fillStyle = 'rgba(235,242,255,0.34)';
    ctx.fillRect(0, 0, camera.width, camera.height);
  }
}
