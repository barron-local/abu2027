import { Html, Line, TransformControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createEarthBlockTexture, createMustikaTexture, createSkyFaceTexture } from '../scene/textures.ts';
import type { DesignParams, MechanismState } from './engMath.ts';
import {
  defaultMaterialForPart,
  getMaterialTextures,
  type MaterialOverride,
} from './engMaterials.ts';
import {
  BR_CLAMP_CONSTANTS,
  clampJointDeg,
  getJointKeyForNode,
  getNodeById,
  isRevoluteJointNode,
  TR_CLAMP_CONSTANTS,
  type JointAngleKey,
  type JointAngles,
} from './jointHierarchy.ts';
import type { PartCategory, PartSpec } from './partsCatalog.ts';
import { CadHexBolt, CadTSlotBeam, getBRCableGeos } from './SharedRobotCAD.tsx';

export type ViewMode =
  | 'solid'
  | 'transparent'
  | 'xray'
  | 'electrical'
  | 'powerflow'
  | 'sensors';

export type GizmoMode = 'translate' | 'rotate' | 'scale';
export type GizmoSpace = 'local' | 'world';

export interface PartTransform {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
}

export const ZERO_TRANSFORM: PartTransform = {
  pos: [0, 0, 0],
  rot: [0, 0, 0],
  scale: [1, 1, 1],
};

export interface DetachedBoxPose {
  pos: [number, number, number];
  quat: [number, number, number, number];
}

interface EngRobotProps {
  parts: PartSpec[];
  params: DesignParams;
  mech: MechanismState;
  jointAngles: JointAngles;
  gripperHolding: boolean;
  releasedBoxPose: DetachedBoxPose | null;
  explode: number;
  assemblyStepLimit: number;
  viewMode: ViewMode;
  selectedNodeId: string | null;
  isolatedPartId: string | null;
  hiddenCategories: Record<PartCategory, boolean>;
  hiddenPartIds: Record<string, boolean>;
  partTransforms: Record<string, PartTransform>;
  partMaterials: Record<string, MaterialOverride>;
  gizmoEnabled: boolean;
  gizmoMode: GizmoMode;
  gizmoSpace: GizmoSpace;
  translationSnapM: number | null;
  rotationSnapDeg: number | null;
  clipEnabled: boolean;
  clipPos: number;
  showFasteners: boolean;
  showPartTags: boolean;
  onSelectNode: (nodeId: string, partId?: string) => void;
  onTransformCommit: (partId: string, t: PartTransform) => void;
  onJointAngleLive: (key: JointAngleKey, deg: number) => void;
  onJointAngleCommit: (key: JointAngleKey, deg: number) => void;
  onDraggingGizmo: (dragging: boolean) => void;
  exportGroupRef: React.MutableRefObject<THREE.Group | null>;
  nodeRefsMap: React.MutableRefObject<Map<string, THREE.Object3D>>;
  boxRef: React.MutableRefObject<THREE.Object3D | null>;
}

/**
 * CAD-Grade Robot Prototype with TRUE Open-Back Pass-Through C-Clamp Elevator:
 * - ZERO center crossbar or central arm blocking x ∈ [-0.193, +0.193]!
 * - Clamped boxes pull straight inward along dual side linear booms onto Buffer Tray / Cargo Bay!
 * - Side-Axis Rotary Flipper:
 *     Finger L = Active Motor + Planetary Gearbox + 6001ZZ Bearing + Ø104 mm EPDM Rotary Disc
 *     Finger R = Passive 6001ZZ Free-Spinning Idler Bearing + Ø104 mm EPDM Rotary Disc
 */
export function EngineeringRobot({
  parts,
  params,
  mech,
  jointAngles,
  gripperHolding,
  releasedBoxPose,
  explode,
  assemblyStepLimit,
  viewMode,
  selectedNodeId,
  isolatedPartId,
  hiddenCategories,
  hiddenPartIds,
  partTransforms,
  partMaterials,
  gizmoEnabled,
  gizmoMode,
  gizmoSpace,
  translationSnapM,
  rotationSnapDeg,
  clipEnabled,
  clipPos,
  showFasteners,
  showPartTags,
  onSelectNode,
  onTransformCommit,
  onJointAngleLive,
  onJointAngleCommit,
  onDraggingGizmo,
  exportGroupRef,
  nodeRefsMap,
  boxRef,
}: EngRobotProps) {
  const { gl, scene } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const partMeshRefs = useRef<Map<string, THREE.Group>>(new Map());
  const boxHelperRef = useRef<THREE.BoxHelper | null>(null);
  const wheelSpinRefs = useRef<Array<THREE.Group | null>>([]);
  const motorSpinRefs = useRef<Array<THREE.Group | null>>([]);
  const flowPulseRef = useRef<THREE.Group>(null);
  const spinAngleRef = useRef(0);

  const selectedNodeSpec = useMemo(() => getNodeById(selectedNodeId), [selectedNodeId]);
  const selectedPartId = selectedNodeSpec?.partId ?? null;
  const selectedIsJoint = isRevoluteJointNode(selectedNodeId);

  const clipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.6), []);

  useEffect(() => {
    gl.localClippingEnabled = clipEnabled;
    clipPlane.constant = clipPos;
  }, [gl, clipEnabled, clipPos, clipPlane]);

  useEffect(() => {
    exportGroupRef.current = rootRef.current;
  }, [exportGroupRef, params.robot]);

  useEffect(() => {
    if (boxHelperRef.current) {
      scene.remove(boxHelperRef.current);
      boxHelperRef.current.dispose();
      boxHelperRef.current = null;
    }
    const target = selectedNodeId
      ? nodeRefsMap.current.get(selectedNodeId) ?? (selectedPartId ? partMeshRefs.current.get(selectedPartId) : null)
      : null;
    if (target) {
      const helper = new THREE.BoxHelper(target, selectedIsJoint ? 0x38bdf8 : 0xfacc15);
      helper.name = 'selection_bbox';
      scene.add(helper);
      boxHelperRef.current = helper;
    }
    return () => {
      if (boxHelperRef.current) {
        scene.remove(boxHelperRef.current);
        boxHelperRef.current.dispose();
        boxHelperRef.current = null;
      }
    };
  }, [selectedNodeId, selectedPartId, selectedIsJoint, scene, params.robot, explode, assemblyStepLimit, isolatedPartId, nodeRefsMap]);

  const payloadAssets = useMemo(() => {
    const earthMat = new THREE.MeshStandardMaterial({ map: createEarthBlockTexture('#df2222', '350³'), roughness: 0.78 });
    const sideMat = new THREE.MeshStandardMaterial({ map: createSkyFaceTexture('#ece3cf', 'SKY', true), roughness: 0.72 });
    const skyMats = [
      sideMat, sideMat,
      new THREE.MeshStandardMaterial({ map: createSkyFaceTexture('#df2222', 'RED'), roughness: 0.68 }),
      new THREE.MeshStandardMaterial({ map: createSkyFaceTexture('#2540ff', 'BLUE'), roughness: 0.68 }),
      sideMat, sideMat,
    ];
    const mustikaMat = new THREE.MeshStandardMaterial({ map: createMustikaTexture(), roughness: 0.42 });
    return { earthMat, skyMats, mustikaMat };
  }, []);

  const cableGeos = useMemo(() => getBRCableGeos(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const rpmFrac = mech.motorRpmCmd / 100;
    const wheelOmega = ((params.motorNoLoadRpm * rpmFrac * 0.82) / params.gearRatio) * ((Math.PI * 2) / 60);
    const visWheelOmega = Math.sign(wheelOmega) * Math.min(Math.abs(wheelOmega), 12.0);
    spinAngleRef.current += visWheelOmega * dt;

    for (const w of wheelSpinRefs.current) if (w) w.rotation.x = spinAngleRef.current;
    for (const m of motorSpinRefs.current) if (m) m.rotation.x = spinAngleRef.current * Math.min(6, params.gearRatio / 4);
    if (flowPulseRef.current) flowPulseRef.current.rotation.z += dt * (Math.abs(rpmFrac) > 0.05 ? 4.5 : 0.8);
    if (boxHelperRef.current) boxHelperRef.current.update();
  });

  const bindNodeRef = (id: string) => (el: THREE.Group | null) => {
    if (el) nodeRefsMap.current.set(id, el);
    else nodeRefsMap.current.delete(id);
  };

  const findPart = (id: string) => parts.find((p) => p.id === id);

  const isPartVisible = (part: PartSpec | undefined): boolean => {
    if (!part) return true;
    if (isolatedPartId && part.id !== isolatedPartId) return false;
    if (part.assemblyStep > assemblyStepLimit) return false;
    if (hiddenCategories[part.category]) return false;
    if (hiddenPartIds[part.id]) return false;
    return true;
  };

  const getExplodeOff = (part: PartSpec | undefined, factor = 1): [number, number, number] => {
    if (!part) return [0, 0, 0];
    return [
      part.explodeVec[0] * explode * factor,
      part.explodeVec[1] * explode * factor,
      part.explodeVec[2] * explode * factor,
    ];
  };

  const getMat = (part: PartSpec, fallbackColor?: string): Record<string, unknown> => {
    const ov = partMaterials[part.id] ?? defaultMaterialForPart(part.id);
    const tex = getMaterialTextures(ov.preset, ov.textureScale);
    const selected = selectedPartId === part.id;

    let color = fallbackColor ?? ov.color;
    let opacity = 1;
    let transparent = false;
    let wireframe = false;
    let emissive = selected ? '#ca8a04' : '#000000';
    let emissiveIntensity = selected ? 0.16 : 0;

    if (viewMode === 'transparent') {
      if (part.category === 'chassis' || part.category === 'manipulator') {
        opacity = 0.25;
        transparent = true;
      }
    } else if (viewMode === 'xray') {
      if (part.category === 'chassis' || part.category === 'manipulator') {
        wireframe = true;
        color = '#38bdf8';
        opacity = 0.55;
        transparent = true;
      } else {
        color = part.category === 'electrical' ? '#fde047' : part.category === 'sensors' ? '#a78bfa' : '#38bdf8';
        emissive = color;
        emissiveIntensity = 0.35;
        opacity = 0.92;
        transparent = true;
      }
    } else if (viewMode === 'electrical' && part.category !== 'electrical') {
      opacity = 0.14;
      transparent = true;
    } else if (viewMode === 'powerflow' && part.category !== 'drivetrain' && part.category !== 'manipulator') {
      opacity = 0.18;
      transparent = true;
    } else if (viewMode === 'sensors' && part.category !== 'sensors') {
      opacity = 0.20;
      transparent = true;
    }

    return {
      color,
      map: wireframe ? null : tex.map,
      bumpMap: wireframe ? null : tex.bumpMap,
      bumpScale: wireframe ? 0 : ov.normalScale * 0.008,
      roughnessMap: wireframe ? null : tex.roughnessMap,
      metalness: ov.metalness,
      roughness: ov.roughness,
      opacity,
      transparent,
      depthWrite: !transparent,
      wireframe,
      emissive,
      emissiveIntensity,
      clippingPlanes: clipEnabled ? [clipPlane] : [],
      clipShadows: true,
    };
  };

  const renderHexBolt = (
    pos: [number, number, number],
    key: string,
    rot: [number, number, number] = [0, 0, 0],
    scale = 1
  ) => <CadHexBolt key={key} pos={pos} rot={rot} scale={scale} />;

  const renderTSlotBeam = (len: number, pos: [number, number, number], mat: Record<string, unknown>) => (
    <CadTSlotBeam len={len} pos={pos} mat={mat} />
  );

  const renderPartVisual = (
    nodeId: string,
    part: PartSpec | undefined,
    content: React.ReactNode,
    tagY = 0.08
  ) => {
    const visible = isPartVisible(part);
    const isSel = selectedNodeId === nodeId;
    const ov = part ? partMaterials[part.id] ?? defaultMaterialForPart(part.id) : null;
    const key = part ? `${part.id}_${viewMode}_${ov?.preset}_${ov?.textureScale}` : nodeId;
    return (
      <group
        visible={visible}
        ref={(el) => {
          if (part) {
            if (el) partMeshRefs.current.set(part.id, el);
            else partMeshRefs.current.delete(part.id);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectNode(nodeId, part?.id);
        }}
      >
        <group key={key}>{content}</group>
        {showFasteners &&
          part &&
          part.fastenerCoords.map(([fx, fy, fz], i) => renderHexBolt([fx, fy, fz], `${nodeId}_fb${i}`))}
        {showPartTags && part && (explode > 0.25 || isSel) && (
          <Html position={[0, tagY, 0]} center zIndexRange={[2, 0]}>
            <div className={`part-pin ${isSel ? 'is-selected' : ''}`}>{part.partNumber}</div>
          </Html>
        )}
      </group>
    );
  };

  const renderPayloadMesh = (isDetached = false) => {
    if (mech.payload === 'none') return null;
    const content = (
      <>
        {mech.payload === 'earth' && (
          <mesh material={payloadAssets.earthMat} castShadow>
            <boxGeometry args={[0.35, 0.35, 0.35]} />
          </mesh>
        )}
        {mech.payload === 'sky' && (
          <mesh material={payloadAssets.skyMats} castShadow>
            <boxGeometry args={[0.20, 0.20, 0.20]} />
          </mesh>
        )}
        {mech.payload === 'mustika' && (
          <mesh material={payloadAssets.mustikaMat} castShadow>
            <sphereGeometry args={[0.105, 28, 20]} />
          </mesh>
        )}
      </>
    );
    if (!isDetached) {
      return (
        <group name="grasped_box" ref={(el) => { boxRef.current = el; }}>
          {content}
        </group>
      );
    }
    if (!releasedBoxPose) return null;
    return (
      <group
        name="released_box_world"
        ref={(el) => { boxRef.current = el; }}
        position={releasedBoxPose.pos}
        quaternion={releasedBoxPose.quat}
      >
        {content}
      </group>
    );
  };

  /**
   * Reusable OPEN-BACK Side-Clamping Pass-Through Elevator + Side-Axis Rotary Finger L/R:
   * - ZERO center crossbar / central arm blocking x ∈ [-0.193, +0.193]!
   * - Slide Rail Z pulls clamped box straight down the clear center tunnel onto Buffer Tray / Cargo Bay!
   * - Finger L (Active Servo + Planetary Gearbox + 6001ZZ Bearing + Ø104 EPDM Rotary Disc)
   * - Finger R (Passive 6001ZZ Free-Spinning Idler Bearing + Ø104 EPDM Rotary Disc)
   */
  const renderPassThroughClamp = (opts: {
    prefix: 'br' | 'tr';
    c: typeof BR_CLAMP_CONSTANTS | typeof TR_CLAMP_CONSTANTS;
    innerPadHalfX: number;
    pRails: PartSpec;
    pCar: PartSpec;
    pFL: PartSpec;
    pRot: PartSpec;
    pFR: PartSpec;
    rubberTex: ReturnType<typeof getMaterialTextures>;
    steelTex: ReturnType<typeof getMaterialTextures>;
    rotRad: number;
    carriageZ: number;
    carriageY: number;
  }) => {
    const {
      prefix, c, innerPadHalfX, pRails, pCar, pFL, pRot, pFR,
      rubberTex, steelTex, rotRad, carriageZ, carriageY,
    } = opts;
    const isBR = prefix === 'br';
    const boomLen = Math.abs(c.extendedZ - c.stowedZ) + 0.16;
    const boomCenterZ = (c.stowedZ - carriageZ) * 0.5;
    const exFL = -0.14 * explode;
    const exFR = 0.14 * explode;
    const exPad = -0.08 * explode;
    const rotSelected = selectedNodeId === `${prefix}_rotary_shaft`;

    const clampFaceX = innerPadHalfX + c.padThick + c.jawPlateThick * 0.5;

    return (
      <group
        ref={bindNodeRef(`${prefix}_side_rails`)}
        name={`${prefix}_side_rails`}
        position={[0, carriageY, 0]}
      >
        {/* 1. LEFT & RIGHT SIDE ELEVATOR LIFT STANCHIONS (strictly outside x = ±railSideX!) */}
        {renderPartVisual(
          `${prefix}_side_rails`,
          pRails,
          <group>
            {([-c.railSideX, c.railSideX] as const).map((sx) => (
              <group key={sx} position={[sx, 0, isBR ? -0.06 : 0.02]}>
                {/* Vertical guide stanchion linking down solidly to chassis / mast */}
                <mesh position={[0, -carriageY * 0.5, 0]} castShadow>
                  <boxGeometry args={[0.018, carriageY + 0.05, 0.036]} />
                  <meshStandardMaterial {...getMat(pRails)} />
                </mesh>
                {/* MGN12 steel linear rail strip */}
                <mesh position={[sx < 0 ? -0.010 : 0.010, -carriageY * 0.5, 0]}>
                  <boxGeometry args={[0.006, carriageY + 0.02, 0.014]} />
                  <meshStandardMaterial color="#f1f5f9" map={steelTex.map} metalness={0.96} roughness={0.14} />
                </mesh>
                {/* Elevator slide carriage block gripping vertical rail */}
                <mesh position={[0, 0, 0]} castShadow>
                  <boxGeometry args={[0.032, 0.062, 0.068]} />
                  <meshStandardMaterial color="#0f766e" roughness={0.42} metalness={0.22} />
                </mesh>
              </group>
            ))}
          </group>,
          0.08
        )}

        {/* 2. OPEN-BACK TELESCOPING SIDE BOOMS (SLIDE Z — ZERO CENTER CROSSBAR!) */}
        <group
          ref={bindNodeRef(`${prefix}_clamp_carriage`)}
          name={`${prefix}_clamp_carriage`}
          position={[0, 0, carriageZ]}
        >
          {renderPartVisual(
            `${prefix}_clamp_carriage`,
            pCar,
            <group>
              {([-c.railSideX, c.railSideX] as const).map((sx) => (
                <group key={sx} position={[sx, 0, boomCenterZ]}>
                  {/* Twin parallel 3K carbon-fiber side telescoping booms (outer path ONLY!) */}
                  <mesh castShadow>
                    <boxGeometry args={[0.016, 0.042, boomLen]} />
                    <meshStandardMaterial {...getMat(pCar)} />
                  </mesh>
                  {/* Side linear guide strip along boom */}
                  <mesh position={[sx < 0 ? 0.009 : -0.009, 0, 0]}>
                    <boxGeometry args={[0.004, 0.012, boomLen * 0.96]} />
                    <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
                  </mesh>
                </group>
              ))}
            </group>,
            0.06
          )}

          {/* Axial coaxial indicator when Rotary Pad selected or Exploded */}
          {(rotSelected || explode > 0.05) && (
            <Line
              points={[[-clampFaceX - 0.14, 0, 0], [clampFaceX + 0.14, 0, 0]]}
              color="#ef4444"
              lineWidth={1.8}
              dashed
              dashSize={0.018}
              gapSize={0.012}
            />
          )}

          {/* 3. FINGER L — ACTIVE MOTOR + PLANETARY GEARBOX + CNC FINGER PLATE */}
          <group
            ref={bindNodeRef(`${prefix}_finger_left`)}
            name={`${prefix}_finger_left`}
            position={[-clampFaceX + exFL, 0, 0]}
          >
            {renderPartVisual(
              `${prefix}_finger_left`,
              pFL,
              <group>
                {/* L-bracket bridging side boom (x = -railSideX) inward to Finger L clamp plate */}
                <mesh position={[-(c.railSideX - clampFaceX) * 0.5, 0, 0]} castShadow>
                  <boxGeometry args={[Math.max(0.018, Math.abs(c.railSideX - clampFaceX) + 0.016), 0.032, 0.038]} />
                  <meshStandardMaterial color="#475569" metalness={0.88} roughness={0.32} />
                </mesh>
                {/* CNC Left Side Clamp Plate (open-back — NO crossbar!) */}
                <mesh castShadow>
                  <boxGeometry args={[c.jawPlateThick, 0.098, 0.15]} />
                  <meshStandardMaterial {...getMat(pFL)} />
                </mesh>
                {/* Outer Active Planetary Gearbox + Flip Servo Actuator */}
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
                      ([-1, 1] as const).map((bz) =>
                        renderHexBolt([-0.012, by * 0.019, bz * 0.019], `${prefix}_fl_b_${by}_${bz}`, [0, 0, Math.PI / 2], 0.55)
                      )
                    )}
                </group>
                {/* Inner 6001ZZ Flanged Ball Bearing Housing */}
                <mesh rotation={[0, Math.PI / 2, 0]} position={[0.004, 0, 0]}>
                  <torusGeometry args={[0.015, 0.004, 12, 24]} />
                  <meshStandardMaterial color="#f8fafc" map={steelTex.map} metalness={0.96} roughness={0.14} />
                </mesh>
              </group>,
              0.08
            )}

            {/* 4. ROTARY FLIP PAD L — ACTIVE REVOLUTE JOINT (LOCAL X: 0°–360°!) */}
            <group
              ref={bindNodeRef(`${prefix}_rotary_shaft`)}
              name={`${prefix}_rotary_shaft`}
              position={[c.jawPlateThick * 0.5 + c.padThick * 0.5 + exPad * -1, 0, 0]}
              rotation={[rotRad, 0, 0]}
            >
              {renderPartVisual(
                `${prefix}_rotary_shaft`,
                pRot,
                <group>
                  {/* Hardened stainless drive shaft */}
                  <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.016, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.006, 0.006, 0.044, 18]} />
                    <meshStandardMaterial {...getMat(pRot)} />
                  </mesh>
                  {/* Aluminum rotary flange hub */}
                  <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.002, 0, 0]} castShadow>
                    <cylinderGeometry args={[c.padRadius, c.padRadius, 0.007, 28]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.28} />
                  </mesh>
                  {/* Circular Ø104 mm EPDM rubber rotary grip disc */}
                  <mesh rotation={[0, 0, Math.PI / 2]} position={[0.003, 0, 0]}>
                    <cylinderGeometry args={[c.padRadius * 0.96, c.padRadius * 0.96, c.padThick, 28]} />
                    <meshStandardMaterial
                      color="#18181b"
                      map={rubberTex.map}
                      bumpMap={rubberTex.bumpMap}
                      bumpScale={0.012}
                      roughness={0.94}
                    />
                  </mesh>
                  {/* Bright red 0° timing index stripe so roll angle is unmistakable! */}
                  <mesh position={[-0.004, c.padRadius * 0.55, 0]}>
                    <boxGeometry args={[0.008, c.padRadius * 0.72, 0.008]} />
                    <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.35} />
                  </mesh>
                  {rotSelected && (
                    <Html position={[-0.04, 0.09, 0]} center zIndexRange={[3, 0]}>
                      <div className="part-pin is-selected">FLIP X • {Math.round(jointAngles.rotaryDeg)}°</div>
                    </Html>
                  )}
                </group>,
                0.08
              )}
            </group>
          </group>

          {/* 5. FINGER R — PASSIVE 6001ZZ FREE-SPINNING IDLER BEARING & MATCHING EPDM DISC */}
          <group
            ref={bindNodeRef(`${prefix}_finger_right`)}
            name={`${prefix}_finger_right`}
            position={[clampFaceX + exFR, 0, 0]}
          >
            {renderPartVisual(
              `${prefix}_finger_right`,
              pFR,
              <group>
                {/* L-bracket bridging right side boom inward to Finger R plate */}
                <mesh position={[(c.railSideX - clampFaceX) * 0.5, 0, 0]} castShadow>
                  <boxGeometry args={[Math.max(0.018, Math.abs(c.railSideX - clampFaceX) + 0.016), 0.032, 0.038]} />
                  <meshStandardMaterial color="#475569" metalness={0.88} roughness={0.32} />
                </mesh>
                {/* CNC Right Clamp Plate */}
                <mesh castShadow>
                  <boxGeometry args={[c.jawPlateThick, 0.098, 0.15]} />
                  <meshStandardMaterial {...getMat(pFR)} />
                </mesh>
                {/* Outer Passive Idler Locknut Cap (NO second motor!) */}
                <mesh rotation={[0, 0, Math.PI / 2]} position={[0.012, 0, 0]}>
                  <cylinderGeometry args={[0.016, 0.016, 0.012, 6]} />
                  <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.28} />
                </mesh>
                {/* Free-spinning 6001ZZ Bearing Hub */}
                <mesh rotation={[0, Math.PI / 2, 0]} position={[-0.004, 0, 0]}>
                  <torusGeometry args={[0.015, 0.004, 12, 24]} />
                  <meshStandardMaterial color="#f8fafc" map={steelTex.map} metalness={0.96} roughness={0.14} />
                </mesh>
                {/* Matching Passive Rotary Flange + Ø104 mm EPDM Disc (follows box X rotation!) */}
                <group position={[-(c.jawPlateThick * 0.5 + c.padThick * 0.5), 0, 0]} rotation={[rotRad, 0, 0]}>
                  <mesh rotation={[0, 0, Math.PI / 2]} position={[0.002, 0, 0]}>
                    <cylinderGeometry args={[c.padRadius, c.padRadius, 0.007, 28]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.28} />
                  </mesh>
                  <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.003, 0, 0]}>
                    <cylinderGeometry args={[c.padRadius * 0.96, c.padRadius * 0.96, c.padThick, 28]} />
                    <meshStandardMaterial color="#18181b" map={rubberTex.map} bumpMap={rubberTex.bumpMap} bumpScale={0.012} roughness={0.94} />
                  </mesh>
                  <mesh position={[0.004, c.padRadius * 0.55, 0]}>
                    <boxGeometry args={[0.008, c.padRadius * 0.72, 0.008]} />
                    <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.35} />
                  </mesh>
                </group>
              </group>,
              0.08
            )}
          </group>

          {/* 6. CLAMPED BOX — rotates cleanly IN-PLACE around X between Finger L & Finger R! */}
          {gripperHolding && (
            <group rotation={[rotRad, 0, 0]}>
              {renderPayloadMesh(false)}
            </group>
          )}
        </group>
      </group>
    );
  };

  const getPartTr = (partId: string | undefined): PartTransform =>
    partId ? partTransforms[partId] ?? ZERO_TRANSFORM : ZERO_TRANSFORM;

  const selectedObj = selectedNodeId ? nodeRefsMap.current.get(selectedNodeId) : undefined;
  const activePartSpec = selectedPartId ? findPart(selectedPartId) : undefined;
  const showGizmo =
    gizmoEnabled &&
    !!selectedObj &&
    !!selectedNodeSpec &&
    selectedNodeSpec.kind !== 'root' &&
    isPartVisible(activePartSpec);

  const effectiveGizmoMode: GizmoMode = selectedIsJoint ? 'rotate' : gizmoMode;
  const effectiveGizmoSpace: GizmoSpace = selectedIsJoint ? 'local' : gizmoSpace;

  const readRollXDeg = (obj: THREE.Object3D): number => {
    const e = new THREE.Euler().setFromQuaternion(obj.quaternion, 'XYZ');
    return (((e.x * 180) / Math.PI) % 360 + 360) % 360;
  };

  const handleGizmoChange = () => {
    if (!selectedObj || !selectedNodeSpec || !selectedIsJoint) return;
    const deg = readRollXDeg(selectedObj);
    selectedObj.rotation.set((deg * Math.PI) / 180, 0, 0);
    onJointAngleLive('rotaryDeg', deg);
  };

  const handleGizmoMouseUp = () => {
    onDraggingGizmo(false);
    if (!selectedObj || !selectedNodeSpec) return;
    if (selectedIsJoint) {
      const deg = readRollXDeg(selectedObj);
      selectedObj.rotation.set((deg * Math.PI) / 180, 0, 0);
      onJointAngleCommit('rotaryDeg', deg);
      return;
    }
    if (!selectedPartId) return;
    const part = findPart(selectedPartId);
    const off = getExplodeOff(part, 0.35);
    const basePos = selectedNodeSpec.pivotLocalM;
    onTransformCommit(selectedPartId, {
      pos: [
        selectedObj.position.x - basePos[0] - off[0],
        selectedObj.position.y - basePos[1] - off[1],
        selectedObj.position.z - basePos[2] - off[2],
      ],
      rot: [
        (selectedObj.rotation.x * 180) / Math.PI,
        (selectedObj.rotation.y * 180) / Math.PI,
        (selectedObj.rotation.z * 180) / Math.PI,
      ],
      scale: [selectedObj.scale.x, selectedObj.scale.y, selectedObj.scale.z],
    });
  };

  const innerPadHalfX = 0.100 + jointAngles.gripperOpenPct * 0.125;
  const rotRad = (jointAngles.rotaryDeg * Math.PI) / 180;
  const brassTex = getMaterialTextures('brass_bronze', 4);
  const rubberTex = getMaterialTextures('rubber_tread', 3);
  const steelTex = getMaterialTextures('steel_stainless', 2);

  // ==================== BUILDER ROBOT (BR / 04 FAST) ====================
  if (params.robot === 'BR') {
    const rW = (params.wheelDiameterMm / 1000) * 0.5;
    const span = 0.30 + mech.beamExtendPct * 0.30;
    const chOff = mech.chassisSlidePct * 0.16;
    const liftM = (mech.liftPct * params.liftStrokeMm) / 1000;
    const hCh = 0.12 + liftM;
    const beamLen = Math.max(span + 0.22, Math.abs(chOff) * 2 + 0.28);
    const beamY = hCh + 0.025;
    const abY = mech.stairStepTest ? 0.15 : 0;
    const cdY = 0;

    const c = BR_CLAMP_CONSTANTS;
    const carriageZ = c.stowedZ + jointAngles.slideZ * (c.extendedZ - c.stowedZ);
    const carriageY = c.baseLiftY + jointAngles.liftY * c.maxExtraLiftY;

    const pMain = findPart('br_main_frame')!;
    const pBeam = findPart('br_sliding_beam')!;
    const pYoke = findPart('br_mounting_plates')!;
    const pTray = findPart('br_buffer_tray')!;
    const pMotors = findPart('br_drive_motors')!;
    const pShaft = findPart('br_gearbox_shaft')!;
    const pWheels = findPart('br_wheels')!;
    const pCols = findPart('br_lift_columns')!;
    const pCollars = findPart('br_guide_collars')!;
    const pLiftM = findPart('br_lift_motors')!;
    const pRails = findPart('br_side_rails')!;
    const pCar = findPart('br_clamp_carriage')!;
    const pFL = findPart('br_finger_left')!;
    const pRot = findPart('br_rotary_shaft')!;
    const pFR = findPart('br_finger_right')!;
    const pBat = findPart('br_battery')!;
    const pEstop = findPart('br_estop')!;
    const pPdb = findPart('br_pdb_mcu')!;
    const pLidar = findPart('br_lidar')!;
    const pImu = findPart('br_imu_encoders')!;

    const bogies = [
      { id: 'front', z: -span * 0.5, y: abY - beamY },
      { id: 'rear', z: span * 0.5, y: cdY - beamY },
    ];
    const trBeam = getPartTr('br_sliding_beam');
    const trMain = getPartTr('br_main_frame');
    const offBeam = getExplodeOff(pBeam, 0.25);
    const offMain = getExplodeOff(pMain, 0.22);

    return (
      <>
        <group ref={rootRef} name="BR_04_FAST_CAD_PROTOTYPE">
          <group ref={bindNodeRef('br_root')} name="br_root">
            <group
              ref={bindNodeRef('br_sliding_beam')}
              name="br_sliding_beam"
              position={[trBeam.pos[0] + offBeam[0], beamY + trBeam.pos[1] + offBeam[1], trBeam.pos[2] + offBeam[2]]}
              rotation={[(trBeam.rot[0] * Math.PI) / 180, (trBeam.rot[1] * Math.PI) / 180, (trBeam.rot[2] * Math.PI) / 180]}
              scale={trBeam.scale}
            >
              {renderPartVisual(
                'br_sliding_beam',
                pBeam,
                <group>
                  {renderTSlotBeam(beamLen, [-0.23, 0, 0], getMat(pBeam, mech.beamExtendPct > 0.05 ? '#f97316' : undefined))}
                  {renderTSlotBeam(beamLen, [0.23, 0, 0], getMat(pBeam, mech.beamExtendPct > 0.05 ? '#f97316' : undefined))}
                </group>,
                0.08
              )}

              {bogies.map((bg, bi) => {
                const isFront = bi === 0;
                return (
                  <group key={bg.id} ref={isFront ? bindNodeRef('br_bogie_front') : undefined} position={[0, bg.y, bg.z]}>
                    {renderPartVisual(
                      'br_bogie_front',
                      pYoke,
                      <group>
                        {([-0.23, 0.23] as const).map((sx) => (
                          <group key={sx} position={[sx, rW, 0]}>
                            <mesh castShadow>
                              <boxGeometry args={[0.032, 0.028, 0.20]} />
                              <meshStandardMaterial {...getMat(pYoke)} />
                            </mesh>
                            <mesh position={[0, 0.022, -0.075]}><boxGeometry args={[0.024, 0.018, 0.018]} /><meshStandardMaterial color="#334155" metalness={0.82} roughness={0.4} /></mesh>
                            <mesh position={[0, 0.022, 0.075]}><boxGeometry args={[0.024, 0.018, 0.018]} /><meshStandardMaterial color="#334155" metalness={0.82} roughness={0.4} /></mesh>
                          </group>
                        ))}
                      </group>,
                      0.14
                    )}

                    <group ref={isFront ? bindNodeRef('br_lift_columns') : undefined}>
                      {renderPartVisual(
                        'br_lift_columns',
                        pCols,
                        <group>
                          {([-0.23, 0.23] as const).map((sx) =>
                            ([-0.08, 0.08] as const).map((dz) => (
                              <group key={`${sx}_${dz}`} position={[sx, 0, dz]}>
                                <mesh position={[0, 0.30, 0]} castShadow><boxGeometry args={[0.026, 0.52, 0.026]} /><meshStandardMaterial {...getMat(pCols)} /></mesh>
                                <mesh position={[0, 0.30, 0.017]}>
                                  <cylinderGeometry args={[0.005, 0.005, 0.50, 12]} />
                                  <meshStandardMaterial color="#d9a441" map={brassTex.map} bumpMap={brassTex.bumpMap} bumpScale={0.008} metalness={0.9} roughness={0.26} />
                                </mesh>
                                <mesh position={[0, 0.566, 0]}><boxGeometry args={[0.036, 0.018, 0.036]} /><meshStandardMaterial color="#dc2626" metalness={0.35} roughness={0.4} /></mesh>
                              </group>
                            ))
                          )}
                        </group>,
                        0.60
                      )}
                      <group ref={isFront ? bindNodeRef('br_guide_collars') : undefined} position={[0, -bg.y, 0]}>
                        {renderPartVisual(
                          'br_guide_collars',
                          pCollars,
                          <group>
                            {([-0.23, 0.23] as const).map((sx) =>
                              ([-0.08, 0.08] as const).map((dz) => (
                                <mesh key={`${sx}_${dz}`} position={[sx, 0, dz]}>
                                  <boxGeometry args={[0.048, 0.056, 0.048]} />
                                  <meshStandardMaterial {...getMat(pCollars)} />
                                </mesh>
                              ))
                            )}
                          </group>,
                          0.05
                        )}
                      </group>
                      <group ref={isFront ? bindNodeRef('br_lift_motors') : undefined} position={[0, 0.565, 0]}>
                        {renderPartVisual(
                          'br_lift_motors',
                          pLiftM,
                          <group>
                            <mesh castShadow><boxGeometry args={[0.046, 0.056, 0.046]} /><meshStandardMaterial {...getMat(pLiftM)} /></mesh>
                            <mesh position={[0, 0.001, 0]}><boxGeometry args={[0.48, 0.016, 0.022]} /><meshStandardMaterial color="#475569" metalness={0.85} roughness={0.35} /></mesh>
                            {([-0.23, 0.23] as const).map((sx) => (
                              <mesh key={sx} position={[sx, 0.001, 0]}><boxGeometry args={[0.024, 0.016, 0.16]} /><meshStandardMaterial color="#475569" metalness={0.85} roughness={0.35} /></mesh>
                            ))}
                            <mesh position={[0, -0.032, 0]}><cylinderGeometry args={[0.014, 0.014, 0.014, 14]} /><meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.25} /></mesh>
                          </group>,
                          0.06
                        )}
                      </group>
                    </group>

                    <group ref={isFront ? bindNodeRef('br_drive_motors') : undefined}>
                      {([-0.19, 0.19] as const).map((sx, si) =>
                        ([-0.08, 0.08] as const).map((dz, di) => {
                          const idx = bi * 4 + si * 2 + di;
                          const dir = sx < 0 ? -1 : 1;
                          return (
                            <group key={idx} position={[sx, rW, dz]}>
                              {renderPartVisual(
                                'br_drive_motors',
                                pMotors,
                                <group>
                                  <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.019, 0.019, 0.052, 18]} /><meshStandardMaterial {...getMat(pMotors)} /></mesh>
                                  <mesh rotation={[0, 0, Math.PI / 2]} position={[dir * 0.034, 0, 0]}><cylinderGeometry args={[0.021, 0.021, 0.024, 18]} /><meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.28} /></mesh>
                                  <group ref={(el) => { motorSpinRefs.current[idx] = el; }}>
                                    <mesh rotation={[0, 0, Math.PI / 2]} position={[dir * 0.049, 0, 0]}><boxGeometry args={[0.008, 0.026, 0.008]} /><meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={0.4} /></mesh>
                                  </group>
                                </group>,
                                0.06
                              )}
                              <group ref={isFront && idx === 0 ? bindNodeRef('br_gearbox_shaft') : undefined} position={[dir * 0.054, 0, 0]}>
                                {renderPartVisual(
                                  'br_gearbox_shaft',
                                  pShaft,
                                  <group>
                                    <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.005, 0.005, 0.072, 12]} /><meshStandardMaterial {...getMat(pShaft)} /></mesh>
                                    <mesh rotation={[0, Math.PI / 2, 0]} position={[-dir * 0.012, 0, 0]}><torusGeometry args={[0.012, 0.0035, 10, 20]} /><meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} /></mesh>
                                    <mesh rotation={[0, 0, Math.PI / 2]} position={[-dir * 0.026, 0, 0]}><cylinderGeometry args={[0.011, 0.011, 0.018, 12]} /><meshStandardMaterial color="#38bdf8" metalness={0.78} roughness={0.28} /></mesh>
                                  </group>,
                                  0.04
                                )}
                                <group ref={isFront && idx === 0 ? bindNodeRef('br_wheels') : undefined} position={[dir * 0.034, 0, 0]}>
                                  <group ref={(el) => { wheelSpinRefs.current[idx] = el; }}>
                                    {renderPartVisual(
                                      'br_wheels',
                                      pWheels,
                                      <group>
                                        <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[rW * 0.72, rW * 0.72, 0.036, 20]} /><meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.28} /></mesh>
                                        {Array.from({ length: 8 }).map((_, ri) => {
                                          const a = (ri / 8) * Math.PI * 2;
                                          const slant = (sx < 0 ? -1 : 1) * (dz < 0 ? -1 : 1);
                                          return (
                                            <mesh key={ri} position={[0, Math.cos(a) * (rW * 0.78), Math.sin(a) * (rW * 0.78)]} rotation={[a, 0, slant * (Math.PI / 4)]} castShadow>
                                              <cylinderGeometry args={[rW * 0.25, rW * 0.25, 0.044, 10]} />
                                              <meshStandardMaterial {...getMat(pWheels, ri % 2 === 0 ? undefined : '#b91c1c')} />
                                            </mesh>
                                          );
                                        })}
                                      </group>,
                                      0.08
                                    )}
                                  </group>
                                </group>
                              </group>
                            </group>
                          );
                        })
                      )}
                    </group>
                  </group>
                );
              })}

              <group
                ref={bindNodeRef('br_main_frame')}
                name="br_main_frame"
                position={[trMain.pos[0] + offMain[0], 0.002 + trMain.pos[1] + offMain[1], chOff + trMain.pos[2] + offMain[2]]}
                rotation={[(trMain.rot[0] * Math.PI) / 180, (trMain.rot[1] * Math.PI) / 180, (trMain.rot[2] * Math.PI) / 180]}
                scale={trMain.scale}
              >
                {renderPartVisual(
                  'br_main_frame',
                  pMain,
                  <group>
                    <mesh castShadow receiveShadow><boxGeometry args={[0.51, 0.044, 0.24]} /><meshStandardMaterial {...getMat(pMain)} /></mesh>
                    <mesh position={[0, -0.024, -0.105]}><boxGeometry args={[0.48, 0.012, 0.016]} /><meshStandardMaterial color="#475569" metalness={0.88} roughness={0.34} /></mesh>
                    <mesh position={[0, -0.024, 0.105]}><boxGeometry args={[0.48, 0.012, 0.016]} /><meshStandardMaterial color="#475569" metalness={0.88} roughness={0.34} /></mesh>
                  </group>,
                  0.10
                )}

                <group ref={bindNodeRef('br_battery')} position={[-0.045, 0.044, 0.020]}>
                  {renderPartVisual('br_battery', pBat, <group><mesh castShadow><boxGeometry args={[0.20, 0.044, 0.11]} /><meshStandardMaterial {...getMat(pBat)} /></mesh><mesh position={[0, 0.002, 0]}><boxGeometry args={[0.028, 0.048, 0.116]} /><meshStandardMaterial color="#64748b" metalness={0.88} roughness={0.32} /></mesh></group>, 0.06)}
                </group>
                <group ref={bindNodeRef('br_pdb_mcu')} position={[0.125, 0.040, 0.020]}>
                  {renderPartVisual('br_pdb_mcu', pPdb, <group><mesh><boxGeometry args={[0.12, 0.012, 0.10]} /><meshStandardMaterial {...getMat(pPdb)} /></mesh></group>, 0.06)}
                </group>
                {isPartVisible(pPdb) && (
                  <group>
                    <mesh geometry={cableGeos.powerRed}><meshStandardMaterial color="#ef4444" roughness={0.55} /></mesh>
                    <mesh geometry={cableGeos.powerBlk}><meshStandardMaterial color="#0f172a" roughness={0.55} /></mesh>
                    <mesh geometry={cableGeos.canBusL}><meshStandardMaterial color="#38bdf8" roughness={0.45} /></mesh>
                    <mesh geometry={cableGeos.canBusR}><meshStandardMaterial color="#38bdf8" roughness={0.45} /></mesh>
                  </group>
                )}
                <group ref={bindNodeRef('br_estop')} position={[0.215, 0.022, 0.075]}>
                  {renderPartVisual('br_estop', pEstop, <group><mesh position={[0, 0.010, 0]}><cylinderGeometry args={[0.018, 0.018, 0.020, 14]} /><meshStandardMaterial color="#facc15" roughness={0.4} /></mesh><mesh position={[0, 0.025, 0]}><cylinderGeometry args={[0.024, 0.024, 0.016, 16]} /><meshStandardMaterial {...getMat(pEstop)} /></mesh></group>, 0.06)}
                </group>
                <group ref={bindNodeRef('br_lidar')} position={[-0.205, 0.041, -0.065]}>
                  {renderPartVisual('br_lidar', pLidar, <group><mesh castShadow><cylinderGeometry args={[0.028, 0.030, 0.034, 20]} /><meshStandardMaterial {...getMat(pLidar)} /></mesh></group>, 0.06)}
                </group>
                <group ref={bindNodeRef('br_imu_encoders')} position={[0.205, 0.027, -0.065]}>
                  {renderPartVisual('br_imu_encoders', pImu, <mesh><boxGeometry args={[0.034, 0.010, 0.026]} /><meshStandardMaterial {...getMat(pImu)} /></mesh>, 0.05)}
                </group>

                {/* Upper Buffer Tray directly behind the open center tunnel! */}
                <group ref={bindNodeRef('br_buffer_tray')} name="br_buffer_tray" position={[0, 0.11, 0.13]}>
                  {renderPartVisual(
                    'br_buffer_tray',
                    pTray,
                    <group>
                      <mesh castShadow receiveShadow><boxGeometry args={[0.37, 0.012, 0.30]} /><meshStandardMaterial {...getMat(pTray)} /></mesh>
                      {([-0.17, 0.17] as const).map((sx) =>
                        ([-0.10, 0.01] as const).map((sz) => (
                          <mesh key={`${sx}_${sz}`} position={[sx, -0.047, sz]}><cylinderGeometry args={[0.008, 0.008, 0.088, 12]} /><meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.28} /></mesh>
                        ))
                      )}
                      {([-0.18, 0.18] as const).map((sx) => (
                        <mesh key={sx} position={[sx, 0.018, 0.005]} castShadow><boxGeometry args={[0.010, 0.028, 0.29]} /><meshStandardMaterial color="#475569" metalness={0.86} roughness={0.34} /></mesh>
                      ))}
                      <mesh position={[0, 0.022, 0.145]} castShadow><boxGeometry args={[0.37, 0.036, 0.012]} /><meshStandardMaterial color="#dc2626" roughness={0.45} /></mesh>
                      {([-0.135, -0.085] as const).map((rz, ri) => (
                        <mesh key={ri} position={[0, 0.010, rz]} rotation={[0, 0, Math.PI / 2]}>
                          <cylinderGeometry args={[0.012, 0.012, 0.33, 14]} />
                          <meshStandardMaterial color="#18181b" map={rubberTex.map} bumpMap={rubberTex.bumpMap} bumpScale={0.01} roughness={0.92} />
                        </mesh>
                      ))}
                    </group>,
                    0.08
                  )}
                </group>

                {/* Open-Back Side-Clamping Pass-Through Elevator + Side-Axis Rotary Flipper */}
                {renderPassThroughClamp({
                  prefix: 'br', c, innerPadHalfX, pRails, pCar, pFL, pRot, pFR,
                  rubberTex, steelTex, rotRad, carriageZ, carriageY,
                })}
              </group>
            </group>

            {!gripperHolding && renderPayloadMesh(true)}

            {viewMode === 'powerflow' && (
              <group ref={flowPulseRef} position={[0, rW + 0.02, -span * 0.5]}>
                <mesh rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.16, 0.008, 8, 32]} /><meshBasicMaterial color="#38bdf8" /></mesh>
              </group>
            )}
          </group>
        </group>

        {showGizmo && selectedObj && (
          <TransformControls
            object={selectedObj}
            mode={effectiveGizmoMode}
            space={effectiveGizmoSpace}
            showX={true}
            showY={!selectedIsJoint}
            showZ={!selectedIsJoint}
            translationSnap={translationSnapM}
            rotationSnap={rotationSnapDeg !== null ? (rotationSnapDeg * Math.PI) / 180 : null}
            onMouseDown={() => onDraggingGizmo(true)}
            onObjectChange={handleGizmoChange}
            onMouseUp={handleGizmoMouseUp}
          />
        )}
      </>
    );
  }

  // ==================== TRANSPORTER ROBOT (TR / 01) ====================
  const rW = (params.wheelDiameterMm / 1000) * 0.5;
  const c = TR_CLAMP_CONSTANTS;
  const carriageZ = c.stowedZ + jointAngles.slideZ * (c.extendedZ - c.stowedZ);
  const carriageY = c.baseLiftY + jointAngles.liftY * c.maxExtraLiftY;

  const pTrCh = findPart('tr_chassis')!;
  const pTrMot = findPart('tr_drive_motors')!;
  const pTrWhl = findPart('tr_wheels')!;
  const pTrLift = findPart('tr_lift_mast')!;
  const pTrRails = findPart('tr_side_rails')!;
  const pTrCar = findPart('tr_clamp_carriage')!;
  const pTrFL = findPart('tr_finger_left')!;
  const pTrRot = findPart('tr_rotary_shaft')!;
  const pTrFR = findPart('tr_finger_right')!;
  const pTrElec = findPart('tr_electrical')!;
  const pTrSn = findPart('tr_sensors')!;

  const wheelPos: Array<[number, number, number]> = [
    [-0.295, -0.035, -0.22], [0.295, -0.035, -0.22],
    [-0.295, -0.035, 0.22], [0.295, -0.035, 0.22],
  ];
  const trChOff = getPartTr('tr_chassis');

  return (
    <>
      <group ref={rootRef} name="TR_01_CAD_PROTOTYPE">
        <group ref={bindNodeRef('tr_root')} name="tr_root">
          <group
            ref={bindNodeRef('tr_chassis')}
            name="tr_chassis"
            position={[trChOff.pos[0], 0.085 + trChOff.pos[1], trChOff.pos[2]]}
            rotation={[(trChOff.rot[0] * Math.PI) / 180, (trChOff.rot[1] * Math.PI) / 180, (trChOff.rot[2] * Math.PI) / 180]}
            scale={trChOff.scale}
          >
            {renderPartVisual(
              'tr_chassis',
              pTrCh,
              <group>
                <mesh castShadow receiveShadow><boxGeometry args={[0.54, 0.052, 0.56]} /><meshStandardMaterial {...getMat(pTrCh)} /></mesh>
                <mesh position={[0, -0.010, -0.295]} castShadow><boxGeometry args={[0.58, 0.07, 0.032]} /><meshStandardMaterial color="#2563eb" roughness={0.5} /></mesh>
                <mesh position={[0, -0.010, 0.295]} castShadow><boxGeometry args={[0.58, 0.07, 0.032]} /><meshStandardMaterial color="#1d4ed8" roughness={0.5} /></mesh>
              </group>,
              0.10
            )}

            <group ref={bindNodeRef('tr_drive_motors')}>
              {wheelPos.map(([wx, wy, wz], i) => {
                const dir = wx < 0 ? -1 : 1;
                return (
                  <group key={i} position={[wx * 0.72, wy, wz]}>
                    {renderPartVisual('tr_drive_motors', pTrMot, <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.024, 0.024, 0.095, 16]} /><meshStandardMaterial {...getMat(pTrMot)} /></mesh>, 0.05)}
                    <group ref={i === 0 ? bindNodeRef('tr_wheels') : undefined} position={[wx * 0.28, 0, 0]}>
                      <group ref={(el) => { wheelSpinRefs.current[i] = el; }}>
                        {renderPartVisual(
                          'tr_wheels',
                          pTrWhl,
                          <group>
                            <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[rW * 0.72, rW * 0.72, 0.048, 20]} /><meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.28} /></mesh>
                            {Array.from({ length: 8 }).map((_, ri) => {
                              const a = (ri / 8) * Math.PI * 2;
                              const slant = (wx < 0 ? -1 : 1) * (wz < 0 ? -1 : 1);
                              return (
                                <mesh key={ri} position={[0, Math.cos(a) * (rW * 0.78), Math.sin(a) * (rW * 0.78)]} rotation={[a, 0, slant * (Math.PI / 4)]} castShadow>
                                  <cylinderGeometry args={[rW * 0.25, rW * 0.25, 0.050, 10]} />
                                  <meshStandardMaterial {...getMat(pTrWhl, ri % 2 === 0 ? undefined : '#1d4ed8')} />
                                </mesh>
                              );
                            })}
                            <mesh rotation={[0, 0, Math.PI / 2]} position={[-dir * 0.036, 0, 0]}><cylinderGeometry args={[0.008, 0.008, 0.040, 12]} /><meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} /></mesh>
                          </group>,
                          0.08
                        )}
                      </group>
                    </group>
                  </group>
                );
              })}
            </group>

            <group ref={bindNodeRef('tr_electrical')} position={[0, 0.050, 0.200]}>
              {renderPartVisual('tr_electrical', pTrElec, <group><mesh position={[-0.14, 0, 0]}><boxGeometry args={[0.16, 0.048, 0.10]} /><meshStandardMaterial {...getMat(pTrElec)} /></mesh><mesh position={[0.17, 0.020, 0.02]}><cylinderGeometry args={[0.026, 0.026, 0.02, 14]} /><meshStandardMaterial color="#dc2626" roughness={0.35} /></mesh></group>, 0.08)}
            </group>

            <group ref={bindNodeRef('tr_lift_mast')} position={[0, 0.026, 0]}>
              {renderPartVisual(
                'tr_lift_mast',
                pTrLift,
                <group>
                  {([-0.24, 0.24] as const).map((cx) => (
                    <group key={cx}>
                      <mesh position={[cx, 0.30, 0.24]} castShadow><boxGeometry args={[0.028, 0.60, 0.028]} /><meshStandardMaterial {...getMat(pTrLift)} /></mesh>
                      <mesh position={[cx, 0.30, 0.02]} castShadow><boxGeometry args={[0.028, 0.60, 0.028]} /><meshStandardMaterial {...getMat(pTrLift)} /></mesh>
                      <mesh position={[cx, 0.59, 0.13]}><boxGeometry args={[0.024, 0.024, 0.24]} /><meshStandardMaterial color="#475569" metalness={0.86} roughness={0.34} /></mesh>
                      <mesh position={[cx * 0.90, 0.18, -0.02]}><boxGeometry args={[0.012, 0.032, 0.44]} /><meshStandardMaterial color="#475569" metalness={0.86} roughness={0.34} /></mesh>
                      <mesh position={[cx * 0.86, 0.42, 0.02]}><boxGeometry args={[0.030, 0.014, 0.36]} /><meshStandardMaterial color="#64748b" metalness={0.88} roughness={0.32} /></mesh>
                    </group>
                  ))}
                  <mesh position={[0, 0.035, 0.02]}><boxGeometry args={[0.45, 0.016, 0.44]} /><meshStandardMaterial color="#334155" metalness={0.8} roughness={0.4} /></mesh>
                  <mesh position={[0, 0.30, 0.225]}><boxGeometry args={[0.45, 0.52, 0.014]} /><meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.42} /></mesh>
                  {([-0.19, -0.11] as const).map((rz, ri) => (
                    <mesh key={ri} position={[0, 0.048, rz]} rotation={[0, 0, Math.PI / 2]}>
                      <cylinderGeometry args={[0.014, 0.014, 0.42, 16]} />
                      <meshStandardMaterial color="#18181b" map={rubberTex.map} bumpMap={rubberTex.bumpMap} bumpScale={0.01} roughness={0.92} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0.59, 0.24]}><boxGeometry args={[0.50, 0.026, 0.028]} /><meshStandardMaterial color="#2563eb" roughness={0.4} /></mesh>
                  <mesh position={[0, 0.59, 0.02]}><boxGeometry args={[0.50, 0.024, 0.028]} /><meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.3} /></mesh>
                </group>,
                0.60
              )}
              <group ref={bindNodeRef('tr_sensors')} position={[0, 0.59, 0]}>
                {renderPartVisual('tr_sensors', pTrSn, <group><mesh position={[0, 0.036, 0.24]}><cylinderGeometry args={[0.036, 0.04, 0.048, 18]} /><meshStandardMaterial {...getMat(pTrSn)} /></mesh><mesh position={[0, 0.024, 0.02]}><boxGeometry args={[0.18, 0.032, 0.04]} /><meshStandardMaterial color="#7c3aed" roughness={0.3} /></mesh></group>, 0.09)}
              </group>

              {/* Open-Back Side-Clamping Pass-Through Elevator + Side-Axis Rotary Flipper */}
              {renderPassThroughClamp({
                prefix: 'tr', c, innerPadHalfX, pRails: pTrRails, pCar: pTrCar, pFL: pTrFL, pRot: pTrRot, pFR: pTrFR,
                rubberTex, steelTex, rotRad, carriageZ, carriageY,
              })}
            </group>
          </group>

          {!gripperHolding && renderPayloadMesh(true)}
        </group>
      </group>

      {showGizmo && selectedObj && (
        <TransformControls
          object={selectedObj}
          mode={effectiveGizmoMode}
          space={effectiveGizmoSpace}
          showX={true}
          showY={!selectedIsJoint}
          showZ={!selectedIsJoint}
          translationSnap={translationSnapM}
          rotationSnap={rotationSnapDeg !== null ? (rotationSnapDeg * Math.PI) / 180 : null}
          onMouseDown={() => onDraggingGizmo(true)}
          onObjectChange={handleGizmoChange}
          onMouseUp={handleGizmoMouseUp}
        />
      )}
    </>
  );
}
