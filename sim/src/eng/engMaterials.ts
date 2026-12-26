import * as THREE from 'three';

export type EngMaterialPresetId =
  | 'aluminum_brushed'
  | 'steel_machined'
  | 'steel_stainless'
  | 'steel_galvanized'
  | 'rubber_tread'
  | 'plastic_abs'
  | 'plastic_nylon'
  | 'carbon_fiber'
  | 'brass_bronze'
  | 'pcb_fr4'
  | 'fastener_zinc';

export interface MaterialOverride {
  preset: EngMaterialPresetId;
  color: string;
  metalness: number;
  roughness: number;
  normalScale: number;
  textureScale: number;
}

export interface EngMaterialPreset {
  id: EngMaterialPresetId;
  label: string;
  baseColor: string;
  metalness: number;
  roughness: number;
  normalScale: number;
  defaultScale: number;
}

export const MATERIAL_PRESETS: EngMaterialPreset[] = [
  { id: 'aluminum_brushed', label: 'Brushed Aluminum (6061)', baseColor: '#cbd5e1', metalness: 0.88, roughness: 0.30, normalScale: 0.55, defaultScale: 2 },
  { id: 'steel_machined', label: 'Machined Carbon Steel', baseColor: '#64748b', metalness: 0.90, roughness: 0.36, normalScale: 0.65, defaultScale: 2 },
  { id: 'steel_stainless', label: 'Stainless Steel (304)', baseColor: '#e2e8f0', metalness: 0.95, roughness: 0.20, normalScale: 0.35, defaultScale: 2 },
  { id: 'steel_galvanized', label: 'Galvanized Steel', baseColor: '#94a3b8', metalness: 0.82, roughness: 0.44, normalScale: 0.75, defaultScale: 2 },
  { id: 'rubber_tread', label: 'Tire Rubber / EPDM', baseColor: '#1e2024', metalness: 0.04, roughness: 0.90, normalScale: 1.25, defaultScale: 3 },
  { id: 'plastic_abs', label: 'ABS Engineering Plastic', baseColor: '#dc2626', metalness: 0.05, roughness: 0.54, normalScale: 0.35, defaultScale: 2 },
  { id: 'plastic_nylon', label: 'Nylon (PA6)', baseColor: '#0f766e', metalness: 0.04, roughness: 0.46, normalScale: 0.25, defaultScale: 2 },
  { id: 'carbon_fiber', label: 'Carbon Fiber (3K Twill)', baseColor: '#1f2937', metalness: 0.28, roughness: 0.32, normalScale: 0.85, defaultScale: 4 },
  { id: 'brass_bronze', label: 'Brass / Bronze (Lead Screw)', baseColor: '#d9a441', metalness: 0.90, roughness: 0.26, normalScale: 0.65, defaultScale: 3 },
  { id: 'pcb_fr4', label: 'FR-4 PCB Solder Mask', baseColor: '#14532d', metalness: 0.18, roughness: 0.48, normalScale: 0.55, defaultScale: 1 },
  { id: 'fastener_zinc', label: 'Zinc-Plated Fastener', baseColor: '#d4d4d8', metalness: 0.92, roughness: 0.24, normalScale: 0.3, defaultScale: 1 },
];

export function getPreset(id: EngMaterialPresetId): EngMaterialPreset {
  return MATERIAL_PRESETS.find((p) => p.id === id) ?? MATERIAL_PRESETS[0];
}

export function defaultMaterialForPart(partId: string): MaterialOverride {
  let preset: EngMaterialPresetId = 'aluminum_brushed';
  let color: string | undefined;

  if (partId.includes('main_frame') || partId.includes('chassis')) {
    preset = 'steel_machined';
    color = '#334155';
  } else if (partId.includes('buffer_tray')) {
    preset = 'aluminum_brushed';
    color = '#94a3b8';
  } else if (partId.includes('sliding_beam')) {
    preset = 'aluminum_brushed';
    color = '#cbd5e1';
  } else if (partId.includes('mounting_plates')) {
    preset = 'steel_galvanized';
    color = '#64748b';
  } else if (partId.includes('drive_motors') || partId.includes('lift_motors')) {
    preset = 'steel_machined';
    color = '#475569';
  } else if (partId.includes('gearbox_shaft')) {
    preset = 'steel_stainless';
    color = '#e2e8f0';
  } else if (partId.includes('wheels')) {
    preset = 'rubber_tread';
    color = '#18181b';
  } else if (partId.includes('lift_columns')) {
    preset = 'aluminum_brushed';
    color = '#dce3ea';
  } else if (partId.includes('guide_collars')) {
    preset = 'plastic_nylon';
    color = '#0f766e';
  } else if (partId.includes('arm_mount')) {
    preset = 'aluminum_brushed';
    color = '#94a3b8';
  } else if (partId.includes('upper_arm')) {
    preset = 'aluminum_brushed';
    color = '#cbd5e1';
  } else if (partId.includes('forearm')) {
    preset = 'carbon_fiber';
    color = '#1f2937';
  } else if (partId.includes('side_rails')) {
    preset = 'aluminum_brushed';
    color = '#cbd5e1';
  } else if (partId.includes('clamp_carriage')) {
    preset = 'carbon_fiber';
    color = '#1f2937';
  } else if (partId.includes('finger_left')) {
    preset = 'plastic_nylon';
    color = '#10b981';
  } else if (partId.includes('finger_right')) {
    preset = 'aluminum_brushed';
    color = '#94a3b8';
  } else if (partId.includes('rotary_shaft')) {
    preset = 'steel_stainless';
    color = '#e2e8f0';
  } else if (partId.includes('gripper_rails')) {
    preset = 'aluminum_brushed';
    color = '#cbd5e1';
  } else if (partId.includes('gripper_jaws')) {
    preset = 'plastic_nylon';
    color = '#10b981';
  } else if (partId.includes('wrist_servo')) {
    preset = 'plastic_abs';
    color = '#ea580c';
  } else if (partId.includes('battery')) {
    preset = 'plastic_abs';
    color = '#eab308';
  } else if (partId.includes('estop')) {
    preset = 'plastic_abs';
    color = '#dc2626';
  } else if (partId.includes('pdb')) {
    preset = 'pcb_fr4';
    color = '#15803d';
  } else if (partId.includes('lidar') || partId.includes('imu') || partId.includes('sensors')) {
    preset = 'plastic_abs';
    color = '#5b21b6';
  }

  const p = getPreset(preset);
  return {
    preset,
    color: color ?? p.baseColor,
    metalness: p.metalness,
    roughness: p.roughness,
    normalScale: p.normalScale,
    textureScale: p.defaultScale,
  };
}

interface TexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const cache = new Map<string, TexturePair>();

function makeTex(canvas: HTMLCanvasElement, repeat: number, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCanvas(s = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  return [c, c.getContext('2d')!];
}

/**
 * Deterministic procedural PBR texture generator (albedo + bump + roughness maps).
 * Never uses flat plastic colors for industrial parts.
 */
export function getMaterialTextures(preset: EngMaterialPresetId, scale = 2): TexturePair {
  const key = `${preset}_${scale}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const S = 256;
  const [cMap, mCtx] = makeCanvas(S);
  const [cBump, bCtx] = makeCanvas(S);
  const [cRough, rCtx] = makeCanvas(S);

  // Neutral bases
  mCtx.fillStyle = '#ffffff';
  mCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#808080';
  rCtx.fillRect(0, 0, S, S);

  if (preset === 'aluminum_brushed' || preset === 'steel_stainless' || preset === 'fastener_zinc') {
    // Crisp directional brushed grain
    for (let y = 0; y < S; y++) {
      const v = 225 + Math.round(Math.sin(y * 1.7) * 14 + ((y * 37) % 19) - 9);
      mCtx.fillStyle = `rgb(${v},${v},${v})`;
      mCtx.fillRect(0, y, S, 1);
      const b = 110 + ((y * 53) % 42);
      bCtx.fillStyle = `rgb(${b},${b},${b})`;
      bCtx.fillRect(0, y, S, 1);
      const r = preset === 'steel_stainless' ? 50 + ((y * 17) % 24) : 70 + ((y * 23) % 35);
      rCtx.fillStyle = `rgb(${r},${r},${r})`;
      rCtx.fillRect(0, y, S, 1);
    }
    // Subtle mill seam lines
    mCtx.strokeStyle = 'rgba(0,0,0,0.06)';
    for (let x = 32; x < S; x += 64) {
      mCtx.beginPath(); mCtx.moveTo(x, 0); mCtx.lineTo(x, S); mCtx.stroke();
    }
  } else if (preset === 'steel_machined') {
    // Subtle cross-hatch machined sheen
    for (let y = 0; y < S; y += 2) {
      const v = 205 + ((y * 29) % 30);
      mCtx.fillStyle = `rgb(${v},${v},${v})`;
      mCtx.fillRect(0, y, S, 2);
      const b = 100 + ((y * 41) % 56);
      bCtx.fillStyle = `rgb(${b},${b},${b})`;
      bCtx.fillRect(0, y, S, 2);
    }
    bCtx.strokeStyle = 'rgba(200,200,200,0.28)';
    for (let i = -S; i < S * 2; i += 28) {
      bCtx.beginPath(); bCtx.moveTo(i, 0); bCtx.lineTo(i + S, S); bCtx.stroke();
    }
  } else if (preset === 'steel_galvanized') {
    // Crystalline zinc spangle mosaic
    for (let i = 0; i < 65; i++) {
      const x = (i * 73) % S;
      const y = (i * 137) % S;
      const w = 18 + (i % 34);
      const h = 16 + ((i * 7) % 28);
      const v = 185 + ((i * 31) % 60);
      mCtx.fillStyle = `rgb(${v},${v},${v})`;
      mCtx.fillRect(x, y, w, h);
      bCtx.fillStyle = `rgb(${110 + (i % 45)},${110 + (i % 45)},${110 + (i % 45)})`;
      bCtx.fillRect(x, y, w, h);
      rCtx.fillStyle = `rgb(${95 + (i % 65)},${95 + (i % 65)},${95 + (i % 65)})`;
      rCtx.fillRect(x, y, w, h);
    }
  } else if (preset === 'rubber_tread') {
    // Heavy diagonal chevron tire tread pattern
    mCtx.fillStyle = '#d4d4d4';
    mCtx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#282828';
    bCtx.fillRect(0, 0, S, S);
    rCtx.fillStyle = '#dcdcdc';
    rCtx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 32) {
      for (let x = 0; x < S; x += 32) {
        mCtx.fillStyle = '#fafafa';
        mCtx.beginPath();
        mCtx.moveTo(x + 4, y + 4);
        mCtx.lineTo(x + 28, y + 14);
        mCtx.lineTo(x + 24, y + 28);
        mCtx.lineTo(x + 2, y + 18);
        mCtx.closePath();
        mCtx.fill();

        bCtx.fillStyle = '#efefef';
        bCtx.beginPath();
        bCtx.moveTo(x + 4, y + 4);
        bCtx.lineTo(x + 28, y + 14);
        bCtx.lineTo(x + 24, y + 28);
        bCtx.lineTo(x + 2, y + 18);
        bCtx.closePath();
        bCtx.fill();
      }
    }
  } else if (preset === 'carbon_fiber') {
    // Authentic 3K 2×2 twill carbon fiber weave
    const cell = 16;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const idx = ((x / cell) + (y / cell)) % 2 === 0;
        const grad = idx
          ? mCtx.createLinearGradient(x, y, x + cell, y)
          : mCtx.createLinearGradient(x, y, x, y + cell);
        grad.addColorStop(0, '#4b5563');
        grad.addColorStop(0.5, '#f3f4f6');
        grad.addColorStop(1, '#374151');
        mCtx.fillStyle = grad;
        mCtx.fillRect(x, y, cell, cell);

        bCtx.fillStyle = idx ? '#d0d0d0' : '#484848';
        bCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        rCtx.fillStyle = idx ? '#484848' : '#888888';
        rCtx.fillRect(x, y, cell, cell);
      }
    }
  } else if (preset === 'brass_bronze') {
    // Fine helical thread ridges mimicking TR8×8 lead screw
    for (let y = 0; y < S; y += 8) {
      mCtx.fillStyle = y % 16 === 0 ? '#ffffff' : '#d6c18f';
      mCtx.fillRect(0, y, S, 4);
      bCtx.fillStyle = y % 16 === 0 ? '#f0f0f0' : '#323232';
      bCtx.fillRect(0, y, S, 4);
      rCtx.fillStyle = y % 16 === 0 ? '#404040' : '#969696';
      rCtx.fillRect(0, y, S, 4);
    }
  } else if (preset === 'pcb_fr4') {
    // Copper PCB traces + silkscreen vias
    mCtx.fillStyle = '#d4f5dd';
    mCtx.fillRect(0, 0, S, S);
    mCtx.strokeStyle = '#9ce6b3';
    mCtx.lineWidth = 4;
    bCtx.strokeStyle = '#e0e0e0';
    bCtx.lineWidth = 4;
    for (let i = 16; i < S; i += 24) {
      mCtx.beginPath(); mCtx.moveTo(0, i); mCtx.lineTo(S - 40, i); mCtx.lineTo(S - 20, i + 20); mCtx.stroke();
      bCtx.beginPath(); bCtx.moveTo(0, i); bCtx.lineTo(S - 40, i); bCtx.lineTo(S - 20, i + 20); bCtx.stroke();
    }
    // Gold pads
    mCtx.fillStyle = '#fbbf24';
    for (let y = 24; y < S; y += 48) {
      for (let x = 24; x < S; x += 48) {
        mCtx.beginPath(); mCtx.arc(x, y, 5, 0, Math.PI * 2); mCtx.fill();
      }
    }
  } else {
    // Micro-stipple ABS / Nylon engineering plastic
    for (let i = 0; i < 1800; i++) {
      const x = (i * 97) % S;
      const y = (i * 193) % S;
      const b = 112 + (i % 34);
      bCtx.fillStyle = `rgb(${b},${b},${b})`;
      bCtx.fillRect(x, y, 2, 2);
      const r = preset === 'plastic_nylon' ? 108 + (i % 24) : 132 + (i % 26);
      rCtx.fillStyle = `rgb(${r},${r},${r})`;
      rCtx.fillRect(x, y, 2, 2);
    }
  }

  const pair: TexturePair = {
    map: makeTex(cMap, scale, true),
    bumpMap: makeTex(cBump, scale, false),
    roughnessMap: makeTex(cRough, scale, false),
  };
  cache.set(key, pair);
  return pair;
}
