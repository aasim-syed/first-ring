// Public, spoiler-free view of a trainer-made caller (no fact values).
import { getCustomScenario } from "@/lib/db";
import { publicScenario } from "@/lib/scenarios";

export async function GET(_req: Request, ctx: RouteContext<"/api/scenarios/[id]">) {
  const { id } = await ctx.params;
  if (!/^c[0-9a-f]{16}$/.test(id)) return Response.json({ error: "not found" }, { status: 404 });
  const s = await getCustomScenario(id);
  if (!s) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json({ ...publicScenario(s), persona: undefined, opening: s.caller.opening });
}
