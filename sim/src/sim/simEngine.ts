import { MatchAI } from './ai.ts';
import { FIELD } from './fieldSpec.ts';
import { ensureRapier, PhysicsWorld } from './physicsWorld.ts';
import { RuleEngine } from './ruleEngine.ts';
import type {
  GameObjectState,
  MatchPhase,
  MatchSnapshot,
  RobotState,
  RulePreset,
  StrategyId,
  WinnerInfo,
} from './types.ts';

const FIXED_DT = 1 / 60;

/**
 * Master Headless Match Controller.
 * Completely decoupled from React/Three.js so it can run identically in browser R3F
 * or headless Node.js automated verification tests.
 */
export class SimEngine {
  public physics = new PhysicsWorld();
  public rules = new RuleEngine();
  public ai = new MatchAI();

  public phase: MatchPhase = 'READY';
  public rulePreset: RulePreset = 'abu_v11';
  public matchTime = 0;
  public speed = 1;
  public winner: WinnerInfo | null = null;
  public lastStepMs = 0;

  private accumulator = 0;
  private initialized = false;
  private lastRuleEval = -1;

  public async init(): Promise<void> {
    if (this.initialized) return;
    await ensureRapier();
    this.initialized = true;
    this.resetMatch();
  }

  public resetMatch(strategies?: { red: StrategyId; blue: StrategyId }, rulePreset?: RulePreset): void {
    if (rulePreset) this.rulePreset = rulePreset;
    this.physics.rulePreset = this.rulePreset;
    this.rules.rulePreset = this.rulePreset;
    this.matchTime = 0;
    this.accumulator = 0;
    this.winner = null;
    this.lastRuleEval = -1;
    this.phase = 'READY';
    this.physics.reset();
    this.rules.reset();
    this.ai.reset(strategies);
    this.rules.evaluate(0, this.physics.robots, this.physics.objects, false);
    const label = this.rulePreset === 'mini_abu'
      ? 'Mini ABU 2027 (Max 1 block/robot, Mandate 3 towers/2 shared)'
      : 'ABU Robocon 2027 v1.1 (TR 3 / BR 2 blocks, Mandate 2 towers/1 shared)';
    this.rules.addEvent(0, 'system', 'match', `Match ready — ${label}`);
  }

  public setRulePreset(preset: RulePreset): void {
    if (this.rulePreset === preset) return;
    this.resetMatch(this.ai.strategies, preset);
  }

  public startMatch(): void {
    if (this.phase === 'FINISHED') {
      this.resetMatch();
    }
    if (this.phase === 'READY') {
      this.rules.addEvent(this.matchTime, 'system', 'match', 'MATCH START! 3:00 on the clock');
    }
    this.phase = 'RUNNING';
  }

  public pause(): void {
    if (this.phase === 'RUNNING') this.phase = 'PAUSED';
  }

  public resume(): void {
    if (this.phase === 'PAUSED') this.phase = 'RUNNING';
  }

  public restart(): void {
    this.resetMatch(this.ai.strategies);
    this.startMatch();
  }

  public setSpeed(spd: number): void {
    this.speed = Math.max(0.25, Math.min(4, spd));
  }

  public setStrategies(red: StrategyId, blue: StrategyId): void {
    this.ai.setStrategies(red, blue);
  }

  /**
   * Advances simulation according to frame elapsed seconds & playback speed using
   * deterministic fixed 60 Hz physics substeps.
   */
  public tickFrame(frameDt: number): void {
    if (this.phase !== 'RUNNING') return;
    const clampedDt = Math.min(0.05, Math.max(0, frameDt));
    this.accumulator += clampedDt * this.speed;

    // Cap substeps per frame to avoid spiral of death at 4x speed
    let steps = 0;
    const maxSteps = 12;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;

    while (this.accumulator >= FIXED_DT && steps < maxSteps && this.phase === 'RUNNING') {
      this.stepFixed(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }

    if (steps > 0 && typeof performance !== 'undefined') {
      this.lastStepMs = (performance.now() - t0) / steps;
    }
  }

  /**
   * Advances exactly one fixed timestep (used directly by headless tests too).
   */
  public stepFixed(dt = FIXED_DT): void {
    if (this.phase !== 'RUNNING') return;

    this.matchTime += dt;
    this.ai.update(this.matchTime, dt, this.physics, this.rules);
    this.physics.step(dt);

    // Evaluate Rule Engine ~10 Hz (and exact final frame)
    if (this.matchTime - this.lastRuleEval >= 0.1 || this.matchTime >= FIELD.MATCH_DURATION) {
      this.lastRuleEval = this.matchTime;
      const isFinal = this.matchTime >= FIELD.MATCH_DURATION;
      this.rules.evaluate(
        Math.min(this.matchTime, FIELD.MATCH_DURATION),
        this.physics.robots,
        this.physics.objects,
        isFinal,
        (robot, reason) => {
          robot.aiState = 'RETRY';
          robot.retryTimer = 2.0;
          robot.retryCount++;
          robot.missionLabel = `Forced Retry: ${reason}`;
          if (robot.team === 'red') this.rules.red.retryCount++;
          else this.rules.blue.retryCount++;
          this.physics.teleportRobotToRetry(robot);
        }
      );
    }

    if (this.matchTime >= FIELD.MATCH_DURATION) {
      this.matchTime = FIELD.MATCH_DURATION;
      this.phase = 'FINISHED';
      this.winner = this.rules.computeWinner();
      this.rules.addEvent(
        FIELD.MATCH_DURATION,
        this.winner.winner === 'draw' ? 'system' : this.winner.winner,
        'match',
        `FULL TIME! ${this.winner.reason}`
      );
    }
  }

  public getRobots(): RobotState[] {
    return this.physics.robots;
  }

  public getObjects(): GameObjectState[] {
    return this.physics.objects;
  }

  public getSnapshot(): MatchSnapshot {
    const mustika = this.physics.getObject('mustika');
    const earthRedRemaining = this.physics.objects.filter(
      (o) => o.kind === 'earth' && o.team === 'red' && !o.outOfBounds && o.placedOnSpot === null && o.transferCreditedTo === null && o.heldBy === null
    ).length;
    const earthBlueRemaining = this.physics.objects.filter(
      (o) => o.kind === 'earth' && o.team === 'blue' && !o.outOfBounds && o.placedOnSpot === null && o.transferCreditedTo === null && o.heldBy === null
    ).length;
    const skyOnGround = this.physics.objects.filter(
      (o) => o.kind === 'sky' && !o.outOfBounds && o.pos.y < 0.35 && o.heldBy === null
    ).length;

    return {
      phase: this.phase,
      time: this.matchTime,
      duration: FIELD.MATCH_DURATION,
      speed: this.speed,
      red: { ...this.rules.red },
      blue: { ...this.rules.blue },
      towers: this.rules.towers.map((t) => ({ ...t })),
      robots: this.physics.robots.map((r) => ({
        ...r,
        pos: { ...r.pos },
        vel: { ...r.vel },
        heldIds: [...r.heldIds],
        pathWaypoints: r.pathWaypoints.slice(0, 12),
        brMech: r.brMech ? { ...r.brMech } : undefined,
        trMech: r.trMech ? { ...r.trMech } : undefined,
      })),
      mustikaState: {
        pos: mustika ? { ...mustika.pos } : { x: 0, y: 0, z: 0 },
        heldBy: mustika?.heldBy ?? null,
        enshrinedBy: this.rules.mustikaEnshrinedBy,
        onPillar: this.rules.mustikaOnPillar,
      },
      events: this.rules.events.slice(0, 60),
      violations: this.rules.violations.slice(0, 40),
      winner: this.winner ? { ...this.winner } : null,
      strategies: { ...this.ai.strategies },
      rulePreset: this.rulePreset,
      stats: {
        earthRedRemaining,
        earthBlueRemaining,
        skyOnGround,
        activeCollisions: this.physics.activeCollisions,
        simStepMs: this.lastStepMs,
      },
    };
  }
}
