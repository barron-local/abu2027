import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  BR_CLAMP_CONSTANTS,
  computeBRClampFK,
  computeTRClampFK,
  TR_CLAMP_CONSTANTS,
} from '../eng/jointHierarchy.ts';
import {
  BR_FASTENERS,
  CadBRBogie,
  CadBRBufferTray,
  CadBRChassisDeck,
  CadHexBolt,
  CadMecanumWheel,
  CadPassThroughClamp,
  CadTRCargoStack,
  CadTSlotBeam,
  defaultMatProps,
  updatePassThroughClampRefs,
  type PassThroughClampRefs,
} from '../eng/SharedRobotCAD.tsx';
import { COLORS } from '../sim/fieldSpec.ts';
import type { ObjectKind, RobotId, RobotState } from '../sim/types.ts';

function useClampRefs(): PassThroughClampRefs {
  const railsRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const stanchionLRef = useRef<THREE.Group>(null);
  const stanchionRRef = useRef<THREE.Group>(null);
  const railStripLRef = useRef<THREE.Group>(null);
  const railStripRRef = useRef<THREE.Group>(null);
  const boomLRef = useRef<THREE.Group>(null);
  const boomRRef = useRef<THREE.Group>(null);
  const fingerLRef = useRef<THREE.Group>(null);
  const fingerRRef = useRef<THREE.Group>(null);
  const bracketLRef = useRef<THREE.Mesh>(null);
  const bracketRRef = useRef<THREE.Mesh>(null);
  const padLRef = useRef<THREE.Group>(null);
  const padRRef = useRef<THREE.Group>(null);
  return {
    railsRef,
    carriageRef,
    stanchionLRef,
    stanchionRRef,
    railStripLRef,
    railStripRRef,
    boomLRef,
    boomRRef,
    fingerLRef,
    fingerRRef,
    bracketLRef,
    bracketRRef,
    padLRef,
    padRRef,
  };
}

function clampFaceXForKind(kind: ObjectKind | undefined, fallback: number): number {
  if (kind === 'earth') return 0.175 + 0.013;
  if (kind === 'mustika') return 0.105 + 0.013;
  if (kind === 'sky') return 0.100 + 0.013;
  return Math.max(0.113, Math.min(0.20, fallback));
}

/** BR / 04 FAST — exact same CAD model as Engineering Studio (SharedRobotCAD.tsx). */
export function BuilderRobotModel({
  id,
  team,
  getRobotState,
  getHeldKind,
  showCG,
  showStartBounds,
  showLabels,
}: {
  id: RobotId;
  team: 'red' | 'blue';
  getRobotState: () => RobotState | undefined;
  getHeldKind?: (objId: string) => ObjectKind | undefined;
  showCG: boolean;
  showStartBounds: boolean;
  showLabels: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const bogieABRef = useRef<THREE.Group>(null);
  const bogieCDRef = useRef<THREE.Group>(null);
  const collarFRef = useRef<THREE.Group>(null);
  const collarRRef = useRef<THREE.Group>(null);
  const chassisRef = useRef<THREE.Group>(null);
  const beamLRef = useRef<THREE.Group>(null);
  const beamRRef = useRef<THREE.Group>(null);
  const beamBoltsRef = useRef<THREE.Group>(null);
  const beamMatLRef = useRef<THREE.MeshStandardMaterial>(null);
  const beamMatRRef = useRef<THREE.MeshStandardMaterial>(null);
  const clampRefs = useClampRefs();
  const wheelRefs = useRef<Array<THREE.Group | null>>([]);
  const motorSpinRefs = useRef<Array<THREE.Group | null>>([]);
  const cgSphereRef = useRef<THREE.Mesh>(null);
  const cgLineRef = useRef<THREE.Mesh>(null);

  const teamColor = team === 'red' ? COLORS.robotRed : COLORS.robotBlue;
  const wheelAccent = team === 'red' ? '#b91c1c' : '#1d4ed8';
  const beamMat = useMemo(() => defaultMatProps('br_sliding_beam'), []);

  useFrame(() => {
    const r = getRobotState();
    if (!r || !r.brMech || !rootRef.current) return;
    const m = r.brMech;

    rootRef.current.position.set(r.pos.x, r.pos.y, r.pos.z);
    rootRef.current.rotation.set(r.pitch, r.yaw, r.roll);

    const beamY = m.hChOff + 0.025;
    if (bogieABRef.current) bogieABRef.current.position.set(0, m.abOff, -m.span * 0.5);
    if (bogieCDRef.current) bogieCDRef.current.position.set(0, m.cdOff, m.span * 0.5);
    if (collarFRef.current) collarFRef.current.position.y = beamY - m.abOff;
    if (collarRRef.current) collarRRef.current.position.y = beamY - m.cdOff;
    if (chassisRef.current) chassisRef.current.position.set(0, m.hChOff + 0.027, m.chOff);

    const beamLen = Math.max(m.span + 0.22, Math.abs(m.chOff) * 2 + 0.28);
    if (beamLRef.current) { beamLRef.current.scale.z = beamLen / 0.60; beamLRef.current.position.set(0, beamY, 0); }
    if (beamRRef.current) { beamRRef.current.scale.z = beamLen / 0.60; beamRRef.current.position.set(0, beamY, 0); }
    if (beamBoltsRef.current) beamBoltsRef.current.position.y = beamY;
    const beamHex = m.beamMode !== 'normal' ? '#f97316' : '#cbd5e1';
    if (beamMatLRef.current) beamMatLRef.current.color.set(beamHex);
    if (beamMatRRef.current) beamMatRRef.current.color.set(beamHex);

    const fk = computeBRClampFK(m.hChOff, m.chOff, m.gripperLift, m.gripperExtend);
    const heldKind = r.heldIds.length > 0 && getHeldKind ? getHeldKind(r.heldIds[0]) : undefined;
    const jawHalf = r.heldIds.length > 0 ? clampFaceXForKind(heldKind, 0.188) : Math.max(0.113, Math.min(0.20, m.gripperJaw));
    updatePassThroughClampRefs(clampRefs, BR_CLAMP_CONSTANTS, fk.carriageYLocal, fk.carriageZLocal, jawHalf, m.wristFlipAngle);

    for (let i = 0; i < r.wheelPhase.length; i++) {
      const w = wheelRefs.current[i]; if (w) w.rotation.x = r.wheelPhase[i];
      const mt = motorSpinRefs.current[i]; if (mt) mt.rotation.x = r.wheelPhase[i] * 3.5;
    }

    if (cgSphereRef.current && cgLineRef.current) {
      const safe = m.cgMargin >= 0.015;
      (cgSphereRef.current.material as THREE.MeshStandardMaterial).color.set(safe ? '#10b981' : '#ef4444');
      cgSphereRef.current.position.set(0, m.hChOff + 0.22, m.chOff * 0.72);
      cgLineRef.current.position.set(0, (m.hChOff + 0.22) * 0.5, m.chOff * 0.72);
      cgLineRef.current.scale.y = Math.max(0.1, m.hChOff + 0.22);
    }
  });

  return (
    <group ref={rootRef} name={id}>
      <group ref={beamLRef}>
        <CadTSlotBeam len={0.60} pos={[-0.23, 0, 0]} mat={beamMat} matRef={beamMatLRef} />
      </group>
      <group ref={beamRRef}>
        <CadTSlotBeam len={0.60} pos={[0.23, 0, 0]} mat={beamMat} matRef={beamMatRRef} />
      </group>
      <group ref={beamBoltsRef} position={[0, 0.145, 0]}>
        {BR_FASTENERS.slidingBeam.map((p, i) => (
          <CadHexBolt key={i} pos={p} />
        ))}
      </group>

      <group ref={chassisRef}>
        <CadBRChassisDeck />
        <CadBRBufferTray accentColor={teamColor} />
        <CadPassThroughClamp prefix="br" c={BR_CLAMP_CONSTANTS} refs={clampRefs} />
      </group>

      <group ref={bogieABRef}>
        <CadBRBogie
          baseIdx={0}
          accentColor={teamColor}
          wheelAccentColor={wheelAccent}
          wheelRefs={wheelRefs}
          motorSpinRefs={motorSpinRefs}
          collarRef={collarFRef}
        />
      </group>
      <group ref={bogieCDRef}>
        <CadBRBogie
          baseIdx={4}
          accentColor={teamColor}
          wheelAccentColor={wheelAccent}
          wheelRefs={wheelRefs}
          motorSpinRefs={motorSpinRefs}
          collarRef={collarRRef}
        />
      </group>

      {showCG && (
        <group>
          <mesh ref={cgSphereRef}><sphereGeometry args={[0.036, 12, 12]} /><meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={0.4} /></mesh>
          <mesh ref={cgLineRef}><cylinderGeometry args={[0.008, 0.008, 1, 8]} /><meshBasicMaterial color="#10b981" transparent opacity={0.65} /></mesh>
        </group>
      )}
      {showStartBounds && (
        <lineSegments position={[0, 0.35, 0]}><edgesGeometry args={[new THREE.BoxGeometry(0.7, 0.7, 0.7)]} /><lineBasicMaterial color="#facc15" /></lineSegments>
      )}
      {showLabels && (
        <Html position={[0, 0.92, 0]} center zIndexRange={[2, 0]}><div className={`robot-tag robot-tag--${team}`}>{team.toUpperCase()} BR</div></Html>
      )}
    </group>
  );
}

/** TR / 01 Transporter — exact same CAD model as Engineering Studio (SharedRobotCAD.tsx). */
export function TransporterRobotModel({
  id,
  team,
  getRobotState,
  getHeldKind,
  showStartBounds,
  showLabels,
}: {
  id: RobotId;
  team: 'red' | 'blue';
  getRobotState: () => RobotState | undefined;
  getHeldKind?: (objId: string) => ObjectKind | undefined;
  showStartBounds: boolean;
  showLabels: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const wheelRefs = useRef<Array<THREE.Group | null>>([]);
  const clampRefs = useClampRefs();

  const teamColor = team === 'red' ? COLORS.robotRed : COLORS.robotBlue;
  const teamDark = team === 'red' ? COLORS.robotRedDark : COLORS.robotBlueDark;
  const wheelAccent = team === 'red' ? '#b91c1c' : '#1d4ed8';

  const mats = useMemo(
    () => ({
      chassis: defaultMatProps('tr_chassis'),
      motor: defaultMatProps('tr_drive_motors'),
      elec: defaultMatProps('tr_electrical'),
    }),
    []
  );

  useFrame(() => {
    const r = getRobotState();
    if (!r || !r.trMech || !rootRef.current) return;
    const m = r.trMech;

    rootRef.current.position.set(r.pos.x, r.pos.y, r.pos.z);
    rootRef.current.rotation.set(r.pitch, r.yaw, r.roll);

    const fk = computeTRClampFK(m.liftHeight, m.armExtend);
    const heldKind = r.heldIds.length > 0 && getHeldKind ? getHeldKind(r.heldIds[0]) : undefined;
    const jawHalf = r.heldIds.length > 0 ? clampFaceXForKind(heldKind, 0.188) : Math.max(0.113, Math.min(0.20, m.jawGap));
    updatePassThroughClampRefs(clampRefs, TR_CLAMP_CONSTANTS, fk.carriageYLocal, fk.carriageZLocal, jawHalf, m.wristFlipAngle);

    for (let i = 0; i < r.wheelPhase.length; i++) {
      const w = wheelRefs.current[i]; if (w) w.rotation.x = r.wheelPhase[i];
    }
  });

  const wheels: Array<[number, number, number]> = [
    [-0.295, -0.035, -0.22], [0.295, -0.035, -0.22],
    [-0.295, -0.035, 0.22], [0.295, -0.035, 0.22],
  ];

  return (
    <group ref={rootRef} name={id}>
      <group position={[0, 0.085, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.54, 0.052, 0.56]} />
          <meshStandardMaterial {...mats.chassis} />
        </mesh>
        <mesh position={[0, -0.010, -0.295]} castShadow>
          <boxGeometry args={[0.58, 0.07, 0.032]} />
          <meshStandardMaterial color={teamColor} roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.010, 0.295]} castShadow>
          <boxGeometry args={[0.58, 0.07, 0.032]} />
          <meshStandardMaterial color={teamDark} roughness={0.5} />
        </mesh>

        {wheels.map(([wx, wy, wz], i) => {
          const slant = (wx < 0 ? -1 : 1) * (wz < 0 ? -1 : 1);
          return (
            <group key={i} position={[wx * 0.72, wy, wz]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.024, 0.024, 0.095, 16]} />
                <meshStandardMaterial {...mats.motor} />
              </mesh>
              <group position={[wx * 0.28, 0, 0]}>
                <CadMecanumWheel
                  radius={0.05}
                  width={0.048}
                  slantSign={slant}
                  partId="tr_wheels"
                  accentColor={wheelAccent}
                  withAxleStub={true}
                  hubRef={(el) => { wheelRefs.current[i] = el; }}
                />
              </group>
            </group>
          );
        })}

        <group position={[0, 0.050, 0.200]}>
          <mesh position={[-0.14, 0, 0]}>
            <boxGeometry args={[0.16, 0.048, 0.10]} />
            <meshStandardMaterial {...mats.elec} />
          </mesh>
          <mesh position={[0.17, 0.020, 0.02]}>
            <cylinderGeometry args={[0.026, 0.026, 0.02, 14]} />
            <meshStandardMaterial color="#dc2626" roughness={0.35} />
          </mesh>
        </group>

        <group position={[0, 0.026, 0]}>
          <CadTRCargoStack accentColor={teamColor} />
          <CadPassThroughClamp prefix="tr" c={TR_CLAMP_CONSTANTS} refs={clampRefs} />
        </group>
      </group>

      {showStartBounds && (
        <lineSegments position={[0, 0.35, 0]}><edgesGeometry args={[new THREE.BoxGeometry(0.7, 0.7, 0.7)]} /><lineBasicMaterial color="#facc15" /></lineSegments>
      )}
      {showLabels && (
        <Html position={[0, 0.86, 0]} center zIndexRange={[2, 0]}><div className={`robot-tag robot-tag--${team}`}>{team.toUpperCase()} TR</div></Html>
      )}
    </group>
  );
}
