// Live state for the dispatch board (polled ~1s).
import { after } from "next/server";
import { getCall, getTurns } from "@/lib/db";
import { finalizeCall } from "@/lib/finalize";
import { elapsedSec } from "@/lib/engine";
import { publicScenario, scenarioOfRow } from "@/lib/scenarios";
import { shownValue } from "@/lib/engine";


export async function GET(_req: Request, ctx: RouteContext<"/api/calls/[id]">) {
  const { id } = await ctx.params;
  const row = await getCall(id);
  if (!row?.state) return Response.json({ error: "not found" }, { status: 404 });

  const s = scenarioOfRow(row);
  const st = row.state;
  const turns = await getTurns(id);
  // A finished call with no report means scoring failed part-way: do it again.
  const endedAt = row.ended_at ? new Date(row.ended_at).getTime() : Date.now();
  if (row.status === "ended" && !row.debrief && st.turnCount > 0 && Date.now() - endedAt > 30_000) {
    after(finalizeCall(id, true).then(() => undefined));
  }

  return Response.json({
    id: row.id,
    status: row.status,
    shiftId: row.shift_id,
    scenario: publicScenario(s),
    elapsed: row.status === "ended" ? (st.panicSeries.at(-1)?.t ?? 0) : elapsedSec(st),
    panic: st.panic,
    panicSeries: st.panicSeries,
    tones: st.toneLog,
    difficulty: st.difficulty ?? "normal",
    // Only reveal fact VALUES the caller has actually said.
    revealed: s.facts.filter((f) => st.revealed.includes(f.id)).map((f) => ({ id: f.id, value: shownValue(f, st), at: st.firstRevealSec[f.id] })),
    given: st.given,
    turns: turns.map((t) => ({ id: t.id, speaker: t.speaker, text: t.text, panic: t.panic, latency: t.latency_ms })),
    debrief: row.debrief,
    callback: !!st.hungUp && !st.callbackN,
    talkOvers: st.talkOvers ?? 0,
    voiceCues: { loud: st.loudTurns ?? 0, fast: st.fastTurns ?? 0 },
    transfer: st.transfer ? { to: st.transfer.to, stage: st.transfer.stage, covered: st.transfer.covered.length } : null,
  });
}
