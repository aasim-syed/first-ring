// Scoring test: scripted dispatcher calls through the real engine and models, graded against
// score bands written before the first run (eval/cases.json). Run: pnpm eval [passes]
import { writeFileSync } from "node:fs";
import data from "../eval/cases.json";
import { newState, runTurn, scoreCall } from "../src/lib/engine";

const PAUSE_MS = 5000; // stay under free-tier rate limits
const passes = Number(process.argv[2] || 1);

// The engine swallows a failed analysis and carries on, which would silently lower a score.
// Count those so an affected call is reported as void, not as a result.
let failures = 0;
const realError = console.error;
console.error = (...args: unknown[]) => {
  if (/analyse failed|caller model failed/.test(String(args[0]))) failures++;
  realError(...args);
};

async function main() {
  const results = [];
  for (let pass = 1; pass <= passes; pass++) {
    for (const c of data.cases) {
      const before = failures;
      const state = newState(c.scenario);
      for (const line of c.lines) {
        const r = await runTurn(state, line);
        await new Promise((done) => setTimeout(done, PAUSE_MS));
        if (r.end) break;
      }
      const { score } = scoreCall(state);
      const [min, max] = data.bands[c.level as keyof typeof data.bands];
      const result = { pass, scenario: c.scenario, level: c.level, score, expected: [min, max], inBand: score >= min && score <= max, void: failures > before };
      results.push(result);
      console.log(`pass ${pass} ${c.scenario} ${c.level}: ${score} (expected ${min}-${max}) ${result.void ? "VOID" : result.inBand ? "ok" : "MISS"}`);
    }
  }
  const valid = results.filter((r) => !r.void);
  const summary = { date: new Date().toISOString().slice(0, 10), passes, calls: results.length, void: results.length - valid.length, inBand: valid.filter((r) => r.inBand).length, valid: valid.length };
  writeFileSync("eval/results.json", JSON.stringify({ summary, results }, null, 1) + "\n");
  console.log(summary);
}
main();
