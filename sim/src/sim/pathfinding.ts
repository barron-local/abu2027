import { FIELD, FIELD_WALL_BOXES } from './fieldSpec.ts';
import type { TeamId } from './types.ts';

export type NavLayer = 'ground' | 'l1' | 'l2';

interface GridDef {
  layer: NavLayer;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  cell: number;
  nx: number;
  nz: number;
  blocked: Uint8Array;
}

const CELL = 0.15;

function createGrid(
  layer: NavLayer,
  xMin: number,
  xMax: number,
  zMin: number,
  zMax: number,
  robotRadius: number,
  extraBlock?: (x: number, z: number) => boolean
): GridDef {
  const nx = Math.ceil((xMax - xMin) / CELL);
  const nz = Math.ceil((zMax - zMin) / CELL);
  const blocked = new Uint8Array(nx * nz);

  for (let ix = 0; ix < nx; ix++) {
    const x = xMin + (ix + 0.5) * CELL;
    for (let iz = 0; iz < nz; iz++) {
      const z = zMin + (iz + 0.5) * CELL;
      let isBlocked = false;

      // Outer bounds check
      if (
        x < xMin + robotRadius ||
        x > xMax - robotRadius ||
        z < zMin + robotRadius ||
        z > zMax - robotRadius
      ) {
        isBlocked = true;
      }

      if (!isBlocked && layer === 'ground') {
        // L1 raised deck + TA + stairs block ground horizontal navigation (except ramp entry at x>2.55)
        const pad = robotRadius * 0.92;
        const inL1 =
          x >= -3.0 - pad &&
          x <= 3.0 + pad &&
          z >= -3.0 - pad &&
          z <= 3.0 + pad;
        const inStairBlock =
          x >= -2.7 - pad &&
          x <= -0.8 + pad &&
          Math.abs(z) >= 3.0 - pad &&
          Math.abs(z) <= 4.0 + pad;
        const inRampSide =
          x >= -0.8 - pad &&
          x <= 2.35 &&
          Math.abs(z) >= 3.0 - pad &&
          Math.abs(z) <= 4.0 + pad;
        if (inL1 || inStairBlock || inRampSide) isBlocked = true;

        // Ground divider fence segments
        if (!isBlocked) {
          for (const w of FIELD_WALL_BOXES) {
            if (w.kind !== 'divider' || w.yMin > 0.1) continue;
            if (
              x >= w.xMin - pad &&
              x <= w.xMax + pad &&
              z >= w.zMin - pad &&
              z <= w.zMax + pad
            ) {
              isBlocked = true;
              break;
            }
          }
        }
        // Mustika pillar
        if (!isBlocked && Math.hypot(x - FIELD.MUSTIKA_PILLAR_X, z - FIELD.MUSTIKA_PILLAR_Z) < FIELD.PILLAR_RADIUS + pad) {
          isBlocked = true;
        }
      }

      if (!isBlocked && layer === 'l1') {
        // L2 center platform blocks L1 flat cruising
        if (
          x >= -1.5 - robotRadius &&
          x <= 1.5 + robotRadius &&
          z >= -1.5 - robotRadius &&
          z <= 1.5 + robotRadius
        ) {
          isBlocked = true;
        }
        // L1->L2 stairs collider footprint with robot radius clearance
        if (
          !isBlocked &&
          Math.abs(x) <= 0.5 + robotRadius + 0.04 &&
          Math.abs(z) >= 1.5 &&
          Math.abs(z) <= 1.8 + robotRadius + 0.04
        ) {
          isBlocked = true;
        }
        // L1 dividers
        if (!isBlocked) {
          for (const w of FIELD_WALL_BOXES) {
            if (w.kind !== 'divider' || w.yMin < 0.5) continue;
            if (
              x >= w.xMin - robotRadius &&
              x <= w.xMax + robotRadius &&
              z >= w.zMin - robotRadius &&
              z <= w.zMax + robotRadius
            ) {
              isBlocked = true;
              break;
            }
          }
        }
        // L1 perimeter barriers
        if (!isBlocked) {
          for (const w of FIELD_WALL_BOXES) {
            if (w.kind !== 'barrier') continue;
            if (
              x >= w.xMin - robotRadius * 0.72 &&
              x <= w.xMax + robotRadius * 0.72 &&
              z >= w.zMin - robotRadius * 0.72 &&
              z <= w.zMax + robotRadius * 0.72
            ) {
              isBlocked = true;
              break;
            }
          }
        }
      }

      if (!isBlocked && layer === 'l2') {
        // Central Pillar
        if (Math.hypot(x - FIELD.CENTRAL_PILLAR_X, z - FIELD.CENTRAL_PILLAR_Z) < FIELD.PILLAR_RADIUS + robotRadius) {
          isBlocked = true;
        }
      }

      if (!isBlocked && extraBlock && extraBlock(x, z)) {
        isBlocked = true;
      }

      blocked[ix * nz + iz] = isBlocked ? 1 : 0;
    }
  }

  return { layer, xMin, xMax, zMin, zMax, cell: CELL, nx, nz, blocked };
}

const GROUND_RADIUS = 0.34;
const L1_RADIUS = 0.28;
const L2_RADIUS = 0.28;

const GRIDS: Record<NavLayer, GridDef> = {
  ground: createGrid('ground', -5.5, 5.5, -5.5, 5.5, GROUND_RADIUS),
  l1: createGrid('l1', -3.0, 3.0, -3.0, 3.0, L1_RADIUS),
  l2: createGrid('l2', -1.5, 1.5, -1.5, 1.5, L2_RADIUS),
};

function toCell(g: GridDef, x: number, z: number): [number, number] {
  const ix = Math.max(0, Math.min(g.nx - 1, Math.floor((x - g.xMin) / g.cell)));
  const iz = Math.max(0, Math.min(g.nz - 1, Math.floor((z - g.zMin) / g.cell)));
  return [ix, iz];
}

function cellCenter(g: GridDef, ix: number, iz: number): { x: number; z: number } {
  return {
    x: g.xMin + (ix + 0.5) * g.cell,
    z: g.zMin + (iz + 0.5) * g.cell,
  };
}

function findNearestWalkable(g: GridDef, ix0: number, iz0: number): [number, number] {
  if (!g.blocked[ix0 * g.nz + iz0]) return [ix0, iz0];
  for (let r = 1; r <= 12; r++) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = ix0 + dx;
        const nz = iz0 + dz;
        if (nx < 0 || nx >= g.nx || nz < 0 || nz >= g.nz) continue;
        if (!g.blocked[nx * g.nz + nz]) {
          const d = dx * dx + dz * dz;
          if (d < bestD) {
            bestD = d;
            best = [nx, nz];
          }
        }
      }
    }
    if (best) return best;
  }
  return [ix0, iz0];
}

function hasLineOfSight(
  g: GridDef,
  x0: number,
  z0: number,
  x1: number,
  z1: number
): boolean {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(2, Math.ceil(dist / (g.cell * 0.45)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const [ix, iz] = toCell(g, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
    if (g.blocked[ix * g.nz + iz]) return false;
  }
  return true;
}

/**
 * Computes an A* obstacle-avoiding path on the specified field layer.
 * Respects team zone exclusivity bias (robots strongly avoid entering opponent exclusive area).
 */
export function findPath(
  layer: NavLayer,
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  team: TeamId,
  allowCrossHalf = false
): Array<{ x: number; z: number }> {
  const g = GRIDS[layer];
  const [sx0, sz0] = toCell(g, startX, startZ);
  const [gx0, gz0] = toCell(g, goalX, goalZ);
  const [sx, sz] = findNearestWalkable(g, sx0, sz0);
  const [gx, gz] = findNearestWalkable(g, gx0, gz0);

  if (sx === gx && sz === gz) {
    return [{ x: goalX, z: goalZ }];
  }

  const total = g.nx * g.nz;
  const gScore = new Float32Array(total);
  gScore.fill(1e9);
  const fScore = new Float32Array(total);
  fScore.fill(1e9);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const startIdx = sx * g.nz + sz;
  const goalIdx = gx * g.nz + gz;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gx - sx, gz - sz);

  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;

  const dirs: Array<[number, number, number]> = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  let iterations = 0;
  const maxIter = 4500;
  let found = false;

  while (open.length > 0 && iterations++ < maxIter) {
    // Pick lowest fScore node
    let bestPos = 0;
    let current = open[0];
    let bestF = fScore[current];
    for (let i = 1; i < open.length; i++) {
      const idx = open[i];
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        current = idx;
        bestPos = i;
      }
    }
    if (current === goalIdx) {
      found = true;
      break;
    }
    open.splice(bestPos, 1);
    inOpen[current] = 0;
    closed[current] = 1;

    const cx = Math.floor(current / g.nz);
    const cz = current % g.nz;

    for (const [dx, dz, stepCost] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= g.nx || nz < 0 || nz >= g.nz) continue;
      const nIdx = nx * g.nz + nz;
      if (closed[nIdx] || g.blocked[nIdx]) continue;
      // Prevent diagonal corner cutting
      if (dx !== 0 && dz !== 0) {
        if (g.blocked[(cx + dx) * g.nz + cz] || g.blocked[cx * g.nz + (cz + dz)]) continue;
      }

      const wp = cellCenter(g, nx, nz);
      let penalty = 0;
      if (!allowCrossHalf && layer !== 'l2') {
        const oppHalf = team === 'red' ? wp.z > 0.45 : wp.z < -0.45;
        if (oppHalf) penalty += 18.0; // Legal bias: stay on own side outside shared zones
      }

      const tentativeG = gScore[current] + stepCost + penalty;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(gx - nx, gz - nz);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  if (!found) {
    return [{ x: goalX, z: goalZ }];
  }

  // Reconstruct path
  const raw: Array<{ x: number; z: number }> = [];
  let cur = goalIdx;
  while (cur !== -1) {
    const ix = Math.floor(cur / g.nz);
    const iz = cur % g.nz;
    raw.push(cellCenter(g, ix, iz));
    if (cur === startIdx) break;
    cur = cameFrom[cur];
  }
  raw.reverse();
  if (raw.length > 0) {
    raw[raw.length - 1] = { x: goalX, z: goalZ };
  }

  // Smooth via line-of-sight pruning
  if (raw.length <= 2) return raw;
  const smoothed: Array<{ x: number; z: number }> = [raw[0]];
  let anchor = 0;
  while (anchor < raw.length - 1) {
    let next = anchor + 1;
    for (let test = raw.length - 1; test > anchor + 1; test--) {
      if (hasLineOfSight(g, raw[anchor].x, raw[anchor].z, raw[test].x, raw[test].z)) {
        next = test;
        break;
      }
    }
    smoothed.push(raw[next]);
    anchor = next;
  }

  // Drop start cell if very close
  if (smoothed.length > 1 && Math.hypot(smoothed[0].x - startX, smoothed[0].z - startZ) < 0.25) {
    smoothed.shift();
  }
  return smoothed;
}
