import { SimEngine } from '../src/sim/simEngine.ts';

async function main() {
  const sim = new SimEngine();
  await sim.init();
  sim.startMatch();

  let sawNaN = false;
  let sawBRClimbL1 = false;
  let sawBRClimbL2 = false;
  let sawTRRamp = false;
  let maxTime = 0;

  // Run full 180-second match at fixed 60 Hz (10,800 physics ticks!)
  for (let i = 0; i < 180 * 60 + 10; i++) {
    sim.stepFixed(1 / 60);
    maxTime = sim.matchTime;

    for (const r of sim.getRobots()) {
      if (Number.isNaN(r.pos.x) || Number.isNaN(r.pos.y) || Number.isNaN(r.pos.z)) {
        sawNaN = true;
      }
      if (r.role === 'BR' && r.pos.y >= 0.55) sawBRClimbL1 = true;
      if (r.role === 'BR' && r.pos.y >= 0.85) sawBRClimbL2 = true;
      if (r.role === 'TR' && r.pos.y >= 0.35 && r.pos.x < 1.2) sawTRRamp = true;
    }

    if (sim.phase === 'FINISHED') break;
  }

  const snap = sim.getSnapshot();
  console.log('=== ABU ROBOCON 2027 FULL 180s HEADLESS VERIFICATION ===');
  console.log(`Final Time: ${maxTime.toFixed(2)}s | Phase: ${snap.phase}`);
  console.log(`NaN check: ${sawNaN ? 'FAIL' : 'PASS'}`);
  console.log(`TR climbed ramp: ${sawTRRamp ? 'PASS' : 'FAIL'}`);
  console.log(`BR climbed L1 stairs: ${sawBRClimbL1 ? 'PASS' : 'FAIL'}`);
  console.log(`BR climbed L2 stairs: ${sawBRClimbL2 ? 'PASS' : 'FAIL'}`);
  console.log(`RED  => Score: ${snap.red.totalPoints} | Transfer: ${snap.red.transferBlocks} (${snap.red.transferPoints}p) | Towers: ${snap.red.completeTowers} (shared ${snap.red.sharedCompleteTowers}) | Mandate: ${snap.red.mandateAchieved} @ ${snap.red.mandateTime?.toFixed(1) ?? '-'}s | Mustika: ${snap.red.mustikaEnshrined} | Violations: ${snap.red.violationCount}`);
  console.log(`BLUE => Score: ${snap.blue.totalPoints} | Transfer: ${snap.blue.transferBlocks} (${snap.blue.transferPoints}p) | Towers: ${snap.blue.completeTowers} (shared ${snap.blue.sharedCompleteTowers}) | Mandate: ${snap.blue.mandateAchieved} @ ${snap.blue.mandateTime?.toFixed(1) ?? '-'}s | Mustika: ${snap.blue.mustikaEnshrined} | Violations: ${snap.blue.violationCount}`);
  console.log(`Winner: ${snap.winner?.winner} (${snap.winner?.reason})`);
  console.log('Robot final positions:');
  for (const r of snap.robots) {
    console.log(`  ${r.id}: (${r.pos.x.toFixed(2)}, ${r.pos.y.toFixed(2)}, ${r.pos.z.toFixed(2)}) zone=${r.zone} state=${r.aiState} held=${r.heldIds.length} retries=${r.retryCount}`);
  }
  console.log('Tower status:');
  for (const t of snap.towers) {
    if (t.earth1Id || t.earth2Id || t.skyId) {
      console.log(`  ${t.spotId} (L${t.level}): E1=${t.earth1Owner ?? '-'} E2=${t.earth2Owner ?? '-'} Sky=${t.skyColorUp ?? '-'} complete=${t.complete ? t.completeOwner : 'no'} (R:${t.redPoints} B:${t.bluePoints})`);
    }
  }
  console.log(`Top 10 Events (${snap.events.length} logged):`);
  for (const ev of snap.events.slice(0, 10)) {
    console.log(`  [${ev.time.toFixed(1)}s] ${ev.team.toUpperCase()}: ${ev.message}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
