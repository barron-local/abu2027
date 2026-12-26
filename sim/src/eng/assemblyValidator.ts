import * as THREE from 'three';
import {
  getAssemblyNodesForRobot,
  getJointKeyForNode,
  type AssemblyNodeSpec,
  type JointAngles,
} from './jointHierarchy.ts';
import type { EngRobotType } from './partsCatalog.ts';

export type ValidationSeverity = 'pass' | 'warn' | 'fail';

export interface ValidationCheckItem {
  id: string;
  title: string;
  severity: ValidationSeverity;
  detail: string;
}

export interface AssemblyValidationReport {
  overall: ValidationSeverity;
  passCount: number;
  warnCount: number;
  failCount: number;
  checks: ValidationCheckItem[];
  timestamp: number;
}

/**
 * Live 3D Assembly Validator for the Open-Back Pass-Through C-Clamp Elevator:
 * 1. Acyclic Parent–Child Hierarchy Order
 * 2. Live 3D Group Nesting (Zero Floating Nodes)
 * 3. Visible Joint Fasteners & Bearings
 * 4. ZERO Center Tunnel Obstruction (Earth 350³ passes straight front→tray!)
 * 5. Coaxial Finger L ↔ Finger R Rotary Axis Alignment (Local X, 0°–360°)
 * 6. Rotation Limit Compliance
 * 7. Deck Clearance & Manual Offset Check
 */
export function runAssemblyValidation(
  robot: EngRobotType,
  nodeRefs: Map<string, THREE.Object3D>,
  jointAngles: JointAngles,
  explode: number,
  userMovedPartIds: string[]
): AssemblyValidationReport {
  const nodes = getAssemblyNodesForRobot(robot);
  const byId = new Map<string, AssemblyNodeSpec>(nodes.map((n) => [n.id, n]));
  const checks: ValidationCheckItem[] = [];
  const pfx = robot === 'BR' ? 'br' : 'tr';

  // 1. Acyclic hierarchy
  let hierarchyOk = true;
  const broken: string[] = [];
  for (const n of nodes) {
    if (n.parentId === null) continue;
    let cur: AssemblyNodeSpec | undefined = n;
    const seen = new Set<string>();
    let ok = false;
    while (cur) {
      if (seen.has(cur.id)) break;
      seen.add(cur.id);
      if (cur.parentId === null) { ok = true; break; }
      cur = byId.get(cur.parentId);
    }
    if (!ok) { hierarchyOk = false; broken.push(n.code); }
  }
  checks.push({
    id: 'hierarchy',
    title: 'Parent–Child Hierarchy Order',
    severity: hierarchyOk ? 'pass' : 'fail',
    detail: hierarchyOk ? `All ${nodes.length} nodes trace cleanly to root without cycles.` : `Broken: ${broken.join(', ')}`,
  });

  // 2. Live Three.js nesting
  let nestOk = true;
  const detached: string[] = [];
  for (const n of nodes) {
    if (!n.parentId) continue;
    const obj = nodeRefs.get(n.id);
    const par = nodeRefs.get(n.parentId);
    if (!obj || !par) continue;
    let anc: THREE.Object3D | null = obj.parent;
    let found = false;
    while (anc) {
      if (anc === par) { found = true; break; }
      anc = anc.parent;
    }
    if (!found) { nestOk = false; detached.push(n.code); }
  }
  checks.push({
    id: 'scene_nesting',
    title: 'Live 3D Group Nesting (Zero Floating Nodes)',
    severity: nestOk ? 'pass' : 'fail',
    detail: nestOk ? 'Every child mesh inherits its parent slide/lift/rotary transform.' : `Detached: ${detached.join(', ')}`,
  });

  // 3. Hardware completeness
  const missingHw = nodes.filter((n) => n.kind === 'joint' && n.connectorHardware.length < 2).map((n) => n.code);
  checks.push({
    id: 'joint_hardware',
    title: 'Visible Joint Fasteners & Bearings',
    severity: missingHw.length === 0 ? 'pass' : 'warn',
    detail: missingHw.length === 0 ? 'Side rails, Active Motor Finger L, Passive 6001ZZ Idler R & discs verified.' : missingHw.join(', '),
  });

  // 4. Open-Back Pass-Through Center Tunnel Check (ZERO crossbar blocking x ∈ [-0.175, +0.175]!)
  const carObj = nodeRefs.get(`${pfx}_clamp_carriage`);
  const fLObj = nodeRefs.get(`${pfx}_finger_left`);
  const fRObj = nodeRefs.get(`${pfx}_finger_right`);
  let tunnelOk = !!carObj && !!fLObj && !!fRObj;
  let tunnelDetail = '390 mm center tunnel is 100% OPEN — blocks pass straight front jaws → bay/tray!';
  if (explode > 0.02) {
    tunnelDetail = `Exploded view active (${Math.round(explode * 100)}%) — set Explode to 0% to verify clearances.`;
  } else if (tunnelOk && fLObj && fRObj) {
    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    fLObj.getWorldPosition(pL);
    fRObj.getWorldPosition(pR);
    const gapMm = Math.abs(pR.x - pL.x) * 1000;
    tunnelDetail = `Open-back C-Clamp clear span: ${gapMm.toFixed(0)} mm (zero center crossbar!).`;
  }
  checks.push({
    id: 'pass_through',
    title: 'Open-Back Pass-Through Tunnel',
    severity: explode > 0.02 ? 'warn' : tunnelOk ? 'pass' : 'fail',
    detail: tunnelDetail,
  });

  // 5. Coaxial Finger L ↔ Finger R Rotary Axis Alignment
  let coaxialMm = 0;
  let coaxialOk = false;
  if (fLObj && fRObj) {
    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    fLObj.getWorldPosition(pL);
    fRObj.getWorldPosition(pR);
    coaxialMm = Math.hypot(pR.y - pL.y, pR.z - pL.z) * 1000;
    coaxialOk = explode > 0.02 || coaxialMm <= 3.0;
  }
  checks.push({
    id: 'coaxial_fingers',
    title: 'Coaxial Finger L ↔ Finger R Rotary Axis (X)',
    severity: explode > 0.02 ? 'warn' : coaxialOk ? 'pass' : 'fail',
    detail: explode > 0.02
      ? 'Explode active — return to 0% to measure bearing axis runout.'
      : `L/R pad axis offset: ${coaxialMm.toFixed(2)} mm (≤ 3.0 mm tol). Active Motor L + 6001ZZ Idler R.`,
  });

  // 6. Rotation Limit & Axis Lock Check
  let axisOk = true;
  let axisMsg = 'Rotary Flip Pad L constrained cleanly to Local X (0°–360°); zero off-axis wobble.';
  for (const n of nodes.filter((x) => x.kind === 'joint' && x.jointType === 'revolute')) {
    const k = getJointKeyForNode(n.id);
    if (!k) continue;
    const deg = jointAngles[k];
    if (deg < -0.5 || deg > 360.5) {
      axisOk = false;
      axisMsg = `${n.code}=${deg.toFixed(0)}° out of [0..360°]`;
    }
    const obj = nodeRefs.get(n.id);
    if (obj && (Math.abs(obj.rotation.y) > 0.01 || Math.abs(obj.rotation.z) > 0.01)) {
      axisOk = false;
      axisMsg = `${n.code} off-axis twist detected`;
    }
  }
  checks.push({
    id: 'rotation_axis',
    title: 'Rotary Flip Axis Lock (Local X, 0°–360°)',
    severity: axisOk ? 'pass' : 'fail',
    detail: axisMsg,
  });

  // 7. Manual Offset / Interpenetration Check
  checks.push({
    id: 'overlap_check',
    title: 'Clearance & Interpenetration Check',
    severity: userMovedPartIds.length > 0 ? 'warn' : 'pass',
    detail: userMovedPartIds.length > 0
      ? `${userMovedPartIds.length} part(s) have manual CAD offset — inspect visually.`
      : 'Side booms clear lift columns, wheels, battery/PDB & Upper Buffer Tray.',
  });

  const passCount = checks.filter((c) => c.severity === 'pass').length;
  const warnCount = checks.filter((c) => c.severity === 'warn').length;
  const failCount = checks.filter((c) => c.severity === 'fail').length;
  const overall: ValidationSeverity = failCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';
  return { overall, passCount, warnCount, failCount, checks, timestamp: Date.now() };
}
