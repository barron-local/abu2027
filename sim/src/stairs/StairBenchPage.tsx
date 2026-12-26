import { Environment, Html, Lightformer, Line, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bug,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { BR_CLAMP_CONSTANTS } from '../eng/jointHierarchy.ts';
import {
  BR_FASTENERS,
  CadBRBogie,
  CadBRBufferTray,
  CadBRChassisDeck,
  CadHexBolt,
  CadMecanumWheel,
  CadPassThroughClamp,
  CadTSlotBeam,
  defaultMatProps,
  updatePassThroughClampRefs,
  type PassThroughClampRefs,
} from '../eng/SharedRobotCAD.tsx';
import { createEarthBlockTexture, createMustikaTexture, createSkyFaceTexture } from '../scene/textures.ts';
import { PageNav, type PageRoute } from '../components/PageNav.tsx';
import {
  PAYLOAD_CONFIG,
  STAIR_STEPS,
  StairBenchEngine,
  type BenchPayload,
  type BenchSnapshot,
  type StairMode,
} from './stairBenchEngine.ts';
import './stairBench.css';

interface DebugFlags {
  colliders: boolean;
  contacts: boolean;
  normals: boolean;
  rays: boolean;
  cg: boolean;
  velocity: boolean;
  forces: boolean;
}

function BenchScene({
  engine,
  snap,
  debug,
}: {
  engine: StairBenchEngine;
  snap: BenchSnapshot;
  debug: DebugFlags;
}) {
  const payloadMats = useMemo(() => {
    const earth = new THREE.MeshStandardMaterial({ map: createEarthBlockTexture('#df2222', '350³'), roughness: 0.78 });
    const side = new THREE.MeshStandardMaterial({ map: createSkyFaceTexture('#ece3cf', 'SKY', true), roughness: 0.72 });
    const sky = [
      side, side,
      new THREE.MeshStandardMaterial({ map: createSkyFaceTexture('#df2222', 'RED'), roughness: 0.68 }),
      new THREE.MeshStandardMaterial({ map: createSkyFaceTexture('#2540ff', 'BLUE'), roughness: 0.68 }),
      side, side,
    ];
    const mustika = new THREE.MeshStandardMaterial({ map: createMustikaTexture(), roughness: 0.42 });
    return { earth, sky, mustika };
  }, []);

  const beamMat = useMemo(() => defaultMatProps('br_sliding_beam'), []);
  const convChassisMat = useMemo(() => defaultMatProps('br_main_frame'), []);
  const wheelRefs = useRef<Array<THREE.Group | null>>([]);
  const motorSpinRefs = useRef<Array<THREE.Group | null>>([]);
  const collarFRef = useRef<THREE.Group>(null);
  const collarRRef = useRef<THREE.Group>(null);
  const railsRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const stanchionLRef = useRef<THREE.Group>(null);
  const stanchionRRef = useRef<THREE.Group>(null);
  const railStripLRef = useRef<THREE.Group>(null);
  const railStripRRef = useRef<THREE.Group>(null);
  const boomLRef = useRef<THREE.Group>(null);
  const boomRRef = useRef<THREE.Group>(null);
  const fingerLRef = useRef<THREE.Group>(null);
  const fingerRRef = useRef<THREE.Group>(null);
  const bracketLRef = useRef<THREE.Mesh>(null);
  const bracketRRef = useRef<THREE.Mesh>(null);
  const padLRef = useRef<THREE.Group>(null);
  const padRRef = useRef<THREE.Group>(null);
  const clampRefs: PassThroughClampRefs = {
    railsRef, carriageRef, stanchionLRef, stanchionRRef, railStripLRef, railStripRRef,
    boomLRef, boomRRef, fingerLRef, fingerRRef, bracketLRef, bracketRRef, padLRef, padRRef,
  };

  const rW = 0.04;
  const beamLen = Math.max(snap.span + 0.22, Math.abs(snap.chOff) * 2 + 0.28);
  const beamY = snap.hCh + 0.025;
  const c = BR_CLAMP_CONSTANTS;
  const carriageY = c.baseLiftY + Math.min(1, Math.max(0, snap.armLiftM / 0.35)) * c.maxExtraLiftY;
  const carriageZ = -0.34;
  const clampFaceX =
    snap.payload === 'sky' ? 0.113 : snap.payload === 'mustika' ? 0.118 : snap.payload === 'none' ? 0.165 : 0.188;
  const wheelAngle = engine.getSnapshot().wheels[0]?.wheelAngle ?? 0;

  useFrame(() => {
    const cur = engine.getSnapshot();
    const curBeamY = cur.hCh + 0.025;
    if (collarFRef.current) collarFRef.current.position.y = curBeamY - cur.yAB;
    if (collarRRef.current) collarRRef.current.position.y = curBeamY - cur.yCD;
    const curLiftY = c.baseLiftY + Math.min(1, Math.max(0, cur.armLiftM / 0.35)) * c.maxExtraLiftY;
    const curFaceX =
      cur.payload === 'sky' ? 0.113 : cur.payload === 'mustika' ? 0.118 : cur.payload === 'none' ? 0.165 : 0.188;
    updatePassThroughClampRefs(clampRefs, c, curLiftY, carriageZ, curFaceX, 0);
    const wa = cur.wheels[0]?.wheelAngle ?? 0;
    for (let i = 0; i < 8; i++) {
      const w = wheelRefs.current[i]; if (w) w.rotation.x = -wa;
      const mt = motorSpinRefs.current[i]; if (mt) mt.rotation.x = -wa * 3.5;
    }
  });

  const renderBenchPayload = () => {
    if (snap.payload === 'none') return null;
    if (snap.payload === 'sky') {
      return (
        <mesh material={payloadMats.sky} castShadow>
          <boxGeometry args={[0.20, 0.20, 0.20]} />
        </mesh>
      );
    }
    if (snap.payload === 'mustika') {
      return (
        <mesh material={payloadMats.mustika} castShadow>
          <sphereGeometry args={[0.105, 24, 18]} />
        </mesh>
      );
    }
    return (
      <mesh material={payloadMats.earth} castShadow>
        <boxGeometry args={[0.35, 0.35, 0.35]} />
      </mesh>
    );
  };

  return (
    <group>
      {/* Individual exact 3D Stair Step Meshes matching Rapier colliders 1:1 */}
      {STAIR_STEPS.map((s) => {
        const cx = (s.xMin + s.xMax) * 0.5;
        const cy = (s.yMin + s.yMax) * 0.5;
        const cz = (s.zMin + s.zMax) * 0.5;
        const sx = s.xMax - s.xMin;
        const sy = s.yMax - s.yMin;
        const sz = s.zMax - s.zMin;
        const isGround = s.id === 'ground';
        const isTop = s.id === 'l1_top';
        const col = isGround ? '#334155' : isTop ? '#f5aa3c' : '#ebb4a0';
        return (
          <group key={s.id}>
            <mesh position={[cx, cy, cz]} receiveShadow castShadow={!isGround}>
              <boxGeometry args={[sx, sy, sz]} />
              <meshStandardMaterial color={col} roughness={0.82} />
            </mesh>
            {/* Anti-slip nosing strip on step edge */}
            {!isGround && (
              <mesh position={[s.xMin + 0.012, s.yMax + 0.002, cz]}>
                <boxGeometry args={[0.024, 0.004, sz]} />
                <meshStandardMaterial color="#facc15" roughness={0.45} />
              </mesh>
            )}
            {/* Collider Wireframe Debug */}
            {debug.colliders && (
              <lineSegments position={[cx, cy, cz]}>
                <edgesGeometry args={[new THREE.BoxGeometry(sx, sy, sz)]} />
                <lineBasicMaterial color="#38bdf8" />
              </lineSegments>
            )}
            {/* Step elevation badge */}
            <Html position={[cx, s.yMax + 0.03, 0.58]} center zIndexRange={[1, 0]}>
              <div className="step-badge">{s.label}</div>
            </Html>
          </group>
        );
      })}

      {/* Robot Visual Body — exact same BR / 04 FAST CAD model as Engineering Studio */}
      {snap.mode === 'br04_bogie' ? (
        <group position={[snap.baseX, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
          {/* Dual T-Slot Telescoping Horizontal Beams */}
          <CadTSlotBeam
            len={beamLen}
            pos={[-0.23, beamY, 0]}
            mat={{ ...beamMat, color: snap.beamMode !== 'normal' ? '#f97316' : '#cbd5e1' }}
          />
          <CadTSlotBeam
            len={beamLen}
            pos={[0.23, beamY, 0]}
            mat={{ ...beamMat, color: snap.beamMode !== 'normal' ? '#f97316' : '#cbd5e1' }}
          />
          {BR_FASTENERS.slidingBeam.map((p, i) => (
            <CadHexBolt key={i} pos={[p[0], beamY + p[1], p[2]]} />
          ))}

          {/* Sliding Main Steel Chassis Core + Upper Buffer Tray + Open-Back Pass-Through C-Clamp */}
          <group
            position={[0, snap.hCh + 0.027, -snap.chOff]}
            rotation={[(-snap.chassisPitchDeg * Math.PI) / 180, 0, 0]}
          >
            <CadBRChassisDeck />
            <CadBRBufferTray accentColor="#dc2626" />
            {snap.payload === 'earth_2x' && (
              <mesh position={[0, 0.291, 0.13]} material={payloadMats.earth} castShadow>
                <boxGeometry args={[0.35, 0.35, 0.35]} />
              </mesh>
            )}
            <CadPassThroughClamp
              prefix="br"
              c={c}
              carriageY={carriageY}
              carriageZ={carriageZ}
              clampFaceX={clampFaceX}
              refs={clampRefs}
            >
              {renderBenchPayload()}
            </CadPassThroughClamp>
          </group>

          {/* Front A-B & Rear C-D Lead-Screw Bogies with 8× Ø80 mm CAD Mecanum Wheels */}
          <group position={[0, snap.yAB, -snap.span * 0.5]}>
            <CadBRBogie
              baseIdx={0}
              accentColor="#dc2626"
              wheelAccentColor="#b91c1c"
              rW={rW}
              wheelRefs={wheelRefs}
              motorSpinRefs={motorSpinRefs}
              collarRef={collarFRef}
            />
          </group>
          <group position={[0, snap.yCD, snap.span * 0.5]}>
            <CadBRBogie
              baseIdx={4}
              accentColor="#dc2626"
              wheelAccentColor="#b91c1c"
              rW={rW}
              wheelRefs={wheelRefs}
              motorSpinRefs={motorSpinRefs}
              collarRef={collarRRef}
            />
          </group>
        </group>
      ) : (
        /* Conventional Rigid Ø80 mm Wheeled Chassis (shows genuine physical stall!) */
        <group position={[snap.baseX, snap.baseY + 0.12, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <group rotation={[(-snap.chassisPitchDeg * Math.PI) / 180, 0, 0]}>
            <mesh position={[0, 0.04, 0]} castShadow>
              <boxGeometry args={[0.50, 0.12, 0.48]} />
              <meshStandardMaterial {...convChassisMat} />
            </mesh>
            {([-0.26, 0.26] as const).map((wx, si) =>
              ([-0.18, 0.18] as const).map((wz, ai) => (
                <group key={`${wx}_${wz}`} position={[wx, -0.08, wz]} rotation={[-wheelAngle, 0, 0]}>
                  <CadMecanumWheel
                    radius={rW}
                    width={0.045}
                    slantSign={(si === 0 ? -1 : 1) * (ai === 0 ? -1 : 1)}
                    partId="br_wheels"
                    accentColor="#ef4444"
                  />
                </group>
              ))
            )}
            <Html position={[0, 0.22, 0]} center>
              <div className="step-badge step-badge--warn">Ø80 mm RIGID</div>
            </Html>
          </group>
        </group>
      )}

      {/* === PHYSICS DEBUG OVERLAYS === */}
      {snap.wheels.map((w) => (
        <group key={w.id}>
          {debug.rays && (
            <Line
              points={[[w.worldX, w.rayStartY, w.worldZ], [w.worldX, w.rayHitY ?? w.worldY - 0.1, w.worldZ]]}
              color={w.grounded ? '#10b981' : '#facc15'}
              lineWidth={1.2}
            />
          )}
          {debug.contacts && w.contactPoint && (
            <mesh position={w.contactPoint}>
              <sphereGeometry args={[0.016, 10, 10]} />
              <meshBasicMaterial color={w.penetrationMm > 1 ? '#ef4444' : w.grounded ? '#10b981' : '#94a3b8'} />
            </mesh>
          )}
          {debug.normals && w.contactPoint && (
            <Line
              points={[
                w.contactPoint,
                [
                  w.contactPoint[0] + w.normal[0] * 0.14,
                  w.contactPoint[1] + w.normal[1] * 0.14,
                  w.contactPoint[2] + w.normal[2] * 0.14,
                ],
              ]}
              color="#22c55e"
              lineWidth={2}
            />
          )}
          {debug.forces && w.grounded && w.contactPoint && (
            <Line
              points={[
                w.contactPoint,
                [w.contactPoint[0], w.contactPoint[1] + w.loadN * 0.005, w.contactPoint[2]],
              ]}
              color="#f97316"
              lineWidth={3}
            />
          )}
        </group>
      ))}

      {/* CG Plumb Line */}
      {debug.cg && (
        <group>
          <mesh position={[snap.cgWorldX, snap.cgWorldY, 0]}>
            <sphereGeometry args={[0.036, 14, 14]} />
            <meshStandardMaterial
              color={snap.cgMarginMm >= 15 ? '#10b981' : '#ef4444'}
              emissive={snap.cgMarginMm >= 15 ? '#10b981' : '#ef4444'}
              emissiveIntensity={0.6}
            />
          </mesh>
          <Line
            points={[[snap.cgWorldX, snap.cgWorldY, 0], [snap.cgWorldX, snap.baseY, 0]]}
            color={snap.cgMarginMm >= 15 ? '#10b981' : '#ef4444'}
            lineWidth={2}
            dashed
            dashSize={0.04}
            gapSize={0.03}
          />
        </group>
      )}

      {/* Velocity Vector */}
      {debug.velocity && Math.hypot(snap.chassisVelX, snap.chassisVelY) > 0.02 && (
        <Line
          points={[
            [snap.chassisX, snap.hCh + 0.14, 0],
            [snap.chassisX + snap.chassisVelX * 0.6, snap.hCh + 0.14 + snap.chassisVelY * 0.6, 0],
          ]}
          color="#38bdf8"
          lineWidth={3}
        />
      )}
    </group>
  );
}

function BenchDriver({
  engine,
  onSnap,
}: {
  engine: StairBenchEngine;
  onSnap: (s: BenchSnapshot) => void;
}) {
  useFrame((_, rawDt) => {
    engine.tickFrame(rawDt);
    onSnap(engine.getSnapshot());
  });
  return null;
}

export function StairBenchPage({
  onNavigate,
}: {
  onNavigate: (route: PageRoute) => void;
}) {
  const engineRef = useRef<StairBenchEngine | null>(null);
  const [snap, setSnap] = useState<BenchSnapshot | null>(null);
  const [debug, setDebug] = useState<DebugFlags>({
    colliders: true,
    contacts: true,
    normals: true,
    rays: true,
    cg: true,
    velocity: true,
    forces: true,
  });

  useEffect(() => {
    const engine = new StairBenchEngine();
    engineRef.current = engine;
    engine.init().then(() => setSnap(engine.getSnapshot()));
  }, []);

  const toggle = (k: keyof DebugFlags) => setDebug((d) => ({ ...d, [k]: !d[k] }));

  if (!snap || !engineRef.current) {
    return (
      <div className="sb-loading">Initializing 120 Hz Rapier CCD Stair Test Bench...</div>
    );
  }

  const engine = engineRef.current;

  return (
    <div className="sb-shell">
      <header className="sb-header">
        <div>
          <h1>STAIR CLIMBING PHYSICS TEST BENCH</h1>
          <span>120 Hz Rapier 3D • CCD Enabled • 16 Solver Iterations • Exact 150×300×1000 mm Step Colliders</span>
        </div>
        <PageNav active="stairs" onNavigate={onNavigate} />
      </header>

      <div className="sb-grid">
        {/* LEFT CONTROLS & DEBUG TOGGLES */}
        <aside className="sb-pane">
          <section className="sb-sec">
            <h2>TEST ACTIONS</h2>
            <div className="sb-btn-stack">
              <button type="button" className="sb-btn sb-btn--pri" onClick={() => { engine.start('climb'); setSnap(engine.getSnapshot()); }}>
                <ArrowUp size={14} /> Test Climb (0 → 600 mm)
              </button>
              <button type="button" className="sb-btn sb-btn--pri" onClick={() => { engine.start('descend'); setSnap(engine.getSnapshot()); }}>
                <ArrowDown size={14} /> Test Descend (600 → 0 mm)
              </button>
              <div className="sb-row">
                {snap.status === 'RUNNING' ? (
                  <button type="button" className="sb-btn" onClick={() => { engine.pause(); setSnap(engine.getSnapshot()); }}><Pause size={13} /> Pause</button>
                ) : (
                  <button type="button" className="sb-btn" onClick={() => { engine.resume(); setSnap(engine.getSnapshot()); }}><Play size={13} /> Resume</button>
                )}
                <button type="button" className="sb-btn" onClick={() => { engine.resetRobot(); setSnap(engine.getSnapshot()); }}><RotateCcw size={13} /> Reset</button>
              </div>
              <div className="sb-row">
                {[0.25, 0.5, 1, 2].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`sb-spd ${snap.speed === sp ? 'is-on' : ''}`}
                    onClick={() => { engine.setSpeed(sp); setSnap(engine.getSnapshot()); }}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="sb-sec">
            <h2>ROBOT MECHANISM</h2>
            <select
              className="sb-select"
              value={snap.mode}
              onChange={(e) => { engine.setConfig({ mode: e.target.value as StairMode }); setSnap(engine.getSnapshot()); }}
              aria-label="Robot climb mechanism"
            >
              <option value="br04_bogie">BR / 04 FAST (Lead-Screw Bogie)</option>
              <option value="conventional_wheels">Conventional Ø80 mm Rigid Wheels (Proof)</option>
            </select>

            <h2 style={{ marginTop: 10 }}>PAYLOAD SCENARIO</h2>
            <select
              className="sb-select"
              value={snap.payload}
              onChange={(e) => { engine.setConfig({ payload: e.target.value as BenchPayload }); setSnap(engine.getSnapshot()); }}
              aria-label="Test payload"
            >
              {(Object.keys(PAYLOAD_CONFIG) as BenchPayload[]).map((k) => (
                <option key={k} value={k}>{PAYLOAD_CONFIG[k].label}</option>
              ))}
            </select>

            <label className="sb-chk">
              <input
                type="checkbox"
                checked={snap.liftArmHigh}
                onChange={(e) => { engine.setConfig({ liftArmHigh: e.target.checked }); setSnap(engine.getSnapshot()); }}
              />
              <span>Lift Arm High While Climbing</span>
            </label>
          </section>

          <section className="sb-sec">
            <h2><Bug size={12} /> PHYSICS DEBUG LAYERS</h2>
            <div className="sb-dbg-grid">
              {(Object.keys(debug) as Array<keyof DebugFlags>).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`sb-dbg-btn ${debug[k] ? 'is-on' : ''}`}
                  aria-pressed={debug[k]}
                  onClick={() => toggle(k)}
                >
                  {k.toUpperCase()}
                </button>
              ))}
            </div>
          </section>
        </aside>

        {/* CENTER 3D BENCH VIEWPORT */}
        <main className="sb-stage">
          <div className={`sb-status-bar sb-status--${snap.status.toLowerCase()}`}>
            {snap.status === 'SUCCESS' ? <CheckCircle2 size={15} /> : snap.status === 'STALLED' || snap.status === 'TIPPED' ? <AlertTriangle size={15} /> : null}
            <strong>{snap.status}</strong>
            <span>{snap.phaseLabel}</span>
          </div>
          <div className="sb-canvas-wrap">
            <Canvas
              shadows
              dpr={[1, 2]}
              camera={{ position: [0.55, 1.35, 3.65], fov: 40 }}
              gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
            >
              <color attach="background" args={['#0d1016']} />
              <hemisphereLight args={['#f8fafc', '#1e293b', 1.1]} />
              <directionalLight position={[3, 6, 4]} intensity={1.8} castShadow />
              <directionalLight position={[-3, 3, -3]} intensity={0.65} color="#bfdbfe" />
              <Environment resolution={128} frames={1}>
                <Lightformer form="rect" intensity={1.6} position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 12, 1]} color="#ffffff" />
                <Lightformer form="ring" intensity={0.9} position={[-5, 3, 5]} scale={4} color="#bfdbfe" />
                <Lightformer form="ring" intensity={0.9} position={[5, 3, -5]} scale={4} color="#fee2e2" />
              </Environment>
              <gridHelper args={[6, 24, '#334155', '#1e293b']} position={[0, -0.002, 0]} />
              <BenchScene engine={engine} snap={snap} debug={debug} />
              <BenchDriver engine={engine} onSnap={setSnap} />
              <OrbitControls makeDefault target={[0.45, 0.35, 0]} enableDamping />
            </Canvas>
          </div>
          <div className="sb-diag-bar">
            <strong>Engineering Diagnosis:</strong> {snap.diagnosis}
          </div>
        </main>

        {/* RIGHT TELEMETRY & PER-WHEEL CONTACTS */}
        <aside className="sb-pane">
          <section className="sb-sec">
            <h2>BENCH METRICS</h2>
            <dl className="sb-dl">
              <div><dt>Success Rate</dt><dd>{snap.successRatePct}% ({snap.successes}/{snap.attempts})</dd></div>
              <div><dt>Collision Errors</dt><dd className={snap.collisionErrors === 0 ? 'ok' : 'bad'}>{snap.collisionErrors}</dd></div>
              <div><dt>Max Penetration</dt><dd className={snap.maxPenetrationMm < 1 ? 'ok' : 'bad'}>{snap.maxPenetrationMm.toFixed(2)} mm</dd></div>
              <div><dt>Max Chassis Tilt</dt><dd>{snap.maxTiltDeg.toFixed(2)}°</dd></div>
              <div><dt>Motor Torque</dt><dd>{snap.motorTorqueNm.toFixed(2)} N·m</dd></div>
              <div><dt>Lift Force</dt><dd>{snap.liftForceN.toFixed(0)} N</dd></div>
              <div><dt>Wheel Slip Ratio</dt><dd>{snap.wheelSlipPct.toFixed(1)}%</dd></div>
              <div><dt>CG Margin</dt><dd className={snap.cgMarginMm >= 15 ? 'ok' : 'bad'}>{snap.cgMarginMm.toFixed(1)} mm</dd></div>
              <div><dt>Climbing Time</dt><dd>{snap.time.toFixed(2)} s</dd></div>
              <div><dt>Total Mass</dt><dd>{snap.totalMassKg.toFixed(2)} kg</dd></div>
            </dl>
          </section>

          <section className="sb-sec">
            <h2>PER-WHEEL CONTACTS (8 WHEELS)</h2>
            <table className="sb-table">
              <thead>
                <tr><th>Wheel</th><th>State</th><th>Pen (mm)</th><th>Load (N)</th></tr>
              </thead>
              <tbody>
                {snap.wheels.map((w) => (
                  <tr key={w.id}>
                    <td><strong>{w.id}</strong></td>
                    <td className={w.grounded ? 'ok' : 'warn'}>{w.grounded ? 'GND' : 'AIR'}</td>
                    <td className={w.penetrationMm > 1 ? 'bad' : 'ok'}>{w.penetrationMm.toFixed(2)}</td>
                    <td>{w.loadN.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </aside>
      </div>
    </div>
  );
}
