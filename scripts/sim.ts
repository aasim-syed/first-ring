// Text-only simulation of a call (no phone). Run: pnpm sim [scenarioId]
import { newState, runTurn, scoreCall } from "../src/lib/engine";

const LINES = [
  "911, what's the address of your emergency?",
  "Okay sir, I'm going to help you. What's the address?",
  "412 Alder, apartment 3B. Is she awake? Is she breathing?",
  "You're doing great. Get her flat on her back and push hard and fast in the center of her chest.",
  "Is the front door unlocked so paramedics can get in?",
];

async function main() {
  const state = newState(process.argv[2] || "frank");
  for (const line of LINES) {
    console.log(`\nDISPATCHER: ${line}`);
    const r = await runTurn(state, line);
    console.log(`CALLER (${r.latencyMs}ms, panic ${state.panic}): ${r.reply}`);
    if (r.plan.newlyRevealed.length) console.log(`  ↳ revealed: ${r.plan.newlyRevealed.join(", ")}`);
    if (r.plan.newlyGiven.length) console.log(`  ↳ instructions: ${r.plan.newlyGiven.join(", ")}`);
  }
  console.log("\nSCORE", scoreCall(state).score, scoreCall(state).rank);
}
main();
