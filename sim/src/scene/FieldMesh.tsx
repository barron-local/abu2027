import { Html } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import {
  BUILDING_SPOTS,
  COLORS,
  FIELD,
  FIELD_WALL_BOXES,
  GROUND_SHARED_RECT,
  L1_SHARED_RECTS,
  MUSTIKA_SHARED_RECT,
  ZONES,
} from '../sim/fieldSpec.ts';
import type { TowerEvaluation } from '../sim/types.ts';
import { createRampStripeTexture, createSharedGridTexture } from './textures.ts';

function buildRampGeometry(zMin: number, zMax: number): THREE.BufferGeometry {
  const x0 = FIELD.RAMP_X_MIN; // -0.80, y=0.60
  const x1 = FIELD.RAMP_X_MAX; // +2.70, y=0.00
  const h = FIELD.L1_Y;
  // Build triangular prism directly matching Rapier convexHull collider
  const positions = new Float32Array([
    // Top sloped face (facing +Y/+X)
    x0, h, zMin,   x0, h, zMax,   x1, 0, zMax,
    x0, h, zMin,   x1, 0, zMax,   x1, 0, zMin,
    // Back vertical face (x = x0)
    x0, 0, zMin,   x0, h, zMin,   x0, h, zMax,
    x0, 0, zMin,   x0, h, zMax,   x0, 0, zMax,
    // Side face zMin
    x0, 0, zMin,   x1, 0, zMin,   x0, h, zMin,
    // Side face zMax
    x0, 0, zMax,   x0, h, zMax,   x1, 0, zMax,
    // Bottom face
    x0, 0, zMin,   x0, 0, zMax,   x1, 0, zMax,
    x0, 0, zMin,   x1, 0, zMax,   x1, 0, zMin,
  ]);
  const uvs = new Float32Array([
    0, 0,  0, 1,  1, 1,
    0, 0,  1, 1,  1, 0,
    0, 0,  0, 1,  1, 1,
    0, 0,  1, 1,  1, 0,
    0, 0,  1, 0,  0, 1,
    0, 0,  0, 1,  1, 0,
    0, 0,  0, 1,  1, 1,
    0, 0,  1, 1,  1, 0,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

function buildHollowPillarGeometry(height: number): THREE.LatheGeometry {
  const rOut = FIELD.PILLAR_RADIUS;
  const rIn = FIELD.CUP_INNER_RADIUS;
  const cupBot = height - FIELD.CUP_DEPTH;
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(rOut, 0),
    new THREE.Vector2(rOut, height),
    new THREE.Vector2(rIn + 0.004, height),
    new THREE.Vector2(rIn, height - 0.01),
    new THREE.Vector2(rIn, cupBot),
    new THREE.Vector2(0, cupBot),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

function ZoneLabel({ x, y, z, text, tone = 'neutral' }: {
  x: number;
  y: number;
  z: number;
  text: string;
  tone?: 'red' | 'blue' | 'gold' | 'green' | 'neutral';
}) {
  return (
    <Html position={[x, y, z]} center zIndexRange={[1, 0]}>
      <div className={`zone-tag zone-tag--${tone}`}>{text}</div>
    </Html>
  );
}

export function FieldMesh({
  showLabels,
  showGrid,
  towers,
}: {
  showLabels: boolean;
  showGrid: boolean;
  towers?: TowerEvaluation[];
}) {
  const assets = useMemo(() => {
    const rampRedGeo = buildRampGeometry(-4.0, -3.0);
    const rampBlueGeo = buildRampGeometry(3.0, 4.0);
    const rampRedTex = createRampStripeTexture(COLORS.rampRed);
    const rampBlueTex = createRampStripeTexture(COLORS.rampBlue);
    const sharedGridTex = createSharedGridTexture();
    const mustikaPillarGeo = buildHollowPillarGeometry(FIELD.MUSTIKA_PILLAR_H);
    const centralPillarGeo = buildHollowPillarGeometry(FIELD.CENTRAL_PILLAR_H);
    return {
      rampRedGeo,
      rampBlueGeo,
      rampRedTex,
      rampBlueTex,
      sharedGridTex,
      mustikaPillarGeo,
      centralPillarGeo,
    };
  }, []);

  return (
    <group name="game_field">
      {/* Arena Studio Surround Plane */}
      <mesh position={[0, -0.125, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[36, 36]} />
        <meshStandardMaterial color="#141820" roughness={0.95} metalness={0.05} />
      </mesh>
      {showGrid && (
        <gridHelper args={[28, 28, '#283040', '#1d222c']} position={[0, -0.118, 0]} />
      )}

      {/* Ground Red & Blue Painted Half Surfaces (y = 0.002 to avoid Z-fighting) */}
      <mesh position={[0, 0.002, -2.75]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FIELD.SIZE, FIELD.HALF]} />
        <meshStandardMaterial color={COLORS.groundRed} roughness={0.82} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.002, 2.75]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FIELD.SIZE, FIELD.HALF]} />
        <meshStandardMaterial color={COLORS.groundBlue} roughness={0.82} metalness={0.04} />
      </mesh>

      {/* Level 1 Red & Blue Top Surfaces */}
      <mesh position={[0, FIELD.L1_Y + 0.002, -1.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FIELD.L1_SIZE, FIELD.L1_HALF]} />
        <meshStandardMaterial color={COLORS.l1Red} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[0, FIELD.L1_Y + 0.002, 1.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FIELD.L1_SIZE, FIELD.L1_HALF]} />
        <meshStandardMaterial color={COLORS.l1Blue} roughness={0.78} metalness={0.04} />
      </mesh>

      {/* All Exact Box Colliders Rendered Visually (slabs, kerbs, dividers, barriers, stairs, TA) */}
      {FIELD_WALL_BOXES.map((b) => {
        if (b.id === 'ground_slab') return null; // Replaced by styled painted half-floors
        const cx = (b.xMin + b.xMax) * 0.5;
        const cy = (b.yMin + b.yMax) * 0.5;
        const cz = (b.zMin + b.zMax) * 0.5;
        const sx = b.xMax - b.xMin;
        const sy = b.yMax - b.yMin;
        const sz = b.zMax - b.zMin;
        const isStep = b.kind === 'step';
        const isBarrier = b.kind === 'barrier' || b.kind === 'divider' || b.kind === 'kerb';
        return (
          <group key={b.id}>
            <mesh position={[cx, cy, cz]} castShadow={b.kind !== 'slab' || b.id === 'l2_slab'} receiveShadow>
              <boxGeometry args={[sx, sy, sz]} />
              <meshStandardMaterial
                color={b.color}
                roughness={isBarrier ? 0.62 : 0.80}
                metalness={isBarrier ? 0.08 : 0.03}
              />
            </mesh>
            {/* Subtle anti-slip nosing strip on every stair tread edge */}
            {isStep && (
              <mesh
                position={[
                  b.id.startsWith('st1') ? b.xMin + 0.015 : cx,
                  b.yMax + 0.002,
                  b.id.startsWith('st2') ? (cz < 0 ? b.zMin + 0.015 : b.zMax - 0.015) : cz,
                ]}
                receiveShadow
              >
                <boxGeometry
                  args={[
                    b.id.startsWith('st1') ? 0.03 : sx,
                    0.004,
                    b.id.startsWith('st2') ? 0.03 : sz,
                  ]}
                />
                <meshStandardMaterial color="#facc15" roughness={0.5} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Exact 3.5 m Ground -> L1 Ramps */}
      <mesh geometry={assets.rampRedGeo} castShadow receiveShadow>
        <meshStandardMaterial map={assets.rampRedTex} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh geometry={assets.rampBlueGeo} castShadow receiveShadow>
        <meshStandardMaterial map={assets.rampBlueTex} roughness={0.78} metalness={0.04} />
      </mesh>

      {/* Start / Retry Zones & Storage Areas */}
      {(['red', 'blue'] as const).map((team) => {
        const z = ZONES[team];
        const col = team === 'red' ? COLORS.startRed : COLORS.startBlue;
        const borderCol = team === 'red' ? '#dc2626' : '#2563eb';
        return (
          <group key={team}>
            {/* Start BR */}
            <mesh position={[(z.startBR.xMin + z.startBR.xMax) / 2, 0.005, (z.startBR.zMin + z.startBR.zMax) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[0.7, 0.7]} />
              <meshStandardMaterial color={col} roughness={0.65} />
            </mesh>
            {/* Start TR */}
            <mesh position={[(z.startTR.xMin + z.startTR.xMax) / 2, 0.005, (z.startTR.zMin + z.startTR.zMax) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[0.7, 0.7]} />
              <meshStandardMaterial color={col} roughness={0.65} />
            </mesh>
            {/* L1 Retry Zone */}
            <mesh position={[(z.l1Retry.xMin + z.l1Retry.xMax) / 2, FIELD.L1_Y + 0.005, (z.l1Retry.zMin + z.l1Retry.zMax) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[0.7, 0.7]} />
              <meshStandardMaterial color={col} roughness={0.65} />
            </mesh>
            {/* Storage Area Border Pad */}
            <mesh position={[(z.storage.xMin + z.storage.xMax) / 2, 0.004, (z.storage.zMin + z.storage.zMax) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[1.0, 2.0]} />
              <meshStandardMaterial color={team === 'red' ? '#f8e1e1' : '#dcecf5'} roughness={0.85} />
            </mesh>
            <mesh position={[z.storage.xMin, 0.008, (z.storage.zMin + z.storage.zMax) / 2]}>
              <boxGeometry args={[0.03, 0.008, 2.0]} />
              <meshStandardMaterial color={borderCol} roughness={0.6} />
            </mesh>
          </group>
        );
      })}

      {/* Ground Shared Area (Sky Block 5×5 Figure 4 mat) */}
      <mesh
        position={[(GROUND_SHARED_RECT.xMin + GROUND_SHARED_RECT.xMax) / 2, 0.005, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[1.2, 1.2]} />
        <meshStandardMaterial map={assets.sharedGridTex} roughness={0.78} />
      </mesh>

      {/* Mustika Shared Area pad */}
      <mesh
        position={[(MUSTIKA_SHARED_RECT.xMin + MUSTIKA_SHARED_RECT.xMax) / 2, 0.005, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[1.0, 1.0]} />
        <meshStandardMaterial color={COLORS.sharedCream} roughness={0.8} />
      </mesh>

      {/* L1 Shared Area pads */}
      {L1_SHARED_RECTS.map((r, i) => (
        <mesh
          key={i}
          position={[(r.xMin + r.xMax) / 2, FIELD.L1_Y + 0.004, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[r.xMax - r.xMin, r.zMax - r.zMin]} />
          <meshStandardMaterial color={COLORS.sharedCream} roughness={0.8} />
        </mesh>
      ))}

      {/* 10 Building Spots (500×500 mm green) with active Complete Tower glow border */}
      {BUILDING_SPOTS.map((spot) => {
        const ev = towers?.find((t) => t.spotId === spot.id);
        const rimCol = ev?.complete
          ? ev.completeOwner === 'red'
            ? '#ef4444'
            : '#3b82f6'
          : '#166534';
        return (
          <group key={spot.id} position={[spot.x, spot.y, spot.z]}>
            <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[FIELD.SPOT_SIZE, FIELD.SPOT_SIZE]} />
              <meshStandardMaterial color={COLORS.spotGreen} roughness={0.72} />
            </mesh>
            {/* Outer highlight border */}
            <mesh position={[0, 0.007, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.24, 0.275, 4]} />
              <meshStandardMaterial
                color={rimCol}
                emissive={ev?.complete ? rimCol : '#000000'}
                emissiveIntensity={ev?.complete ? 0.5 : 0}
                roughness={0.5}
              />
            </mesh>
          </group>
        );
      })}

      {/* Mustika Pillar (PVC Ø270 × 500 mm with physical Ø180×100 mm cup) */}
      <mesh
        geometry={assets.mustikaPillarGeo}
        position={[FIELD.MUSTIKA_PILLAR_X, 0, FIELD.MUSTIKA_PILLAR_Z]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={COLORS.woodBrown} roughness={0.58} metalness={0.1} />
      </mesh>
      {/* Decorative collar ring */}
      <mesh position={[FIELD.MUSTIKA_PILLAR_X, 0.03, FIELD.MUSTIKA_PILLAR_Z]}>
        <cylinderGeometry args={[0.155, 0.165, 0.06, 24]} />
        <meshStandardMaterial color="#3f2700" roughness={0.65} />
      </mesh>

      {/* Central Pillar (L2, PVC Ø270 × 800 mm -> rim y = 1.70 m) */}
      <mesh
        geometry={assets.centralPillarGeo}
        position={[FIELD.CENTRAL_PILLAR_X, FIELD.L2_Y, FIELD.CENTRAL_PILLAR_Z]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={COLORS.woodBrown} roughness={0.55} metalness={0.1} />
      </mesh>
      <mesh position={[FIELD.CENTRAL_PILLAR_X, FIELD.L2_Y + 0.04, FIELD.CENTRAL_PILLAR_Z]}>
        <cylinderGeometry args={[0.16, 0.175, 0.08, 24]} />
        <meshStandardMaterial color="#3f2700" roughness={0.65} />
      </mesh>
      <mesh position={[FIELD.CENTRAL_PILLAR_X, FIELD.L2_Y + FIELD.CENTRAL_PILLAR_H - 0.015, FIELD.CENTRAL_PILLAR_Z]}>
        <cylinderGeometry args={[0.142, 0.142, 0.03, 28]} />
        <meshStandardMaterial color="#eab308" roughness={0.38} metalness={0.45} />
      </mesh>

      {/* Subtle architectural floor edge trim lines */}
      <lineSegments position={[0, 0.008, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(FIELD.L1_SIZE, 0.01, FIELD.L1_SIZE)]} />
        <lineBasicMaterial color="#1e293b" transparent opacity={0.3} />
      </lineSegments>

      {/* Optional Crisp Zone Labels */}
      {showLabels && (
        <group>
          <ZoneLabel x={-4.25} y={0.55} z={0} text="SKY BANK (5×5)" tone="gold" />
          <ZoneLabel x={4.25} y={0.95} z={0} text="MUSTIKA PILLAR" tone="gold" />
          <ZoneLabel x={0} y={2.05} z={0} text="CENTRAL PILLAR • L2" tone="gold" />
          <ZoneLabel x={5.0} y={0.95} z={-4.5} text="RED STORAGE (20)" tone="red" />
          <ZoneLabel x={5.0} y={0.95} z={4.5} text="BLUE STORAGE (20)" tone="blue" />
          <ZoneLabel x={-1.3} y={0.98} z={-3.5} text="TA RED (+5)" tone="red" />
          <ZoneLabel x={-1.3} y={0.98} z={3.5} text="TA BLUE (+5)" tone="blue" />
          <ZoneLabel x={0.9} y={0.58} z={-3.5} text="RAMP 9.7°" tone="neutral" />
          <ZoneLabel x={0.9} y={0.58} z={3.5} text="RAMP 9.7°" tone="neutral" />
          <ZoneLabel x={-2.25} y={0.62} z={-3.5} text="STAIRS 4×150" tone="red" />
          <ZoneLabel x={-2.25} y={0.62} z={3.5} text="STAIRS 4×150" tone="blue" />
        </group>
      )}
    </group>
  );
}
