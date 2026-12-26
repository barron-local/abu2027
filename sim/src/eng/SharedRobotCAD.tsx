import { useMemo } from 'react';
import * as THREE from 'three';
import { defaultMaterialForPart, getMaterialTextures } from './engMaterials.ts';
import { BR_CLAMP_CONSTANTS, TR_CLAMP_CONSTANTS } from './jointHierarchy.ts';
import { PARTS_CATALOG } from './partsCatalog.ts';

export const BR_FASTENERS = {
  mainFrame: PARTS_CATALOG.find((p) => p.id === 'br_main_frame')?.fastenerCoords ?? [],
  slidingBeam: PARTS_CATALOG.find((p) => p.id === 'br_sliding_beam')?.fastenerCoords ?? [],
  mountingPlates: PARTS_CATALOG.find((p) => p.id === 'br_mounting_plates')?.fastenerCoords ?? [],
  bufferTray: PARTS_CATALOG.find((p) => p.id === 'br_buffer_tray')?.fastenerCoords ?? [],
};

/** Exact default PBR material properties from Engineering Studio (cached textures). */
export function defaultMatProps(partId: string, fallbackColor?: string): Record<string, unknown> {
  const ov = defaultMaterialForPart(partId);
  const tex = getMaterialTextures(ov.preset, ov.textureScale);
  return {
    color: fallbackColor ?? ov.color,
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: ov.normalScale * 0.008,
    roughnessMap: tex.roughnessMap,
    metalness: ov.metalness,
    roughness: ov.roughness,
  };
}

function createCableGeo(points: Array<[number, number, number]>, r = 0.005): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, 20, r, 6, false);
}

let cachedBRCableGeos: {
  powerRed: THREE.TubeGeometry;
  powerBlk: THREE.TubeGeometry;
  canBusL: THREE.TubeGeometry;
  canBusR: THREE.TubeGeometry;
} | null = null;

export function getBRCableGeos() {
  if (!cachedBRCableGeos) {
    cachedBRCableGeos = {
      powerRed: createCableGeo([[0.055, 0.045, 0.020], [0.085, 0.052, 0.050], [0.195, 0.038, 0.075], [0.125, 0.046, 0.045]], 0.0045),
      powerBlk: createCableGeo([[-0.115, 0.045, 0.020], [-0.155, 0.034, 0.065], [0.085, 0.036, 0.065]], 0.0045),
      canBusL: createCableGeo([[0.095, 0.042, -0.020], [0.060, 0.034, -0.060], [-0.180, 0.038, -0.065]], 0.0032),
      canBusR: createCableGeo([[0.155, 0.042, -0.020], [0.185, 0.034, -0.045], [0.205, 0.032, -0.065]], 0.0032),
    };
  }
  return cachedBRCableGeos;
}

/** Zinc-plated hex bolt + washer identical to Engineering Studio. */
export function CadHexBolt({
  pos,
  rot = [0, 0, 0],
  scale = 1,
}: {
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: number;
}) {
  const tex = getMaterialTextures('fastener_zinc', 1);
  return (
    <group position={pos} rotation={rot} scale={scale}>
      <mesh>
        <cylinderGeometry args={[0.0095, 0.0095, 0.0025, 12]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.0045, 0]}>
        <cylinderGeometry args={[0.0068, 0.0068, 0.008, 6]} />
        <meshStandardMaterial color="#e4e4e7" map={tex.map} metalness={0.92} roughness={0.22} />
      </mesh>
    </group>
  );
}

/** Brushed aluminum extrusion with side & top T-slot channels. */
export function CadTSlotBeam({
  len,
  pos,
  mat,
  matRef,
}: {
  len: number;
  pos: [number, number, number];
  mat: Record<string, unknown>;
  matRef?: React.RefObject<THREE.MeshStandardMaterial>;
}) {
  return (
    <group position={pos}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.044, 0.052, len]} />
        <meshStandardMaterial ref={matRef} {...mat} />
      </mesh>
      {([-0.023, 0.023] as const).map((gx) => (
        <mesh key={gx} position={[gx, 0, 0]}>
          <boxGeometry args={[0.004, 0.012, len * 0.99]} />
          <meshStandardMaterial color="#0f172a" roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 0.027, 0]}>
        <boxGeometry args={[0.014, 0.004, len * 0.99]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} />
      </mesh>
    </group>
  );
}

/** Exact CAD Mecanum wheel shared across Engineering Studio, Match Arena, and Stair Test Bench. */
export function CadMecanumWheel({
  radius,
  width,
  slantSign,
  partId,
  accentColor,
  hubRef,
  withAxleStub,
}: {
  radius: number;
  width: number;
  slantSign: number;
  partId: string;
  accentColor: string;
  hubRef?: (el: THREE.Group | null) => void;
  withAxleStub?: boolean;
}) {
  const wheelMat = useMemo(() => defaultMatProps(partId), [partId]);
  const accentMat = useMemo(() => defaultMatProps(partId, accentColor), [partId, accentColor]);
  const sideDir = slantSign >= 0 ? 1 : -1;

  const rollers = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return { y: Math.cos(a) * (radius * 0.78), z: Math.sin(a) * (radius * 0.78), a };
      }),
    [radius]
  );

  return (
    <group ref={hubRef}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius * 0.72, radius * 0.72, width * 0.92, 20]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.28} />
      </mesh>
      {rollers.map((r, i) => (
        <mesh key={i} position={[0, r.y, r.z]} rotation={[r.a, 0, slantSign * (Math.PI / 4)]} castShadow>
          <cylinderGeometry args={[radius * 0.25, radius * 0.25, width * 1.06, 10]} />
          <meshStandardMaterial {...(i % 2 === 0 ? wheelMat : accentMat)} />
        </mesh>
      ))}
      {withAxleStub && (
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-sideDir * 0.036, 0, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.040, 12]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} />
        </mesh>
      )}
    </group>
  );
}

export interface PassThroughClampRefs {
  railsRef: React.RefObject<THREE.Group>;
  carriageRef: React.RefObject<THREE.Group>;
  stanchionLRef: React.RefObject<THREE.Group>;
  stanchionRRef: React.RefObject<THREE.Group>;
  railStripLRef: React.RefObject<THREE.Group>;
  railStripRRef: React.RefObject<THREE.Group>;
  boomLRef: React.RefObject<THREE.Group>;
  boomRRef: React.RefObject<THREE.Group>;
  fingerLRef: React.RefObject<THREE.Group>;
  fingerRRef: React.RefObject<THREE.Group>;
  bracketLRef: React.RefObject<THREE.Mesh>;
  bracketRRef: React.RefObject<THREE.Mesh>;
  padLRef: React.RefObject<THREE.Group>;
  padRRef: React.RefObject<THREE.Group>;
}

/** Updates Open-Back Pass-Through C-Clamp smoothly with zero allocations (60 FPS). */
export function updatePassThroughClampRefs(
  refs: PassThroughClampRefs,
  c: typeof BR_CLAMP_CONSTANTS | typeof TR_CLAMP_CONSTANTS,
  carriageY: number,
  carriageZ: number,
  clampFaceX: number,
  rotRad: number
): void {
  if (refs.railsRef.current) refs.railsRef.current.position.y = carriageY;
  if (refs.carriageRef.current) refs.carriageRef.current.position.z = carriageZ;

  // Stretch vertical lift stanchions cleanly down to chassis / mast base
  const stanchionH = Math.max(0.08, carriageY + 0.05);
  const stripH = Math.max(0.06, carriageY + 0.02);
  for (const sRef of [refs.stanchionLRef, refs.stanchionRRef]) {
    if (sRef.current) {
      sRef.current.position.y = -carriageY * 0.5;
      sRef.current.scale.y = stanchionH;
    }
  }
  for (const rRef of [refs.railStripLRef, refs.railStripRRef]) {
    if (rRef.current) {
      rRef.current.position.y = -carriageY * 0.5;
      rRef.current.scale.y = stripH;
    }
  }

  // Keep telescoping 3K carbon-fiber booms anchored over rear bay/tray
  const boomCenterZ = (c.stowedZ - carriageZ) * 0.5;
  if (refs.boomLRef.current) refs.boomLRef.current.position.z = boomCenterZ;
  if (refs.boomRRef.current) refs.boomRRef.current.position.z = boomCenterZ;

  // Dynamically bridge L-brackets between fixed ±railSideX booms and moving Finger L/R plates
  if (refs.fingerLRef.current) refs.fingerLRef.current.position.x = -clampFaceX;
  if (refs.fingerRRef.current) refs.fingerRRef.current.position.x = clampFaceX;
  const brLen = Math.max(0.018, Math.abs(c.railSideX - clampFaceX) + 0.016);
  const brOff = (c.railSideX - clampFaceX) * 0.5;
  if (refs.bracketLRef.current) {
    refs.bracketLRef.current.position.x = -brOff;
    refs.bracketLRef.current.scale.x = brLen;
  }
  if (refs.bracketRRef.current) {
    refs.bracketRRef.current.position.x = brOff;
    refs.bracketRRef.current.scale.x = brLen;
  }

  if (refs.padLRef.current) refs.padLRef.current.rotation.x = rotRad;
  if (refs.padRRef.current) refs.padRRef.current.rotation.x = rotRad;
}

/** Exact Open-Back Side-Clamping Pass-Through Elevator + Active Finger L / Passive 6001ZZ Idler R. */
export function CadPassThroughClamp({
  prefix,
  c,
  carriageY = c.baseLiftY,
  carriageZ = c.extendedZ,
  clampFaceX = 0.195,
  rotRad = 0,
  refs,
  showFasteners = true,
  children,
}: {
  prefix: 'br' | 'tr';
  c: typeof BR_CLAMP_CONSTANTS | typeof TR_CLAMP_CONSTANTS;
  carriageY?: number;
  carriageZ?: number;
  clampFaceX?: number;
  rotRad?: number;
  refs?: PassThroughClampRefs;
  showFasteners?: boolean;
  children?: React.ReactNode;
}) {
  const isBR = prefix === 'br';
  const boomLen = Math.abs(c.extendedZ - c.stowedZ) + 0.16;
  const boomCenterZ = (c.stowedZ - carriageZ) * 0.5;
  const brLen = Math.max(0.018, Math.abs(c.railSideX - clampFaceX) + 0.016);
  const brOff = (c.railSideX - clampFaceX) * 0.5;

  const mats = useMemo(
    () => ({
      rails: defaultMatProps(`${prefix}_side_rails`),
      car: defaultMatProps(`${prefix}_clamp_carriage`),
      fl: defaultMatProps(`${prefix}_finger_left`),
      fr: defaultMatProps(`${prefix}_finger_right`),
      rot: defaultMatProps(`${prefix}_rotary_shaft`),
      steel: getMaterialTextures('steel_stainless', 2),
      rubber: getMaterialTextures('rubber_tread', 3),
    }),
    [prefix]
  );

  return (
    <group ref={refs?.railsRef} position={[0, carriageY, 0]}>
      {/* Vertical Side Lift Stanchions (strictly outside x = ±railSideX) */}
      {([-c.railSideX, c.railSideX] as const).map((sx, idx) => (
        <group key={sx} position={[sx, 0, isBR ? -0.06 : 0.02]}>
          <group
            ref={idx === 0 ? refs?.stanchionLRef : refs?.stanchionRRef}
            position={[0, -carriageY * 0.5, 0]}
            scale={[1, carriageY + 0.05, 1]}
          >
            <mesh castShadow>
              <boxGeometry args={[0.018, 1, 0.036]} />
              <meshStandardMaterial {...mats.rails} />
            </mesh>
          </group>
          <group
            ref={idx === 0 ? refs?.railStripLRef : refs?.railStripRRef}
            position={[sx < 0 ? -0.010 : 0.010, -carriageY * 0.5, 0]}
            scale={[1, carriageY + 0.02, 1]}
          >
            <mesh>
              <boxGeometry args={[0.006, 1, 0.014]} />
              <meshStandardMaterial color="#f1f5f9" map={mats.steel.map} metalness={0.96} roughness={0.14} />
            </mesh>
          </group>
          <mesh castShadow>
            <boxGeometry args={[0.032, 0.062, 0.068]} />
            <meshStandardMaterial color="#0f766e" roughness={0.42} metalness={0.22} />
          </mesh>
        </group>
      ))}

      {/* Open-Back Carbon-Fiber Telescoping Side Booms (ZERO center crossbar!) */}
      <group ref={refs?.carriageRef} position={[0, 0, carriageZ]}>
        {([-c.railSideX, c.railSideX] as const).map((sx, idx) => (
          <group key={sx} ref={idx === 0 ? refs?.boomLRef : refs?.boomRRef} position={[sx, 0, boomCenterZ]}>
            <mesh castShadow>
              <boxGeometry args={[0.016, 0.042, boomLen]} />
              <meshStandardMaterial {...mats.car} />
            </mesh>
            <mesh position={[sx < 0 ? 0.009 : -0.009, 0, 0]}>
              <boxGeometry args={[0.004, 0.012, boomLen * 0.96]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
            </mesh>
          </group>
        ))}

        {/* Finger L — Active Planetary Gearbox + Servo + 4× M3 Bolts + 6001ZZ + Stainless Shaft + Ø104 EPDM Disc */}
        <group ref={refs?.fingerLRef} position={[-clampFaceX, 0, 0]}>
          <mesh ref={refs?.bracketLRef} position={[-brOff, 0, 0]} scale={[brLen, 1, 1]} castShadow>
            <boxGeometry args={[1, 0.032, 0.038]} />
            <meshStandardMaterial color="#475569" metalness={0.88} roughness={0.32} />
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[c.jawPlateThick, 0.098, 0.15]} />
            <meshStandardMaterial {...mats.fl} />
          </mesh>
          <group position={[-0.016, 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.024, 0.024, 0.022, 20]} />
              <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.28} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.026, 0, 0]} castShadow>
              <cylinderGeometry args={[0.020, 0.020, 0.032, 20]} />
              <meshStandardMaterial color="#ea580c" metalness={0.45} roughness={0.42} />
            </mesh>
            {showFasteners &&
              ([-1, 1] as const).map((by) =>
                ([-1, 1] as const).map((bz) => (
                  <CadHexBolt
                    key={`${by}_${bz}`}
                    pos={[-0.012, by * 0.019, bz * 0.019]}
                    rot={[0, 0, Math.PI / 2]}
                    scale={0.55}
                  />
                ))
              )}
          </group>
          <mesh rotation={[0, Math.PI / 2, 0]} position={[0.004, 0, 0]}>
            <torusGeometry args={[0.015, 0.004, 12, 24]} />
            <meshStandardMaterial color="#f8fafc" map={mats.steel.map} metalness={0.96} roughness={0.14} />
          </mesh>
          <group ref={refs?.padLRef} position={[c.jawPlateThick * 0.5 + c.padThick * 0.5, 0, 0]} rotation={[rotRad, 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.016, 0, 0]} castShadow>
              <cylinderGeometry args={[0.006, 0.006, 0.044, 18]} />
              <meshStandardMaterial {...mats.rot} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.002, 0, 0]} castShadow>
              <cylinderGeometry args={[c.padRadius, c.padRadius, 0.007, 28]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.28} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[0.003, 0, 0]}>
              <cylinderGeometry args={[c.padRadius * 0.96, c.padRadius * 0.96, c.padThick, 28]} />
              <meshStandardMaterial color="#18181b" map={mats.rubber.map} bumpMap={mats.rubber.bumpMap} bumpScale={0.012} roughness={0.94} />
            </mesh>
            <mesh position={[-0.004, c.padRadius * 0.55, 0]}>
              <boxGeometry args={[0.008, c.padRadius * 0.72, 0.008]} />
              <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.35} />
            </mesh>
          </group>
        </group>

        {/* Finger R — Passive 6001ZZ Free-Spinning Idler Bearing & Matching Ø104 EPDM Disc */}
        <group ref={refs?.fingerRRef} position={[clampFaceX, 0, 0]}>
          <mesh ref={refs?.bracketRRef} position={[brOff, 0, 0]} scale={[brLen, 1, 1]} castShadow>
            <boxGeometry args={[1, 0.032, 0.038]} />
            <meshStandardMaterial color="#475569" metalness={0.88} roughness={0.32} />
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[c.jawPlateThick, 0.098, 0.15]} />
            <meshStandardMaterial {...mats.fr} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.012, 0, 0]}>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 6]} />
            <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.28} />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]} position={[-0.004, 0, 0]}>
            <torusGeometry args={[0.015, 0.004, 12, 24]} />
            <meshStandardMaterial color="#f8fafc" map={mats.steel.map} metalness={0.96} roughness={0.14} />
          </mesh>
          <group ref={refs?.padRRef} position={[-(c.jawPlateThick * 0.5 + c.padThick * 0.5), 0, 0]} rotation={[rotRad, 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[0.002, 0, 0]}>
              <cylinderGeometry args={[c.padRadius, c.padRadius, 0.007, 28]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.28} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.003, 0, 0]}>
              <cylinderGeometry args={[c.padRadius * 0.96, c.padRadius * 0.96, c.padThick, 28]} />
              <meshStandardMaterial color="#18181b" map={mats.rubber.map} bumpMap={mats.rubber.bumpMap} bumpScale={0.012} roughness={0.94} />
            </mesh>
            <mesh position={[0.004, c.padRadius * 0.55, 0]}>
              <boxGeometry args={[0.008, c.padRadius * 0.72, 0.008]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.35} />
            </mesh>
          </group>
        </group>

        {children}
      </group>
    </group>
  );
}

/** Upper Buffer Tray (BR / 04 FAST) — exact geometry & materials from Engineering Studio. */
export function CadBRBufferTray({
  accentColor = '#dc2626',
  showFasteners = true,
}: {
  accentColor?: string;
  showFasteners?: boolean;
}) {
  const trayMat = useMemo(() => defaultMatProps('br_buffer_tray'), []);
  const rubber = useMemo(() => getMaterialTextures('rubber_tread', 3), []);
  return (
    <group position={[0, 0.11, 0.13]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.37, 0.012, 0.30]} />
        <meshStandardMaterial {...trayMat} />
      </mesh>
      {([-0.17, 0.17] as const).map((sx) =>
        ([-0.10, 0.01] as const).map((sz) => (
          <mesh key={`${sx}_${sz}`} position={[sx, -0.047, sz]}>
            <cylinderGeometry args={[0.008, 0.008, 0.088, 12]} />
            <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.28} />
          </mesh>
        ))
      )}
      {([-0.18, 0.18] as const).map((sx) => (
        <mesh key={sx} position={[sx, 0.018, 0.005]} castShadow>
          <boxGeometry args={[0.010, 0.028, 0.29]} />
          <meshStandardMaterial color="#475569" metalness={0.86} roughness={0.34} />
        </mesh>
      ))}
      <mesh position={[0, 0.022, 0.145]} castShadow>
        <boxGeometry args={[0.37, 0.036, 0.012]} />
        <meshStandardMaterial color={accentColor} roughness={0.45} />
      </mesh>
      {([-0.135, -0.085] as const).map((rz, ri) => (
        <mesh key={ri} position={[0, 0.010, rz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.33, 14]} />
          <meshStandardMaterial color="#18181b" map={rubber.map} bumpMap={rubber.bumpMap} bumpScale={0.01} roughness={0.92} />
        </mesh>
      ))}
      {showFasteners && BR_FASTENERS.bufferTray.map((p, i) => <CadHexBolt key={i} pos={p} />)}
    </group>
  );
}

/** BR / 04 FAST Core Electronics Deck (Battery, PCB, Cables, E-Stop, LiDAR, IMU) — exact Engineering Studio match. */
export function CadBRChassisDeck({ showFasteners = true }: { showFasteners?: boolean }) {
  const mats = useMemo(
    () => ({
      main: defaultMatProps('br_main_frame'),
      bat: defaultMatProps('br_battery'),
      pdb: defaultMatProps('br_pdb_mcu'),
      estop: defaultMatProps('br_estop'),
      lidar: defaultMatProps('br_lidar'),
      imu: defaultMatProps('br_imu_encoders'),
    }),
    []
  );
  const cables = useMemo(() => getBRCableGeos(), []);

  return (
    <>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.51, 0.044, 0.24]} />
        <meshStandardMaterial {...mats.main} />
      </mesh>
      <mesh position={[0, -0.024, -0.105]}>
        <boxGeometry args={[0.48, 0.012, 0.016]} />
        <meshStandardMaterial color="#475569" metalness={0.88} roughness={0.34} />
      </mesh>
      <mesh position={[0, -0.024, 0.105]}>
        <boxGeometry args={[0.48, 0.012, 0.016]} />
        <meshStandardMaterial color="#475569" metalness={0.88} roughness={0.34} />
      </mesh>
      {showFasteners && BR_FASTENERS.mainFrame.map((p, i) => <CadHexBolt key={i} pos={p} />)}

      <group position={[-0.045, 0.044, 0.020]}>
        <mesh castShadow>
          <boxGeometry args={[0.20, 0.044, 0.11]} />
          <meshStandardMaterial {...mats.bat} />
        </mesh>
        <mesh position={[0, 0.002, 0]}>
          <boxGeometry args={[0.028, 0.048, 0.116]} />
          <meshStandardMaterial color="#64748b" metalness={0.88} roughness={0.32} />
        </mesh>
      </group>
      <group position={[0.125, 0.040, 0.020]}>
        <mesh>
          <boxGeometry args={[0.12, 0.012, 0.10]} />
          <meshStandardMaterial {...mats.pdb} />
        </mesh>
      </group>
      <mesh geometry={cables.powerRed}><meshStandardMaterial color="#ef4444" roughness={0.55} /></mesh>
      <mesh geometry={cables.powerBlk}><meshStandardMaterial color="#0f172a" roughness={0.55} /></mesh>
      <mesh geometry={cables.canBusL}><meshStandardMaterial color="#38bdf8" roughness={0.45} /></mesh>
      <mesh geometry={cables.canBusR}><meshStandardMaterial color="#38bdf8" roughness={0.45} /></mesh>
      <group position={[0.215, 0.022, 0.075]}>
        <mesh position={[0, 0.010, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.020, 14]} />
          <meshStandardMaterial color="#facc15" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.025, 0]}>
          <cylinderGeometry args={[0.024, 0.024, 0.016, 16]} />
          <meshStandardMaterial {...mats.estop} />
        </mesh>
      </group>
      <group position={[-0.205, 0.041, -0.065]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.028, 0.030, 0.034, 20]} />
          <meshStandardMaterial {...mats.lidar} />
        </mesh>
      </group>
      <mesh position={[0.205, 0.027, -0.065]}>
        <boxGeometry args={[0.034, 0.010, 0.026]} />
        <meshStandardMaterial {...mats.imu} />
      </mesh>
    </>
  );
}

/** BR / 04 FAST Front/Rear Lead-Screw Bogie Yoke + 4 Columns + 4 Drive Motors + 4 Mecanum Wheels. */
export function CadBRBogie({
  baseIdx,
  accentColor = '#dc2626',
  wheelAccentColor = '#b91c1c',
  rW = 0.04,
  wheelRefs,
  motorSpinRefs,
  collarRef,
  liftMotorRef,
  showFasteners = true,
}: {
  baseIdx: number;
  accentColor?: string;
  wheelAccentColor?: string;
  rW?: number;
  wheelRefs?: React.MutableRefObject<Array<THREE.Group | null>>;
  motorSpinRefs?: React.MutableRefObject<Array<THREE.Group | null>>;
  collarRef?: React.RefObject<THREE.Group>;
  liftMotorRef?: React.RefObject<THREE.Group>;
  showFasteners?: boolean;
}) {
  const mats = useMemo(
    () => ({
      yoke: defaultMatProps('br_mounting_plates'),
      cols: defaultMatProps('br_lift_columns'),
      collars: defaultMatProps('br_guide_collars'),
      liftM: defaultMatProps('br_lift_motors'),
      motors: defaultMatProps('br_drive_motors'),
      shaft: defaultMatProps('br_gearbox_shaft'),
      brass: getMaterialTextures('brass_bronze', 4),
    }),
    []
  );

  return (
    <group>
      {([-0.23, 0.23] as const).map((sx, sIdx) => {
        const dir = sx < 0 ? -1 : 1;
        return (
          <group key={sx}>
            <group position={[sx, rW, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.032, 0.028, 0.20]} />
                <meshStandardMaterial {...mats.yoke} />
              </mesh>
              <mesh position={[0, 0.022, -0.075]}>
                <boxGeometry args={[0.024, 0.018, 0.018]} />
                <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.022, 0.075]}>
                <boxGeometry args={[0.024, 0.018, 0.018]} />
                <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.4} />
              </mesh>
            </group>
            {([-0.08, 0.08] as const).map((dz, aIdx) => {
              const wi = baseIdx + sIdx * 2 + aIdx;
              const slant = dir * (dz < 0 ? -1 : 1);
              return (
                <group key={dz}>
                  <group position={[sx, 0, dz]}>
                    <mesh position={[0, 0.30, 0]} castShadow>
                      <boxGeometry args={[0.026, 0.52, 0.026]} />
                      <meshStandardMaterial {...mats.cols} />
                    </mesh>
                    <mesh position={[0, 0.30, 0.017]}>
                      <cylinderGeometry args={[0.005, 0.005, 0.50, 12]} />
                      <meshStandardMaterial color="#d9a441" map={mats.brass.map} bumpMap={mats.brass.bumpMap} bumpScale={0.008} metalness={0.9} roughness={0.26} />
                    </mesh>
                    <mesh position={[0, 0.566, 0]}>
                      <boxGeometry args={[0.036, 0.018, 0.036]} />
                      <meshStandardMaterial color={accentColor} metalness={0.35} roughness={0.4} />
                    </mesh>
                  </group>
                  <group position={[dir * 0.19, rW, dz]}>
                    <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                      <cylinderGeometry args={[0.019, 0.019, 0.052, 18]} />
                      <meshStandardMaterial {...mats.motors} />
                    </mesh>
                    <mesh rotation={[0, 0, Math.PI / 2]} position={[dir * 0.034, 0, 0]}>
                      <cylinderGeometry args={[0.021, 0.021, 0.024, 18]} />
                      <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.28} />
                    </mesh>
                    <group ref={(el) => { if (motorSpinRefs) motorSpinRefs.current[wi] = el; }}>
                      <mesh rotation={[0, 0, Math.PI / 2]} position={[dir * 0.049, 0, 0]}>
                        <boxGeometry args={[0.008, 0.026, 0.008]} />
                        <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={0.4} />
                      </mesh>
                    </group>
                    <group position={[dir * 0.054, 0, 0]}>
                      <mesh rotation={[0, 0, Math.PI / 2]}>
                        <cylinderGeometry args={[0.005, 0.005, 0.072, 12]} />
                        <meshStandardMaterial {...mats.shaft} />
                      </mesh>
                      <mesh rotation={[0, Math.PI / 2, 0]} position={[-dir * 0.012, 0, 0]}>
                        <torusGeometry args={[0.012, 0.0035, 10, 20]} />
                        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} />
                      </mesh>
                      <mesh rotation={[0, 0, Math.PI / 2]} position={[-dir * 0.026, 0, 0]}>
                        <cylinderGeometry args={[0.011, 0.011, 0.018, 12]} />
                        <meshStandardMaterial color="#38bdf8" metalness={0.78} roughness={0.28} />
                      </mesh>
                      <group position={[dir * 0.034, 0, 0]}>
                        <CadMecanumWheel
                          radius={rW}
                          width={0.04}
                          slantSign={slant}
                          partId="br_wheels"
                          accentColor={wheelAccentColor}
                          hubRef={(el) => { if (wheelRefs) wheelRefs.current[wi] = el; }}
                        />
                      </group>
                    </group>
                  </group>
                </group>
              );
            })}
          </group>
        );
      })}

      {/* Guide collars sliding smoothly along columns to stay flush with horizontal beam */}
      <group ref={collarRef} position={[0, 0.145, 0]}>
        {([-0.23, 0.23] as const).map((sx) =>
          ([-0.08, 0.08] as const).map((dz) => (
            <mesh key={`${sx}_${dz}`} position={[sx, 0, dz]}>
              <boxGeometry args={[0.048, 0.056, 0.048]} />
              <meshStandardMaterial {...mats.collars} />
            </mesh>
          ))
        )}
      </group>

      {showFasteners && BR_FASTENERS.mountingPlates.map((p, i) => <CadHexBolt key={i} pos={p} />)}

      <group ref={liftMotorRef} position={[0, 0.565, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.046, 0.056, 0.046]} />
          <meshStandardMaterial {...mats.liftM} />
        </mesh>
        <mesh position={[0, 0.001, 0]}>
          <boxGeometry args={[0.48, 0.016, 0.022]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.35} />
        </mesh>
        {([-0.23, 0.23] as const).map((sx) => (
          <mesh key={sx} position={[sx, 0.001, 0]}>
            <boxGeometry args={[0.024, 0.016, 0.16]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, -0.032, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.014, 14]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.25} />
        </mesh>
      </group>
    </group>
  );
}

/** TR / 01 Open-Front 3-Bay Cargo Stack + Rear Wall + Rubber Intake Rollers + Sensors — exact Engineering Studio match. */
export function CadTRCargoStack({
  accentColor = '#2563eb',
}: {
  accentColor?: string;
}) {
  const mats = useMemo(
    () => ({
      mast: defaultMatProps('tr_lift_mast'),
      sn: defaultMatProps('tr_sensors'),
      rubber: getMaterialTextures('rubber_tread', 3),
    }),
    []
  );

  return (
    <>
      {([-0.24, 0.24] as const).map((cx) => (
        <group key={cx}>
          <mesh position={[cx, 0.30, 0.24]} castShadow>
            <boxGeometry args={[0.028, 0.60, 0.028]} />
            <meshStandardMaterial {...mats.mast} />
          </mesh>
          <mesh position={[cx, 0.30, 0.02]} castShadow>
            <boxGeometry args={[0.028, 0.60, 0.028]} />
            <meshStandardMaterial {...mats.mast} />
          </mesh>
          <mesh position={[cx, 0.59, 0.13]}>
            <boxGeometry args={[0.024, 0.024, 0.24]} />
            <meshStandardMaterial color="#475569" metalness={0.86} roughness={0.34} />
          </mesh>
          <mesh position={[cx * 0.90, 0.18, -0.02]}>
            <boxGeometry args={[0.012, 0.032, 0.44]} />
            <meshStandardMaterial color="#475569" metalness={0.86} roughness={0.34} />
          </mesh>
          <mesh position={[cx * 0.86, 0.42, 0.02]}>
            <boxGeometry args={[0.030, 0.014, 0.36]} />
            <meshStandardMaterial color="#64748b" metalness={0.88} roughness={0.32} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.035, 0.02]}>
        <boxGeometry args={[0.45, 0.016, 0.44]} />
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.30, 0.225]}>
        <boxGeometry args={[0.45, 0.52, 0.014]} />
        <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.42} />
      </mesh>
      {([-0.19, -0.11] as const).map((rz, ri) => (
        <mesh key={ri} position={[0, 0.048, rz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.014, 0.014, 0.42, 16]} />
          <meshStandardMaterial color="#18181b" map={mats.rubber.map} bumpMap={mats.rubber.bumpMap} bumpScale={0.01} roughness={0.92} />
        </mesh>
      ))}
      <mesh position={[0, 0.59, 0.24]}>
        <boxGeometry args={[0.50, 0.026, 0.028]} />
        <meshStandardMaterial color={accentColor} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.59, 0.02]}>
        <boxGeometry args={[0.50, 0.024, 0.028]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.3} />
      </mesh>
      <group position={[0, 0.59, 0]}>
        <mesh position={[0, 0.036, 0.24]}>
          <cylinderGeometry args={[0.036, 0.04, 0.048, 18]} />
          <meshStandardMaterial {...mats.sn} />
        </mesh>
        <mesh position={[0, 0.024, 0.02]}>
          <boxGeometry args={[0.18, 0.032, 0.04]} />
          <meshStandardMaterial color="#7c3aed" roughness={0.3} />
        </mesh>
      </group>
    </>
  );
}
