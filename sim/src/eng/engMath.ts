import type { EngRobotType } from './partsCatalog.ts';

export type MotorType = 'DC_Brushed' | 'BLDC';
export type TestPayload = 'none' | 'earth' | 'sky' | 'mustika';

export interface DesignParams {
  robot: EngRobotType;
  motorType: MotorType;
  wheelDiameterMm: number; // BR: 80 default, TR: 100 default
  gearRatio: number; // e.g., 19.2:1 or 27:1
  motorRatedTorqueNm: number; // before gearbox
  motorNoLoadRpm: number; // before gearbox
  liftStrokeMm: number; // BR: 325 default, TR: 800 default
  armLengthMm: number; // Gripper forward reach (mm)
  extraMassKg: number; // Design frame adjustment
  batteryVoltage: number; // Rule <= 24 V
}

export interface MechanismState {
  motorRpmCmd: number; // -100%..100% of rated
  liftPct: number; // 0..1
  beamExtendPct: number; // 0..1 (BR only: 300->600 mm span)
  chassisSlidePct: number; // -1..1 (BR CG shift along beam)
  armExtendPct: number; // 0..1
  gripperOpenPct: number; // 0 = closed/clamped, 1 = wide open
  wristAngleDeg: number; // 0..180 deg (Sky Block flip!)
  payload: TestPayload;
  stairStepTest: boolean;
}

export interface EngTelemetry {
  motorRpm: number;
  wheelRpm: number;
  robotSpeedMps: number;
  wheelTorqueNm: number;
  liftRequiredTorqueNm: number;
  currentDrawA: number;
  powerWatts: number;
  batteryVoltageV: number;
  payloadKg: number;
  totalMassKg: number;
  cgXmm: number;
  cgYmm: number;
  cgZmm: number;
  cgMarginMm: number;
  ruleStartOk: boolean;
  ruleWeightOk: boolean;
  ruleVoltageOk: boolean;
  ruleHeightOk: boolean;
  maxHeightMm: number;
  confidenceNote: string;
}

export const PAYLOAD_MASS_KG: Record<TestPayload, number> = {
  none: 0,
  earth: 0.60,
  sky: 0.22,
  mustika: 0.27,
};

export function defaultDesignParams(robot: EngRobotType): DesignParams {
  if (robot === 'BR') {
    return {
      robot: 'BR',
      motorType: 'DC_Brushed',
      wheelDiameterMm: 80,
      gearRatio: 19.2,
      motorRatedTorqueNm: 0.085,
      motorNoLoadRpm: 5800,
      liftStrokeMm: 325,
      armLengthMm: 420,
      extraMassKg: 0,
      batteryVoltage: 24.0,
    };
  }
  return {
    robot: 'TR',
    motorType: 'BLDC',
    wheelDiameterMm: 100,
    gearRatio: 27.0,
    motorRatedTorqueNm: 0.14,
    motorNoLoadRpm: 4500,
    liftStrokeMm: 800,
    armLengthMm: 420,
    extraMassKg: 0,
    batteryVoltage: 24.0,
  };
}

/**
 * Computes real engineering kinematics, torque, current draw, power, CG, and rule checks.
 * Clearly model-calculated (Estimated) from geometry & motor constants — NOT hardware-measured!
 */
export function computeEngineeringTelemetry(
  params: DesignParams,
  mech: MechanismState,
  baseMassKg: number
): EngTelemetry {
  const payloadKg = PAYLOAD_MASS_KG[mech.payload];
  const totalMassKg = Math.max(4, baseMassKg + params.extraMassKg + payloadKg);
  const efficiency = params.motorType === 'BLDC' ? 0.82 : 0.72;

  const rpmFrac = mech.motorRpmCmd / 100;
  const motorRpm = params.motorNoLoadRpm * rpmFrac * 0.82; // loaded estimate
  const wheelRpm = motorRpm / params.gearRatio;
  const wheelCircM = Math.PI * (params.wheelDiameterMm / 1000);
  const robotSpeedMps = (wheelRpm / 60) * wheelCircM;

  // Torque at wheel shaft
  const loadFactor = Math.max(0.15, Math.abs(rpmFrac));
  const wheelTorqueNm = params.motorRatedTorqueNm * params.gearRatio * efficiency * (0.4 + 0.6 * loadFactor);

  // Lift lead-screw torque estimate: T = F * lead / (2 * pi * eta) (TR8x8 lead = 0.008 m, eta ~ 0.42)
  const liftedMass = params.robot === 'BR' ? 15.0 + payloadKg : 2.5 + payloadKg;
  const liftForceN = liftedMass * 9.81;
  const liftRequiredTorqueNm = (liftForceN * 0.008) / (2 * Math.PI * 0.42);

  // Electrical current draw estimate
  const drivePowerW = Math.abs(robotSpeedMps) * totalMassKg * 9.81 * (mech.stairStepTest ? 0.25 : 0.08);
  const liftPowerW = liftedMass * 9.81 * (mech.liftPct > 0.05 ? 0.14 : 0.02);
  const idleElectronicsW = 14.0;
  const powerWatts = idleElectronicsW + (drivePowerW + liftPowerW) / efficiency;
  const batteryVoltageV = Math.max(18, params.batteryVoltage - powerWatts * 0.015);
  const currentDrawA = powerWatts / batteryVoltageV;

  // 3D CG estimate (mm, robot center origin)
  const spanMm = params.robot === 'BR' ? 300 + mech.beamExtendPct * 300 : 440;
  const chOffMm = params.robot === 'BR' ? mech.chassisSlidePct * 200 : 0;
  const armReachMm = mech.armExtendPct * params.armLengthMm;
  const liftMm = mech.liftPct * params.liftStrokeMm;

  const cgXmm = 0;
  const cgZmm =
    (15.0 * chOffMm + payloadKg * (chOffMm - armReachMm) + 1.2 * (chOffMm - armReachMm * 0.6)) /
    totalMassKg;
  const cgYmm =
    (12.0 * (120 + liftMm * 0.5) + payloadKg * (240 + liftMm) + 6.0 * 180) / totalMassKg;

  // Tipping margin relative to front/rear grounded support edge
  const supportHalfMm = spanMm * 0.5 + 80;
  const cgMarginMm = supportHalfMm - Math.abs(cgZmm);

  const boxHeightMm = mech.payload === 'earth' ? 350 : mech.payload === 'sky' ? 200 : mech.payload === 'mustika' ? 210 : 0;
  const maxHeightMm =
    params.robot === 'BR'
      ? Math.round(Math.max(566 + liftMm, 260 + liftMm + boxHeightMm))
      : Math.round(Math.max(660, 260 + liftMm + boxHeightMm));

  return {
    motorRpm,
    wheelRpm,
    robotSpeedMps,
    wheelTorqueNm,
    liftRequiredTorqueNm,
    currentDrawA,
    powerWatts,
    batteryVoltageV,
    payloadKg,
    totalMassKg,
    cgXmm,
    cgYmm,
    cgZmm,
    cgMarginMm,
    ruleStartOk: params.wheelDiameterMm <= 120 && params.armLengthMm <= 480,
    ruleWeightOk: totalMassKg <= 50.0,
    ruleVoltageOk: params.batteryVoltage <= 24.0,
    ruleHeightOk: maxHeightMm <= 1200,
    maxHeightMm,
    confidenceNote: 'Model Calculated (Estimated — verify on physical prototype)',
  };
}

export interface DesignSnapshot {
  id: string;
  label: string;
  params: DesignParams;
  telemetry: EngTelemetry;
  savedAt: string;
}
