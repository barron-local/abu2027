import type { BuildingSpotDef, Rect2D, TeamId, Vec3, WallBoxDef, ZoneId } from './types.ts';

/**
 * ABU Robocon 2027 Official Rulebook v1.1 Field Spec (meters, right-handed Y-up)
 * Origin (0,0,0) = center of 11×11 m Game Field on Ground top surface (y=0).
 * +X = Storage / Mustika Pillar side
 * -X = Start Zones / Ground Shared Area (Sky Block bank) side
 * -Z = RED team half, +Z = BLUE team half (mirrored via z -> -z)
 */
export const FIELD = {
  SIZE: 11.0,
  HALF: 5.5,
  KERB_THICK: 0.10,
  KERB_HEIGHT: 0.12,
  DIVIDER_THICK: 0.05,
  DIVIDER_HEIGHT: 0.18,
  L1_BARRIER_THICK: 0.05,
  L1_BARRIER_HEIGHT: 0.14,

  L1_SIZE: 6.0,
  L1_HALF: 3.0,
  L1_Y: 0.60,

  L2_SIZE: 3.0,
  L2_HALF: 1.5,
  L2_Y: 0.90,

  // Ground -> L1 access strip along |z| in [3.0, 4.0]
  STRIP_Z_MIN: 3.0,
  STRIP_Z_MAX: 4.0,
  TA_X_MIN: -1.8,
  TA_X_MAX: -0.8,
  STAIRS_L1_X_MIN: -2.7,
  STAIRS_L1_X_MAX: -1.8,
  STAIR_TREAD_DEPTH: 0.30,
  STAIR_RISER_H: 0.15,
  STAIR_WIDTH: 1.00,
  RAMP_X_MIN: -0.8,
  RAMP_X_MAX: 2.7, // 3.5 m run
  RAMP_RUN: 3.5,
  RAMP_ANGLE: Math.atan2(0.60, 3.5), // ~9.728 deg

  // L1 -> L2 stairs
  STAIRS_L2_X_MIN: -0.5,
  STAIRS_L2_X_MAX: 0.5,
  STAIRS_L2_Z_INNER: 1.5,
  STAIRS_L2_Z_OUTER: 1.8,
  STAIRS_L2_Y: 0.75,

  // Pillars (PVC Ø270 mm, cup Ø180 mm × 100 mm deep)
  PILLAR_RADIUS: 0.135,
  CUP_INNER_RADIUS: 0.090,
  CUP_DEPTH: 0.100,
  MUSTIKA_PILLAR_X: 4.25,
  MUSTIKA_PILLAR_Z: 0.0,
  MUSTIKA_PILLAR_H: 0.50,
  CENTRAL_PILLAR_X: 0.0,
  CENTRAL_PILLAR_Z: 0.0,
  CENTRAL_PILLAR_H: 0.80, // above L2 (top rim at y = 1.70 m)

  // Game objects (official v1.1)
  EARTH_SIZE: 0.35,
  EARTH_MASS: 0.60,
  EARTH_PER_TEAM: 20,

  SKY_SIZE: 0.20,
  SKY_MASS: 0.22,
  SKY_COUNT: 12,

  MUSTIKA_RADIUS: 0.105, // Ø210 mm
  MUSTIKA_MASS: 0.27,

  // Match limits
  MATCH_DURATION: 180.0,
  TR_MAX_CARRY: 3,
  BR_MAX_CARRY: 2,
  START_LIMIT: 0.70,
  MAX_L: 1.40,
  MAX_W: 1.00,
  MAX_H: 1.20,
  SPOT_SIZE: 0.50,
  SPOT_TOLERANCE: 0.28, // center tolerance for legal tower placement
} as const;

export const COLORS = {
  groundRed: '#f0d2d2',
  groundBlue: '#aad2e6',
  l1Red: '#ebb4a0',
  l1Blue: '#96d7dc',
  l2: '#bebeb9',
  taRed: '#f5aa3c',
  taBlue: '#3caaf5',
  rampRed: '#c8968c',
  rampBlue: '#82b4c8',
  stairRed: '#ebb4a0',
  stairBlue: '#96d7dc',
  sharedCream: '#f5f0c8',
  spotGreen: '#286432',
  startRed: '#df2222',
  startBlue: '#3200ff',
  woodBrown: '#643e00',
  earthRed: '#df2222',
  earthBlue: '#2540ff',
  skyNeutral: '#ece3cf',
  l1Wall: '#bebeb9',
  robotSlate: '#1e293b',
  robotRail: '#cbd5e1',
  robotRed: '#dc2626',
  robotRedDark: '#991b1b',
  robotBlue: '#2563eb',
  robotBlueDark: '#1d4ed8',
  robotTeal: '#0f766e',
  robotAmber: '#ea580c',
  mustikaYellow: '#eab308',
  mustikaBlue: '#0284c7',
} as const;

export const ZONES: Record<'red' | 'blue', {
  startBR: Rect2D;
  startTR: Rect2D;
  storage: Rect2D;
  ta: Rect2D;
  l1Retry: Rect2D;
  ramp: Rect2D;
  stairsL1: Rect2D;
  stairsL2: Rect2D;
}> = {
  red: {
    // Teams freely choose Start Zone assignment (§1): BR inner straight to L1 Stairs, TR outer to Sky/Storage lane!
    startBR: { xMin: -5.50, xMax: -4.80, zMin: -4.70, zMax: -4.00, yTop: 0 },
    startTR: { xMin: -5.50, xMax: -4.80, zMin: -5.50, zMax: -4.80, yTop: 0 },
    storage: { xMin: 4.50, xMax: 5.50, zMin: -5.50, zMax: -3.50, yTop: 0 },
    ta: { xMin: -1.80, xMax: -0.80, zMin: -4.00, zMax: -3.00, yTop: 0.60 },
    l1Retry: { xMin: 2.30, xMax: 3.00, zMin: -2.20, zMax: -1.50, yTop: 0.60 },
    ramp: { xMin: -0.80, xMax: 2.70, zMin: -4.00, zMax: -3.00, yTop: 0.60 },
    stairsL1: { xMin: -2.70, xMax: -1.80, zMin: -4.00, zMax: -3.00, yTop: 0.60 },
    stairsL2: { xMin: -0.50, xMax: 0.50, zMin: -1.80, zMax: -1.50, yTop: 0.75 },
  },
  blue: {
    startBR: { xMin: -5.50, xMax: -4.80, zMin: 4.00, zMax: 4.70, yTop: 0 },
    startTR: { xMin: -5.50, xMax: -4.80, zMin: 4.80, zMax: 5.50, yTop: 0 },
    storage: { xMin: 4.50, xMax: 5.50, zMin: 3.50, zMax: 5.50, yTop: 0 },
    ta: { xMin: -1.80, xMax: -0.80, zMin: 3.00, zMax: 4.00, yTop: 0.60 },
    l1Retry: { xMin: 2.30, xMax: 3.00, zMin: 1.50, zMax: 2.20, yTop: 0.60 },
    ramp: { xMin: -0.80, xMax: 2.70, zMin: 3.00, zMax: 4.00, yTop: 0.60 },
    stairsL1: { xMin: -2.70, xMax: -1.80, zMin: 3.00, zMax: 4.00, yTop: 0.60 },
    stairsL2: { xMin: -0.50, xMax: 0.50, zMin: 1.50, zMax: 1.80, yTop: 0.75 },
  },
};

export const GROUND_SHARED_RECT: Rect2D = {
  xMin: -4.85,
  xMax: -3.65,
  zMin: -0.60,
  zMax: 0.60,
  yTop: 0,
};

export const MUSTIKA_SHARED_RECT: Rect2D = {
  xMin: 3.75,
  xMax: 4.75,
  zMin: -0.50,
  zMax: 0.50,
  yTop: 0,
};

export const L1_SHARED_RECTS: Rect2D[] = [
  { xMin: -3.00, xMax: -2.25, zMin: -0.50, zMax: 0.50, yTop: 0.60 },
  { xMin: 2.25, xMax: 3.00, zMin: -0.50, zMax: 0.50, yTop: 0.60 },
];

export const BUILDING_SPOTS: BuildingSpotDef[] = [
  // L1 Exclusive (4)
  { id: 'L1.R.W', x: -2.75, y: 0.60, z: -2.75, level: 1, owner: 'red', isShared: false, label: 'L1 Red W' },
  { id: 'L1.R.E', x: 2.75, y: 0.60, z: -2.75, level: 1, owner: 'red', isShared: false, label: 'L1 Red E' },
  { id: 'L1.B.W', x: -2.75, y: 0.60, z: 2.75, level: 1, owner: 'blue', isShared: false, label: 'L1 Blue W' },
  { id: 'L1.B.E', x: 2.75, y: 0.60, z: 2.75, level: 1, owner: 'blue', isShared: false, label: 'L1 Blue E' },
  // L1 Shared (2)
  { id: 'L1.S.W', x: -2.75, y: 0.60, z: 0.0, level: 1, owner: 'shared', isShared: true, label: 'L1 Shared W' },
  { id: 'L1.S.E', x: 2.75, y: 0.60, z: 0.0, level: 1, owner: 'shared', isShared: true, label: 'L1 Shared E' },
  // L2 Shared (4)
  { id: 'L2.R.W', x: -1.25, y: 0.90, z: -1.25, level: 2, owner: 'shared', isShared: true, label: 'L2 W-Red' },
  { id: 'L2.R.E', x: 1.25, y: 0.90, z: -1.25, level: 2, owner: 'shared', isShared: true, label: 'L2 E-Red' },
  { id: 'L2.B.W', x: -1.25, y: 0.90, z: 1.25, level: 2, owner: 'shared', isShared: true, label: 'L2 W-Blue' },
  { id: 'L2.B.E', x: 1.25, y: 0.90, z: 1.25, level: 2, owner: 'shared', isShared: true, label: 'L2 E-Blue' },
];

export function buildFieldColliders(): WallBoxDef[] {
  const H = FIELD.HALF;
  const K = FIELD.KERB_THICK;
  const KH = FIELD.KERB_HEIGHT;
  const DT = FIELD.DIVIDER_THICK;
  const DH = FIELD.DIVIDER_HEIGHT;
  const BT = FIELD.L1_BARRIER_THICK;
  const BH = FIELD.L1_BARRIER_HEIGHT;

  const boxes: WallBoxDef[] = [
    // Ground floor slab (-0.12 to 0.00)
    { id: 'ground_slab', xMin: -H - K, xMax: H + K, yMin: -0.12, yMax: 0.0, zMin: -H - K, zMax: H + K, color: '#94a3b8', kind: 'slab' },

    // Outer boundary kerbs (11×11m interior)
    { id: 'kerb_w', xMin: -H - K, xMax: -H, yMin: 0, yMax: KH, zMin: -H - K, zMax: H + K, color: COLORS.woodBrown, kind: 'kerb' },
    { id: 'kerb_e', xMin: H, xMax: H + K, yMin: 0, yMax: KH, zMin: -H - K, zMax: H + K, color: COLORS.woodBrown, kind: 'kerb' },
    { id: 'kerb_n', xMin: -H, xMax: H, yMin: 0, yMax: KH, zMin: -H - K, zMax: -H, color: COLORS.woodBrown, kind: 'kerb' },
    { id: 'kerb_s', xMin: -H, xMax: H, yMin: 0, yMax: KH, zMin: H, zMax: H + K, color: COLORS.woodBrown, kind: 'kerb' },

    // Level 1 solid platform (6×6m, y = 0..0.60)
    { id: 'l1_slab', xMin: -3.0, xMax: 3.0, yMin: 0, yMax: FIELD.L1_Y, zMin: -3.0, zMax: 3.0, color: COLORS.l1Wall, kind: 'slab' },

    // Level 2 solid platform (3×3m, y = 0.60..0.90)
    { id: 'l2_slab', xMin: -1.5, xMax: 1.5, yMin: FIELD.L1_Y, yMax: FIELD.L2_Y, zMin: -1.5, zMax: 1.5, color: COLORS.l2, kind: 'slab' },

    // Center Divider Fence on Ground (gaps at Ground Shared [-4.85,-3.65] & Mustika [3.75,4.75])
    { id: 'div_g_w', xMin: -5.50, xMax: -4.85, yMin: 0, yMax: DH, zMin: -DT / 2, zMax: DT / 2, color: COLORS.woodBrown, kind: 'divider' },
    { id: 'div_g_m', xMin: -3.65, xMax: 3.75, yMin: 0, yMax: DH, zMin: -DT / 2, zMax: DT / 2, color: COLORS.woodBrown, kind: 'divider' },
    { id: 'div_g_e', xMin: 4.75, xMax: 5.50, yMin: 0, yMax: DH, zMin: -DT / 2, zMax: DT / 2, color: COLORS.woodBrown, kind: 'divider' },

    // Center Divider Fence on L1 (gaps at L2 [-1.5,1.5] and L1 Shared [±2.25..±3.0])
    { id: 'div_l1_w', xMin: -2.25, xMax: -1.50, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + DH, zMin: -DT / 2, zMax: DT / 2, color: COLORS.woodBrown, kind: 'divider' },
    { id: 'div_l1_e', xMin: 1.50, xMax: 2.25, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + DH, zMin: -DT / 2, zMax: DT / 2, color: COLORS.woodBrown, kind: 'divider' },

    // L1 Perimeter Barrier (open at TA x∈[-1.8,-0.8] and L1 Shared z∈[-0.5,0.5])
    { id: 'bar_rn_w', xMin: -3.0, xMax: -1.8, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: -3.0, zMax: -3.0 + BT, color: COLORS.l1Wall, kind: 'barrier' },
    { id: 'bar_rn_e', xMin: -0.8, xMax: 3.0, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: -3.0, zMax: -3.0 + BT, color: COLORS.l1Wall, kind: 'barrier' },
    { id: 'bar_bs_w', xMin: -3.0, xMax: -1.8, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: 3.0 - BT, zMax: 3.0, color: COLORS.l1Wall, kind: 'barrier' },
    { id: 'bar_bs_e', xMin: -0.8, xMax: 3.0, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: 3.0 - BT, zMax: 3.0, color: COLORS.l1Wall, kind: 'barrier' },
    { id: 'bar_w_r', xMin: -3.0, xMax: -3.0 + BT, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: -3.0, zMax: -0.5, color: COLORS.l1Wall, kind: 'barrier' },
    { id: 'bar_w_b', xMin: -3.0, xMax: -3.0 + BT, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: 0.5, zMax: 3.0, color: COLORS.l1Wall, kind: 'barrier' },
    { id: 'bar_e_r', xMin: 3.0 - BT, xMax: 3.0, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: -3.0, zMax: -0.5, color: COLORS.l1Wall, kind: 'barrier' },
    { id: 'bar_e_b', xMin: 3.0 - BT, xMax: 3.0, yMin: FIELD.L1_Y, yMax: FIELD.L1_Y + BH, zMin: 0.5, zMax: 3.0, color: COLORS.l1Wall, kind: 'barrier' },
  ];

  // Transfer Areas + Ground->L1 Stairs (Red & Blue)
  for (const team of ['red', 'blue'] as const) {
    const sign = team === 'red' ? -1 : 1;
    const zMin = sign < 0 ? -4.0 : 3.0;
    const zMax = sign < 0 ? -3.0 : 4.0;
    const taCol = team === 'red' ? COLORS.taRed : COLORS.taBlue;
    const stCol = team === 'red' ? COLORS.stairRed : COLORS.stairBlue;

    // Transfer Area solid support column (y = 0..0.60)
    boxes.push({ id: `ta_${team}`, xMin: -1.8, xMax: -0.8, yMin: 0, yMax: 0.60, zMin, zMax, color: taCol, kind: 'slab' });

    // 3 stair treads (0.30 m deep, 0.15 m rise each -> 4th riser steps onto TA at 0.60 m)
    boxes.push({ id: `st1_${team}_1`, xMin: -2.7, xMax: -2.4, yMin: 0, yMax: 0.15, zMin, zMax, color: stCol, kind: 'step' });
    boxes.push({ id: `st1_${team}_2`, xMin: -2.4, xMax: -2.1, yMin: 0, yMax: 0.30, zMin, zMax, color: stCol, kind: 'step' });
    boxes.push({ id: `st1_${team}_3`, xMin: -2.1, xMax: -1.8, yMin: 0, yMax: 0.45, zMin, zMax, color: stCol, kind: 'step' });

    // L1 -> L2 single intermediate step (y = 0.60..0.75)
    const szMin = sign < 0 ? -1.8 : 1.5;
    const szMax = sign < 0 ? -1.5 : 1.8;
    boxes.push({ id: `st2_${team}`, xMin: -0.5, xMax: 0.5, yMin: 0.60, yMax: 0.75, zMin: szMin, zMax: szMax, color: stCol, kind: 'step' });
  }

  return boxes;
}

export const FIELD_WALL_BOXES: WallBoxDef[] = buildFieldColliders();

export interface SkySpawnDef {
  id: string;
  row: number;
  col: number;
  x: number;
  y: number;
  z: number;
  redFaceDir: '+x' | '-x' | '+z' | '-z';
}

/**
 * Exact ABU Robocon 2027 v1.1 Figure 4 Sky Block 5×5 layout (12 blocks, center (2,2) EMPTY).
 * Pitch 0.21 m gives 1 cm spawn clearance inside the 1.20×1.20 m Ground Shared Area
 * so adjacent dynamic rigid bodies do not interpenetrate or jitter on spawn.
 */
export const SKY_SPAWNS: SkySpawnDef[] = (() => {
  const layout: Array<[number, number, '+x' | '-x' | '+z' | '-z']> = [
    [0, 0, '+x'],
    [0, 2, '+x'],
    [0, 4, '-x'],
    [1, 1, '+z'],
    [1, 3, '-z'],
    [2, 0, '-x'],
    [2, 4, '+x'],
    [3, 1, '-z'],
    [3, 3, '+z'],
    [4, 0, '+x'],
    [4, 2, '-x'],
    [4, 4, '-x'],
  ];
  const pitch = 0.21;
  const cx = -4.25;
  return layout.map(([row, col, redFaceDir], idx) => ({
    id: `sky_${idx + 1}`,
    row,
    col,
    x: cx + (2 - row) * pitch,
    y: FIELD.SKY_SIZE / 2 + 0.002,
    z: (col - 2) * pitch,
    redFaceDir,
  }));
})();

export interface EarthSpawnDef {
  id: string;
  team: TeamId;
  x: number;
  y: number;
  z: number;
  col: number;
  row: number;
  layer: number;
}

/**
 * 20 Earth Blocks per team inside Storage Area (1.00 × 2.00 m):
 * 2 columns (x) × 5 rows (z) × 2 stacked layers (y)
 */
export const EARTH_SPAWNS: EarthSpawnDef[] = (() => {
  const list: EarthSpawnDef[] = [];
  for (const team of ['red', 'blue'] as const) {
    const zCenter = team === 'red' ? -4.50 : 4.50;
    const xCenter = 5.00;
    let idx = 1;
    for (let layer = 0; layer < 2; layer++) {
      for (let col = 0; col < 2; col++) {
        for (let row = 0; row < 5; row++) {
          const x = xCenter + (col === 0 ? -0.21 : 0.21);
          const z = zCenter + (row - 2) * 0.38;
          const y = FIELD.EARTH_SIZE / 2 + layer * (FIELD.EARTH_SIZE + 0.002) + 0.002;
          list.push({
            id: `earth_${team}_${idx++}`,
            team,
            x,
            y,
            z,
            col,
            row,
            layer,
          });
        }
      }
    }
  }
  return list;
})();

export function getMustikaInitialPos(): Vec3 {
  // Ball radius 0.105 m seated in Ø0.18 m cup (r=0.09 m) on 0.50 m tall pillar
  const dz = Math.sqrt(FIELD.MUSTIKA_RADIUS ** 2 - FIELD.CUP_INNER_RADIUS ** 2);
  return {
    x: FIELD.MUSTIKA_PILLAR_X,
    y: FIELD.MUSTIKA_PILLAR_H + dz,
    z: FIELD.MUSTIKA_PILLAR_Z,
  };
}

export function getCentralCupSeatPos(): Vec3 {
  const dz = Math.sqrt(FIELD.MUSTIKA_RADIUS ** 2 - FIELD.CUP_INNER_RADIUS ** 2);
  return {
    x: FIELD.CENTRAL_PILLAR_X,
    y: FIELD.L2_Y + FIELD.CENTRAL_PILLAR_H + dz,
    z: FIELD.CENTRAL_PILLAR_Z,
  };
}

export function isInsideRect(x: number, z: number, r: Rect2D, margin = 0): boolean {
  return x >= r.xMin - margin && x <= r.xMax + margin && z >= r.zMin - margin && z <= r.zMax + margin;
}

/**
 * Analytic exact surface height for path planning & surface verification
 * (Physics still uses real Rapier colliders and raycasts!).
 */
export function getSurfaceHeightAt(x: number, z: number): number {
  if (Math.abs(x) <= 1.5 && Math.abs(z) <= 1.5) return FIELD.L2_Y;
  if (Math.abs(x) <= 0.5 && Math.abs(z) > 1.5 && Math.abs(z) <= 1.8) return FIELD.STAIRS_L2_Y;
  if (Math.abs(x) <= 3.0 && Math.abs(z) <= 3.0) return FIELD.L1_Y;
  if (Math.abs(z) >= 3.0 && Math.abs(z) <= 4.0) {
    if (x >= -1.8 && x <= -0.8) return FIELD.L1_Y; // Transfer Area
    if (x >= -2.1 && x < -1.8) return 0.45;
    if (x >= -2.4 && x < -2.1) return 0.30;
    if (x >= -2.7 && x < -2.4) return 0.15;
    if (x > -0.8 && x <= 2.7) {
      return FIELD.L1_Y * (1 - (x - -0.8) / FIELD.RAMP_RUN);
    }
  }
  return 0;
}

export function getZoneAt(x: number, y: number, z: number): ZoneId {
  if (Math.abs(x) > FIELD.HALF || Math.abs(z) > FIELD.HALF) return 'OUT_OF_BOUNDS';

  // Level 2
  if (y >= 0.78 && Math.abs(x) <= 1.5 && Math.abs(z) <= 1.5) return 'L2_SHARED';

  // L1 -> L2 stairs
  if (Math.abs(x) <= 0.5 && z >= -1.8 && z <= -1.5 && y >= 0.55) return 'STAIRS_L2_RED';
  if (Math.abs(x) <= 0.5 && z >= 1.5 && z <= 1.8 && y >= 0.55) return 'STAIRS_L2_BLUE';

  // Level 1 deck
  if (y >= 0.45 && Math.abs(x) <= 3.0 && Math.abs(z) <= 3.0) {
    if (isInsideRect(x, z, ZONES.red.l1Retry)) return 'L1_RETRY_RED';
    if (isInsideRect(x, z, ZONES.blue.l1Retry)) return 'L1_RETRY_BLUE';
    if (isInsideRect(x, z, L1_SHARED_RECTS[0])) return 'L1_SHARED_W';
    if (isInsideRect(x, z, L1_SHARED_RECTS[1])) return 'L1_SHARED_E';
    return z < 0 ? 'L1_RED' : 'L1_BLUE';
  }

  // Transfer Areas & Ground<->L1 access strips
  if (isInsideRect(x, z, ZONES.red.ta)) return 'TA_RED';
  if (isInsideRect(x, z, ZONES.blue.ta)) return 'TA_BLUE';
  if (isInsideRect(x, z, ZONES.red.ramp)) return 'RAMP_RED';
  if (isInsideRect(x, z, ZONES.blue.ramp)) return 'RAMP_BLUE';
  if (isInsideRect(x, z, ZONES.red.stairsL1)) return 'STAIRS_L1_RED';
  if (isInsideRect(x, z, ZONES.blue.stairsL1)) return 'STAIRS_L1_BLUE';

  // Ground special zones
  if (isInsideRect(x, z, ZONES.red.startBR)) return 'START_RED_BR';
  if (isInsideRect(x, z, ZONES.red.startTR)) return 'START_RED_TR';
  if (isInsideRect(x, z, ZONES.blue.startBR)) return 'START_BLUE_BR';
  if (isInsideRect(x, z, ZONES.blue.startTR)) return 'START_BLUE_TR';
  if (isInsideRect(x, z, ZONES.red.storage)) return 'STORAGE_RED';
  if (isInsideRect(x, z, ZONES.blue.storage)) return 'STORAGE_BLUE';
  if (isInsideRect(x, z, GROUND_SHARED_RECT)) return 'GROUND_SHARED';
  if (isInsideRect(x, z, MUSTIKA_SHARED_RECT)) return 'MUSTIKA_SHARED';

  return z < 0 ? 'GROUND_RED' : 'GROUND_BLUE';
}

export function zoneLabel(z: ZoneId): string {
  const map: Record<ZoneId, string> = {
    GROUND_RED: 'Ground (Red)',
    GROUND_BLUE: 'Ground (Blue)',
    START_RED_BR: 'Start Red BR',
    START_RED_TR: 'Start Red TR',
    START_BLUE_BR: 'Start Blue BR',
    START_BLUE_TR: 'Start Blue TR',
    STORAGE_RED: 'Storage Red',
    STORAGE_BLUE: 'Storage Blue',
    GROUND_SHARED: 'Sky Bank',
    MUSTIKA_SHARED: 'Mustika Zone',
    RAMP_RED: 'Ramp (Red)',
    RAMP_BLUE: 'Ramp (Blue)',
    STAIRS_L1_RED: 'Stairs L1 (Red)',
    STAIRS_L1_BLUE: 'Stairs L1 (Blue)',
    TA_RED: 'Transfer Red',
    TA_BLUE: 'Transfer Blue',
    L1_RED: 'L1 Red',
    L1_BLUE: 'L1 Blue',
    L1_RETRY_RED: 'Retry L1 (Red)',
    L1_RETRY_BLUE: 'Retry L1 (Blue)',
    L1_SHARED_W: 'L1 Shared W',
    L1_SHARED_E: 'L1 Shared E',
    STAIRS_L2_RED: 'Stairs L2 (Red)',
    STAIRS_L2_BLUE: 'Stairs L2 (Blue)',
    L2_SHARED: 'L2 Shared',
    OUT_OF_BOUNDS: 'Out of Bounds',
  };
  return map[z] ?? z;
}

export function isSharedZone(z: ZoneId): boolean {
  return (
    z === 'GROUND_SHARED' ||
    z === 'MUSTIKA_SHARED' ||
    z === 'L1_SHARED_W' ||
    z === 'L1_SHARED_E' ||
    z === 'L2_SHARED'
  );
}

export function getRobotStartPos(team: TeamId, role: 'TR' | 'BR'): Vec3 {
  const r = role === 'TR' ? ZONES[team].startTR : ZONES[team].startBR;
  return { x: (r.xMin + r.xMax) / 2, y: 0, z: (r.zMin + r.zMax) / 2 };
}

export function getSpotDef(id: string): BuildingSpotDef {
  return BUILDING_SPOTS.find((s) => s.id === id) ?? BUILDING_SPOTS[0];
}
