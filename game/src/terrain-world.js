// terrain-world.js — the lighthouse coast the post route flies over: sea,
// islands, a snow mountain, the harbour town, the lighthouse and its runway.
// Fixed, hand-placed geography so every sortie crosses the same recognisable
// coast in different weather. Pure data plus small lookups; no DOM.

export const WORLD_BOUND_METRES = 5200;

// Deterministic scatter (trees, windows, boats, clouds) from a seed, so a
// screenshot and a replay always show the same coast.
export function seededScatter(seed) {
  let state = (seed * 2654435761) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Islands are ellipses of land with a beach rim and a raised green interior.
// heightMetres drives both the drawn relief and the collision floor.
export const ISLANDS = [
  { name: 'Departure Isle', x: -60, z: 240, radiusX: 620, radiusZ: 520, height: 26, seed: 11 },
  { name: 'Gull Shoal', x: 520, z: 980, radiusX: 430, radiusZ: 360, height: 18, seed: 23 },
  { name: 'Pine Island', x: -560, z: 1450, radiusX: 520, radiusZ: 470, height: 74, seed: 37 },
  { name: 'Harbour Town Isle', x: 470, z: 2680, radiusX: 640, radiusZ: 560, height: 22, seed: 41 },
  { name: 'Lighthouse Isle', x: -330, z: 3720, radiusX: 560, radiusZ: 760, height: 30, seed: 53 },
  { name: 'Far Skerry', x: 900, z: 3560, radiusX: 380, radiusZ: 330, height: 40, seed: 67 },
  { name: 'West Reef', x: -1150, z: 2650, radiusX: 420, radiusZ: 380, height: 16, seed: 71 },
];

// Snow-capped peaks on the northern horizon and on Pine Island.
export const MOUNTAINS = [
  { name: 'Posthorn', x: -620, z: 1620, radius: 330, height: 265 },
  { name: 'Sister Peak', x: -260, z: 1960, radius: 260, height: 205 },
  { name: 'Northwall', x: 240, z: 4700, radius: 720, height: 430 },
  { name: 'Eastwall', x: 1250, z: 4400, radius: 620, height: 360 },
  { name: 'Westwall', x: -1350, z: 4550, radius: 680, height: 390 },
];

// The harbour town: rows of lit houses around the mail-drop plaza, a church
// spire, cranes on the quay and boats at anchor. Generated once, seeded.
function buildHarbourTown() {
  const random = seededScatter(97);
  const buildings = [];
  const centreX = 470, centreZ = 2720;
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 9; col++) {
      if (row === 3 && col >= 3 && col <= 5) continue; // the plaza stays open
      const x = centreX + (col - 4) * 74 + (random() - 0.5) * 22;
      const z = centreZ + (row - 3) * 78 + (random() - 0.5) * 22;
      buildings.push({
        x, z,
        width: 34 + random() * 26, depth: 34 + random() * 24,
        height: 26 + random() * 58,
        hue: [18, 36, 200, 350, 150, 45][Math.floor(random() * 6)],
        lit: 0.45 + random() * 0.55,
        seed: Math.floor(random() * 100000),
      });
    }
  }
  buildings.push({ x: centreX - 150, z: centreZ + 60, width: 40, depth: 40, height: 128, hue: 210, lit: 0.8, seed: 7, spire: true });
  buildings.push({ x: centreX + 190, z: centreZ - 170, width: 56, depth: 44, height: 72, hue: 16, lit: 0.7, seed: 9, crane: true });
  return buildings;
}
export const HARBOUR_BUILDINGS = buildHarbourTown();

// The mail target: a painted plaza circle in the middle of the harbour town.
export const MAIL_TARGET = { x: 470, y: 24, z: 2720, radius: 95, name: 'Harbour Plaza' };

// Lighthouse and the grass strip beside it: the landing every sortie ends on.
export const LIGHTHOUSE = { x: -585, z: 3980, height: 118, name: 'Skyward Light' };
export const RUNWAY = {
  x: -330, z: 3720, headingDeg: 0, length: 780, width: 64, elevation: 30,
  name: 'Lighthouse Strip',
};

// Pine trees scattered on the green islands, kept off the town and the strip.
function buildPineForest() {
  const trees = [];
  for (const island of ISLANDS) {
    if (island.name === 'Harbour Town Isle' || island.name === 'Lighthouse Isle') continue;
    const random = seededScatter(island.seed * 31);
    const count = Math.floor(island.radiusX / 9);
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random()) * 0.78;
      trees.push({
        x: island.x + Math.cos(angle) * island.radiusX * reach,
        z: island.z + Math.sin(angle) * island.radiusZ * reach,
        size: 13 + random() * 17,
      });
    }
  }
  // A windbreak row flanking the runway, so the strip reads from the air.
  for (let i = 0; i < 16; i++) {
    trees.push({ x: RUNWAY.x - 95, z: RUNWAY.z - 380 + i * 52, size: 17 });
    trees.push({ x: RUNWAY.x + 95, z: RUNWAY.z - 354 + i * 52, size: 15 });
  }
  return trees;
}
export const PINE_TREES = buildPineForest();

// Boats with wakes on the sea lanes between the islands.
function buildBoats() {
  const random = seededScatter(131);
  const boats = [];
  for (let i = 0; i < 14; i++) {
    boats.push({
      x: -900 + random() * 2100, z: 200 + random() * 3800,
      headingDeg: random() * 360, size: 16 + random() * 20,
      hue: [0, 210, 140, 45][Math.floor(random() * 4)],
    });
  }
  return boats;
}
export const BOATS = buildBoats();

// Layered cloud banks drifting over the route at two heights.
function buildCloudBanks() {
  const random = seededScatter(149);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: -1800 + random() * 3600, z: -400 + random() * 5600,
      y: 330 + random() * 260, size: 130 + random() * 240,
      puffs: 4 + Math.floor(random() * 4), seed: Math.floor(random() * 100000),
    });
  }
  return clouds;
}
export const CLOUD_BANKS = buildCloudBanks();

// Ground height under a point: island domes and mountain cones over the sea.
// The runway plateau and the plaza are flattened so landings and drops read.
export function terrainHeightAt(x, z) {
  let height = 0;
  for (const island of ISLANDS) {
    const dx = (x - island.x) / island.radiusX;
    const dz = (z - island.z) / island.radiusZ;
    const reach = dx * dx + dz * dz;
    if (reach < 1) height = Math.max(height, island.height * Math.pow(1 - reach, 0.62));
  }
  for (const peak of MOUNTAINS) {
    const distance = Math.hypot(x - peak.x, z - peak.z);
    if (distance < peak.radius) {
      height = Math.max(height, peak.height * Math.pow(1 - distance / peak.radius, 1.25));
    }
  }
  const runwayDx = Math.abs(x - RUNWAY.x), runwayDz = Math.abs(z - RUNWAY.z);
  if (runwayDx < 150 && runwayDz < RUNWAY.length / 2 + 90) height = Math.min(height, RUNWAY.elevation);
  const plazaDistance = Math.hypot(x - MAIL_TARGET.x, z - MAIL_TARGET.z);
  if (plazaDistance < 170) height = Math.min(height, MAIL_TARGET.y);
  return height;
}

export function isOverSea(x, z) {
  return terrainHeightAt(x, z) < 1.5;
}

// Three weathers for the three sorties: golden morning, dusk, light storm.
// Palettes are [skyTop, skyMid, horizon, seaDeep, seaLight, sun].
export const WEATHERS = {
  golden: {
    label: 'Golden morning', sunAzimuthDeg: 118, sunElevation: 0.42,
    sky: ['#2e6fd8', '#6fb3ec', '#cfe9f7'], sea: ['#0d4d7a', '#2b8fc4'],
    land: '#4d9a4e', sand: '#ecd9a0', fog: 'rgba(207,233,247,0.55)',
    cloudShade: 'rgba(255,255,255,0.92)', ambient: 1,
  },
  dusk: {
    label: 'Ember dusk', sunAzimuthDeg: 262, sunElevation: 0.13,
    sky: ['#2b2a63', '#8a4a86', '#ffb36b'], sea: ['#173a63', '#3f6ea6'],
    land: '#38684a', sand: '#d9b483', fog: 'rgba(255,179,107,0.4)',
    cloudShade: 'rgba(255,205,170,0.9)', ambient: 0.82,
  },
  storm: {
    label: 'Storm light', sunAzimuthDeg: 150, sunElevation: 0.3,
    sky: ['#33475e', '#5d7d99', '#b8c9d4'], sea: ['#123c52', '#2e6d8c'],
    land: '#3f7d4c', sand: '#d8c491', fog: 'rgba(184,201,212,0.62)',
    cloudShade: 'rgba(226,235,242,0.94)', ambient: 0.9,
  },
};
