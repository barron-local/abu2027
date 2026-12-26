import RAPIER from '@dimforge/rapier3d-compat';
import { computeBRClampFK, computeTRClampFK } from '../eng/jointHierarchy.ts';
import {
  EARTH_SPAWNS,
  FIELD,
  FIELD_WALL_BOXES,
  getMustikaInitialPos,
  getRobotStartPos,
  getSurfaceHeightAt,
  getZoneAt,
  SKY_SPAWNS,
} from './fieldSpec.ts';
import type {
  BRMechanismPose,
  GameObjectState,
  Quat,
  RobotId,
  RobotState,
  TeamId,
  TRMechanismPose,
  Vec3,
} from './types.ts';

let rapierInitialized = false;
export async function ensureRapier(): Promise<void> {
  if (!rapierInitialized) {
    await RAPIER.init();
    rapierInitialized = true;
  }
}

/**
 * Helper: quaternion rotating local +Y to a given cardinal horizontal direction
 * (so Sky Blocks start with colored faces VERTICAL per Rulebook v1.1 Figure 4).
 */
function skySpawnQuat(redFaceDir: '+x' | '-x' | '+z' | '-z'): Quat {
  const s = Math.SQRT1_2;
  switch (redFaceDir) {
    case '+x': return { x: 0, y: 0, z: -s, w: s }; // +Y -> +X
    case '-x': return { x: 0, y: 0, z: s, w: s };  // +Y -> -X
    case '+z': return { x: s, y: 0, z: 0, w: s };  // +Y -> +Z
    case '-z': return { x: -s, y: 0, z: 0, w: s }; // +Y -> -Z
  }
}

export function yawToQuat(yaw: number): Quat {
  return { x: 0, y: Math.sin(yaw * 0.5), z: 0, w: Math.cos(yaw * 0.5) };
}

export function eulerPitchYawToQuat(pitch: number, yaw: number): Quat {
  const cy = Math.cos(yaw * 0.5), sy = Math.sin(yaw * 0.5);
  const cp = Math.cos(pitch * 0.5), sp = Math.sin(pitch * 0.5);
  return {
    x: sy * 0 + cy * sp,
    y: sy * cp,
    z: -sy * sp,
    w: cy * cp,
  };
}

function teamUpQuat(team: TeamId, yaw = 0): Quat {
  if (team === 'red') {
    // Local +Y stays world +Y
    return yawToQuat(yaw);
  }
  // Rotate 180° around X so local -Y (Blue) points world +Y
  const cy = Math.cos(yaw * 0.5), sy = Math.sin(yaw * 0.5);
  return { x: cy, y: 0, z: -sy, w: 0 };
}

export interface GripMount {
  pos: Vec3;
  quat: Quat;
}

/**
 * Full Rapier 3D Physics World — completely decoupled from rendering.
 * Runs at fixed 60 Hz timestep with real gravity, friction, rigid bodies,
 * exact stair treads/risers, exact 9.73° ramp wedge collider, concave pillar cups,
 * wheel traction forces for TR ramp climbing, and bogie-by-bogie physical
 * step climbing + CG stability computation for BR / 04 FAST.
 */
export class PhysicsWorld {
  public world!: RAPIER.World;
  public robotBodies = new Map<RobotId, RAPIER.RigidBody>();
  public robotColliders = new Map<RobotId, RAPIER.Collider>();
  public objectBodies = new Map<string, RAPIER.RigidBody>();
  public objectColliders = new Map<string, RAPIER.Collider>();

  public robots: RobotState[] = [];
  public objects: GameObjectState[] = [];
  public activeCollisions = 0;

  public rulePreset: 'abu_v11' | 'mini_abu' = 'abu_v11';

  // Dynamic stair climbing state per BR (exact tread-center stride matching Stair Test Bench!)
  public brClimbActive = new Map<RobotId, {
    mode: 'L1_UP' | 'L2_UP' | 'L2_DOWN';
    stepIndex: number;
    phase: number; // 0..1 within current stride
    dirX: number;
    dirZ: number;
    targetYaw: number;
    axisSign: number; // +1 for Red/Blue direction mapping
  }>();
  private holdLocalPos = new Map<string, { fwd: number; y: number }>();

  public reset(): void {
    if (this.world) {
      this.world.free();
    }
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.integrationParameters.numSolverIterations = 12;
    this.world.integrationParameters.numAdditionalFrictionIterations = 4;
    this.robotBodies.clear();
    this.robotColliders.clear();
    this.objectBodies.clear();
    this.objectColliders.clear();
    this.brClimbActive.clear();
    this.holdLocalPos.clear();
    this.activeCollisions = 0;

    this.buildStaticFieldColliders();
    this.spawnGameObjects();
    this.spawnRobots();

    // Warm settle 10 steps so stacked Earth blocks, Sky blocks, and Mustika rest solidly
    for (let i = 0; i < 12; i++) {
      this.world.step();
    }
    this.syncFromRapier();
  }

  private buildStaticFieldColliders(): void {
    // 1. All box-based slabs, outer kerbs, center dividers, L1 barriers, TA columns, stair treads
    for (const box of FIELD_WALL_BOXES) {
      const cx = (box.xMin + box.xMax) * 0.5;
      const cy = (box.yMin + box.yMax) * 0.5;
      const cz = (box.zMin + box.zMax) * 0.5;
      const hx = (box.xMax - box.xMin) * 0.5;
      const hy = (box.yMax - box.yMin) * 0.5;
      const hz = (box.zMax - box.zMin) * 0.5;
      const rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz));
      const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setFriction(box.kind === 'step' ? 0.95 : 0.85)
        .setRestitution(0.05);
      this.world.createCollider(desc, rb);
    }

    // 2. Exact Ground -> L1 Ramp triangular wedge colliders (3.5 m run × 0.60 m rise = 9.728°)
    for (const team of ['red', 'blue'] as const) {
      const zMin = team === 'red' ? -4.0 : 3.0;
      const zMax = team === 'red' ? -3.0 : 4.0;
      const verts = new Float32Array([
        // Top-west edge (x=-0.8, y=0.60)
        FIELD.RAMP_X_MIN, FIELD.L1_Y, zMin,
        FIELD.RAMP_X_MIN, FIELD.L1_Y, zMax,
        // Bottom-west edge (x=-0.8, y=0)
        FIELD.RAMP_X_MIN, 0, zMin,
        FIELD.RAMP_X_MIN, 0, zMax,
        // Toe-east edge (x=+2.7, y=0)
        FIELD.RAMP_X_MAX, 0, zMin,
        FIELD.RAMP_X_MAX, 0, zMax,
      ]);
      const desc = RAPIER.ColliderDesc.convexHull(verts);
      if (desc) {
        desc.setFriction(0.95).setRestitution(0.02);
        const rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
        this.world.createCollider(desc, rb);
      }
    }

    // 3. Mustika Pillar & Central Pillar with 12-segment physical concave cups
    this.buildPillarWithCup(FIELD.MUSTIKA_PILLAR_X, 0, FIELD.MUSTIKA_PILLAR_Z, FIELD.MUSTIKA_PILLAR_H);
    this.buildPillarWithCup(FIELD.CENTRAL_PILLAR_X, FIELD.L2_Y, FIELD.CENTRAL_PILLAR_Z, FIELD.CENTRAL_PILLAR_H);
  }

  private buildPillarWithCup(px: number, baseY: number, pz: number, height: number): void {
    const rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    // Solid shaft below cup floor
    const shaftH = height - FIELD.CUP_DEPTH;
    const shaftDesc = RAPIER.ColliderDesc.cylinder(shaftH * 0.5, FIELD.PILLAR_RADIUS)
      .setTranslation(px, baseY + shaftH * 0.5, pz)
      .setFriction(0.7)
      .setRestitution(0.05);
    this.world.createCollider(shaftDesc, rb);

    // Ring of 12 wall segments forming physical Ø180 mm concave cup × 100 mm deep
    const segs = 12;
    const rimCenterR = (FIELD.CUP_INNER_RADIUS + FIELD.PILLAR_RADIUS) * 0.5;
    const wallThick = FIELD.PILLAR_RADIUS - FIELD.CUP_INNER_RADIUS;
    const arcW = (2 * Math.PI * rimCenterR) / segs + 0.008;
    const cupY = baseY + height - FIELD.CUP_DEPTH * 0.5;

    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const sx = px + Math.cos(ang) * rimCenterR;
      const sz = pz + Math.sin(ang) * rimCenterR;
      const segDesc = RAPIER.ColliderDesc.cuboid(wallThick * 0.5, FIELD.CUP_DEPTH * 0.5, arcW * 0.5)
        .setTranslation(sx, cupY, sz)
        .setRotation(yawToQuat(-ang))
        .setFriction(0.65)
        .setRestitution(0.15);
      this.world.createCollider(segDesc, rb);
    }
  }

  private spawnGameObjects(): void {
    this.objects = [];

    // 40 Earth Blocks (20 Red + 20 Blue)
    for (const sp of EARTH_SPAWNS) {
      const h = FIELD.EARTH_SIZE * 0.5;
      const rb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(sp.x, sp.y, sp.z)
          .setCcdEnabled(true)
          .setLinearDamping(0.35)
          .setAngularDamping(0.55)
      );
      const col = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(h, h, h)
          .setMass(FIELD.EARTH_MASS)
          .setFriction(0.75)
          .setRestitution(0.03),
        rb
      );
      this.objectBodies.set(sp.id, rb);
      this.objectColliders.set(sp.id, col);
      this.objects.push({
        id: sp.id,
        kind: 'earth',
        team: sp.team,
        pos: { x: sp.x, y: sp.y, z: sp.z },
        quat: { x: 0, y: 0, z: 0, w: 1 },
        linvel: { x: 0, y: 0, z: 0 },
        angvel: { x: 0, y: 0, z: 0 },
        heldBy: null,
        heldSlot: -1,
        outOfBounds: false,
        placedOnSpot: null,
        lockedOwner: null,
        transferCreditedTo: null,
        lastTouchedBy: null,
        skyTopColor: null,
        isOnGround: sp.layer === 0,
        dragTimer: 0,
        dragStartPos: null,
      });
    }

    // 12 Sky Blocks (Rulebook v1.1 Figure 4 exact orientations: colored faces vertical)
    for (const sp of SKY_SPAWNS) {
      const h = FIELD.SKY_SIZE * 0.5;
      const q = skySpawnQuat(sp.redFaceDir);
      const rb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(sp.x, sp.y, sp.z)
          .setRotation(q)
          .setCcdEnabled(true)
          .setLinearDamping(0.35)
          .setAngularDamping(0.55)
      );
      const col = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(h, h, h)
          .setMass(FIELD.SKY_MASS)
          .setFriction(0.70)
          .setRestitution(0.04),
        rb
      );
      this.objectBodies.set(sp.id, rb);
      this.objectColliders.set(sp.id, col);
      this.objects.push({
        id: sp.id,
        kind: 'sky',
        pos: { x: sp.x, y: sp.y, z: sp.z },
        quat: q,
        linvel: { x: 0, y: 0, z: 0 },
        angvel: { x: 0, y: 0, z: 0 },
        heldBy: null,
        heldSlot: -1,
        outOfBounds: false,
        placedOnSpot: null,
        lockedOwner: null,
        transferCreditedTo: null,
        lastTouchedBy: null,
        skyTopColor: 'neutral',
        isOnGround: true,
        dragTimer: 0,
        dragStartPos: null,
      });
    }

    // 1 Mustika volleyball (Mikasa V300W)
    const mp = getMustikaInitialPos();
    const mrb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(mp.x, mp.y + 0.015, mp.z)
        .setLinearDamping(0.3)
        .setAngularDamping(0.5)
    );
    const mcol = this.world.createCollider(
      RAPIER.ColliderDesc.ball(FIELD.MUSTIKA_RADIUS)
        .setMass(FIELD.MUSTIKA_MASS)
        .setFriction(0.65)
        .setRestitution(0.28),
      mrb
    );
    this.objectBodies.set('mustika', mrb);
    this.objectColliders.set('mustika', mcol);
    this.objects.push({
      id: 'mustika',
      kind: 'mustika',
      pos: { x: mp.x, y: mp.y, z: mp.z },
      quat: { x: 0, y: 0, z: 0, w: 1 },
      linvel: { x: 0, y: 0, z: 0 },
      angvel: { x: 0, y: 0, z: 0 },
      heldBy: null,
      heldSlot: -1,
      outOfBounds: false,
      placedOnSpot: null,
      lockedOwner: null,
      transferCreditedTo: null,
      lastTouchedBy: null,
      skyTopColor: null,
      isOnGround: false,
      dragTimer: 0,
      dragStartPos: null,
    });
  }

  private defaultBRMech(y = 0): BRMechanismPose {
    return {
      span: 0.30,
      abOff: 0,
      cdOff: 0,
      hChOff: 0.12,
      chOff: 0,
      beamMode: 'normal',
      gAB: true,
      gCD: true,
      yAB: y,
      yCD: y,
      cgMargin: 0.08,
      totalMass: 22.2,
      gripperExtend: 0.0,
      gripperLift: 0.055,
      gripperJaw: 0.21,
      wristFlipAngle: 0,
      climbPhase: 'FLAT',
    };
  }

  private defaultTRMech(): TRMechanismPose {
    return {
      liftHeight: 0.12,
      armExtend: 0.0,
      jawGap: 0.21,
      wristFlipAngle: 0,
      wheelsGrounded: 4,
    };
  }

  private spawnRobots(): void {
    this.robots = [];
    const specs: Array<{ id: RobotId; team: TeamId; role: 'TR' | 'BR'; yaw: number }> = [
      { id: 'red_TR', team: 'red', role: 'TR', yaw: Math.PI / 2 },  // Facing +X
      { id: 'red_BR', team: 'red', role: 'BR', yaw: Math.PI / 2 },  // Facing +X toward L1 stairs
      { id: 'blue_TR', team: 'blue', role: 'TR', yaw: Math.PI / 2 },
      { id: 'blue_BR', team: 'blue', role: 'BR', yaw: Math.PI / 2 },
    ];

    for (const s of specs) {
      const start = getRobotStartPos(s.team, s.role);
      const halfH = s.role === 'TR' ? 0.22 : 0.24;
      const halfXZ = s.role === 'TR' ? 0.31 : 0.30; // Strictly inside 0.70×0.70 start box
      const mass = s.role === 'TR' ? 28.0 : 22.2;

      const rb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(start.x, halfH + 0.004, start.z)
          .setRotation(yawToQuat(s.yaw))
          .setCcdEnabled(true)
          .lockRotations() // Keep chassis upright; pitch/roll visually computed from ramp/CG physics
          .setLinearDamping(4.2)
          .setAngularDamping(6.0)
      );
      const col = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(halfXZ, halfH, halfXZ)
          .setMass(mass)
          .setFriction(0.08) // Low horizontal drag so wheel traction model governs motion cleanly
          .setRestitution(0.05),
        rb
      );

      this.robotBodies.set(s.id, rb);
      this.robotColliders.set(s.id, col);

      this.robots.push({
        id: s.id,
        team: s.team,
        role: s.role,
        pos: { x: start.x, y: 0, z: start.z },
        yaw: s.yaw,
        pitch: 0,
        roll: 0,
        vel: { x: 0, y: 0, z: 0 },
        wheelPhase: s.role === 'BR' ? new Array(8).fill(0) : new Array(4).fill(0),
        zone: getZoneAt(start.x, 0, start.z),
        heldIds: [],
        maxCarry: this.rulePreset === 'mini_abu' ? 1 : (s.role === 'TR' ? FIELD.TR_MAX_CARRY : FIELD.BR_MAX_CARRY),
        enteredL1Once: false,
        aiState: 'IDLE',
        missionLabel: 'Standby in Start Zone',
        targetSpot: null,
        targetObjId: null,
        pathWaypoints: [],
        retryTimer: 0,
        retryCount: 0,
        stuckTimer: 0,
        brMech: s.role === 'BR' ? this.defaultBRMech(0) : undefined,
        trMech: s.role === 'TR' ? this.defaultTRMech() : undefined,
      });
    }
  }

  public getRobot(id: RobotId): RobotState {
    return this.robots.find((r) => r.id === id)!;
  }

  public getObject(id: string): GameObjectState | undefined {
    return this.objects.find((o) => o.id === id);
  }

  /**
   * Computes real physical Center-of-Gravity margin for BR / 04 FAST
   * including main frame (15 kg), beam (1.4 kg), bogies (2.0+2.0 kg),
   * gripper (1.2 kg), and actual masses of held Earth/Sky/Mustika objects!
   */
  public computeBRCGMargin(robot: RobotState): { margin: number; totalMass: number } {
    const m = robot.brMech!;
    const heldMass = robot.heldIds.reduce((sum, id) => {
      const o = this.getObject(id);
      if (!o) return sum;
      return sum + (o.kind === 'earth' ? FIELD.EARTH_MASS : o.kind === 'sky' ? FIELD.SKY_MASS : FIELD.MUSTIKA_MASS);
    }, 0);
    const mCh = 15.0, mBeam = 1.4, mAB = 2.0, mCD = 2.0, mGrip = 1.2;
    const totalMass = mCh + mBeam + mAB + mCD + mGrip + heldMass;

    // Local Z axis along robot forward (-Z = front A-B, +Z = rear C-D)
    const zAB = -m.span * 0.5;
    const zCD = m.span * 0.5;
    const zCh = m.chOff;
    const zGrip = m.chOff - m.gripperExtend * 0.65;
    const zLoad = m.chOff - m.gripperExtend;

    const zCG =
      (mCh * zCh + mBeam * 0 + mAB * zAB + mCD * zCD + mGrip * zGrip + heldMass * zLoad) / totalMass;

    const groundedZ: number[] = [];
    if (m.gAB) groundedZ.push(zAB - 0.08, zAB + 0.08);
    if (m.gCD) groundedZ.push(zCD - 0.08, zCD + 0.08);
    if (groundedZ.length === 0) return { margin: -0.1, totalMass };
    const minZ = Math.min(...groundedZ);
    const maxZ = Math.max(...groundedZ);
    return { margin: Math.min(zCG - minZ, maxZ - zCG), totalMass };
  }

  /**
   * Downward Rapier raycast checking real physical surface height under a wheel or chassis point.
   */
  public raycastSurfaceY(x: number, fromY: number, z: number, maxDist = 2.0): number | null {
    const ray = new RAPIER.Ray({ x, y: fromY, z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, maxDist, true, RAPIER.QueryFilterFlags.ONLY_FIXED);
    if (!hit) return null;
    return fromY - hit.timeOfImpact;
  }

  /**
   * Drives a robot horizontally on flat ground/L1/L2 or up/down the 9.73° ramp
   * using real velocity-controlled wheel traction on its dynamic Rapier RigidBody.
   */
  public driveRobot(
    robot: RobotState,
    targetX: number,
    targetZ: number,
    maxSpeed: number,
    dt: number,
    desiredYaw?: number
  ): { dist: number; arrived: boolean } {
    const rb = this.robotBodies.get(robot.id)!;
    const t = rb.translation();
    const dx = targetX - t.x;
    const dz = targetZ - t.z;
    const dist = Math.hypot(dx, dz);

    // Compute desired yaw
    let targetYaw = robot.yaw;
    if (desiredYaw !== undefined) {
      targetYaw = desiredYaw;
    } else if (dist > 0.08) {
      // Forward axis of robot mesh is local -Z, so yaw=atan2(-dx, -dz)
      targetYaw = Math.atan2(-dx, -dz);
    }

    // Smooth shortest-angle yaw rotation
    let dyaw = targetYaw - robot.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const maxTurn = 3.2 * dt;
    robot.yaw += Math.max(-maxTurn, Math.min(maxTurn, dyaw));

    const speed = dist < 0.04 ? 0 : Math.min(maxSpeed, Math.max(0.22, dist * 3.2));
    let vx = dist > 0.02 ? (dx / dist) * speed : 0;
    let vz = dist > 0.02 ? (dz / dist) * speed : 0;

    // Gentle local avoidance steering so robots yield cleanly instead of deadlocking head-on
    const inDoorway = Math.abs(t.z) >= 2.55 && Math.abs(t.z) <= 3.65 && t.x >= -1.85 && t.x <= -0.75;
    if (dist > 0.08 && !inDoorway) {
      for (const other of this.robots) {
        if (other.id === robot.id) continue;
        if (Math.abs(other.pos.y - robot.pos.y) > 0.45) continue;
        const ox = t.x - other.pos.x;
        const oz = t.z - other.pos.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 0.88) {
          const push = (0.88 - od) / 0.88;
          const nx = ox / od;
          const nz = oz / od;
          const signBias = robot.id < other.id ? 1 : -1;
          vx += (nx * 0.9 + -nz * 0.65 * signBias) * push * 0.9;
          vz += (nz * 0.9 + nx * 0.65 * signBias) * push * 0.9;
        }
      }
      const sp = Math.hypot(vx, vz);
      if (sp > maxSpeed) {
        vx = (vx / sp) * maxSpeed;
        vz = (vz / sp) * maxSpeed;
      }
    }

    // Preserve gravity Y velocity unless on inclined ramp (assist wheel climb overcoming mg*sin(9.73°))
    const curVel = rb.linvel();
    const onRamp =
      Math.abs(t.z) >= 2.95 &&
      Math.abs(t.z) <= 4.05 &&
      t.x >= -1.05 &&
      t.x <= 3.16 &&
      t.y < 1.05;

    let vy = curVel.y;
    const halfH = robot.role === 'TR' ? 0.22 : 0.24;
    if (onRamp && dist > 0.02) {
      const slopeY = -FIELD.L1_Y / FIELD.RAMP_RUN; // dy/dx along ramp (-0.1714)
      // Sample surface Y under robot center AND downhill/uphill front bumper edges
      const targetCenterY =
        t.x >= FIELD.RAMP_X_MIN && t.x <= FIELD.RAMP_X_MAX
          ? FIELD.L1_Y * (1 - (t.x - FIELD.RAMP_X_MIN) / FIELD.RAMP_RUN)
          : t.x < FIELD.RAMP_X_MIN
            ? FIELD.L1_Y
            : 0;
      const frontX = t.x + (vx >= 0 ? 0.34 : -0.34);
      const targetFrontY =
        frontX >= FIELD.RAMP_X_MIN && frontX <= FIELD.RAMP_X_MAX
          ? FIELD.L1_Y * (1 - (frontX - FIELD.RAMP_X_MIN) / FIELD.RAMP_RUN)
          : frontX < FIELD.RAMP_X_MIN
            ? FIELD.L1_Y + 0.015
            : 0;
      const desiredBottomY = Math.max(targetCenterY, targetFrontY);
      const desiredBodyY = desiredBottomY + halfH + 0.016;
      // Smooth physical suspension spring-velocity climbing the inclined plane
      vy = (desiredBodyY - t.y) * 14.0 + vx * slopeY * 0.5;
      if (Math.abs(vy) > 1.8) vy = Math.sign(vy) * 1.8;

      const forwardX = -Math.sin(robot.yaw);
      const forwardZ = -Math.cos(robot.yaw);
      robot.pitch = Math.atan(slopeY) * forwardX;
      robot.roll = -Math.atan(slopeY) * forwardZ;
    } else {
      robot.pitch *= 0.82;
      robot.roll *= 0.82;
    }

    rb.setLinvel({ x: vx, y: vy, z: vz }, true);
    rb.setRotation(yawToQuat(robot.yaw), true);

    // Mecanum wheel inverse-kinematics spin animation
    const fwd = vx * -Math.sin(robot.yaw) + vz * -Math.cos(robot.yaw);
    const strafe = vx * Math.cos(robot.yaw) - vz * Math.sin(robot.yaw);
    const rWheel = robot.role === 'TR' ? 0.05 : 0.04;
    const dYaw = Math.max(-maxTurn, Math.min(maxTurn, dyaw)) / Math.max(dt, 1e-4);
    for (let i = 0; i < robot.wheelPhase.length; i++) {
      const sideSign = i % 2 === 0 ? -1 : 1;
      const axleSign = i < robot.wheelPhase.length / 2 ? -1 : 1;
      robot.wheelPhase[i] -= ((fwd + strafe * sideSign * axleSign + dYaw * 0.24 * sideSign) / rWheel) * dt;
    }

    return { dist, arrived: dist < 0.10 };
  }

  public stopRobot(robot: RobotState): void {
    const rb = this.robotBodies.get(robot.id)!;
    const v = rb.linvel();
    rb.setLinvel({ x: 0, y: v.y, z: 0 }, true);
  }

  /**
   * Starts a real zero-penetration tread-center BR / 04 FAST bogie stair climb
   * using the EXACT same algorithm and physics clearances as the Stair Test Bench (/#stairs).
   */
  public startBRClimb(
    robot: RobotState,
    mode: 'L1_UP' | 'L2_UP' | 'L2_DOWN'
  ): void {
    const rb = this.robotBodies.get(robot.id)!;
    const teamSign = robot.team === 'red' ? -1 : 1;

    if (mode === 'L1_UP') {
      this.brClimbActive.set(robot.id, {
        mode,
        stepIndex: 0,
        phase: 0,
        dirX: 1,
        dirZ: 0,
        targetYaw: -Math.PI / 2, // Local -Z points along +X
        axisSign: teamSign,
      });
    } else if (mode === 'L2_UP') {
      this.brClimbActive.set(robot.id, {
        mode,
        stepIndex: 0,
        phase: 0,
        dirX: 0,
        dirZ: -teamSign, // Move inward toward z=0
        targetYaw: teamSign < 0 ? Math.PI : 0,
        axisSign: teamSign,
      });
    } else {
      this.brClimbActive.set(robot.id, {
        mode,
        stepIndex: 0,
        phase: 0,
        dirX: 0,
        dirZ: teamSign, // Move outward away from z=0
        targetYaw: teamSign < 0 ? 0 : Math.PI,
        axisSign: teamSign,
      });
    }
    rb.setGravityScale(0, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  /**
   * Exact tread-center stride gait matching StairBenchEngine (0.00 mm wheel penetration!):
   * - Anchored bogie stays strictly centered inside its 300 mm tread
   * - Free bogie lifts vertically +32 mm above highest adjacent riser BEFORE translating
   * - Lowers strictly onto actual Rapier downward raycast hit!
   */
  public stepBRClimb(robot: RobotState, dt: number): boolean {
    const st = this.brClimbActive.get(robot.id);
    if (!st) return true;
    const rb = this.robotBodies.get(robot.id)!;
    const m = robot.brMech!;
    const halfH = 0.24;
    const teamSign = st.axisSign;

    // Exact world-coordinate tread-center strides { cd, ycd, ab, yab }
    type Stride = { cd0: number; ycd0: number; ab0: number; yab0: number; cd1: number; ycd1: number; ab1: number; yab1: number; label: string };
    const l1UpStrides: Stride[] = [
      { cd0: -3.15, ycd0: 0.00, ab0: -2.85, yab0: 0.00, cd1: -2.85, ycd1: 0.00, ab1: -2.55, yab1: 0.15, label: 'S1 +150' },
      { cd0: -2.85, ycd0: 0.00, ab0: -2.55, yab0: 0.15, cd1: -2.55, ycd1: 0.15, ab1: -2.25, yab1: 0.30, label: 'S2 +300' },
      { cd0: -2.55, ycd0: 0.15, ab0: -2.25, yab0: 0.30, cd1: -2.25, ycd1: 0.30, ab1: -1.95, yab1: 0.45, label: 'S3 +450' },
      { cd0: -2.25, ycd0: 0.30, ab0: -1.95, yab0: 0.45, cd1: -1.95, ycd1: 0.45, ab1: -1.65, yab1: 0.60, label: 'TA +600' },
      { cd0: -1.95, ycd0: 0.45, ab0: -1.65, yab0: 0.60, cd1: -1.65, ycd1: 0.60, ab1: -1.35, yab1: 0.60, label: 'LAND TA' },
    ];
    // For L2, scalar u = |z| (Red z = -u, Blue z = +u)
    const l2UpStrides: Stride[] = [
      { cd0: 2.25, ycd0: 0.60, ab0: 1.95, yab0: 0.60, cd1: 1.95, ycd1: 0.60, ab1: 1.65, yab1: 0.75, label: 'L2 S1 +750' },
      { cd0: 1.95, ycd0: 0.60, ab0: 1.65, yab0: 0.75, cd1: 1.65, ycd1: 0.75, ab1: 1.35, yab1: 0.90, label: 'L2 TOP +900' },
      { cd0: 1.65, ycd0: 0.75, ab0: 1.35, yab0: 0.90, cd1: 1.35, ycd1: 0.90, ab1: 1.05, yab1: 0.90, label: 'L2 LAND' },
    ];
    const l2DownStrides: Stride[] = [
      { cd0: 1.35, ycd0: 0.90, ab0: 1.05, yab0: 0.90, cd1: 1.65, ycd1: 0.75, ab1: 1.35, yab1: 0.90, label: 'DESC S1 +750' },
      { cd0: 1.65, ycd0: 0.75, ab0: 1.35, yab0: 0.90, cd1: 1.95, ycd1: 0.60, ab1: 1.65, yab1: 0.75, label: 'DESC L1 +600' },
      { cd0: 1.95, ycd0: 0.60, ab0: 1.65, yab0: 0.75, cd1: 2.25, ycd1: 0.60, ab1: 1.95, yab1: 0.60, label: 'L1 LAND' },
    ];

    const strides = st.mode === 'L1_UP' ? l1UpStrides : st.mode === 'L2_UP' ? l2UpStrides : l2DownStrides;
    const stride = strides[Math.min(st.stepIndex, strides.length - 1)];
    const stepDur = 1.30; // Same crisp readable timing as Stair Test Bench
    st.phase += dt / stepDur;
    const p = Math.min(1, st.phase);
    const clearance = 0.032; // +32 mm clearance above highest adjacent riser!

    const toWorld = (u: number): { x: number; z: number } =>
      st.mode === 'L1_UP' ? { x: u, z: teamSign * 3.50 } : { x: 0.0, z: teamSign * u };

    let uAB = stride.ab0;
    let yAB = stride.yab0;
    let uCD = stride.cd0;
    let yCD = stride.ycd0;
    let chU = (stride.ab0 + stride.cd0) * 0.5;
    let gAB = true;
    let gCD = true;
    let beamMode: BRMechanismPose['beamMode'] = 'normal';
    let climbPhase = '';

    if (st.mode !== 'L2_DOWN') {
      const peakAB = Math.max(stride.yab0, stride.yab1) + clearance;
      const peakCD = Math.max(stride.ycd0, stride.ycd1) + clearance;
      if (p < 0.15) {
        const u = p / 0.15;
        chU = stride.ab0 + (stride.cd0 - stride.ab0) * (0.5 + 0.5 * u);
        beamMode = 'rear';
        climbPhase = `${stride.label}: SHIFT CG → C–D`;
      } else if (p < 0.30) {
        const u = (p - 0.15) / 0.15;
        chU = stride.cd0;
        yAB = stride.yab0 + (peakAB - stride.yab0) * u;
        gAB = false;
        beamMode = 'rear';
        climbPhase = `${stride.label}: LIFT A–B (+32mm)`;
      } else if (p < 0.44) {
        const u = (p - 0.30) / 0.14;
        chU = stride.cd0;
        uAB = stride.ab0 + (stride.ab1 - stride.ab0) * u;
        yAB = peakAB;
        gAB = false;
        beamMode = 'front';
        climbPhase = `${stride.label}: EXTEND A–B`;
      } else if (p < 0.55) {
        const u = (p - 0.44) / 0.11;
        chU = stride.cd0;
        uAB = stride.ab1;
        const wAB = toWorld(uAB);
        const hitAB = this.raycastSurfaceY(wAB.x, peakAB + 0.2, wAB.z, 1.5);
        const destY = hitAB !== null ? hitAB : stride.yab1;
        yAB = peakAB + (destY - peakAB) * u;
        gAB = u >= 0.92;
        beamMode = 'front';
        climbPhase = `${stride.label}: PLANT A–B`;
      } else if (p < 0.70) {
        const u = (p - 0.55) / 0.15;
        uAB = stride.ab1;
        yAB = stride.yab1;
        chU = stride.cd0 + (stride.ab1 - stride.cd0) * u;
        beamMode = 'rear';
        climbPhase = `${stride.label}: SHIFT CG → A–B`;
      } else if (p < 0.82) {
        const u = (p - 0.70) / 0.12;
        uAB = stride.ab1;
        yAB = stride.yab1;
        chU = stride.ab1;
        yCD = stride.ycd0 + (peakCD - stride.ycd0) * u;
        gCD = false;
        beamMode = 'rear';
        climbPhase = `${stride.label}: LIFT C–D (+32mm)`;
      } else if (p < 0.92) {
        const u = (p - 0.82) / 0.10;
        uAB = stride.ab1;
        yAB = stride.yab1;
        chU = stride.ab1;
        uCD = stride.cd0 + (stride.cd1 - stride.cd0) * u;
        yCD = peakCD;
        gCD = false;
        beamMode = 'normal';
        climbPhase = `${stride.label}: PULL C–D`;
      } else {
        const u = (p - 0.92) / 0.08;
        uAB = stride.ab1;
        yAB = stride.yab1;
        uCD = stride.cd1;
        const wCD = toWorld(uCD);
        const hitCD = this.raycastSurfaceY(wCD.x, peakCD + 0.2, wCD.z, 1.5);
        const destY = hitCD !== null ? hitCD : stride.ycd1;
        yCD = peakCD + (destY - peakCD) * u;
        gCD = u >= 0.90;
        chU = stride.ab1 + ((uAB + uCD) * 0.5 - stride.ab1) * u;
        beamMode = 'normal';
        climbPhase = `${stride.label}: STABILIZE`;
      }
    } else {
      // L2_DOWN: lift rear C-D first onto lower tread, anchor, shift CG, lower A-B
      const peakCD = Math.max(stride.ycd0, stride.ycd1) + clearance;
      const peakAB = Math.max(stride.yab0, stride.yab1) + clearance;
      if (p < 0.15) {
        const u = p / 0.15;
        chU = stride.cd0 + (stride.ab0 - stride.cd0) * (0.5 + 0.5 * u);
        beamMode = 'front';
        climbPhase = `${stride.label}: SHIFT CG → A–B`;
      } else if (p < 0.30) {
        const u = (p - 0.15) / 0.15;
        chU = stride.ab0;
        yCD = stride.ycd0 + (peakCD - stride.ycd0) * u;
        gCD = false;
        climbPhase = `${stride.label}: LIFT C–D`;
      } else if (p < 0.44) {
        const u = (p - 0.30) / 0.14;
        chU = stride.ab0;
        uCD = stride.cd0 + (stride.cd1 - stride.cd0) * u;
        yCD = peakCD;
        gCD = false;
        climbPhase = `${stride.label}: REACH C–D`;
      } else if (p < 0.55) {
        const u = (p - 0.44) / 0.11;
        chU = stride.ab0;
        uCD = stride.cd1;
        const wCD = toWorld(uCD);
        const hitCD = this.raycastSurfaceY(wCD.x, peakCD + 0.2, wCD.z, 1.5);
        const destY = hitCD !== null ? hitCD : stride.ycd1;
        yCD = peakCD + (destY - peakCD) * u;
        gCD = u >= 0.92;
        climbPhase = `${stride.label}: PLANT C–D`;
      } else if (p < 0.70) {
        const u = (p - 0.55) / 0.15;
        uCD = stride.cd1;
        yCD = stride.ycd1;
        chU = stride.ab0 + (stride.cd1 - stride.ab0) * u;
        climbPhase = `${stride.label}: SHIFT CG → C–D`;
      } else if (p < 0.82) {
        const u = (p - 0.70) / 0.12;
        uCD = stride.cd1;
        yCD = stride.ycd1;
        chU = stride.cd1;
        yAB = stride.yab0 + (peakAB - stride.yab0) * u;
        gAB = false;
        climbPhase = `${stride.label}: LIFT A–B`;
      } else if (p < 0.92) {
        const u = (p - 0.82) / 0.10;
        uCD = stride.cd1;
        yCD = stride.ycd1;
        chU = stride.cd1;
        uAB = stride.ab0 + (stride.ab1 - stride.ab0) * u;
        yAB = peakAB;
        gAB = false;
        climbPhase = `${stride.label}: PULL A–B`;
      } else {
        const u = (p - 0.92) / 0.08;
        uCD = stride.cd1;
        yCD = stride.ycd1;
        uAB = stride.ab1;
        const wAB = toWorld(uAB);
        const hitAB = this.raycastSurfaceY(wAB.x, peakAB + 0.2, wAB.z, 1.5);
        const destY = hitAB !== null ? hitAB : stride.yab1;
        yAB = peakAB + (destY - peakAB) * u;
        gAB = u >= 0.90;
        chU = stride.cd1 + ((uAB + uCD) * 0.5 - stride.cd1) * u;
        climbPhase = `${stride.label}: STABILIZE`;
      }
    }

    const pAB = toWorld(uAB);
    const pCD = toWorld(uCD);
    const pCh = toWorld(chU);
    const cx = (pAB.x + pCD.x) * 0.5;
    const cz = (pAB.z + pCD.z) * 0.5;

    // Robot local -Z = forward (dirX, dirZ) pointing from C–D toward A–B
    const span = Math.max(0.28, Math.hypot(pAB.x - pCD.x, pAB.z - pCD.z));
    // Project chassis offset onto robot local +Z axis (rear positive, front negative)
    const chOff = -((pCh.x - cx) * st.dirX + (pCh.z - cz) * st.dirZ);

    const supportY = Math.min(yAB, yCD);
    const hChWorld = Math.max(stride.yab0, stride.yab1, stride.ycd0, stride.ycd1) + 0.16;

    m.span = span;
    m.abOff = yAB - supportY;
    m.cdOff = yCD - supportY;
    m.yAB = yAB;
    m.yCD = yCD;
    m.hChOff = hChWorld - supportY;
    m.chOff = chOff;
    m.gAB = gAB;
    m.gCD = gCD;
    m.beamMode = beamMode;
    m.climbPhase = climbPhase;

    const wheelDelta = (0.30 / stepDur) * dt / 0.04;
    for (let i = 0; i < robot.wheelPhase.length; i++) {
      robot.wheelPhase[i] -= wheelDelta;
    }

    robot.yaw = st.targetYaw;
    robot.pitch = 0;
    robot.roll = 0;
    rb.setTranslation({ x: cx, y: supportY + halfH + 0.004, z: cz }, true);
    rb.setRotation(yawToQuat(robot.yaw), true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);

    const cg = this.computeBRCGMargin(robot);
    m.cgMargin = cg.margin;
    m.totalMass = cg.totalMass;

    if (st.phase >= 1) {
      st.stepIndex++;
      st.phase = 0;
      if (st.stepIndex >= strides.length) {
        const hitEnd = this.raycastSurfaceY(cx, supportY + 0.6, cz, 1.5);
        const endY = hitEnd !== null
          ? hitEnd
          : st.mode === 'L1_UP' ? FIELD.L1_Y : st.mode === 'L2_UP' ? FIELD.L2_Y : FIELD.L1_Y;
        m.span = 0.30;
        m.abOff = 0;
        m.cdOff = 0;
        m.hChOff = 0.12;
        m.chOff = 0;
        m.gAB = true;
        m.gCD = true;
        m.yAB = endY;
        m.yCD = endY;
        m.beamMode = 'normal';
        m.climbPhase = 'FLAT';
        rb.setGravityScale(1, true);
        rb.setTranslation({ x: cx, y: endY + halfH + 0.004, z: cz }, true);
        this.brClimbActive.delete(robot.id);
        return true;
      }
    }
    return false;
  }

  /**
   * Computes local-robot (fwd, yAboveRobot) target mount for each held slot:
   * - TR (Open-Front 3-Bay Intake & Elevator): slot 0 = front gripper jaws;
   *   slot 1 = lower cargo bay shelf (y=0.33); slot 2 = upper cargo bay shelf (y=0.69).
   * - BR (Upper Buffer Tray + Inner Intake Rails): slot 0 = front gripper jaws;
   *   slot 1 = padded upper buffer tray above battery (y=deck+0.265, fwd=-0.13).
   */
  public getSlotLocalTarget(robot: RobotState, slot: number): { fwd: number; y: number } {
    if (robot.role === 'TR') {
      const m = robot.trMech!;
      if (slot === 0) {
        const fk = computeTRClampFK(m.liftHeight, m.armExtend);
        return { fwd: fk.fwd, y: fk.y };
      }
      // Exact open-front cargo bay shelf tops (floor 0.154 + half-block 0.175 = 0.33; upper fork shelf 0.54 + 0.175 = 0.71)
      return { fwd: -0.02, y: slot === 1 ? 0.33 : 0.71 };
    }
    const m = robot.brMech!;
    const baseOff = Math.max(0, m.yAB - robot.pos.y, m.yCD - robot.pos.y);
    if (slot === 0) {
      const fk = computeBRClampFK(m.hChOff, m.chOff, m.gripperLift, m.gripperExtend);
      return { fwd: fk.fwd, y: baseOff + fk.y };
    }
    const deckLocalY = baseOff + m.hChOff + 0.055;
    // Centered squarely on Upper Buffer Tray (z=+0.13 => fwd=-0.13) above battery/PDB, between ±0.217 lift columns
    return { fwd: -m.chOff - 0.13, y: deckLocalY + 0.245 };
  }

  public getGripMount(robot: RobotState, slot: number): GripMount {
    const sinY = Math.sin(robot.yaw);
    const cosY = Math.cos(robot.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const t = this.getSlotLocalTarget(robot, slot);
    return {
      pos: {
        x: robot.pos.x + fwdX * t.fwd,
        y: robot.pos.y + t.y,
        z: robot.pos.z + fwdZ * t.fwd,
      },
      quat: yawToQuat(robot.yaw),
    };
  }

  public attachObject(robot: RobotState, obj: GameObjectState): boolean {
    if (obj.heldBy !== null || obj.outOfBounds) return false;
    if (robot.heldIds.length >= robot.maxCarry) return false;

    const slot = robot.heldIds.length;
    robot.heldIds.push(obj.id);
    obj.heldBy = robot.id;
    obj.heldSlot = slot;
    obj.lastTouchedBy = robot.id;

    // Start smooth intake slide from wherever the block currently sits relative to front jaws
    const entry = this.getSlotLocalTarget(robot, 0);
    this.holdLocalPos.set(obj.id, { fwd: entry.fwd, y: entry.y });

    // Disable physics gravity/self-collision while firmly clamped inside jaws/bay
    const rb = this.objectBodies.get(obj.id)!;
    const col = this.objectColliders.get(obj.id)!;
    col.setSensor(true);
    rb.setGravityScale(0, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return true;
  }

  public releaseObject(
    robot: RobotState,
    obj: GameObjectState,
    targetPos: Vec3,
    targetQuat?: Quat
  ): void {
    const idx = robot.heldIds.indexOf(obj.id);
    if (idx >= 0) robot.heldIds.splice(idx, 1);
    // Re-index remaining slots (they smoothly slide forward along intake rails!)
    robot.heldIds.forEach((id, i) => {
      const o = this.getObject(id);
      if (o) o.heldSlot = i;
    });

    this.holdLocalPos.delete(obj.id);
    obj.heldBy = null;
    obj.heldSlot = -1;
    obj.lastTouchedBy = robot.id;

    const rb = this.objectBodies.get(obj.id)!;
    const col = this.objectColliders.get(obj.id)!;
    col.setSensor(false);
    rb.setTranslation({ x: targetPos.x, y: targetPos.y, z: targetPos.z }, true);
    if (targetQuat) {
      rb.setRotation(targetQuat, true);
    }
    rb.setGravityScale(1, true);
    rb.setLinvel({ x: 0, y: -0.05, z: 0 }, true);
    rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    rb.wakeUp();
  }

  public flipSkyBlockInPlace(robot: RobotState, sky: GameObjectState): void {
    const rb = this.objectBodies.get(sky.id)!;
    const q = teamUpQuat(robot.team, robot.yaw);
    sky.lastTouchedBy = robot.id;
    rb.setRotation(q, true);
    rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    rb.setLinvel({ x: 0, y: 0.08, z: 0 }, true); // Tiny realistic release hop so it settles flat
    rb.wakeUp();
  }

  public returnMustikaToPillar(): void {
    const m = this.getObject('mustika');
    if (!m) return;
    if (m.heldBy) {
      const r = this.getRobot(m.heldBy);
      const idx = r.heldIds.indexOf('mustika');
      if (idx >= 0) r.heldIds.splice(idx, 1);
    }
    m.heldBy = null;
    m.heldSlot = -1;
    m.outOfBounds = false;
    const p = getMustikaInitialPos();
    const rb = this.objectBodies.get('mustika')!;
    const col = this.objectColliders.get('mustika')!;
    col.setSensor(false);
    rb.setGravityScale(1, true);
    rb.setTranslation({ x: p.x, y: p.y + 0.02, z: p.z }, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    rb.wakeUp();
  }

  public teleportRobotToRetry(robot: RobotState): void {
    this.brClimbActive.delete(robot.id);
    // Drop Mustika back to Mustika Pillar per §5.3.2.b
    if (robot.heldIds.includes('mustika')) {
      this.returnMustikaToPillar();
    }

    const useL1Retry = robot.role === 'BR' && robot.enteredL1Once;
    const dest = useL1Retry
      ? { x: 2.65, y: FIELD.L1_Y, z: robot.team === 'red' ? -1.85 : 1.85 }
      : getRobotStartPos(robot.team, robot.role);
    const halfH = robot.role === 'TR' ? 0.22 : 0.24;

    const rb = this.robotBodies.get(robot.id)!;
    rb.setGravityScale(1, true);
    rb.setTranslation({ x: dest.x, y: dest.y + halfH + 0.01, z: dest.z }, true);
    rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    robot.pathWaypoints = [];
    robot.pitch = 0;
    robot.roll = 0;
    if (robot.brMech) {
      robot.brMech = this.defaultBRMech(dest.y);
    }
  }

  /**
   * Advances Rapier physics world by 1 fixed timestep dt, keeping gripped objects coupled
   * smoothly, syncing all rigid bodies back into plain TS states, and handling out-of-bounds.
   */
  public step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
    this.syncFromRapier(dt);
  }

  private syncFromRapier(dt = 0): void {
    // 1. Sync robots FIRST so held-object transforms match fresh world poses (0.00 mm lag!)
    for (const r of this.robots) {
      const rb = this.robotBodies.get(r.id)!;
      const t = rb.translation();
      const v = rb.linvel();
      const halfH = r.role === 'TR' ? 0.22 : 0.24;
      const bottomY = Math.max(0, t.y - halfH);

      r.pos = { x: t.x, y: bottomY, z: t.z };
      r.vel = { x: v.x, y: v.y, z: v.z };
      r.zone = getZoneAt(t.x, bottomY, t.z);
      if (
        r.role === 'BR' &&
        (r.zone === 'L1_RED' || r.zone === 'L1_BLUE' || r.zone === 'L1_SHARED_W' || r.zone === 'L1_SHARED_E' || r.zone === 'L2_SHARED')
      ) {
        r.enteredL1Once = true;
      }

      if (r.brMech && !this.brClimbActive.has(r.id)) {
        r.brMech.yAB = bottomY;
        r.brMech.yCD = bottomY;
        const cg = this.computeBRCGMargin(r);
        r.brMech.cgMargin = cg.margin;
        r.brMech.totalMass = cg.totalMass;
      }
    }

    // 2. Follow clamped objects smoothly via real intake L-path against fresh robot poses
    const slideSpeed = 1.6;
    const maxStep = slideSpeed * dt;
    for (const r of this.robots) {
      const sinY = Math.sin(r.yaw);
      const cosY = Math.cos(r.yaw);
      const fwdX = -sinY;
      const fwdZ = -cosY;
      const q = yawToQuat(r.yaw);
      for (let i = 0; i < r.heldIds.length; i++) {
        const obj = this.getObject(r.heldIds[i]);
        if (!obj) continue;
        const target = this.getSlotLocalTarget(r, i);
        let cur = this.holdLocalPos.get(obj.id);
        if (!cur) {
          cur = { fwd: target.fwd, y: target.y };
          this.holdLocalPos.set(obj.id, cur);
        } else {
          // Two-stage L-path: lift first when stowing inward; slide forward first when feeding out!
          const dy = target.y - cur.y;
          const df = target.fwd - cur.fwd;
          if (df < -0.02 && Math.abs(dy) > 0.015) {
            cur.y += Math.sign(dy) * Math.min(Math.abs(dy), maxStep);
          } else if (df > 0.02 && Math.abs(df) > 0.015) {
            cur.fwd += Math.sign(df) * Math.min(Math.abs(df), maxStep);
          } else {
            cur.y += Math.sign(dy) * Math.min(Math.abs(dy), maxStep);
            cur.fwd += Math.sign(df) * Math.min(Math.abs(df), maxStep);
          }
        }
        const rb = this.objectBodies.get(obj.id)!;
        rb.setTranslation(
          { x: r.pos.x + fwdX * cur.fwd, y: r.pos.y + cur.y, z: r.pos.z + fwdZ * cur.fwd },
          true
        );
        if (obj.kind === 'sky') {
          rb.setRotation(teamUpQuat(r.team, r.yaw), true);
        } else {
          rb.setRotation(q, true);
        }
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    }

    // Sync game objects + handle out-of-bounds (§6.4–6.5)
    let collisions = 0;
    for (const o of this.objects) {
      if (o.outOfBounds) continue;
      const rb = this.objectBodies.get(o.id)!;
      const t = rb.translation();
      const q = rb.rotation();
      const v = rb.linvel();
      const w = rb.angvel();

      o.pos = { x: t.x, y: t.y, z: t.z };
      o.quat = { x: q.x, y: q.y, z: q.z, w: q.w };
      o.linvel = { x: v.x, y: v.y, z: v.z };
      o.angvel = { x: w.x, y: w.y, z: w.z };
      const surf = getSurfaceHeightAt(t.x, t.z);
      o.isOnGround = o.heldBy === null && Math.abs(t.y - surf - (o.kind === 'earth' ? 0.175 : o.kind === 'sky' ? 0.10 : 0.105)) < 0.08;

      if (Math.hypot(v.x, v.y, v.z) > 0.25) collisions++;

      // Out of bounds handling (§6.4)
      if (Math.abs(t.x) > FIELD.HALF + 0.15 || Math.abs(t.z) > FIELD.HALF + 0.15 || t.y < -0.5) {
        if (o.kind === 'mustika') {
          this.returnMustikaToPillar();
        } else if (o.heldBy === null) {
          o.outOfBounds = true;
          rb.setGravityScale(0, true);
          rb.setTranslation({ x: 99, y: -5, z: 99 }, true);
        }
      }
    }
    this.activeCollisions = collisions;
  }

  public static teamUpQuat(team: TeamId, yaw = 0): Quat {
    return teamUpQuat(team, yaw);
  }
}
