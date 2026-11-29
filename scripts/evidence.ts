// Generates src/lib/evidence.json: the only numbers the site and slides quote.
// Run: npx tsx scripts/evidence.ts
import { writeFileSync } from "node:fs";
import { monteCarlo, SCENARIOS, simulateTrades, run } from "../src/lib/engine";

const RUNS = 1000;
const mc = [
  monteCarlo("decay", RUNS, "Edge dies and stays dead"),
  monteCarlo("healthy", RUNS, "Edge never dies"),
  monteCarlo("comeback", RUNS, "Edge dies, then returns"),
];
const demos = SCENARIOS.map((sc) => {
  const s = run(simulateTrades(sc));
  const l = s[s.length - 1];
  return { id: sc.id, naive: l.naiveEq, stop: l.stopEq, bb: l.bbEq };
});
writeFileSync("src/lib/evidence.json", JSON.stringify({ runs: RUNS, mc, demos }, null, 2));
console.log(JSON.stringify({ mc, demos }, null, 2));
