// FREE practice: talk to a caller by typing in the terminal. Uses no Twilio minutes.
// Run: pnpm chat [frank|harold|jess|maya|dana|tariq] [easy|normal|hard]
import readline from "node:readline/promises";
import { newState, runTurn, scoreCall } from "../src/lib/engine";
import { getScenario } from "../src/lib/scenarios";

async function main() {
  const id = process.argv[2] || "frank";
  const s = getScenario(id);
  const difficulty = (["easy", "normal", "hard"].includes(process.argv[3]) ? process.argv[3] : "normal") as "easy" | "normal" | "hard";
  const state = newState(id, difficulty);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(`\n📞 ${s.caller.name} (${s.incident}). You are the dispatcher. Type "quit" to end.\n`);
  for (;;) {
    let line: string;
    try {
      line = (await rl.question("YOU: ")).trim();
    } catch {
      break; // input closed
    }
    if (!line) continue;
    if (line === "quit") break;
    process.stdout.write(`${s.caller.name.split(" ")[0].toUpperCase()}: `);
    const r = await runTurn(state, line, (t) => process.stdout.write(t));
    const extra = [...r.plan.newlyRevealed.map((f) => `✓ ${f}`), ...r.plan.newlyGiven.map((i) => `➜ ${i}`)].join("  ");
    console.log(`\n   [panic ${state.panic} · ${r.latencyMs}ms${extra ? " · " + extra : ""}]\n`);
    if (r.end) break;
  }
  try {
    rl.close();
  } catch {}
  const sc = scoreCall(state);
  console.log(`\nSCORE ${sc.score}/100 · ${sc.rank}`);
  sc.breakdown.forEach((b) => console.log(`  ${b.label.padEnd(18)} ${b.points}/${b.max}  ${b.note}`));
}
main();
