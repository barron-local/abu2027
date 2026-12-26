import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Focus,
  GitBranch,
  GitCompare,
  Layers,
  Maximize2,
  Move,
  Palette,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  ShieldCheck,
  Sliders,
  Square,
  Undo2,
  Upload,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PageNav, type PageRoute } from '../components/PageNav.tsx';
import { runAssemblyValidation, type AssemblyValidationReport } from './assemblyValidator.ts';
import { ElectricalSchematic } from './ElectricalSchematic.tsx';
import {
  computeEngineeringTelemetry,
  defaultDesignParams,
  type DesignParams,
  type DesignSnapshot,
  type MechanismState,
  type TestPayload,
} from './engMath.ts';
import {
  defaultMaterialForPart,
  getPreset,
  MATERIAL_PRESETS,
  type EngMaterialPresetId,
  type MaterialOverride,
} from './engMaterials.ts';
import {
  EngineeringRobot,
  ZERO_TRANSFORM,
  type DetachedBoxPose,
  type GizmoMode,
  type GizmoSpace,
  type PartTransform,
  type ViewMode,
} from './EngineeringRobot.tsx';
import { exportBOMCsv, exportRobotGLTF, exportTechSheetHtml } from './exporters.ts';
import {
  DEFAULT_JOINT_ANGLES,
  getChildrenOf,
  getJointKeyForNode,
  getNodeById,
  isRevoluteJointNode,
  type AssemblyNodeSpec,
  type JointAngleKey,
  type JointAngles,
} from './jointHierarchy.ts';
import {
  getEstimatedRobotMass,
  getPartsForRobot,
  type EngRobotType,
  type PartCategory,
} from './partsCatalog.ts';
import './engineering.css';

type EngCamPreset = 'iso' | 'rotary' | 'front' | 'side' | 'top' | 'exploded' | 'section';
type RightTab = 'inspector' | 'validate' | 'material' | 'electric' | 'bom' | 'design';
type ActiveTest = null | 'stow' | 'rotary' | 'lift' | 'gripper';

interface CadSnapshotState {
  transforms: Record<string, PartTransform>;
  materials: Record<string, MaterialOverride>;
  jointAngles: JointAngles;
}

const STORAGE_KEY = 'abu2027_eng_cad_config_v3';

const CAM_VIEWS: Record<EngCamPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [1.30, 0.96, -1.55], target: [0, 0.34, -0.14] },
  rotary: { pos: [-0.88, 0.62, -0.82], target: [0, 0.42, -0.34] },
  front: { pos: [0, 0.46, -1.85], target: [0, 0.34, -0.10] },
  side: { pos: [1.85, 0.46, -0.10], target: [0, 0.34, -0.10] },
  top: { pos: [0, 2.20, -0.10], target: [0, 0.25, -0.10] },
  exploded: { pos: [1.85, 1.25, -1.95], target: [0, 0.40, -0.12] },
  section: { pos: [1.42, 0.50, -0.58], target: [0, 0.34, -0.10] },
};

function EngCameraController({ preset, nonce, orbitEnabled }: { preset: EngCamPreset; nonce: number; orbitEnabled: boolean }) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const activeRef = useRef(true);

  useEffect(() => { activeRef.current = true; }, [preset, nonce]);

  useFrame((_, rawDt) => {
    if (!activeRef.current || !controlsRef.current || !orbitEnabled) return;
    const v = CAM_VIEWS[preset];
    const dt = Math.min(0.05, rawDt);
    const goalP = new THREE.Vector3(...v.pos);
    const goalT = new THREE.Vector3(...v.target);
    camera.position.lerp(goalP, dt * 6);
    controlsRef.current.target.lerp(goalT, dt * 6);
    controlsRef.current.update();
    if (camera.position.distanceTo(goalP) < 0.02) activeRef.current = false;
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={orbitEnabled}
      enableDamping
      dampingFactor={0.08}
      minDistance={0.28}
      maxDistance={6.0}
      onStart={() => { activeRef.current = false; }}
    />
  );
}

const DEFAULT_MECH: MechanismState = {
  motorRpmCmd: 35,
  liftPct: 0.0,
  beamExtendPct: 0.0,
  chassisSlidePct: 0.0,
  armExtendPct: 0.0,
  gripperOpenPct: 0.0,
  wristAngleDeg: 0,
  payload: 'sky',
  stairStepTest: false,
};

function cloneTransform(t?: PartTransform): PartTransform {
  if (!t) return { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] };
  return { pos: [...t.pos], rot: [...t.rot], scale: [...t.scale] };
}

export function EngineeringPage({ onNavigate }: { onNavigate: (route: PageRoute) => void }) {
  const [robot, setRobot] = useState<EngRobotType>('BR');
  const [params, setParams] = useState<DesignParams>(() => defaultDesignParams('BR'));
  const [mech, setMech] = useState<MechanismState>(DEFAULT_MECH);
  const [jointAngles, setJointAngles] = useState<JointAngles>(() => ({ ...DEFAULT_JOINT_ANGLES.BR }));
  const [activeTest, setActiveTest] = useState<ActiveTest>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('solid');
  const [explode, setExplode] = useState(0);
  const [assemblyStep, setAssemblyStep] = useState(6);
  const [assembling, setAssembling] = useState(false);
  const [clipEnabled, setClipEnabled] = useState(false);
  const [clipPos, setClipPos] = useState(0.05);
  const [showFasteners, setShowFasteners] = useState(true);
  const [showPartTags, setShowPartTags] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('br_rotary_shaft');
  const [gripperHolding, setGripperHolding] = useState(true);
  const [releasedBoxPose, setReleasedBoxPose] = useState<DetachedBoxPose | null>(null);
  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [hiddenCategories, setHiddenCategories] = useState<Record<PartCategory, boolean>>({
    chassis: false, drivetrain: false, manipulator: false, gripper: false, electrical: false, sensors: false,
  });
  const [hiddenPartIds, setHiddenPartIds] = useState<Record<string, boolean>>({});
  const [rightTab, setRightTab] = useState<RightTab>('inspector');
  const [camPreset, setCamPreset] = useState<EngCamPreset>('iso');
  const [camNonce, setCamNonce] = useState(0);
  const [snapshots, setSnapshots] = useState<DesignSnapshot[]>([]);
  const [exportStatus, setExportStatus] = useState('');
  const [validationReport, setValidationReport] = useState<AssemblyValidationReport | null>(null);

  const [gizmoEnabled, setGizmoEnabled] = useState(true);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('rotate');
  const [gizmoSpace, setGizmoSpace] = useState<GizmoSpace>('local');
  const [draggingGizmo, setDraggingGizmo] = useState(false);
  const [gridSnapMm, setGridSnapMm] = useState<number>(0);
  const [angleSnapDeg, setAngleSnapDeg] = useState<number>(5);
  const [uniformScale, setUniformScale] = useState(true);

  const [partTransforms, setPartTransforms] = useState<Record<string, PartTransform>>({});
  const [partMaterials, setPartMaterials] = useState<Record<string, MaterialOverride>>({});
  const [undoStack, setUndoStack] = useState<CadSnapshotState[]>([]);
  const [redoStack, setRedoStack] = useState<CadSnapshotState[]>([]);

  const exportGroupRef = useRef<THREE.Group | null>(null);
  const nodeRefsMap = useRef<Map<string, THREE.Object3D>>(new Map());
  const boxRef = useRef<THREE.Object3D | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const undoPushedRef = useRef(false);

  const parts = useMemo(() => getPartsForRobot(robot), [robot]);
  const baseMass = useMemo(() => getEstimatedRobotMass(robot), [robot]);
  const telemetry = useMemo(
    () =>
      computeEngineeringTelemetry(
        params,
        { ...mech, gripperOpenPct: jointAngles.gripperOpenPct, wristAngleDeg: jointAngles.rotaryDeg },
        baseMass
      ),
    [params, mech, jointAngles.gripperOpenPct, jointAngles.rotaryDeg, baseMass]
  );

  const selectedNode = useMemo(() => getNodeById(selectedNodeId), [selectedNodeId]);
  const selectedPartId = selectedNode?.partId ?? null;
  const selectedPart = useMemo(() => (selectedPartId ? parts.find((p) => p.id === selectedPartId) : undefined), [parts, selectedPartId]);
  const selectedIsJoint = isRevoluteJointNode(selectedNodeId);

  const activeTransform = selectedPart ? partTransforms[selectedPart.id] ?? ZERO_TRANSFORM : ZERO_TRANSFORM;
  const activeMaterial = selectedPart
    ? partMaterials[selectedPart.id] ?? defaultMaterialForPart(selectedPart.id)
    : defaultMaterialForPart('br_main_frame');

  const runValidationNow = useCallback(() => {
    const movedIds = Object.entries(partTransforms)
      .filter(([, t]) => Math.hypot(...t.pos) > 0.002 || Math.hypot(...t.rot) > 0.5 || Math.abs(t.scale[0] - 1) > 0.01)
      .map(([id]) => id);
    setValidationReport(runAssemblyValidation(robot, nodeRefsMap.current, jointAngles, explode, movedIds));
  }, [robot, jointAngles, explode, partTransforms]);

  useEffect(() => {
    const id = setTimeout(runValidationNow, 260);
    return () => clearTimeout(id);
  }, [runValidationNow, assemblyStep]);

  const pushUndo = useCallback(() => {
    setUndoStack((s) => [
      ...s.slice(-24),
      {
        transforms: Object.fromEntries(Object.entries(partTransforms).map(([k, v]) => [k, cloneTransform(v)])),
        materials: Object.fromEntries(Object.entries(partMaterials).map(([k, v]) => [k, { ...v }])),
        jointAngles: { ...jointAngles },
      },
    ]);
    setRedoStack([]);
  }, [partTransforms, partMaterials, jointAngles]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, { transforms: partTransforms, materials: partMaterials, jointAngles: { ...jointAngles } }]);
      setPartTransforms(last.transforms);
      setPartMaterials(last.materials);
      setJointAngles(last.jointAngles);
      return prev.slice(0, -1);
    });
  }, [partTransforms, partMaterials, jointAngles]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setUndoStack((u) => [...u, { transforms: partTransforms, materials: partMaterials, jointAngles: { ...jointAngles } }]);
      setPartTransforms(last.transforms);
      setPartMaterials(last.materials);
      setJointAngles(last.jointAngles);
      return prev.slice(0, -1);
    });
  }, [partTransforms, partMaterials, jointAngles]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) handleRedo(); else handleUndo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); handleRedo(); return; }
      const k = ev.key.toLowerCase();
      if (k === 'w') { setGizmoEnabled(true); if (!selectedIsJoint) setGizmoMode('translate'); }
      else if (k === 'e') { setGizmoEnabled(true); setGizmoMode('rotate'); }
      else if (k === 'r') { setGizmoEnabled(true); if (!selectedIsJoint) setGizmoMode('scale'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleRedo, handleUndo, selectedIsJoint]);

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    if (isRevoluteJointNode(nodeId)) {
      setGizmoEnabled(true);
      setGizmoMode('rotate');
      setGizmoSpace('local');
    }
  }, []);

  const commitTransform = (partId: string, next: PartTransform) => {
    pushUndo();
    setPartTransforms((prev) => ({ ...prev, [partId]: cloneTransform(next) }));
  };

  const handleJointAngleLive = (key: JointAngleKey, deg: number) => {
    setActiveTest(null);
    setJointAngles((prev) => ({ ...prev, [key]: deg }));
  };

  const handleJointAngleCommit = (key: JointAngleKey, deg: number) => {
    pushUndo();
    setJointAngles((prev) => ({ ...prev, [key]: deg }));
  };

  const handleToggleHoldBox = () => {
    setActiveTest(null);
    if (gripperHolding) {
      if (boxRef.current && exportGroupRef.current) {
        const wp = new THREE.Vector3();
        const wq = new THREE.Quaternion();
        boxRef.current.getWorldPosition(wp);
        boxRef.current.getWorldQuaternion(wq);
        exportGroupRef.current.updateWorldMatrix(true, false);
        const rootInv = exportGroupRef.current.matrixWorld.clone().invert();
        const localP = wp.clone().applyMatrix4(rootInv);
        const rootWQ = new THREE.Quaternion();
        exportGroupRef.current.getWorldQuaternion(rootWQ);
        const localQ = rootWQ.invert().multiply(wq);
        setReleasedBoxPose({ pos: [localP.x, localP.y, localP.z], quat: [localQ.x, localQ.y, localQ.z, localQ.w] });
      }
      setGripperHolding(false);
      setJointAngles((j) => ({ ...j, gripperOpenPct: Math.min(1, j.gripperOpenPct + 0.35) }));
    } else {
      const tight = mech.payload === 'earth' ? 0.60 : mech.payload === 'mustika' ? 0.04 : 0.0;
      setReleasedBoxPose(null);
      setGripperHolding(true);
      setJointAngles((j) => ({ ...j, gripperOpenPct: tight }));
    }
  };

  const setRotaryDegExact = (deg: number) => {
    setActiveTest(null);
    const pfx = robot === 'BR' ? 'br' : 'tr';
    setSelectedNodeId(`${pfx}_rotary_shaft`);
    setGizmoEnabled(true);
    setGizmoMode('rotate');
    setGizmoSpace('local');
    handleJointAngleCommit('rotaryDeg', Math.max(0, Math.min(360, deg)));
  };

  const handleResetAssembly = () => {
    pushUndo();
    setActiveTest(null);
    setPartTransforms({});
    setPartMaterials({});
    setJointAngles({ ...DEFAULT_JOINT_ANGLES[robot] });
    setHiddenPartIds({});
    setHiddenCategories({ chassis: false, drivetrain: false, manipulator: false, gripper: false, electrical: false, sensors: false });
    setIsolatedPartId(null);
    setExplode(0);
    setAssemblyStep(6);
    setMech(DEFAULT_MECH);
    setGripperHolding(true);
    setReleasedBoxPose(null);
    setExportStatus('Assembly Reset ✓');
    setTimeout(() => setExportStatus(''), 2000);
  };

  const handleSelectRobot = (next: EngRobotType) => {
    nodeRefsMap.current.clear();
    setActiveTest(null);
    setRobot(next);
    setParams(defaultDesignParams(next));
    setMech(DEFAULT_MECH);
    setJointAngles({ ...DEFAULT_JOINT_ANGLES[next] });
    setSelectedNodeId(next === 'BR' ? 'br_rotary_shaft' : 'tr_rotary_shaft');
    setGripperHolding(true);
    setReleasedBoxPose(null);
    setIsolatedPartId(null);
    setHiddenPartIds({});
    setExplode(0);
    setAssemblyStep(6);
  };

  useEffect(() => {
    if (!assembling) return;
    setAssemblyStep(1);
    const id = setInterval(() => {
      setAssemblyStep((prev) => {
        if (prev >= 6) { setAssembling(false); return 6; }
        return prev + 1;
      });
    }, 950);
    return () => clearInterval(id);
  }, [assembling]);

  // Continuous live mechanism test animations (REAL pass-through slide, lift, rotary X, clamp X!)
  useEffect(() => {
    if (!activeTest) return;
    let t = 0;
    const pfx = robot === 'BR' ? 'br' : 'tr';
    if (activeTest === 'rotary') setSelectedNodeId(`${pfx}_rotary_shaft`);
    if (activeTest === 'stow') setSelectedNodeId(`${pfx}_clamp_carriage`);
    if (activeTest === 'lift') setSelectedNodeId(`${pfx}_side_rails`);
    const id = setInterval(() => {
      t += 0.055;
      const s = 0.5 + 0.5 * Math.sin(t);
      if (activeTest === 'stow') {
        setJointAngles((j) => ({ ...j, slideZ: s }));
      } else if (activeTest === 'lift') {
        setJointAngles((j) => ({ ...j, liftY: s }));
      } else if (activeTest === 'rotary') {
        setJointAngles((j) => ({ ...j, rotaryDeg: (j.rotaryDeg + 3) % 360 }));
      } else if (activeTest === 'gripper') {
        setJointAngles((j) => ({ ...j, gripperOpenPct: s }));
      }
    }, 28);
    return () => clearInterval(id);
  }, [activeTest, robot]);

  const setCam = (p: EngCamPreset) => {
    setCamPreset(p);
    setCamNonce((n) => n + 1);
    if (p === 'exploded' && explode < 0.4) setExplode(0.8);
    if (p === 'section') setClipEnabled(true);
  };

  const handleSaveConfigLocal = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ robot, transforms: partTransforms, materials: partMaterials, jointAngles, savedAt: new Date().toISOString() }));
    setExportStatus('Saved config locally ✓');
    setTimeout(() => setExportStatus(''), 2000);
  };
  const handleExportConfigJSON = () => {
    const blob = new Blob([JSON.stringify({ robot, transforms: partTransforms, materials: partMaterials, jointAngles, savedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `ABU2027-${robot}-cad-config.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  const handleImportConfigJSON = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    f.text().then((txt) => {
      const data = JSON.parse(txt);
      if (data.robot === 'BR' || data.robot === 'TR') setRobot(data.robot);
      if (data.transforms) setPartTransforms(data.transforms);
      if (data.materials) setPartMaterials(data.materials);
      if (data.jointAngles) setJointAngles(data.jointAngles);
      setExportStatus('Loaded JSON ✓');
      setTimeout(() => setExportStatus(''), 2000);
    });
    ev.target.value = '';
  };

  const updateSelectedMaterial = (patch: Partial<MaterialOverride>) => {
    if (!selectedPart) return;
    pushUndo();
    const cur = partMaterials[selectedPart.id] ?? defaultMaterialForPart(selectedPart.id);
    setPartMaterials((prev) => ({ ...prev, [selectedPart.id]: { ...cur, ...patch } }));
  };

  const handleExportGLB = async (binary: boolean) => {
    try {
      setExportStatus(binary ? 'Exporting GLB...' : 'Exporting GLTF...');
      await exportRobotGLTF(exportGroupRef.current, robot, binary);
      setExportStatus(binary ? 'Exported .glb ✓' : 'Exported .gltf ✓');
      setTimeout(() => setExportStatus(''), 2400);
    } catch (e) { setExportStatus(`Export failed: ${String(e)}`); }
  };

  const startNum = () => { if (!undoPushedRef.current) { pushUndo(); undoPushedRef.current = true; } };
  const endNum = () => { undoPushedRef.current = false; };
  const updatePosMm = (axis: 0 | 1 | 2, mm: number) => {
    if (!selectedPart || Number.isNaN(mm)) return;
    startNum();
    const next = cloneTransform(activeTransform); next.pos[axis] = mm / 1000;
    setPartTransforms((prev) => ({ ...prev, [selectedPart.id]: next }));
  };
  const updateRotDeg = (axis: 0 | 1 | 2, deg: number) => {
    if (!selectedPart || Number.isNaN(deg)) return;
    startNum();
    const next = cloneTransform(activeTransform); next.rot[axis] = deg;
    setPartTransforms((prev) => ({ ...prev, [selectedPart.id]: next }));
  };
  const updateScale = (axis: 0 | 1 | 2, val: number) => {
    if (!selectedPart || Number.isNaN(val) || val <= 0.1) return;
    startNum();
    const next = cloneTransform(activeTransform);
    if (uniformScale) next.scale = [val, val, val]; else next.scale[axis] = val;
    setPartTransforms((prev) => ({ ...prev, [selectedPart.id]: next }));
  };

  const renderTreeBranch = (parentId: string | null, depth: number): React.ReactNode => {
    const children = getChildrenOf(robot, parentId);
    if (children.length === 0) return null;
    return children.map((node: AssemblyNodeSpec) => {
      const isSel = selectedNodeId === node.id;
      const isJoint = node.kind === 'joint';
      const pHidden = node.partId ? !!hiddenPartIds[node.partId] : false;
      return (
        <div key={node.id} className="tree-node-wrap">
          <div className={`tree-row ${isSel ? 'is-sel' : ''} ${isJoint ? 'is-joint' : ''}`} style={{ paddingInlineStart: `${4 + depth * 7}px` }}>
            {depth > 0 && <span className="tree-elbow" aria-hidden="true">└</span>}
            <button type="button" className="tree-row__btn" onClick={() => handleSelectNode(node.id)} title={`${node.label}\nHardware: ${node.connectorHardware.join(', ')}`}>
              <span className={`node-tag ${isJoint ? 'node-tag--joint' : node.kind === 'root' ? 'node-tag--root' : ''}`}>
                {isJoint ? 'JN' : node.code}
              </span>
              <span className="p-name">{node.label}</span>
              {isJoint && <span className="joint-deg">{Math.round(jointAngles.rotaryDeg)}°</span>}
            </button>
            {node.partId && (
              <button type="button" className="mini-icon" onClick={() => setHiddenPartIds((h) => ({ ...h, [node.partId!]: !h[node.partId!] }))}>
                {pHidden ? <EyeOff size={11} /> : <Eye size={11} />}
              </button>
            )}
          </div>
          {renderTreeBranch(node.id, depth + 1)}
        </div>
      );
    });
  };

  const valOverall = validationReport?.overall ?? 'pass';
  const toggleTest = (t: Exclude<ActiveTest, null>) => setActiveTest((p) => (p === t ? null : t));

  return (
    <div className="eng-shell">
      <header className="eng-header">
        <div className="eng-brand">
          <Wrench size={18} className="eng-accent" />
          <div>
            <h1>ENGINEERING CAD STUDIO</h1>
            <span>Open-Back Pass-Through C-Clamp • Active Finger L + Idler R</span>
          </div>
        </div>
        <PageNav active="engineering" onNavigate={onNavigate} />
        <div className="hdr-right">
          <button type="button" className={`val-pill val-pill--${valOverall}`} onClick={() => { runValidationNow(); setRightTab('validate'); }}>
            {valOverall === 'pass' ? <CheckCircle2 size={12} /> : valOverall === 'warn' ? <AlertTriangle size={12} /> : <XCircle size={12} />}
            {validationReport ? `${validationReport.passCount}/${validationReport.checks.length} OK` : 'CHECK'}
          </button>
          <div className="robot-switch" role="group">
            <button type="button" className={`r-btn ${robot === 'BR' ? 'is-active' : ''}`} onClick={() => handleSelectRobot('BR')}>BR / 04 FAST</button>
            <button type="button" className={`r-btn ${robot === 'TR' ? 'is-active' : ''}`} onClick={() => handleSelectRobot('TR')}>TR / 01 Transporter</button>
          </div>
        </div>
      </header>

      <div className="eng-grid">
        <aside className="eng-pane">
          <div className="pane-sec">
            <div className="pane-title"><GitBranch size={13} /> ASSEMBLY HIERARCHY ({robot})</div>
            <div className="hier-actions">
              <button type="button" className="mini-act" onClick={() => setIsolatedPartId(isolatedPartId ? null : selectedPartId)}><Focus size={11} /> {isolatedPartId ? 'Exit Isolate' : 'Isolate'}</button>
              <button type="button" className="mini-act" onClick={() => { setHiddenPartIds({}); setIsolatedPartId(null); setHiddenCategories({ chassis: false, drivetrain: false, manipulator: false, gripper: false, electrical: false, sensors: false }); }}><Eye size={11} /> Show All</button>
            </div>
            <div className="tree-scroll">{renderTreeBranch(null, 0)}</div>
          </div>

          <div className="pane-sec">
            <div className="pane-title"><RotateCw size={13} /> FINGER ROTARY FLIP ({Math.round(jointAngles.rotaryDeg)}°)</div>
            <div className="rotary-snap-row">
              {[0, 90, 180, 270, 360].map((ang) => (
                <button key={ang} type="button" className={`rot-snap-btn ${Math.round(jointAngles.rotaryDeg) === ang ? 'is-on' : ''}`} onClick={() => setRotaryDegExact(ang)}>{ang}°</button>
              ))}
            </div>
            <div className="rotary-hold-row">
              <button type="button" className={`jtest-btn ${gripperHolding ? 'is-on' : ''}`} onClick={handleToggleHoldBox} style={{ flex: 1, justifyContent: 'center' }}>
                {gripperHolding ? 'Release Box' : 'Grab Box'}
              </button>
              <button type="button" className={`jtest-btn ${activeTest === 'rotary' ? 'is-on' : ''}`} onClick={() => toggleTest('rotary')} style={{ flex: 1, justifyContent: 'center' }}>
                {activeTest === 'rotary' ? <Square size={10} /> : <Play size={10} />} Spin 360°
              </button>
            </div>
            <div className="payload-row">
              <span>BOX:</span>
              {(['sky', 'earth', 'mustika', 'none'] as TestPayload[]).map((pl) => (
                <button
                  key={pl}
                  type="button"
                  className={`mini-pill ${mech.payload === pl ? 'is-on' : ''}`}
                  onClick={() => {
                    setMech((m) => ({ ...m, payload: pl }));
                    setGripperHolding(true);
                    setReleasedBoxPose(null);
                    setJointAngles((j) => ({ ...j, gripperOpenPct: pl === 'earth' ? 0.60 : pl === 'mustika' ? 0.04 : pl === 'sky' ? 0.0 : 0.72 }));
                  }}
                >
                  {pl}
                </button>
              ))}
            </div>
          </div>

          <div className="pane-sec">
            <div className="pane-title"><Layers size={13} /> PASS-THROUGH TESTS</div>
            <div className="jtest-list">
              <button type="button" className={`jtest-btn ${activeTest === 'stow' ? 'is-on' : ''}`} onClick={() => toggleTest('stow')}>
                {activeTest === 'stow' ? <Square size={11} /> : <Play size={11} />} Test Pass-Through Stow (Z)
              </button>
              <button type="button" className={`jtest-btn ${activeTest === 'lift' ? 'is-on' : ''}`} onClick={() => toggleTest('lift')}>
                {activeTest === 'lift' ? <Square size={11} /> : <Play size={11} />} Test Elevator Lift (Y)
              </button>
              <button type="button" className={`jtest-btn ${activeTest === 'gripper' ? 'is-on' : ''}`} onClick={() => toggleTest('gripper')}>
                {activeTest === 'gripper' ? <Square size={11} /> : <Play size={11} />} Test Clamp Open/Close (X)
              </button>
              <button type="button" className="jtest-btn jtest-btn--reset" onClick={handleResetAssembly}>
                <RotateCcw size={11} /> Reset Assembly
              </button>
            </div>
          </div>
        </aside>

        <main className="eng-stage">
          <div className="stage-bar">
            <div className="pill-grp">
              <button type="button" className={`vp-btn ${gizmoEnabled && !selectedIsJoint && gizmoMode === 'translate' ? 'is-on' : ''}`} disabled={selectedIsJoint} onClick={() => { setGizmoEnabled(true); setGizmoMode('translate'); }}><Move size={11} /> W</button>
              <button type="button" className={`vp-btn ${gizmoEnabled && (selectedIsJoint || gizmoMode === 'rotate') ? 'is-on' : ''}`} onClick={() => { setGizmoEnabled(true); setGizmoMode('rotate'); }}><RotateCw size={11} /> E</button>
              <button type="button" className={`vp-btn ${gizmoEnabled && !selectedIsJoint && gizmoMode === 'scale' ? 'is-on' : ''}`} disabled={selectedIsJoint} onClick={() => { setGizmoEnabled(true); setGizmoMode('scale'); }}><Maximize2 size={11} /> R</button>
              <button type="button" className="vp-btn" disabled={selectedIsJoint} onClick={() => setGizmoSpace((s) => (s === 'local' ? 'world' : 'local'))}>{selectedIsJoint ? 'LOCAL X' : gizmoSpace.toUpperCase()}</button>
              <button type="button" className="vp-btn" onClick={handleUndo} disabled={undoStack.length === 0}><Undo2 size={11} /></button>
              <button type="button" className="vp-btn" onClick={handleRedo} disabled={redoStack.length === 0}><Redo2 size={11} /></button>
              <select className="snap-sel" value={gridSnapMm} onChange={(e) => setGridSnapMm(Number(e.target.value))}>
                <option value={0}>Grid: Off</option><option value={5}>5 mm</option><option value={10}>10 mm</option><option value={25}>25 mm</option>
              </select>
              <select className="snap-sel" value={angleSnapDeg} onChange={(e) => setAngleSnapDeg(Number(e.target.value))}>
                <option value={0}>Ang: Off</option><option value={5}>5°</option><option value={15}>15°</option><option value={45}>45°</option><option value={90}>90°</option>
              </select>
            </div>
            <div className="pill-grp">
              {(['solid', 'transparent', 'xray', 'electrical', 'powerflow', 'sensors'] as ViewMode[]).map((vm) => (
                <button key={vm} type="button" className={`vp-btn ${viewMode === vm ? 'is-on' : ''}`} onClick={() => setViewMode(vm)}>{vm.slice(0, 5).toUpperCase()}</button>
              ))}
            </div>
          </div>

          <div className="eng-canvas-box">
            <Canvas shadows dpr={[1, 2]} camera={{ position: [1.30, 0.96, -1.55], fov: 40 }}>
              <color attach="background" args={['#0d1016']} />
              <hemisphereLight args={['#f8fafc', '#1e293b', 1.15]} />
              <directionalLight position={[4, 6, -4]} intensity={2.0} castShadow />
              <directionalLight position={[-4, 4, 3]} intensity={0.85} color="#bfdbfe" />
              <Environment resolution={256} frames={1}>
                <Lightformer form="rect" intensity={1.8} position={[0, 5, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 8, 1]} color="#ffffff" />
                <Lightformer form="ring" intensity={1.1} position={[4, 2, -4]} scale={4} color="#fde68a" />
                <Lightformer form="rect" intensity={0.9} position={[-4, 2, 3]} scale={[5, 3, 1]} color="#bae6fd" />
              </Environment>
              <gridHelper args={[6, 24, '#334155', '#1e293b']} position={[0, 0, 0]} />
              <ContactShadows opacity={0.45} scale={3.5} blur={2} far={2} />

              <EngineeringRobot
                parts={parts}
                params={params}
                mech={mech}
                jointAngles={jointAngles}
                gripperHolding={gripperHolding}
                releasedBoxPose={releasedBoxPose}
                explode={explode}
                assemblyStepLimit={assemblyStep}
                viewMode={viewMode}
                selectedNodeId={selectedNodeId}
                isolatedPartId={isolatedPartId}
                hiddenCategories={hiddenCategories}
                hiddenPartIds={hiddenPartIds}
                partTransforms={partTransforms}
                partMaterials={partMaterials}
                gizmoEnabled={gizmoEnabled}
                gizmoMode={gizmoMode}
                gizmoSpace={gizmoSpace}
                translationSnapM={gridSnapMm > 0 ? gridSnapMm / 1000 : null}
                rotationSnapDeg={angleSnapDeg > 0 ? angleSnapDeg : null}
                clipEnabled={clipEnabled}
                clipPos={clipPos}
                showFasteners={showFasteners}
                showPartTags={showPartTags}
                onSelectNode={handleSelectNode}
                onTransformCommit={commitTransform}
                onJointAngleLive={handleJointAngleLive}
                onJointAngleCommit={handleJointAngleCommit}
                onDraggingGizmo={setDraggingGizmo}
                exportGroupRef={exportGroupRef}
                nodeRefsMap={nodeRefsMap}
                boxRef={boxRef}
              />
              <EngCameraController preset={camPreset} nonce={camNonce} orbitEnabled={!draggingGizmo} />
            </Canvas>

            <div className="canvas-cam-pills">
              {(['iso', 'rotary', 'front', 'side', 'top', 'exploded', 'section'] as EngCamPreset[]).map((cp) => (
                <button key={cp} type="button" className={`vp-btn ${camPreset === cp ? 'is-on' : ''}`} onClick={() => setCam(cp)}>{cp.toUpperCase()}</button>
              ))}
            </div>

            <div className="eng-hud-kpi">
              <div className="kpi-hdr">
                <span>PASS-THROUGH C-CLAMP • {gripperHolding ? 'BOX ATTACHED' : 'BOX RELEASED'}</span>
                <span className="tbd-tag">HARDWARE: TBD</span>
              </div>
              <div className="kpi-row">
                <div><span>SLIDE Z</span><strong>{Math.round(jointAngles.slideZ * 100)}%</strong></div>
                <div><span>LIFT Y</span><strong>{Math.round(jointAngles.liftY * 100)}%</strong></div>
                <div><span>FLIP X</span><strong className="ok">{Math.round(jointAngles.rotaryDeg)}°</strong></div>
                <div><span>JAW GAP</span><strong>{Math.round(200 + jointAngles.gripperOpenPct * 250)} mm</strong></div>
                <div><span>MASS</span><strong className={telemetry.ruleWeightOk ? 'ok' : 'bad'}>{telemetry.totalMassKg.toFixed(2)} kg</strong></div>
              </div>
            </div>
          </div>

          <div className="stage-controls">
            <label className="sl-ctrl">
              <span>Slide Z ({Math.round(jointAngles.slideZ * 100)}%)</span>
              <input type="range" min={0} max={1} step={0.01} value={jointAngles.slideZ} onChange={(e) => { setActiveTest(null); setJointAngles((j) => ({ ...j, slideZ: Number(e.target.value) })); }} />
            </label>
            <label className="sl-ctrl">
              <span>Lift Y ({Math.round(jointAngles.liftY * 100)}%)</span>
              <input type="range" min={0} max={1} step={0.01} value={jointAngles.liftY} onChange={(e) => { setActiveTest(null); setJointAngles((j) => ({ ...j, liftY: Number(e.target.value) })); }} />
            </label>
            <label className="sl-ctrl">
              <span>Clamp ({Math.round(200 + jointAngles.gripperOpenPct * 250)}mm)</span>
              <input type="range" min={0} max={1} step={0.02} value={jointAngles.gripperOpenPct} onChange={(e) => { setActiveTest(null); setJointAngles((j) => ({ ...j, gripperOpenPct: Number(e.target.value) })); }} />
            </label>
            <label className="sl-ctrl">
              <span>Explode ({Math.round(explode * 100)}%)</span>
              <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(Number(e.target.value))} />
            </label>
            <button type="button" className="act-btn" onClick={() => setAssembling(true)}><Play size={12} /> Assemble</button>
            <div className="btn-inline">
              <button type="button" className={`act-btn ${clipEnabled ? 'is-on' : ''}`} onClick={() => setClipEnabled((c) => !c)}><Scissors size={12} /> Cut</button>
              {clipEnabled && <input type="range" className="clip-sl" min={-0.4} max={0.4} step={0.01} value={clipPos} onChange={(e) => setClipPos(Number(e.target.value))} />}
              <button type="button" className="act-btn" onClick={handleResetAssembly}><RotateCcw size={12} /> Restore</button>
            </div>
          </div>
        </main>

        <aside className="eng-pane">
          <div className="rtab-strip rtab-strip--6" role="tablist">
            <button type="button" role="tab" aria-selected={rightTab === 'inspector'} className={`rtab ${rightTab === 'inspector' ? 'is-on' : ''}`} onClick={() => setRightTab('inspector')}><Box size={11} /> Part</button>
            <button type="button" role="tab" aria-selected={rightTab === 'validate'} className={`rtab ${rightTab === 'validate' ? 'is-on' : ''}`} onClick={() => { runValidationNow(); setRightTab('validate'); }}><ShieldCheck size={11} /> Check</button>
            <button type="button" role="tab" aria-selected={rightTab === 'material'} className={`rtab ${rightTab === 'material' ? 'is-on' : ''}`} onClick={() => setRightTab('material')}><Palette size={11} /> Mat</button>
            <button type="button" role="tab" aria-selected={rightTab === 'electric'} className={`rtab ${rightTab === 'electric' ? 'is-on' : ''}`} onClick={() => setRightTab('electric')}><Zap size={11} /> Elec</button>
            <button type="button" role="tab" aria-selected={rightTab === 'bom'} className={`rtab ${rightTab === 'bom' ? 'is-on' : ''}`} onClick={() => setRightTab('bom')}><FileSpreadsheet size={11} /> BOM</button>
            <button type="button" role="tab" aria-selected={rightTab === 'design'} className={`rtab ${rightTab === 'design' ? 'is-on' : ''}`} onClick={() => setRightTab('design')}><Sliders size={11} /> Tune</button>
          </div>

          {rightTab === 'inspector' && selectedNode && (
            <div className="pane-sec">
              <div className="spec-head">
                <span className="p-num">{selectedPart?.partNumber ?? selectedNode.code}</span>
                <span className={`conf-badge ${selectedIsJoint ? 'conf--rulefixed' : selectedPart ? `conf--${selectedPart.confidence.toLowerCase().replace('-', '')}` : 'conf--estimated'}`}>
                  {selectedIsJoint ? 'ACTIVE FLIP PAD' : selectedPart?.confidence ?? 'ASSEMBLY'}
                </span>
              </div>
              <h2 className="part-title">{selectedNode.label}</h2>

              {selectedIsJoint && (
                <div className="num-block joint-ctrl-box">
                  <div className="num-head">
                    <strong>SIDE-AXIS ROTARY • LOCAL X (0°..360°)</strong>
                    <button type="button" className="mini-act" onClick={() => setRotaryDegExact(0)}>0°</button>
                  </div>
                  <div className="joint-slider-row">
                    <input type="range" min={0} max={360} step={1} value={Math.round(jointAngles.rotaryDeg)} onFocus={startNum} onBlur={endNum} onChange={(e) => handleJointAngleLive('rotaryDeg', Number(e.target.value))} />
                    <input type="number" className="joint-deg-input" min={0} max={360} value={Math.round(jointAngles.rotaryDeg)} onFocus={startNum} onBlur={endNum} onChange={(e) => handleJointAngleLive('rotaryDeg', Math.max(0, Math.min(360, Number(e.target.value))))} />
                    <span className="deg-unit">deg</span>
                  </div>
                  <div className="rotary-snap-row" style={{ marginTop: 6 }}>
                    {[0, 90, 180, 270, 360].map((a) => (
                      <button key={a} type="button" className={`rot-snap-btn ${Math.round(jointAngles.rotaryDeg) === a ? 'is-on' : ''}`} onClick={() => setRotaryDegExact(a)}>{a}°</button>
                    ))}
                  </div>
                  <p className="cad-disclaimer">Active Motor sits on Finger L; Finger R uses a free-spinning 6001ZZ idler bearing (zero motor fight!).</p>
                </div>
              )}

              {!selectedIsJoint && selectedPart && (
                <div className="num-block">
                  <div className="num-head">
                    <strong>POSITION OFFSET (mm)</strong>
                    <button type="button" className="mini-act" onClick={() => { pushUndo(); setPartTransforms((p) => { const c = { ...p }; delete c[selectedPart.id]; return c; }); }}>Reset</button>
                  </div>
                  <div className="xyz-row">
                    <label><span>X</span><input type="number" value={Math.round(activeTransform.pos[0] * 1000)} onFocus={startNum} onBlur={endNum} onChange={(e) => updatePosMm(0, Number(e.target.value))} /></label>
                    <label><span>Y</span><input type="number" value={Math.round(activeTransform.pos[1] * 1000)} onFocus={startNum} onBlur={endNum} onChange={(e) => updatePosMm(1, Number(e.target.value))} /></label>
                    <label><span>Z</span><input type="number" value={Math.round(activeTransform.pos[2] * 1000)} onFocus={startNum} onBlur={endNum} onChange={(e) => updatePosMm(2, Number(e.target.value))} /></label>
                  </div>
                  <div className="num-head" style={{ marginTop: 6 }}><strong>ROTATION (deg)</strong></div>
                  <div className="xyz-row">
                    <label><span>X</span><input type="number" value={Math.round(activeTransform.rot[0])} onFocus={startNum} onBlur={endNum} onChange={(e) => updateRotDeg(0, Number(e.target.value))} /></label>
                    <label><span>Y</span><input type="number" value={Math.round(activeTransform.rot[1])} onFocus={startNum} onBlur={endNum} onChange={(e) => updateRotDeg(1, Number(e.target.value))} /></label>
                    <label><span>Z</span><input type="number" value={Math.round(activeTransform.rot[2])} onFocus={startNum} onBlur={endNum} onChange={(e) => updateRotDeg(2, Number(e.target.value))} /></label>
                  </div>
                  <div className="num-head" style={{ marginTop: 6 }}>
                    <strong>SCALE</strong>
                    <label className="uni-chk"><input type="checkbox" checked={uniformScale} onChange={(e) => setUniformScale(e.target.checked)} /> Uniform</label>
                  </div>
                  <div className="xyz-row">
                    <label><span>W</span><input type="number" step={0.1} min={0.1} value={activeTransform.scale[0].toFixed(2)} onFocus={startNum} onBlur={endNum} onChange={(e) => updateScale(0, Number(e.target.value))} /></label>
                    <label><span>H</span><input type="number" step={0.1} min={0.1} value={activeTransform.scale[1].toFixed(2)} onFocus={startNum} onBlur={endNum} onChange={(e) => updateScale(1, Number(e.target.value))} /></label>
                    <label><span>D</span><input type="number" step={0.1} min={0.1} value={activeTransform.scale[2].toFixed(2)} onFocus={startNum} onBlur={endNum} onChange={(e) => updateScale(2, Number(e.target.value))} /></label>
                  </div>
                </div>
              )}

              <div className="hw-block">
                <strong>PHYSICAL CONNECTOR HARDWARE</strong>
                <ul>{selectedNode.connectorHardware.map((hw, i) => <li key={i}>{hw}</li>)}</ul>
              </div>

              {selectedPart && (
                <dl className="spec-dl">
                  <div><dt>Parent</dt><dd>{getNodeById(selectedNode.parentId)?.code ?? 'WORLD'}</dd></div>
                  <div><dt>Dimensions</dt><dd>{selectedPart.dimensionsMm}</dd></div>
                  <div><dt>Material</dt><dd>{getPreset(activeMaterial.preset).label}</dd></div>
                  <div><dt>Est. Weight</dt><dd>{selectedPart.estimatedWeightKg.toFixed(2)} kg / ea</dd></div>
                  <div><dt>Joint / Axis</dt><dd>{selectedPart.jointType}</dd></div>
                </dl>
              )}
              <div className="chk-row">
                <label><input type="checkbox" checked={showFasteners} onChange={(e) => setShowFasteners(e.target.checked)} /> Hex Bolts</label>
                <label><input type="checkbox" checked={showPartTags} onChange={(e) => setShowPartTags(e.target.checked)} /> Part Pins</label>
              </div>
              {selectedPart && <div className="mfg-note"><strong>Manufacturing Notes</strong><p>{selectedPart.manufacturingNotes}</p></div>}
            </div>
          )}

          {rightTab === 'validate' && (
            <div className="pane-sec">
              <div className="spec-head">
                <span className="p-num">ASSEMBLY VALIDATION</span>
                <span className={`conf-badge val-badge--${valOverall}`}>{valOverall.toUpperCase()}</span>
              </div>
              <button type="button" className="export-btn" style={{ marginBottom: 10, width: '100%' }} onClick={runValidationNow}><ShieldCheck size={13} /> Re-Run Live Validation</button>
              <div className="val-list">
                {validationReport?.checks.map((ck) => (
                  <div key={ck.id} className={`val-card val-card--${ck.severity}`}>
                    <div className="val-card__head">
                      {ck.severity === 'pass' ? <CheckCircle2 size={13} /> : ck.severity === 'warn' ? <AlertTriangle size={13} /> : <XCircle size={13} />}
                      <strong>{ck.title}</strong>
                    </div>
                    <p>{ck.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {rightTab === 'material' && selectedPart && (
            <div className="pane-sec">
              <div className="spec-head"><span className="p-num">{selectedPart.partNumber}</span><span className="conf-badge conf--estimated">PBR</span></div>
              <h2 className="part-title">Material Inspector</h2>
              <div className="tune-list">
                <label className="sl-ctrl">
                  <span>Material Library</span>
                  <select value={activeMaterial.preset} onChange={(e) => { const pr = getPreset(e.target.value as EngMaterialPresetId); updateSelectedMaterial({ preset: pr.id, color: pr.baseColor, metalness: pr.metalness, roughness: pr.roughness, normalScale: pr.normalScale, textureScale: pr.defaultScale }); }}>
                    {MATERIAL_PRESETS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </label>
                <label className="sl-ctrl"><span>Base Color</span><input type="color" value={activeMaterial.color} onChange={(e) => updateSelectedMaterial({ color: e.target.value })} /></label>
                <label className="sl-ctrl"><span>Metallic ({activeMaterial.metalness.toFixed(2)})</span><input type="range" min={0} max={1} step={0.02} value={activeMaterial.metalness} onChange={(e) => updateSelectedMaterial({ metalness: Number(e.target.value) })} /></label>
                <label className="sl-ctrl"><span>Roughness ({activeMaterial.roughness.toFixed(2)})</span><input type="range" min={0.05} max={1} step={0.02} value={activeMaterial.roughness} onChange={(e) => updateSelectedMaterial({ roughness: Number(e.target.value) })} /></label>
              </div>
            </div>
          )}

          {rightTab === 'electric' && (
            <div className="pane-sec">
              <ElectricalSchematic robot={robot} voltage={params.batteryVoltage} />
              <div className="elec-note"><Cpu size={13} /><span>Est. draw: <strong>{telemetry.powerWatts.toFixed(1)} W</strong> ({telemetry.currentDrawA.toFixed(1)} A).</span></div>
              <button type="button" className="export-btn" onClick={() => setViewMode('electrical')}>Highlight Wiring in 3D</button>
            </div>
          )}

          {rightTab === 'bom' && (
            <div className="pane-sec">
              <div className="export-grp">
                <button type="button" className="export-btn" onClick={handleSaveConfigLocal}><Save size={13} /> Save Config</button>
                <button type="button" className="export-btn" onClick={handleExportConfigJSON}><Download size={13} /> Export JSON</button>
                <button type="button" className="export-btn" onClick={() => importInputRef.current?.click()}><Upload size={13} /> Import JSON</button>
                <input ref={importInputRef} type="file" accept=".json" hidden onChange={handleImportConfigJSON} />
                <button type="button" className="export-btn" onClick={() => exportBOMCsv(robot, parts)}><FileSpreadsheet size={13} /> Export BOM (.csv)</button>
                <button type="button" className="export-btn" onClick={() => exportTechSheetHtml(robot, parts, params, telemetry)}><FileText size={13} /> Spec Sheet (.html)</button>
                <button type="button" className="export-btn" onClick={() => handleExportGLB(true)}><Download size={13} /> Export Mesh (.glb)</button>
                {exportStatus && <div className="exp-status">{exportStatus}</div>}
              </div>
            </div>
          )}

          {rightTab === 'design' && (
            <div className="pane-sec">
              <div className="tune-list">
                <label className="sl-ctrl"><span>Wheel Ø ({params.wheelDiameterMm} mm)</span><input type="range" min={60} max={125} step={5} value={params.wheelDiameterMm} onChange={(e) => setParams((p) => ({ ...p, wheelDiameterMm: Number(e.target.value) }))} /></label>
                <label className="sl-ctrl"><span>Gear Ratio ({params.gearRatio}:1)</span><input type="range" min={10} max={40} step={0.5} value={params.gearRatio} onChange={(e) => setParams((p) => ({ ...p, gearRatio: Number(e.target.value) }))} /></label>
              </div>
              <button type="button" className="export-btn" onClick={() => setSnapshots((prev) => [{ id: crypto.randomUUID(), label: `${robot} v${prev.length + 1}`, params: { ...params }, telemetry: { ...telemetry }, savedAt: new Date().toLocaleTimeString() }, ...prev.slice(0, 3)])}><GitCompare size={13} /> Save Snapshot</button>
              {snapshots.map((sn) => <div key={sn.id} className="snap-card" style={{ marginTop: 6 }}><strong>{sn.label}</strong><span>{sn.telemetry.totalMassKg.toFixed(1)} kg</span></div>)}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
