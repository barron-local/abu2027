export type TeamId = 'red' | 'blue';
export type RobotRole = 'TR' | 'BR';
export type RobotId = 'red_TR' | 'red_BR' | 'blue_TR' | 'blue_BR';
export type ObjectKind = 'earth' | 'sky' | 'mustika';

export type ZoneId =
  | 'GROUND_RED'
  | 'GROUND_BLUE'
  | 'START_RED_BR'
  | 'START_RED_TR'
  | 'START_BLUE_BR'
  | 'START_BLUE_TR'
  | 'STORAGE_RED'
  | 'STORAGE_BLUE'
  | 'GROUND_SHARED'
  | 'MUSTIKA_SHARED'
  | 'RAMP_RED'
  | 'RAMP_BLUE'
  | 'STAIRS_L1_RED'
  | 'STAIRS_L1_BLUE'
  | 'TA_RED'
  | 'TA_BLUE'
  | 'L1_RED'
  | 'L1_BLUE'
  | 'L1_RETRY_RED'
  | 'L1_RETRY_BLUE'
  | 'L1_SHARED_W'
  | 'L1_SHARED_E'
  | 'STAIRS_L2_RED'
  | 'STAIRS_L2_BLUE'
  | 'L2_SHARED'
  | 'OUT_OF_BOUNDS';

export type BuildingSpotId =
  | 'L1.R.W'
  | 'L1.R.E'
  | 'L1.B.W'
  | 'L1.B.E'
  | 'L1.S.W'
  | 'L1.S.E'
  | 'L2.R.W'
  | 'L2.R.E'
  | 'L2.B.W'
  | 'L2.B.E';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Rect2D {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  yTop: number;
}

export interface BuildingSpotDef {
  id: BuildingSpotId;
  x: number;
  y: number;
  z: number;
  level: 1 | 2;
  owner: TeamId | 'shared';
  isShared: boolean;
  label: string;
}

export interface WallBoxDef {
  id: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
  color: string;
  kind: 'kerb' | 'divider' | 'barrier' | 'slab' | 'step' | 'pillar';
}

export interface GameObjectState {
  id: string;
  kind: ObjectKind;
  team?: TeamId; // For earth blocks
  pos: Vec3;
  quat: Quat;
  linvel: Vec3;
  angvel: Vec3;
  heldBy: RobotId | null;
  heldSlot: number; // 0..2
  outOfBounds: boolean;
  placedOnSpot: BuildingSpotId | null;
  lockedOwner: TeamId | null; // Earth block score owner locked when placed legally
  transferCreditedTo: TeamId | null; // +5 credit when TR legally drops inside TA
  lastTouchedBy: RobotId | null;
  skyTopColor: TeamId | 'neutral' | null;
  isOnGround: boolean;
  dragTimer: number; // Tracks pushing/dragging violation
  dragStartPos: Vec3 | null;
}

export type TRTaskState =
  | 'IDLE'
  | 'SEARCH_OBJECT'
  | 'NAVIGATE_OBJECT'
  | 'ALIGN_PICKUP'
  | 'PICKUP'
  | 'NAVIGATE_RAMP'
  | 'CLIMB_RAMP'
  | 'ENTER_TA'
  | 'RELEASE_TA'
  | 'DESCEND_RAMP'
  | 'FETCH_MUSTIKA'
  | 'RETRY';

export type BRTaskState =
  | 'IDLE'
  | 'NAVIGATE_STAIRS'
  | 'CLIMB_L1'
  | 'EXIT_TA'
  | 'WAIT_TRANSFER'
  | 'PICKUP_TA'
  | 'NAVIGATE_SPOT'
  | 'CLIMB_L2'
  | 'ALIGN_SPOT'
  | 'PLACE_BLOCK'
  | 'VERIFY_TOWER'
  | 'FLIP_SKY'
  | 'NAVIGATE_PILLAR'
  | 'ENSHRINE_MUSTIKA'
  | 'DESCEND_L2'
  | 'DONE'
  | 'RETRY';

export interface BRMechanismPose {
  span: number; // Bogie separation A-B <-> C-D (m, 0.30..0.60)
  abOff: number; // Front bogie height offset relative to base (m)
  cdOff: number; // Rear bogie height offset relative to base (m)
  hChOff: number; // Chassis deck height offset above base (m)
  chOff: number; // Chassis slide offset along single beam (m, -front / +rear)
  beamMode: 'normal' | 'front' | 'rear';
  gAB: boolean; // Front bogie wheels touching collider
  gCD: boolean; // Rear bogie wheels touching collider
  yAB: number; // World Y of A-B wheel bottom
  yCD: number; // World Y of C-D wheel bottom
  cgMargin: number; // Stability margin in meters (>= 0.015 safe)
  totalMass: number; // kg including held blocks
  gripperExtend: number; // 0..0.46 m forward slide
  gripperLift: number; // 0..0.95 m vertical lift above chassis
  gripperJaw: number; // half-gap between jaws (m)
  wristFlipAngle: number; // radians for tipping Sky Block 90°/180°
  climbPhase: string;
}

export interface TRMechanismPose {
  liftHeight: number; // 0..0.80 m
  armExtend: number; // 0..0.42 m
  jawGap: number; // half-gap (m)
  wristFlipAngle: number; // radians
  wheelsGrounded: number; // 0..4
}

export interface RobotState {
  id: RobotId;
  team: TeamId;
  role: RobotRole;
  pos: Vec3;
  yaw: number;
  pitch: number; // Ramp slope tilt for visual realism
  roll: number;
  vel: Vec3;
  wheelPhase: number[]; // Mecanum wheel rotation angles
  zone: ZoneId;
  heldIds: string[];
  maxCarry: number;
  enteredL1Once: boolean;
  aiState: TRTaskState | BRTaskState;
  missionLabel: string;
  targetSpot: BuildingSpotId | null;
  targetObjId: string | null;
  pathWaypoints: Array<{ x: number; z: number }>;
  retryTimer: number;
  retryCount: number;
  stuckTimer: number;
  brMech?: BRMechanismPose;
  trMech?: TRMechanismPose;
}

export interface TowerEvaluation {
  spotId: BuildingSpotId;
  level: 1 | 2;
  isShared: boolean;
  earth1Id: string | null;
  earth1Owner: TeamId | null;
  earth2Id: string | null;
  earth2Owner: TeamId | null;
  skyId: string | null;
  skyColorUp: TeamId | 'neutral' | null;
  complete: boolean;
  completeOwner: TeamId | null; // Team whose Sky color faces up on a complete tower
  redPoints: number;
  bluePoints: number;
}

export interface TeamScoreBreakdown {
  transferBlocks: number;
  transferPoints: number;
  l1Earth1: number;
  l1Earth2: number;
  l1Sky: number;
  l2Earth1: number;
  l2Earth2: number;
  l2Sky: number;
  towerPoints: number;
  mustikaPoints: number;
  totalPoints: number;
  completeTowers: number;
  sharedCompleteTowers: number;
  skyColorUpCount: number;
  blocksOnL2: number;
  blocksOnL1: number;
  mandateAchieved: boolean;
  mandateTime: number | null;
  mustikaEnshrined: boolean;
  disqualified: boolean;
  dqReason: string | null;
  retryCount: number;
  violationCount: number;
}

export interface SimEvent {
  id: number;
  time: number;
  team: TeamId | 'system';
  kind: 'info' | 'transfer' | 'place' | 'tower' | 'flip' | 'mandate' | 'mustika' | 'retry' | 'match';
  message: string;
}

export interface ViolationRecord {
  id: number;
  time: number;
  team: TeamId;
  robotId: RobotId;
  rule: string;
  severity: 'retry' | 'warning' | 'dq';
  message: string;
}

export type MatchPhase = 'READY' | 'RUNNING' | 'PAUSED' | 'FINISHED';
export type StrategyId = 'balanced' | 'rush_l2' | 'steal_heavy';
export type RulePreset = 'abu_v11' | 'mini_abu';

export interface WinnerInfo {
  winner: TeamId | 'draw';
  reason: string;
  tieBreakerUsed: string | null;
}

export interface MatchSnapshot {
  phase: MatchPhase;
  time: number;
  duration: number;
  speed: number;
  red: TeamScoreBreakdown;
  blue: TeamScoreBreakdown;
  towers: TowerEvaluation[];
  robots: RobotState[];
  mustikaState: {
    pos: Vec3;
    heldBy: RobotId | null;
    enshrinedBy: TeamId | null;
    onPillar: boolean;
  };
  events: SimEvent[];
  violations: ViolationRecord[];
  winner: WinnerInfo | null;
  strategies: { red: StrategyId; blue: StrategyId };
  rulePreset: RulePreset;
  stats: {
    earthRedRemaining: number;
    earthBlueRemaining: number;
    skyOnGround: number;
    activeCollisions: number;
    simStepMs: number;
  };
}

export type CameraPreset =
  | 'iso'
  | 'top'
  | 'side'
  | 'red'
  | 'blue'
  | 'cinematic'
  | 'follow_red_TR'
  | 'follow_red_BR'
  | 'follow_blue_TR'
  | 'follow_blue_BR'
  | 'free';
