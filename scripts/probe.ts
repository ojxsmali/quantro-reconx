// Prints the demo scenarios and Monte Carlo evidence used on the slides.
// Run: npx tsx scripts/probe.ts
import { SCENARIOS, simulateTrades, run, label, monteCarlo } from "../src/lib/engine";

for (const sc of SCENARIOS) {
  const t = simulateTrades(sc);
  const s = run(t);
  const last = s[s.length - 1];
  const firstCut = s.find((x) => x.i >= 40 && x.size < 1);
  const bench = s.find((x) => x.i >= 40 && x.size === 0);
  console.log(`\n${sc.name}: naive ${last.naiveEq.toFixed(1)}R  stop ${last.stopEq.toFixed(1)}R  BB ${last.bbEq.toFixed(1)}R`);
  console.log(`  decay ${sc.decayAt} recover ${sc.recoverAt}  first cut #${firstCut?.i}  bench #${bench?.i}  stopped@${s.find((x) => x.stopped)?.i}`);
  console.log("  label at end:", label(t, s, s.length - 1));
}

for (const kind of ["decay", "healthy", "comeback"] as const) {
  console.log(monteCarlo(kind, 400, kind));
}
