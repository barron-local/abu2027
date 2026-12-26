import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SimEngine } from '../sim/simEngine.ts';
import type { RobotId } from '../sim/types.ts';
import { simActions, useSimStore } from '../store/useSimStore.ts';
import { CameraRig } from './CameraRig.tsx';
import { FieldMesh } from './FieldMesh.tsx';
import { GameObjectsMesh } from './GameObjectsMesh.tsx';
import { BuilderRobotModel, TransporterRobotModel } from './RobotModels.tsx';

function PathLines({ engine }: { engine: SimEngine }) {
  const lines = useMemo(() => {
    const out: Record<RobotId, THREE.Line> = {} as Record<RobotId, THREE.Line>;
    for (const id of ['red_TR', 'red_BR', 'blue_TR', 'blue_BR'] as RobotId[]) {
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.LineBasicMaterial({
        color: id.startsWith('red') ? '#ef4444' : '#3b82f6',
        transparent: true,
        opacity: 0.72,
      });
      out[id] = new THREE.Line(geo, mat);
    }
    return out;
  }, []);

  useFrame(() => {
    for (const r of engine.getRobots()) {
      const line = lines[r.id];
      if (!line) continue;
      if (r.pathWaypoints.length === 0) {
        line.geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
        continue;
      }
      const pts: number[] = [r.pos.x, r.pos.y + 0.08, r.pos.z];
      for (const wp of r.pathWaypoints) {
        pts.push(wp.x, r.pos.y + 0.08, wp.z);
      }
      line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      line.geometry.computeBoundingSphere();
    }
  });

  return (
    <group>
      {(['red_TR', 'red_BR', 'blue_TR', 'blue_BR'] as RobotId[]).map((id) => (
        <primitive key={id} object={lines[id]} />
      ))}
    </group>
  );
}

function SimDriver({ engine }: { engine: SimEngine }) {
  const uiTimer = useRef(0);
  const setSnapshot = useSimStore((s) => s.setSnapshot);

  useFrame((_, rawDt) => {
    engine.tickFrame(rawDt);
    uiTimer.current += rawDt;
    if (uiTimer.current >= 0.1) {
      uiTimer.current = 0;
      setSnapshot(engine.getSnapshot());
    }
  });

  return null;
}

export function SimScene() {
  const engineRef = useRef<SimEngine | null>(null);
  const ready = useSimStore((s) => s.ready);
  const snapshot = useSimStore((s) => s.snapshot);
  const overlays = useSimStore((s) => s.overlays);
  const setReady = useSimStore((s) => s.setReady);
  const setError = useSimStore((s) => s.setError);
  const setSnapshot = useSimStore((s) => s.setSnapshot);

  useEffect(() => {
    let cancelled = false;
    const engine = new SimEngine();
    engineRef.current = engine;

    engine
      .init()
      .then(() => {
        if (cancelled) return;
        simActions.start = () => {
          engine.startMatch();
          setSnapshot(engine.getSnapshot());
        };
        simActions.pause = () => {
          engine.pause();
          setSnapshot(engine.getSnapshot());
        };
        simActions.resume = () => {
          engine.resume();
          setSnapshot(engine.getSnapshot());
        };
        simActions.reset = () => {
          engine.resetMatch();
          setSnapshot(engine.getSnapshot());
        };
        simActions.restart = () => {
          engine.restart();
          setSnapshot(engine.getSnapshot());
        };
        simActions.setSpeed = (s) => {
          engine.setSpeed(s);
          setSnapshot(engine.getSnapshot());
        };
        simActions.setStrategies = (red, blue) => {
          engine.setStrategies(red, blue);
          setSnapshot(engine.getSnapshot());
        };
        simActions.setRulePreset = (preset) => {
          engine.setRulePreset(preset);
          setSnapshot(engine.getSnapshot());
        };
        setSnapshot(engine.getSnapshot());
        setReady(true);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [setReady, setError, setSnapshot]);

  const getRobot = (id: RobotId) => engineRef.current?.getRobots().find((r) => r.id === id);
  const getHeldKind = (id: string) => engineRef.current?.getObjects().find((o) => o.id === id)?.kind;

  return (
    <div className="canvas-wrap">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [-11.8, 10.6, 12.2], fov: 44, near: 0.1, far: 80 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
      >
        <color attach="background" args={['#0d1016']} />
        <fog attach="fog" args={['#0d1016', 22, 46]} />

        {/* Calibrated Arena Studio Lighting */}
        <hemisphereLight args={['#f8fafc', '#1e293b', 0.95]} />
        <directionalLight
          position={[8, 15, 10]}
          intensity={1.9}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-8}
          shadow-camera-right={8}
          shadow-camera-top={8}
          shadow-camera-bottom={-8}
          shadow-camera-near={1}
          shadow-camera-far={34}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-9, 9, -8]} intensity={0.65} color="#dbeafe" />
        <pointLight position={[0, 5.5, 0]} intensity={1.1} distance={14} decay={2} color="#fef3c7" />

        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={1.6} position={[0, 8, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[16, 16, 1]} color="#ffffff" />
          <Lightformer form="ring" intensity={0.9} position={[-6, 4, 6]} scale={5} color="#bfdbfe" />
          <Lightformer form="ring" intensity={0.9} position={[6, 4, -6]} scale={5} color="#fee2e2" />
        </Environment>

        <FieldMesh
          showLabels={overlays.labels}
          showGrid={overlays.grid}
          towers={snapshot?.towers}
        />

        {ready && engineRef.current && (
          <>
            <SimDriver engine={engineRef.current} />
            <GameObjectsMesh getObjects={() => engineRef.current!.getObjects()} />
            <TransporterRobotModel
              id="red_TR"
              team="red"
              getRobotState={() => getRobot('red_TR')}
              getHeldKind={getHeldKind}
              showStartBounds={overlays.startBounds}
              showLabels={overlays.labels}
            />
            <BuilderRobotModel
              id="red_BR"
              team="red"
              getRobotState={() => getRobot('red_BR')}
              getHeldKind={getHeldKind}
              showCG={overlays.cgVectors}
              showStartBounds={overlays.startBounds}
              showLabels={overlays.labels}
            />
            <TransporterRobotModel
              id="blue_TR"
              team="blue"
              getRobotState={() => getRobot('blue_TR')}
              getHeldKind={getHeldKind}
              showStartBounds={overlays.startBounds}
              showLabels={overlays.labels}
            />
            <BuilderRobotModel
              id="blue_BR"
              team="blue"
              getRobotState={() => getRobot('blue_BR')}
              getHeldKind={getHeldKind}
              showCG={overlays.cgVectors}
              showStartBounds={overlays.startBounds}
              showLabels={overlays.labels}
            />
            {overlays.paths && <PathLines engine={engineRef.current} />}
          </>
        )}

        <CameraRig getRobotById={getRobot} />
      </Canvas>
    </div>
  );
}
