import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CameraPreset, RobotId, RobotState } from '../sim/types.ts';
import { useSimStore } from '../store/useSimStore.ts';

const PRESET_VIEWS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [-11.8, 10.6, 12.2], target: [0, 0.35, 0] },
  top: { pos: [0, 21.0, 0.01], target: [0, 0, 0] },
  side: { pos: [0, 3.2, 15.6], target: [0, 0.65, 0] },
  red: { pos: [-6.8, 5.2, -9.2], target: [-0.8, 0.4, -2.5] },
  blue: { pos: [-6.8, 5.2, 9.2], target: [-0.8, 0.4, 2.5] },
};

export function CameraRig({
  getRobotById,
}: {
  getRobotById: (id: RobotId) => RobotState | undefined;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const preset = useSimStore((s) => s.cameraPreset);
  const nonce = useSimStore((s) => s.cameraNonce);

  const transitionRef = useRef<{
    active: boolean;
    goalPos: THREE.Vector3;
    goalTarget: THREE.Vector3;
  }>({
    active: false,
    goalPos: new THREE.Vector3(-9.2, 8.8, 9.6),
    goalTarget: new THREE.Vector3(0, 0.35, 0),
  });

  const cineAngleRef = useRef(0);

  useEffect(() => {
    if (preset === 'free' || preset === 'cinematic' || preset.startsWith('follow_')) {
      transitionRef.current.active = false;
      return;
    }
    const v = PRESET_VIEWS[preset];
    if (!v) return;
    transitionRef.current.goalPos.set(...v.pos);
    transitionRef.current.goalTarget.set(...v.target);
    transitionRef.current.active = true;
  }, [preset, nonce]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const controls = controlsRef.current;
    if (!controls) return;

    if (preset === 'cinematic') {
      cineAngleRef.current += dt * 0.14;
      const r = 11.4;
      const y = 6.2 + Math.sin(cineAngleRef.current * 0.7) * 1.4;
      const gx = Math.cos(cineAngleRef.current) * r;
      const gz = Math.sin(cineAngleRef.current) * r;
      camera.position.lerp(new THREE.Vector3(gx, y, gz), Math.min(1, dt * 3));
      controls.target.lerp(new THREE.Vector3(0, 0.6, 0), Math.min(1, dt * 3));
      controls.update();
      return;
    }

    if (preset.startsWith('follow_')) {
      const id = preset.replace('follow_', '') as RobotId;
      const r = getRobotById(id);
      if (r) {
        const targetPos = new THREE.Vector3(r.pos.x, r.pos.y + 0.35, r.pos.z);
        const offset = new THREE.Vector3(
          Math.sin(r.yaw) * 2.1,
          1.45,
          Math.cos(r.yaw) * 2.1
        );
        const desiredCam = targetPos.clone().add(offset);
        camera.position.lerp(desiredCam, Math.min(1, dt * 4.5));
        controls.target.lerp(targetPos, Math.min(1, dt * 6));
        controls.update();
      }
      return;
    }

    if (transitionRef.current.active) {
      const alpha = Math.min(1, dt * 5.2);
      camera.position.lerp(transitionRef.current.goalPos, alpha);
      controls.target.lerp(transitionRef.current.goalTarget, alpha);
      if (
        camera.position.distanceTo(transitionRef.current.goalPos) < 0.04 &&
        controls.target.distanceTo(transitionRef.current.goalTarget) < 0.04
      ) {
        transitionRef.current.active = false;
      }
      controls.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.5}
      maxDistance={26}
      maxPolarAngle={Math.PI * 0.485}
      onStart={() => {
        transitionRef.current.active = false;
        if (preset !== 'free') {
          useSimStore.getState().setCameraPreset('free');
        }
      }}
    />
  );
}
