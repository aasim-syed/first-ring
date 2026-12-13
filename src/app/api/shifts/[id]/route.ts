import { getShift, shiftCalls } from "@/lib/db";
import { getScenario } from "@/lib/scenarios";


export async function GET(_req: Request, ctx: RouteContext<"/api/shifts/[id]">) {
  const { id } = await ctx.params;
  const shift = await getShift(id);
  if (!shift) return Response.json({ error: "not found" }, { status: 404 });
  const calls = await shiftCalls(id);
  return Response.json({
    id: shift.id,
    status: shift.status,
    total: shift.scenario_ids.length,
    index: shift.current_index,
    calls: calls.map((c) => ({
      id: c.id,
      status: c.status,
      score: c.score,
      rank: c.debrief?.rank ?? null,
      caller: getScenario(c.scenario_id).caller.name,
      incident: getScenario(c.scenario_id).incident,
    })),
  });
}
