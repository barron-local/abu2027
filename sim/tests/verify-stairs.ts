import { StairBenchEngine } from '../src/stairs/stairBenchEngine.ts';

async function runCase(
  label: string,
  cfg: { mode: 'br04_bogie' | 'conventional_wheels'; direction: 'climb' | 'descend'; payload: 'none' | 'earth' | 'earth_2x' | 'overload_12kg' }
) {
  const bench = new StairBenchEngine();
  await bench.init();
  bench.setConfig(cfg);
  bench.start();
  for (let i = 0; i < 120 * 14; i++) {
    bench.stepFixed(1 / 120);
    if (bench.status === 'SUCCESS' || bench.status === 'STALLED' || bench.status === 'TIPPED') break;
  }
  const s = bench.getSnapshot();
  console.log(
    `${label.padEnd(34)} | status=${s.status.padEnd(7)} | t=${s.time.toFixed(2)}s | maxPen=${s.maxPenetrationMm.toFixed(2)}mm | maxTilt=${s.maxTiltDeg.toFixed(2)}° | slip=${s.wheelSlipPct.toFixed(1)}% | errs=${s.collisionErrors} | endY=${(s.baseY * 1000).toFixed(0)}mm`
  );
  console.log(`   → ${s.diagnosis}`);
}

async function main() {
  console.log('=== ABU ROBOCON 2027 STAIR CLIMBING PHYSICS TEST BENCH (120 Hz Rapier CCD) ===');
  await runCase('BR/04 Climb (Empty)', { mode: 'br04_bogie', direction: 'climb', payload: 'none' });
  await runCase('BR/04 Climb (Earth 0.6kg)', { mode: 'br04_bogie', direction: 'climb', payload: 'earth' });
  await runCase('BR/04 Climb (2× Earth 1.2kg)', { mode: 'br04_bogie', direction: 'climb', payload: 'earth_2x' });
  await runCase('BR/04 Descend (Earth 0.6kg)', { mode: 'br04_bogie', direction: 'descend', payload: 'earth' });
  await runCase('BR/04 Stress (Overload 12kg)', { mode: 'br04_bogie', direction: 'climb', payload: 'overload_12kg' });
  await runCase('Conv Ø80mm Wheels (Earth 0.6kg)', { mode: 'conventional_wheels', direction: 'climb', payload: 'earth' });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
