import type { EngRobotType } from './partsCatalog.ts';

export type JointAxis = 'x' | 'y' | 'z';
export type JointType = 'fixed' | 'prismatic' | 'revolute';

export interface AssemblyNodeSpec {
  id: string;
  robot: EngRobotType;
  parentId: string | null;
  partId?: string;
  label: string;
  code: string;
  kind: 'root' | 'assembly' | 'part' | 'joint';
  jointType: JointType;
  axis?: JointAxis;
  minDeg?: number;
  maxDeg?: number;
  defaultDeg?: number;
  pivotLocalM: [number, number, number];
  linkLengthM?: number;
  connectorHardware: string[];
  maxGapToleranceM: number;
}

export interface JointAngles {
  slideZ: number;         // Linear pass-through rail extension along -Z (0 = stowed over bay/tray, 1 = extended front pickup)
  liftY: number;          // Vertical elevator carriage position (0 = lower deck, 1 = upper shelf / high stack)
  rotaryDeg: number;      // Side-Axis Finger L/R coaxial flip roll around LOCAL X (0..360 deg!)
  gripperOpenPct: number; // 0 = clamped 200mm (Sky/Mustika), 0.60 = 350mm (Earth), 1 = 450mm open
}

export type JointAngleKey = 'rotaryDeg';

export const DEFAULT_JOINT_ANGLES: Record<EngRobotType, JointAngles> = {
  BR: {
    slideZ: 0.85,
    liftY: 0.25,
    rotaryDeg: 0,
    gripperOpenPct: 0.0, // clamped cleanly on Sky Block 200³
  },
  TR: {
    slideZ: 0.85,
    liftY: 0.22,
    rotaryDeg: 0,
    gripperOpenPct: 0.0,
  },
};

/**
 * Shared geometric constants for the Open-Back Pass-Through C-Clamp Elevator:
 * - ZERO central arm or crossbar crossing x ∈ [-0.193, +0.193]!
 * - Clamped boxes pull straight inward along dual side linear rails onto Buffer Tray / Cargo Bay!
 * - Finger L = Active Motor + Planetary Gearbox + 6001ZZ Bearing + Ø100 mm EPDM Rotary Pad
 * - Finger R = Passive Idler 6001ZZ Bearing + Ø100 mm EPDM Rotary Pad
 */
export const BR_CLAMP_CONSTANTS = {
  railSideX: 0.205,         // Fits cleanly inside ±217 mm lift columns & outside ±175 mm Earth block!
  jawPlateThick: 0.014,
  padThick: 0.006,
  padRadius: 0.052,         // Ø104 mm circular rubber rotary pad (clears Sky 200³ edges!)
  stowedZ: 0.13,            // Centered squarely on Upper Buffer Tray
  extendedZ: -0.44,         // Extended cleanly ahead of front bumper for pickup/place
  baseLiftY: 0.23,          // Lower pass-through height above chassis center (clears battery/tray lip)
  maxExtraLiftY: 0.28,      // Vertical elevator travel along side rails
  trayTopLocalY: 0.116,     // Upper Buffer Tray top surface relative to chassis center
};

export const TR_CLAMP_CONSTANTS = {
  railSideX: 0.208,         // Fits inside ±226 mm mid/rear uprights & outside ±175 mm Earth block!
  jawPlateThick: 0.014,
  padThick: 0.006,
  padRadius: 0.052,
  stowedZ: 0.02,            // Centered cleanly inside Open-Front 3-Bay Cargo Stack
  extendedZ: -0.48,         // Extended cleanly ahead of blue/red front bumper
  baseLiftY: 0.22,          // Clears lower intake rollers (y = 0.062 above mast base)
  maxExtraLiftY: 0.36,      // Lifts straight up to Bay Shelf 2!
};

export const ASSEMBLY_NODES: AssemblyNodeSpec[] = [
  // ==================== BR / 04 FAST (OPEN-BACK PASS-THROUGH C-CLAMP) ====================
  {
    id: 'br_root',
    robot: 'BR',
    parentId: null,
    label: 'Robot Base (BR / 04 FAST)',
    code: 'BASE',
    kind: 'root',
    jointType: 'fixed',
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['World Reference Datum'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'br_sliding_beam',
    robot: 'BR',
    parentId: 'br_root',
    partId: 'br_sliding_beam',
    label: 'Horizontal Telescoping Beam',
    code: 'CH-002',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'y',
    pivotLocalM: [0, 0.145, 0],
    connectorHardware: ['4× Linear Rail Guide Collars', 'M5 T-Nuts'],
    maxGapToleranceM: 0.012,
  },
  {
    id: 'br_bogie_front',
    robot: 'BR',
    parentId: 'br_sliding_beam',
    partId: 'br_mounting_plates',
    label: 'Front Bogie Yokes (A–B)',
    code: 'BG-F',
    kind: 'assembly',
    jointType: 'prismatic',
    axis: 'z',
    pivotLocalM: [0, -0.105, -0.150],
    connectorHardware: ['8× M5 Socket Cap Screws', 'Corner Gusset Ribs'],
    maxGapToleranceM: 0.015,
  },
  {
    id: 'br_lift_columns',
    robot: 'BR',
    parentId: 'br_bogie_front',
    partId: 'br_lift_columns',
    label: 'Lift Columns & TR8 Lead Screws',
    code: 'MN-001',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'y',
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['Top Bearing Cap', 'Bottom Anchor Plate', 'Bronze Anti-Backlash Nut'],
    maxGapToleranceM: 0.010,
  },
  {
    id: 'br_guide_collars',
    robot: 'BR',
    parentId: 'br_lift_columns',
    partId: 'br_guide_collars',
    label: 'Guide Collars & Linear Bushings',
    code: 'MN-002',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'y',
    pivotLocalM: [0, 0.145, 0],
    connectorHardware: ['Linear Bushing Sleeve', 'M4 Retaining Plate'],
    maxGapToleranceM: 0.010,
  },
  {
    id: 'br_lift_motors',
    robot: 'BR',
    parentId: 'br_lift_columns',
    partId: 'br_lift_motors',
    label: 'Lift Actuator Motors',
    code: 'MN-003',
    kind: 'part',
    jointType: 'revolute',
    axis: 'y',
    pivotLocalM: [0, 0.565, 0],
    connectorHardware: ['Flexible Jaw Coupler', '4× M3 Bolts', 'Side Tie-Bars'],
    maxGapToleranceM: 0.010,
  },
  {
    id: 'br_drive_motors',
    robot: 'BR',
    parentId: 'br_bogie_front',
    partId: 'br_drive_motors',
    label: 'Drive Motors & Gearboxes (×8)',
    code: 'DR-001',
    kind: 'part',
    jointType: 'revolute',
    axis: 'x',
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['CNC Motor Mount Flange', 'Planetary Gearbox Can'],
    maxGapToleranceM: 0.010,
  },
  {
    id: 'br_gearbox_shaft',
    robot: 'BR',
    parentId: 'br_drive_motors',
    partId: 'br_gearbox_shaft',
    label: 'Drive Shafts & 608ZZ Bearings',
    code: 'DR-002',
    kind: 'part',
    jointType: 'revolute',
    axis: 'x',
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['Ø8 Stainless Shaft', 'Flanged 608ZZ Bearing', 'Rigid Coupling Collar'],
    maxGapToleranceM: 0.010,
  },
  {
    id: 'br_wheels',
    robot: 'BR',
    parentId: 'br_gearbox_shaft',
    partId: 'br_wheels',
    label: 'Mecanum Wheels (×8)',
    code: 'DR-003',
    kind: 'part',
    jointType: 'revolute',
    axis: 'x',
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['Universal Clamping Hub', '6× M4 Hex Bolts'],
    maxGapToleranceM: 0.010,
  },
  {
    id: 'br_main_frame',
    robot: 'BR',
    parentId: 'br_sliding_beam',
    partId: 'br_main_frame',
    label: 'Chassis Core Frame',
    code: 'CH-001',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'z',
    pivotLocalM: [0, 0.002, 0],
    connectorHardware: ['2× Side Flange Rails', '4× Linear Carriage Blocks', 'M6 Flange Bolts'],
    maxGapToleranceM: 0.008,
  },
  {
    id: 'br_battery',
    robot: 'BR',
    parentId: 'br_main_frame',
    partId: 'br_battery',
    label: '24V Main Battery Pack',
    code: 'EL-001',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [-0.045, 0.044, 0.020],
    connectorHardware: ['Aluminum Hold-Down Strap', 'XT90 Mount'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'br_pdb_mcu',
    robot: 'BR',
    parentId: 'br_main_frame',
    partId: 'br_pdb_mcu',
    label: 'PDB, Drivers & MCU Stack',
    code: 'EL-003',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0.125, 0.040, 0.020],
    connectorHardware: ['4× M3 Brass Standoffs', 'CAN/Power Cable Harness'],
    maxGapToleranceM: 0.006,
  },
  {
    id: 'br_estop',
    robot: 'BR',
    parentId: 'br_main_frame',
    partId: 'br_estop',
    label: 'Hardwired E-STOP Switch',
    code: 'EL-002',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0.215, 0.022, 0.075],
    connectorHardware: ['Panel Locknut', 'Yellow Shroud Collar'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'br_lidar',
    robot: 'BR',
    parentId: 'br_main_frame',
    partId: 'br_lidar',
    label: '2D LiDAR & ToF Array',
    code: 'SN-001',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [-0.205, 0.041, -0.065],
    connectorHardware: ['Circular Flange Plate', '4× M3 Socket Screws'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'br_imu_encoders',
    robot: 'BR',
    parentId: 'br_main_frame',
    partId: 'br_imu_encoders',
    label: '6-Axis IMU Module',
    code: 'SN-002',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0.205, 0.027, -0.065],
    connectorHardware: ['Vibration Foam Pad', '2× M2.5 Standoffs'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'br_buffer_tray',
    robot: 'BR',
    parentId: 'br_main_frame',
    partId: 'br_buffer_tray',
    label: 'Upper Buffer Tray & Intake Rollers',
    code: 'CH-004',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0, 0.11, 0.13],
    connectorHardware: ['4× Corner Aluminum Standoffs', '2× Rubber Intake Rollers', 'Side Retaining Rails'],
    maxGapToleranceM: 0.005,
  },
  // === OPEN-BACK SIDE-CLAMPING PASS-THROUGH ELEVATOR (ZERO CENTER OBSTRUCTION!) ===
  {
    id: 'br_side_rails',
    robot: 'BR',
    parentId: 'br_main_frame',
    partId: 'br_side_rails',
    label: 'Side Lift Stanchions & Linear Rails (L/R)',
    code: 'SL-RAIL',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'y',
    pivotLocalM: [0, BR_CLAMP_CONSTANTS.baseLiftY, 0],
    connectorHardware: ['Twin Outer MGN12 Guide Rails', 'Side Elevator Plates', '4× T-Nut Brackets'],
    maxGapToleranceM: 0.004,
  },
  {
    id: 'br_clamp_carriage',
    robot: 'BR',
    parentId: 'br_side_rails',
    partId: 'br_clamp_carriage',
    label: 'Open-Back Slide Carriage (Pass-Through Z)',
    code: 'SL-CAR',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'z',
    pivotLocalM: [0, 0, -0.35],
    connectorHardware: ['Twin Telescoping Side Booms', 'LM12 Linear Slide Blocks', 'ZERO Center Crossbar'],
    maxGapToleranceM: 0.004,
  },
  {
    id: 'br_finger_left',
    robot: 'BR',
    parentId: 'br_clamp_carriage',
    partId: 'br_finger_left',
    label: 'Finger L (Active Motor + Gearbox)',
    code: 'FL-ACT',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'x',
    pivotLocalM: [-0.11, 0, 0],
    connectorHardware: ['Side Clamping Lead-Screw Nut', 'CNC Finger Plate', 'Planetary Servo Drum', '4× M3 Bolts'],
    maxGapToleranceM: 0.004,
  },
  {
    id: 'br_rotary_shaft',
    robot: 'BR',
    parentId: 'br_finger_left',
    partId: 'br_rotary_shaft',
    label: 'Rotary Flip Pad L (Active X: 0°–360°)',
    code: 'JN-RT',
    kind: 'joint',
    jointType: 'revolute',
    axis: 'x',
    minDeg: 0,
    maxDeg: 360,
    defaultDeg: 0,
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['Ø12 Stainless Drive Shaft', 'Flanged 6001ZZ Bearing', 'Ø104 EPDM Rotary Disc', 'Red 0° Index'],
    maxGapToleranceM: 0.003,
  },
  {
    id: 'br_finger_right',
    robot: 'BR',
    parentId: 'br_clamp_carriage',
    partId: 'br_finger_right',
    label: 'Finger R (Passive 6001ZZ Idler Bearing)',
    code: 'FR-IDL',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'x',
    pivotLocalM: [0.11, 0, 0],
    connectorHardware: ['CNC Finger Plate', 'Free-Spinning 6001ZZ Idler Hub', 'Ø104 EPDM Rotary Disc'],
    maxGapToleranceM: 0.004,
  },

  // ==================== TR / 01 (OPEN-FRONT PASS-THROUGH ELEVATOR) ====================
  {
    id: 'tr_root',
    robot: 'TR',
    parentId: null,
    label: 'Robot Base (TR / 01)',
    code: 'BASE',
    kind: 'root',
    jointType: 'fixed',
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['World Reference Datum'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'tr_chassis',
    robot: 'TR',
    parentId: 'tr_root',
    partId: 'tr_chassis',
    label: '2020 Chassis Frame & Bumpers',
    code: 'CH-001',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0, 0.085, 0],
    connectorHardware: ['M5 Corner Brackets', 'HDPE Bumper Mounts'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'tr_drive_motors',
    robot: 'TR',
    parentId: 'tr_chassis',
    partId: 'tr_drive_motors',
    label: 'Gearmotors (×4)',
    code: 'DR-001',
    kind: 'part',
    jointType: 'revolute',
    axis: 'x',
    pivotLocalM: [0, -0.035, 0],
    connectorHardware: ['M4 CNC Motor Mounts', 'Rigid Shaft Couplings'],
    maxGapToleranceM: 0.008,
  },
  {
    id: 'tr_wheels',
    robot: 'TR',
    parentId: 'tr_drive_motors',
    partId: 'tr_wheels',
    label: 'Ø100 mm Mecanum Wheels (×4)',
    code: 'DR-002',
    kind: 'part',
    jointType: 'revolute',
    axis: 'x',
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['Keyed Hub Clamp', 'Bearing Housing'],
    maxGapToleranceM: 0.008,
  },
  {
    id: 'tr_electrical',
    robot: 'TR',
    parentId: 'tr_chassis',
    partId: 'tr_electrical',
    label: 'Battery, PDB & E-STOP',
    code: 'EL-001',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0, 0.050, 0.200],
    connectorHardware: ['Battery Tray Strap', 'Panel Locknut'],
    maxGapToleranceM: 0.006,
  },
  {
    id: 'tr_lift_mast',
    robot: 'TR',
    parentId: 'tr_chassis',
    partId: 'tr_lift_mast',
    label: 'Open-Front 3-Bay Cargo Stack',
    code: 'MN-001',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0, 0.026, 0],
    connectorHardware: ['Rear + Mid Side Uprights', 'Twin Rubber Intake Rollers', 'Upper Fork Shelf Rails'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'tr_sensors',
    robot: 'TR',
    parentId: 'tr_lift_mast',
    partId: 'tr_sensors',
    label: 'LiDAR & Stereo Camera Bar',
    code: 'SN-001',
    kind: 'part',
    jointType: 'fixed',
    pivotLocalM: [0, 0.550, 0],
    connectorHardware: ['Crossbar Clamp Bracket', 'M3 Sensor Bolts'],
    maxGapToleranceM: 0.005,
  },
  {
    id: 'tr_side_rails',
    robot: 'TR',
    parentId: 'tr_lift_mast',
    partId: 'tr_side_rails',
    label: 'Side Lift Carriages (L/R)',
    code: 'SL-RAIL',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'y',
    pivotLocalM: [0, TR_CLAMP_CONSTANTS.baseLiftY, 0],
    connectorHardware: ['2× Linear Rail Slide Blocks', 'Side Elevator Plates'],
    maxGapToleranceM: 0.004,
  },
  {
    id: 'tr_clamp_carriage',
    robot: 'TR',
    parentId: 'tr_side_rails',
    partId: 'tr_clamp_carriage',
    label: 'Open-Back Slide Booms (Pass-Through Z)',
    code: 'SL-CAR',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'z',
    pivotLocalM: [0, 0, -0.40],
    connectorHardware: ['Twin Telescoping Side Booms', 'ZERO Center Crossbar'],
    maxGapToleranceM: 0.004,
  },
  {
    id: 'tr_finger_left',
    robot: 'TR',
    parentId: 'tr_clamp_carriage',
    partId: 'tr_finger_left',
    label: 'Finger L (Active Motor + Gearbox)',
    code: 'FL-ACT',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'x',
    pivotLocalM: [-0.11, 0, 0],
    connectorHardware: ['Side Clamp Actuator', 'Planetary Servo Drum', 'CNC Finger Plate'],
    maxGapToleranceM: 0.004,
  },
  {
    id: 'tr_rotary_shaft',
    robot: 'TR',
    parentId: 'tr_finger_left',
    partId: 'tr_rotary_shaft',
    label: 'Rotary Flip Pad L (Active X: 0°–360°)',
    code: 'JN-RT',
    kind: 'joint',
    jointType: 'revolute',
    axis: 'x',
    minDeg: 0,
    maxDeg: 360,
    defaultDeg: 0,
    pivotLocalM: [0, 0, 0],
    connectorHardware: ['Ø12 Drive Shaft', '6001ZZ Bearing', 'Ø104 EPDM Rotary Disc'],
    maxGapToleranceM: 0.003,
  },
  {
    id: 'tr_finger_right',
    robot: 'TR',
    parentId: 'tr_clamp_carriage',
    partId: 'tr_finger_right',
    label: 'Finger R (Passive 6001ZZ Idler Bearing)',
    code: 'FR-IDL',
    kind: 'part',
    jointType: 'prismatic',
    axis: 'x',
    pivotLocalM: [0.11, 0, 0],
    connectorHardware: ['Free-Spinning 6001ZZ Idler Hub', 'Ø104 EPDM Rotary Disc'],
    maxGapToleranceM: 0.004,
  },
];

export function getAssemblyNodesForRobot(robot: EngRobotType): AssemblyNodeSpec[] {
  return ASSEMBLY_NODES.filter((n) => n.robot === robot);
}

export function getNodeById(id: string | null | undefined): AssemblyNodeSpec | undefined {
  if (!id) return undefined;
  return ASSEMBLY_NODES.find((n) => n.id === id);
}

export function isRevoluteJointNode(nodeId: string | null | undefined): boolean {
  const n = getNodeById(nodeId);
  return !!n && n.kind === 'joint' && n.jointType === 'revolute';
}

export function getJointKeyForNode(nodeId: string): JointAngleKey | null {
  if (nodeId.endsWith('rotary_shaft')) return 'rotaryDeg';
  return null;
}

export function clampJointDeg(node: AssemblyNodeSpec, deg: number): number {
  const min = node.minDeg ?? 0;
  const max = node.maxDeg ?? 360;
  return Math.max(min, Math.min(max, deg));
}

export function getChildrenOf(robot: EngRobotType, parentId: string | null): AssemblyNodeSpec[] {
  return ASSEMBLY_NODES.filter((n) => n.robot === robot && n.parentId === parentId);
}

/**
 * Pure Forward-Kinematics shared between physicsWorld.ts and RobotModels.tsx:
 * ZERO central arm blocking — clamped boxes pull straight inward along dual side rails!
 */
export function computeTRClampFK(liftHeight: number, armExtend: number): {
  carriageYLocal: number;
  carriageZLocal: number;
  fwd: number;
  y: number;
} {
  const c = TR_CLAMP_CONSTANTS;
  const extFrac = Math.min(1, Math.max(0, armExtend / 0.42));
  const liftFrac = Math.min(1, Math.max(0, (liftHeight - 0.06) / 0.72));
  const carriageYLocal = c.baseLiftY + liftFrac * c.maxExtraLiftY;
  // Smooth continuous pass-through range: -0.48 (pickup front) <-> +0.02 (cargo bay)
  const carriageZLocal = -0.34 - extFrac * 0.14;
  return {
    carriageYLocal,
    carriageZLocal,
    fwd: -carriageZLocal,
    y: 0.085 + 0.026 + carriageYLocal,
  };
}

export function computeBRClampFK(
  hChOff: number,
  chOff: number,
  gripperLift: number,
  gripperExtend: number
): {
  carriageYLocal: number;
  carriageZLocal: number;
  fwd: number;
  y: number;
} {
  const c = BR_CLAMP_CONSTANTS;
  const extFrac = Math.min(1, Math.max(0, gripperExtend / 0.46));
  const liftFrac = Math.min(1, Math.max(0, (gripperLift - 0.05) / 0.80));
  const carriageYLocal = c.baseLiftY + liftFrac * c.maxExtraLiftY;
  const carriageZLocal = -0.30 - extFrac * 0.18;
  return {
    carriageYLocal,
    carriageZLocal,
    fwd: -(chOff + carriageZLocal),
    y: hChOff + 0.027 + carriageYLocal,
  };
}
