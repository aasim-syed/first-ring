// Live state for the dispatch board (polled ~1s).
import { getCall, getTurns } from "@/lib/db";
import { elapsedSec } from "@/lib/engine";
import { getScenario, publicScenario } from "@/lib/scenarios";


export async function GET(_req: Request, ctx: RouteContext<"/api/calls/[id]">) {
  const { id } = await ctx.params;
  const row = await getCall(id);
  if (!row?.state) return Response.json({ error: "not found" }, { status: 404 });

  const s = getScenario(row.scenario_id);
  const st = row.state;
  const turns = await getTurns(id);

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
    revealed: s.facts.filter((f) => st.revealed.includes(f.id)).map((f) => ({ id: f.id, value: f.value, at: st.firstRevealSec[f.id] })),
    given: st.given,
    turns: turns.map((t) => ({ id: t.id, speaker: t.speaker, text: t.text, panic: t.panic, latency: t.latency_ms })),
    debrief: row.debrief,
  });
}
