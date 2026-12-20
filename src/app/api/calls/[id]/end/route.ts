// Ends a text-only call and scores it (the browser's hang-up button for accessible mode).
import { after } from "next/server";
import { getCall } from "@/lib/db";
import { finalizeCall } from "@/lib/finalize";

export async function POST(_req: Request, ctx: RouteContext<"/api/calls/[id]/end">) {
  const { id } = await ctx.params;
  const row = await getCall(id);
  if (!row || row.direction !== "browser" || row.phone) return Response.json({ error: "not found" }, { status: 404 });
  after(finalizeCall(id).then(() => undefined));
  return Response.json({ ok: true });
}
