import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COLORS, FIELD } from '../sim/fieldSpec.ts';
import type { GameObjectState } from '../sim/types.ts';
import {
  createEarthBlockTexture,
  createMustikaTexture,
  createSkyFaceTexture,
} from './textures.ts';

/**
 * Renders all 53 dynamic rigid-body game objects directly from Rapier physics state:
 * - 40 Earth Blocks (20 Red, 20 Blue, 350³ mm)
 * - 12 Sky Blocks (200³ mm, +Y local = Red, -Y local = Blue, sides = cream)
 * - 1 Mustika volleyball (Mikasa V300W Ø210 mm)
 */
export function GameObjectsMesh({
  getObjects,
}: {
  getObjects: () => GameObjectState[];
}) {
  const meshRefs = useRef<Map<string, THREE.Mesh>>(new Map());

  const assets = useMemo(() => {
    const earthRedTex = createEarthBlockTexture(COLORS.earthRed, 'RED');
    const earthBlueTex = createEarthBlockTexture(COLORS.earthBlue, 'BLUE');
    const skyRedTex = createSkyFaceTexture(COLORS.earthRed, 'RED');
    const skyBlueTex = createSkyFaceTexture(COLORS.earthBlue, 'BLUE');
    const skySideTex = createSkyFaceTexture(COLORS.skyNeutral, 'SKY', true);
    const mustikaTex = createMustikaTexture();

    const earthRedMat = new THREE.MeshStandardMaterial({
      map: earthRedTex,
      roughness: 0.78,
      metalness: 0.04,
    });
    const earthBlueMat = new THREE.MeshStandardMaterial({
      map: earthBlueTex,
      roughness: 0.78,
      metalness: 0.04,
    });

    // BoxGeometry material order: +X, -X, +Y (RED), -Y (BLUE), +Z, -Z
    const sideMat = new THREE.MeshStandardMaterial({
      map: skySideTex,
      roughness: 0.72,
      metalness: 0.05,
    });
    const skyMaterials = [
      sideMat,
      sideMat,
      new THREE.MeshStandardMaterial({ map: skyRedTex, roughness: 0.65, metalness: 0.06 }),
      new THREE.MeshStandardMaterial({ map: skyBlueTex, roughness: 0.65, metalness: 0.06 }),
      sideMat,
      sideMat,
    ];

    const mustikaMat = new THREE.MeshStandardMaterial({
      map: mustikaTex,
      roughness: 0.42,
      metalness: 0.08,
    });

    const earthGeo = new THREE.BoxGeometry(FIELD.EARTH_SIZE, FIELD.EARTH_SIZE, FIELD.EARTH_SIZE);
    const skyGeo = new THREE.BoxGeometry(FIELD.SKY_SIZE, FIELD.SKY_SIZE, FIELD.SKY_SIZE);
    const mustikaGeo = new THREE.SphereGeometry(FIELD.MUSTIKA_RADIUS, 32, 24);

    return { earthRedMat, earthBlueMat, skyMaterials, mustikaMat, earthGeo, skyGeo, mustikaGeo };
  }, []);

  useFrame(() => {
    const objs = getObjects();
    for (const o of objs) {
      const m = meshRefs.current.get(o.id);
      if (!m) continue;
      if (o.outOfBounds) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(o.pos.x, o.pos.y, o.pos.z);
      m.quaternion.set(o.quat.x, o.quat.y, o.quat.z, o.quat.w);
    }
  });

  const initialObjs = getObjects();

  return (
    <group name="game_objects">
      {initialObjs.map((o) => {
        if (o.kind === 'earth') {
          return (
            <mesh
              key={o.id}
              ref={(el) => { if (el) meshRefs.current.set(o.id, el); }}
              geometry={assets.earthGeo}
              material={o.team === 'red' ? assets.earthRedMat : assets.earthBlueMat}
              castShadow
              receiveShadow
            />
          );
        }
        if (o.kind === 'sky') {
          return (
            <mesh
              key={o.id}
              ref={(el) => { if (el) meshRefs.current.set(o.id, el); }}
              geometry={assets.skyGeo}
              material={assets.skyMaterials}
              castShadow
              receiveShadow
            />
          );
        }
        return (
          <mesh
            key={o.id}
            ref={(el) => { if (el) meshRefs.current.set(o.id, el); }}
            geometry={assets.mustikaGeo}
            material={assets.mustikaMat}
            castShadow
            receiveShadow
          />
        );
      })}
    </group>
  );
}
