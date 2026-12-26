import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createEarthBlockTexture(colorHex: string, teamLabel: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle corrugated cardboard horizontal flutes
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 2;
  for (let y = 8; y < 256; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Border frame & corner reinforcements
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);

  // Packaging tape cross strip
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(114, 0, 28, 256);

  // Subtle industrial emblem
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.font = '700 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('EARTH', 128, 122);
  ctx.font = '600 16px monospace';
  ctx.fillText(teamLabel, 128, 146);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createSkyFaceTexture(colorHex: string, label: string, darkText = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = darkText ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 232, 232);

  // Corner suction guide dots
  ctx.fillStyle = darkText ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.25)';
  for (const x of [36, 220]) {
    for (const y of [36, 220]) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = darkText ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.75)';
  ctx.font = '700 32px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Authentic Mikasa V300W inspired yellow/blue volleyball texture for the Mustika artifact.
 */
export function createMustikaTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 256);

  // Dynamic curved blue bands reminiscent of V300W
  ctx.fillStyle = '#0369a1';
  ctx.beginPath();
  ctx.moveTo(0, 60);
  ctx.bezierCurveTo(140, 10, 260, 120, 512, 60);
  ctx.lineTo(512, 118);
  ctx.bezierCurveTo(260, 178, 140, 68, 0, 118);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 168);
  ctx.bezierCurveTo(180, 238, 340, 148, 512, 198);
  ctx.lineTo(512, 232);
  ctx.bezierCurveTo(340, 182, 180, 256, 0, 206);
  ctx.closePath();
  ctx.fill();

  // Panel seam lines
  ctx.strokeStyle = 'rgba(15,23,42,0.22)';
  ctx.lineWidth = 3;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo((i * 512) / 6, 0);
    ctx.lineTo((i * 512) / 6, 256);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(15,23,42,0.72)';
  ctx.font = '700 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MUSTIKA', 256, 142);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createRampStripeTexture(baseColor: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 160);

  // Subtle grip texture chevrons showing uphill direction (-X)
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 10;
  for (let x = 40; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x + 22, 24);
    ctx.lineTo(x, 80);
    ctx.lineTo(x + 22, 136);
    ctx.stroke();
  }

  // Edge stripes
  ctx.fillStyle = 'rgba(15,23,42,0.25)';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 150, 512, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createSharedGridTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f5f0c8';
  ctx.fillRect(0, 0, 512, 512);

  const pad = 42;
  const cell = (512 - pad * 2) / 5;
  ctx.strokeStyle = 'rgba(100, 62, 0, 0.35)';
  ctx.lineWidth = 3;
  for (let r = 0; r < 5; r++) {
    for (let col = 0; col < 5; col++) {
      const isActive =
        (r === 0 && (col === 0 || col === 2 || col === 4)) ||
        (r === 1 && (col === 1 || col === 3)) ||
        (r === 2 && (col === 0 || col === 4)) ||
        (r === 3 && (col === 1 || col === 3)) ||
        (r === 4 && (col === 0 || col === 2 || col === 4));
      if (isActive) {
        ctx.fillStyle = 'rgba(100, 62, 0, 0.08)';
        ctx.fillRect(pad + col * cell + 4, pad + r * cell + 4, cell - 8, cell - 8);
      }
      ctx.strokeRect(pad + col * cell, pad + r * cell, cell, cell);
    }
  }

  // Empty center cross
  ctx.strokeStyle = 'rgba(100, 62, 0, 0.25)';
  ctx.beginPath();
  ctx.moveTo(pad + 2 * cell + 14, pad + 2 * cell + 14);
  ctx.lineTo(pad + 3 * cell - 14, pad + 3 * cell - 14);
  ctx.moveTo(pad + 3 * cell - 14, pad + 2 * cell + 14);
  ctx.lineTo(pad + 2 * cell + 14, pad + 3 * cell - 14);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
