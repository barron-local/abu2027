import {
  BUILDING_SPOTS,
  FIELD,
  getCentralCupSeatPos,
  getMustikaInitialPos,
  getZoneAt,
  isInsideRect,
  isSharedZone,
  ZONES,
} from './fieldSpec.ts';
import type {
  GameObjectState,
  Quat,
  RobotId,
  RobotState,
  SimEvent,
  TeamId,
  TeamScoreBreakdown,
  TowerEvaluation,
  ViolationRecord,
  WinnerInfo,
} from './types.ts';

function emptyBreakdown(): TeamScoreBreakdown {
  return {
    transferBlocks: 0,
    transferPoints: 0,
    l1Earth1: 0,
    l1Earth2: 0,
    l1Sky: 0,
    l2Earth1: 0,
    l2Earth2: 0,
    l2Sky: 0,
    towerPoints: 0,
    mustikaPoints: 0,
    totalPoints: 0,
    completeTowers: 0,
    sharedCompleteTowers: 0,
    skyColorUpCount: 0,
    blocksOnL2: 0,
    blocksOnL1: 0,
    mandateAchieved: false,
    mandateTime: null,
    mustikaEnshrined: false,
    disqualified: false,
    dqReason: null,
    retryCount: 0,
    violationCount: 0,
  };
}

/**
 * Computes which color face of a Sky Block points closest to world +Y.
 * Local face convention: +Y local = Red face, -Y local = Blue face, sides = neutral.
 */
export function getSkyBlockUpColor(q: Quat): TeamId | 'neutral' {
  // World Y component of local +Y axis rotated by quaternion (x,y,z,w):
  // R_yy = 1 - 2(x^2 + z^2)
  const localYDotUp = 1 - 2 * (q.x * q.x + q.z * q.z);
  if (localYDotUp > 0.65) return 'red';
  if (localYDotUp < -0.65) return 'blue';
  return 'neutral';
}

export class RuleEngine {
  public red: TeamScoreBreakdown = emptyBreakdown();
  public blue: TeamScoreBreakdown = emptyBreakdown();
  public towers: TowerEvaluation[] = [];
  public events: SimEvent[] = [];
  public violations: ViolationRecord[] = [];
  public mustikaEnshrinedBy: TeamId | null = null;
  public mustikaOnPillar = true;

  private nextEventId = 1;
  private nextViolationId = 1;
  private transferAwarded = new Set<string>();
  private lastTowerCompleteOwner = new Map<string, TeamId | null>();
  private lastViolationTime = new Map<string, number>();

  public rulePreset: 'abu_v11' | 'mini_abu' = 'abu_v11';

  public reset(): void {
    this.red = emptyBreakdown();
    this.blue = emptyBreakdown();
    this.towers = BUILDING_SPOTS.map((s) => ({
      spotId: s.id,
      level: s.level,
      isShared: s.isShared,
      earth1Id: null,
      earth1Owner: null,
      earth2Id: null,
      earth2Owner: null,
      skyId: null,
      skyColorUp: null,
      complete: false,
      completeOwner: null,
      redPoints: 0,
      bluePoints: 0,
    }));
    this.events = [];
    this.violations = [];
    this.mustikaEnshrinedBy = null;
    this.mustikaOnPillar = true;
    this.transferAwarded.clear();
    this.lastTowerCompleteOwner.clear();
    this.lastViolationTime.clear();
  }

  public addEvent(
    time: number,
    team: TeamId | 'system',
    kind: SimEvent['kind'],
    message: string
  ): void {
    this.events.unshift({ id: this.nextEventId++, time, team, kind, message });
    if (this.events.length > 140) this.events.length = 140;
  }

  public addViolation(
    time: number,
    robot: RobotState,
    rule: string,
    severity: ViolationRecord['severity'],
    message: string,
    cooldown = 3.0
  ): boolean {
    const key = `${robot.id}:${rule}`;
    const prev = this.lastViolationTime.get(key) ?? -999;
    if (time - prev < cooldown) return false;
    this.lastViolationTime.set(key, time);

    this.violations.unshift({
      id: this.nextViolationId++,
      time,
      team: robot.team,
      robotId: robot.id,
      rule,
      severity,
      message,
    });
    if (this.violations.length > 80) this.violations.length = 80;

    const tb = this.teamOf(robot.team);
    tb.violationCount++;
    if (severity === 'dq') {
      tb.disqualified = true;
      tb.dqReason = `${rule}: ${message}`;
      this.addEvent(time, robot.team, 'retry', `DQ ${robot.id} (${rule}): ${message}`);
    } else if (severity === 'retry') {
      this.addEvent(time, robot.team, 'retry', `Violation ${robot.id} (${rule}) → Forced Retry`);
    }
    return true;
  }

  private teamOf(t: TeamId): TeamScoreBreakdown {
    return t === 'red' ? this.red : this.blue;
  }

  /**
   * Credit a legal TR -> TA drop (+5 pts, §8.1.b, honoring §3.4.5: TR must not be touching Ground).
   */
  public recordTransferRelease(
    time: number,
    team: TeamId,
    obj: GameObjectState,
    robot: RobotState
  ): void {
    if (obj.kind === 'mustika') return; // Mustika has 0 transfer pts
    if (this.transferAwarded.has(obj.id)) return;
    const ta = ZONES[team].ta;
    const inTA = isInsideRect(obj.pos.x, obj.pos.z, ta, 0.08) && obj.pos.y >= 0.55;
    if (!inTA) return;

    // §3.4.5 check: TR must be off Ground Area when placing in TA
    if (robot.role === 'TR' && robot.pos.y < 0.12) {
      this.addViolation(
        time,
        robot,
        '§3.4.5',
        'warning',
        'TR attempted TA placement while touching Ground Area'
      );
      return;
    }

    this.transferAwarded.add(obj.id);
    obj.transferCreditedTo = team;
    const tb = this.teamOf(team);
    tb.transferBlocks++;
    tb.transferPoints = tb.transferBlocks * 5;
    this.addEvent(
      time,
      team,
      'transfer',
      `${team.toUpperCase()} TR delivered ${obj.kind.toUpperCase()} to Transfer Area (+5)`
    );
  }

  /**
   * Evaluates every official rule, zone check, tower stack, Sanctuary Mandate,
   * Mustika enshrinement, and live score from ACTUAL rigid-body positions/quaternions.
   */
  public evaluate(
    time: number,
    robots: RobotState[],
    objects: GameObjectState[],
    isFinalTally: boolean,
    onForceRetry?: (robot: RobotState, reason: string) => void
  ): void {
    // 1. Reset mutable score fields (keep transferBlocks, mandateAchieved, dq, retryCount, violationCount)
    for (const tb of [this.red, this.blue]) {
      tb.l1Earth1 = 0;
      tb.l1Earth2 = 0;
      tb.l1Sky = 0;
      tb.l2Earth1 = 0;
      tb.l2Earth2 = 0;
      tb.l2Sky = 0;
      tb.towerPoints = 0;
      tb.mustikaPoints = 0;
      tb.completeTowers = 0;
      tb.sharedCompleteTowers = 0;
      tb.skyColorUpCount = 0;
      tb.blocksOnL2 = 0;
      tb.blocksOnL1 = 0;
      tb.mustikaEnshrined = false;
    }

    // 2. Update skyTopColor & ground zone status for all objects
    for (const obj of objects) {
      if (obj.kind === 'sky') {
        obj.skyTopColor = getSkyBlockUpColor(obj.quat);
      }
      obj.placedOnSpot = null;
    }

    // 3. Evaluate all 10 Building Spots using ACTUAL physics positions
    const newTowers: TowerEvaluation[] = [];
    for (const spot of BUILDING_SPOTS) {
      const ev: TowerEvaluation = {
        spotId: spot.id,
        level: spot.level,
        isShared: spot.isShared,
        earth1Id: null,
        earth1Owner: null,
        earth2Id: null,
        earth2Owner: null,
        skyId: null,
        skyColorUp: null,
        complete: false,
        completeOwner: null,
        redPoints: 0,
        bluePoints: 0,
      };

      const spotBaseY = spot.y;
      const nearbyEarth = objects.filter((o) => {
        if (o.kind !== 'earth' || o.outOfBounds) return false;
        if (o.heldBy !== null) return false; // §8.6.1 held objects score 0
        if (isFinalTally && Math.hypot(o.linvel.x, o.linvel.y, o.linvel.z) > 0.35) return false;
        const dXZ = Math.hypot(o.pos.x - spot.x, o.pos.z - spot.z);
        return dXZ <= FIELD.SPOT_TOLERANCE && o.pos.y >= spotBaseY + 0.08 && o.pos.y <= spotBaseY + 0.85;
      });
      nearbyEarth.sort((a, b) => a.pos.y - b.pos.y);

      const earth1 = nearbyEarth.find((o) => Math.abs(o.pos.y - (spotBaseY + FIELD.EARTH_SIZE * 0.5)) < 0.14) ?? null;
      const earth2 = earth1
        ? nearbyEarth.find(
            (o) =>
              o.id !== earth1.id &&
              Math.abs(o.pos.y - (spotBaseY + FIELD.EARTH_SIZE * 1.5)) < 0.16 &&
              Math.hypot(o.pos.x - earth1.pos.x, o.pos.z - earth1.pos.z) < 0.24
          ) ?? null
        : null;

      if (earth1) {
        const owner = earth1.lockedOwner ?? earth1.team ?? (earth1.lastTouchedBy?.startsWith('red') ? 'red' : 'blue');
        earth1.lockedOwner = owner;
        earth1.placedOnSpot = spot.id;
        ev.earth1Id = earth1.id;
        ev.earth1Owner = owner;
        const pts = spot.level === 2 ? 20 : 10;
        const tb = this.teamOf(owner);
        if (spot.level === 2) { tb.l2Earth1 += pts; tb.blocksOnL2++; }
        else { tb.l1Earth1 += pts; tb.blocksOnL1++; }
        if (owner === 'red') ev.redPoints += pts; else ev.bluePoints += pts;
      }

      if (earth2 && earth1) {
        const owner = earth2.lockedOwner ?? earth2.team ?? (earth2.lastTouchedBy?.startsWith('red') ? 'red' : 'blue');
        earth2.lockedOwner = owner;
        earth2.placedOnSpot = spot.id;
        ev.earth2Id = earth2.id;
        ev.earth2Owner = owner;
        const pts = spot.level === 2 ? 40 : 20;
        const tb = this.teamOf(owner);
        if (spot.level === 2) { tb.l2Earth2 += pts; tb.blocksOnL2++; }
        else { tb.l1Earth2 += pts; tb.blocksOnL1++; }
        if (owner === 'red') ev.redPoints += pts; else ev.bluePoints += pts;
      }

      // Sky Block only valid on top of Earth 1 + Earth 2!
      if (earth1 && earth2) {
        const expectedSkyY = spotBaseY + FIELD.EARTH_SIZE * 2 + FIELD.SKY_SIZE * 0.5;
        const sky = objects.find((o) => {
          if (o.kind !== 'sky' || o.outOfBounds || o.heldBy !== null) return false;
          if (Math.abs(o.pos.y - expectedSkyY) > 0.16) return false;
          return Math.hypot(o.pos.x - earth2.pos.x, o.pos.z - earth2.pos.z) < 0.24;
        }) ?? null;

        if (sky) {
          sky.placedOnSpot = spot.id;
          ev.skyId = sky.id;
          const up = sky.skyTopColor ?? 'neutral';
          ev.skyColorUp = up;
          if (up === 'red' || up === 'blue') {
            ev.complete = true;
            ev.completeOwner = up;
            const pts = spot.level === 2 ? 80 : 40;
            const tb = this.teamOf(up);
            tb.completeTowers++;
            if (spot.isShared) tb.sharedCompleteTowers++;
            tb.skyColorUpCount++;
            if (spot.level === 2) { tb.l2Sky += pts; tb.blocksOnL2++; }
            else { tb.l1Sky += pts; tb.blocksOnL1++; }
            if (up === 'red') ev.redPoints += pts; else ev.bluePoints += pts;
          }
        }
      }

      // Log new Complete Tower or Sky Block flip!
      const prevOwner = this.lastTowerCompleteOwner.get(spot.id) ?? null;
      if (ev.complete && ev.completeOwner !== prevOwner) {
        if (prevOwner === null) {
          this.addEvent(
            time,
            ev.completeOwner!,
            'tower',
            `${ev.completeOwner!.toUpperCase()} completed Tower at ${spot.id} (L${spot.level} +${spot.level === 2 ? 140 : 70} max)`
          );
        } else {
          this.addEvent(
            time,
            ev.completeOwner!,
            'flip',
            `${ev.completeOwner!.toUpperCase()} flipped Sky Block & stole Tower ${spot.id}!`
          );
        }
      }
      this.lastTowerCompleteOwner.set(spot.id, ev.complete ? ev.completeOwner : null);
      newTowers.push(ev);
    }
    this.towers = newTowers;

    // 4. Sanctuary Mandate check: ABU v1.1 (>=2 total, >=1 shared) vs Mini ABU (>=3 total, >=2 shared)
    const reqTotal = this.rulePreset === 'mini_abu' ? 3 : 2;
    const reqShared = this.rulePreset === 'mini_abu' ? 2 : 1;
    for (const team of ['red', 'blue'] as const) {
      const tb = this.teamOf(team);
      if (!tb.mandateAchieved && tb.completeTowers >= reqTotal && tb.sharedCompleteTowers >= reqShared) {
        tb.mandateAchieved = true;
        tb.mandateTime = time;
        this.addEvent(
          time,
          team,
          'mandate',
          `${team.toUpperCase()} unlocked SANCTUARY MANDATE! (${tb.completeTowers} towers, ${tb.sharedCompleteTowers} shared)`
        );
      }
    }

    // 5. Mustika state & Central Pillar enshrinement (+250 pts)
    const mustika = objects.find((o) => o.kind === 'mustika');
    if (mustika) {
      const mStart = getMustikaInitialPos();
      const cCup = getCentralCupSeatPos();
      this.mustikaOnPillar =
        mustika.heldBy === null &&
        Math.hypot(mustika.pos.x - mStart.x, mustika.pos.z - mStart.z) < 0.14 &&
        Math.abs(mustika.pos.y - mStart.y) < 0.12;

      const inCentralCup =
        mustika.heldBy === null &&
        Math.hypot(mustika.pos.x - cCup.x, mustika.pos.z - cCup.z) < 0.14 &&
        mustika.pos.y >= FIELD.L2_Y + FIELD.CENTRAL_PILLAR_H - 0.12 &&
        mustika.pos.y <= FIELD.L2_Y + FIELD.CENTRAL_PILLAR_H + 0.16;

      if (inCentralCup && !mustika.outOfBounds) {
        const placerTeam: TeamId | null = this.mustikaEnshrinedBy
          ?? (mustika.lastTouchedBy?.startsWith('red') ? 'red' : mustika.lastTouchedBy?.startsWith('blue') ? 'blue' : null);
        if (placerTeam && this.teamOf(placerTeam).mandateAchieved) {
          if (this.mustikaEnshrinedBy !== placerTeam) {
            this.mustikaEnshrinedBy = placerTeam;
            this.addEvent(
              time,
              placerTeam,
              'mustika',
              `${placerTeam.toUpperCase()} ENSHRINED THE MUSTIKA on Central Pillar! (+250 pts)`
            );
          }
          this.teamOf(placerTeam).mustikaEnshrined = true;
          this.teamOf(placerTeam).mustikaPoints = 250;
        }
      }
    }

    // 6. Sum total scores
    for (const tb of [this.red, this.blue]) {
      tb.towerPoints = tb.l1Earth1 + tb.l1Earth2 + tb.l1Sky + tb.l2Earth1 + tb.l2Earth2 + tb.l2Sky;
      tb.totalPoints = tb.disqualified ? 0 : tb.transferPoints + tb.towerPoints + tb.mustikaPoints;
    }

    // 7. Zone & Rule Violation Monitoring (§6)
    if (!isFinalTally) {
      for (const r of robots) {
        if (r.aiState === 'RETRY' || r.retryTimer > 0) continue;
        const z = getZoneAt(r.pos.x, r.pos.y, r.pos.z);

        // §6.2.1 TR cannot enter L1 outside TA or enter L2
        if (r.role === 'TR') {
          const illegalTR =
            z === 'L1_RED' ||
            z === 'L1_BLUE' ||
            z === 'L1_RETRY_RED' ||
            z === 'L1_RETRY_BLUE' ||
            z === 'L1_SHARED_W' ||
            z === 'L1_SHARED_E' ||
            z === 'L2_SHARED' ||
            z === 'STAIRS_L2_RED' ||
            z === 'STAIRS_L2_BLUE';
          if (illegalTR) {
            if (this.addViolation(time, r, '§6.2.1', 'retry', `${r.id} entered prohibited zone ${z}`)) {
              onForceRetry?.(r, 'Zone violation §6.2.1');
            }
          }
        }

        // §6.2.2 Crossing into opponent exclusive half outside shared zones
        if (!isSharedZone(z) && z !== 'OUT_OF_BOUNDS') {
          const inOpp =
            (r.team === 'red' && (z === 'GROUND_BLUE' || z === 'L1_BLUE' || z === 'TA_BLUE' || z === 'STORAGE_BLUE' || z === 'RAMP_BLUE' || z === 'STAIRS_L1_BLUE')) ||
            (r.team === 'blue' && (z === 'GROUND_RED' || z === 'L1_RED' || z === 'TA_RED' || z === 'STORAGE_RED' || z === 'RAMP_RED' || z === 'STAIRS_L1_RED'));
          if (inOpp) {
            if (this.addViolation(time, r, '§6.2.2', 'retry', `${r.id} crossed into opponent exclusive zone ${z}`)) {
              onForceRetry?.(r, 'Opponent zone §6.2.2');
            }
          }
        }

        // §4.4.2 Carry limits
        if (r.heldIds.length > r.maxCarry) {
          this.addViolation(time, r, '§4.4.2', 'warning', `${r.id} exceeds carry limit (${r.heldIds.length}/${r.maxCarry})`);
        }
      }
    }
  }

  public computeWinner(): WinnerInfo {
    if (this.red.disqualified && !this.blue.disqualified) {
      return { winner: 'blue', reason: 'Red team disqualified', tieBreakerUsed: 'DQ' };
    }
    if (this.blue.disqualified && !this.red.disqualified) {
      return { winner: 'red', reason: 'Blue team disqualified', tieBreakerUsed: 'DQ' };
    }
    if (this.red.totalPoints !== this.blue.totalPoints) {
      const w = this.red.totalPoints > this.blue.totalPoints ? 'red' : 'blue';
      return {
        winner: w,
        reason: `${w.toUpperCase()} wins ${Math.max(this.red.totalPoints, this.blue.totalPoints)} – ${Math.min(this.red.totalPoints, this.blue.totalPoints)}`,
        tieBreakerUsed: null,
      };
    }
    // §9.3 Tie-breaker order (v1.1)
    if (this.red.mustikaEnshrined !== this.blue.mustikaEnshrined) {
      const w = this.red.mustikaEnshrined ? 'red' : 'blue';
      return { winner: w, reason: `Tie broken by Mustika enshrinement`, tieBreakerUsed: '§9.3.1 Mustika' };
    }
    if (this.red.skyColorUpCount !== this.blue.skyColorUpCount) {
      const w = this.red.skyColorUpCount > this.blue.skyColorUpCount ? 'red' : 'blue';
      return { winner: w, reason: `Tie broken by Sky Blocks color-up (${this.red.skyColorUpCount} vs ${this.blue.skyColorUpCount})`, tieBreakerUsed: '§9.3.2 Sky Blocks' };
    }
    if (this.red.blocksOnL2 !== this.blue.blocksOnL2) {
      const w = this.red.blocksOnL2 > this.blue.blocksOnL2 ? 'red' : 'blue';
      return { winner: w, reason: `Tie broken by blocks on L2 (${this.red.blocksOnL2} vs ${this.blue.blocksOnL2})`, tieBreakerUsed: '§9.3.3 L2 Blocks' };
    }
    if (this.red.blocksOnL1 !== this.blue.blocksOnL1) {
      const w = this.red.blocksOnL1 > this.blue.blocksOnL1 ? 'red' : 'blue';
      return { winner: w, reason: `Tie broken by blocks on L1 (${this.red.blocksOnL1} vs ${this.blue.blocksOnL1})`, tieBreakerUsed: '§9.3.4 L1 Blocks' };
    }
    return { winner: 'draw', reason: 'Exact tie on points and all tie-breakers', tieBreakerUsed: '§9.3.5 Draw' };
  }
}
