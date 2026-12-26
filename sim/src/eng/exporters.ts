import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { EngRobotType, PartSpec } from './partsCatalog.ts';
import type { DesignParams, EngTelemetry } from './engMath.ts';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Exports Bill of Materials (BOM) as RFC-4180 CSV (Excel / Google Sheets compatible).
 */
export function exportBOMCsv(robot: EngRobotType, parts: PartSpec[]): void {
  const headers = [
    'Assembly Step',
    'Part Number',
    'Category',
    'Part Name',
    'Qty',
    'Unit Weight (kg)',
    'Total Weight (kg)',
    'Dimensions (mm)',
    'Material',
    'Joint Type',
    'Movement Range',
    'Confidence',
    'Manufacturing Notes',
  ];
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = parts
    .slice()
    .sort((a, b) => a.assemblyStep - b.assemblyStep || a.partNumber.localeCompare(b.partNumber))
    .map((p) =>
      [
        p.assemblyStep,
        p.partNumber,
        p.category.toUpperCase(),
        p.name,
        p.qty,
        p.estimatedWeightKg.toFixed(2),
        (p.estimatedWeightKg * p.qty).toFixed(2),
        p.dimensionsMm,
        p.material,
        p.jointType,
        p.movementRange,
        p.confidence,
        p.manufacturingNotes,
      ]
        .map(esc)
        .join(',')
    );

  const totalMass = parts.reduce((s, p) => s + p.estimatedWeightKg * p.qty, 0);
  rows.push(`"","","","","TOTAL EST.","","${totalMass.toFixed(2)}","","","","","Estimated","Verify on physical scale"`);

  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `ABU2027-${robot}-BOM.csv`);
}

/**
 * Exports a clean printable HTML Technical Drawing / Engineering Spec Sheet (Save as PDF via browser).
 */
export function exportTechSheetHtml(
  robot: EngRobotType,
  parts: PartSpec[],
  params: DesignParams,
  tel: EngTelemetry
): void {
  const title = robot === 'BR' ? 'BR / 04 FAST — Builder Robot' : 'TR / 01 — Transporter Robot';
  const rows = parts
    .slice()
    .sort((a, b) => a.assemblyStep - b.assemblyStep)
    .map(
      (p) => `
      <tr>
        <td>${p.assemblyStep}</td>
        <td><code>${p.partNumber}</code></td>
        <td><strong>${p.name}</strong><br/><small>${p.functionDesc}</small></td>
        <td>${p.qty}</td>
        <td>${p.dimensionsMm}</td>
        <td>${p.material}</td>
        <td>${(p.estimatedWeightKg * p.qty).toFixed(2)} kg</td>
        <td><span class="tag">${p.confidence}</span></td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>ABU Robocon 2027 Technical Spec — ${title}</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;color:#0f172a;margin:28px;line-height:1.4}
  header{border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-end}
  h1{margin:0;font-size:1.5rem}
  .meta{font-family:monospace;font-size:.8rem;color:#475569}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
  .kpi{border:1px solid #cbd5e1;padding:10px;border-radius:6px;background:#f8fafc}
  .kpi span{display:block;font-size:.7rem;color:#64748b;text-transform:uppercase;font-family:monospace}
  .kpi strong{font-size:1.05rem;font-family:monospace}
  table{width:100%;border-collapse:collapse;font-size:.78rem}
  th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}
  th{background:#f1f5f9;font-family:monospace;font-size:.7rem;text-transform:uppercase}
  .tag{font-family:monospace;font-size:.66rem;padding:2px 5px;background:#fef3c7;border:1px solid #eab308;border-radius:3px}
  .note{margin-top:16px;font-size:.75rem;color:#64748b;border-top:1px solid #e2e8f0;padding-top:10px}
  @media print{body{margin:10px}}
</style>
</head>
<body>
<header>
  <div>
    <h1>ABU Robocon 2027 — ${title}</h1>
    <div class="meta">Engineering Prototype Technical Spec Sheet • Generated ${new Date().toLocaleDateString()}</div>
  </div>
  <div class="meta">Print → Save as PDF</div>
</header>
<section class="grid">
  <div class="kpi"><span>Est. Total Mass</span><strong>${tel.totalMassKg.toFixed(2)} kg (≤50)</strong></div>
  <div class="kpi"><span>Motor / Wheel</span><strong>${params.motorType} • Ø${params.wheelDiameterMm} mm</strong></div>
  <div class="kpi"><span>Gear Ratio / Torque</span><strong>${params.gearRatio}:1 • ${tel.wheelTorqueNm.toFixed(2)} N·m</strong></div>
  <div class="kpi"><span>Battery / Max Height</span><strong>${params.batteryVoltage.toFixed(1)} V • ${tel.maxHeightMm} mm</strong></div>
</section>
<table>
  <thead><tr><th>Step</th><th>Part No.</th><th>Part Name &amp; Function</th><th>Qty</th><th>Dimensions (mm)</th><th>Material</th><th>Mass</th><th>Status</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<p class="note"><strong>Engineering Notice:</strong> Values marked <em>Estimated</em> or <em>TBD</em> are model calculations from the digital prototype and MUST be verified against physical CAD, motor datasheets, and bench testing before fabrication.</p>
</body>
</html>`;
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `ABU2027-${robot}-TechSheet.html`);
}

/**
 * Exports the actual live 3D robot assembly Three.js Group as binary GLB or JSON GLTF.
 */
export function exportRobotGLTF(
  group: THREE.Object3D | null,
  robot: EngRobotType,
  binary: boolean
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!group) return reject(new Error('3D robot group not mounted yet'));
    const exporter = new GLTFExporter();
    exporter.parse(
      group,
      (result) => {
        if (binary && result instanceof ArrayBuffer) {
          downloadBlob(new Blob([result], { type: 'model/gltf-binary' }), `ABU2027-${robot}-prototype.glb`);
        } else {
          const json = JSON.stringify(result, null, 2);
          downloadBlob(new Blob([json], { type: 'model/gltf+json' }), `ABU2027-${robot}-prototype.gltf`);
        }
        resolve();
      },
      (err) => reject(err),
      { binary }
    );
  });
}
