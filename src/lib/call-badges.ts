// Which badges a finished call earns. Server-only (reads the scenario's facts).
import type { BadgeId } from "./badges";
import type { CallState } from "./engine";
import { scenarioOf } from "./scenarios";

/** Badges a single finished call earns. `timeToAddressSec` and `score` come from scoreCall. */
export function callBadges(state: CallState, score: number, timeToAddressSec: number | null): BadgeId[] {
  const s = scenarioOf(state);
  const out: BadgeId[] = [];
  const peak = Math.max(...state.panicSeries.map((p) => p.panic), state.panic);

  if (timeToAddressSec !== null && timeToAddressSec <= 30) out.push("fast-locate");
  if (peak >= 80 && state.panic <= 40) out.push("calm-voice");
  if (s.facts.filter((f) => f.critical).every((f) => state.revealed.includes(f.id))) out.push("full-picture");
  if (s.instructions.length && s.instructions.every((i) => state.given.includes(i.id))) out.push("by-the-book");
  if (state.turnCount >= 4 && !state.toneLog.some((t) => t === "rushed" || t === "harsh")) out.push("steady-hands");
  if (score >= 90) out.push("ace");
  if (state.difficulty === "hard" && score >= 70) out.push("hard-hitter");
  if (s.mode === "dtmf" && score >= 60) out.push("silent-signal");
  if (state.lang && state.lang !== "en" && score >= 60) out.push("polyglot");
  if (state.custom && score >= 60) out.push("off-script");
  const peakPanic = Math.max(...state.panicSeries.map((p) => p.panic));
  if (state.turnCount >= 5 && peakPanic >= 60 && !state.talkOvers && score >= 50) out.push("patient-ear");
  if (state.corrected?.length) out.push("caught-slip");
  const tr = state.transfer;
  if (tr?.stage === "done" && tr.to === s.agency) {
    const need = s.facts.filter((f) => f.critical && state.revealed.includes(f.id));
    if (need.length && need.every((f) => tr.covered.includes(f.id))) out.push("clean-handoff");
  }
  if (state.callbackN && score >= 60) out.push("second-chance");
  return out;
}
