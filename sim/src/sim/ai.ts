import {
  BUILDING_SPOTS,
  FIELD,
  getCentralCupSeatPos,
  getSpotDef,
  isInsideRect,
  ZONES,
} from './fieldSpec.ts';
import { findPath } from './pathfinding.ts';
import { PhysicsWorld } from './physicsWorld.ts';
import { RuleEngine } from './ruleEngine.ts';
import type {
  BuildingSpotId,
  GameObjectState,
  RobotId,
  RobotState,
  StrategyId,
  TeamId,
} from './types.ts';

interface RobotMemory {
  actionTimer: number;
  targetPickupId: string | null;
  targetSpotId: BuildingSpotId | null;
  pendingLevel: 1 | 2;
  releaseSlotIndex: number;
  replanCooldown: number;
  lastPos: { x: number; z: number };
  lastMoveCheck: number;
  taDropCount: number;
  targetFlipId: string | null;
}

const SPEED_TR = 1.65;
const SPEED_TR_RAMP = 1.15;
const SPEED_BR = 1.45;

function createMem(): RobotMemory {
  return {
    actionTimer: 0,
    targetPickupId: null,
    targetSpotId: null,
    pendingLevel: 1,
    releaseSlotIndex: 0,
    replanCooldown: 0,
    lastPos: { x: 0, z: 0 },
    lastMoveCheck: 0,
    taDropCount: 0,
    targetFlipId: null,
  };
}

function getSpotApproachPose(spotId: BuildingSpotId, team: TeamId): { x: number; z: number; yaw: number } {
  const s = getSpotDef(spotId);
  const sign = team === 'red' ? -1 : 1;
  // Stand ~0.48 m clear of barriers, Center Divider fences & opponent side!
  let ax = s.x;
  let az = s.z;
  if (spotId === 'L1.R.W') { ax = -2.22; az = -2.38; }
  else if (spotId === 'L1.R.E') { ax = 2.22; az = -2.38; }
  else if (spotId === 'L1.B.W') { ax = -2.22; az = 2.38; }
  else if (spotId === 'L1.B.E') { ax = 2.22; az = 2.38; }
  else if (spotId === 'L1.S.W') { ax = -2.62; az = sign * 0.56; }
  else if (spotId === 'L1.S.E') { ax = 2.62; az = sign * 0.56; }
  else if (spotId === 'L2.R.W') { ax = -0.82; az = -0.95; }
  else if (spotId === 'L2.R.E') { ax = 0.82; az = -0.95; }
  else if (spotId === 'L2.B.W') { ax = -0.82; az = 0.95; }
  else if (spotId === 'L2.B.E') { ax = 0.82; az = 0.95; }

  const dx = s.x - ax;
  const dz = s.z - az;
  const yaw = Math.atan2(-dx, -dz);
  return { x: ax, z: az, yaw };
}

function getSpotOrderForTeam(team: TeamId, strategy: StrategyId): BuildingSpotId[] {
  if (team === 'red') {
    if (strategy === 'rush_l2') return ['L1.S.W', 'L2.R.W', 'L2.R.E', 'L1.R.W', 'L1.S.E', 'L1.R.E', 'L2.B.W', 'L2.B.E'];
    if (strategy === 'steal_heavy') return ['L1.S.W', 'L1.R.W', 'L1.S.E', 'L2.R.W', 'L2.B.W', 'L1.R.E', 'L2.R.E'];
    return ['L1.R.W', 'L1.S.W', 'L2.R.W', 'L2.R.E', 'L1.R.E', 'L1.S.E'];
  } else {
    if (strategy === 'rush_l2') return ['L1.S.W', 'L2.B.W', 'L2.B.E', 'L1.B.W', 'L1.S.E', 'L1.B.E', 'L2.R.W', 'L2.R.E'];
    if (strategy === 'steal_heavy') return ['L1.S.E', 'L1.B.W', 'L1.S.W', 'L2.B.E', 'L2.R.E', 'L1.B.E', 'L2.B.W'];
    return ['L1.B.W', 'L1.S.W', 'L2.B.W', 'L2.B.E', 'L1.B.E', 'L1.S.E'];
  }
}

/**
 * Fully autonomous, decoupled AI controller for all 4 robots (Red TR/BR & Blue TR/BR).
 * Strictly enforces Rulebook v1.1 §11.10: ZERO TR<->BR communication — each robot only
 * observes physical field state (blocks physically in Transfer Area, Building Spots, Mustika).
 */
export class MatchAI {
  private mem = new Map<RobotId, RobotMemory>();
  public strategies: { red: StrategyId; blue: StrategyId } = {
    red: 'balanced',
    blue: 'rush_l2',
  };

  public reset(strategies?: { red: StrategyId; blue: StrategyId }): void {
    if (strategies) this.strategies = { ...strategies };
    this.mem.clear();
    for (const id of ['red_TR', 'red_BR', 'blue_TR', 'blue_BR'] as RobotId[]) {
      this.mem.set(id, createMem());
    }
  }

  public setStrategies(red: StrategyId, blue: StrategyId): void {
    this.strategies = { red, blue };
  }

  public update(
    time: number,
    dt: number,
    physics: PhysicsWorld,
    rules: RuleEngine
  ): void {
    for (const robot of physics.robots) {
      if (robot.aiState === 'RETRY') {
        robot.retryTimer -= dt;
        robot.missionLabel = `Retry recovery (${Math.max(0, robot.retryTimer).toFixed(1)}s)`;
        physics.stopRobot(robot);
        if (robot.retryTimer <= 0) {
          robot.aiState = 'IDLE';
          const m = this.mem.get(robot.id)!;
          m.targetPickupId = null;
          m.targetSpotId = null;
          m.actionTimer = 0;
          robot.pathWaypoints = [];
        }
        continue;
      }

      if (robot.role === 'TR') {
        this.updateTR(time, dt, robot, physics, rules);
      } else {
        this.updateBR(time, dt, robot, physics, rules);
      }
    }
  }

  private followPath(
    robot: RobotState,
    speed: number,
    dt: number,
    physics: PhysicsWorld,
    desiredEndYaw?: number
  ): boolean {
    if (robot.pathWaypoints.length === 0) return true;
    const wp = robot.pathWaypoints[0];
    const isLast = robot.pathWaypoints.length === 1;
    const res = physics.driveRobot(
      robot,
      wp.x,
      wp.z,
      speed,
      dt,
      isLast ? desiredEndYaw : undefined
    );
    if (res.arrived || (isLast && res.dist < 0.14) || (!isLast && res.dist < 0.24)) {
      robot.pathWaypoints.shift();
      if (robot.pathWaypoints.length === 0) return true;
    }
    return false;
  }

  private objectsInTA(team: TeamId, physics: PhysicsWorld): GameObjectState[] {
    const ta = ZONES[team].ta;
    return physics.objects.filter(
      (o) =>
        !o.outOfBounds &&
        o.heldBy === null &&
        o.pos.y >= 0.54 &&
        isInsideRect(o.pos.x, o.pos.z, ta, 0.12)
    );
  }

  private countAvailableBlocksForTeam(team: TeamId, physics: PhysicsWorld): {
    taEarth: number;
    taSky: number;
    taMustika: boolean;
  } {
    const inTa = this.objectsInTA(team, physics);
    return {
      taEarth: inTa.filter((o) => o.kind === 'earth').length,
      taSky: inTa.filter((o) => o.kind === 'sky').length,
      taMustika: inTa.some((o) => o.kind === 'mustika'),
    };
  }

  private pickBestGroundTarget(
    team: TeamId,
    robot: RobotState,
    physics: PhysicsWorld,
    rules: RuleEngine
  ): GameObjectState | null {
    const tb = team === 'red' ? rules.red : rules.blue;
    const inTa = this.countAvailableBlocksForTeam(team, physics);

    // 1. If Sanctuary Mandate unlocked & Mustika is on Mustika Pillar -> fetch Mustika!
    if (tb.mandateAchieved && !rules.mustikaEnshrinedBy && rules.mustikaOnPillar && robot.heldIds.length === 0) {
      const mustika = physics.getObject('mustika');
      if (mustika && mustika.heldBy === null && !mustika.outOfBounds) {
        return mustika;
      }
    }

    // Smart batching: ensure every team always receives BOTH Earth and Sky Blocks!
    const earthHeld = robot.heldIds.filter((id) => physics.getObject(id)?.kind === 'earth').length;
    const skyHeld = robot.heldIds.filter((id) => physics.getObject(id)?.kind === 'sky').length;
    const wantSkyNow =
      skyHeld === 0 &&
      (inTa.taSky === 0 || earthHeld >= 2);

    if (wantSkyNow) {
      const skyCandidates = physics.objects.filter(
        (o) =>
          o.kind === 'sky' &&
          !o.outOfBounds &&
          o.heldBy === null &&
          o.pos.y < 0.35 &&
          !o.placedOnSpot &&
          o.transferCreditedTo === null
      );
      if (skyCandidates.length > 0) {
        skyCandidates.sort(
          (a, b) =>
            Math.hypot(a.pos.x - robot.pos.x, a.pos.z - robot.pos.z) -
            Math.hypot(b.pos.x - robot.pos.x, b.pos.z - robot.pos.z)
        );
        return skyCandidates[0];
      }
    }

    // Pick Earth Block from own Storage (front column x=4.79 first, top layer first -> never blocked!)
    const earthCandidates = physics.objects.filter(
      (o) =>
        o.kind === 'earth' &&
        o.team === team &&
        !o.outOfBounds &&
        o.heldBy === null &&
        o.pos.y < 0.72 &&
        o.placedOnSpot === null &&
        o.transferCreditedTo === null &&
        !isInsideRect(o.pos.x, o.pos.z, ZONES[team].ta, 0.15)
    );
    if (earthCandidates.length === 0) return null;

    earthCandidates.sort((a, b) => {
      // Front column (smaller X) first so TR never drives into back row behind cubes!
      const colDiff = Math.round((a.pos.x - b.pos.x) / 0.25);
      if (colDiff !== 0) return colDiff;
      // Top layer first
      const layerDiff = Math.round((b.pos.y - a.pos.y) / 0.2);
      if (layerDiff !== 0) return layerDiff;
      return (
        Math.hypot(a.pos.x - robot.pos.x, a.pos.z - robot.pos.z) -
        Math.hypot(b.pos.x - robot.pos.x, b.pos.z - robot.pos.z)
      );
    });
    return earthCandidates[0];
  }

  private updateTR(
    time: number,
    dt: number,
    robot: RobotState,
    physics: PhysicsWorld,
    rules: RuleEngine
  ): void {
    const m = this.mem.get(robot.id)!;
    const team = robot.team;
    const sign = team === 'red' ? -1 : 1;
    const mech = robot.trMech!;
    const tb = team === 'red' ? rules.red : rules.blue;

    const routeToRamp = () => {
      const wps: Array<{ x: number; z: number }> = [];
      if (robot.pos.x < 3.0) {
        wps.push({ x: robot.pos.x < -3.0 ? -3.45 : robot.pos.x, z: sign * 4.72 });
        wps.push({ x: 3.45, z: sign * 4.72 });
      }
      wps.push({ x: 3.35, z: sign * 3.50 });
      wps.push({ x: 2.95, z: sign * 3.50 });
      robot.pathWaypoints = wps;
      robot.aiState = 'NAVIGATE_RAMP';
    };
    if (robot.aiState !== 'PICKUP' && robot.aiState !== 'RELEASE_TA') {
      mech.armExtend += (0.0 - mech.armExtend) * Math.min(1, dt * 8);
      mech.liftHeight += (0.14 - mech.liftHeight) * Math.min(1, dt * 6);
    }

    switch (robot.aiState) {
      case 'IDLE':
      case 'SEARCH_OBJECT': {
        if (time < 0.2) {
          robot.missionLabel = 'Starting match sequence';
          return;
        }
        // Deliver once carrying full 3-block batch (2 Earth + 1 Sky) OR Mustika OR no more blocks
        const carryingMustika = robot.heldIds.includes('mustika');
        if (carryingMustika || robot.heldIds.length >= robot.maxCarry) {
          routeToRamp();
          robot.missionLabel = carryingMustika ? 'Delivering Mustika to Ramp' : 'Transporting cargo to Ramp';
          return;
        }

        const target = this.pickBestGroundTarget(team, robot, physics, rules);
        if (!target) {
          robot.missionLabel = 'Waiting for available objects';
          physics.stopRobot(robot);
          return;
        }
        m.targetPickupId = target.id;
        robot.targetObjId = target.id;
        const isMustika = target.kind === 'mustika';

        // Stand safely clear outside stacked cubes/pillar so telescoping gripper reaches in cleanly
        let gx = target.pos.x;
        let gz = target.pos.z;
        if (isMustika) {
          gx = FIELD.MUSTIKA_PILLAR_X - 0.15;
          gz = sign * 0.68;
        } else if (target.kind === 'sky') {
          gx = target.pos.x;
          gz = sign * Math.max(0.85, Math.abs(target.pos.z) + 0.48);
        } else {
          // Approach from outside Storage edge (x = 4.10) — zero collision with Earth stack!
          gx = 4.10;
          gz = Math.max(-5.05, Math.min(5.05, target.pos.z));
        }

        // Always route cleanly along the outer lane |z| ≈ 4.72 when crossing x ∈ [-3.1, 3.1]
        const crossesMid = (robot.pos.x < -3.0 && gx > -1.0) || (robot.pos.x > 2.5 && gx < -3.1);
        if (crossesMid) {
          robot.pathWaypoints = [
            { x: robot.pos.x > 0 ? 3.50 : -3.50, z: sign * 4.72 },
            { x: gx > 0 ? 3.50 : -3.50, z: sign * 4.72 },
            { x: gx, z: gz },
          ];
        } else {
          robot.pathWaypoints = findPath('ground', robot.pos.x, robot.pos.z, gx, gz, team);
        }
        robot.aiState = isMustika ? 'FETCH_MUSTIKA' : 'NAVIGATE_OBJECT';
        robot.missionLabel = isMustika
          ? 'Heading to Mustika Pillar'
          : `Fetching ${target.kind === 'earth' ? 'Earth' : 'Sky'} Block`;
        break;
      }

      case 'FETCH_MUSTIKA':
      case 'NAVIGATE_OBJECT': {
        const obj = m.targetPickupId ? physics.getObject(m.targetPickupId) : undefined;
        if (!obj || obj.heldBy !== null || obj.outOfBounds) {
          robot.aiState = 'SEARCH_OBJECT';
          return;
        }
        const dx = obj.pos.x - robot.pos.x;
        const dz = obj.pos.z - robot.pos.z;
        const yawFace = Math.atan2(-dx, -dz);
        const done = this.followPath(robot, SPEED_TR, dt, physics, yawFace);
        if (done) {
          robot.aiState = 'ALIGN_PICKUP';
          m.actionTimer = 0.25;
        }
        break;
      }

      case 'ALIGN_PICKUP': {
        const obj = m.targetPickupId ? physics.getObject(m.targetPickupId) : undefined;
        if (!obj || obj.heldBy !== null || obj.outOfBounds) {
          robot.aiState = 'SEARCH_OBJECT';
          return;
        }
        const dx = obj.pos.x - robot.pos.x;
        const dz = obj.pos.z - robot.pos.z;
        const yawFace = Math.atan2(-dx, -dz);
        physics.driveRobot(robot, robot.pos.x, robot.pos.z, 0.2, dt, yawFace);
        m.actionTimer -= dt;
        mech.armExtend += (0.28 - mech.armExtend) * Math.min(1, dt * 10);
        mech.liftHeight += (Math.max(0.06, obj.pos.y - 0.14) - mech.liftHeight) * Math.min(1, dt * 10);
        if (m.actionTimer <= 0) {
          robot.aiState = 'PICKUP';
          m.actionTimer = 0.35;
        }
        break;
      }

      case 'PICKUP': {
        const obj = m.targetPickupId ? physics.getObject(m.targetPickupId) : undefined;
        if (!obj || obj.heldBy !== null || obj.outOfBounds) {
          robot.aiState = 'SEARCH_OBJECT';
          return;
        }
        physics.stopRobot(robot);
        mech.jawGap = Math.max(obj.kind === 'earth' ? 0.17 : 0.10, mech.jawGap - dt * 0.45);
        m.actionTimer -= dt;
        if (m.actionTimer <= 0) {
          const ok = physics.attachObject(robot, obj);
          if (ok) {
            mech.liftHeight = 0.36;
            robot.missionLabel = `Picked ${obj.kind.toUpperCase()} (${robot.heldIds.length}/${robot.maxCarry})`;
            // Always hold maxCarry=3 when possible: pick earth or sky until full OR Mustika ready!
            const ta = this.countAvailableBlocksForTeam(team, physics);
            if (
              obj.kind === 'mustika' ||
              robot.heldIds.length >= robot.maxCarry ||
              (robot.heldIds.length >= 2 && ta.taEarth === 0 && ta.taSky > 0)
            ) {
              routeToRamp();
            } else {
              robot.aiState = 'SEARCH_OBJECT';
            }
          } else {
            robot.aiState = 'SEARCH_OBJECT';
          }
          m.targetPickupId = null;
        }
        break;
      }

      case 'NAVIGATE_RAMP': {
        robot.missionLabel = 'Approaching Ramp (Ground → L1)';
        const done = this.followPath(robot, SPEED_TR, dt, physics, Math.PI / 2); // Facing -X uphill
        if (done) {
          robot.aiState = 'CLIMB_RAMP';
          robot.pathWaypoints = [];
        }
        break;
      }

      case 'CLIMB_RAMP': {
        // Real physical climb up the 3500 mm (9.73°) ramp using wheel traction!
        robot.missionLabel = 'Climbing Ramp (9.73° incline)';
        const res = physics.driveRobot(robot, -0.92, sign * 3.50, SPEED_TR_RAMP, dt, Math.PI / 2);
        if (res.arrived || robot.pos.x <= -0.82) {
          robot.aiState = 'ENTER_TA';
        }
        break;
      }

      case 'ENTER_TA': {
        robot.missionLabel = 'Entering Transfer Area (L1)';
        // Drive cleanly onto east edge of TA (off Ground Area per §3.4.5!) without hitting west-side blocks
        const res = physics.driveRobot(robot, -0.96, sign * 3.50, 0.9, dt, Math.PI / 2);
        if (res.arrived || robot.pos.x <= -0.92) {
          robot.aiState = 'RELEASE_TA';
          m.actionTimer = 0.22;
        }
        break;
      }

      case 'RELEASE_TA': {
        physics.stopRobot(robot);
        mech.armExtend += (0.28 - mech.armExtend) * Math.min(1, dt * 8);
        mech.jawGap = Math.min(0.22, mech.jawGap + dt * 0.45);
        m.actionTimer -= dt;
        if (m.actionTimer <= 0) {
          if (robot.heldIds.length > 0) {
            const objId = robot.heldIds[robot.heldIds.length - 1];
            const obj = physics.getObject(objId);
            if (obj) {
              // Place cleanly on WEST side of TA (x ≈ -1.52) so TR on east edge never collides with its own drops!
              const offsets = [
                { dx: -0.26, dz: -0.24 },
                { dx: -0.26, dz: 0.24 },
                { dx: 0.04, dz: 0.0 },
                { dx: -0.26, dz: 0.0 },
              ];
              const slot = offsets[m.taDropCount % offsets.length];
              m.taDropCount++;
              const halfH = obj.kind === 'earth' ? 0.178 : obj.kind === 'sky' ? 0.103 : 0.108;
              const dropPos = {
                x: -1.30 + slot.dx,
                y: FIELD.L1_Y + halfH + 0.04,
                z: sign * 3.50 + slot.dz,
              };
              const q = obj.kind === 'sky' ? PhysicsWorld.teamUpQuat(team, robot.yaw) : undefined;
              physics.releaseObject(robot, obj, dropPos, q);
              rules.recordTransferRelease(time, team, obj, robot);
              robot.missionLabel = `Released ${obj.kind.toUpperCase()} in TA (${robot.heldIds.length} left)`;
            }
          }
          if (robot.heldIds.length === 0) {
            robot.aiState = 'DESCEND_RAMP';
          } else {
            m.actionTimer = 0.22;
          }
        }
        break;
      }

      case 'DESCEND_RAMP': {
        robot.missionLabel = 'Descending Ramp to Ground';
        const res = physics.driveRobot(robot, 2.95, sign * 3.50, SPEED_TR_RAMP * 1.15, dt, -Math.PI / 2);
        if (res.arrived || robot.pos.x >= 2.85) {
          robot.aiState = 'SEARCH_OBJECT';
        }
        break;
      }

      default:
        robot.aiState = 'SEARCH_OBJECT';
        break;
    }
  }

  private chooseBRMission(
    team: TeamId,
    physics: PhysicsWorld,
    rules: RuleEngine
  ): {
    type: 'mustika' | 'place' | 'flip' | 'wait';
    spotId?: BuildingSpotId;
    needed?: 'earth' | 'sky';
    flipSkyId?: string;
  } {
    const tb = team === 'red' ? rules.red : rules.blue;
    const taObjs = this.objectsInTA(team, physics);

    // 1. Mustika Enshrinement Priority (after Sanctuary Mandate!)
    if (tb.mandateAchieved && !rules.mustikaEnshrinedBy) {
      const mInTA = taObjs.find((o) => o.kind === 'mustika');
      if (mInTA) return { type: 'mustika' };
    }

    // 2. Tower Building Priority (strictly ordered by team strategy)
    const order = getSpotOrderForTeam(team, this.strategies[team]);
    const hasEarth = taObjs.some((o) => o.kind === 'earth');
    const hasSky = taObjs.some((o) => o.kind === 'sky');

    // First look for spots we can IMMEDIATELY advance with blocks sitting in TA
    for (const spotId of order) {
      const ev = rules.towers.find((t) => t.spotId === spotId);
      if (!ev) continue;
      if (ev.complete && ev.completeOwner === team) continue;
      const needsEarth = !ev.earth1Id || !ev.earth2Id;
      const needsSky = !!ev.earth1Id && !!ev.earth2Id && !ev.skyId;

      if (needsEarth && hasEarth) return { type: 'place', spotId, needed: 'earth' };
      if (needsSky && hasSky) return { type: 'place', spotId, needed: 'sky' };
      // Only flip opponent Sky Blocks on SHARED spots (avoid illegal §6.2.2 entry into opponent exclusive zone!)
      if (ev.complete && ev.completeOwner !== team && ev.skyId && ev.isShared) {
        return { type: 'flip', spotId, flipSkyId: ev.skyId };
      }
    }

    // 3. Flip any opponent complete tower in a SHARED area if TA is currently waiting
    const oppTower = rules.towers.find((t) => t.complete && t.completeOwner !== team && t.skyId && t.isShared);
    if (oppTower && oppTower.skyId) {
      return { type: 'flip', spotId: oppTower.spotId, flipSkyId: oppTower.skyId };
    }

    return { type: 'wait' };
  }

  private updateBR(
    time: number,
    dt: number,
    robot: RobotState,
    physics: PhysicsWorld,
    rules: RuleEngine
  ): void {
    const m = this.mem.get(robot.id)!;
    const team = robot.team;
    const sign = team === 'red' ? -1 : 1;
    const mech = robot.brMech!;

    // Smooth gripper stow while moving
    if (robot.aiState !== 'PICKUP_TA' && robot.aiState !== 'PLACE_BLOCK' && robot.aiState !== 'ENSHRINE_MUSTIKA' && robot.aiState !== 'FLIP_SKY') {
      mech.gripperExtend += (0.0 - mech.gripperExtend) * Math.min(1, dt * 8);
      mech.gripperLift += (0.08 - mech.gripperLift) * Math.min(1, dt * 6);
    }

    switch (robot.aiState) {
      case 'IDLE':
      case 'NAVIGATE_STAIRS': {
        // Navigate on Ground to foot of L1 Stairs (x=-3.12, z=±3.50)
        robot.aiState = 'NAVIGATE_STAIRS';
        if (robot.pos.y >= 0.50) {
          robot.aiState = 'WAIT_TRANSFER';
          return;
        }
        robot.missionLabel = 'Navigating to L1 Stairs (BR/04)';
        if (robot.pathWaypoints.length === 0) {
          robot.pathWaypoints = findPath('ground', robot.pos.x, robot.pos.z, -3.12, sign * 3.50, team);
        }
        const done = this.followPath(robot, SPEED_BR, dt, physics, -Math.PI / 2);
        if (done) {
          physics.startBRClimb(robot, 'L1_UP');
          robot.aiState = 'CLIMB_L1';
          robot.missionLabel = 'Climbing L1 Stairs (4 steps • BR/04)';
        }
        break;
      }

      case 'CLIMB_L1': {
        const done = physics.stepBRClimb(robot, dt);
        robot.missionLabel = `BR/04 L1 Stairs • ${mech.climbPhase}`;
        if (done) {
          robot.enteredL1Once = true;
          rules.addEvent(time, team, 'info', `${team.toUpperCase()} BR climbed L1 Stairs (BR/04 4-step gait)`);
          // Drive straight through the open TA barrier doorway (-1.30, ±2.25) clearly off TA!
          robot.pathWaypoints = [{ x: -1.30, z: sign * 2.25 }];
          robot.aiState = 'EXIT_TA';
          robot.missionLabel = 'Clearing Transfer Area → L1';
        }
        break;
      }

      case 'EXIT_TA': {
        const done = this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? 0 : Math.PI);
        if (done || Math.abs(robot.pos.z) < 2.55) {
          robot.aiState = 'WAIT_TRANSFER';
          robot.pathWaypoints = [];
          robot.missionLabel = 'On L1 • Observing Transfer Area';
        }
        break;
      }

      case 'CLIMB_L2': {
        const done = physics.stepBRClimb(robot, dt);
        robot.missionLabel = `BR/04 L2 Stairs • ${mech.climbPhase}`;
        if (done) {
          rules.addEvent(time, team, 'info', `${team.toUpperCase()} BR climbed L2 Stairs (900 mm level)`);
          if (robot.heldIds.includes('mustika')) {
            robot.aiState = 'NAVIGATE_PILLAR';
            robot.pathWaypoints = findPath('l2', robot.pos.x, robot.pos.z, 0.0, sign * 0.52, team, true);
            robot.missionLabel = 'Carrying Mustika to Central Pillar';
          } else if (m.targetFlipId && m.targetSpotId) {
            const pose = getSpotApproachPose(m.targetSpotId, team);
            robot.aiState = 'NAVIGATE_SPOT';
            robot.pathWaypoints = findPath('l2', robot.pos.x, robot.pos.z, pose.x, pose.z, team, true);
          } else if (m.targetSpotId) {
            const pose = getSpotApproachPose(m.targetSpotId, team);
            robot.aiState = 'NAVIGATE_SPOT';
            robot.pathWaypoints = findPath('l2', robot.pos.x, robot.pos.z, pose.x, pose.z, team, true);
            robot.missionLabel = `Moving to ${m.targetSpotId} on L2`;
          } else {
            robot.aiState = 'WAIT_TRANSFER';
          }
        }
        break;
      }

      case 'DESCEND_L2': {
        const done = physics.stepBRClimb(robot, dt);
        robot.missionLabel = `BR/04 Descend L2 • ${mech.climbPhase}`;
        if (done) {
          robot.aiState = 'WAIT_TRANSFER';
        }
        break;
      }

      case 'WAIT_TRANSFER': {
        // If holding Mustika -> head straight to L2 Central Pillar!
        if (robot.heldIds.includes('mustika')) {
          if (robot.pos.y >= 0.80) {
            robot.aiState = 'NAVIGATE_PILLAR';
            robot.pathWaypoints = findPath('l2', robot.pos.x, robot.pos.z, 0.0, sign * 0.52, team, true);
          } else {
            const dist = Math.hypot(robot.pos.x - 0, robot.pos.z - sign * 2.18);
            if (dist < 0.28) {
              robot.pathWaypoints = [];
              physics.startBRClimb(robot, 'L2_UP');
              robot.aiState = 'CLIMB_L2';
            } else {
              if (robot.pathWaypoints.length === 0) {
                robot.pathWaypoints = findPath('l1', robot.pos.x, robot.pos.z, 0.0, sign * 2.18, team);
              }
              this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? Math.PI : 0);
              robot.missionLabel = 'Carrying Mustika to L2 Stairs';
            }
          }
          return;
        }

        // If already holding a block -> route to target Building Spot!
        if (robot.heldIds.length > 0) {
          const heldObj = physics.getObject(robot.heldIds[0]);
          const targetSpot = this.findSpotForHeldBlock(team, heldObj?.kind ?? 'earth', rules);
          if (targetSpot) {
            m.targetSpotId = targetSpot;
            robot.targetSpot = targetSpot;
            const spotDef = getSpotDef(targetSpot);
            m.pendingLevel = spotDef.level;
            if (spotDef.level === 2 && robot.pos.y < 0.80) {
              const l2EntryZ = sign * 2.18;
              if (Math.hypot(robot.pos.x - 0.0, robot.pos.z - l2EntryZ) < 0.28) {
                robot.pathWaypoints = [];
                physics.startBRClimb(robot, 'L2_UP');
                robot.aiState = 'CLIMB_L2';
                return;
              }
              if (robot.pathWaypoints.length === 0) {
                const wps: Array<{ x: number; z: number }> = [];
                if (Math.abs(robot.pos.z) < 2.25) {
                  wps.push({ x: robot.pos.x, z: sign * 2.38 });
                }
                wps.push({ x: 0.0, z: sign * 2.42 });
                wps.push({ x: 0.0, z: l2EntryZ });
                robot.pathWaypoints = wps;
              }
              robot.missionLabel = `Routing to L2 Stairs (${targetSpot})`;
              const done = this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? Math.PI : 0);
              if (done) {
                physics.startBRClimb(robot, 'L2_UP');
                robot.aiState = 'CLIMB_L2';
              }
              return;
            }
            if (spotDef.level === 1 && robot.pos.y >= 0.80) {
              robot.pathWaypoints = findPath('l2', robot.pos.x, robot.pos.z, 0.0, sign * 1.25, team, true);
              const done = this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? 0 : Math.PI);
              if (done) {
                physics.startBRClimb(robot, 'L2_DOWN');
                robot.aiState = 'DESCEND_L2';
              }
              return;
            }
            const pose = getSpotApproachPose(targetSpot, team);
            robot.pathWaypoints = findPath(
              spotDef.level === 2 ? 'l2' : 'l1',
              robot.pos.x,
              robot.pos.z,
              pose.x,
              pose.z,
              team,
              spotDef.level === 2
            );
            robot.aiState = 'NAVIGATE_SPOT';
            return;
          }
        }

        // If on L2 and empty-handed -> check if we need to descend for TA pickup
        const mission = this.chooseBRMission(team, physics, rules);
        if (mission.type === 'flip' && mission.spotId && mission.flipSkyId) {
          m.targetSpotId = mission.spotId;
          m.targetFlipId = mission.flipSkyId;
          const sp = getSpotDef(mission.spotId);
          if (sp.level === 2 && robot.pos.y < 0.80) {
            if (robot.pathWaypoints.length === 0) robot.pathWaypoints = findPath('l1', robot.pos.x, robot.pos.z, 0.0, sign * 2.02, team);
            const done = this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? Math.PI : 0);
            if (done) { physics.startBRClimb(robot, 'L2_UP'); robot.aiState = 'CLIMB_L2'; }
            robot.missionLabel = `Climbing L2 to flip ${mission.spotId}`;
            return;
          }
          if (sp.level === 1 && robot.pos.y >= 0.80) {
            if (robot.pathWaypoints.length === 0) robot.pathWaypoints = findPath('l2', robot.pos.x, robot.pos.z, 0.0, sign * 1.25, team, true);
            const done = this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? 0 : Math.PI);
            if (done) { physics.startBRClimb(robot, 'L2_DOWN'); robot.aiState = 'DESCEND_L2'; }
            return;
          }
          const pose = getSpotApproachPose(mission.spotId, team);
          robot.pathWaypoints = findPath(sp.level === 2 ? 'l2' : 'l1', robot.pos.x, robot.pos.z, pose.x, pose.z, team, sp.level === 2);
          robot.aiState = 'NAVIGATE_SPOT';
          robot.missionLabel = `Heading to flip Sky Block at ${mission.spotId}`;
          return;
        }

        // Need to pick up from Transfer Area -> descend to L1 first if on L2
        if (robot.pos.y >= 0.80 && (mission.type === 'mustika' || mission.type === 'place')) {
          if (robot.pathWaypoints.length === 0) robot.pathWaypoints = findPath('l2', robot.pos.x, robot.pos.z, 0.0, sign * 1.25, team, true);
          const done = this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? 0 : Math.PI);
          if (done) { physics.startBRClimb(robot, 'L2_DOWN'); robot.aiState = 'DESCEND_L2'; }
          robot.missionLabel = 'Descending L2 to fetch TA cargo';
          return;
        }

        // Approach L1 doorway facing Transfer Area (-1.30, ±2.52)
        const doorX = -1.30;
        const doorZ = sign * 2.52;
        if (robot.pos.y < 0.80 && Math.hypot(robot.pos.x - doorX, robot.pos.z - doorZ) > 0.25) {
          // If still standing on Transfer Area (|z| > 3.0), drive straight north/south through doorway first
          if (Math.abs(robot.pos.z) > 2.95) {
            physics.driveRobot(robot, -1.30, sign * 2.48, SPEED_BR, dt, sign < 0 ? Math.PI : 0);
          } else {
            if (robot.pathWaypoints.length === 0) {
              robot.pathWaypoints = findPath('l1', robot.pos.x, robot.pos.z, doorX, doorZ, team);
            }
            this.followPath(robot, SPEED_BR, dt, physics, sign < 0 ? 0 : Math.PI);
          }
        } else {
          physics.stopRobot(robot);
        }

        if (mission.type === 'mustika' || mission.type === 'place') {
          m.targetSpotId = mission.spotId ?? null;
          m.targetFlipId = null;
          const taObjs = this.objectsInTA(team, physics);
          const pick =
            mission.type === 'mustika'
              ? taObjs.find((o) => o.kind === 'mustika')
              : taObjs.find((o) => o.kind === mission.needed) ?? taObjs[0];
          if (pick) {
            m.targetPickupId = pick.id;
            robot.targetObjId = pick.id;
            robot.aiState = 'PICKUP_TA';
            m.actionTimer = 0.42;
            robot.missionLabel = `Picking ${pick.kind.toUpperCase()} from Transfer Area`;
          }
        } else {
          robot.missionLabel = 'Waiting for TR delivery in TA';
        }
        break;
      }

      case 'PICKUP_TA': {
        const obj = m.targetPickupId ? physics.getObject(m.targetPickupId) : undefined;
        if (!obj || obj.heldBy !== null || obj.outOfBounds) {
          robot.aiState = 'WAIT_TRANSFER';
          return;
        }
        // Drive cleanly through the open barrier doorway facing TA
        physics.driveRobot(robot, -1.30, sign * 2.86, 0.9, dt, sign < 0 ? 0 : Math.PI);
        mech.gripperExtend += (0.46 - mech.gripperExtend) * Math.min(1, dt * 8);
        mech.gripperJaw = Math.max(obj.kind === 'earth' ? 0.175 : 0.105, mech.gripperJaw - dt * 0.4);
        m.actionTimer -= dt;
        if (m.actionTimer <= 0) {
          const ok = physics.attachObject(robot, obj);
          if (ok) {
            robot.pathWaypoints = [];
            robot.missionLabel = `Picked ${obj.kind.toUpperCase()} from TA`;
          }
          m.targetPickupId = null;
          robot.aiState = 'WAIT_TRANSFER';
        }
        break;
      }

      case 'NAVIGATE_SPOT': {
        if (!m.targetSpotId) {
          robot.aiState = 'WAIT_TRANSFER';
          return;
        }
        const pose = getSpotApproachPose(m.targetSpotId, team);
        robot.missionLabel = `${m.targetFlipId ? 'Flipping Sky' : 'Building'} → ${m.targetSpotId}`;
        const done = this.followPath(robot, SPEED_BR, dt, physics, pose.yaw);
        if (done) {
          robot.aiState = m.targetFlipId ? 'FLIP_SKY' : 'ALIGN_SPOT';
          m.actionTimer = 0.28;
        }
        break;
      }

      case 'ALIGN_SPOT': {
        if (!m.targetSpotId) {
          robot.aiState = 'WAIT_TRANSFER';
          return;
        }
        const pose = getSpotApproachPose(m.targetSpotId, team);
        physics.driveRobot(robot, pose.x, pose.z, 0.35, dt, pose.yaw);
        m.actionTimer -= dt;
        if (m.actionTimer <= 0) {
          robot.aiState = 'PLACE_BLOCK';
          m.actionTimer = 0.42;
        }
        break;
      }

      case 'PLACE_BLOCK': {
        physics.stopRobot(robot);
        if (!m.targetSpotId || robot.heldIds.length === 0) {
          robot.aiState = 'WAIT_TRANSFER';
          return;
        }
        const spot = getSpotDef(m.targetSpotId);
        const obj = physics.getObject(robot.heldIds[0]);
        if (!obj) {
          robot.aiState = 'WAIT_TRANSFER';
          return;
        }
        // Legal check §3.5.4: Sky block on L2 requires BR to be on L2!
        if (obj.kind === 'sky' && spot.level === 2 && robot.pos.y < 0.80) {
          robot.aiState = 'WAIT_TRANSFER';
          return;
        }

        const ev = rules.towers.find((t) => t.spotId === spot.id);
        let stackY = spot.y + FIELD.EARTH_SIZE * 0.5 + 0.025;
        if (obj.kind === 'earth' && ev?.earth1Id) {
          stackY = spot.y + FIELD.EARTH_SIZE * 1.5 + 0.025;
        } else if (obj.kind === 'sky') {
          stackY = spot.y + FIELD.EARTH_SIZE * 2 + FIELD.SKY_SIZE * 0.5 + 0.025;
        }

        mech.gripperExtend += (0.42 - mech.gripperExtend) * Math.min(1, dt * 8);
        mech.gripperLift += (Math.max(0.05, stackY - (robot.pos.y + 0.18)) - mech.gripperLift) * Math.min(1, dt * 8);
        mech.gripperJaw = Math.min(0.22, mech.gripperJaw + dt * 0.35);
        m.actionTimer -= dt;
        if (m.actionTimer <= 0) {
          const dropPos = { x: spot.x, y: stackY, z: spot.z };
          const dropQuat = obj.kind === 'sky' ? PhysicsWorld.teamUpQuat(team, robot.yaw) : undefined;
          physics.releaseObject(robot, obj, dropPos, dropQuat);
          robot.missionLabel = `Placed ${obj.kind.toUpperCase()} at ${spot.id}`;
          robot.aiState = 'VERIFY_TOWER';
          m.actionTimer = 0.25;
        }
        break;
      }

      case 'VERIFY_TOWER': {
        physics.stopRobot(robot);
        m.actionTimer -= dt;
        if (m.actionTimer <= 0) {
          m.targetSpotId = null;
          robot.targetSpot = null;
          robot.aiState = 'WAIT_TRANSFER';
        }
        break;
      }

      case 'FLIP_SKY': {
        physics.stopRobot(robot);
        const sky = m.targetFlipId ? physics.getObject(m.targetFlipId) : undefined;
        mech.gripperExtend += (0.42 - mech.gripperExtend) * Math.min(1, dt * 8);
        mech.gripperLift += (0.68 - mech.gripperLift) * Math.min(1, dt * 8);
        mech.wristFlipAngle += (Math.PI - mech.wristFlipAngle) * Math.min(1, dt * 8);
        m.actionTimer -= dt;
        if (m.actionTimer <= 0) {
          if (sky && sky.heldBy === null && !sky.outOfBounds) {
            physics.flipSkyBlockInPlace(robot, sky);
            robot.missionLabel = `Flipped Sky Block at ${m.targetSpotId}!`;
          }
          m.targetFlipId = null;
          m.targetSpotId = null;
          mech.wristFlipAngle = 0;
          robot.aiState = 'WAIT_TRANSFER';
        }
        break;
      }

      case 'NAVIGATE_PILLAR': {
        robot.missionLabel = 'Approaching Central Pillar (L2)';
        const dx = 0 - robot.pos.x;
        const dz = 0 - robot.pos.z;
        const yawPillar = Math.atan2(-dx, -dz);
        const done = this.followPath(robot, SPEED_BR * 0.85, dt, physics, yawPillar);
        if (done) {
          robot.aiState = 'ENSHRINE_MUSTIKA';
          m.actionTimer = 0.65;
        }
        break;
      }

      case 'ENSHRINE_MUSTIKA': {
        physics.stopRobot(robot);
        mech.gripperExtend += (0.42 - mech.gripperExtend) * Math.min(1, dt * 6);
        mech.gripperLift += (0.86 - mech.gripperLift) * Math.min(1, dt * 6);
        m.actionTimer -= dt;
        robot.missionLabel = 'Enshrining Mustika on Central Pillar!';
        if (m.actionTimer <= 0) {
          const mustika = physics.getObject('mustika');
          if (mustika && mustika.heldBy === robot.id) {
            const seat = getCentralCupSeatPos();
            physics.releaseObject(robot, mustika, { x: seat.x, y: seat.y + 0.05, z: seat.z });
          }
          robot.aiState = 'WAIT_TRANSFER';
        }
        break;
      }

      default:
        robot.aiState = 'WAIT_TRANSFER';
        break;
    }
  }

  private findSpotForHeldBlock(
    team: TeamId,
    kind: 'earth' | 'sky' | 'mustika',
    rules: RuleEngine
  ): BuildingSpotId | null {
    const order = getSpotOrderForTeam(team, this.strategies[team]);
    if (kind === 'earth') {
      // Prefer partially filled spots first to finish towers faster!
      const partial = order.find((id) => {
        const ev = rules.towers.find((t) => t.spotId === id);
        return ev && !!ev.earth1Id && !ev.earth2Id;
      });
      if (partial) return partial;
      const empty = order.find((id) => {
        const ev = rules.towers.find((t) => t.spotId === id);
        return ev && !ev.earth1Id;
      });
      return empty ?? null;
    }
    if (kind === 'sky') {
      const ready = order.find((id) => {
        const ev = rules.towers.find((t) => t.spotId === id);
        return ev && !!ev.earth1Id && !!ev.earth2Id && !ev.skyId;
      });
      if (ready) return ready;
      // Fallback: wait on any incomplete spot
      return order[0];
    }
    return null;
  }
}
