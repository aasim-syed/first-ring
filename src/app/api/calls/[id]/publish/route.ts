// Opt-in: the trainee adds a finished browser call to the public "Best calls" page.
import { publishCall } from "@/lib/db";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const ok = await publishCall(id);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "not publishable" }, { status: 403 });
}
